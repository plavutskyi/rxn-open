import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BIG_ORDER,
  DAY_MS,
  HOUR_MS,
  LEVEL_RULES,
  NO_BIG_TRACK,
  atrOf,
  bigOrderFloor,
  bigOrdersOf,
  dayRangeOf,
  eatMsOf,
  frameLevels,
  frameLines,
  joinLevels,
  levelsNear,
  levelsReading,
  lineAt,
  midOf,
  nearestLevel,
  shownLines,
  thinShareOf,
  toleranceOf,
  trackBigOrders,
  turnsOf,
} from './levels.ts';

const T0 = Date.UTC(2026, 9, 1);

/** Candles walking a path of prices: each opens on one point and closes on the next, with a wick either side. */
function barsOf(path, { t0 = T0, ms = HOUR_MS, wick = 0.1 } = {}) {
  return path.slice(0, -1).map((p, k) => {
    const c = path[k + 1];
    return { t: t0 + k * ms, o: p, c, h: Math.max(p, c) + wick, l: Math.min(p, c) - wick };
  });
}

/** A zigzag between `lo` and `hi`, `half` steps each way, `n` points; `rise` lifts both ends by this much a swing. */
function zigzag(n, lo, hi, half, rise = 0) {
  const out = [];
  for (let k = 0; k < n; k += 1) {
    const swing = Math.floor(k / (2 * half));
    const phase = k % (2 * half);
    const base = lo + swing * rise;
    const top = hi + swing * rise;
    const next = base + rise;
    out.push(phase < half ? base + ((top - base) * phase) / half : top - ((top - next) * (phase - half)) / half);
  }
  return out;
}

const after = (bars, ms = HOUR_MS) => bars.at(-1).t + ms + 1;

// ---------- Turns ----------

test('a turn stands over its window on both sides; the last window is no turn yet', () => {
  const bars = barsOf([10, 11, 12, 13, 12, 11, 10, 11, 12, 13, 14]);
  const turns = turnsOf(bars, 2);
  assert.deepEqual(
    turns.map((t) => [t.i, t.kind]),
    [
      [2, 'high'],
      [5, 'low'],
    ],
  );
  assert.equal(turns[0].price, 13.1);
  assert.equal(turns[1].price, 9.9);
});

test('of equal highs only the first is a turn, and a market that stood still has none', () => {
  const plateau = [
    { t: 0, o: 1, h: 1, l: 1, c: 1 },
    { t: 1, o: 1, h: 2, l: 1, c: 2 },
    { t: 2, o: 2, h: 3, l: 2, c: 3 },
    { t: 3, o: 3, h: 3, l: 2, c: 2 },
    { t: 4, o: 2, h: 2, l: 1, c: 1 },
    { t: 5, o: 1, h: 1, l: 0.5, c: 1 },
  ];
  assert.deepEqual(
    turnsOf(plateau, 2).filter((t) => t.kind === 'high').map((t) => t.i),
    [2],
  );
  const still = Array.from({ length: 30 }, (_, i) => ({ t: i, o: 5, h: 5, l: 5, c: 5 }));
  assert.deepEqual(turnsOf(still, 3), []);
  assert.deepEqual(turnsOf(still, 0), []);
});

// ---------- Tolerance ----------

test('the tolerance is a share of the ATR inside the floor and the cap', () => {
  const bars = barsOf(zigzag(40, 100, 110, 10));
  const atr = atrOf(bars);
  assert.ok(atr > 1 && atr < 1.3);
  const rule = LEVEL_RULES['1h'];
  assert.equal(toleranceOf(bars, 100, rule), atr * 0.25);
  assert.equal(toleranceOf(bars, 100, { ...rule, atrShare: 10 }), 1);
  assert.equal(toleranceOf(bars, 100, { ...rule, atrShare: 0.001 }), 0.1);
  assert.equal(atrOf(bars.slice(0, 10)), null);
});

// ---------- Levels ----------

test('a market swinging between two prices has two levels, each touch counted', () => {
  const bars = barsOf(zigzag(141, 100, 110, 10));
  const read = frameLevels(bars, '1h', after(bars));
  assert.equal(read.state, 'ok');
  assert.equal(read.levels.length, 2);
  const [low, high] = read.levels;
  assert.equal(low.price, 99.9);
  assert.equal(low.lows, low.touches);
  assert.ok(low.touches >= 6);
  assert.equal(high.price, 110.1);
  assert.equal(high.highs, high.touches);
  assert.ok(high.touches >= 6);
  assert.deepEqual(high.frames, ['1h']);
  assert.ok(high.first < high.last);
});

test('turns closer than the band join one level; farther apart they are two', () => {
  // Peaks at 110.1 and 110.3 alternate: within a band of 2 × 0.3 they are one level, its price the middle turn.
  const path = zigzag(141, 100, 110, 10).map((p, k) => (Math.floor(k / 20) % 2 && p > 109 ? p + (p - 109) * 0.2 : p));
  const bars = barsOf(path);
  const read = frameLevels(bars, '1h', after(bars));
  const tops = read.levels.filter((l) => l.price > 105);
  assert.equal(tops.length, 1);
  assert.ok(tops[0].high > tops[0].low);
  assert.ok(tops[0].touches >= 6);
  // A floor tight enough and no ATR share: the two heights stand apart.
  const tight = frameLevels(bars, '1h', after(bars), { ...LEVEL_RULES['1h'], atrShare: 0, floorPct: 0.05 });
  assert.equal(tight.levels.filter((l) => l.price > 105).length, 2);
});

test('one swing is never two touches: turns of a level closer than the window count once', () => {
  // An outside candle: both a high and a low turn of the same candle, at prices within the band.
  const bars = [];
  for (let i = 0; i < 60; i += 1) bars.push({ t: T0 + i * HOUR_MS, o: 100, h: 100.3, l: 99.7, c: 100 });
  bars[30] = { t: T0 + 30 * HOUR_MS, o: 100, h: 100.4, l: 99.6, c: 100 };
  const read = frameLevels(bars, '1h', after(bars), { ...LEVEL_RULES['1h'], floorPct: 0.5 });
  assert.equal(read.state, 'ok');
  assert.deepEqual(read.levels, []);
});

test('too few candles — no levels, said as such', () => {
  const bars = barsOf(zigzag(40, 100, 110, 10));
  const read = frameLevels(bars, '1h', after(bars));
  assert.equal(read.state, 'few');
  assert.deepEqual(read.levels, []);
  assert.equal(read.tolerance, null);
  // A market just listed: few candles, none missing — few, not thin.
  assert.equal(frameLevels(bars.slice(0, 1), '1h', after(bars)).state, 'few');
  assert.equal(frameLevels([], '1h', after(bars)).state, 'few');
  // The running candle is not a candle yet: 48 closed are needed, 48 read with one still running is 47.
  const just = barsOf(zigzag(49, 100, 110, 10));
  assert.equal(frameLevels(just, '1h', after(just)).state, 'ok');
  assert.equal(frameLevels(just, '1h', just.at(-1).t + 1).state, 'few');
});

test('a thin market — candles missing or of one price — has no levels', () => {
  const bars = barsOf(zigzag(141, 100, 110, 10));
  // Two thirds of the hours without a trade: the venue gives no candle for them.
  const gaps = bars.filter((_, i) => i % 3 === 0);
  assert.ok(thinShareOf(gaps, HOUR_MS) > 0.6);
  assert.equal(frameLevels(gaps, '1h', after(gaps)).state, 'thin');
  // Most hours a single print: no range.
  const prints = bars.map((b, i) => (i % 4 === 0 ? b : { ...b, h: b.c, l: b.c, o: b.c }));
  assert.ok(thinShareOf(prints, HOUR_MS) > 0.7);
  assert.equal(frameLevels(prints, '1h', after(prints)).state, 'thin');
  assert.equal(thinShareOf([], HOUR_MS), 1);
  assert.equal(thinShareOf(bars, HOUR_MS), 0);
});

test('levels of two frames closer than the wider band are one: the higher frame’s price, the most touches', () => {
  const hour = { frame: '1h', state: 'ok', tolerance: 0.3, close: 105, levels: [{ price: 100.05, low: 99.9, high: 100.2, touches: 5, highs: 0, lows: 5, first: 10, last: 50, frames: ['1h'] }] };
  const four = { frame: '4h', state: 'ok', tolerance: 0.6, close: 105, levels: [{ price: 100.4, low: 100.1, high: 100.6, touches: 3, highs: 1, lows: 2, first: 5, last: 40, frames: ['4h'] }, { price: 110, low: 110, high: 110, touches: 2, highs: 2, lows: 0, first: 1, last: 2, frames: ['4h'] }] };
  const day = { frame: '1d', state: 'few', tolerance: null, close: null, levels: [] };
  const joined = joinLevels([hour, four, day]);
  assert.equal(joined.length, 2);
  assert.deepEqual(joined[0], { price: 100.4, low: 99.9, high: 100.6, touches: 5, highs: 0, lows: 5, first: 5, last: 50, frames: ['1h', '4h'] });
  assert.equal(joined[1].price, 110);
  assert.deepEqual(joinLevels([]), []);
});

test('a chart shows the nearest levels each side of the price, within reach', () => {
  const at = (price, touches = 2) => ({ price, low: price, high: price, touches, highs: 1, lows: 1, first: 0, last: 0, frames: ['1h'] });
  const levels = [at(80), at(95), at(97), at(99), at(100.5), at(102), at(104), at(130)];
  const near = levelsNear(levels, 100);
  assert.deepEqual(near.above.map((l) => l.price), [100.5, 102]);
  assert.deepEqual(near.below.map((l) => l.price), [99, 97]);
  assert.deepEqual(levelsNear(levels, 100, { each: 5, withinPct: 3 }).below.map((l) => l.price), [99, 97]);
  assert.deepEqual(levelsNear(levels, 0), { above: [], below: [] });
});

test('the nearest level: 0 inside its band, else the gap to its edge in percent', () => {
  const levels = [
    { price: 100, low: 99.5, high: 100.5, touches: 2, highs: 2, lows: 0, first: 0, last: 0, frames: ['1h'] },
    { price: 110, low: 110, high: 110, touches: 4, highs: 2, lows: 2, first: 0, last: 0, frames: ['4h'] },
  ];
  assert.equal(nearestLevel(levels, 100.2).pct, 0);
  const near = nearestLevel(levels, 102);
  assert.equal(near.level.price, 100);
  assert.ok(Math.abs(near.pct - (1.5 / 102) * 100) < 1e-9);
  assert.equal(nearestLevel([], 100), null);
});

// ---------- Trend lines ----------

test('a rising channel gives a support line through its lows and a line through its highs', () => {
  const bars = barsOf(zigzag(141, 100, 108, 10, 2));
  const now = after(bars);
  const lines = frameLines(bars, '1h', now);
  const support = lines.find((l) => l.kind === 'support');
  const resistance = lines.find((l) => l.kind === 'resistance');
  assert.ok(support && resistance);
  assert.ok(support.touches >= 3);
  // Lows rise by 2 every 20 hours: the line's price now continues that.
  const slope = (support.to.price - support.from.price) / (support.to.t - support.from.t);
  assert.ok(Math.abs(slope * 20 * HOUR_MS - 2) < 1e-9);
  assert.ok(lineAt(support, now) > support.to.price);
  assert.ok(lineAt(resistance, now) > lineAt(support, now));
});

test('a close beyond the line breaks it; a flat swing has no sloped line at all', () => {
  const path = zigzag(141, 100, 108, 10, 2);
  path.push(path.at(-1) - 6, path.at(-1) - 6.5);
  const broken = barsOf(path);
  assert.equal(frameLines(broken, '1h', after(broken)).find((l) => l.kind === 'support'), undefined);
  const flat = barsOf(zigzag(141, 100, 110, 10));
  assert.deepEqual(frameLines(flat, '1h', after(flat)), []);
  const few = barsOf(zigzag(30, 100, 108, 5, 2));
  assert.deepEqual(frameLines(few, '1h', after(few)), []);
});

test('the chart shows one line of each kind: most touches, then the higher frame, near the price', () => {
  const line = (kind, frame, touches, price) => ({ kind, frame, from: { t: 0, price }, to: { t: 1, price }, touches, last: 1, tolerance: 0.1 });
  // Flat lines here only to pick among: a line's price now is its price.
  const lines = [line('support', '1h', 4, 99), line('support', '4h', 4, 98), line('support', '1d', 3, 97), line('resistance', '1h', 3, 140)];
  const shown = shownLines(lines, 100, 2);
  assert.deepEqual(shown.map((l) => [l.kind, l.frame]), [['support', '4h']]);
  assert.deepEqual(shownLines(lines, 0, 2), []);
});

// ---------- The day ----------

test('the day’s high and low: today’s hours (UTC) and the prices seen since', () => {
  const day = Math.floor(T0 / DAY_MS) * DAY_MS + 3 * DAY_MS;
  const hours = [
    { t: day - HOUR_MS, o: 1, h: 200, l: 1, c: 1 },
    { t: day, o: 100, h: 105, l: 98, c: 101 },
    { t: day + HOUR_MS, o: 101, h: 103, l: 97, c: 102 },
    { t: day + 5 * HOUR_MS, o: 1, h: 999, l: 1, c: 1 },
  ];
  const now = day + 2 * HOUR_MS + 5;
  assert.deepEqual(dayRangeOf(hours, now), { high: 105, low: 97, from: day });
  assert.deepEqual(dayRangeOf(hours, now, { high: 106, low: 99 }), { high: 106, low: 97, from: day });
  assert.equal(dayRangeOf([], now), null);
  assert.deepEqual(dayRangeOf([], now, { high: 5, low: 4 }), { high: 5, low: 4, from: day });
});

// ---------- Big orders ----------

/** A book around 100: bids under, asks over, each level `usd` worth unless named. */
function bookOf(rows = {}) {
  const side = (from, step) => Array.from({ length: 20 }, (_, i) => {
    const price = Number((from + step * i).toFixed(2));
    const usd = rows[price] ?? 10_000;
    return { price, size: usd / price };
  });
  return { bids: side(99.9, -0.1), asks: side(100.1, 0.1) };
}

test('the floor of a big order: the largest of five times the average level, a share of the day and the least dollars', () => {
  const book = bookOf();
  assert.ok(Math.abs(bigOrderFloor(book, null) - 50_000) < 1e-6);
  assert.equal(bigOrderFloor(book, 1e9), 500_000);
  assert.equal(bigOrderFloor({ bids: [], asks: [] }, null), BIG_ORDER.minUsd);
});

test('a big order is a level over the floor near the middle of the book', () => {
  const book = bookOf({ 99.5: 400_000, 101: 300_000 });
  assert.equal(midOf(book), 100);
  const floor = bigOrderFloor(book, null);
  const found = bigOrdersOf(book, floor);
  assert.deepEqual(found.map((o) => [o.side, o.price]), [['bid', 99.5], ['ask', 101]]);
  assert.ok(Math.abs(found[0].pct + 0.5) < 1e-9);
  assert.deepEqual(bigOrdersOf(book, floor, { ...BIG_ORDER, withinPct: 0.2 }), []);
  assert.equal(midOf({ bids: [], asks: [{ price: 1, size: 1 }] }), null);
});

test('a big order is shown once it has stood; its life restarts when its dollars change by more than half', () => {
  let track = NO_BIG_TRACK;
  const step = (book, at) => {
    const r = trackBigOrders(track, book, null, at);
    track = r.track;
    return r.shown;
  };
  assert.deepEqual(step(bookOf({ 99.5: 400_000 }), 0), []);
  const shown = step(bookOf({ 99.5: 450_000 }), 6_000);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].since, 0);
  assert.equal(shown[0].eatMs, null);
  // Down to 150 000 — less than half of what it was first seen with: a new order, its life from now.
  assert.deepEqual(step(bookOf({ 99.5: 150_000 }), 7_000), []);
  assert.equal(step(bookOf({ 99.5: 150_000 }), 13_000)[0].since, 7_000);
});

test('a big order away for a moment keeps its life; away longer it is gone', () => {
  let track = NO_BIG_TRACK;
  const step = (book, at) => {
    const r = trackBigOrders(track, book, 2e8, at);
    track = r.track;
    return r.shown;
  };
  const big = bookOf({ 100.5: 900_000 });
  step(big, 0);
  assert.equal(step(big, 5_000)[0].since, 0);
  assert.deepEqual(step(bookOf(), 6_000), []);
  assert.equal(step(big, 9_000)[0].since, 0);
  step(bookOf(), 10_000);
  step(bookOf(), 17_000);
  assert.equal(track.size, 0);
  assert.deepEqual(step(big, 18_000), []);
  // A book with no middle says nothing of the orders: away from now.
  step(big, 30_000);
  step({ bids: [], asks: [] }, 31_000);
  assert.ok([...track.values()].every((t) => t.awayFrom === 31_000));
});

test('the time to eat an order: its dollars at the day’s usual pace', () => {
  assert.equal(eatMsOf(1_000_000, 24_000_000), HOUR_MS);
  assert.equal(eatMsOf(1_000_000, null), null);
  assert.equal(eatMsOf(0, 1e6), null);
});

// ---------- All of it ----------

test('a market’s reading: each frame’s state, the levels joined, the lines', () => {
  const hours = barsOf(zigzag(141, 100, 110, 10));
  const fours = barsOf(zigzag(61, 100, 110, 6), { ms: 4 * HOUR_MS });
  const now = Math.max(after(hours), after(fours, 4 * HOUR_MS));
  const read = levelsReading({ '1h': hours, '4h': fours, '1d': barsOf(zigzag(10, 100, 110, 3), { ms: DAY_MS }) }, now);
  assert.deepEqual(read.frames, { '1h': 'ok', '4h': 'ok', '1d': 'few' });
  assert.ok(read.levels.some((l) => l.frames.includes('1h') && l.frames.includes('4h')));
  assert.deepEqual(read.lines, []);
  assert.deepEqual(levelsReading({}, now), { frames: { '1h': null, '4h': null, '1d': null }, levels: [], lines: [] });
});
