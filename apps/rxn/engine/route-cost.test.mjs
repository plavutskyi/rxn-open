import assert from "node:assert/strict";
import test from "node:test";

import { costOver, routeCost } from "./route-cost.ts";

test("a route's cost is what goes in less what comes out, in dollars and as a percent of what goes in", () => {
  assert.deepEqual(routeCost(100, 94.4), { payUsd: 100, getUsd: 94.4, lossUsd: 100 - 94.4, lossPct: ((100 - 94.4) * 100) / 100 });
  assert.ok(Math.abs(routeCost(100, 94.4).lossPct - 5.6) < 1e-9);
  const cost = routeCost(250, 232.5);
  assert.equal(cost.lossUsd, 17.5);
  assert.equal(cost.lossPct, 7, "to the figure, not a hair over it");
  assert.equal(routeCost(250, 225).lossPct, 10);
  assert.equal(routeCost(50, 50).lossPct, 0, "nothing lost");
  assert.equal(routeCost(1000, 0).lossPct, 100, "everything lost is 100 %, not unpriced");
});

test("a gain costs nothing: more out than in is a loss of 0, never a negative cost", () => {
  assert.deepEqual(routeCost(100, 100.3), { payUsd: 100, getUsd: 100.3, lossUsd: 0, lossPct: 0 });
});

test("unpriced is unpriced: a side the router did not price, or an input worth nothing, gives no cost", () => {
  for (const [pay, get] of [[null, 94], [100, null], [undefined, 94], [100, undefined], [0, 0], [0, 5], [-1, 5], [100, -1], [Number.NaN, 94], [100, Number.POSITIVE_INFINITY], ["100", 94]]) {
    assert.equal(routeCost(pay, get), null, `${String(pay)} → ${String(get)}`);
  }
});

test("the limit only compares: above it is over, exactly at it is within", () => {
  assert.equal(costOver(routeCost(100, 89.99), 10), true);
  assert.equal(costOver(routeCost(100, 90), 10), false, "exactly the limit");
  assert.equal(costOver(routeCost(250, 225), 10), false, "exactly the limit, whatever the amount");
  assert.equal(costOver(routeCost(100, 94), 10), false);
  assert.equal(costOver(routeCost(100, 101), 0), false, "a gain is over no limit");
  assert.equal(costOver(routeCost(100, 99.99), 0), true);
});
