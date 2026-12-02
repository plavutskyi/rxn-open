import { test } from "node:test";
import assert from "node:assert/strict";

import { BRIEF_RXN_BUY_TENTHS, briefRates, costOf } from "../../../engine/outcome-brief.ts";
import { outcomeRyntraTenths, quoteOutcome } from "./outcome.ts";

// An event's breakdown prices a market buy with the engine's own walk (`engine/outcome-brief.ts`); the ticket
// quotes it here. The two must say the same shares, payout and fees on the same book — the breakdown is read before the
// ticket, and a figure that differs between them would be a promise the ticket breaks.

const side = (feeScale) => ({ outcome: 1210, side: 0, coin: "#12100", asset: 100_012_100, quote: "USDC", feeScale });
const ladder = (bid, ask, size, depth = 6, step = 0.01) => ({
  bids: Array.from({ length: depth }, (_, i) => ({ price: Math.round((bid - i * step) * 1e5) / 1e5, size })).filter((l) => l.price > 0),
  asks: Array.from({ length: depth }, (_, i) => ({ price: Math.round((ask + i * step) * 1e5) / 1e5, size })).filter((l) => l.price < 1),
});

test("RXN's rates in the breakdown are the ticket's: a buy's and a sale's taken at once, with buyFee off and on", () => {
  assert.equal(BRIEF_RXN_BUY_TENTHS, outcomeRyntraTenths("buy", "market", "Ioc", false));
  for (const buyFee of [false, true]) {
    assert.deepEqual(briefRates(buyFee), { rxnBuy: outcomeRyntraTenths("buy", "market", "Ioc", buyFee) / 100_000, rxnSell: outcomeRyntraTenths("sell", "market", "Ioc", buyFee) / 100_000 });
  }
});

test("the breakdown's shares, payout and fees are the ticket's own for the same book — deep, thin, at the edges, buyFee off and on", () => {
  const cases = [
    { book: ladder(0.3, 0.31, 400), usd: 100, feeScale: 1 },
    { book: ladder(0.3, 0.31, 40), usd: 250, feeScale: 1 },
    { book: ladder(0.4, 0.5, 2000), usd: 100, feeScale: null },
    { book: ladder(0.985, 0.99, 5000, 1), usd: 100, feeScale: 1 },
    { book: { bids: [{ price: 0.009, size: 50_000 }], asks: [{ price: 0.01, size: 100_000 }] }, usd: 100, feeScale: 2 },
    { book: ladder(0.62, 0.63, 30, 3), usd: 1000, feeScale: 1 },
  ];
  for (const buyFee of [false, true]) {
    for (const { book, usd, feeScale } of cases) {
      const where = `${book.asks[0].price} · $${usd} · scale ${feeScale} · buyFee ${buyFee}`;
      const cost = costOf({ usd, book, feeScale, rates: briefRates(buyFee) });
      const buy = quoteOutcome({ request: { outcome: 1210, side: 0, action: "buy", type: "market", amount: { usd } }, side: side(feeScale), book, available: null, held: null, builderRides: true, buyFee });
      assert.equal(cost.shares, buy.sharesNumber, `${where}: shares`);
      assert.ok(Math.abs(cost.notional - buy.notional) < 1e-9, `${where}: what the shares cost`);
      assert.ok(Math.abs(cost.payout - buy.payout) < 1e-9, `${where}: the payout on a win`);
      assert.ok(Math.abs(cost.rxnIn - buy.ryntraFee) < 1e-9, `${where}: RXN's fee on the buy`);
      assert.equal(cost.short, buy.problem === "DEPTH", `${where}: a book too shallow is said by both`);
      const sale = quoteOutcome({ request: { outcome: 1210, side: 0, action: "sell", type: "market", amount: { shares: cost.shares } }, side: side(feeScale), book, available: null, held: cost.shares, builderRides: true, buyFee });
      if (cost.exitNow?.all) {
        assert.ok(Math.abs(cost.exitNow.net - sale.total) < 1e-9, `${where}: selling at once brings what the ticket's sale would`);
        assert.ok(Math.abs(cost.exitNow.hyperliquid - sale.hyperliquidFee) < 1e-9, `${where}: Hyperliquid's fee on the sale`);
        assert.ok(Math.abs(cost.exitNow.rxn - sale.ryntraFee) < 1e-9, `${where}: RXN's fee on the sale`);
      }
    }
  }
});
