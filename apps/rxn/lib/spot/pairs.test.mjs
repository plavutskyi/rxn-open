import { test } from "node:test";
import assert from "node:assert/strict";

import { priceStep } from "../book/book.ts";
import { formatPrice } from "../market/hyperliquid.ts";
import { baseNamesOf, isSpotCoin, pairsOf, parseSpotMarkets, spotPxSz, PAIRING } from "./pairs.ts";

/**
 * `spotMetaAndAssetCtxs` in the venue's shape (docs, and the engine's `fixtures/spot.json`): the pair names
 * («@142» UBTC/USDC, «@151» UETH/USDC, «@156» USOL/USDC, «@107» HYPE/USDC, «PURR/USDC») are Hyperliquid's own; the token
 * indexes beside the well-known ones and every price and volume are an illustration of the shape, not data. Decoys: a
 * memecoin named «SOL», HYPE against another dollar, a thin Unit pair, a native token beside a busier Unit one.
 */
const token = (index, name, szDecimals, fullName = null) => ({ index, name, szDecimals, weiDecimals: 8, tokenId: `0x${index.toString(16).padStart(32, "0")}`, isCanonical: index < 2, evmContract: null, fullName });
const META = {
  tokens: [
    token(0, "USDC", 8),
    token(1, "PURR", 0),
    token(150, "HYPE", 2, "Hyperliquid"),
    token(197, "UBTC", 5, "Unit Bitcoin"),
    token(221, "UETH", 4, "Unit Ethereum"),
    token(254, "USOL", 3, "Unit Solana"),
    token(268, "USDT0", 2),
    token(300, "SOL", 0, "Solana Meme"),
    token(310, "UZEC", 3, "Unit Zcash"),
    token(320, "PUMP", 0),
    token(321, "UPUMP", 0, "Unit Pump Fun"),
    token(330, "TSLA", 2),
  ],
  universe: [
    { name: "PURR/USDC", tokens: [1, 0], index: 0, isCanonical: true },
    { name: "@107", tokens: [150, 0], index: 107, isCanonical: false },
    { name: "@142", tokens: [197, 0], index: 142, isCanonical: false },
    { name: "@151", tokens: [221, 0], index: 151, isCanonical: false },
    { name: "@156", tokens: [254, 0], index: 156, isCanonical: false },
    { name: "@166", tokens: [150, 268], index: 166, isCanonical: false },
    { name: "@180", tokens: [300, 0], index: 180, isCanonical: false },
    { name: "@190", tokens: [310, 0], index: 190, isCanonical: false },
    { name: "@200", tokens: [320, 0], index: 200, isCanonical: false },
    { name: "@201", tokens: [321, 0], index: 201, isCanonical: false },
    { name: "@210", tokens: [330, 0], index: 210, isCanonical: false },
  ],
};
const ctx = (coin, midPx, dayNtlVlm, prevDayPx = midPx) => ({ coin, markPx: String(midPx), midPx: String(midPx), prevDayPx: String(prevDayPx), dayNtlVlm: String(dayNtlVlm), circulatingSupply: "1" });
const CTXS = [
  ctx("@142", "77431.5", "13600000", "76900.0"),
  ctx("PURR/USDC", "0.1612", "420000"),
  ctx("@107", "40.125", "9800000"),
  ctx("@151", "3511.9", "11600000"),
  ctx("@156", "187.42", "2200000"),
  ctx("@166", "40.13", "50000000"),
  ctx("@180", "0.0021", "900000"),
  ctx("@190", "301.2", "500"),
  ctx("@200", "0.00432", "200000"),
  ctx("@201", "0.00431", "1800000"),
  ctx("@210", "330.1", "80000"),
];
const SPOT = parseSpotMarkets([META, CTXS]);

const PERPS = [
  { coin: "BTC", price: 77420 },
  { coin: "ETH", price: 3512.3 },
  { coin: "SOL", price: 187.5 },
  { coin: "HYPE", price: 40.1 },
  { coin: "PURR", price: 0.1611 },
  { coin: "DOGE", price: 0.19 },
  { coin: "ZEC", price: 300 },
  { coin: "PUMP", price: 0.00433 },
  { coin: "xyz:TSLA", price: 330 },
  { coin: "AVAX", price: null },
];

test("each perp's spot comes from the venue's list: BTC → UBTC/USDC, ETH → UETH/USDC, SOL → USOL/USDC, HYPE → HYPE/USDC", () => {
  const pairs = pairsOf({ perps: PERPS, spot: SPOT, quoteToken: 0 });
  const of = (coin) => pairs.get(coin) && { coin: pairs.get(coin).coin, pair: pairs.get(coin).pair };
  assert.deepEqual(of("BTC"), { coin: "@142", pair: "UBTC/USDC" });
  assert.deepEqual(of("ETH"), { coin: "@151", pair: "UETH/USDC" });
  assert.deepEqual(of("SOL"), { coin: "@156", pair: "USOL/USDC" }, "not the memecoin named SOL at another price");
  assert.deepEqual(of("HYPE"), { coin: "@107", pair: "HYPE/USDC" }, "the perp's own dollar, not the busier pair against USDT0");
  assert.deepEqual(of("PURR"), { coin: "PURR/USDC", pair: "PURR/USDC" }, "the first pair, by its tokens' names");
  assert.deepEqual(of("PUMP"), { coin: "@201", pair: "UPUMP/USDC" }, "of two that agree, the one that trades most");
  const btc = pairs.get("BTC");
  assert.equal(btc.asset, 10_142, "the id a spot order names: 10000 + the pair's index");
  assert.equal(btc.szDecimals, 5);
  assert.equal(btc.pxSz, 3);
  assert.equal(btc.mid, 77431.5);
  assert.ok(Math.abs(btc.prevDay - 76900) < 1e-6, "the price a day ago");
  assert.equal(btc.volume24h, 13_600_000);
});

test("no spot, nothing: a perp with no pair, a thin one, a HIP-3 market, a perp whose price is not known yet", () => {
  const pairs = pairsOf({ perps: PERPS, spot: SPOT, quoteToken: 0 });
  for (const coin of ["DOGE", "ZEC", "xyz:TSLA", "AVAX"]) assert.equal(pairs.has(coin), false, coin);
  assert.equal(pairsOf({ perps: PERPS, spot: { tokens: [], markets: [] }, quoteToken: 0 }).size, 0, "an empty list");
  assert.equal(pairsOf({ perps: [], spot: SPOT, quoteToken: 0 }).size, 0);
});

test("the quote is the perp's own collateral: a dex margined in another dollar pairs against that dollar only", () => {
  const pairs = pairsOf({ perps: PERPS, spot: SPOT, quoteToken: 268 });
  assert.deepEqual([...pairs.keys()], ["HYPE"]);
  assert.equal(pairs.get("HYPE").pair, "HYPE/USDT0");
});

test("the rules: the price must agree within the tolerance, the pair must trade; both are config", () => {
  assert.equal(PAIRING.tolerance, 0.1);
  const far = pairsOf({ perps: [{ coin: "BTC", price: 77420 * 1.2 }], spot: SPOT, quoteToken: 0 });
  assert.equal(far.size, 0, "a pair 20 % away is another thing");
  const loose = pairsOf({ perps: [{ coin: "ZEC", price: 300 }], spot: SPOT, quoteToken: 0, rules: { ...PAIRING, minVolumeUsd: 100 } });
  assert.equal(loose.get("ZEC").pair, "UZEC/USDC");
  assert.equal(PAIRING.minVolumeUsd, 100_000);
  assert.deepEqual(baseNamesOf("BTC"), ["BTC", "UBTC"]);
  assert.deepEqual(baseNamesOf("xyz:TSLA"), []);
  assert.deepEqual(baseNamesOf("<x>"), []);
});

test("a spot coin is told from a perp's; a spot price is written and stepped by the spot rule — two decimals more", () => {
  for (const coin of ["@142", "@1", "PURR/USDC"]) assert.equal(isSpotCoin(coin), true, coin);
  for (const coin of ["BTC", "xyz:TSLA", "kPEPE", "@", "@1/x", "#114910"]) assert.equal(isSpotCoin(coin), false, coin);
  assert.equal(spotPxSz(5), 3);
  assert.equal(spotPxSz(0), -2);
  // UBTC (lot 5): at most 8 − 5 = 3 decimals, five figures first — as BTC's perp shows it.
  assert.equal(formatPrice(77431.5, spotPxSz(5)), "77,431.5");
  // A token on a coarse lot at a sub-cent price: five figures need seven decimals; the perp rule would stop at six.
  assert.ok(Math.abs(priceStep(0.0012345, spotPxSz(0)) - 1e-7) < 1e-15);
  assert.ok(Math.abs(priceStep(0.0012345, 0) - 1e-6) < 1e-15);
});

test("the pair shown stays: another takes its place only when it trades twice as much", () => {
  const first = pairsOf({ perps: PERPS, spot: SPOT, quoteToken: 0 });
  assert.equal(first.get("PUMP").coin, "@201", "UPUMP trades nine times as much as PUMP");
  // The native token is the one shown; UPUMP trades nine times as much: it takes the place.
  const prev = new Map([["PUMP", { ...first.get("PUMP"), coin: "@200" }]]);
  assert.equal(pairsOf({ perps: PERPS, spot: SPOT, quoteToken: 0, prev }).get("PUMP").coin, "@201");
  // Two of a size: the one shown stays, whichever trades a little more this minute.
  const even = parseSpotMarkets([META, CTXS.map((c) => (c.coin === "@200" ? { ...c, dayNtlVlm: "1500000" } : c))]);
  assert.equal(pairsOf({ perps: PERPS, spot: even, quoteToken: 0 }).get("PUMP").coin, "@201", "the busier of the two, at first");
  assert.equal(pairsOf({ perps: PERPS, spot: even, quoteToken: 0, prev }).get("PUMP").coin, "@200", "kept: UPUMP trades less than twice as much");
  // A pair shown that no longer passes gives way at once.
  const gone = new Map([["SOL", { ...first.get("SOL"), coin: "@180" }]]);
  assert.equal(pairsOf({ perps: PERPS, spot: SPOT, quoteToken: 0, prev: gone }).get("SOL").coin, "@156");
});
