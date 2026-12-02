import { test } from "node:test";
import assert from "node:assert/strict";

import { ryntraTenthsFor } from "../../../engine/ticket.ts";
import { paperBuy, paperRxnRate, paperSell, settleRate } from "../../predictions/paper.ts";
import { outcomeHyperliquidRate, outcomeRyntraTenths, quoteOutcome } from "./outcome.ts";

/** Practice on outcome markets (`lib/predictions/paper.ts`) charges what the live ticket does — read from here, as the tab may not reach trading code. */

test("practice shares at the live ticket's fees, by the switch: off, RXN's 2 bps on a market sale and none on a buy; on, 5 bps both — Hyperliquid's on a sale and a win's settlement", () => {
  assert.equal(paperRxnRate("sell", false), ryntraTenthsFor("market", "Ioc") / 100_000);
  for (const buyFee of [false, true]) {
    assert.equal(paperRxnRate("sell", buyFee), outcomeRyntraTenths("sell", "market", "Ioc", buyFee) / 100_000);
    assert.equal(paperRxnRate("buy", buyFee), outcomeRyntraTenths("buy", "market", "Ioc", buyFee) / 100_000);
  }
  for (const scale of [null, 0, 1, 2.5]) assert.equal(settleRate(scale), outcomeHyperliquidRate("sell", false, scale));
});

test("practice buys and sells the shares the live market order would, at its average, and says the same problems — the switch off and on", () => {
  const book = { asks: [{ price: 0.258, size: 40 }, { price: 0.26, size: 100 }, { price: 0.31, size: 500 }], bids: [{ price: 0.255, size: 30 }, { price: 0.25, size: 100 }] };
  const side = { outcome: 1473, side: 0, coin: "#14730", asset: 100014730, quote: "USDC", feeScale: 1 };
  for (const buyFee of [false, true]) {
    const live = (action, amount) => quoteOutcome({ request: { outcome: 1473, side: 0, action, type: "market", amount, price: null }, side, book, available: null, held: 1_000, builderRides: true, buyFee });
    for (const usd of [5, 10.5, 25, 37, 100, 160, 400]) {
      const l = live("buy", { usd });
      const p = paperBuy(book.asks, usd, 1, buyFee);
      assert.equal(p.shares, l.sharesNumber, `$${usd}: shares`);
      assert.equal(p.problem === null, l.problem === null, `$${usd}: a problem in one is a problem in the other`);
      if (p.shares > 0) {
        assert.ok(Math.abs(p.average - l.average) < 1e-12, `$${usd}: average`);
        assert.ok(Math.abs(p.payout - l.payout) < 1e-12, `$${usd}: payout`);
        assert.ok(Math.abs(p.rxnFee - l.ryntraFee) < 1e-12, `$${usd}: RXN's fee, one figure`);
        assert.ok(Math.abs(p.gainIfWins - l.gainIfWins) < 1e-12, `$${usd}: what a win brings, after fees`);
      }
    }
    for (const shares of [20, 45, 130]) {
      const l = live("sell", { shares });
      const p = paperSell(book.bids, shares, 1_000, 1, buyFee);
      assert.equal(p.shares, l.sharesNumber, `${shares} shares`);
      assert.equal(p.problem === null, l.problem === null, `${shares} shares: problems alike`);
      assert.ok(Math.abs(p.total - l.total) < 1e-12, `${shares} shares: what the sale brings`);
    }
  }
});
