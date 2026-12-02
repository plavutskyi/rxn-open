import assert from "node:assert/strict";
import test from "node:test";

import { balanceOf, CASHBACK, cashFillOf, claimFor, emptyTally, exchangeFeeMicro, fillCashbackMicro, fillKey, microOf, settledBefore, tallyOn, whoseOf } from "./cashback.ts";

const A = "0x5555555555555555555555555555555555555555";
const DAY = 86_400_000;

// A fill of a trader through RXN as mainnet's `userFills` answers it (the figures of a real fill on 26.11.2026, the trader made up) (BTC, taker): fee 1.18745 USDC, of it
// RXN's builder fee 0.365369 (2 bps) — Hyperliquid's own part 0.822081 (4.5 bps of 1,826.85 USD).
const REAL = { coin: "BTC", px: "60733.0", sz: "0.03008", side: "B", time: 1795655036092, startPosition: "0.0", dir: "Open Long", closedPnl: "0.0", hash: "0xea54", oid: 616913463528, crossed: true, fee: "1.18745", builderFee: "0.365369", tid: 657619142517614, cloid: "0xb75c5c7d3892295c8630fd14b0b70c00", feeToken: "USDC", twapId: null };

const fill = (over = {}) => ({ at: 1_000, coin: "BTC", side: "B", px: "60000", sz: "0.01", tid: 1, feeMicro: 390_000, builderFeeMicro: 120_000, feeToken: "USDC", ...over });

test("the operator's terms: 20 % of Hyperliquid's own fee back (twice Tiger's), never more than 75 % of RXN's own fee on the fill, a claim from $10, a fill counted once its day's builder file is final", () => {
  assert.equal(CASHBACK.feeBps, 2_000);
  assert.equal(CASHBACK.rxnCapBps, 7_500);
  assert.equal(CASHBACK.minClaimMicro, 10_000_000);
  assert.equal(CASHBACK.settleMs, 2 * DAY);
  // 26.11 08:00 UTC: fills before 25.11 00:00 count — 24.11's file is out by then, 25.11's is not.
  assert.equal(settledBefore(Date.parse("2026-11-26T08:00:00Z")), Date.parse("2026-11-25T00:00:00Z"));
  assert.equal(settledBefore(Date.parse("2026-11-26T00:00:00Z")), Date.parse("2026-11-25T00:00:00Z"));
});

test("a real fill: Hyperliquid's part is the whole fee less RXN's, and a fifth of it comes back", () => {
  const f = cashFillOf(REAL);
  assert.deepEqual(f, { at: 1795655036092, coin: "BTC", side: "B", px: "60733.0", sz: "0.03008", tid: 657619142517614, feeMicro: 1_187_450, builderFeeMicro: 365_369, feeToken: "USDC" });
  assert.equal(exchangeFeeMicro(f), 822_081);
  assert.equal(fillCashbackMicro(f), 164_416, "0.9 bp of the 2 bp RXN took: under the cap");
  // Not a fill: nothing.
  for (const bad of [null, {}, { ...REAL, fee: "x" }, { ...REAL, time: "1" }, { ...REAL, tid: 1.5 }, { ...REAL, px: 1 }]) assert.equal(cashFillOf(bad), null);
  // No builder fee field: none.
  assert.equal(cashFillOf({ ...REAL, builderFee: undefined }).builderFeeMicro, 0);
});

test("dollar coins only, never below zero: a spot buy's fee in the token, a maker's rebate", () => {
  assert.equal(exchangeFeeMicro(fill({ feeToken: "HYPE" })), 0);
  assert.equal(exchangeFeeMicro(fill({ feeToken: "USDH" })), 270_000);
  assert.equal(fillCashbackMicro(fill({ feeMicro: -30_000, builderFeeMicro: 0 })), 0, "a rebate");
  assert.equal(microOf("-0.0015"), -1_500);
  assert.equal(microOf("0.0000009"), 0);
  assert.equal(microOf("abc"), null);
});

test("never more than three quarters of RXN's own fee on a fill: where Hyperliquid's part is high, the cap holds", () => {
  // A HIP-3 market whose venue takes its own share on top: 11 bps to Hyperliquid and the venue, 2 bps to RXN.
  const dear = fill({ feeMicro: 1_300_000, builderFeeMicro: 200_000 });
  assert.equal(exchangeFeeMicro(dear), 1_100_000);
  assert.equal(fillCashbackMicro(dear), 150_000, "20 % would be 220,000: the cap is 75 % of RXN's 200,000");
  assert.equal(fillCashbackMicro(fill({ feeMicro: 390_000, builderFeeMicro: 0 })), 0, "no fee of RXN's: nothing back");
});

test("whose a fill is: RXN's file lists it, RXN is the trader's only builder, a fee neither proves, or none", () => {
  const f = fill({ at: Date.parse("2026-11-24T11:56:51.300Z"), px: "60392.0", sz: "0.0003" });
  // The file writes the second, `Bid`, and numbers as numbers.
  const keys = new Set([fillKey(A, "BTC", "Bid", Date.parse("2026-11-24T11:56:51Z"), "60392", "0.0003")]);
  assert.equal(whoseOf(A, f, keys, false), "file");
  assert.equal(whoseOf(A.toUpperCase().replace("0X", "0x"), f, keys, false), "file", "the address in any case");
  assert.equal(whoseOf(A, { ...f, sz: "0.0004" }, keys, true), "only");
  assert.equal(whoseOf(A, { ...f, sz: "0.0004" }, keys, false), "rate");
  assert.equal(whoseOf(A, { ...f, builderFeeMicro: 0 }, keys, true), "none");
});

test("a tally counts each fill once, only settled ones, credits what is proven, keeps the rest apart", () => {
  const from = 0;
  const t0 = emptyTally(A, from);
  const keys = new Set([fillKey(A, "BTC", "B", 1_000, "60000", "0.01")]);
  const fills = [
    fill({ at: 1_000, tid: 1 }), // in the file
    fill({ at: 2_000, tid: 2, sz: "0.02" }), // not in the file
    fill({ at: 2_000, tid: 3, sz: "0.03", builderFeeMicro: 0 }), // no builder: not RXN's order
    fill({ at: 9_000, tid: 4 }), // not settled yet
  ];
  const t1 = tallyOn(t0, fills, 5_000, keys, false);
  assert.equal(t1.creditedMicro, 54_000, "the file's fill alone");
  assert.equal(t1.fileMicro, 54_000);
  assert.equal(t1.unprovenMicro, 54_000, "the other with a builder fee: shown, not credited");
  assert.equal(t1.fills, 1);
  assert.equal(t1.volumeMicro, 600_000_000);
  assert.equal(t1.through, 4_999, "read up to the settled line");
  // Counted again with the same fills and more: nothing twice.
  const t2 = tallyOn(t1, fills, 10_000, keys, false);
  assert.equal(t2.creditedMicro, 54_000);
  assert.equal(t2.unprovenMicro, 108_000, "only the newly settled fill added");
  // RXN the only builder: every builder fee is RXN's.
  const only = tallyOn(t0, fills, 5_000, new Set(), true);
  assert.equal(only.creditedMicro, 108_000);
  assert.equal(only.fileMicro, 0);
});

test("a page of fills that ends inside one millisecond: the rest of that millisecond is counted next time, not twice", () => {
  const t0 = emptyTally(A, 0);
  const a = fill({ at: 3_000, tid: 10 });
  const b = fill({ at: 3_000, tid: 11 });
  // The first read saw only `a` (its page ended there) and could read on later — `until` past it.
  const t1 = tallyOn(t0, [a], 3_001, new Set(), true);
  assert.deepEqual([t1.through, t1.edge], [3_000, [10]]);
  const t2 = tallyOn(t1, [a, b], 3_001, new Set(), true);
  assert.equal(t2.creditedMicro, 108_000);
  assert.deepEqual(t2.edge, [10, 11]);
});

test("a balance: credited less paid less the open claim; others' claims are not mine; paid above credited is said", () => {
  const B = "0x1111111111111111111111111111111111111111";
  const claims = [
    { id: "c1", user: A, micro: 12_000_000, at: 1, paid: { at: 2, tx: "0xaa" } },
    { id: "c2", user: A.toUpperCase().replace("0X", "0x"), micro: 3_000_000, at: 3 },
    { id: "c3", user: B, micro: 50_000_000, at: 4 },
    { id: "bad", user: A, micro: -5, at: 5 },
  ];
  const b = balanceOf(A, 20_000_000, claims);
  assert.deepEqual([b.paidMicro, b.askedMicro, b.availableMicro, b.overpaidMicro, b.open.id], [12_000_000, 3_000_000, 5_000_000, 0, "c2"]);
  const over = balanceOf(A, 10_000_000, claims);
  assert.deepEqual([over.availableMicro, over.overpaidMicro], [0, 5_000_000]);
});

test("a claim takes all that is available from $10, one open at a time", () => {
  const first = claimFor(balanceOf(A, 25_500_000, []), A, "c1", 100);
  assert.deepEqual(first, { ok: true, claim: { id: "c1", user: A, micro: 25_500_000, at: 100 } });
  assert.deepEqual(claimFor(balanceOf(A, 40_000_000, [first.claim]), A, "c2", 200), { ok: false, why: "open" });
  const paid = { ...first.claim, paid: { at: 150, tx: "0xbb" } };
  assert.deepEqual(claimFor(balanceOf(A, 25_500_000, [paid]), A, "c2", 200), { ok: false, why: "below-min" });
  assert.deepEqual(claimFor(balanceOf(A, 35_500_000, [paid]), A, "c2", 200), { ok: true, claim: { id: "c2", user: A, micro: 10_000_000, at: 200 } });
  assert.deepEqual(claimFor(balanceOf(A, 9_999_999, []), A, "c1", 1), { ok: false, why: "below-min" });
});
