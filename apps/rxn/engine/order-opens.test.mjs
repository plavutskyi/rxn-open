import { test } from "node:test";
import assert from "node:assert/strict";

import { coinsAtMost, mayOpen } from "./order-opens.ts";
import { buildOrderTicket } from "./ticket.ts";

const sell = { side: "short", type: "market", reduceOnly: false, way: "size", amount: 0.001, mid: 100_000, leverage: 2 };

test("against a long: a sell no larger than it only reduces; larger, the rest opens a short", () => {
  assert.equal(mayOpen({ ...sell, held: 0.01 }), false);
  assert.equal(mayOpen({ ...sell, held: 0.01, amount: 0.01 }), false, "the whole position: a close");
  assert.equal(mayOpen({ ...sell, held: 0.01, amount: 0.011 }), true, "past it: a flip opens");
});

test("nothing held, the same side, or the account not read yet: the order may open", () => {
  assert.equal(mayOpen({ ...sell, held: 0 }), true);
  assert.equal(mayOpen({ ...sell, held: -0.01 }), true, "a sell on a short adds");
  assert.equal(mayOpen({ ...sell, held: null }), true);
});

test("reduce-only and a trailing stop never open, whatever is held", () => {
  assert.equal(mayOpen({ ...sell, held: 0, reduceOnly: true }), false);
  assert.equal(mayOpen({ ...sell, held: null, type: "trailing" }), false);
});

test("a size in dollars: at its price, fees left out — the largest it can be", () => {
  /* $10 of margin at 2× on a $100,000 limit: 0.0002 BTC at most. */
  const ask = { ...sell, type: "limit", price: 100_000, way: "margin", amount: 10, held: 0.0002 };
  assert.ok(Math.abs(coinsAtMost(ask) - 0.0002) < 1e-15);
  assert.equal(mayOpen(ask), false);
  assert.equal(mayOpen({ ...ask, amount: 11 }), true);
  /* No price yet: it cannot be told, so it may open. */
  assert.equal(coinsAtMost({ ...ask, price: null }), null);
  assert.equal(mayOpen({ ...ask, price: null }), true);
  /* A size by risk without its stop: the same. */
  assert.equal(mayOpen({ ...ask, way: "risk", sl: null }), true);
});

test("never smaller than the ticket's own size: what the ticket sends against a position, this calls a close too", () => {
  for (const [way, amount, sl] of [["margin", 40, null], ["risk", 3, 101_000], ["size", 0.0007, null]]) {
    const ticket = buildOrderTicket({ coin: "BTC", side: "short", type: "limit", tif: "Gtc", sizeMode: way, amount, sl, tp: null, mid: 100_000, limitPrice: 99_900, triggerPrice: null, leverage: 2, marketMax: 40, marginMode: "isolated", szDecimals: 5, takerRate: 0.00045, makerRate: 0.00015, ryntraTenths: 20, reduceOnly: false, holding: null });
    const most = coinsAtMost({ held: 1, side: "short", type: "limit", price: 99_900, reduceOnly: false, way, amount, sl, leverage: 2 });
    assert.ok(most >= ticket.sizeNumber, `${way}: ${most} ≥ ${ticket.sizeNumber}`);
  }
});

test("a stop: at its trigger when it fills at the market, at its limit otherwise", () => {
  const stop = { ...sell, type: "stop", way: "margin", amount: 10, trigger: 50_000, held: 0.0004 };
  assert.ok(Math.abs(coinsAtMost(stop) - 0.0004) < 1e-15);
  assert.ok(Math.abs(coinsAtMost({ ...stop, stopMarket: false, price: 100_000 }) - 0.0002) < 1e-15);
  assert.equal(coinsAtMost({ ...stop, stopMarket: false, price: null }), null);
});
