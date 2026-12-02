import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DAY_MS, HOUR_MS, LEVEL_FRAME_MS, frameLevels, joinLevels, levelsReading } from './levels.ts';
import { FOUR_HOUR_BARS, framesOfHours, hourLevels, joinBars } from './hour-levels.ts';
import { NEAR_LEVEL_PCT, nearLevelOf } from './near-level.ts';

/**
 * «Near a level» on the screener: a market's levels from one read of its hourly candles, the four-hour and daily
 * frames joined from them, and how far the price stands from the nearest.
 */

const H4 = LEVEL_FRAME_MS['4h'];
const T0 = Date.UTC(2026, 9, 1);

/** Hourly candles walking a path of prices: each opens on one point and closes on the next, with a wick either side. */
function hoursOf(path, { t0 = T0, wick = 0.1 } = {}) {
  return path.slice(0, -1).map((p, k) => {
    const c = path[k + 1];
    return { t: t0 + k * HOUR_MS, o: p, c, h: Math.max(p, c) + wick, l: Math.min(p, c) - wick };
  });
}

/** A zigzag between `lo` and `hi`, `half` steps each way, `n` points. */
function zigzag(n, lo, hi, half) {
  return Array.from({ length: n }, (_, k) => {
    const phase = k % (2 * half);
    return phase < half ? lo + ((hi - lo) * phase) / half : hi - ((hi - lo) * (phase - half)) / half;
  });
}

test('hours joined into longer candles: open of the first, highest high, lowest low, close of the last — on whole multiples', () => {
  const hours = hoursOf([10, 11, 13, 12, 9, 10, 14, 15, 16]);
  const four = joinBars(hours, HOUR_MS, 4);
  assert.deepEqual(four, [
    { t: T0, o: 10, h: 13.1, l: 8.9, c: 9 },
    { t: T0 + H4, o: 9, h: 16.1, l: 8.9, c: 16 },
  ]);
  assert.deepEqual(joinBars(hours, HOUR_MS, 1), hours, 'once is as they are');
});

test('a first longer candle the hours do not hold from its start is left out — its range would be the hours’ only', () => {
  const hours = hoursOf([10, 11, 12, 13, 14, 15, 16, 17], { t0: T0 + HOUR_MS });
  const four = joinBars(hours, HOUR_MS, 4);
  assert.equal(four[0].t, T0 + H4, 'the four hours from T0 began before the read: gone');
  assert.equal(four.length, 1);
  // Hours missing inside (no trade) join what there is, as the venue's own candle would.
  const gappy = hoursOf([10, 11, 12, 13, 14, 15, 16, 17, 18]).filter((_, k) => k !== 1 && k !== 5);
  assert.deepEqual(joinBars(gappy, HOUR_MS, 4).map((b) => b.t), [T0, T0 + H4]);
});

test('the frames from the hours: the hours as they are, the chart’s window of four-hour candles, and the days they hold', () => {
  const hours = hoursOf(zigzag(751, 100, 110, 9));
  const now = hours.at(-1).t + HOUR_MS + 1;
  const frames = framesOfHours(hours, now);
  assert.equal(frames['1h'].length, 750);
  const fourFrom = (Math.floor(now / H4) - FOUR_HOUR_BARS) * H4;
  assert.equal(frames['4h'][0].t, fourFrom, 'four-hour candles from where the chart’s own read of them starts');
  assert.ok(frames['4h'].length >= FOUR_HOUR_BARS);
  assert.ok(frames['1d'].every((b) => b.t % DAY_MS === 0), 'days start at 00:00 UTC');
  assert.ok(frames['1d'].length >= 30 && frames['1d'].length <= 32, 'about a month of days');
});

test('a market’s levels from its hours are the reading of those frames; its hourly frame is the chart’s own', () => {
  const hours = hoursOf(zigzag(751, 100, 110, 9));
  const now = hours.at(-1).t + HOUR_MS + 1;
  const held = hourLevels(hours, now);
  assert.equal(held.state, 'ok');
  assert.deepEqual(held.levels, levelsReading(framesOfHours(hours, now), now).levels);
  assert.ok(held.levels.length >= 2, 'the zigzag’s floor and ceiling');
  // The hourly levels are the chart's: the same candles read on the same frame.
  const hourly = joinLevels([frameLevels(hours, '1h', now)]);
  for (const level of hourly) assert.ok(held.levels.some((l) => Math.abs(l.price - level.price) <= 1), `the hourly level ${level.price} stands`);
});

test('too few hours, or a thin market: no levels, and why', () => {
  const few = hoursOf(zigzag(30, 100, 110, 5));
  assert.deepEqual(hourLevels(few, few.at(-1).t + HOUR_MS + 1), { state: 'few', levels: [] });
  const thin = hoursOf(zigzag(200, 100, 110, 5)).filter((_, k) => k % 3 === 0);
  assert.deepEqual(hourLevels(thin, thin.at(-1).t + HOUR_MS + 1), { state: 'thin', levels: [] });
  assert.equal(nearLevelOf({ state: 'thin', levels: [] }, 100), null);
});

test('how far the nearest level stands: from the band’s nearer edge, % of the price, and on which side', () => {
  const level = (price, low, high, touches = 3) => ({ price, low, high, touches, highs: 1, lows: 2, first: T0, last: T0, frames: ['1h'] });
  const held = { state: 'ok', levels: [level(100, 99.5, 100.5, 4), level(120, 119, 121, 2)] };
  assert.deepEqual(nearLevelOf(held, 102), { pct: (1.5 / 102) * 100, side: 'below', price: 100, low: 99.5, high: 100.5, touches: 4 });
  assert.deepEqual(nearLevelOf(held, 117), { pct: (2 / 117) * 100, side: 'above', price: 120, low: 119, high: 121, touches: 2 });
  assert.deepEqual(nearLevelOf(held, 100.2), { pct: 0, side: 'at', price: 100, low: 99.5, high: 100.5, touches: 4 }, 'inside the band: at the level');
  assert.equal(nearLevelOf(held, null), null, 'no price, no distance');
  assert.equal(nearLevelOf({ state: 'ok', levels: [] }, 100), null);
  assert.equal(nearLevelOf(undefined, 100), null, 'not read');
  assert.equal(NEAR_LEVEL_PCT, 2);
});
