import assert from "node:assert/strict";
import test from "node:test";

import {
  DAY_MS,
  DEFAULT_FILTER,
  HOUR_MS,
  LENS_SORT,
  LENSES,
  buyLevels,
  chanceAt,
  closesOf,
  figuresOf,
  hourAgo,
  inLens,
  moveScore,
  nextSort,
  passesFilter,
  passesUsd,
  pastDays,
  perpModel,
  pointsMove,
  screenClass,
  shownSide,
  sortRows,
  sparkOf,
  spreadCents,
  surgeOf,
  topChance,
  usualOf,
} from "./outcome-screen.ts";
import { perpChance } from "./radar.ts";

const NOW = Date.UTC(2026, 10, 30, 12, 0);
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

/** A row's facts, every figure known unless a test says otherwise. */
const facts = (over = {}) => ({
  key: "#100",
  cls: "sports",
  named: false,
  bid: 0.49,
  ask: 0.51,
  dayMid: 0.5,
  prevDay: 0.44,
  hourAgo: 0.48,
  volume: 20_000,
  usual: 5_000,
  passes: [2_500, 1_800],
  closesAt: NOW + 6 * HOUR_MS,
  model: null,
  price: false,
  ...over,
});

test("chance is the middle of a book no wider than 10 points; wider, one-sided or empty — none", () => {
  near(topChance(0.4, 0.42), 0.41);
  near(topChance(0.45, 0.55), 0.5);
  assert.equal(topChance(0.4, 0.51), null);
  assert.equal(topChance(0.4, null), null);
  assert.equal(topChance(0.6, 0.5), null);
  near(spreadCents(0.412, 0.418), 0.6);
  assert.equal(spreadCents(null, 0.5), null);
});

test("moves are points of chance, never percent of the price", () => {
  near(pointsMove(0.47, 0.41), 6);
  near(pointsMove(0.05, 0.1), -5);
  assert.equal(pointsMove(0.4, null), null);
  // 41% → 47% is six points, though the price rose by 14.6%.
  assert.ok(Math.abs(pointsMove(0.47, 0.41) - 14.6) > 8);
});

test("a row shows Yes, or of two named sides the one at even or better", () => {
  assert.equal(shownSide(0.3, false), 0);
  assert.equal(shownSide(0.3, true), 1);
  assert.equal(shownSide(0.5, true), 0);
  assert.equal(shownSide(null, true), 0);
});

test("the chance an hour ago, between the closes around it", () => {
  const candles = [
    { t: NOW - 3 * HOUR_MS, T: NOW - 2 * HOUR_MS - 1, o: 0.4, c: 0.42, v: 100 },
    { t: NOW - 2 * HOUR_MS, T: NOW - HOUR_MS - 1, o: 0.42, c: 0.44, v: 100 },
    { t: NOW - HOUR_MS, T: NOW - 1, o: 0.44, c: 0.5, v: 100 },
    // The running candle ends ahead of now: its point stands at now.
    { t: NOW, T: NOW + HOUR_MS - 1, o: 0.5, c: 0.52, v: 10 },
  ];
  const points = closesOf(candles, NOW);
  assert.equal(points.at(-1).t, NOW);
  near(hourAgo(points, NOW), 0.44, 1e-6);
  near(chanceAt(points, NOW - 1.5 * HOUR_MS), 0.43, 1e-4);
  // Before the first close by more than an hour: not known; within it, the first close.
  assert.equal(chanceAt(points, NOW - 6 * HOUR_MS), null);
  near(chanceAt(points, NOW - 2.5 * HOUR_MS), 0.42);
  assert.equal(chanceAt([], NOW), null);
});

test("the row's small chart ends at the chance now; without history, the day's first price and now", () => {
  const points = Array.from({ length: 30 }, (_, i) => ({ t: NOW - (29 - i) * HOUR_MS, p: 0.3 + i * 0.01 }));
  const spark = sparkOf(points, NOW, 0.6, 0.31);
  assert.equal(spark.length, 25);
  near(spark.at(-1), 0.6);
  assert.deepEqual(sparkOf([], NOW, 0.6, 0.31), [0.31, 0.6]);
  assert.deepEqual(sparkOf([], NOW, null, 0.31), []);
});

test("the usual day is the median of whole past days, priced at each candle's middle", () => {
  // Seven days of hourly candles: 100 shares an hour at 50¢ — $1,200 a day — and $6,000 on the third day back.
  const candles = [];
  for (let h = 7 * 24; h >= 1; h -= 1) {
    const t = NOW - h * HOUR_MS;
    const third = t >= NOW - 3 * DAY_MS && t < NOW - 2 * DAY_MS;
    candles.push({ t, T: t + HOUR_MS - 1, o: 0.5, c: 0.5, v: third ? 500 : 100 });
  }
  const days = pastDays(candles, NOW);
  assert.equal(days.length, 6);
  near(days[0], 1_200);
  near(days[1], 6_000);
  near(usualOf(days), 1_200);
  // Listed two days ago: one whole past day, so no usual.
  const young = candles.filter((c) => c.t >= NOW - 2 * DAY_MS);
  assert.equal(pastDays(young, NOW).length, 1);
  assert.equal(usualOf(pastDays(young, NOW)), null);
  near(usualOf([1, 2, 3, 4]), 2.5);
});

test("the day against its usual; a usual under $100 counts as $100", () => {
  near(surgeOf(12_000, 4_000), 3);
  near(surgeOf(5_000, 0), 50);
  assert.equal(surgeOf(5_000, null), null);
  assert.equal(surgeOf(null, 4_000), null);
});

test("passes up to — whole levels under the 1% line, the next one to where the average reaches it", () => {
  // Asks at 50¢ (1,000 shares) and 50.4¢ (1,000): both under 50.5¢ — all $1,004 pass.
  near(passesUsd([{ price: 0.5, size: 1000 }, { price: 0.504, size: 1000 }]), 1004);
  // A third level at 51¢: the average may reach 50.5¢. Shares 2,000 cost $1,004; x more at 51¢: (1004 + .51x)/(2000 + x) = .505 → x = 1,200.
  near(passesUsd([{ price: 0.5, size: 1000 }, { price: 0.504, size: 1000 }, { price: 0.51, size: 5000 }]), 1004 + 0.51 * 1200, 1e-6);
  assert.equal(passesUsd([]), 0);
  assert.equal(passesUsd(null), null);
  // A No buy fills against the bids, each at one less its price, best first.
  const levels = buyLevels({ bids: [{ price: 0.6, size: 10 }, { price: 0.62, size: 5 }], asks: [] }, 1);
  assert.deepEqual(levels.map((l) => Number(l.price.toFixed(3))), [0.38, 0.4]);
});

test("the perp's model is the radar's, from the perp's price, level, time and volatility", () => {
  const input = { price: 100_000, level: 102_000, closesAt: NOW + 6 * HOUR_MS, vol: 0.5, now: NOW };
  near(perpModel(input), perpChance({ price: 100_000, level: 102_000, msLeft: 6 * HOUR_MS, vol: 0.5 }));
  assert.equal(perpModel({ ...input, vol: null }), null);
  assert.equal(perpModel({ ...input, closesAt: NOW + 10_000 }), null);
});

test("a row's figures are of its shown side", () => {
  const f = figuresOf(facts(), NOW);
  near(f.chance, 0.5);
  near(f.move1h, 2);
  near(f.move24h, 6);
  near(f.surge, 4);
  near(f.spread, 2);
  assert.equal(f.passes, 2_500);
  assert.equal(f.leftMs, 6 * HOUR_MS);
  assert.equal(f.thin, false);
  // Two teams, the first at 30%: the row shows the second at 70%, its moves and its buy turned round.
  const t = figuresOf(facts({ named: true, bid: 0.29, ask: 0.31, hourAgo: 0.33, prevDay: 0.4 }), NOW);
  assert.equal(t.side, 1);
  near(t.chance, 0.7);
  near(t.move1h, 3);
  near(t.move24h, 10);
  assert.equal(t.passes, 1_800);
  // Before a book is read: the venue's middle of the day; a book wider than 10 points: thin, no chance.
  near(figuresOf(facts({ bid: null, ask: null, dayMid: 0.62 }), NOW).chance, 0.62);
  assert.equal(figuresOf(facts({ bid: 0.3, ask: 0.6 }), NOW).thin, true);
  // Nothing quoted, nothing traded: quiet.
  assert.equal(figuresOf(facts({ bid: null, ask: null, dayMid: null, volume: 0 }), NOW).quiet, true);
});

test("against the perp — the event's chance less the model's, in points, price events only", () => {
  const f = figuresOf(facts({ price: true, model: 0.42 }), NOW);
  near(f.perpGap, 8);
  assert.equal(figuresOf(facts({ price: false, model: 0.42 }), NOW).perpGap, null);
  assert.equal(inLens(f, "perp", true), true);
  assert.equal(inLens(figuresOf(facts({ price: true, model: 0.495 }), NOW), "perp", true), false);
});

test("each lens picks by its own figure", () => {
  const f = (over) => figuresOf(facts(over), NOW);
  assert.equal(inLens(f({ hourAgo: 0.495, prevDay: 0.49 }), "moving"), false);
  assert.equal(inLens(f({ hourAgo: 0.485, prevDay: 0.5 }), "moving"), true);
  assert.equal(inLens(f({ hourAgo: null, prevDay: 0.46 }), "moving"), true);
  assert.equal(inLens(f({ usual: 15_000 }), "surge"), false);
  assert.equal(inLens(f({ volume: 900, usual: 100 }), "surge"), false);
  assert.equal(inLens(f({}), "surge"), true);
  assert.equal(inLens(f({ closesAt: NOW + 2 * DAY_MS }), "soon"), false);
  assert.equal(inLens(f({}), "soon"), true);
  assert.equal(inLens(f({ closesAt: NOW - 1 }), "soon"), false);
  assert.equal(inLens(f({ bid: 0.495, ask: 0.505 }), "size"), true);
  assert.equal(inLens(f({}), "size"), false); // a 2¢ spread
  assert.equal(inLens(f({ bid: 0.495, ask: 0.505, passes: [400, 400] }), "size"), false);
  assert.equal(inLens(f({ bid: 0.93, ask: 0.95 }), "decided"), true);
  assert.equal(inLens(f({ bid: 0.05, ask: 0.07, named: true }), "decided"), true);
  assert.equal(inLens(f({ bid: 0.05, ask: 0.07 }), "decided"), false);
  assert.equal(inLens(f({ bid: 0.53, ask: 0.55 }), "even"), true);
  assert.equal(inLens(f({ bid: 0.57, ask: 0.59 }), "even"), false);
  // A thin market is in no lens.
  for (const lens of LENSES) assert.equal(inLens(f({ bid: 0.3, ask: 0.6 }), lens, true), false, lens);
});

test("moves rank an hour's points four times a day's", () => {
  assert.equal(moveScore({ move1h: -3, move24h: 8 }), 3);
  assert.equal(moveScore({ move1h: 1, move24h: -20 }), 5);
  assert.equal(moveScore({ move1h: null, move24h: null }), null);
});

test("sorting — by size of a move, rows without the figure last, ties by volume", () => {
  const row = (key, over) => ({ key, figures: figuresOf(facts(over), NOW) });
  const rows = [row("a", { hourAgo: 0.47 }), row("b", { hourAgo: null, volume: 9 }), row("c", { hourAgo: 0.55 }), row("d", { hourAgo: null, volume: 99 })];
  assert.deepEqual(sortRows(rows, { key: "move1h", dir: "desc" }).map((r) => r.key), ["c", "a", "d", "b"]);
  assert.deepEqual(sortRows(rows, { key: "move1h", dir: "asc" }).map((r) => r.key), ["a", "c", "d", "b"]);
  const soon = [row("x", { closesAt: NOW + 5 * HOUR_MS }), row("y", { closesAt: NOW + HOUR_MS }), row("z", { closesAt: null })];
  assert.deepEqual(sortRows(soon, LENS_SORT.soon).map((r) => r.key), ["y", "x", "z"]);
  assert.deepEqual(nextSort({ key: "volume", dir: "desc" }, "volume"), { key: "volume", dir: "asc" });
  assert.deepEqual(nextSort({ key: "volume", dir: "desc" }, "left"), { key: "left", dir: "asc" });
  for (const lens of LENSES) assert.ok(LENS_SORT[lens], lens);
  // Word columns: the alphabet, any case.
  const titled = [{ ...row("1", {}), title: "lakers vs Celtics", cls: "sports" }, { ...row("2", {}), title: "BTC above $110,000", cls: "crypto" }];
  assert.deepEqual(sortRows(titled, { key: "title", dir: "asc" }).map((r) => r.key), ["2", "1"]);
  assert.deepEqual(sortRows(titled, { key: "cls", dir: "desc" }).map((r) => r.key), ["1", "2"]);
  assert.deepEqual(nextSort({ key: "volume", dir: "desc" }, "title"), { key: "title", dir: "asc" });
});

test("the filter — classes, words, volume floor, thin markets hidden unless asked", () => {
  const row = (over, cls = "sports", words = "Eagles vs Cowboys") => ({ cls, words, figures: figuresOf(facts(over), NOW) });
  assert.equal(passesFilter(row({}), DEFAULT_FILTER), true);
  assert.equal(passesFilter(row({}), { ...DEFAULT_FILTER, classes: ["crypto"] }), false);
  assert.equal(passesFilter(row({}, "crypto"), { ...DEFAULT_FILTER, classes: ["crypto", "rate"] }), true);
  assert.equal(passesFilter(row({}), { ...DEFAULT_FILTER, query: "cowb EAG" }), true);
  assert.equal(passesFilter(row({}), { ...DEFAULT_FILTER, query: "lakers" }), false);
  assert.equal(passesFilter(row({}), { ...DEFAULT_FILTER, minVolume: 50_000 }), false);
  const thin = row({ bid: 0.2, ask: 0.6 });
  assert.equal(passesFilter(thin, DEFAULT_FILTER), false);
  assert.equal(passesFilter(thin, { ...DEFAULT_FILTER, thin: true }), true);
});

test("classes — rate decisions are economics; politics and the rest are other", () => {
  assert.equal(screenClass("sports"), "sports");
  assert.equal(screenClass("crypto"), "crypto");
  assert.equal(screenClass("markets"), "markets");
  assert.equal(screenClass("economics"), "rate");
  assert.equal(screenClass("politics"), "other");
  assert.equal(screenClass(""), "other");
});
