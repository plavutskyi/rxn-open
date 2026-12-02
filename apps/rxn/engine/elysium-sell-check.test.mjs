import { test } from "node:test";
import assert from "node:assert/strict";

import { backNetUsd, backOver, GAS_MARGIN, gasFor, keptAfterBuy, roundTripOf, sellCheckOf, taxPct } from "./elysium-sell-check.ts";

const E18 = 10n ** 18n;
const run = (stage, sent, bought, moved, sold) => ({ stage, sent, bought, moved, sold });

test("the simulated sale — passed with each move's tax, failed at its stage, and not checked is never «can be sold»", () => {
  assert.deepEqual(sellCheckOf(run(4, 1000n * E18, 1000n * E18, 1000n * E18, 1000n * E18)), { verdict: "passed", buyTaxPct: 0, transferTaxPct: 0, sellTaxPct: 0 });
  /* 10 % on the sale, as a token that taxes transfers into its pool. */
  assert.deepEqual(sellCheckOf(run(4, 1000n * E18, 1000n * E18, 1000n * E18, 900n * E18)), { verdict: "passed", buyTaxPct: 0, transferTaxPct: 0, sellTaxPct: 10 });
  assert.deepEqual(sellCheckOf(run(4, 1000n, 950n, 950n, 902n)), { verdict: "passed", buyTaxPct: 5, transferTaxPct: 0, sellTaxPct: 5.05 });
  assert.deepEqual(sellCheckOf(run(1, 1000n, 0n, 0n, 0n)), { verdict: "failed", at: "buy" });
  assert.deepEqual(sellCheckOf(run(2, 1000n, 1000n, 0n, 0n)), { verdict: "failed", at: "transfer" });
  assert.deepEqual(sellCheckOf(run(3, 1000n, 1000n, 1000n, 0n)), { verdict: "failed", at: "sale" }, "a honeypot: bought, held, never sold");
  assert.deepEqual(sellCheckOf(run(0, 0n, 0n, 0n, 0n)), { verdict: "unchecked", why: "pool-empty" });
  assert.deepEqual(sellCheckOf(null), { verdict: "unchecked", why: "not-read" });
  assert.deepEqual(sellCheckOf(null, "no-manager"), { verdict: "unchecked", why: "no-manager" });
  assert.equal(taxPct(0n, 0n), 0);
  assert.equal(taxPct(100n, 120n), 0, "more arriving than sent is no tax");
});

test("the round trip — the token's tax on the sale and the sale's gas counted; over the limit; unpriced is null", () => {
  const passed = sellCheckOf(run(4, 1000n, 950n, 950n, 855n));
  assert.equal(keptAfterBuy(1_000_000n, passed), 950_000n, "5 % taken on the buy");
  assert.equal(keptAfterBuy(1_000_000n, sellCheckOf(null)), 1_000_000n);
  assert.equal(backNetUsd({ backUsd: 95, gasUsd: 0.02, sellTaxPct: 10 }), 85.48);
  const trip = roundTripOf({ payUsd: 100, backUsd: 95, gasUsd: 0.02, sellTaxPct: 10 });
  assert.deepEqual([trip.payUsd, trip.getUsd, trip.lossUsd.toFixed(6), trip.lossPct.toFixed(6)], [100, 85.48, "14.520000", "14.520000"]);
  assert.equal(roundTripOf({ payUsd: 100, backUsd: 95, gasUsd: null, sellTaxPct: 0 }), null, "the gas not priced: no round trip, never a zero");
  assert.equal(backOver({ fromUsd: 100, backUsd: 95, gasUsd: 0.02, sellTaxPct: 0, limitPct: 10 }), false);
  assert.equal(backOver({ fromUsd: 100, backUsd: 95, gasUsd: 0.02, sellTaxPct: 10, limitPct: 10 }), true, "within the bridge's limit, over it with the token's own tax");
  assert.equal(backOver({ fromUsd: null, backUsd: 95, gasUsd: 0.02, sellTaxPct: 0, limitPct: 10 }), true, "unpriced: not offered");
});

test("gas for the sale — in HYPE at a pool's price, covered with a margin; unread is unknown, never «enough»", () => {
  assert.deepEqual(gasFor({ gasUsd: 0.02, hypeUsd: 40, heldHype: 0.01 }), { needHype: 0.0005, covered: true });
  assert.deepEqual(gasFor({ gasUsd: 0.02, hypeUsd: 40, heldHype: 0.0005 * GAS_MARGIN - 1e-9 }), { needHype: 0.0005, covered: false });
  assert.deepEqual(gasFor({ gasUsd: 0.02, hypeUsd: 40, heldHype: 0 }).covered, false);
  assert.deepEqual(gasFor({ gasUsd: 0.02, hypeUsd: 40, heldHype: null }), { needHype: 0.0005, covered: null });
  assert.deepEqual(gasFor({ gasUsd: null, hypeUsd: 40, heldHype: 1 }), { needHype: null, covered: null });
  assert.deepEqual(gasFor({ gasUsd: 0.02, hypeUsd: null, heldHype: 1 }), { needHype: null, covered: null });
});
