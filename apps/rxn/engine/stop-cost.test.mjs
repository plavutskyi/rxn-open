import { test } from "node:test";
import assert from "node:assert/strict";

import { lossPerCoin, PLAN } from "./plan.ts";
import { stopCost } from "./stop-cost.ts";

const TAKER = 0.00045;

test("a stop hit costs the move to it, both taker fees and the slippage each way — the plan's own loss per coin", () => {
  const cost = stopCost(100_000, 96_000, TAKER, 0.01);
  const perCoin = 4_000 + (100_000 + 96_000) * (TAKER + PLAN.slippage);
  assert.equal(lossPerCoin(100_000, 96_000, TAKER), perCoin);
  assert.ok(Math.abs(cost.usd - 0.01 * perCoin) < 1e-9);
  assert.ok(Math.abs(cost.share - perCoin / 100_000) < 1e-12);
  assert.ok(cost.usd > 40, "more than the bare move: fees and slippage are counted");
});

test("a short's stop above the entry costs the same way; the size's sign does not matter", () => {
  const long = stopCost(100, 95, TAKER, 2);
  const short = stopCost(100, 105, TAKER, -2);
  assert.ok(short.usd > long.usd, "the short's stop is further in dollars of fees: (100+105) > (100+95)");
  assert.ok(Math.abs(short.usd - 2 * lossPerCoin(100, 105, TAKER)) < 1e-12);
});

test("no size — the share alone; nothing to read — no figure at all", () => {
  assert.equal(stopCost(100, 95, TAKER).usd, null);
  assert.ok(stopCost(100, 95, TAKER).share > 0.05);
  for (const [entry, stop] of [[null, 95], [100, null], [0, 95], [100, 0], [Number.NaN, 95], [100, Infinity]]) assert.equal(stopCost(entry, stop, TAKER, 1), null, `${entry} → ${stop}`);
  assert.equal(stopCost(100, 95, -1, 1), null, "a negative fee is no rate");
  assert.equal(stopCost(100, 95, TAKER, 0).usd, null, "a zero size is no position");
});
