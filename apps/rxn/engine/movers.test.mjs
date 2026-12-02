import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_CLASSES,
  BURST_MIN,
  burstOf,
  CANDLE_MS,
  closedOf,
  DAY_MS,
  DEFAULT_FLOORS,
  DEFAULT_PICK,
  figuresOf,
  floorsOn,
  frameOfView,
  inView,
  joinCandles,
  LEVEL_VIEW,
  MINUTE_MS,
  MOST_PICKS,
  natrOf,
  NO_FLOORS,
  parsePick,
  parsePicks,
  passesFloors,
  pickRows,
  readProgress,
  samePick,
  tradesOf,
  venueNowOf,
  VIEWS,
  viewsOf,
  withCandle,
} from './movers.ts';
import { NEAR_LEVEL_PCT } from './near-level.ts';

/**
 * What to trade now: the figures the grid ranks by (NATR 14 × 5 minutes, the last 5 minutes' volume against
 * the two hours before, the day's trades) and the picks a person makes and keeps.
 */

const T0 = Date.UTC(2026, 10, 26, 0, 0, 0);
const M5 = CANDLE_MS;

/** `count` 5-minute candles from `t0`, each with the given close, a range of `range` around it, volume `v` and `n` trades. */
const flat = (count, { t0 = T0, close = 100, range = 1, v = 10, n = 5 } = {}) =>
  Array.from({ length: count }, (_, i) => [t0 + i * M5, close, close + range / 2, close - range / 2, close, v, n]);

test('NATR: the mean true range of the last 14 closed candles over the last close, in percent', () => {
  const candles = flat(20, { close: 100, range: 2 });
  // The last candle closes at T0 + 20 × 5 min: every candle is closed then.
  const now = T0 + 20 * M5;
  assert.equal(natrOf(candles, now), 2);
  // Too few closed candles: no reading, never zero.
  assert.equal(natrOf(flat(14), now), null);
});

test('NATR: the candle still running is left out, and a gap reaches back to the close before it', () => {
  const candles = flat(16, { close: 100, range: 2 });
  // A gap: the last closed candle opens 10 higher than the close before it.
  candles[15] = [candles[15][0], 110, 111, 109, 110, 10, 5];
  const running = [T0 + 16 * M5, 110, 150, 50, 110, 10, 5];
  const now = T0 + 16 * M5 + MINUTE_MS;
  // 13 ranges of 2 and one of 11 (from the close of 100 to the high of 111), over the last close of 110.
  const want = ((13 * 2 + 11) / 14 / 110) * 100;
  assert.ok(Math.abs(natrOf([...candles, running], now) - want) < 1e-12);
  assert.equal(closedOf([...candles, running], M5, now).length, 16);
});

test('burst: the last 5 minutes against the usual 5 minutes of the two hours before', () => {
  // 30 closed candles of volume 10, then one running for a minute that already traded 20.
  const candles = [...flat(30, { v: 10 }), [T0 + 30 * M5, 100, 100, 100, 100, 20, 9]];
  const now = T0 + 30 * M5 + MINUTE_MS;
  // The window takes the running candle whole (20) and 4 of the last closed one's 5 minutes (8): 28 against 10.
  assert.ok(Math.abs(burstOf(candles, now) - 2.8) < 1e-9);
  // A quiet market: as usual.
  assert.ok(Math.abs(burstOf(flat(30, { v: 10 }), T0 + 30 * M5) - 1) < 1e-9);
});

test('burst: null while the candles do not reach back over the two hours, or the market did not trade', () => {
  assert.equal(burstOf(flat(20), T0 + 20 * M5), null);
  assert.equal(burstOf(flat(40, { v: 0 }), T0 + 40 * M5), null);
});

test('trades: the venue\'s count over the last day', () => {
  const day = DAY_MS / M5;
  const candles = flat(day, { n: 5 });
  assert.equal(tradesOf(candles, T0 + DAY_MS), day * 5);
  // Half an hour of candles is not a day.
  assert.equal(tradesOf(flat(6), T0 + 6 * M5), null);
});

test('figures: the three at once', () => {
  const now = T0 + 40 * M5;
  const f = figuresOf(flat(40, { range: 1, v: 10, n: 2 }), now);
  assert.equal(f.natr, 1);
  assert.ok(Math.abs(f.burst - 1) < 1e-9);
  assert.equal(f.trades, null);
});

test('the venue\'s clock: the device\'s, held inside the newest candle the venue sent', () => {
  const open = T0 + 10 * M5;
  // A device five minutes ahead: now is no later than the newest candle's close.
  assert.equal(venueNowOf(open + 2 * MINUTE_MS + 5 * MINUTE_MS, open), open + M5 - 1);
  // Behind: no earlier than its open.
  assert.equal(venueNowOf(open - 3 * MINUTE_MS, open), open);
  // In step: the device's own.
  assert.equal(venueNowOf(open + MINUTE_MS, open), open + MINUTE_MS);
  assert.equal(venueNowOf(open + MINUTE_MS, null), open + MINUTE_MS);
  // A burst read on a clock five minutes ahead would find the window empty; on the venue's it does not.
  const candles = [...flat(30, { v: 10 }), [T0 + 30 * M5, 100, 100, 100, 100, 20, 9]];
  const ahead = T0 + 30 * M5 + MINUTE_MS + 5 * MINUTE_MS;
  assert.ok(burstOf(candles, venueNowOf(ahead, T0 + 30 * M5)) > 1);
});

test('live candles: the running one replaced, a new one added, an older one ignored, the oldest let go', () => {
  const kept = flat(3);
  const running = [T0 + 2 * M5, 100, 105, 99, 104, 50, 9];
  assert.deepEqual(withCandle(kept, running).at(-1), running);
  assert.equal(withCandle(kept, running).length, 3);
  const next = [T0 + 3 * M5, 104, 104, 104, 104, 1, 1];
  assert.equal(withCandle(kept, next).length, 4);
  assert.equal(withCandle(kept, [T0 - M5, 1, 1, 1, 1, 1, 1]), kept);
  assert.equal(withCandle(kept, next, 3).length, 3);
  assert.deepEqual(withCandle([], next), [next]);
});

test('joined candles: open of the first, highest high, lowest low, close of the last, volumes and trades added', () => {
  const five = [
    [T0, 10, 12, 9, 11, 1, 1],
    [T0 + M5, 11, 15, 10, 14, 2, 2],
    [T0 + 2 * M5, 14, 14, 8, 9, 3, 3],
    [T0 + 3 * M5, 9, 10, 9, 10, 4, 4],
  ];
  assert.deepEqual(joinCandles(five, M5, 3), [
    [T0, 10, 15, 8, 9, 6, 6],
    [T0 + 3 * M5, 9, 10, 9, 10, 4, 4],
  ]);
  assert.equal(joinCandles(five, M5, 1), five);
});

const row = (coin, over = {}) => ({ coin, cls: 'crypto', volume: 5_000_000, change: 1, listedAt: null, favourite: false, natr: null, burst: null, trades: null, read: false, ...over });

test('views: gainers and losers by the day\'s move, burst from twice the usual, volatility once read, new within 30 days', () => {
  const now = T0;
  assert.equal(inView(row('A', { change: 3 }), 'gainers', now), true);
  assert.equal(inView(row('A', { change: -3 }), 'gainers', now), false);
  assert.equal(inView(row('A', { change: -3 }), 'losers', now), true);
  assert.equal(inView(row('A', { change: null }), 'losers', now), false);
  assert.equal(inView(row('A', { burst: BURST_MIN }), 'burst', now), true);
  assert.equal(inView(row('A', { burst: 1.9 }), 'burst', now), false);
  assert.equal(inView(row('A', { natr: 0.4 }), 'volatility', now), true);
  assert.equal(inView(row('A'), 'volatility', now), false);
  assert.equal(inView(row('A', { listedAt: now - 29 * DAY_MS }), 'new', now), true);
  assert.equal(inView(row('A', { listedAt: now - 31 * DAY_MS }), 'new', now), false);
  assert.equal(inView(row('A', { favourite: true }), 'favourites', now), true);
});

test('floors: volume, the move either way, trades — a market not read yet is kept out by a floor on trades', () => {
  const f = { volume: 1_000_000, move: 5, trades: 10_000 };
  assert.equal(passesFloors(row('A', { change: -6, trades: 20_000, read: true }), f), true);
  assert.equal(passesFloors(row('A', { change: 4, trades: 20_000, read: true }), f), false);
  assert.equal(passesFloors(row('A', { change: 6, trades: null }), f), false);
  assert.equal(passesFloors(row('A', { volume: 900_000, change: 6, trades: 20_000 }), f), false);
  assert.equal(passesFloors(row('A', { change: null }), NO_FLOORS), true);
  assert.equal(floorsOn(DEFAULT_FLOORS), 1);
  assert.equal(floorsOn(f), 3);
});

test('a pick: the class, the floors, the view, in the view\'s order', () => {
  const rows = [
    row('BTC', { change: 2, volume: 2e9 }),
    row('INIT', { change: 48, volume: 4e6 }),
    row('TSLA', { cls: 'stocks', change: 5, volume: 3e8 }),
    row('DUST', { change: 90, volume: 1e4 }),
    row('ETH', { change: -3, volume: 5e8 }),
  ];
  assert.deepEqual(pickRows(rows, DEFAULT_PICK, T0).map((r) => r.coin), ['INIT', 'TSLA', 'BTC']);
  assert.deepEqual(pickRows(rows, { ...DEFAULT_PICK, cls: 'stocks' }, T0).map((r) => r.coin), ['TSLA']);
  assert.deepEqual(pickRows(rows, { ...DEFAULT_PICK, view: 'losers' }, T0).map((r) => r.coin), ['ETH']);
  // A tie goes to the busier market.
  const tie = [row('A', { change: 1, volume: 2e6 }), row('B', { change: 1, volume: 9e6 })];
  assert.deepEqual(pickRows(tie, DEFAULT_PICK, T0).map((r) => r.coin), ['B', 'A']);
});

test('reading: a candle view counts the markets read of those that could stand in it; the day\'s move is whole at once', () => {
  const rows = [row('A', { read: true }), row('B'), row('C', { volume: 10 }), row('D', { cls: 'stocks' })];
  assert.deepEqual(readProgress(rows, { ...DEFAULT_PICK, view: 'burst' }), { read: 1, of: 3, whole: false });
  assert.deepEqual(readProgress(rows, DEFAULT_PICK), { read: 1, of: 3, whole: true });
  assert.deepEqual(readProgress(rows, { ...DEFAULT_PICK, floors: { ...DEFAULT_FLOORS, trades: 1_000 } }).whole, false);
  assert.deepEqual(readProgress([row('A', { read: true })], { ...DEFAULT_PICK, view: 'volatility' }).whole, true);
});

test('kept picks: checked, each once, at most eight; an unknown class falls back to every class', () => {
  const classes = ['crypto', 'stocks'];
  assert.deepEqual(parsePick({ view: 'burst', cls: 'stocks', floors: { volume: 1_000_000, move: 5, trades: 3 } }, classes), {
    view: 'burst',
    cls: 'stocks',
    floors: { volume: 1_000_000, move: 5, trades: 0 },
  });
  assert.equal(parsePick({ view: 'moon' }, classes), null);
  assert.equal(parsePick(null, classes), null);
  assert.equal(parsePick({ view: 'new', cls: 'weather' }, classes).cls, ALL_CLASSES);
  const one = { id: 'a1', view: 'gainers', cls: 'all', floors: DEFAULT_FLOORS };
  assert.equal(parsePicks([one, { ...one, id: 'b2' }, { ...one, id: 'a1', view: 'losers' }, { ...one, id: 'BAD!' }], classes).length, 1);
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, view: 'gainers', cls: 'all', floors: { volume: 0, move: [0, 2, 5, 10, 20][i % 5], trades: [0, 1_000, 10_000, 100_000][Math.floor(i / 5)] } }));
  assert.equal(parsePicks(many, classes).length, MOST_PICKS);
  assert.deepEqual(parsePicks('nope', classes), []);
  assert.equal(samePick(DEFAULT_PICK, { ...DEFAULT_PICK }), true);
});

test('the picture opens on the frame that shows the move its figure tells of', () => {
  assert.equal(frameOfView('gainers'), '15m');
  assert.equal(frameOfView('losers'), '15m');
  assert.equal(frameOfView('new'), '15m');
  assert.equal(frameOfView('burst'), '5m');
  assert.equal(frameOfView('volatility'), '5m');
  // A phone's narrow tile: the day on an hour, so it still fits.
  assert.equal(frameOfView('gainers', true), '1h');
  assert.equal(frameOfView('burst', true), '5m');
});

// ---------- Near a level ----------

test('Near a level is a view only where the build shows levels — the six stay as they were', () => {
  assert.deepEqual(VIEWS, ['gainers', 'losers', 'burst', 'volatility', 'new', 'favourites']);
  assert.equal(viewsOf(false), VIEWS);
  assert.deepEqual(viewsOf(true), [...VIEWS, LEVEL_VIEW]);
  assert.equal(frameOfView(LEVEL_VIEW), '15m', 'the day in one picture, as the day’s move');
  assert.equal(frameOfView(LEVEL_VIEW, true), '1h');
});

test('Near a level — the markets within a few per cent of a level, the nearest first, ties to the busier', () => {
  const pick = { ...DEFAULT_PICK, view: LEVEL_VIEW };
  const rows = [
    row('FAR', { level: NEAR_LEVEL_PCT + 0.01 }),
    row('EDGE', { level: NEAR_LEVEL_PCT }),
    row('AT', { level: 0, volume: 2_000_000 }),
    row('AT2', { level: 0, volume: 9_000_000 }),
    row('NEAR', { level: 0.4 }),
    row('NONE', { level: null }),
    row('UNASKED'),
  ];
  assert.deepEqual(pickRows(rows, pick, T0).map((r) => r.coin), ['AT2', 'AT', 'NEAR', 'EDGE']);
  assert.equal(inView(row('X', { level: 1 }), 'gainers', T0), true, 'the other views do not look at it');
});

test('Near a level counts its pick as read by the markets’ hours — and their day too with a floor on trades', () => {
  const pick = { ...DEFAULT_PICK, view: LEVEL_VIEW };
  const rows = [row('A', { levelRead: true }), row('B', { read: true }), row('C', { levelRead: true, read: true })];
  assert.deepEqual(readProgress(rows, pick), { read: 2, of: 3, whole: false });
  assert.deepEqual(readProgress(rows, { ...pick, floors: { ...DEFAULT_FLOORS, trades: 1_000 } }), { read: 1, of: 3, whole: false });
  assert.equal(readProgress(rows.map((r) => ({ ...r, levelRead: true })), pick).whole, true);
});

test('a pick of Near a level kept where levels were on is none where they are off', () => {
  const kept = { view: LEVEL_VIEW, cls: ALL_CLASSES, floors: DEFAULT_FLOORS };
  assert.equal(parsePick(kept, []), null);
  assert.deepEqual(parsePick(kept, [], viewsOf(true)), kept);
  assert.deepEqual(parsePicks([{ ...kept, id: 'a' }, { ...DEFAULT_PICK, id: 'b' }], []).map((p) => p.id), ['b']);
  assert.deepEqual(parsePicks([{ ...kept, id: 'a' }], [], viewsOf(true)).map((p) => p.view), [LEVEL_VIEW]);
});
