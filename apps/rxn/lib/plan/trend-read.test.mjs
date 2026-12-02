import { test } from 'node:test';
import assert from 'node:assert/strict';

import { candleBody, candlesAsked, createTrendReader, stillFresh, TREND_READ } from './trend-read.ts';
import { TREND_FRAME_MS, TREND_RULE, trendBars, trendFrames } from '../../engine/trend.ts';
import { candlesOf } from '../../engine/backtest.ts';

const HOUR = 3_600_000;
/** Friday 13 November 2026, 12:20 UTC. */
const NOW = Date.UTC(2026, 10, 13, 12, 20);

/** Hyperliquid's candles of a market that only rises — every frame up — from `start` to `now`, the last one running. */
function rising(interval, startTime, endTime) {
  const ms = TREND_FRAME_MS[interval];
  const out = [];
  for (let t = Math.floor(startTime / ms) * ms; t <= endTime; t += ms) {
    const o = 100 + (t - startTime) / ms;
    out.push({ t, T: t + ms - 1, s: 'BTC', i: interval, o: String(o), h: String(o + 1.2), l: String(o - 0.2), c: String(o + 1), v: '1', n: 1 });
  }
  return out;
}

function venue(answer = (body) => rising(body.req.interval, body.req.startTime, body.req.endTime)) {
  const asked = [];
  return {
    asked,
    info: async (body) => {
      asked.push(body);
      return answer(body);
    },
  };
}

test('a frame asks for what the rule needs, and the hour reaches back over the last nights', () => {
  assert.equal(candlesAsked('4h'), trendBars(TREND_RULE) + TREND_READ.streak + TREND_READ.spare);
  assert.equal(candlesAsked('1d'), trendBars(TREND_RULE) + TREND_READ.streak + TREND_READ.spare);
  assert.ok(candlesAsked('1d') <= 120, 'one list of candles a frame: weight 22 at most');
  assert.ok(candlesAsked('1h') >= 31 * 24, 'thirty nights of hourly candles and the one under way');
  const body = candleBody('BTC', '4h', NOW);
  assert.equal(body.type, 'candleSnapshot');
  assert.equal(body.req.coin, 'BTC');
  assert.equal(body.req.interval, '4h');
  assert.equal(body.req.endTime, NOW);
  assert.equal(body.req.startTime % TREND_FRAME_MS['4h'], 0, 'from the start of a candle');
  assert.equal((Math.floor(NOW / TREND_FRAME_MS['4h']) * TREND_FRAME_MS['4h'] - body.req.startTime) / TREND_FRAME_MS['4h'], candlesAsked('4h'));
});

test('the lights are the engine’s reading of the candles read — nothing of the page’s own', async () => {
  const hl = venue();
  const reader = createTrendReader({ info: hl.info, now: () => NOW });
  const read = await reader.read('BTC');
  assert.equal(hl.asked.length, 3, 'one read a frame');
  const candles = Object.fromEntries(hl.asked.map((b) => [b.req.interval, candlesOf(rising(b.req.interval, b.req.startTime, b.req.endTime))]));
  assert.deepEqual(read.board, trendFrames(candles, NOW));
  for (const frame of ['1h', '4h', '1d']) assert.equal(read.board[frame]?.way, 'up', `${frame}: a market that only rises`);
  assert.ok(read.hours.length >= 30 * 24, 'the hourly candles for the night check');
  assert.deepEqual(read.failed, []);
});

test('a frame is read again only once one of its candles closed', async () => {
  let now = NOW;
  const hl = venue();
  const reader = createTrendReader({ info: hl.info, now: () => now });
  await reader.read('BTC');
  now += 10 * 60_000; // 12:30 — no candle of any frame closed
  await reader.read('BTC');
  assert.equal(hl.asked.length, 3, 'nothing read again inside the hour');
  now = Date.UTC(2026, 10, 13, 13, 0) + TREND_READ.lagMs + 1; // the hour closed
  await reader.read('BTC');
  assert.deepEqual(hl.asked.slice(3).map((b) => b.req.interval), ['1h'], 'only the hour');
  now = Date.UTC(2026, 10, 13, 16, 0) + TREND_READ.lagMs + 1; // four hours closed
  await reader.read('BTC');
  assert.deepEqual(hl.asked.slice(4).map((b) => b.req.interval).sort(), ['1h', '4h']);
  assert.equal(stillFresh('1d', Date.UTC(2026, 10, 13, 1), Date.UTC(2026, 10, 13, 23, 59)), true);
  assert.equal(stillFresh('1d', Date.UTC(2026, 10, 13, 23, 59), Date.UTC(2026, 10, 14, 0, 1)), false);
});

test('a read that fails is no reading — never «flat» — and is asked again after its wait', async () => {
  let now = NOW;
  let down = true;
  const hl = venue((body) => {
    if (down && body.req.interval === '4h') throw new Error('429');
    return rising(body.req.interval, body.req.startTime, body.req.endTime);
  });
  const reader = createTrendReader({ info: hl.info, now: () => now });
  const read = await reader.read('BTC');
  assert.equal(read.board['4h'], null);
  assert.equal(read.board['1h']?.way, 'up', 'the other frames stand as read');
  assert.deepEqual(read.failed, ['4h']);
  now += 5_000;
  await reader.read('BTC');
  assert.equal(hl.asked.length, 3, 'not asked again before its wait');
  down = false;
  now += TREND_READ.retryMs;
  const again = await reader.read('BTC');
  assert.equal(again.board['4h']?.way, 'up');
  assert.deepEqual(again.failed, []);
});

test('an answer that is not candles is not read, and a market too young for the rule has no reading', async () => {
  const reader = createTrendReader({ info: async () => ({ error: 'no' }), now: () => NOW });
  const read = await reader.read('BTC');
  assert.deepEqual(read.board, { '1h': null, '4h': null, '1d': null });
  const young = createTrendReader({ info: async (b) => rising(b.req.interval, b.req.endTime - 10 * TREND_FRAME_MS[b.req.interval], b.req.endTime), now: () => NOW });
  assert.deepEqual((await young.read('NEW')).board, { '1h': null, '4h': null, '1d': null });
});

test('two asks at once read once', async () => {
  const hl = venue();
  const reader = createTrendReader({ info: hl.info, now: () => NOW });
  await Promise.all([reader.read('ETH'), reader.read('ETH')]);
  assert.equal(hl.asked.length, 3);
  assert.equal(HOUR, TREND_FRAME_MS['1h']);
});
