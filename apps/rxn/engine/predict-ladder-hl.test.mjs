import assert from "node:assert/strict";
import { test } from "node:test";
import { LADDER_RXN_RATE, ladderFromBudget, ladderPlan, ladderProblem, ladderShares } from "./bots/ladder.ts";
import { MIN_ORDER_USD } from "./market.ts";
import { HL_LADDER, hlCost, hlLadderParams, hlLadderPlan, hlLadderProblem, hlMinBudget, hlPairCap, hlPreview, hlRungMaxUsd, hlSpent, hlSummary } from "./predict-ladder-hl.ts";

const MARKET = { yes: "#62970", no: "#62971", feeScale: 1 };
const HOUR = 3_600_000;
const TOPS = { yes: { bid: 0.48, ask: 0.5 }, no: { bid: 0.5, ask: 0.52 } };
const input = (over = {}) => ({ tops: TOPS, resting: [], fills: [], dayElsewhereUsd: 0, msToClose: HOUR, settled: false, ...over });
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

/** A small, repeatable random: the same cases on every run. */
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

test("at Demo's own rate the live plan is Demo's plan, on 2 000 books, budgets, orders and fills", () => {
  const r = random(299);
  for (let n = 0; n < 2_000; n += 1) {
    const budget = [21.79, 30, 50, 120, 200, 500][Math.floor(r() * 6)];
    const step = [10, 10, 25][Math.floor(r() * 3)];
    const feeScale = [null, 0, 1, 2][Math.floor(r() * 4)];
    const market = { ...MARKET, feeScale };
    const bid = Math.round((0.02 + r() * 0.95) * 100) / 100;
    const ask = Math.min(0.99, Math.round((bid + 0.01 + Math.floor(r() * 3) / 100) * 100) / 100);
    const tops = r() < 0.5 ? { yes: { bid, ask }, no: null } : { yes: { bid, ask }, no: { bid: Math.round((1 - ask) * 100) / 100, ask: Math.round((1 - bid) * 100) / 100 } };
    const demo = { ...ladderFromBudget(market, budget), orderUsd: step };
    const live = { ...hlLadderParams({ market, budgetUsd: budget, stepUsd: step, rate: LADDER_RXN_RATE }) };
    const resting = [];
    const fills = [];
    for (let i = 0; i < Math.floor(r() * 4); i += 1) {
      const side = r() < 0.5 ? "yes" : "no";
      const price = Math.round((0.05 + r() * 0.4) * 100) / 100;
      if (r() < 0.5) resting.push({ id: `o${i}`, side, price, shares: ladderShares(step, price) });
      else fills.push({ side, price, shares: ladderShares(step, price) });
    }
    const msToClose = r() < 0.1 ? 30_000 : HOUR;
    const a = ladderPlan(demo, input({ tops, resting, fills, msToClose }));
    const b = hlLadderPlan(live, input({ tops, resting, fills, msToClose }));
    assert.deepEqual(b, a, `case ${n}`);
    assert.equal(hlLadderProblem(live), ladderProblem(demo), `problem ${n}`);
  }
});

test("the fee is the caller's — a rung, a pair, the least budget and the plan move with it, never with a number of this module's", () => {
  near(hlCost(0.5, 20, 0), 10);
  near(hlCost(0.5, 20, 0.0005), 10.005);
  near(hlPairCap(1, 0), 1 - 0.0014);
  near(hlPairCap(1, 0.0005), (1 - 0.0014) / 1.0005);
  /* $10 at 99¢ is 11 shares: $10.89, and the fee on top. */
  near(hlRungMaxUsd(hlLadderParams({ market: MARKET, budgetUsd: 200, stepUsd: 10, rate: 0 })), 10.89);
  near(hlRungMaxUsd(hlLadderParams({ market: MARKET, budgetUsd: 200, stepUsd: 10, rate: 0.0005 })), 10.89 * 1.0005);
  assert.equal(hlMinBudget(10, 0), 21.78);
  assert.equal(hlMinBudget(10, 0.0005), 21.8);
  /* A negative or broken rate is no fee, never a discount on the budget. */
  assert.equal(hlLadderParams({ market: MARKET, budgetUsd: 50, stepUsd: 10, rate: -1 }).rate, 0);
  assert.equal(hlLadderParams({ market: MARKET, budgetUsd: 50, stepUsd: 10, rate: Number.NaN }).rate, 0);
  /* At a higher rate the same budget rests no more than it holds, fees in. */
  for (const rate of [0, 0.0001, 0.0005, 0.002]) {
    const p = hlLadderParams({ market: MARKET, budgetUsd: 100, stepUsd: 10, rate });
    const plan = hlLadderPlan(p, input());
    assert.ok(plan.restingUsd <= 100 + 1e-9, `${rate}: ${plan.restingUsd}`);
    for (const o of plan.place) near(o.usd, hlCost(o.price, o.shares, rate));
  }
});

test("every order is Hyperliquid's least order or more, in whole shares, at its own price", () => {
  for (const step of HL_LADDER.steps) {
    for (let cents = 2; cents <= 98; cents += 3) {
      const bid = cents / 100;
      const p = hlLadderParams({ market: { ...MARKET, feeScale: 0 }, budgetUsd: 400, stepUsd: step, rate: 0 });
      const plan = hlLadderPlan(p, input({ tops: { yes: { bid, ask: Math.round((bid + 0.01) * 100) / 100 }, no: null } }));
      for (const o of plan.place) {
        assert.ok(Number.isSafeInteger(o.shares) && o.shares > 0, `${o.key}`);
        assert.ok(o.shares * o.price >= MIN_ORDER_USD - 1e-9, `${o.key}: ${o.shares} × ${o.price}`);
        assert.ok(o.shares * o.price >= step - 1e-9, `${o.key}: under the step`);
      }
    }
  }
  /* A step under the venue's least order is no ladder. */
  assert.equal(hlLadderProblem(hlLadderParams({ market: MARKET, budgetUsd: 200, stepUsd: 9.99, rate: 0 })), "BELOW_MINIMUM");
  assert.equal(hlLadderProblem(hlLadderParams({ market: MARKET, budgetUsd: 21.77, stepUsd: 10, rate: 0 })), "BUDGET");
  assert.equal(hlLadderProblem(hlLadderParams({ market: MARKET, budgetUsd: 21.78, stepUsd: 10, rate: 0 })), null);
  assert.equal(hlLadderProblem(hlLadderParams({ market: MARKET, budgetUsd: HL_LADDER.maxBudgetUsd + 1, stepUsd: 10, rate: 0 })), "TOO_MUCH");
});

test("the market's last minute takes every order off and places none; after the close nothing rests", () => {
  const p = hlLadderParams({ market: MARKET, budgetUsd: 200, stepUsd: 10, rate: 0 });
  const resting = [{ id: "a", side: "yes", price: 0.45, shares: 23 }, { id: "b", side: "no", price: 0.5, shares: 20 }];
  const closing = hlLadderPlan(p, input({ resting, msToClose: 60_000 }));
  assert.equal(closing.phase, "closing");
  assert.deepEqual(closing.place, []);
  assert.deepEqual(closing.cancel.map((c) => [c.id, c.why]), [["a", "CLOSING"], ["b", "CLOSING"]]);
  const over = hlLadderPlan(p, input({ resting, msToClose: -1 }));
  assert.equal(over.phase, "settled");
  assert.equal(over.cancel.length, 2);
  /* A minute and a second out it still quotes. */
  assert.equal(hlLadderPlan(p, input({ msToClose: 61_000 })).phase, "quoting");
});

test("asked again with its own orders resting, the plan asks for nothing more — a look never places a rung twice", () => {
  const p = hlLadderParams({ market: MARKET, budgetUsd: 200, stepUsd: 10, rate: 0 });
  const first = hlLadderPlan(p, input());
  assert.ok(first.place.length > 0);
  const resting = first.place.map((o) => ({ id: o.key, side: o.side, price: o.price, shares: o.shares }));
  const again = hlLadderPlan(p, input({ resting }));
  assert.deepEqual(again.place, []);
  assert.deepEqual(again.cancel, []);
  /* A second order on the same rung is a duplicate: off. */
  const twice = hlLadderPlan(p, input({ resting: [...resting, { ...resting[0], id: "dup" }] }));
  assert.deepEqual(twice.cancel, [{ id: "dup", why: "DUPLICATE" }]);
  assert.deepEqual(twice.place, []);
});

test("before the start — the orders now, the most it can spend, RXN's fee at most at the ticket's rate, Hyperliquid's on a win", () => {
  const p = hlLadderParams({ market: MARKET, budgetUsd: 100, stepUsd: 10, rate: 0.0005 });
  const view = hlPreview(p, TOPS, HOUR);
  assert.equal(view.problem, null);
  assert.equal(view.yes + view.no, view.place.length);
  assert.ok(view.yes > 0 && view.no > 0);
  assert.equal(view.maxUsd, 100);
  assert.ok(view.firstUsd <= 100);
  near(view.rxnFeeMaxUsd, 0.05);
  assert.equal(view.maxBought, 9);
  near(view.settleRate, 0.0014);
  /* At no fee, no fee is said. */
  assert.equal(hlPreview(hlLadderParams({ market: MARKET, budgetUsd: 100, stepUsd: 10, rate: 0 }), TOPS, HOUR).rxnFeeMaxUsd, 0);
  /* One side at 99¢: no ladder, said before the start. */
  assert.equal(hlPreview(p, { yes: { bid: 0.99, ask: 0.995 }, no: null }, HOUR).problem, "ONE_SIDED");
  assert.equal(hlPreview(p, { yes: null, no: null }, HOUR).problem, "NO_PRICE");
  assert.equal(hlPreview(hlLadderParams({ market: MARKET, budgetUsd: 15, stepUsd: 10, rate: 0 }), TOPS, HOUR).problem, "BUDGET");
});

test("what a run comes to — the whole spend lost if the side it holds loses, $1 a winning share less Hyperliquid's fee", () => {
  const fills = [{ side: "yes", price: 0.4, shares: 25 }, { side: "yes", price: 0.39, shares: 26 }];
  const s = hlSummary(fills, 0, 0.0005, null);
  near(s.boughtUsd, 10 + 10.14);
  near(s.rxnFeeUsd, 20.14 * 0.0005);
  near(s.ifNo.netUsd, -(20.14 * 1.0005));
  near(s.ifYes.netUsd, 51 * (1 - 0.0007) - 20.14 * 1.0005);
  near(hlSpent(fills, 0.0005), 20.14 * 1.0005);
  assert.equal(s.settled, null);
  assert.deepEqual(hlSummary(fills, 0, 0.0005, "no").settled, s.ifNo);
});
