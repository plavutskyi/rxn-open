// A grid's position on isolated margin at any leverage, on its way through the range — where it is liquidated
// the first time, after how many orders, whether before its stop, and the worst said whole. Every figure is held against
// a walk of its own: the price moved through the range a small step at a time, each order filled at its line, the
// position, its average entry and its isolated margin counted after each fill, and the position liquidated at the first
// price where what it holds — the margin and the move against its entry — is no more than the maintenance margin. The
// walk counts none of it with the engine's formula.
import assert from "node:assert/strict";
import test from "node:test";

import { gridWorst, isolatedEnd, isolatedWorst, maintenanceAt, pathOrder } from "./grid-liquidation.ts";

/**
 * The walk: from the far end of the range (a long's top, a short's bottom) to its stop line, `steps` steps a range. Each
 * order fills as the price reaches its line; isolated, it puts up its value at the line over the leverage. Liquidated
 * where margin + (price − entry) × size (a short: the other way) ≤ size × price / (2 × the market's maximum).
 */
function walk({ side, entries, stopLine, leverage, maxLeverage, steps = 200_000 }) {
  const long = side === "long";
  const queue = [...entries].sort((a, b) => (long ? b.price - a.price : a.price - b.price));
  const from = queue[0].price;
  const step = Math.abs(from - stopLine) / steps;
  let size = 0;
  let cost = 0;
  let margin = 0;
  let filled = 0;
  for (let at = 0; at <= steps; at += 1) {
    const price = long ? from - at * step : from + at * step;
    while (filled < queue.length && (long ? price <= queue[filled].price : price >= queue[filled].price)) {
      size += queue[filled].size;
      cost += queue[filled].size * queue[filled].price;
      margin += (queue[filled].size * queue[filled].price) / leverage;
      filled += 1;
    }
    if (size === 0) continue;
    const entry = cost / size;
    const holds = margin + (long ? price - entry : entry - price) * size;
    if (holds <= (size * price) / (2 * maxLeverage)) return { liquidation: price, orders: filled, margin, step };
  }
  return { liquidation: null, orders: filled, margin, step };
}

/** A long grid's buy lines 1 900 … 2 080 (eleven lines to 2 100), 0.0106 ETH each; its stop a step under, at 1 880. */
const BUYS = Array.from({ length: 10 }, (_, i) => ({ price: 1_900 + 20 * i, size: 0.0106 }));
const SELLS = BUYS.map((e) => ({ ...e, price: e.price + 20 }));
const RATE = 0.00025;

const near = (a, b, within, what) => assert.ok(Math.abs(a - b) <= within, `${what}: ${a} against the walk's ${b} (within ${within})`);

/**
 * The engine's end against the walk's: as many orders, the price within a step. A liquidation that falls on the next
 * line itself (within a step of the walk) is either side of it: the walk may fill that order first.
 */
function sameEnd(end, w, what) {
  assert.equal(end.first, w.liquidation !== null, `${what}: liquidated before the stop`);
  if (!end.first) return;
  const last = end.path[end.orders - 1];
  const tie = Math.abs(last.liquidation - last.next) <= w.step;
  if (tie && w.orders === end.orders + 1) return;
  assert.equal(end.orders, w.orders, `${what}: orders filled by then`);
  near(end.liquidation, w.liquidation, w.step, what);
  near(end.margin, w.margin, 1e-9, `${what}: the margin`);
}

test("40× on a market of 40×, 1 900 … 2 100: liquidated after its first two orders at ≈2 043.8 — the walk's price, not the whole grid's ≈1 964.8", () => {
  const end = isolatedEnd({ side: "long", entries: BUYS, stopLine: 1_880, leverage: 40, maxLeverage: 40, entryRate: RATE });
  const w = walk({ side: "long", entries: BUYS, stopLine: 1_880, leverage: 40, maxLeverage: 40 });
  assert.equal(end.first, true);
  assert.equal(end.orders, 2);
  assert.equal(w.orders, 2);
  near(end.liquidation, w.liquidation, w.step, "the liquidation");
  near(end.liquidation, 2_043.8, 0.05, "the liquidation");
  near(end.margin, w.margin, 1e-9, "the margin of the two orders");
  assert.ok(Math.abs(end.lost - (end.margin + (2_080 + 2_060) * 0.0106 * RATE)) < 1e-9, "their margin and their fees to open in");
  assert.ok(end.wholeMargin > end.margin * 4, "the whole grid's margin is what its orders need free, not what goes");
});

test("every leverage from 1× to 50× on markets of 3×, 10×, 25×, 40× and 50×, long and short: the engine says where the walk is liquidated, after as many orders", () => {
  for (const maxLeverage of [3, 10, 25, 40, 50]) {
    for (let leverage = 1; leverage <= maxLeverage; leverage += 1) {
      for (const [side, entries, stopLine] of [["long", BUYS, 1_880], ["short", SELLS, 2_140]]) {
        const end = isolatedEnd({ side, entries, stopLine, leverage, maxLeverage, entryRate: RATE });
        const w = walk({ side, entries, stopLine, leverage, maxLeverage, steps: 20_000 });
        sameEnd(end, w, `${side} ${leverage}× of ${maxLeverage}×`);
      }
    }
  }
});

test("random grids — lines, sizes, ranges, leverage — long and short: the engine and the walk agree on the price and the orders", () => {
  let seed = 198;
  const random = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  for (let n = 0; n < 400; n += 1) {
    const side = random() < 0.5 ? "long" : "short";
    const count = 2 + Math.floor(random() * 30);
    const low = 10 + random() * 100_000;
    const stepShare = 0.0005 + random() * 0.02;
    const lines = Array.from({ length: count + 1 }, (_, i) => low * (1 + stepShare * i));
    const size = 0.001 + random();
    const entries = side === "long" ? lines.slice(0, -1).map((price) => ({ price, size })) : lines.slice(1).map((price) => ({ price, size }));
    const stopLine = side === "long" ? lines[0] - (lines[1] - lines[0]) : lines.at(-1) + (lines.at(-1) - lines.at(-2));
    const maxLeverage = [3, 5, 10, 20, 25, 40, 50][Math.floor(random() * 7)];
    const leverage = 1 + Math.floor(random() * maxLeverage);
    const end = isolatedEnd({ side, entries, stopLine, leverage, maxLeverage, entryRate: RATE });
    const w = walk({ side, entries, stopLine, leverage, maxLeverage, steps: 50_000 });
    sameEnd(end, w, `#${n} ${side} ${count} orders ${leverage}× of ${maxLeverage}×`);
  }
});

test("the order of the way: a long's highest line first, a short's lowest — whatever order the entries come in", () => {
  const shuffled = [BUYS[3], BUYS[9], BUYS[0], BUYS[5], BUYS[1], BUYS[2], BUYS[8], BUYS[4], BUYS[7], BUYS[6]];
  assert.deepEqual(pathOrder("long", shuffled).map((e) => e.price), BUYS.map((e) => e.price).reverse());
  assert.deepEqual(pathOrder("short", shuffled).map((e) => e.price), BUYS.map((e) => e.price));
  assert.deepEqual(isolatedEnd({ side: "long", entries: shuffled, stopLine: 1_880, leverage: 40, maxLeverage: 40, entryRate: RATE }), isolatedEnd({ side: "long", entries: BUYS, stopLine: 1_880, leverage: 40, maxLeverage: 40, entryRate: RATE }));
});

test("at 2×: never liquidated before the stop — every order fills, the whole position's liquidation far past it, the worst the way to the stop", () => {
  const end = isolatedEnd({ side: "long", entries: BUYS, stopLine: 1_880, leverage: 2, maxLeverage: 25, entryRate: RATE });
  assert.equal(end.first, false);
  assert.equal(end.orders, 10);
  assert.ok(end.liquidation < 1_880 * 0.6, `at 2× liquidation ${end.liquidation} is far past the stop`);
  assert.equal(end.margin, end.wholeMargin);
  assert.equal(end.path.length, 10, "the way: one step an order");
  assert.equal(isolatedWorst(99, end), 99);
});

test("at 1× a long is never liquidated; a short is, near twice the price", () => {
  assert.equal(isolatedEnd({ side: "long", entries: BUYS, stopLine: 1_880, leverage: 1, maxLeverage: 25, entryRate: RATE }).liquidation, null);
  const short = isolatedEnd({ side: "short", entries: SELLS, stopLine: 2_120, leverage: 1, maxLeverage: 25, entryRate: RATE });
  assert.ok(short.liquidation > 3_500 && short.first === false);
});

test("liquidated first: the worst is what the orders filled by then put up, their fees and the funding — not the way to a stop it never reaches", () => {
  const end = isolatedEnd({ side: "long", entries: BUYS, stopLine: 1_880, leverage: 40, maxLeverage: 40, entryRate: RATE, fundingUsd: 0.5 });
  assert.ok(Math.abs(end.lost - (end.margin + end.entryFees + 0.5)) < 1e-9);
  assert.equal(isolatedWorst(99, end), end.lost);
  assert.equal(isolatedWorst(99, { ...end, first: false }), 99);
});

test("a short grid: liquidated on its way up, under its stop above the range", () => {
  const far = isolatedEnd({ side: "short", entries: SELLS, stopLine: 2_140, leverage: 3, maxLeverage: 25, entryRate: RATE });
  const high = isolatedEnd({ side: "short", entries: SELLS, stopLine: 2_140, leverage: 25, maxLeverage: 25, entryRate: RATE });
  assert.equal(far.first, false);
  assert.equal(high.first, true);
  assert.ok(high.liquidation < 2_140 && high.orders < 10);
});

test("nothing held, nothing lost but the funding; a leverage under 1 counts as 1", () => {
  assert.deepEqual(isolatedEnd({ side: "long", entries: [], stopLine: 1_880, leverage: 5, maxLeverage: 25, entryRate: RATE }), { liquidation: null, orders: 0, first: false, margin: 0, entryFees: 0, lost: 0, maintenance: null, down: null, wholeMargin: 0, path: [] });
  const low = isolatedEnd({ side: "long", entries: BUYS, stopLine: 1_880, leverage: 0.5, maxLeverage: 25, entryRate: RATE });
  assert.ok(Math.abs(low.wholeMargin - BUYS.reduce((sum, e) => sum + e.price * e.size, 0)) < 1e-9);
});

/* ------------------------------------------------------------- every way -- */

/**
 * The walk of one way through a grid's range: the price from the way's first line (`from`) to the stop line, `steps`
 * steps; the grid's opening lines from there on fill as the price reaches them, `held` of them at most. Liquidated as
 * the walk above; not liquidated — the stop reached with every order of the way held, its loss the way there and the
 * fees to open in.
 */
function wayWalk({ side, lines, size, held, from, stopLine, leverage, maxLeverage, steps = 50_000 }) {
  const long = side === "long";
  const opens = long ? lines.slice(0, -1).filter((p) => p <= from).reverse() : lines.slice(1).filter((p) => p >= from);
  const queue = opens.slice(0, held);
  const step = Math.abs(from - stopLine) / steps;
  let coins = 0;
  let cost = 0;
  let margin = 0;
  let filled = 0;
  for (let at = 0; at <= steps; at += 1) {
    const price = long ? from - at * step : from + at * step;
    while (filled < queue.length && (long ? price <= queue[filled] : price >= queue[filled])) {
      coins += size;
      cost += size * queue[filled];
      margin += (size * queue[filled]) / leverage;
      filled += 1;
    }
    if (coins === 0) continue;
    const entry = cost / coins;
    const holds = margin + (long ? price - entry : entry - price) * coins;
    if (holds <= (coins * price) / (2 * maxLeverage)) return { from, liquidation: price, orders: filled, margin, step, loss: margin + cost * RATE, down: margin - (coins * price) / (2 * maxLeverage) + cost * RATE };
  }
  return { from, liquidation: null, orders: filled, margin, step, loss: queue.reduce((sum, p) => sum + size * Math.abs(p - stopLine) + size * p * RATE, 0), down: null };
}

/** Where a way can start — counted here on its own: a long grid's buys from the highest at or under the price up, a short grid's sells from the lowest at or over it down; the nearest first. */
function wayStarts(side, lines, price) {
  const opens = side === "long" ? lines.slice(0, -1) : lines.slice(1);
  if (side === "long") return opens.slice(Math.max(0, opens.findLastIndex((p) => p <= price)));
  const at = opens.findIndex((p) => p >= price);
  return opens.slice(0, (at < 0 ? opens.length - 1 : at) + 1).reverse();
}

/** The walks of every way, and the worst: the most lost, the nearer way where two lose the same. */
function worstWalk(grid) {
  const all = wayStarts(grid.side, grid.lines, grid.price).map((from) => wayWalk({ ...grid, from }));
  return { all, worst: all.reduce((a, b) => (b.loss > a.loss + 1e-9 ? b : a)) };
}

/** ETH at 3 200: a grid ±15 %, 11 lines, $20 an order raised to the lot at its lowest line (0.0074 ETH), at 10× on a market of 25×. */
const ETH = { lines: [2_720, 2_816, 2_912, 3_008, 3_104, 3_200, 3_296, 3_392, 3_488, 3_584, 3_680], size: 0.0074, held: 10, price: 3_200, leverage: 10, maxLeverage: 25, entryRate: RATE };

test("a short grid's worst is the way that loses the most — ETH 3 200, 10×, ±15 %, 11 lines, $20 an order: −$12.58, liquidated at 3 658.0 after 5 orders, the way up from the price; the way from the bottom line loses −$8.78 at 3 192.2 after 4", () => {
  const short = gridWorst({ ...ETH, side: "short", stopLine: 3_776 });
  assert.equal(short.worst.from, 3_200, "the worst way starts at the sell on the price");
  assert.equal(short.worst.loss.toFixed(2), "12.58");
  assert.equal(short.worst.end.liquidation.toFixed(1), "3658.0");
  assert.equal(short.worst.end.orders, 5);
  assert.equal(short.worst.end.first, true);
  assert.equal(short.liquidated, short.worst, "the liquidation said is the worst way's");
  /* The way from the bottom line — what the panel said when it walked that one alone. */
  const bottom = short.ways.find((w) => w.from === 2_816);
  assert.equal(bottom.loss.toFixed(2), "8.78");
  assert.equal(bottom.end.liquidation.toFixed(1), "3192.2");
  assert.equal(bottom.end.orders, 4);
  assert.equal(short.soonest, bottom, "liquidated the least down: where the loss limit has to stand");
  assert.deepEqual(short.ways.map((w) => w.from), [3_200, 3_104, 3_008, 2_912, 2_816], "the ways from the price, the nearest first: nothing over the price starts a way");
  /* The walks agree, every way. */
  const walked = worstWalk({ ...ETH, side: "short", stopLine: 3_776 });
  assert.equal(walked.worst.from, 3_200);
  for (const w of short.ways) {
    const own = walked.all.find((x) => x.from === w.from);
    assert.equal(w.end.orders, own.orders, `from ${w.from}: orders`);
    near(w.end.liquidation, own.liquidation, own.step, `from ${w.from}`);
    near(w.loss, own.loss, 1e-9, `from ${w.from}: the loss`);
  }
  /* The long grid on the same lines: its worst is the way down from the top line — the same five lines, the same loss. */
  const long = gridWorst({ ...ETH, side: "long", stopLine: 2_624 });
  assert.equal(long.worst.from, 3_584);
  assert.equal(long.worst.loss.toFixed(2), "12.58");
  assert.equal(long.worst.end.liquidation.toFixed(1), "3115.1");
  assert.equal(long.worst.end.orders, 5);
});

test("down at the liquidation: the margin less the maintenance margin at that price — half the initial margin at the market's maximum — and the fees to open in", () => {
  const short = gridWorst({ ...ETH, side: "short", stopLine: 3_776 });
  for (const w of short.ways) {
    const { end } = w;
    assert.ok(Math.abs(end.maintenance - maintenanceAt(end.orders * ETH.size, end.liquidation, ETH.maxLeverage)) < 1e-12);
    assert.ok(Math.abs(end.maintenance - (end.orders * ETH.size * end.liquidation) / 50) < 1e-12);
    assert.ok(Math.abs(end.down - (end.margin - end.maintenance + end.entryFees)) < 1e-12);
    const own = wayWalk({ ...ETH, side: "short", stopLine: 3_776, from: w.from });
    near(end.down, own.down, own.orders * ETH.size * own.step, `from ${w.from}: down`);
  }
  assert.equal(maintenanceAt(-2, 100, 25), 4, "on what a position is worth, either side");
  assert.equal(isolatedEnd({ side: "long", entries: BUYS, stopLine: 1_880, leverage: 2, maxLeverage: 25, entryRate: RATE }).down, null, "not liquidated first: none");
});

test("random grids, long and short, any price inside, any cap: the worst of every way as the walks count it, its liquidation and its orders", () => {
  let seed = 3_658;
  const random = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  for (let n = 0; n < 160; n += 1) {
    const side = random() < 0.5 ? "long" : "short";
    const count = 2 + Math.floor(random() * 20);
    const low = 10 + random() * 100_000;
    const stepShare = 0.001 + random() * 0.02;
    const geometric = random() < 0.5;
    const lines = Array.from({ length: count + 1 }, (_, i) => (geometric ? low * (1 + stepShare) ** i : low * (1 + stepShare * i)));
    const price = lines[0] + random() * (lines.at(-1) - lines[0]);
    const size = 0.001 + random();
    const held = random() < 0.4 ? 1 + Math.floor(random() * count) : count;
    const stopLine = side === "long" ? lines[0] - (lines[1] - lines[0]) : lines.at(-1) + (lines.at(-1) - lines.at(-2));
    const maxLeverage = [3, 5, 10, 20, 25, 40, 50][Math.floor(random() * 7)];
    const leverage = 1 + Math.floor(random() * maxLeverage);
    const grid = { side, lines, size, held, price, stopLine, leverage, maxLeverage, entryRate: RATE };
    const ours = gridWorst(grid);
    const walked = worstWalk(grid);
    const what = `#${n} ${side} ${count} lines, ${held} held, ${leverage}× of ${maxLeverage}×`;
    assert.equal(ours.ways.length, walked.all.length, `${what}: as many ways`);
    assert.deepEqual(ours.ways.map((w) => w.from), walked.all.map((w) => w.from), `${what}: the same ways`);
    /* A liquidation on the next line itself is either side of it: the walk may fill that order first. */
    const tie = ours.worst.end.first && Math.abs(ours.worst.end.path[ours.worst.end.orders - 1].liquidation - ours.worst.end.path[ours.worst.end.orders - 1].next) <= walked.worst.step;
    if (tie) continue;
    near(ours.worst.loss, walked.worst.loss, Math.max(1e-6, ours.worst.loss * 1e-9), `${what}: the worst`);
    assert.equal(ours.worst.end.first, walked.worst.liquidation !== null, `${what}: the worst way liquidated first`);
    if (!ours.worst.end.first) continue;
    assert.equal(ours.worst.end.orders, walked.worst.orders, `${what}: orders`);
    near(ours.worst.end.liquidation, walked.worst.liquidation, walked.worst.step, `${what}: the liquidation`);
  }
});

test("the caller's own count to the stop: a way that reaches it loses that; one it cannot count is no figure", () => {
  const counted = gridWorst({ ...ETH, side: "short", stopLine: 3_776, leverage: 2 }, (entries) => entries.length * 100);
  assert.equal(counted.liquidated, null, "at 2× no way is liquidated before the stop");
  assert.equal(counted.worst.loss, 1_000, "the way with every order: ten of them, $100 each by the caller's count");
  assert.equal(counted.worst.toStop, 1_000);
  const none = gridWorst({ ...ETH, side: "short", stopLine: 3_776, leverage: 2 }, () => null);
  assert.equal(none.worst.loss, Number.POSITIVE_INFINITY);
  /* At 6× the ways from the bottom lines are liquidated first, the ways from the price reach the stop: a way liquidated
     first loses all its orders put up, whatever the caller counts to a stop it never reaches. */
  const mixed = gridWorst({ ...ETH, side: "short", stopLine: 3_776, leverage: 6 }, () => 1_000_000);
  assert.deepEqual(mixed.ways.map((w) => w.end.first), [false, false, false, true, true]);
  assert.ok(mixed.ways.filter((w) => w.end.first).every((w) => w.loss === w.end.lost));
  assert.ok(mixed.ways.filter((w) => !w.end.first).every((w) => w.loss === 1_000_000));
  assert.equal(mixed.worst.from, 3_200, "three ways lose the same: the nearest the price is the one said");
  /* By the plain count the way liquidated from 2 912, after 9 orders, loses the most. */
  const plain = gridWorst({ ...ETH, side: "short", stopLine: 3_776, leverage: 6 });
  assert.equal(plain.worst.from, 2_912);
  assert.equal(plain.worst.end.orders, 9);
  assert.equal(plain.worst, plain.liquidated);
});

test("no price: a way from every line; a price on a line starts its way there; a cap of one order — every way one order", () => {
  const any = gridWorst({ ...ETH, side: "short", stopLine: 3_776, price: null });
  assert.equal(any.ways.length, 10);
  const longAny = gridWorst({ ...ETH, side: "long", stopLine: 2_624, price: null });
  assert.equal(longAny.ways.length, 10);
  const onLine = gridWorst({ ...ETH, side: "long", stopLine: 2_624, price: 3_200 });
  assert.deepEqual(onLine.ways.map((w) => w.from), [3_200, 3_296, 3_392, 3_488, 3_584]);
  const one = gridWorst({ ...ETH, side: "short", stopLine: 3_776, held: 1 });
  assert.ok(one.ways.every((w) => w.entries.length === 1));
  assert.equal(gridWorst({ ...ETH, side: "short", stopLine: 3_776, size: 0 }).worst, null, "no order, no way");
  /* The funding of a horizon, as a share of what a way's orders are worth. */
  const funded = gridWorst({ ...ETH, side: "short", stopLine: 3_776, fundingShare: 0.01 });
  near(funded.worst.end.lost - short0().worst.end.lost, funded.worst.notional * 0.01, 1e-9, "the funding on the way's orders");
});

function short0() {
  return gridWorst({ ...ETH, side: "short", stopLine: 3_776 });
}
