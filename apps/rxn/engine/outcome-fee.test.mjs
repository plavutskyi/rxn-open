import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OUTCOME_FEE_BOTH,
  OUTCOME_FEE_ON_TENTHS,
  OUTCOME_FEE_SALE_ONLY,
  outcomeBuyFeeOn,
  outcomeBuyRxnRate,
  outcomeFeeSchedule,
  outcomeFeeTenths,
  outcomeSaleRxnRate,
  tenthsRate,
} from "./outcome-fee.ts";
import { RYNTRA_PERP_FEE_TENTHS_BPS } from "./market.ts";
import { RYNTRA_FEE_TENTHS, ryntraTenthsFor } from "./ticket.ts";

/** RXN's fee on an outcome order — a buy and a sale, by the deployment's switch. */

const ORDERS = [
  ["market", "Ioc"],
  ["limit", "Gtc"],
  ["limit", "Ioc"],
  ["limit", "Alo"],
];

test("switch off — as before: a buy tagged at 0, a sale 0.02 % (the terminal's rate on an order), post-only 0", () => {
  assert.deepEqual(OUTCOME_FEE_SALE_ONLY, { buy: 0, sale: 20, postOnly: 0 });
  assert.equal(OUTCOME_FEE_SALE_ONLY.sale, RYNTRA_FEE_TENTHS.order, "one figure with the ticket's");
  for (const [type, tif] of ORDERS) {
    assert.equal(outcomeFeeTenths("buy", type, tif, false), 0, `buy ${type} ${tif}`);
    /* A sale is charged as every order of the terminal: the engine's own rate for it. */
    assert.equal(outcomeFeeTenths("sell", type, tif, false), ryntraTenthsFor(type, tif), `sell ${type} ${tif}`);
  }
});

test("switch on: 0.05 % on a buy and on a sale that may take, 0 on post-only — never past the ceiling every person approved", () => {
  assert.equal(OUTCOME_FEE_ON_TENTHS, 50, "5 bps");
  assert.deepEqual(OUTCOME_FEE_BOTH, { buy: 50, sale: 50, postOnly: 0 });
  for (const [type, tif] of ORDERS) {
    const want = type === "limit" && tif === "Alo" ? 0 : 50;
    assert.equal(outcomeFeeTenths("buy", type, tif, true), want, `buy ${type} ${tif}`);
    assert.equal(outcomeFeeTenths("sell", type, tif, true), want, `sell ${type} ${tif}`);
  }
  for (const schedule of [OUTCOME_FEE_SALE_ONLY, OUTCOME_FEE_BOTH]) {
    for (const rate of Object.values(schedule)) {
      assert.ok(Number.isInteger(rate) && rate >= 0 && rate <= RYNTRA_PERP_FEE_TENTHS_BPS, `${rate} within the approved ceiling (${RYNTRA_PERP_FEE_TENTHS_BPS})`);
    }
  }
});

test("the approval decides too: a ceiling under 0.05 % is charged as with the switch off, never refused and never past it", () => {
  assert.equal(outcomeBuyFeeOn(true, null), true, "unknown (no wallet yet): the dearer reading");
  assert.equal(outcomeBuyFeeOn(true, 50), true);
  assert.equal(outcomeBuyFeeOn(true, 200), true);
  assert.equal(outcomeBuyFeeOn(true, 20), false);
  assert.equal(outcomeBuyFeeOn(false, 50), false);
  assert.deepEqual(outcomeFeeSchedule(true, 49), OUTCOME_FEE_SALE_ONLY);
  assert.deepEqual(outcomeFeeSchedule(true, 50), OUTCOME_FEE_BOTH);
  assert.equal(outcomeFeeTenths("buy", "market", "Ioc", true, 20), 0);
  assert.equal(outcomeFeeTenths("sell", "market", "Ioc", true, 20), 20);
  for (const approved of [20, 30, 49, 50, 100]) {
    for (const [type, tif] of ORDERS) {
      for (const action of ["buy", "sell"]) assert.ok(outcomeFeeTenths(action, type, tif, true, approved) <= approved, `${action} ${type} ${tif} under ${approved}`);
    }
  }
});

test("as a share of the order: the sale and the buy at the market, 0 where the builder does not ride", () => {
  assert.equal(tenthsRate(50), 0.0005);
  assert.equal(outcomeSaleRxnRate(false), 0.0002);
  assert.equal(outcomeSaleRxnRate(true), 0.0005);
  assert.equal(outcomeBuyRxnRate(false), 0);
  assert.equal(outcomeBuyRxnRate(true), 0.0005);
  assert.equal(outcomeSaleRxnRate(true, false), 0);
  assert.equal(outcomeBuyRxnRate(true, false), 0);
});
