import assert from "node:assert/strict";
import test from "node:test";

import { lotSize } from "./lot.ts";
import { wireSize } from "./market.ts";

test("a lot is exactly 10⁻ˢᶻᴰᵉᶜⁱᵐᵃˡˢ — the nearest double, whatever the runtime's `**` gives for a negative power", () => {
  for (let d = 0; d <= 8; d += 1) assert.equal(lotSize(d), Number(`1e-${d}`), `szDecimals ${d}`);
  /* BTC's and ETH's: where Node 22's 10 ** -d falls one step under the lot. */
  assert.equal(lotSize(5), 0.00001);
  assert.equal(lotSize(4), 0.0001);
  assert.equal(String(lotSize(5)), "0.00001");
});

test("a lot is a size the market takes: one lot on the wire, never cut to 0", () => {
  for (let d = 0; d <= 8; d += 1) assert.equal(Number(wireSize(lotSize(d), d)), lotSize(d), `szDecimals ${d}`);
  assert.equal(wireSize(lotSize(5), 5), "0.00001");
});
