import { test } from "node:test";
import assert from "node:assert/strict";

import { BIG_TRADE_MAX_USD, BIG_TRADE_MIN_USD, bigTradeUsd, niceUsd } from "./market.ts";
import { ago, bigTrades, compactUsd } from "./tape.ts";

test("the big-trade threshold is the market's own: a thousandth of its day, bounded and round", () => {
  assert.equal(bigTradeUsd(13_525_204), 10_000);
  assert.equal(bigTradeUsd(277_553), BIG_TRADE_MIN_USD);
  assert.equal(bigTradeUsd(9e9), BIG_TRADE_MAX_USD);
  assert.equal(bigTradeUsd(null), BIG_TRADE_MIN_USD);
  assert.equal(niceUsd(37_000), 50_000);
  assert.equal(niceUsd(1_200), 1_000);
});

test("the tape keeps the big ones, newest first", () => {
  const fills = [5_000, 40_000, 900, 12_000, 60_000].map((usd, i) => ({ id: String(i), t: i, price: 1, usd, side: null }));
  assert.deepEqual(bigTrades(fills, 10_000).map((f) => f.usd), [60_000, 12_000, 40_000]);
  assert.deepEqual(bigTrades(fills, 10_000, 2).map((f) => f.usd), [60_000, 12_000]);
  assert.equal(compactUsd(940), "$940");
  assert.equal(compactUsd(12_430), "$12.4K");
  assert.equal(compactUsd(248_000), "$248K");
  assert.equal(compactUsd(1_254_000), "$1.25M");
  assert.equal(ago(4_200), "4s");
  assert.equal(ago(125_000), "2m");
});
