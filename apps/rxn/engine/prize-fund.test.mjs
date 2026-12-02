import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { COUNTER_MIN_MICRO, fundOf, incomeOf, microOfDecimal, publicFundOf } from "./prize-fund.ts";

// Hyperliquid's `referral` answer for a code owner's address, in the shape mainnet answers it; the addresses are made up.
const READY = JSON.parse(readFileSync(new URL("./fixtures/hl-referral-owner.json", import.meta.url), "utf8"));

test("Hyperliquid's dollar figures in whole micro-USDC, the digits past the sixth dropped", () => {
  assert.equal(microOfDecimal("86.057159"), 86_057_159);
  assert.equal(microOfDecimal("0.0"), 0);
  assert.equal(microOfDecimal("30345285.2808267698"), 30_345_285_280_826);
  assert.equal(microOfDecimal("5"), 5_000_000);
  assert.equal(microOfDecimal(1.5), 1_500_000);
  for (const bad of ["", "-1", "1e3", "abc", null, undefined, {}, -2, Number.NaN]) assert.equal(microOfDecimal(bad), null, String(bad));
});

test("the income is the sum of what Hyperliquid rewarded the referrer per trader — never the claimable balance", () => {
  const income = incomeOf(READY);
  assert.deepEqual(income, { code: "RXNDEMO", referred: 3, counted: 3, volumeMicro: 80_761_380_000 + 239_794_540_000 + 1_250_000_000, incomeMicro: 5_062_185 + 16_507_441 + 125_004, partial: false });
  // The answer's claimed and unclaimed rewards hold the builder's fees too: they never enter the income.
  assert.ok(Number(READY.claimedRewards) + Number(READY.unclaimedRewards) > income.incomeMicro / 1e6);
});

test("an address with no code yet is a fund with nothing in it; an answer not read is null", () => {
  assert.deepEqual(incomeOf({ referredBy: null, cumVlm: "12000.0", referrerState: { stage: "needToCreateCode", data: {} } }), { code: null, referred: 0, counted: 0, volumeMicro: 0, incomeMicro: 0, partial: false });
  assert.equal(incomeOf(null), null);
  assert.equal(incomeOf({ referredBy: null }), null);
  assert.equal(incomeOf({ referrerState: { stage: "ready", data: { code: "RXNDEMO" } } }), null, "no list");
  const hole = structuredClone(READY);
  hole.referrerState.data.referralStates[1].cumFeesRewardedToReferrer = "n/a";
  assert.equal(incomeOf(hole), null, "a sum with a hole in it is never the fund");
});

test("fewer traders listed than counted: the sums are a floor", () => {
  const cut = structuredClone(READY);
  cut.referrerState.data.nReferrals = 40;
  assert.deepEqual({ ...incomeOf(cut) }, { ...incomeOf(READY), counted: 40, partial: true });
});

test("the fund: in, less every payout recorded by then; overpaid said, never netted", () => {
  const income = incomeOf(READY);
  const payouts = [
    { at: 1_000, micro: 10_000_000, tx: "0xaa", why: "week prize" },
    { at: 2_000, micro: 1_000_000, tx: "0xbb", why: "week prize" },
    { at: 9_000, micro: 1_000_000, tx: "0xcc", why: "after the read" },
    { at: 1_500, micro: 0, tx: "0xdd", why: "not an amount" },
  ];
  const fund = fundOf(income, payouts, 5_000);
  assert.equal(fund.paidMicro, 11_000_000);
  assert.equal(fund.balanceMicro, income.incomeMicro - 11_000_000);
  assert.equal(fund.overpaidMicro, 0);
  assert.equal(fund.strayed, 2);
  const over = fundOf(income, [{ at: 1, micro: income.incomeMicro + 5, tx: "0xee", why: "too much" }], 5_000);
  assert.equal(over.balanceMicro, 0);
  assert.equal(over.overpaidMicro, 5);
});

test("the public counter: nothing until a whole dollar is in, then whole dollars and counts only", () => {
  const income = incomeOf(READY);
  const shown = publicFundOf(fundOf(income, [{ at: 1, micro: 2_500_000, tx: "0xaa", why: "prize" }], 10));
  assert.deepEqual(shown, { v: 1, code: "RXNDEMO", inUsd: 21, paidUsd: 2, leftUsd: 19, traders: 3, atLeast: false, asOf: 10 });
  assert.equal(JSON.stringify(shown).includes("0x"), false, "no address in it");
  const none = { code: null, referred: 0, counted: 0, volumeMicro: 0, incomeMicro: 0, partial: false };
  assert.equal(publicFundOf(fundOf(none, [], 10)), null, "no code yet");
  assert.equal(publicFundOf(fundOf({ ...income, incomeMicro: COUNTER_MIN_MICRO - 1 }, [], 10)), null, "under a dollar");
  assert.equal(publicFundOf(fundOf({ ...income, incomeMicro: COUNTER_MIN_MICRO }, [], 10))?.inUsd, 1);
});
