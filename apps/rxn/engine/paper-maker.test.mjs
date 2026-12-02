// Maker or taker on practice's paper book — a post-only order never takes; a fill's fee says how it met the book.
import assert from "node:assert/strict";
import test from "node:test";

import { paperBarMaker, paperFillTook, paperLimitTakes } from "./paper-maker.ts";

test("a limit takes on paper where the last price already went past it; at it, only with «touch»", () => {
  /* A chase moved up to the new best bid, 100 020, before any trade there: the last trade, 100 010, is under it. */
  assert.equal(paperLimitTakes("buy", 100_020, 100_010), true);
  assert.equal(paperLimitTakes("buy", 100_020, 100_021), false, "the price above a buy: it rests");
  assert.equal(paperLimitTakes("buy", 100_020, 100_020), false, "at it, with practice's «through»: it rests");
  assert.equal(paperLimitTakes("buy", 100_020, 100_020, "touch"), true);
  assert.equal(paperLimitTakes("sell", 100_000, 100_010), true);
  assert.equal(paperLimitTakes("sell", 100_000, 99_990), false);
  assert.equal(paperLimitTakes("sell", 100_000, 100_000), false);
  assert.equal(paperLimitTakes("sell", 100_000, 100_000, "touch"), true);
  assert.equal(paperLimitTakes("buy", 100_020, null), false, "no price yet: nothing to take from");
  assert.equal(paperLimitTakes("buy", 0, 100_000), false);
});

test("a paper fill's fee says whether it took: the taker's rate or the maker's on its value", () => {
  /* $400.08 at the chase's market: the maker 1.5 bps and RXN's algorithm 1 bp, or the taker 4.5 bps and RXN's 2. */
  const rates = { maker: 0.00025, taker: 0.00065 };
  assert.equal(paperFillTook({ fee: 0.260052, notional: 400.08, ...rates }), true, "8.11: $0.26 on $400 took");
  assert.equal(paperFillTook({ fee: 0.10002, notional: 400.08, ...rates }), false, "$0.10 on $400 rested");
  /* A person's own limit: maker 3.5 bps, taker 6.5 bps. */
  assert.equal(paperFillTook({ fee: 0.14, notional: 400, maker: 0.00035, taker: 0.00065 }), false);
  assert.equal(paperFillTook({ fee: 0.26, notional: 400, maker: 0.00035, taker: 0.00065 }), true);
  assert.equal(paperFillTook({ fee: 0.26, notional: 400, maker: 0.00065, taker: 0.00065 }), false, "one rate: nothing to tell them by");
  assert.equal(paperFillTook({ fee: Number.NaN, notional: 400, ...rates }), false);
  assert.equal(paperFillTook({ fee: 0.1, notional: 0, ...rates }), false);
});

test("a paper bar charges the maker rate of the limits it can reach", () => {
  /* The desk's post-only buy at 100 000 pays Hyperliquid's maker 1.5 bps; a ticket's sell at 100 200 pays 3.5 bps. */
  const desk = { side: "buy", price: 100_000, maker: 0.00015 };
  const ticket = { side: "sell", price: 100_200, maker: 0.00035 };
  const book = 0.00035;
  assert.equal(paperBarMaker([desk, ticket], { from: 100_100, low: 99_990, high: 100_120 }, book), 0.00015, "the bar comes down to the desk's buy alone");
  assert.equal(paperBarMaker([desk, ticket], { from: 100_100, low: 100_050, high: 100_250 }, book), 0.00035, "it comes up to the ticket's sell alone");
  assert.equal(paperBarMaker([desk, ticket], { from: 100_100, low: 100_050, high: 100_150 }, book), book, "it reaches neither: the book's own");
  assert.equal(paperBarMaker([desk, ticket], { from: 100_100, low: 99_900, high: 100_300 }, book), 0.00035, "both in one bar: the dearest, never less than live");
  assert.equal(paperBarMaker([desk], { from: 100_100, low: 100_000, high: 100_100 }, book), 0.00015, "at its price: a wider net");
  assert.equal(paperBarMaker([desk], { from: 99_950, low: 100_010, high: 100_050 }, book), 0.00015, "the price before the bar counts: a gap down to it and back");
  assert.equal(paperBarMaker([desk], { from: null, low: 100_010, high: 100_050 }, book), book, "no price before it: the bar alone");
  assert.equal(paperBarMaker([{ ...desk, maker: Number.NaN }], { from: 100_100, low: 99_990, high: 100_120 }, book), book, "a rate that is no rate: the book's");
  assert.equal(paperBarMaker([], { from: 100_100, low: 99_000, high: 101_000 }, book), book);
});
