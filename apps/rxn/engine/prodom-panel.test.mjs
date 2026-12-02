import assert from "node:assert/strict";
import test from "node:test";

import { PANEL_ORDERS, panelCancelOids, panelPlan, panelSide, positionBox } from "./prodom-panel.ts";
import { closePlan, reversePlan } from "./prodom.ts";

const LIVE = { state: "live", ageMs: 200 };
const BOOK = { bid: 3050.1, ask: 3050.2, fresh: LIVE };
const ETH = { kind: "perp", szDecimals: 4 };
const QUICK = { value: 50, unit: "usd" };

test("BUY MKT: one buy at the market of the size picked, counted at the best ask, never reduce-only", () => {
  const plan = panelPlan("buyMarket", { book: BOOK, quick: QUICK, market: ETH });
  assert.equal(plan.kind, "market");
  assert.equal(plan.side, "buy");
  assert.equal(plan.price, 3050.2);
  assert.equal(plan.size, "0.0163");
  assert.equal(plan.reduceOnly, false);
  assert.ok(plan.usd >= 10 && plan.usd <= 50);
});

test("SELL MKT: one sale at the market, counted at the best bid, never reduce-only", () => {
  const plan = panelPlan("sellMarket", { book: BOOK, quick: QUICK, market: ETH });
  assert.equal(plan.kind, "market");
  assert.equal(plan.side, "sell");
  assert.equal(plan.price, 3050.1);
  assert.equal(plan.size, "0.0163");
  assert.equal(plan.reduceOnly, false);
});

test("BUY LMT joins the best bid, SELL LMT the best ask: post-only limits that never take", () => {
  const buy = panelPlan("buyLimit", { book: BOOK, quick: QUICK, market: ETH });
  assert.deepEqual({ kind: buy.kind, side: buy.side, price: buy.price, size: buy.size }, { kind: "limit", side: "buy", price: "3050.1", size: "0.0163" });
  assert.equal("reduceOnly" in buy, false, "a limit of the panel is never reduce-only");
  const sell = panelPlan("sellLimit", { book: BOOK, quick: QUICK, market: ETH });
  assert.deepEqual({ kind: sell.kind, side: sell.side, price: sell.price, size: sell.size }, { kind: "limit", side: "sell", price: "3050.2", size: "0.0163" });
});

test("a size in coins is the coins, cut to the lot", () => {
  const plan = panelPlan("buyMarket", { book: BOOK, quick: { value: 0.012345, unit: "coin" }, market: ETH });
  assert.equal(plan.size, "0.0123");
});

test("every order button refuses an old book, a missing side and a size under the minimum", () => {
  for (const act of PANEL_ORDERS) {
    assert.equal(panelPlan(act, { book: { ...BOOK, fresh: { state: "down", ageMs: 1 } }, quick: QUICK, market: ETH }).reason, "DOWN", act);
    assert.equal(panelPlan(act, { book: { ...BOOK, fresh: { state: "stale", ageMs: 20_000 } }, quick: QUICK, market: ETH }).reason, "STALE", act);
    assert.equal(panelPlan(act, { book: null, quick: QUICK, market: ETH }).reason, "NO_BOOK", act);
    assert.equal(panelPlan(act, { book: { bid: null, ask: null, fresh: LIVE }, quick: QUICK, market: ETH }).reason, "NO_PRICE", act);
    assert.equal(panelPlan(act, { book: BOOK, quick: { value: 5, unit: "usd" }, market: ETH }).reason, "MINIMUM", act);
  }
  assert.deepEqual(PANEL_ORDERS.map(panelSide), ["buy", "sell", "buy", "sell"]);
});

test("spot: the same buttons, on spot's grid", () => {
  const book = { bid: 0.0123456, ask: 0.0123478, fresh: LIVE };
  const plan = panelPlan("buyLimit", { book, quick: { value: 20, unit: "usd" }, market: { kind: "spot", szDecimals: 0 } });
  assert.equal(plan.kind, "limit");
  assert.equal(plan.price, "0.012345");
  assert.equal(plan.size, "1620");
});

test("Cancel bids, asks and all: the resting limits of that side and the stops that open — never a stop-loss or a take-profit", () => {
  const orders = [
    { oid: 1, side: "buy", price: 100, size: 1 },
    { oid: 2, side: "sell", price: 110, size: 1 },
    { oid: 3, side: "buy", price: 99, size: 1 },
  ];
  const stops = [
    { oid: 10, kind: "stop", side: "buy" },
    { oid: 11, kind: "sl", side: "sell" },
    { oid: 12, kind: "tp", side: "sell" },
    { oid: 13, kind: "stop", side: "sell" },
  ];
  assert.deepEqual(panelCancelOids(orders, stops, "buy"), [1, 3, 10]);
  assert.deepEqual(panelCancelOids(orders, stops, "sell"), [2, 13]);
  assert.deepEqual(panelCancelOids(orders, stops, null), [1, 2, 3, 10, 13]);
  assert.deepEqual(panelCancelOids([], [], null), []);
  assert.deepEqual(panelCancelOids([{ oid: 1, side: "buy", price: 1, size: 1 }, { oid: 1, side: "buy", price: 1, size: 1 }], [], null), [1], "each once");
});

test("CLOSE is one reduce-only order of the whole position; Reverse one order of twice it, not reduce-only", () => {
  const long = { size: 0.5, entry: 3000, liquidation: null };
  const close = closePlan(long, BOOK, ETH);
  assert.deepEqual({ kind: close.kind, side: close.side, size: close.size, reduceOnly: close.reduceOnly }, { kind: "market", side: "sell", size: "0.5", reduceOnly: true });
  const reverse = reversePlan(long, BOOK, ETH);
  assert.deepEqual({ kind: reverse.kind, side: reverse.side, size: reverse.size, reduceOnly: reverse.reduceOnly }, { kind: "market", side: "sell", size: "1", reduceOnly: false });
  const short = { size: -0.5, entry: 3000, liquidation: null };
  assert.equal(closePlan(short, BOOK, ETH).side, "buy");
  assert.equal(reversePlan(short, BOOK, ETH).side, "buy");
  assert.equal(reversePlan(long, BOOK, { kind: "spot", szDecimals: 2 }).reason, "SPOT_REVERSE");
  assert.equal(closePlan(null, BOOK, ETH).reason, "NO_POSITION");
});

test("the position's box: size, entry, the result in dollars and percent, and what is left after the closing fee and funding", () => {
  const box = positionBox({ size: 2, entry: 100, liquidation: null, fundingPaid: 0.5 }, { bid: 101, ask: 101.1 }, 0.00045);
  assert.equal(box.side, "long");
  assert.equal(box.size, 2);
  assert.equal(box.entry, 100);
  assert.equal(box.at, 101);
  assert.ok(Math.abs(box.pnl - 2) < 1e-9);
  assert.ok(Math.abs(box.pct - 1) < 1e-9);
  assert.ok(Math.abs(box.net - (2 - 2 * 101 * 0.00045 - 0.5)) < 1e-9);
  const short = positionBox({ size: -1, entry: 100, liquidation: null }, { bid: 98.9, ask: 99 }, 0);
  assert.equal(short.side, "short");
  assert.equal(short.at, 99, "a short closes into the ask");
  assert.ok(Math.abs(short.pnl - 1) < 1e-9);
  assert.equal(positionBox(null, { bid: 1, ask: 2 }, 0), null);
  assert.equal(positionBox({ size: 1, entry: 100, liquidation: null }, { bid: null, ask: 2 }, 0), null);
});

test("what an order ties up: its worth over the leverage, and how far the free balance is short of it", async () => {
  const { orderMargin, marginLack } = await import("./prodom-panel.ts");
  assert.equal(orderMargin(50, 1), 50);
  assert.equal(orderMargin(50, 2), 25, "the desk's first leverage: half the worth");
  assert.equal(orderMargin(50, 20), 2.5);
  assert.equal(orderMargin(0, 5), null);
  assert.equal(orderMargin(50, 0), null);
  assert.equal(orderMargin(Number.NaN, 5), null);
  /* $47 free: a $50 order at 2x fits, at 1x it is $3 short. */
  assert.equal(marginLack(orderMargin(50, 2), 47), 0);
  assert.equal(marginLack(orderMargin(50, 1), 47), 3);
  assert.equal(marginLack(25, 24.999), 0, "a cent's rounding is not a lack");
  assert.equal(marginLack(25, -3), 25, "nothing free: all of it is short");
  assert.equal(marginLack(null, 47), null);
  assert.equal(marginLack(25, null), null, "not read is not said");
});
