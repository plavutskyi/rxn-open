import { test } from "node:test";
import assert from "node:assert/strict";

import { exitPaths } from "./elysium-exit.ts";
import { routeCost } from "./route-cost.ts";

test("the two ways out — the fast one at its quote's own price, yellow only above the line; the slow one its days and no fee for speed", () => {
  const usual = exitPaths(routeCost(1_000, 997.5), { days: 7, warnPct: 1 });
  assert.deepEqual(usual.fast, { lossUsd: 2.5, lossPct: 0.25, warn: false }, "0.25 %: quiet");
  assert.deepEqual(usual.native, { days: 7, speedFeeUsd: 0 });
  assert.equal(usual.warnPct, 1);
  assert.equal(exitPaths(routeCost(1_000, 990), { days: 7, warnPct: 1 }).fast.warn, false, "exactly the line: still quiet");
  const dear = exitPaths(routeCost(1_000, 917), { days: 7, warnPct: 1 });
  assert.equal(dear.fast.warn, true, "8.3 %, the chain's first days: yellow");
  assert.ok(Math.abs(dear.fast.lossPct - 8.3) < 1e-9);
  assert.deepEqual(exitPaths(routeCost(100, 101), { days: 7, warnPct: 1 }).fast, { lossUsd: 0, lossPct: 0, warn: false }, "a gain costs nothing");
});
