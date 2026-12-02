import { test } from "node:test";
import assert from "node:assert/strict";
import { balanceAsItWas, belowFloor, percentOfBips, rateOfFee, rxnFeeUsd, usdOfRawText, withdrawEtaSeconds, withdrawFigures, withdrawFloorRaw, withdrawMostUsd, WITHDRAW_BRIDGED_S, WITHDRAW_SAME_CHAIN_S } from "./agg-money.ts";

test("RXN's fee on a buy at the deployment's rate: 50 and 100 basis points, to the micro-dollar", () => {
  assert.equal(rxnFeeUsd(1.96, 50), 0.0098);
  assert.equal(rxnFeeUsd(1.96, 100), 0.0196);
  assert.equal(rxnFeeUsd(25, 100), 0.25);
  assert.equal(rxnFeeUsd(0, 100), 0, "nothing on nothing");
  assert.equal(rxnFeeUsd(5, 0), 0);
  assert.equal(rxnFeeUsd(Number.NaN, 50), 0);
  assert.equal(percentOfBips(50), 0.5);
  assert.equal(percentOfBips(100), 1);
  assert.equal(percentOfBips(125), 1.25);
});

test("the rate a charged fee stands for, when AGG names none", () => {
  assert.equal(rateOfFee(0.0098, 1.96), 50);
  assert.equal(rateOfFee(0.0196, 1.96), 100);
  assert.equal(rateOfFee(0.0059, 1.96), 30);
  assert.equal(rateOfFee(0.01, 0), null, "nothing to divide by");
});

test("a withdrawal before it is confirmed: what leaves, what arrives, the fee between — and nothing that does not add up", () => {
  assert.deepEqual(withdrawFigures({ amountRaw: "5000000", receiveRaw: "4770000", feeRaw: "230000" }), { sendUsd: 5, receiveUsd: 4.77, feeUsd: 0.23 });
  assert.deepEqual(withdrawFigures({ amountRaw: "5000000", receiveRaw: "4770000", feeRaw: null }), { sendUsd: 5, receiveUsd: 4.77, feeUsd: 0.23 }, "the difference when AGG states no fee");
  assert.deepEqual(withdrawFigures({ amountRaw: "5000000", receiveRaw: "4770000", feeRaw: "900000" }), { sendUsd: 5, receiveUsd: 4.77, feeUsd: 0.23 }, "a fee that would not add up is the difference");
  assert.deepEqual(withdrawFigures({ amountRaw: "5000000", receiveRaw: "4700000", feeRaw: "230000" }), { sendUsd: 5, receiveUsd: 4.7, feeUsd: 0.3 }, "AGG naming its relay fee alone: the fee is all the person loses, never the smaller part");
  assert.equal(withdrawFigures({ amountRaw: "5000000", receiveRaw: null, feeRaw: null }), null);
  assert.equal(withdrawFigures({ amountRaw: "5000000", receiveRaw: "5100000", feeRaw: "0" }), null, "more arriving than leaving is not a figure");
  assert.equal(withdrawFigures({ amountRaw: "5000000", receiveRaw: "0", feeRaw: "0" }), null);
  assert.equal(usdOfRawText("12500000"), 12.5);
  assert.equal(usdOfRawText("5000000000000000000", 18), 5);
  assert.equal(usdOfRawText("-1"), null);
});

test("the most that can go, and about how long", () => {
  assert.equal(withdrawMostUsd(12.499), 12.49, "to the cent below");
  assert.equal(withdrawMostUsd(12.5, 10.2), 10.2, "AGG's own most when smaller");
  assert.equal(withdrawMostUsd(null), 0);
  assert.equal(withdrawMostUsd(-3), 0);
  assert.equal(withdrawEtaSeconds(10, 5), WITHDRAW_SAME_CHAIN_S, "the money already on the chain it goes to");
  assert.equal(withdrawEtaSeconds(2.5, 5), WITHDRAW_BRIDGED_S, "bridged first");
  assert.equal(withdrawEtaSeconds(null, 5), WITHDRAW_BRIDGED_S);
});

test("the floor of a confirmed withdrawal: 1 % under the figure, to the cent below — and below it nothing goes", () => {
  assert.equal(withdrawFloorRaw("4770000"), "4720000");
  assert.equal(withdrawFloorRaw("100000000"), "99000000");
  assert.equal(withdrawFloorRaw("1000"), "0", "under a cent: no floor above zero");
  assert.equal(withdrawFloorRaw("x"), null);
  assert.equal(belowFloor("4770000", "4730000"), false);
  assert.equal(belowFloor("4770000", "4720000"), false, "at the floor it goes");
  assert.equal(belowFloor("4770000", "4719999"), true);
  assert.equal(belowFloor("4770000", null), true, "no figure now: confirm again");
});

test("the balance as it was: only when both are read, a cent's leeway", () => {
  assert.equal(balanceAsItWas(12.5, 12.5), true);
  assert.equal(balanceAsItWas(12.5, 12.49), true);
  assert.equal(balanceAsItWas(12.5, 7.5), false);
  assert.equal(balanceAsItWas(12.5, 20), true, "more came in");
  assert.equal(balanceAsItWas(null, 12.5), null, "not read then: nothing said");
  assert.equal(balanceAsItWas(12.5, null), null);
});
