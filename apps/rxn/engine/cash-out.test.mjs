import { test } from "node:test";
import assert from "node:assert/strict";
import { aggCashOutParts, aggPartShares, aggSellable, cashOut, cashOutParts, cashOutState, leftState, partResult } from "./cash-out.ts";
import { OUTCOME_FEE_SALE_ONLY, outcomeSaleRxnRate } from "./outcome-fee.ts";
import { outcomeSaleRate, outcomeTickOf, sellAllPlan } from "./outcome-position.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const deep = (price) => [{ price, size: 10_000 }];
const RXN = OUTCOME_FEE_SALE_ONLY.sale / 100_000;

test("25, 50 and 75 % and Max of 100 shares bid 60¢: whole shares, the market's room, every fee, and what stays held", () => {
  const base = { free: 100, cost: 42, bids: deep(0.6), feeScale: 1, rides: true, buyFee: false };
  const want = { 0.25: 25, 0.5: 50, 0.75: 75, 1: 100 };
  for (const part of [0.25, 0.5, 0.75, 1]) {
    const p = cashOut(base, part);
    assert.equal(p.kind, "sell", `part ${part}`);
    assert.equal(p.shares, want[part]);
    assert.equal(p.tif, "Ioc", "takes what is there, never rests");
    close(p.price, outcomeTickOf(0.6 * 0.99, "down"));
    close(p.average, 0.6);
    close(p.gross, want[part] * 0.6);
    close(p.hyperliquidFee, p.gross * outcomeSaleRate(1));
    close(p.rxnFee, p.gross * RXN);
    close(p.fees, p.hyperliquidFee + p.rxnFee);
    close(p.get, p.gross - p.fees);
    close(p.cost, (42 * want[part]) / 100, 1e-12);
    close(p.result, p.get - p.cost);
    close(p.resultPct, p.result / p.cost);
    assert.equal(p.left, 100 - want[part]);
    assert.equal(p.leftState, part === 1 ? "none" : "sellable");
    close(p.leftWorth, (100 - want[part]) * 0.6 * (1 - outcomeSaleRate(1) - RXN));
  }
});

test("a loss is a figure like a gain: the part's result is negative and said so", () => {
  const p = cashOut({ free: 40, cost: 30, bids: deep(0.5), feeScale: 1, rides: true, buyFee: false }, 0.5);
  assert.equal(p.kind, "sell");
  assert.ok(p.result < 0);
  close(p.result, 20 * 0.5 * (1 - outcomeSaleRate(1) - RXN) - 15);
});

test("Max matches «Sell all» where the book takes it whole: the same shares and the same limit", () => {
  for (const [free, bid] of [[14, 0.72], [12, 0.84], [200, 0.6], [37, 0.31]]) {
    const all = sellAllPlan({ free, bids: deep(bid) });
    const max = cashOut({ free, cost: null, bids: deep(bid), feeScale: 1, rides: true, buyFee: false }, 1);
    assert.equal(all.kind, "all");
    assert.equal(max.kind, "sell");
    assert.equal(max.shares, all.shares);
    close(max.price, all.price);
  }
});

test("a part under the least order is held, and the rest under it after a part is said: 30 shares bid 50¢", () => {
  const input = { free: 30, cost: 12, bids: deep(0.5), feeScale: 1, rides: true, buyFee: false };
  /* 25 % is 7 shares, $3.50; 50 % is 15, $7.50 — both under $10 even at the bid. */
  assert.deepEqual(cashOut(input, 0.25), { kind: "hold", part: 0.25, shares: 7, why: "below-least" });
  assert.deepEqual(cashOut(input, 0.5), { kind: "hold", part: 0.5, shares: 15, why: "below-least" });
  /* 75 % is 22 shares, $11 — it goes, priced where 22 still make $10; the 8 left are $4: held to the result. */
  const three = cashOut(input, 0.75);
  assert.equal(three.kind, "sell");
  assert.equal(three.shares, 22);
  assert.ok(three.shares * three.price >= 10, "the order names a price that makes the least order");
  assert.ok(three.price <= 0.5);
  assert.equal(three.left, 8);
  assert.equal(three.leftState, "below-least");
  const max = cashOut(input, 1);
  assert.equal(max.kind, "sell");
  assert.equal(max.left, 0);
  assert.equal(max.leftState, "none");
  const parts = cashOutParts(input);
  assert.deepEqual(parts.filter((p) => p.kind === "sell").map((p) => p.part), [0.75, 1]);
  assert.deepEqual(cashOutState(parts), { sells: true, why: null });
});

test("a position under Hyperliquid's $10 sold whole is held to the result: no part goes", () => {
  const input = { free: 20, cost: 3.1, bids: deep(0.155), feeScale: 1, rides: true, buyFee: false };
  const parts = cashOutParts(input);
  assert.ok(parts.every((p) => p.kind === "hold"));
  assert.deepEqual(cashOutState(parts), { sells: false, why: "below-least" });
  /* Ten shares or fewer never make $10 under $1: held whatever the bid. */
  assert.deepEqual(cashOutState(cashOutParts({ free: 10, cost: 5, bids: deep(0.99), feeScale: 1, rides: true, buyFee: false })), { sells: false, why: "below-least" });
});

test("a book that cannot take a part whole now holds it; one with no bid holds every part", () => {
  const thin = { free: 100, cost: 50, bids: [{ price: 0.6, size: 30 }, { price: 0.3, size: 1000 }], feeScale: 1, rides: true, buyFee: false };
  const quarter = cashOut(thin, 0.25);
  assert.equal(quarter.kind, "sell", "25 of the 30 at 60¢ go");
  assert.deepEqual(cashOut(thin, 0.5), { kind: "hold", part: 0.5, shares: 50, why: "thin" });
  assert.deepEqual(cashOutState(cashOutParts({ ...thin, bids: [{ price: 0.6, size: 12 }] })), { sells: false, why: "thin" });
  assert.deepEqual(cashOutState(cashOutParts({ ...thin, bids: [] })), { sells: false, why: "no-bid" });
});

test("the walk: a part reaching past the top level fills at the levels' own prices, never under its limit", () => {
  const book = [{ price: 0.6, size: 20 }, { price: 0.598, size: 20 }, { price: 0.5, size: 1000 }];
  const p = cashOut({ free: 100, cost: null, bids: book, feeScale: 1, rides: true, buyFee: false }, 0.25);
  assert.equal(p.kind, "sell");
  close(p.gross, 20 * 0.6 + 5 * 0.598);
  close(p.average, p.gross / 25);
  assert.equal(p.cost, null);
  assert.equal(p.result, null);
});

test("fees: RXN's only where its builder rides; Hyperliquid's at the event's scale, the spot rate where it names none", () => {
  const a = cashOut({ free: 100, cost: null, bids: deep(0.6), feeScale: null, rides: false, buyFee: false }, 1);
  close(a.rxnFee, 0);
  close(a.hyperliquidFee, a.gross * outcomeSaleRate(null));
  const b = cashOut({ free: 100, cost: null, bids: deep(0.6), feeScale: 2, rides: true, buyFee: false }, 1);
  close(b.hyperliquidFee, b.gross * outcomeSaleRate(2));
  close(b.rxnFee, b.gross * RXN);
});

test("shares resting in an order are not sold; what is left counts every share held", () => {
  const p = cashOut({ free: 60, total: 100, cost: 50, bids: deep(0.6), feeScale: 1, rides: true, buyFee: false }, 1);
  assert.equal(p.shares, 60);
  assert.equal(p.left, 40);
  close(p.cost, 30);
});

test("a small position whose parts are the same shares offers each once", () => {
  /* 25 % of 3 is no share: no part; 50 % is one share, 75 % two, Max three — one plan per share count. */
  const parts = cashOutParts({ free: 3, cost: 2, bids: deep(0.9), feeScale: 1, rides: true, buyFee: false });
  assert.deepEqual(parts.map((p) => p.shares), [1, 2, 3]);
});

test("2 shares: the chip that sells one of them is «50 %», never «75 %»; Max keeps its name", () => {
  const parts = cashOutParts({ free: 2, cost: 1, bids: deep(9), feeScale: 1, rides: true, buyFee: false, least: 1 });
  assert.deepEqual(parts.map((p) => [p.part, p.shares]), [[0.5, 1], [1, 2]]);
  /* AGG's parts by the same rule: of 0.02 shares, 50 % and 75 % are both 0.01 — a half. */
  assert.deepEqual(aggCashOutParts(0.02, 60, 0.5).map((p) => [p.part, p.shares]), [[0.5, 0.01], [1, 0.02]]);
});

test("a part of a share left after Max (a fee taken in shares) is held to the result — never «nothing left»", () => {
  const max = cashOut({ free: 20.5, total: 20.5, cost: 10, bids: deep(0.6), feeScale: 1, rides: true, buyFee: false }, 1);
  assert.equal(max.kind, "sell");
  assert.equal(max.shares, 20, "orders are whole shares");
  assert.equal(max.left, 0.5);
  assert.equal(max.leftState, "below-least");
  assert.ok(Math.abs(max.cost - (10 * 20) / 20.5) < 1e-9, "the part's cost is its share of every share held");
  assert.equal(leftState(0.5, 0.9), "below-least");
});

test("AGG: parts are counted from the shares the quoted outcome holds — a position split over two venues is never offered more than one venue sells", () => {
  /* 10 shares, 8 on the venue the sale is quoted on: Max sells those 8, 75 % six. */
  assert.deepEqual(aggCashOutParts(8, 0.5).map((p) => [p.part, p.shares]), [[0.25, 2], [0.5, 4], [0.75, 6], [1, 8]]);
  assert.deepEqual(aggCashOutParts(8, 0.2).map((p) => p.part), [0.75, 1], "under AGG's dollar a part is not offered");
  assert.deepEqual(aggCashOutParts(1, 0.5), [], "nothing worth a dollar: no part");
});

test("what is left: none, sellable at the bid, or under the least order", () => {
  assert.equal(leftState(0, 0.5), "none");
  assert.equal(leftState(20, 0.5), "sellable");
  assert.equal(leftState(19, 0.5), "below-least");
  assert.equal(leftState(20, null), "below-least");
  assert.equal(leftState(10, 0.999), "below-least", "ten shares never make $10 under $1");
});

test("AGG: a part's shares to the hundredth, down; Max every share; worth the dollar AGG takes", () => {
  assert.equal(aggPartShares(10.37, 0.25), 2.59);
  assert.equal(aggPartShares(10.37, 0.5), 5.18);
  assert.equal(aggPartShares(10.37, 0.75), 7.77);
  assert.equal(aggPartShares(10.37, 1), 10.37);
  assert.equal(aggPartShares(0, 0.5), 0);
  assert.equal(aggSellable(2.59, 0.4), true);
  assert.equal(aggSellable(2, 0.4), false);
  assert.equal(aggSellable(2, null), false);
  const r = partResult(4.2, 10, 0.5);
  close(r.cost, 5);
  close(r.result, -0.8);
  close(r.resultPct, -0.16);
  assert.deepEqual(partResult(null, 10, 0.5), { cost: null, result: null, resultPct: null });
});

test("with the switch on, a sale pays RXN 0.05 % — the same figure the ticket quotes for it; off, 0.02 %", () => {
  const on = cashOut({ free: 100, cost: 50, bids: deep(0.6), feeScale: 1, rides: true, buyFee: true }, 1);
  const off = cashOut({ free: 100, cost: 50, bids: deep(0.6), feeScale: 1, rides: true, buyFee: false }, 1);
  assert.equal(on.kind, "sell");
  assert.equal(off.kind, "sell");
  close(on.rxnFee, on.gross * 0.0005);
  close(off.rxnFee, off.gross * 0.0002);
  close(on.rxnFee, on.gross * outcomeSaleRxnRate(true));
  close(on.get, on.gross - on.hyperliquidFee - on.rxnFee);
  assert.ok(on.get < off.get, "the dearer rate brings less");
  const none = cashOut({ free: 100, cost: 50, bids: deep(0.6), feeScale: 1, rides: false, buyFee: true }, 1);
  assert.equal(none.rxnFee, 0, "no builder, no fee — switch or not");
});
