import assert from "node:assert/strict";
import test from "node:test";

import { MIN_ORDER_USD } from "./market.ts";
import { spotLeastUsd, spotShortBy } from "./spot-minimum.ts";
import { quoteSpot } from "./spot-order.ts";

const ONE = { asset: 10_001, coin: "@1", base: "ONE", quote: "USDC", szDecimals: 2 };
const HYPE = { asset: 10_107, coin: "@107", base: "HYPE", quote: "USDC", szDecimals: 2 };
const UBTC = { asset: 10_142, coin: "@142", base: "UBTC", quote: "USDC", szDecimals: 5 };

const book = (mid, step) => ({
  bids: [1, 2, 3].map((n) => ({ price: mid - step * n, size: 1e6 })),
  asks: [1, 2, 3].map((n) => ({ price: mid + step * n, size: 1e6 })),
});
const input = (pair, mid, step, usd, side = "buy", type = "market", price = null) => ({
  request: { side, type, tif: type === "limit" ? "Gtc" : "Ioc", amount: { usd }, price },
  pair,
  mid,
  book: book(mid, step),
  balances: { base: 1e6, quote: 1e9 },
  builderRides: true,
});

test("a market buy of exactly $10 on a $1 coin falls under the minimum by the room, not by the lot", () => {
  const order = input(ONE, 1, 0.0001, 10);
  const quote = quoteSpot(order);
  assert.equal(quote.problem, "BELOW_MINIMUM");
  /* 9.94 coins — the lot of 0.01 took a few cents at most; the 0.5 % room past the book took the rest. */
  assert.equal(quote.size, "9.94");
  assert.equal(spotShortBy(quote), "room");
  const least = spotLeastUsd(order);
  assert.equal(least, 10.01);
  assert.equal(quoteSpot({ ...order, request: { ...order.request, amount: { usd: least } } }).problem, null);
  assert.equal(quoteSpot({ ...order, request: { ...order.request, amount: { usd: least - 0.01 } } }).problem, "BELOW_MINIMUM");
});

test("$11 of HYPE at $162.80 is cut to 0.06 by the lot — the least that clears is the next lot, $11.46 with the room", () => {
  const order = input(HYPE, 162.8, 0.01, 11);
  const quote = quoteSpot(order);
  assert.equal(quote.problem, "BELOW_MINIMUM");
  assert.equal(quote.size, "0.06");
  /* At the expected price, not the furthest one. */
  assert.ok(Math.abs(quote.notional - 0.06 * 162.81) < 1e-9);
  assert.equal(spotShortBy(quote), "lot");
  assert.equal(spotLeastUsd(order), 11.46);
  /* A limit keeps no room: the next lot at its own price. */
  const limit = input(HYPE, 162.8, 0.01, 11, "buy", "limit", 162.8);
  assert.equal(spotShortBy(quoteSpot(limit)), "lot");
  assert.equal(spotLeastUsd(limit), 11.4);
});

test("a market buy of UBTC starts above $10: one lot of 0.00001 is $1.07, so $10 buys 0.00009", () => {
  const order = input(UBTC, 106_700, 1, MIN_ORDER_USD);
  const quote = quoteSpot(order);
  assert.equal(quote.size, "0.00009");
  assert.equal(spotShortBy(quote), "lot");
  const least = spotLeastUsd(order);
  assert.equal(least, 10.73);
  assert.equal(quoteSpot({ ...order, request: { ...order.request, amount: { usd: least } } }).size, "0.0001");
});

test("a market sale in dollars clears at the walk's price, less the room", () => {
  const order = input(ONE, 1, 0.0001, 10, "sell");
  assert.equal(quoteSpot(order).problem, "BELOW_MINIMUM");
  const least = spotLeastUsd(order);
  assert.ok(least > 10 && least < 10.1, String(least));
  assert.equal(quoteSpot({ ...order, request: { ...order.request, amount: { usd: least } } }).problem, null);
});

test("no price to count at — no least amount", () => {
  assert.equal(spotLeastUsd({ ...input(ONE, 1, 0.0001, 10), mid: null, book: null }), null);
});

/* The least clears, a cent under it does not: the same quote the ticket sends. */
const clearsFrom = (order, least) => {
  const at = (usd) => quoteSpot({ ...order, request: { ...order.request, amount: { usd } } }).problem;
  assert.equal(at(least), null, `${least} clears`);
  assert.equal(at(Math.round((least - 0.01) * 100) / 100), "BELOW_MINIMUM", `${least} - 0.01 does not`);
};
const X = { asset: 10_009, coin: "@9", base: "X", quote: "USDC", szDecimals: 2 };
const C = { asset: 10_025, coin: "@25", base: "C", quote: "USDC", szDecimals: 0 };
const flat = (bid, ask) => ({ bids: [{ price: bid, size: 1e6 }], asks: [{ price: ask, size: 1e6 }] });

test("a market sale of $10 at a $100 bid on a lot of 0.01: nothing is cut — the room's price puts 0.10 under $10, so it is the room", () => {
  const order = { ...input(X, 100, 0.1, 10, "sell"), mid: null, book: flat(100, 100.1) };
  const quote = quoteSpot(order);
  assert.equal(quote.problem, "BELOW_MINIMUM");
  assert.equal(quote.size, "0.1");
  assert.equal(quote.uncut, 0.1);
  /* $10.00 at the expected price, $9.95 at the price named. */
  assert.equal(quote.price, "99.5");
  assert.equal(quote.notional, 10);
  assert.equal(spotShortBy(quote), "room");
  assert.equal(spotLeastUsd(order), 11);
  clearsFrom(order, 11);
});

test("HYPE sold for $10 at $40: the lot drops a quarter of a cent, the room twenty cents — the room; at $10.09 the lot takes more", () => {
  const order = input(HYPE, 40, 0.001, 10, "sell");
  const quote = quoteSpot(order);
  assert.equal(quote.size, "0.25");
  assert.equal(spotShortBy(quote), "room");
  assert.equal(spotLeastUsd(order), 10.4);
  clearsFrom(order, 10.4);
  /* $10.09 sells 0.2522 cut to 0.25: nine cents to the lot, five to the room — and 0.25 is under $10 at the walk. */
  const more = input(HYPE, 40, 0.001, 10.09, "sell");
  const cut = quoteSpot(more);
  assert.ok(cut.notional < MIN_ORDER_USD);
  assert.equal(spotShortBy(cut), "lot");
});

test("a lot worth more than the dollars typed: $10 of a $25 coin on a lot of one makes no whole coin — the least is one lot", () => {
  const buy = input(C, 25, 0.01, 10);
  const quote = quoteSpot(buy);
  assert.equal(quote.problem, "BELOW_MINIMUM");
  assert.equal(quote.sizeNumber, 0);
  assert.equal(spotShortBy(quote), "oneLot");
  assert.equal(spotLeastUsd(buy), 25.14);
  clearsFrom(buy, 25.14);
  /* A sale takes one coin at the walk; a limit at its own price. */
  const sale = input(C, 25, 0.01, 10, "sell");
  assert.equal(spotShortBy(quoteSpot(sale)), "oneLot");
  assert.equal(spotLeastUsd(sale), 24.99);
  clearsFrom(sale, 24.99);
  const limit = input(C, 25, 0.01, 10, "buy", "limit", 25);
  assert.equal(spotLeastUsd(limit), 25);
  clearsFrom(limit, 25);
});
