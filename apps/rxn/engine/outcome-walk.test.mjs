import { test } from "node:test";
import assert from "node:assert/strict";
import { OUTCOME_ROOM, outcomeMarketFill, outcomeRoomPrice, outcomeWalk } from "./outcome-walk.ts";
import { OUTCOME_SALE_ROOM } from "./outcome-position.ts";

/** A market order on an outcome's book, walked once for the live ticket and practice alike. */

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const ASKS = [{ price: 0.258, size: 40 }, { price: 0.26, size: 100 }, { price: 0.31, size: 500 }];

test("the walk: whole shares best level first, a sum's shares with RXN's rate on top", () => {
  assert.deepEqual(outcomeWalk(ASKS, { shares: 50 }), { shares: 50, cost: 40 * 0.258 + 10 * 0.26, deepest: 0.26, exhausted: false });
  const free = outcomeWalk(ASKS, { usd: 10, rate: 0 });
  assert.equal(free.shares, 38, "$10 at 25.8¢: 38 whole shares");
  const charged = outcomeWalk(ASKS, { usd: 10, rate: 0.0005 });
  assert.ok(charged.shares <= free.shares, "the fee on top never buys more");
  assert.ok(charged.cost * 1.0005 <= 10 + 1e-9);
  const out = outcomeWalk([{ price: 0.5, size: 3 }], { shares: 10 });
  assert.equal(out.exhausted, true, "the book ran out first");
  assert.equal(outcomeWalk([{ price: 0, size: 5 }, { price: Number.NaN, size: 2 }], { shares: 1 }).shares, 0, "no level that is not a price");
});

test("the price it names: 1 % past the deepest level, at least a tick, towards the person's worse side", () => {
  assert.equal(OUTCOME_ROOM, OUTCOME_SALE_ROOM, "one room for a buy and a sale");
  close(outcomeRoomPrice(0.5, true), 0.505);
  close(outcomeRoomPrice(0.5, false), 0.495);
  close(outcomeRoomPrice(0.0001, true), 0.00011);
  assert.ok(outcomeRoomPrice(0.9999, true) <= 0.99999, "never past the book's top");
});

test("a market buy is sized so that, even at its price and with RXN's fee, it costs no more than the sum", () => {
  for (const rate of [0, 0.0005]) {
    for (const usd of [10.5, 25, 37, 100, 160]) {
      const f = outcomeMarketFill(ASKS, { usd, rate }, true);
      assert.ok(f, `$${usd}`);
      assert.ok(f.shares * f.price * (1 + rate) <= usd + 1e-9, `$${usd} at ${rate}: never more than the sum at the price named`);
      assert.equal(f.short, false);
      close(f.average, f.cost / f.filled);
    }
  }
  assert.equal(outcomeMarketFill([], { usd: 25, rate: 0 }, true), null, "no book, no fill");
  assert.equal(outcomeMarketFill(ASKS, { usd: 0.1, rate: 0 }, true), null, "not one share");
  const thin = outcomeMarketFill([{ price: 0.5, size: 3 }], { usd: 100, rate: 0 }, true);
  assert.equal(thin.short, true, "the book holds less than the sum buys: said");
});

test("a market sale names the shares and takes the bids down to its price", () => {
  const bids = [{ price: 0.255, size: 30 }, { price: 0.25, size: 100 }];
  const f = outcomeMarketFill(bids, { shares: 45.7 }, false);
  assert.equal(f.shares, 45, "whole shares");
  close(f.cost, 30 * 0.255 + 15 * 0.25);
  close(f.price, 0.2475);
  assert.equal(outcomeMarketFill(bids, { shares: 200 }, false).short, true);
});
