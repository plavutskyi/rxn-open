import { test } from "node:test";
import assert from "node:assert/strict";
import { cashOut, cashOutParts } from "../../../engine/cash-out.ts";
import { quoteOutcome, sellAllRequest } from "./outcome.ts";

/*
 * Cash out on the ticket's own path: the engine's plan for a part — 25, 50, 75 % or Max — sent as the order
 * «Sell all» sends (`sellAllRequest`: a limit that takes what is there), and the trade tools' quote of that order on the
 * same book. The sheet shows the plan's figures before anything is signed; the tools sign this order: one figure each.
 */
const LAL = { outcome: 35893, side: 0, coin: "#358930", asset: 100_358_930, quote: "USDC", feeScale: 1 };
const sent = (plan) => sellAllRequest({ kind: "all", shares: plan.shares, price: plan.price, tif: plan.tif }, LAL.outcome, LAL.side);
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

const BOOKS = [
  { name: "deep at 60¢", free: 100, bids: [{ price: 0.6, size: 10_000 }] },
  { name: "two levels", free: 120, bids: [{ price: 0.62, size: 40 }, { price: 0.618, size: 50 }, { price: 0.55, size: 1000 }] },
  { name: "30 at 50¢", free: 30, bids: [{ price: 0.5, size: 500 }] },
  { name: "14 at 72¢", free: 14, bids: [{ price: 0.72, size: 100 }] },
];

test("every part the sheet offers is an order the trade tools take, and brings what the sheet said, fees and all", () => {
  for (const book of BOOKS) {
    for (const [rides, buyFee] of [[true, false], [false, false], [true, true], [false, true]]) {
      const parts = cashOutParts({ free: book.free, cost: 10, bids: book.bids, feeScale: LAL.feeScale, rides, buyFee });
      for (const plan of parts.filter((p) => p.kind === "sell")) {
        const request = sent(plan);
        assert.deepEqual([request.action, request.type, request.tif, request.amount.shares], ["sell", "limit", "Ioc", plan.shares]);
        const quote = quoteOutcome({ request, side: LAL, book: { bids: book.bids, asks: [] }, available: 0, held: book.free, builderRides: rides, buyFee });
        const at = `${book.name} · ${plan.part} · rides ${rides} · switch ${buyFee}`;
        assert.equal(quote.problem, null, at);
        assert.equal(quote.sharesNumber, plan.shares, at);
        close(Number(quote.price), plan.price);
        close(quote.average, plan.average);
        close(quote.hyperliquidFee, plan.hyperliquidFee);
        close(quote.ryntraFee, plan.rxnFee);
        close(quote.total, plan.get);
      }
    }
  }
});

test("a part the sheet holds back is one the trade tools would refuse: under the least order or past the book", () => {
  const below = cashOut({ free: 30, cost: 12, bids: [{ price: 0.5, size: 500 }], feeScale: 1, rides: true }, 0.5);
  assert.equal(below.kind, "hold");
  const market = quoteOutcome({ request: { outcome: 35893, side: 0, action: "sell", type: "market", amount: { shares: below.shares } }, side: LAL, book: { bids: [{ price: 0.5, size: 500 }], asks: [] }, available: 0, held: 30, builderRides: true });
  assert.equal(market.problem, "BELOW_MINIMUM");
  const thinBids = [{ price: 0.6, size: 30 }, { price: 0.3, size: 1000 }];
  const thin = cashOut({ free: 100, cost: 50, bids: thinBids, feeScale: 1, rides: true }, 0.5);
  assert.equal(thin.kind, "hold");
  assert.equal(thin.why, "thin");
});
