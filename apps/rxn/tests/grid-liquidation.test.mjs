// The grid's panel says where its position is liquidated as the price runs through the range, after how many
// orders, and the most it can lose — on the panel's own count (`components/grid/picture.ts` `gridOf`, what the tile,
// the line, «Details» and the chart show). Each figure is held against walks of its own, counted here without the
// engine: one walk for every way the price can run through the range from where it is (a long grid's buys from the
// first line under the price, or — the price having risen first — from any line above it, down; a short grid's sells
// from the first line over the price, or from any line below it, up), the price moved a small step at a time from the
// way's first line to the stop line, each order filled at its line, the position, its average entry and its isolated
// margin added up after every fill, and the position liquidated at the first price where what it holds — its margin and
// the move against its entry — is no more than the maintenance margin (half the initial margin at the market's own
// maximum). The panel's worst is the way that loses the most. The grids: BTC 40× with the form's own range and with
// ±5 %, ETH 25× with ±5 %, ETH 40× on 1 900 … 2 100, ETH 10× with ±15 %.
import assert from "node:assert/strict";
import test from "node:test";

import { gridOf, gridPicture } from "../components/grid/picture.ts";
import { wirePrice } from "../engine/market.ts";

const MAKER = 0.00015 + 0.0001;

/** How many orders the grid lets fill at once: whole orders while they stay within its cap and half a lot. */
function heldOf(plan) {
  const lot = 10 ** -plan.szDecimals;
  let n = 0;
  while (n < plan.lines.length - 1 && (n + 1) * plan.size <= plan.cap + lot / 2 + 1e-12) n += 1;
  return Math.max(1, n);
}

/** Where a way starts, by its first order's line: a long grid's from the highest buy at or under the price up, a short grid's from the lowest sell at or over it down. */
function startsOf(plan, price) {
  const long = plan.side === "long";
  const opens = long ? plan.lines.slice(0, -1) : plan.lines.slice(1);
  if (long) {
    const first = Math.max(0, opens.findLastIndex((p) => p <= price));
    return opens.slice(first);
  }
  const at = opens.findIndex((p) => p >= price);
  return opens.slice(0, (at < 0 ? opens.length - 1 : at) + 1);
}

/** One way: from the line `from` to the stop line in `steps` steps; the orders, the position and its margin counted at each. */
function walk(plan, leverage, maxLeverage, from, steps = 100_000) {
  const long = plan.side === "long";
  const opens = long ? plan.lines.slice(0, -1).filter((p) => p <= from).reverse() : plan.lines.slice(1).filter((p) => p >= from);
  const queue = opens.slice(0, heldOf(plan));
  const stop = long ? plan.stopBelow : plan.stopAbove;
  const step = Math.abs(from - stop) / steps;
  let size = 0;
  let cost = 0;
  let margin = 0;
  let filled = 0;
  for (let at = 0; at <= steps; at += 1) {
    const price = long ? from - at * step : from + at * step;
    while (filled < queue.length && (long ? price <= queue[filled] : price >= queue[filled])) {
      size += plan.size;
      cost += plan.size * queue[filled];
      margin += (plan.size * queue[filled]) / leverage;
      filled += 1;
    }
    if (size === 0) continue;
    const entry = cost / size;
    const holds = margin + (long ? price - entry : entry - price) * size;
    if (holds <= (size * price) / (2 * maxLeverage)) {
      /* Liquidated: what those orders put up and their fees to open in go; it is down its margin less what it holds there. */
      return { from, liquidation: price, orders: filled, margin, step, loss: margin + cost * MAKER, down: margin - (size * price) / (2 * maxLeverage) + cost * MAKER };
    }
  }
  /* The stop reached with every order of the way held: the way there and the fees to open in. */
  const toStop = queue.reduce((sum, p) => sum + plan.size * Math.abs(p - stop) + plan.size * p * MAKER, 0);
  return { from, liquidation: null, orders: filled, margin, step, loss: toStop, down: null };
}

/** Every way, and the worst: the one that loses the most (the nearer one where two lose the same). */
function ways(plan, leverage, maxLeverage, price) {
  const all = startsOf(plan, price).map((from) => walk(plan, leverage, maxLeverage, from));
  const ordered = plan.side === "long" ? all : [...all].reverse();
  const worst = ordered.reduce((a, b) => (b.loss > a.loss + 1e-9 ? b : a));
  const liquidated = ordered.filter((w) => w.liquidation !== null);
  return { all: ordered, worst, liquidated, soonest: liquidated.length ? liquidated.reduce((a, b) => (b.down < a.down ? b : a)) : null };
}

const FORM = { lower: "", upper: "", lines: 11, spacing: "arithmetic", perOrder: "20", leverage: 2, cap: "" };
const around = (price, share, szDecimals) => ({ lower: wirePrice(price * (1 - share), szDecimals), upper: wirePrice(price * (1 + share), szDecimals) });

/** Five grids at a high leverage — and each as a short grid too. */
const CASES = [
  { name: "BTC 40×, the form's own range (±2 %)", price: 108_673, szDecimals: 5, maxLeverage: 40, fields: { ...FORM, leverage: 40 }, expect: { long: { liquidation: 107_943.5, orders: 6, margin: 3.12, stop: 106_065 } } },
  { name: "BTC 40×, ±5 %", price: 108_673, szDecimals: 5, maxLeverage: 40, fields: { ...FORM, leverage: 40, ...around(108_673, 0.05, 5) }, expect: { long: { orders: 2, above: 108_673 } } },
  { name: "ETH 25×, ±5 %", price: 3_200, szDecimals: 4, maxLeverage: 25, fields: { ...FORM, leverage: 25, ...around(3_200, 0.05, 4) }, expect: { long: { orders: 4 } } },
  { name: "ETH 40×, 1 900 … 2 100", price: 2_000, szDecimals: 4, maxLeverage: 40, fields: { ...FORM, leverage: 40, lower: "1900", upper: "2100" }, expect: { long: { liquidation: 2_043.8, orders: 2 } } },
  { name: "ETH 10×, ±15 %, $20 an order", price: 3_200, szDecimals: 4, maxLeverage: 25, fields: { ...FORM, leverage: 10, ...around(3_200, 0.15, 4) }, expect: { short: { worst: 12.58, liquidation: 3_658.0, orders: 5 } } },
];

for (const c of CASES) {
  for (const side of ["long", "short"]) {
    test(`${c.name}, ${side}: the panel's worst is the way that loses the most, its liquidation where the walk of that way liquidates it, after as many orders`, () => {
      const { plan, preview, leverage } = gridOf(c.fields, { side, price: c.price, szDecimals: c.szDecimals, maxLeverage: c.maxLeverage, makerRate: MAKER });
      assert.ok(plan && preview, "a plan");
      assert.equal(leverage, c.fields.leverage);
      const w = ways(plan, leverage, c.maxLeverage, c.price);
      const worst = w.worst;
      assert.ok(Math.abs(preview.worst - worst.loss) < 1e-9, `the worst: ${preview.worst} against the walks' ${worst.loss} (from ${worst.from})`);
      assert.equal(preview.liquidatedFirst, w.liquidated.length > 0, "a way liquidated before the stop, as the walks");
      assert.equal(preview.worstFirst, worst.liquidation !== null, "the worst way liquidated first, as its walk");
      assert.ok(worst.liquidation !== null, "at this leverage the worst way is liquidated before the stop");
      assert.equal(preview.liquidationOrders, worst.orders, `after ${worst.orders} orders`);
      assert.ok(Math.abs(preview.liquidation - worst.liquidation) <= worst.step * 2, `the panel's ${preview.liquidation} against the walk's ${worst.liquidation}`);
      assert.ok(Math.abs(preview.liquidationMargin - worst.margin) < 1e-9, "the margin then");
      const e = c.expect[side];
      if (e?.liquidation) assert.ok(Math.abs(preview.liquidation - e.liquidation) < 0.2, `${preview.liquidation} ≈ ${e.liquidation}`);
      if (e?.orders) assert.equal(preview.liquidationOrders, e.orders);
      if (e?.margin) assert.equal(preview.liquidationMargin.toFixed(2), e.margin.toFixed(2));
      if (e?.worst) assert.equal(preview.worst.toFixed(2), e.worst.toFixed(2));
      if (e?.stop) assert.equal(plan.stopBelow, e.stop);
      /* From the top line a long grid can be liquidated above the price it starts at: said, not hidden. */
      if (e?.above) assert.ok(preview.liquidation > e.above);
      /* The chart's line stands at that price and names the orders. */
      const recipe = { kind: "grid", side, price: c.price, szDecimals: c.szDecimals, maxLeverage: c.maxLeverage, makerRate: MAKER, stop: "Grid stops", liquidation: "Liq.", liquidationAfter: Array.from({ length: 40 }, (_, i) => `Liq. after ${i + 1}`) };
      const mark = gridPicture(plan, preview, { coin: "X", practice: true, recipe }).marks.find((m) => m.id === "liquidation");
      assert.deepEqual([mark.price, mark.label], [preview.liquidation, `Liq. after ${worst.orders}`]);
    });
  }
}

test("ETH 3 200, a short grid at 10×, ±15 %, 11 lines, $20 an order: up to −$12.58, liquidated at 3 658.0 after 5 orders — the way up from the price, not the −$8.78 at 3 192.2 of the way from the bottom line", () => {
  const { plan, preview } = gridOf({ ...FORM, leverage: 10, lower: "2720", upper: "3680" }, { side: "short", price: 3_200, szDecimals: 4, maxLeverage: 25, makerRate: MAKER });
  assert.deepEqual(plan.lines, [2_720, 2_816, 2_912, 3_008, 3_104, 3_200, 3_296, 3_392, 3_488, 3_584, 3_680]);
  assert.equal(preview.worst.toFixed(2), "12.58");
  assert.equal(preview.liquidation.toFixed(1), "3658.0");
  assert.equal(preview.liquidationOrders, 5);
  assert.equal(preview.worstFirst, true);
  const w = ways(plan, 10, 25, 3_200);
  const bottom = w.all.find((way) => way.from === 2_816);
  assert.equal(bottom.orders, 4, "from the bottom line: liquidated after 4 orders");
  assert.ok(Math.abs(bottom.liquidation - 3_192.2) < 0.1, `from the bottom line: at ${bottom.liquidation}`);
  assert.equal(bottom.loss.toFixed(2), "8.78", "from the bottom line it loses less");
  assert.ok(preview.worst > bottom.loss + 3);
});

test("at 2× nothing is liquidated before the stop: every order fills, the line names them all, the worst is the loss at the stop", () => {
  const { plan, preview } = gridOf({ ...FORM, leverage: 2 }, { side: "long", price: 108_673, szDecimals: 5, maxLeverage: 40, makerRate: MAKER });
  const w = ways(plan, 2, 40, 108_673);
  assert.equal(w.liquidated.length, 0);
  assert.equal(preview.liquidatedFirst, false);
  assert.equal(preview.worstFirst, false);
  assert.equal(preview.liquidationOrders, preview.orders);
  assert.ok(preview.liquidation < plan.stopBelow, "the whole position's liquidation lies past the stop");
  assert.equal(preview.worst, preview.lossAtStop);
  assert.ok(Math.abs(preview.worst - w.worst.loss) < 1e-9);
});

test("a cap of the person's: only the orders it lets rest fill — every way, and its worst, as the walks with the same cap", () => {
  const fields = { ...FORM, leverage: 40, lower: "1900", upper: "2100" };
  for (const side of ["long", "short"]) {
    const { plan: whole } = gridOf(fields, { side, price: 2_000, szDecimals: 4, maxLeverage: 40, makerRate: MAKER });
    for (const orders of [1, 2, 3]) {
      const { plan, preview } = gridOf({ ...fields, cap: String(whole.size * orders) }, { side, price: 2_000, szDecimals: 4, maxLeverage: 40, makerRate: MAKER });
      const w = ways(plan, 40, 40, 2_000);
      assert.equal(preview.maxCoins.toFixed(4), (whole.size * orders).toFixed(4), `${side} cap ${orders}: the largest position`);
      assert.ok(Math.abs(preview.worst - w.worst.loss) < 1e-9, `${side} cap ${orders}: the worst`);
      assert.equal(preview.liquidatedFirst, w.liquidated.length > 0, `${side} cap ${orders}`);
      if (w.worst.liquidation === null) continue;
      assert.equal(preview.liquidationOrders, w.worst.orders, `${side} cap ${orders}: orders`);
      assert.ok(Math.abs(preview.liquidation - w.worst.liquidation) <= w.worst.step * 2, `${side} cap ${orders}: ${preview.liquidation} against ${w.worst.liquidation}`);
    }
  }
});

test("the loss limit the panel sets at a high leverage is one the grid reaches before any way's liquidation; at 2× it stays half the margin", () => {
  for (const c of CASES) {
    for (const side of ["long", "short"]) {
      const { plan, preview } = gridOf(c.fields, { side, price: c.price, szDecimals: c.szDecimals, maxLeverage: c.maxLeverage, makerRate: MAKER });
      const w = ways(plan, c.fields.leverage, c.maxLeverage, c.price);
      assert.ok(w.soonest, `${c.name}, ${side}: a way liquidated first`);
      /* What it is down there, on the way liquidated the least down: its margin less the maintenance margin at that price, and the fees to open in. */
      assert.ok(Math.abs(preview.lossAtLiquidation - w.soonest.down) < 0.01, `${c.name}, ${side}: ${preview.lossAtLiquidation} against ${w.soonest.down}`);
      if (preview.lossAtLiquidation > 1) assert.ok(preview.maxLoss < preview.lossAtLiquidation, `${c.name}, ${side}: the loss limit ${preview.maxLoss} is reached before the liquidation's ${preview.lossAtLiquidation}`);
    }
  }
  const { preview: low } = gridOf({ ...FORM, leverage: 2 }, { side: "long", price: 108_673, szDecimals: 5, maxLeverage: 40, makerRate: MAKER });
  assert.equal(low.lossAtLiquidation, null);
  assert.equal(low.maxLoss, Math.max(1, Math.round(low.margin * 0.5)));
});
