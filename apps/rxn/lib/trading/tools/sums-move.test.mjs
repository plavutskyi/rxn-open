import { test } from "node:test";
import assert from "node:assert/strict";

import { quickSums, spendableUsd } from "../../predictions/sums.ts";
import { spotShortfall } from "../transfer.ts";

// The prediction ticket's «Max» against the move that pays for it: the quick sums live with the tab, which
// reaches no trading code, so they are held to the move here.

test("all of the balance on a standard account is a sum one move from the perps covers — whole cents of each", () => {
  // Spot $0.006 and $30.007 free on perps: «Max» is $30.00, and the move offered for it is $30.00 of the perps.
  const spendable = spendableUsd(0.006, 30.007, true);
  const max = quickSums({ balance: spendable, least: 10.05 }).at(-1);
  assert.deepEqual(max, { usd: 30, part: "all" });
  assert.equal(spotShortfall({ usd: max.usd, quote: "USDC", spot: 0.006, perpsFree: 30.007, unified: false }), 30);
  for (const [spot, perps] of [[0.009, 12.999], [3.335, 7.778], [0, 50.004], [9.999, 0.019]]) {
    const all = quickSums({ balance: spendableUsd(spot, perps, true), least: 1 }).find((s) => s.part === "all");
    if (!all || all.usd <= spot) continue;
    assert.notEqual(spotShortfall({ usd: all.usd, quote: "USDC", spot, perpsFree: perps, unified: false }), null, `${spot} + ${perps}`);
  }
  assert.equal(spendableUsd(5, 30, false), 5, "a unified account: spot alone, nothing to move");
  assert.equal(spendableUsd(null, 30, true), null, "before the balance is read");
});
