/** The grid that leads its range on the engine's test on history — up, down through the stop, the saw, the day. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { backtest } from '../../../engine/backtest.ts';
import { followTerms, GRID_RANGE } from '../../../engine/grid-range.ts';
import { gridPlan, gridUnrealised } from './grid.ts';
import { gridFollowSimBot } from './grid-follow-sim.ts';

const H = 3_600_000;
const RATES = { maker: 0.00025, taker: 0.00065 };
/** A long grid ±2 % around 100 000, eleven lines, $20 an order — the panel's own defaults. */
const plan = gridPlan({ side: 'long', lower: 98_000, upper: 102_000, lines: 11, spacing: 'arithmetic', perOrderUsd: 20, cap: null, szDecimals: 5 }, 100_000).plan;
const termsOf = (maxLoss, over = {}) => followTerms(plan, { spacing: 'arithmetic', perOrderUsd: 20, maxLoss, rates: RATES, ...over });
/** Hourly candles along a path of closes, each opening where the last one closed. */
function barsOf(closes, wick = 0.001) {
  let open = 100_000;
  return closes.map((c, i) => {
    const bar = { t: i * H, o: open, h: Math.max(open, c) * (1 + wick), l: Math.min(open, c) * (1 - wick), c };
    open = c;
    return bar;
  });
}
const run = (closes, terms, wick) => {
  const bot = gridFollowSimBot({ plan, terms });
  const report = backtest({ bars: barsOf(closes, wick), funding: [], bot, step: H });
  return { bot, report, st: bot.state() };
};

test('a climb out of the range: the range follows it up, the grid never stops, every move the same orders', () => {
  const closes = [];
  for (let i = 0; i < 48; i += 1) closes.push(100_000 * (1 + 0.004 * i));
  const { report, st } = run(closes, termsOf(50, { perDay: 100 }));
  const moves = st.events.filter((e) => e.kind === 'move');
  assert.ok(moves.length >= 4, `moves: ${moves.length}`);
  assert.ok(moves.every((e) => e.move.way === 'up' && !e.move.stopped && e.move.orders === 10), 'up, no stop, the same orders');
  assert.equal(report.ended, null, 'it never ends');
  assert.ok(st.plan.lines[0] > 110_000, `the range far up: ${st.plan.lines[0]}`);
  assert.ok(st.pairs > 0 && report.makerFills > 0);
  assert.ok(st.events.some((e) => e.kind === 'wait' && e.why === 'PAUSE' && e.after === 'far'), 'each move waited the pause first');
});

test('a fall through the stop: the stop closes first, the new range only from what is left — fewer orders as it shrinks — and it ends when nothing is left', () => {
  const closes = [];
  for (let i = 0; i < 120; i += 1) closes.push(100_000 * (1 - 0.003 * i));
  const maxLoss = 12;
  /* A pause longer than a candle: on hourly candles a quarter of an hour is over before the next one opens. */
  const { report, st } = run(closes, termsOf(maxLoss, { perDay: 100, pauseMs: 2 * H }));
  const stops = st.events.filter((e) => e.kind === 'stop');
  const moves = st.events.filter((e) => e.kind === 'move');
  assert.ok(stops.length >= 2, `stops: ${stops.length}`);
  assert.ok(moves.length >= 1 && moves.every((e) => e.move.way === 'down' && e.move.stopped), 'every move after a stop');
  for (const e of moves) assert.ok(e.move.lossLeft > 0 && e.move.lossLeft < maxLoss, `from what is left: ${e.move.lossLeft}`);
  assert.ok(moves.some((e) => e.move.orders < e.move.of), 'a new range cut to fit');
  assert.ok(['LOSS', 'SPENT'].includes(report.ended), `it ends: ${report.ended}`);
  assert.equal(report.endCoins, 0, 'nothing left open');
  assert.ok(-report.net <= maxLoss * 1.25, `the whole loss near the ceiling, not past it by more than a gap: ${-report.net}`);
  const waits = st.events.filter((e) => e.kind === 'wait' && e.why === 'PAUSE' && e.after === 'stop');
  assert.ok(waits.length >= 1, 'the pause after a stop');
  for (const e of moves) assert.ok(stops.some((s) => e.t - s.t >= 2 * H && e.t - s.t < 4 * H), 'each new range a pause after its stop');
});

test('the saw: a candle that pokes past the far end and closes back inside moves nothing', () => {
  /* Up to the top of the range, a close past it, back inside the next hour — again and again, quicker than the pause. */
  const terms = termsOf(50, { pauseMs: 2 * H });
  const closes = [];
  for (let k = 0; k < 6; k += 1) closes.push(101_000, 102_500, 101_200);
  const { st } = run(closes, terms);
  assert.equal(st.events.filter((e) => e.kind === 'move').length, 0, 'no move');
  assert.ok(st.events.filter((e) => e.kind === 'saw').length >= 5, `pokes that came back: ${st.events.filter((e) => e.kind === 'saw').length}`);
  assert.deepEqual(st.plan.lines, plan.lines, 'the range where it was');
});

test('a day caps the moves: past the cap the grid waits where it is and moves again once the day frees one', () => {
  const closes = [];
  for (let i = 0; i < 40; i += 1) closes.push(100_000 * (1 + 0.012 * i));
  const { st } = run(closes, termsOf(50, { perDay: 3 }));
  const moves = st.events.filter((e) => e.kind === 'move');
  const day = st.events.filter((e) => e.kind === 'wait' && e.why === 'DAY');
  assert.ok(day.length >= 1, 'the cap was reached');
  for (let i = 3; i < moves.length; i += 1) assert.ok(moves[i].t - moves[i - 3].t >= GRID_RANGE.dayMs, 'never more than three in 24 hours');
  assert.ok(moves.length > 3, `and moved again after: ${moves.length}`);
});

test('its own count stands with the engine’s report: with no funding the loss it reads is what history booked', () => {
  const closes = [];
  for (let i = 0; i < 60; i += 1) closes.push(100_000 * (1 - 0.002 * i));
  const { report, st } = run(closes, termsOf(30, { perDay: 100 }));
  const own = st.realised + st.outside + gridUnrealised(st.plan, st.slots, report.endPrice) - st.fees;
  assert.ok(Math.abs(own - report.net) < 0.05, `grid ${own} · history ${report.net}`);
});
