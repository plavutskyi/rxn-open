import { test } from "node:test";
import assert from "node:assert/strict";

import { isolatedLiquidationPrice } from "./market.ts";
import { centUp, holdingPerDay, SIMPLE, simpleCloseUsd, simpleCounted, simpleLines, simpleLiquidates, simpleOpenCost, simpleStands } from "./simple.ts";

/**
 * The simple ticket's lines: the most an order can lose and what it pays, from the ticket's own quotes — the
 * dearer side, rounded up to the cent, and nothing said where the bound is not the margin or the cost is not known.
 * That the quotes are the ticket's own is held in `lib/trading/simple.test.mjs`.
 */

test("1×, isolated: the order puts up its value and risks no more", () => {
  assert.equal(SIMPLE.leverage, 1);
  assert.equal(SIMPLE.margin, "isolated");
  // A margin at 1× is cut to the lot: an amount must clear the venue's $10 order with a lot to spare, at any price.
  assert.ok(SIMPLE.amounts.every((usd) => usd >= 20), "every amount a tap fills clears the venue's $10 order");
  assert.ok((SIMPLE.amounts).includes(SIMPLE.start), "the amount it opens with is one of the taps");
});

test("the most it can lose is the margin and what opening costs; what it pays is that cost — the dearer side of the two", () => {
  const lines = simpleLines([
    { margin: 50, cost: 0.0281, risk: "margin" },
    { margin: 50, cost: 0.0312, risk: "margin" },
  ]);
  assert.deepEqual(lines, { lose: 50.04, pay: 0.04 });
});

test("rounded up to the cent, never down: what is said is never under what was counted", () => {
  assert.equal(centUp(0.031), 0.04);
  assert.equal(centUp(0.03), 0.03);
  assert.equal(centUp(50.0001), 50.01);
  assert.equal(centUp(0), 0);
  assert.deepEqual(simpleLines([{ margin: 100, cost: 0.07, risk: "margin" }]), { lose: 100.07, pay: 0.07 });
});

test("the book not read: neither line says a figure; cross margin: the bound is the account, and the first line waits", () => {
  assert.deepEqual(simpleLines([{ margin: 50, cost: null, risk: "margin" }, { margin: 50, cost: 0.03, risk: "margin" }]), { lose: null, pay: null });
  assert.deepEqual(simpleLines([{ margin: 50, cost: 0.03, risk: "account" }]), { lose: null, pay: 0.03 });
  assert.deepEqual(simpleLines([{ margin: 50, cost: 0.03, risk: "stop" }]), { lose: null, pay: 0.03 });
  assert.deepEqual(simpleLines([]), { lose: null, pay: null });
  assert.deepEqual(simpleLines([{ margin: 0, cost: 0, risk: "margin" }]), { lose: null, pay: null }, "nothing put up, nothing to say");
});

test("a button waits for its lines: both figures said, or none opens", () => {
  assert.equal(simpleCounted({ lose: 50.04, pay: 0.04 }), true);
  assert.equal(simpleCounted({ lose: null, pay: null }), false, "the book not read");
  assert.equal(simpleCounted({ lose: null, pay: 0.03 }), false, "the bound not said");
  assert.equal(simpleCounted({ lose: 50.04, pay: null }), false, "the cost not said");
});

test("the Guard only where a side has a liquidation price: at 1× a long has none, a short has one", () => {
  assert.equal(simpleLiquidates("long"), false);
  assert.equal(simpleLiquidates("short"), true);
  // The word is the engine's own liquidation rule, at any price, size and tier: exactly zero, less a float's dust.
  for (const entry of [0.0004, 1.5, 180.05, 100_000]) {
    for (const maxLeverage of [3, 10, 40]) {
      const position = { entry, size: 7, margin: (entry * 7) / SIMPLE.leverage, maxLeverage };
      assert.ok(!(isolatedLiquidationPrice({ ...position, side: "long" }) > entry * 1e-9), `long at ${entry}, ${maxLeverage}×`);
      assert.ok(isolatedLiquidationPrice({ ...position, side: "short" }) > entry, `short at ${entry}, ${maxLeverage}×`);
    }
  }
});

test("the ticket speaks of the sides it can open: a button that closes opens nothing", () => {
  assert.deepEqual(simpleStands(), [{ side: "long", guard: false }, { side: "short", guard: true }]);
  assert.deepEqual(simpleStands("short"), [{ side: "long", guard: false }], "a long held: its add has no liquidation");
  assert.deepEqual(simpleStands("long"), [{ side: "short", guard: true }], "a short held: the Guard stands on it");
});

test("opening on paper is the fee and what depth adds; closing whole is the size at the price, either way", () => {
  assert.equal(simpleOpenCost(0.0225, 50, 2), 0.0325);
  assert.equal(simpleOpenCost(0.0225, 50, 0), 0.0225);
  assert.equal(simpleCloseUsd(0.5, 100), 50);
  assert.equal(simpleCloseUsd(-0.5, 100), 50, "a short's size is negative, its worth is not");
  assert.equal(simpleCloseUsd(0.5, null), 0, "no price read, nothing said");
  assert.equal(simpleCloseUsd(0.5, 0), 0);
});

test("holding a day: a long pays a positive rate, a short receives it — 24 hours of the hourly rate on the value", () => {
  assert.ok(Math.abs(holdingPerDay("long", 100, 0.0000125) - 0.03) < 1e-12);
  assert.ok(Math.abs(holdingPerDay("short", 100, 0.0000125) + 0.03) < 1e-12);
  assert.ok(Math.abs(holdingPerDay("short", 100, -0.00001) - 0.024) < 1e-12);
  assert.equal(holdingPerDay("long", 0, 0.0001), null);
  assert.equal(holdingPerDay("long", 100, Number.NaN), null);
});
