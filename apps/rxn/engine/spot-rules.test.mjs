import assert from "node:assert/strict";
import test from "node:test";

import { preflight, validTick } from "./intent.ts";
import { quoteSpot, spotDecimals, spotPrice, spotStep, spotTickValid } from "./spot-order.ts";
import { BUILDER_DEX_ASSET_FIRST, isSpotAsset, isStablePair, pairRate, priceDecimalsFor, SPOT_ASSET_FIRST, STABLE_PAIR_FEE_SHARE } from "./spot-rules.ts";

/* ------------------------------------------------------------ asset ids -- */

test("a spot pair is an id from 10 000 up to, not including, a builder's dex at 100 000", () => {
  assert.equal(isSpotAsset(0), false, "BTC's perp");
  assert.equal(isSpotAsset(SPOT_ASSET_FIRST - 1), false, "the last perp id of the first dex");
  assert.equal(isSpotAsset(SPOT_ASSET_FIRST), true, "PURR/USDC, spot index 0");
  assert.equal(isSpotAsset(10_142), true, "UBTC/USDC");
  assert.equal(isSpotAsset(BUILDER_DEX_ASSET_FIRST - 1), true);
  assert.equal(isSpotAsset(BUILDER_DEX_ASSET_FIRST), false, "a builder's dex perp");
  assert.equal(isSpotAsset(110_003), false, "a HIP-3 perp");
  assert.equal(isSpotAsset(10_000.5), false);
  assert.equal(priceDecimalsFor(5), 6);
  assert.equal(priceDecimalsFor(10_142), 8);
  assert.equal(priceDecimalsFor(110_003), 6);
});

/* --------------------------------------------------------- the full grid -- */

/** Every lot spot lists, and every power of ten a price may sit at. */
const LOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const LEVELS = [1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 0.1, 1, 10, 100, 1_000, 10_000, 100_000, 1_000_000];

test("every lot at every level: a price is written with five significant figures and at most 8 − szDecimals decimals", () => {
  for (const sz of LOTS) {
    const most = Math.max(0, 8 - sz);
    for (const level of LEVELS) {
      /* Just under the power of ten, on it, and just over it: the step changes there. */
      for (const price of [level * 0.99999, level, level * 1.23456789]) {
        const decimals = spotDecimals(price, sz);
        const sig = Math.max(0, 4 - Math.floor(Math.log10(price) + 1e-12));
        assert.equal(decimals, Math.min(most, sig), `sz ${sz}, price ${price}`);
        for (const way of ["down", "up"]) {
          let text;
          try {
            text = spotPrice(price, sz, way);
          } catch {
            /* Under the grid's first step a price cut down is no price: said by a throw, never sent as 0. */
            assert.ok(way === "down" && price < 10 ** -most, `only a price under the first step has none: sz ${sz}, ${price}`);
            continue;
          }
          assert.equal(spotTickValid(text, sz), true, `on Hyperliquid's spot grid: sz ${sz}, ${price} ${way} → ${text}`);
          assert.equal(validTick(text, sz, 8), true, `passes the check a spot order is signed after: ${text}`);
          const n = Number(text);
          assert.ok(way === "down" ? n <= price * (1 + 1e-12) : n >= price * (1 - 1e-12), `${price} ${way} → ${text}`);
          /* Never further than one step from the price asked. */
          assert.ok(Math.abs(n - price) <= spotStep(price, sz) * (1 + 1e-9) || n === 10 ** -most, `${price} ${way} → ${text} within a step`);
        }
      }
    }
  }
});

test("the cheap tokens the list opens are priced to their own last decimal, not the perps' grid", () => {
  /* WARS at 0.000576, lot 0: eight decimals, as the venue's book writes it. */
  assert.equal(spotPrice(0.000579, 0, "down"), "0.000579", "a click on the ask stays the ask");
  assert.equal(spotPrice(0.00057612, 0, "up"), "0.00057612");
  assert.equal(spotStep(0.000576, 0), 1e-8);
  /* QONE at 0.003963, lot 0. */
  assert.equal(spotPrice(0.003969, 0, "down"), "0.003969");
  assert.equal(spotPrice(0.0039634, 0, "down"), "0.0039634");
  /* A lot of 2 keeps six decimals: 0.000576 still has its three figures. */
  assert.equal(spotPrice(0.00057612, 2, "down"), "0.000576");
  /* The pairs beside a perp: five significant figures decide, as before. */
  assert.equal(spotPrice(109_190.37, 5, "down"), "109190");
  assert.equal(spotPrice(3_456.789, 4, "up"), "3456.8");
  assert.equal(spotPrice(47.30512, 2, "down"), "47.305");
});

test("the check before signing: a spot id is checked on spot's grid, a perp's id on the perps'", () => {
  const order = (asset, price, szDecimals = 0) => ({ asset, coin: asset >= 10_000 ? `@${asset - 10_000}` : "PERP", szDecimals, isBuy: true, price, size: "100000", reduceOnly: false, kind: { limit: { tif: "Gtc" } } });
  const problems = (asset, price, szDecimals) => preflight({ kind: "place", orders: [order(asset, price, szDecimals)], grouping: "na", builder: null }, { now: 0 });
  assert.deepEqual(problems(10_230, "0.00057612"), [], "eight decimals on a spot pair of lot 0");
  assert.ok(problems(10_230, "0.000576123").includes("TICK"), "nine decimals: off spot's grid too");
  assert.ok(problems(10_230, "0.00057612", 2).includes("TICK"), "lot 2: at most six decimals");
  assert.ok(problems(7, "0.00057612").includes("TICK"), "the same price on a perp is off the perps' grid");
  assert.ok(problems(110_003, "0.00057612").includes("TICK"), "and on a builder's dex perp");
  assert.equal(problems(7, "0.000576").includes("TICK"), false);
  assert.equal(validTick("0.00057612", 0), false, "the perps' rule is the default");
});

/* ---------------------------------------------------- pairs of two dollars -- */

test("a pair between two quote assets pays a fifth of the spot fee", () => {
  const quotes = new Set([0, 268, 235]);
  assert.equal(isStablePair(268, quotes), true, "USDT0 quotes pairs of its own: USDT0/USDC is a pair of two quote assets");
  assert.equal(isStablePair(197, quotes), false, "UBTC quotes nothing");
  assert.equal(STABLE_PAIR_FEE_SHARE, 0.2);
  assert.ok(Math.abs(pairRate(0.0007, true) - 0.00014) < 1e-15);
  assert.equal(pairRate(0.0007, false), 0.0007);

  const USDT0 = { asset: 10_166, coin: "@166", base: "USDT0", quote: "USDC", szDecimals: 2, stable: true };
  const book = { bids: [{ price: 0.9998, size: 1e6 }], asks: [{ price: 0.9999, size: 1e6 }] };
  const q = quoteSpot({ request: { side: "buy", type: "market", amount: { usd: 1_000 } }, pair: USDT0, mid: 0.99985, book, balances: { base: 0, quote: 5_000 }, builderRides: true });
  assert.ok(Math.abs(q.hyperliquidRate - 0.00014) < 1e-15, "0.014 %, not 0.070 %");
  assert.ok(Math.abs(q.hyperliquidFee - q.notional * 0.00014) < 1e-9);
  const own = quoteSpot({ request: { side: "sell", type: "limit", price: 1.0001, amount: { coins: 100 } }, pair: USDT0, mid: 0.99985, book, balances: { base: 500, quote: 0 }, rates: { taker: 0.0005, maker: 0.0002 }, builderRides: true });
  assert.ok(Math.abs(own.hyperliquidRate - 0.0001) < 1e-15, "the account's own rate, cut the same way");
  const plain = quoteSpot({ request: { side: "buy", type: "market", amount: { usd: 1_000 } }, pair: { ...USDT0, stable: false }, mid: 0.99985, book, balances: { base: 0, quote: 5_000 }, builderRides: true });
  assert.equal(plain.hyperliquidRate, 0.0007);
});
