import { test } from "node:test";
import assert from "node:assert/strict";

import { applyFill, EMPTY_PAPER, paperBuy, paperRxnRate, paperSell, readPaper, settleRate } from "./paper.ts";

/**
 * Practice on outcome markets: a sum → shares → what they pay, kept in the browser only. That its fees are the
 * live ticket's is held where trading code may be read: `lib/trading/tools/paper.test.mjs`.
 */

const asks = [{ price: 0.258, size: 40 }, { price: 0.26, size: 100 }];
const bids = [{ price: 0.255, size: 30 }, { price: 0.25, size: 100 }];

test("a sum buys whole shares off the asks, RXN's fee in; they pay 1 a share less the settlement fee", () => {
  const q = paperBuy(asks, 25, 1, false);
  assert.equal(q.problem, null);
  assert.equal(q.shares, 95, "what $25 covers even at the price the order names past the walk, as the live ticket sizes it");
  assert.ok(q.total <= 25 + 1e-9);
  assert.ok(Math.abs(q.average - (40 * 0.258 + 55 * 0.26) / 95) < 1e-12);
  assert.ok(Math.abs(q.payout - 95 * (1 - settleRate(1))) < 1e-12);
  assert.ok(Math.abs(q.gainIfWins - (q.payout - q.total)) < 1e-12);
  assert.equal(paperBuy(asks, 5, 1, false).problem, "BELOW_MINIMUM", "under Hyperliquid's $10");
  assert.equal(paperBuy([], 25, 1, false).problem, "NO_PRICE");
  assert.equal(paperBuy(asks, 0, 1, false).problem, "NO_AMOUNT");
  assert.equal(paperBuy(asks, 1_000, 1, false).problem, "DEPTH", "more than the book holds is said, never bought quietly smaller");
});

test("a sale takes the bids, both fees off; never more than held", () => {
  const q = paperSell(bids, 50, 60, 1, false);
  assert.equal(q.problem, null);
  assert.equal(q.shares, 50);
  assert.ok(Math.abs(q.total - (30 * 0.255 + 20 * 0.25) * (1 - paperRxnRate("sell", false) - settleRate(1))) < 1e-12);
  assert.equal(paperSell(bids, 61, 60, 1, false).problem, "NO_SHARES");
});

test("shares held: a buy adds at its cost, a sale takes off at the average; a damaged record is dropped", () => {
  const meta = { coin: "#14730", event: "q1", title: "FOMC", side: "No change — Yes" };
  let book = applyFill(EMPTY_PAPER, { ...meta, quote: paperBuy(asks, 25, 1, false) });
  assert.equal(book.holdings[0].shares, 95);
  book = applyFill(book, { ...meta, quote: paperSell(bids, 47, 95, 1, false) });
  assert.equal(book.holdings[0].shares, 48);
  assert.ok(Math.abs(book.holdings[0].cost - (paperBuy(asks, 25, 1, false).total * 48) / 95) < 1e-12);
  book = applyFill(book, { ...meta, quote: paperSell(bids, 48, 48, 1, false) });
  assert.deepEqual(book.holdings, []);
  assert.deepEqual(readPaper(JSON.stringify({ v: 1, holdings: [{ ...meta, shares: 5, cost: 1.3 }] })).holdings.length, 1);
  assert.deepEqual(readPaper("{oops"), EMPTY_PAPER);
  assert.deepEqual(readPaper(JSON.stringify({ v: 1, holdings: [{ ...meta, coin: "BTC", shares: 5, cost: 1 }, { ...meta, shares: -1, cost: 1 }] })).holdings, []);
});

test("with the switch on, practice charges RXN 0.05 % on a buy and a sale — the sum still covers it all", () => {
  assert.equal(paperRxnRate("buy", false), 0);
  assert.equal(paperRxnRate("sell", false), 0.0002);
  assert.equal(paperRxnRate("buy", true), 0.0005);
  assert.equal(paperRxnRate("sell", true), 0.0005);
  const off = paperBuy(asks, 25, 1, false);
  const on = paperBuy(asks, 25, 1, true);
  assert.equal(off.rxnFee, 0);
  assert.ok(Math.abs(on.rxnFee - on.notional * 0.0005) < 1e-12);
  assert.ok(on.total <= 25 + 1e-9, "the fee is inside the sum named");
  assert.ok(Math.abs(on.gainIfWins - (on.payout - on.total)) < 1e-12, "what a win brings is after the fee");
  const sale = paperSell(bids, 50, 60, 1, true);
  assert.ok(Math.abs(sale.rxnFee - sale.notional * 0.0005) < 1e-12);
  assert.ok(Math.abs(sale.total - sale.notional * (1 - 0.0005 - settleRate(1))) < 1e-12);
});
