import { test } from "node:test";
import assert from "node:assert/strict";
import { PREDICT_LADDER, predictAllIn, predictFill, predictLadderGuard, predictLadderPlan, predictLadderStake, predictLeft, predictSpend, predictTopCents, predictWorst } from "./predict-ladder.ts";

const sum = (rungs) => Math.round(rungs.reduce((s, r) => s + r.usd * 100, 0)) / 100;

test("the dearest rung sits under the highest price by the slip cap: its worst fill is still within it", () => {
  assert.equal(predictTopCents(0.6), 58, "60¢ / 1.02 = 58.8 → 58¢");
  assert.equal(predictTopCents(0.5), 49);
  assert.equal(predictTopCents(0.99), 97);
  assert.equal(predictTopCents(0.01), 0, "no rung fits under 1¢");
  for (const max of [0.05, 0.3, 0.6, 0.99]) assert.ok((predictTopCents(max) / 100) * 1.02 <= max + 1e-9, `${max}: the worst fill of the dearest rung`);
});

test("the rungs: as many as asked, the sum to the cent, each between a dollar and the order cap", () => {
  const plan = predictLadderPlan({ budgetUsd: 50, maxPrice: 0.6, maxOrderUsd: 25 });
  assert.equal(plan.problem, null);
  assert.deepEqual(plan.rungs.map((r) => r.price), [0.58, 0.56, 0.54, 0.52, 0.5]);
  assert.deepEqual(plan.rungs.map((r) => r.usd), [10, 10, 10, 10, 10]);
  const odd = predictLadderPlan({ budgetUsd: 10.03, maxPrice: 0.6, maxOrderUsd: 25 });
  assert.deepEqual(odd.rungs.map((r) => r.usd), [2.01, 2.01, 2.01, 2, 2], "leftover cents to the dearest rungs");
  assert.equal(sum(odd.rungs), 10.03);
});

test("the order cap needs more rungs; a small sum gets fewer; never a rung under a dollar or over the cap", () => {
  const capped = predictLadderPlan({ budgetUsd: 300, maxPrice: 0.7, maxOrderUsd: 25 });
  assert.equal(capped.rungs.length, 12);
  assert.ok(capped.rungs.every((r) => r.usd <= 25 && r.usd >= 1));
  assert.equal(sum(capped.rungs), 300);
  const small = predictLadderPlan({ budgetUsd: 3, maxPrice: 0.4, maxOrderUsd: 25 });
  assert.equal(small.rungs.length, 3);
  assert.deepEqual(small.rungs.map((r) => r.usd), [1, 1, 1]);
  const low = predictLadderPlan({ budgetUsd: 20, maxPrice: 0.05, maxOrderUsd: 25 });
  assert.ok(low.rungs.every((r) => r.price >= 0.01), "no rung under 1¢");
});

test("refused: a sum under a dollar, a price outside 1–99¢, a cap under a dollar, a sum the cap would split past twenty", () => {
  assert.equal(predictLadderPlan({ budgetUsd: 0.5, maxPrice: 0.5, maxOrderUsd: 25 }).problem, "BUDGET");
  assert.equal(predictLadderPlan({ budgetUsd: 10, maxPrice: 1, maxOrderUsd: 25 }).problem, "PRICE");
  assert.equal(predictLadderPlan({ budgetUsd: 10, maxPrice: 0, maxOrderUsd: 25 }).problem, "PRICE");
  assert.equal(predictLadderPlan({ budgetUsd: 10, maxPrice: 0.01, maxOrderUsd: 25 }).problem, "PRICE");
  assert.equal(predictLadderPlan({ budgetUsd: 10, maxPrice: 0.5, maxOrderUsd: 0 }).problem, "CAP");
  assert.equal(predictLadderPlan({ budgetUsd: 1000, maxPrice: 0.5, maxOrderUsd: 25 }).problem, "CAP", "40 rungs of $25: more than twenty");
  assert.equal(predictLadderPlan({ budgetUsd: Number.NaN, maxPrice: 0.5, maxOrderUsd: 25 }).problem, "BUDGET");
});

test("the guard: never dearer than the highest price with the slip cap, never over what is left, never over the cap", () => {
  const base = { maxPrice: 0.6, leftUsd: 20, maxOrderUsd: 25 };
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.58, totalUsd: 10, shares: 17 } }), null);
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.59, totalUsd: 10, shares: 16 } }), "PRICE", "59¢ × 1.02 = 60.18¢: over 60¢");
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.61, totalUsd: 10, shares: 16 } }), "PRICE");
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.5, totalUsd: 20.01, shares: 40 } }), "BUDGET");
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.5, totalUsd: 19.7, shares: 40 } }), "BUDGET", "$19.70 may fill at $20.10: over the $20 left");
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.5, totalUsd: 19.6, shares: 40 } }), null, "$19.60 fills at $19.99 at worst");
  assert.equal(predictLadderGuard({ ...base, leftUsd: 100, quote: { price: 0.5, totalUsd: 25.5, shares: 50 } }), "CAP");
  assert.equal(predictLadderGuard({ ...base, quote: { price: null, totalUsd: 10, shares: 10 } }), "NO_PRICE");
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.5, totalUsd: 10, shares: 0 } }), "EMPTY");
});

test("what a buy may spend, and what is left: in cents, never under a dollar", () => {
  assert.equal(predictSpend(10, 50, 25), 10);
  assert.equal(predictSpend(10, 4.5, 25), 4.41, "$4.50 left holds a $4.41 order at its worst fill, $4.50");
  assert.equal(predictSpend(10, 10, 25), 9.8, "the last $10: a $9.80 order, $10.00 at its worst fill");
  assert.equal(predictSpend(10, 10.2, 25), 10);
  assert.equal(predictSpend(10, 1.01, 25), 0, "$1.01 left holds no dollar order at its worst fill");
  assert.equal(predictSpend(10, 0.5, 25), 0, "under a dollar left: nothing more is bought");
  assert.equal(predictSpend(30, 50, 25), 25);
  assert.equal(predictLeft(50, 49.99), 0.01);
  assert.equal(predictLeft(50, 60), 0);
});

test("the stake: the worst case is the whole sum; RXN's fee at most on it; the fewest shares it buys", () => {
  const { rungs } = predictLadderPlan({ budgetUsd: 50, maxPrice: 0.6, maxOrderUsd: 25 });
  const stake = predictLadderStake(rungs, 50);
  assert.equal(stake.worstUsd, 50);
  assert.equal(stake.rxnFeeMaxUsd, 0.25, "50 bps inside $50: $0.2488 → $0.25");
  assert.ok(stake.sharesAtLeast > 80 && stake.sharesAtLeast < 100);
  assert.equal(predictLadderStake(rungs, 100).rxnFeeMaxUsd, 0.5);
  assert.equal(PREDICT_LADDER.slipBps, 200);
});

test("a buy previewed: the book walked best first, RXN's fee on what the shares cost, both ways it ends", async () => {
  const { predictBuyPreview } = await import("./predict-ladder.ts");
  const asks = [{ price: 0.6, size: 10 }, { price: 0.58, size: 10 }, { price: 0.62, size: 100 }];
  const agg = predictBuyPreview({ asks, spendUsd: 20, rxnBips: 50, venueBuyRate: null, settleRate: 0, wholeShares: false });
  assert.equal(agg.problem, null);
  assert.equal(agg.worstPrice, 0.62, "58¢ and 60¢ taken whole, then 62¢");
  assert.ok(Math.abs(agg.totalUsd - 20) < 1e-4, "the sum is the most it takes, fees in");
  assert.ok(Math.abs(agg.rxnFeeUsd - agg.contractsUsd * 0.005) < 1e-6);
  assert.equal(agg.venueFeeUsd, null, "a venue fee the book does not state is said so, never zero");
  assert.equal(agg.netIfLosesUsd, -20);
  assert.equal(agg.netIfWinsUsd, 13.07, "33.07 shares pay $33.07 if the side wins, less the $20 spent");
  const hip = predictBuyPreview({ asks, spendUsd: 20, rxnBips: 0, venueBuyRate: 0, settleRate: 0.0007, wholeShares: true });
  assert.equal(hip.shares, 33, "whole shares on Hyperliquid");
  assert.equal(hip.rxnFeeUsd, 0, "no RXN fee on a Hyperliquid buy");
  assert.equal(hip.venueFeeUsd, 0);
  assert.ok(Math.abs(hip.payoutIfWinsUsd - 33 * 0.9993) < 1e-6, "the venue's fee at a win's settlement");
  const thin = predictBuyPreview({ asks: [{ price: 0.5, size: 4 }], spendUsd: 20, rxnBips: 0, venueBuyRate: 0, settleRate: 0, wholeShares: true });
  assert.equal(thin.short, true, "the book ran out: said");
  assert.equal(thin.totalUsd, 2);
  assert.equal(predictBuyPreview({ asks: [], spendUsd: 5, rxnBips: 0, venueBuyRate: 0, settleRate: 0, wholeShares: true }).problem, "NO_ASKS");
  assert.equal(predictBuyPreview({ asks, spendUsd: 0.3, rxnBips: 0, venueBuyRate: 0, settleRate: 0, wholeShares: true }).problem, "TOO_SMALL");
  assert.equal(predictBuyPreview({ asks, spendUsd: 0, rxnBips: 0, venueBuyRate: 0, settleRate: 0, wholeShares: true }).problem, "NO_AMOUNT");
});

test("the highest price holds fees in: the dearest rung sits under it by the slip cap and RXN's fee; a quote is weighed by what a share costs with its fees", () => {
  assert.equal(predictTopCents(0.9), 88, "90¢ / 1.02 = 88.2");
  assert.equal(predictTopCents(0.9, 200, 50), 87, "90¢ / 1.02 / 1.005 = 87.8");
  for (const max of [0.05, 0.3, 0.6, 0.9, 0.99]) assert.ok((predictTopCents(max, 200, 100) / 100) * 1.02 * 1.01 <= max + 1e-9, `${max}`);
  assert.deepEqual(predictLadderPlan({ budgetUsd: 50, maxPrice: 0.9, maxOrderUsd: 25, feeBips: 50 }).rungs.map((r) => r.price), [0.87, 0.85, 0.83, 0.81, 0.79]);
  assert.equal(predictAllIn({ price: 0.58, totalUsd: 10, shares: 17 }), 10 / 17, "the total over the shares");
  assert.equal(predictAllIn({ price: 0.6, totalUsd: 1, shares: 2 }), 0.6, "never under the venue's own price");
  /* 58.5¢ on the venue, 58.8¢ with fees: × 1.02 = 59.98¢ — within 60¢; 58.9¢ with fees is not. */
  const base = { maxPrice: 0.6, leftUsd: 20, maxOrderUsd: 25 };
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.585, totalUsd: 10, shares: 17 } }), null);
  assert.equal(predictLadderGuard({ ...base, quote: { price: 0.585, totalUsd: 10, shares: 16.97 } }), "PRICE", "the fees push a share over");
});

test("what a fill took: the venues' sum and shares and the quote's fees — not the quote's figures; dearer than the limit after all is said", () => {
  const quote = { totalUsd: 10, feesUsd: 0.05, shares: 17.36, price: 0.57 };
  assert.deepEqual(predictFill({ quote, filledUsd: 9.8, filledShares: 17.36, maxPrice: 0.6 }), { spentUsd: 9.85, shares: 17.36, avg: 9.8 / 17.36, over: false });
  const none = predictFill({ quote, filledUsd: null, filledShares: null, maxPrice: 0.6 });
  assert.deepEqual([none.spentUsd, none.shares, none.avg], [10, 17.36, 0.57], "the venues said no sum: the quote's stands");
  const part = predictFill({ quote, filledUsd: 5.1, filledShares: 8.9, maxPrice: 0.6 });
  assert.deepEqual([part.spentUsd, part.shares, part.over], [5.15, 8.9, false], "a part fill: its own sum, the fees whole");
  assert.equal(predictFill({ quote, filledUsd: 9.95, filledShares: 16.2, maxPrice: 0.6 }).over, true, "$10.00 for 16.2 shares: 61.7¢ a share, fees in");
  assert.equal(predictFill({ quote, filledUsd: 9.95, filledShares: 16.67, maxPrice: 0.6 }).over, false, "59.99¢: within");
});

test("the sum is a hard ceiling: every rung filled at the worst slip the route allows still spends no more than the sum", () => {
  assert.equal(predictWorst(10), 10.2);
  assert.equal(predictWorst(9.8), 10);
  assert.equal(predictWorst(0), 0);
  for (const budgetUsd of [5, 12.34, 50, 99.99, 250]) {
    for (const maxOrderUsd of [5, 25]) {
      const { rungs, problem } = predictLadderPlan({ budgetUsd, maxPrice: 0.6, maxOrderUsd, feeBips: 50 });
      if (problem) continue;
      /* Each order asks what the next rung may spend, its quote totals that, and it fills at the whole slip on top. */
      let spent = 0;
      for (const r of rungs) {
        const left = predictLeft(budgetUsd, spent);
        const ask = predictSpend(r.usd, left, maxOrderUsd);
        if (ask === 0) break;
        assert.equal(predictLadderGuard({ quote: { price: 0.5, totalUsd: ask, shares: ask / 0.55 }, maxPrice: 0.6, leftUsd: left, maxOrderUsd }), null, `${budgetUsd}/${r.i}: the guard lets it go`);
        spent = Math.round((spent + predictWorst(ask)) * 100) / 100;
        assert.ok(spent <= budgetUsd + 1e-9, `${budgetUsd} at ${maxOrderUsd}: $${spent} after rung ${r.i}`);
      }
    }
  }
});
