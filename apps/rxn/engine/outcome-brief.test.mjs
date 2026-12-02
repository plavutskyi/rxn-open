import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BRIEF_TYPICAL_USD,
  briefRates,
  clockOf,
  costOf,
  fieldOf,
  leastBuyUsd,
  outcomeBrief,
  priceAt,
  priceOf,
  reachCandles,
  reachOf,
  risksOf,
  sideHistory,
  SHORT_LEFT_MS,
} from "./outcome-brief.ts";
import { outcomeSaleRate } from "./outcome-position.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 30, 12, 0);
const RATES = briefRates(false);
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

/** A book of even levels a cent apart from `bid` down and `ask` up, `size` shares each. */
const ladder = (bid, ask, size = 500, depth = 10) => ({
  bids: Array.from({ length: depth }, (_, i) => ({ price: Math.round((bid - i * 0.01) * 1e5) / 1e5, size })).filter((l) => l.price > 0),
  asks: Array.from({ length: depth }, (_, i) => ({ price: Math.round((ask + i * 0.01) * 1e5) / 1e5, size })).filter((l) => l.price < 1),
});
/** Hourly points of a path for a week back from NOW. */
const week = (pAt) => Array.from({ length: 7 * 24 }, (_, i) => ({ t: NOW - (7 * 24 - 1 - i) * HOUR - 1, p: pAt(i) }));

test("the clock: time left, short in the last hour, a contest under way, settling once past", () => {
  assert.deepEqual(clockOf(NOW, NOW + 3 * HOUR), { left: 3 * HOUR, started: false, over: false, short: false });
  assert.equal(clockOf(NOW, NOW + MIN).short, true, "a minute to the end is short");
  assert.equal(clockOf(NOW, NOW + SHORT_LEFT_MS).short, true);
  assert.equal(clockOf(NOW, NOW + SHORT_LEFT_MS + 1).short, false);
  assert.equal(clockOf(NOW, NOW + 2 * HOUR, NOW - 30 * MIN).started, true);
  assert.deepEqual(clockOf(NOW, NOW - 1), { left: 0, started: false, over: true, short: false });
  assert.deepEqual(clockOf(NOW, null), { left: null, started: false, over: false, short: false });
});

test("the price: moves over an hour, a day and a week, the week's high and low; the second side the rest of the first", () => {
  const points = week((i) => 0.4 + i / 1000);
  const p = priceOf(points, 0.6, NOW);
  near(p.now, 0.6);
  near(p.hour, 0.6 - (0.4 + 166 / 1000));
  near(p.day, 0.6 - (0.4 + 143 / 1000));
  near(p.week, 0.6 - 0.4);
  near(p.high, 0.6);
  near(p.low, 0.4);
  const no = priceOf(sideHistory(points, 1), 0.4, NOW);
  near(no.week, 0.4 - 0.6, 1e-9);
  near(no.high, 0.6);
  near(no.low, 0.4);
});

test("the price: a path too short for a span says nothing of it; no chance and no path — no card", () => {
  const fresh = [{ t: NOW - 3 * HOUR, p: 0.5 }, { t: NOW - HOUR, p: 0.55 }];
  const p = priceOf(fresh, 0.57, NOW);
  near(p.hour, 0.02);
  assert.equal(p.day, null);
  assert.equal(p.week, null);
  assert.equal(priceOf([], null, NOW), null);
  near(priceOf(fresh, null, NOW).now, 0.55, 1e-12);
  assert.equal(priceAt([], NOW, HOUR), null);
});

test("the reach: the candles and the history counted follow the time left; under five minutes, none", () => {
  assert.equal(reachCandles(4 * MIN), null);
  assert.equal(reachCandles(30 * MIN).interval, "1m");
  assert.equal(reachCandles(5 * HOUR).interval, "5m");
  assert.equal(reachCandles(2 * DAY).interval, "1h");
  assert.equal(reachCandles(10 * DAY).interval, "4h");
  assert.equal(reachCandles(90 * DAY).interval, "1d");
  for (const left of [10 * MIN, 5 * HOUR, 2 * DAY, 10 * DAY, 90 * DAY]) {
    const c = reachCandles(left);
    assert.ok(c.back / Math.max(left, c.ms) >= 5, `history for ${left}`);
    assert.ok(c.back / c.ms <= 5000, "within one candle read");
  }
});

/** Hourly candles whose close alternates up 4 % and back: every one-hour window moves ±4 %. */
const zigzag = (n) => Array.from({ length: n }, (_, i) => {
  const c = i % 2 === 0 ? 100 : 104;
  return { t: NOW - (n - i) * HOUR, h: c * 1.001, l: c * 0.999, c };
});

test("the reach above a level: the share of past windows whose move ended past the move needed", () => {
  const candles = zigzag(200);
  const up = reachOf({ kind: "above", spot: 100, target: 103, left: HOUR, candles, ms: HOUR });
  near(up.need, 0.03);
  assert.equal(up.windows, 199);
  near(up.yesShare, 100 / 199, 1e-12, "half the windows rose 4 %");
  const two = reachOf({ kind: "above", spot: 100, target: 103, left: 2 * HOUR, candles, ms: HOUR });
  assert.equal(two.yesShare, 0, "over two hours it always came back");
  const down = reachOf({ kind: "above", spot: 100, target: 97, left: HOUR, candles, ms: HOUR });
  near(down.need, -0.03);
  near(down.yesShare, 100 / 199, 1e-12, "from the top it fell 3.8 %, past the 3 % it may lose");
});

test("the reach of a touch: the window's high (or low) reaching the level on the way, not only its end", () => {
  const candles = Array.from({ length: 120 }, (_, i) => ({ t: NOW - (120 - i) * HOUR, h: 106, l: 99, c: 100 }));
  const touch = reachOf({ kind: "touch", spot: 100, target: 105, left: 3 * HOUR, candles, ms: HOUR });
  assert.equal(touch.yesShare, 1, "every window's high reaches 5 % over its start");
  const above = reachOf({ kind: "above", spot: 100, target: 105, left: 3 * HOUR, candles, ms: HOUR });
  assert.equal(above.yesShare, 0, "no window ends there");
  const below = reachOf({ kind: "touch", spot: 100, target: 98, left: 3 * HOUR, candles, ms: HOUR });
  assert.equal(below.yesShare, 0, "the lows never reach −2 %");
});

test("the reach: too little history — the distance, never a share", () => {
  const r = reachOf({ kind: "above", spot: 100, target: 110, left: 30 * HOUR, candles: zigzag(100), ms: HOUR });
  near(r.need, 0.1);
  assert.equal(r.yesShare, null, "100 hours hold barely three 30-hour windows apart");
  assert.equal(reachOf({ kind: "above", spot: 0, target: 1, left: HOUR, candles: [], ms: HOUR }), null);
});

test("the cost: shares, payout, fees in and out, slip, break-even — as the ticket prices a market buy", () => {
  const book = { bids: [{ price: 0.61, size: 1000 }], asks: [{ price: 0.62, size: 100 }, { price: 0.63, size: 1000 }] };
  const c = costOf({ usd: 100, book, feeScale: 1, rates: RATES });
  /* $100 walks 100 at 62¢ ($62) and 60 at 63¢ ($37.80); the order names 63.63¢, and 157 shares fit under it. */
  assert.equal(c.shares, 157);
  near(c.notional, 100 * 0.62 + 57 * 0.63, 1e-9);
  near(c.average, c.notional / 157, 1e-12);
  near(c.best, 0.62);
  near(c.slip, c.average - 0.62, 1e-12);
  assert.equal(c.rxnIn, 0, "RXN takes nothing on a buy at a rate of 0");
  near(c.paid, c.notional);
  const sale = outcomeSaleRate(1);
  near(c.settleFee, 157 * sale);
  near(c.payout, 157 * (1 - sale));
  assert.deepEqual(c.exitRate, { hyperliquid: sale, rxn: RATES.rxnSell });
  assert.ok(c.breakEven > c.average && c.breakEven < 0.63, `${c.breakEven}`);
  assert.ok(157 * c.breakEven * (1 - sale - RATES.rxnSell) >= c.paid - 1e-9, "selling at the break-even gives back what was paid");
  const out = 157 * 0.61;
  near(c.exitNow.net, out * (1 - sale - RATES.rxnSell), 1e-9);
  near(c.exitNow.loss, c.paid - c.exitNow.net, 1e-9);
  assert.equal(c.exitNow.all, true);
  assert.equal(c.short, false);
  assert.equal(c.belowLeast, null);
});

test("the cost with RXN's rate on a buy: the fee on top, the shares still within the dollars", () => {
  const c = costOf({ usd: 100, book: ladder(0.49, 0.5), feeScale: 1, rates: { rxnBuy: 0.0005, rxnSell: 0.0005 } });
  near(c.rxnIn, c.notional * 0.0005);
  assert.ok(c.paid <= 100 + 1e-9);
  assert.equal(c.shares, Math.floor(100 / (0.505 * 1.0005)));
});

test("an empty book: no cost, and the brief says nobody quotes it", () => {
  assert.equal(costOf({ usd: 100, book: { bids: [], asks: [] }, feeScale: 1, rates: RATES }), null);
  assert.equal(costOf({ usd: 100, book: null, feeScale: 1, rates: RATES }), null);
  const b = outcomeBrief({ now: NOW, closesAt: NOW + DAY, chance: null, history: [], book: { bids: [], asks: [] }, usd: null, feeScale: 1, rates: RATES });
  assert.equal(b.cost, null);
  assert.equal(b.price, null);
  assert.deepEqual(b.risks, [{ kind: "empty" }]);
});

test("sellers only: the buy is priced, and leaving before the result is said impossible now", () => {
  const b = outcomeBrief({ now: NOW, closesAt: NOW + DAY, chance: null, history: [], book: { bids: [], asks: [{ price: 0.3, size: 5000 }] }, usd: 50, feeScale: 1, rates: RATES });
  assert.equal(b.cost.shares, Math.floor(50 / 0.303));
  assert.equal(b.cost.exitNow, null);
  assert.deepEqual(b.risks.map((r) => r.kind), ["no-bids", "all-or-nothing"]);
});

test("a thin book: leaving at once costs a big share of the stake — said with its figure", () => {
  const c = costOf({ usd: 100, book: { bids: [{ price: 0.4, size: 2000 }], asks: [{ price: 0.5, size: 2000 }] }, feeScale: 1, rates: RATES });
  const risks = risksOf({ book: { bids: [{ price: 0.4, size: 2000 }], asks: [{ price: 0.5, size: 2000 }] }, cost: c, clock: clockOf(NOW, NOW + DAY), chance: 0.45, external: null });
  const thin = risks.find((r) => r.kind === "thin");
  assert.ok(thin && thin.lossShare > 0.19 && thin.lossShare < 0.21, JSON.stringify(thin));
  const deep = costOf({ usd: 100, book: ladder(0.499, 0.5, 5000), feeScale: 1, rates: RATES });
  assert.ok(!risksOf({ book: ladder(0.499, 0.5, 5000), cost: deep, clock: clockOf(NOW, NOW + DAY), chance: 0.5, external: null }).some((r) => r.kind === "thin"));
});

test("a book too shallow for the dollars: the shares it holds, and the risk named", () => {
  const book = { bids: [{ price: 0.5, size: 50 }], asks: [{ price: 0.51, size: 40 }] };
  const c = costOf({ usd: 100, book, feeScale: 1, rates: RATES });
  assert.equal(c.shares, 40);
  assert.equal(c.short, true);
  assert.equal(risksOf({ book, cost: c, clock: clockOf(NOW, NOW + DAY), chance: 0.505, external: null })[0].kind, "depth");
});

test("a market a minute before its end: the time is the risk; once past, no cost and no risks", () => {
  const b = outcomeBrief({ now: NOW, closesAt: NOW + MIN, chance: 0.7, history: [], book: ladder(0.69, 0.7), usd: 20, feeScale: 1, rates: RATES });
  assert.equal(b.clock.short, true);
  assert.ok(b.risks.some((r) => r.kind === "short-time" && r.left === MIN));
  assert.equal(b.reach, null);
  const over = outcomeBrief({ now: NOW, closesAt: NOW - MIN, chance: 0.7, history: [], book: ladder(0.69, 0.7), usd: 20, feeScale: 1, rates: RATES });
  assert.equal(over.cost, null);
  assert.deepEqual(over.risks, []);
});

test("a price of 99¢: a win pays a cent a share over it, the edge said; a sale gives it back only a hair under $1", () => {
  const book = { bids: [{ price: 0.985, size: 5000 }], asks: [{ price: 0.99, size: 5000 }] };
  const c = costOf({ usd: 100, book, feeScale: 1, rates: RATES });
  assert.ok(c.average >= 0.99);
  assert.ok(c.payout - c.paid < 0.01 * c.shares, "a win pays at most a cent a share over the price");
  assert.ok(c.breakEven > c.average && c.breakEven < 0.995, String(c.breakEven));
  assert.equal(costOf({ usd: 100, book: { bids: [], asks: [{ price: 0.9989, size: 5000 }] }, feeScale: 1, rates: RATES }).breakEven, null, "fees out, no bid under $1 gives back 99.9¢");
  const risks = risksOf({ book, cost: c, clock: clockOf(NOW, NOW + DAY), chance: 0.9875, external: null });
  assert.ok(risks.some((r) => r.kind === "edge" && r.end === "high"));
});

test("a price of 1¢: the edge on the low end; whole shares and the least order still hold", () => {
  const book = { bids: [], asks: [{ price: 0.01, size: 100_000 }] };
  const c = costOf({ usd: 100, book, feeScale: 1, rates: RATES });
  assert.equal(c.shares, Math.floor(100 / 0.0101));
  assert.ok(c.payout > c.paid * 90, "a win pays about a hundred times");
  const risks = risksOf({ book, cost: c, clock: clockOf(NOW, NOW + DAY), chance: 0.01, external: null });
  assert.deepEqual(risks.map((r) => r.kind), ["no-bids", "edge", "all-or-nothing"]);
  assert.equal(risks[1].end, "low");
  const small = costOf({ usd: 5, book: ladder(0.49, 0.5), feeScale: 1, rates: RATES });
  assert.ok(small.belowLeast, "$5 is under the least order");
  assert.equal(small.belowLeast.usd, leastBuyUsd(ladder(0.49, 0.5).asks, 0));
  assert.ok(small.belowLeast.usd >= 10 && small.belowLeast.usd < 10.2, String(small.belowLeast.usd));
});

test("an outside source: named as a risk; the venue's own prices are not", () => {
  const c = costOf({ usd: 100, book: ladder(0.49, 0.5, 5000), feeScale: 1, rates: RATES });
  const kinds = (external) => risksOf({ book: ladder(0.49, 0.5, 5000), cost: c, clock: clockOf(NOW, NOW + DAY), chance: 0.495, external }).map((r) => r.kind);
  assert.deepEqual(kinds("ESPN"), ["external", "all-or-nothing"]);
  assert.deepEqual(kinds(null), ["all-or-nothing"]);
  assert.deepEqual(kinds(""), ["external", "all-or-nothing"], "decided off the venue with no source named: still said");
  const all = risksOf({ book: ladder(0.49, 0.5, 5000), cost: c, clock: clockOf(NOW, NOW + DAY), chance: 0.495, external: null }).at(-1);
  near(all.stake, c.paid);
});

test("a question of several outcomes: the chosen one's place and the chances' sum", () => {
  assert.deepEqual(fieldOf([0.41, 0.3, 0.22, 0.09], 1), { count: 4, rank: 2, sum: 0.41 + 0.3 + 0.22 + 0.09 });
  assert.deepEqual(fieldOf([0.5, null, 0.4], 1), { count: 3, rank: null, sum: 0.9 });
  assert.equal(fieldOf([0.5], 0), null, "one outcome is no field");
  assert.equal(fieldOf([0.5, 0.5], 2), null);
  const b = outcomeBrief({ now: NOW, closesAt: NOW + 30 * DAY, chance: 0.3, history: [], book: ladder(0.29, 0.31), usd: 100, feeScale: 1, rates: RATES, field: { chances: [0.41, 0.3, 0.22, 0.09], chosen: 1 } });
  assert.equal(b.field.rank, 2);
  assert.equal(b.field.count, 4);
});

test("the brief: the typical sum when none is typed; a price market's reach from the time left", () => {
  const b = outcomeBrief({ now: NOW, closesAt: NOW + HOUR, chance: 0.5, history: week(() => 0.5), book: ladder(0.49, 0.5, 5000), usd: null, feeScale: 1, rates: RATES, reach: { kind: "above", spot: 100, target: 103, candles: zigzag(200), ms: HOUR }, external: null });
  assert.equal(b.typed, false);
  assert.equal(b.cost.usd, BRIEF_TYPICAL_USD);
  near(b.reach.yesShare, 100 / 199, 1e-12);
  assert.equal(outcomeBrief({ now: NOW, closesAt: NOW + HOUR, chance: 0.5, history: [], book: null, usd: 25, feeScale: 1, rates: RATES }).typed, true);
});
