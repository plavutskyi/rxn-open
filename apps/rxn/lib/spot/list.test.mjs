import { test } from "node:test";
import assert from "node:assert/strict";

import { dayRangeOf, labelOf, listOf, LIST, pairNamed, searchPairs, sortPairs } from "./list.ts";
import { pairsOf, parseSpotMarkets } from "./pairs.ts";

/**
 * The spot list in the venue's shape (`spotMetaAndAssetCtxs`): Hyperliquid's own pair names, token indexes and every
 * price and volume an illustration of the shape, not data. Decoys: a memecoin named «SOL», a pair against another
 * dollar, a pair that hardly trades.
 */
const token = (index, name, szDecimals, fullName = null) => ({ index, name, szDecimals, weiDecimals: 8, tokenId: `0x${index.toString(16).padStart(32, "0")}`, isCanonical: index < 2, evmContract: null, fullName });
const META = {
  tokens: [token(0, "USDC", 8), token(1, "PURR", 0), token(150, "HYPE", 2, "Hyperliquid"), token(197, "UBTC", 5, "Unit Bitcoin"), token(221, "UETH", 4, "Unit Ethereum"), token(254, "USOL", 3, "Unit Solana"), token(268, "USDT0", 2), token(300, "SOL", 0, "Solana Meme"), token(340, "JEFF", 0), token(350, "DEAD", 0)],
  universe: [
    { name: "PURR/USDC", tokens: [1, 0], index: 0, isCanonical: true },
    { name: "@107", tokens: [150, 0], index: 107, isCanonical: false },
    { name: "@142", tokens: [197, 0], index: 142, isCanonical: false },
    { name: "@151", tokens: [221, 0], index: 151, isCanonical: false },
    { name: "@156", tokens: [254, 0], index: 156, isCanonical: false },
    { name: "@166", tokens: [150, 268], index: 166, isCanonical: false },
    { name: "@180", tokens: [300, 0], index: 180, isCanonical: false },
    { name: "@190", tokens: [340, 0], index: 190, isCanonical: false },
    { name: "@191", tokens: [350, 0], index: 191, isCanonical: false },
  ],
};
const ctx = (coin, midPx, dayNtlVlm, prevDayPx = midPx) => ({ coin, markPx: String(midPx), midPx: String(midPx), prevDayPx: String(prevDayPx), dayNtlVlm: String(dayNtlVlm), circulatingSupply: "1" });
const SPOT = parseSpotMarkets([
  META,
  [ctx("@142", "77431.5", "13600000", "76900.0"), ctx("PURR/USDC", "0.1612", "420000"), ctx("@107", "40.125", "9800000"), ctx("@151", "3511.9", "11600000", "3600"), ctx("@156", "187.42", "2200000"), ctx("@166", "40.13", "50000000"), ctx("@180", "0.0021", "900000"), ctx("@190", "2.5", "60000"), ctx("@191", "1.2", "50")],
]);
const PAIRED = pairsOf({ perps: [{ coin: "BTC", price: 77420 }, { coin: "ETH", price: 3512 }, { coin: "SOL", price: 187.5 }, { coin: "HYPE", price: 40.1 }, { coin: "PURR", price: 0.1611 }], spot: SPOT, quoteToken: 0 });
const LISTED = listOf(SPOT, PAIRED);

test("the list: pairs in USDC that trade, by the names people know — BTC, ETH, SOL, not UBTC, UETH, USOL", () => {
  assert.deepEqual(
    LISTED.map((p) => labelOf(p)),
    ["BTC/USDC", "ETH/USDC", "HYPE/USDC", "SOL/USDC", "PURR/USDC", "JEFF/USDC"],
    "most traded first; HYPE against USDT0, the memecoin named SOL and a pair that hardly trades are not here",
  );
  const btc = LISTED[0];
  assert.equal(btc.coin, "@142");
  assert.equal(btc.base, "UBTC");
  assert.equal(btc.perp, "BTC");
  assert.equal(btc.unit, true, "Unit's token: said once, behind the pair's «i»");
  assert.equal(btc.fullName, "Unit Bitcoin");
  assert.equal(btc.asset, 10_142);
  assert.equal(btc.pxSz, 3);
  const hype = LISTED.find((p) => p.name === "HYPE");
  assert.equal(hype.unit, false, "HYPE is Hyperliquid's own");
  const jeff = LISTED.find((p) => p.name === "JEFF");
  assert.equal(jeff.perp, null, "no perp: no basis, no «Trade with leverage»");
  assert.ok(LIST.minVolumeUsd > 50 && LIST.minVolumeUsd <= 60_000);
});

test("search: «btc» finds BTC/USDC by the name people know, the token's own and the full name", () => {
  for (const q of ["BTC", "btc", " Btc ", "ubtc", "btc/usdc", "BTC-USDC", "bitcoin"]) assert.equal(searchPairs(LISTED, q)[0]?.name, "BTC", q);
  assert.deepEqual(searchPairs(LISTED, "coin").map((p) => p.name), ["BTC"], "by its full name: Unit Bitcoin");
  assert.deepEqual(searchPairs(LISTED, "h").map((p) => p.name).slice(0, 2), ["HYPE", "ETH"], "a name that starts with it first, then one that holds it");
  assert.equal(searchPairs(LISTED, "").length, LISTED.length);
  assert.equal(searchPairs(LISTED, "zzz").length, 0);
});

test("sort: by the day's volume, change, price or name either way; a figure not known last; favourites first", () => {
  const price = (p) => p.mid;
  const change = (p) => p.change;
  assert.deepEqual(sortPairs(LISTED, "price", "down", { price, change }).map((p) => p.name).slice(0, 3), ["BTC", "ETH", "SOL"]);
  assert.deepEqual(sortPairs(LISTED, "price", "up", { price, change }).map((p) => p.name)[0], "PURR");
  assert.deepEqual(sortPairs(LISTED, "change", "up", { price, change }).map((p) => p.name)[0], "ETH", "ETH is the one down on the day");
  assert.deepEqual(sortPairs(LISTED, "name", "up", { price, change }).map((p) => p.name), ["BTC", "ETH", "HYPE", "JEFF", "PURR", "SOL"]);
  assert.deepEqual(sortPairs(LISTED, "name", "down", { price, change }).map((p) => p.name)[0], "SOL");
  const unknown = sortPairs(LISTED, "price", "up", { price: (p) => (p.name === "PURR" ? null : p.mid), change });
  assert.equal(unknown.at(-1).name, "PURR");
  const favs = sortPairs(LISTED, "volume", "down", { price, change }, new Set(["@156", "@190"]));
  assert.deepEqual(favs.map((p) => p.name).slice(0, 3), ["SOL", "JEFF", "BTC"]);
});

test("an address names a pair by the name people know, the token's own or its coin", () => {
  assert.equal(pairNamed(LISTED, "BTC")?.coin, "@142");
  assert.equal(pairNamed(LISTED, "ubtc")?.coin, "@142");
  assert.equal(pairNamed(LISTED, "@156")?.name, "SOL");
  assert.equal(pairNamed(LISTED, "DOGE"), null);
  assert.equal(pairNamed(LISTED, null), null);
});

test("the day's range: the candles' highs and lows over the day, with the price now", () => {
  const now = 10 * 86_400_000;
  const candles = [
    { t: now - 3 * 86_400_000, h: 999, l: 1 },
    { t: now - 20 * 3_600_000, h: 105, l: 98 },
    { t: now - 2 * 3_600_000, h: 103, l: 99 },
  ];
  assert.deepEqual(dayRangeOf(candles, now, 101), { high: 105, low: 98 }, "a candle of three days ago is not the day's");
  assert.deepEqual(dayRangeOf(candles, now, 107), { high: 107, low: 98 });
  assert.deepEqual(dayRangeOf([], now, 101), { high: 101, low: 101 });
  assert.equal(dayRangeOf([], now, null), null);
});

test("a pair between two quote assets is marked: USDT0/USDC pays a fifth of the spot fee, HYPE/USDC the whole", () => {
  const meta = { ...META, universe: [...META.universe, { name: "@167", tokens: [268, 0], index: 167, isCanonical: false }] };
  const spot = parseSpotMarkets([meta, [...["@142", "PURR/USDC", "@107", "@151", "@156", "@166", "@180", "@190", "@191"].map((coin) => ctx(coin, "1", "1000000")), ctx("@167", "0.9998", "8000000")]]);
  const list = listOf(spot, new Map());
  assert.equal(list.find((p) => p.coin === "@167")?.stable, true, "USDT0 quotes HYPE/USDT0: a quote asset");
  assert.equal(list.find((p) => p.coin === "@107")?.stable, false);
  assert.equal(list.find((p) => p.coin === "PURR/USDC")?.stable, false);
});
