import { test } from "node:test";
import assert from "node:assert/strict";

import { parseNotes } from "./classes.ts";
import { DEFAULT_SORT, nextSort, sortScreen as sortRows } from "../screener/screen.ts";
import { classCounts, countsWhole, pickRows, rowsOf, searchRows, venueCandidates, venuesNow } from "./markets.ts";
import { readFileSync } from "node:fs";
import { allMarkets, useMarket } from "./store.ts";

const asset = (coin, maxLeverage = 10, szDecimals = 2) => ({ coin, szDecimals, maxLeverage, onlyIsolated: false });
const day = (markPx, prevDayPx, dayNtlVlm, openInterest, funding) => ({ markPx, midPx: null, prevDayPx, dayNtlVlm, openInterest, funding, oraclePx: markPx });

const ASSETS = [asset("BTC", 40, 5), asset("ETH", 25, 4), asset("xyz:TSLA"), asset("xyz:CL", 20), asset("io:OAI", 6, 3), asset("para:10Y"), asset("mkts:BVIV")];
const CTX = {
  BTC: day(77_500, 77_000, 2_200_000_000, 41_000, 0.0000125),
  ETH: day(2_250, 2_300, 560_000_000, 980_000, -0.00001),
  "xyz:TSLA": day(399, 392, 24_000_000, 99_000, -0.000007),
  "xyz:CL": day(102.9, 104.3, 107_000_000, 1_900_000, 0.000006),
  "io:OAI": day(1_370, 1_419, 4_200_000, 5_000, 0.000002),
  "para:10Y": day(4.2, 4.2, 30_000, 1_000, 0),
};
const NOTES = parseNotes([
  ["xyz:TSLA", { category: "stocks", keywords: ["tesla"] }],
  ["xyz:CL", { category: "commodities", displayName: "WTIOIL", keywords: ["oil"] }],
  ["io:OAI", { category: "preipo", displayName: "OPENAI", keywords: ["openai"] }],
  ["para:10Y", { category: "rates" }],
]);
const ROWS = rowsOf(ASSETS, CTX, { BTC: 77_520 }, NOTES);
const coins = (rows) => rows.map((r) => r.coin);

test("a row holds the market's class, its live mid or mark, the day's move, volume, open interest in dollars, funding and leverage", () => {
  const btc = ROWS[0];
  assert.equal(btc.cls, "crypto");
  assert.equal(btc.price, 77_520, "the live mid first");
  assert.equal(btc.change.toFixed(4), (((77_520 - 77_000) / 77_000) * 100).toFixed(4));
  assert.equal(btc.openInterest, 41_000 * 77_500);
  assert.equal(btc.maxLeverage, 40);
  const tsla = ROWS.find((r) => r.coin === "xyz:TSLA");
  assert.deepEqual([tsla.symbol, tsla.dex, tsla.cls, tsla.price], ["TSLA", "xyz", "stocks", 399]);
  const bviv = ROWS.find((r) => r.coin === "mkts:BVIV");
  assert.deepEqual([bviv.cls, bviv.price, bviv.change, bviv.funding, bviv.volume], ["indices", null, null, null, 0], "not read yet; unfiled by its venue, an index by RXN's own filing");
});

test("a class picks its markets; favourites pick the starred; the classes count only what they hold, in their order", () => {
  assert.deepEqual(coins(pickRows(ROWS, "stocks", new Set())), ["xyz:TSLA"]);
  assert.deepEqual(coins(pickRows(ROWS, "rates", new Set())), ["para:10Y"]);
  assert.deepEqual(coins(pickRows(ROWS, "favourites", new Set(["io:OAI", "BTC"]))), ["BTC", "io:OAI"]);
  assert.equal(pickRows(ROWS, "all", new Set()).length, ASSETS.length);
  assert.deepEqual(classCounts(ROWS), [
    ["crypto", 2],
    ["stocks", 1],
    ["indices", 1],
    ["preipo", 1],
    ["commodities", 1],
    ["rates", 1],
  ]);
});

test("a column sorts: figures largest first, names A to Z, pressed again the other way; a missing figure goes last either way", () => {
  assert.deepEqual(DEFAULT_SORT, { key: "volume", dir: "desc" });
  assert.deepEqual(coins(sortRows(ROWS, DEFAULT_SORT)).slice(0, 3), ["BTC", "ETH", "xyz:CL"]);
  assert.deepEqual(nextSort(DEFAULT_SORT, "change"), { key: "change", dir: "desc" });
  assert.deepEqual(nextSort({ key: "change", dir: "desc" }, "change"), { key: "change", dir: "asc" });
  assert.deepEqual(nextSort(DEFAULT_SORT, "symbol"), { key: "symbol", dir: "asc" });
  assert.equal(sortRows(ROWS, { key: "change", dir: "desc" }).at(-1).coin, "mkts:BVIV");
  assert.equal(sortRows(ROWS, { key: "change", dir: "asc" }).at(-1).coin, "mkts:BVIV");
  assert.equal(sortRows(ROWS, { key: "change", dir: "desc" })[0].coin, "xyz:TSLA");
  // The market's column sorts by the name a person reads: Bitcoin volatility, BTC, Crude oil (WTI).
  assert.deepEqual(coins(sortRows(ROWS, { key: "symbol", dir: "asc" })).slice(0, 3), ["mkts:BVIV", "BTC", "xyz:CL"]);
  assert.equal(sortRows(ROWS, { key: "maxLeverage", dir: "desc" })[0].coin, "BTC");
});

test("a search names the symbol's start, then anywhere in it, then the venue's own words; -USD and a dex before the symbol are the market's name", () => {
  assert.deepEqual(coins(searchRows(ROWS, "ts", NOTES)), ["xyz:TSLA"]);
  assert.deepEqual(coins(searchRows(ROWS, "tsla-usd", NOTES)), ["xyz:TSLA"]);
  assert.deepEqual(coins(searchRows(ROWS, "xyz:tsla", NOTES)), ["xyz:TSLA"]);
  assert.deepEqual(coins(searchRows(ROWS, "io:", NOTES)), ["io:OAI"]);
  assert.deepEqual(coins(searchRows(ROWS, "openai", NOTES)), ["io:OAI"]);
  assert.deepEqual(coins(searchRows(ROWS, "oil", NOTES)), ["xyz:CL"]);
  assert.deepEqual(coins(searchRows(ROWS, "tesla", NOTES)), ["xyz:TSLA"]);
  assert.deepEqual(coins(searchRows(ROWS, "th", NOTES)), ["ETH"], "within the symbol");
  assert.deepEqual(coins(searchRows(ROWS, "  ", NOTES)).slice(0, 2), ["BTC", "ETH"], "nothing typed: by volume");
  assert.deepEqual(searchRows(ROWS, "zzz", NOTES), []);
});

test("the counts wait for every dex: no class reads 0 because its dex has not answered yet", () => {
  const listed = [{ name: "xyz" }, { name: "flx" }];
  assert.equal(countsWhole(false, listed, ["xyz", "flx"]), false, "Hyperliquid's own list not read");
  assert.equal(countsWhole(true, [], []), false, "the list of dexes not read");
  assert.equal(countsWhole(true, listed, ["xyz"]), false, "one dex still out");
  assert.equal(countsWhole(true, listed, ["flx", "xyz"]), true);
});

test("the venue switch splits by unit as soon as the prices come: drawn before any price it holds every candidate, the first prices part the units — read through the store's selector", () => {
  const notes = parseNotes([
    ["xyz:SP500", { category: "indices", displayName: "S&P500" }],
    ["flx:USA500", { category: "indices" }],
    ["km:US500", { category: "indices" }],
    ["xyz:NVDA", { category: "stocks", displayName: "NVDA" }],
  ]);
  const asset = (coin) => ({ coin, szDecimals: 2, maxLeverage: 10, onlyIsolated: false });
  const store = useMarket.getState();
  store.setDexList([{ name: "xyz", fullName: "XYZ" }, { name: "flx", fullName: "Felix Exchange" }, { name: "km", fullName: "Markets by Kinetiq" }]);
  // The lists come before any figure: no mid, no day.
  store.dexSnapshot("xyz", { assets: [asset("xyz:SP500"), asset("xyz:NVDA")], ctx: {} });
  store.dexSnapshot("flx", { assets: [asset("flx:USA500")], ctx: {} });
  store.dexSnapshot("km", { assets: [asset("km:US500")], ctx: {} });
  const candidates = venueCandidates(allMarkets(useMarket.getState()), notes, "km:US500");
  assert.deepEqual(candidates.map((c) => c.coin), ["xyz:SP500", "flx:USA500", "km:US500"], "by names alone: one S&P 500");
  const now = () => venuesNow(candidates, "km:US500", useMarket.getState().mids, useMarket.getState().ctx);
  assert.equal(now(), "xyz:SP500 flx:USA500 km:US500", "no price read is no evidence of another unit");
  // The prices come: the switch reads them now, never only when the lists or the words change.
  const day = (markPx, dayNtlVlm) => ({ markPx, midPx: markPx, prevDayPx: markPx, dayNtlVlm, openInterest: 1, funding: 0, oraclePx: markPx });
  store.dexSnapshot("xyz", { assets: [asset("xyz:SP500"), asset("xyz:NVDA")], ctx: { "xyz:SP500": day(7012, 9e8), "xyz:NVDA": day(205, 1e8) } });
  store.dexSnapshot("flx", { assets: [asset("flx:USA500")], ctx: { "flx:USA500": day(7006, 2e7) } });
  store.dexSnapshot("km", { assets: [asset("km:US500")], ctx: { "km:US500": day(760.4, 3e6) } });
  assert.equal(now(), "km:US500", "760 against 7,000: its own line, alone on its venue");
  assert.equal(venuesNow(candidates, "xyz:SP500", useMarket.getState().mids, useMarket.getState().ctx), "xyz:SP500 flx:USA500");
  // A coin the lists do not hold stands first, alone in its line; a market alone in its name is its own line.
  assert.equal(venuesNow(venueCandidates([], notes, "BTC"), "BTC", {}, {}), "BTC");
  assert.deepEqual(venueCandidates([asset("xyz:NVDA")], notes, "io:NVDA").map((c) => c.coin), ["io:NVDA", "xyz:NVDA"]);
  // The hook: candidates by the lists and words, the prices through a selector — no read of the store frozen in a memo.
  const source = readFileSync(new URL("../../components/desk/Venues.tsx", import.meta.url), "utf8");
  const hook = source.slice(source.indexOf("export function useVenues"), source.indexOf("/** Why one market has several prices"));
  assert.match(hook, /useMemo\(\(\) => venueCandidates\(assets, notes, coin\), \[assets, notes, coin\]\)/);
  assert.match(hook, /useMarket\(\(st\) => venuesNow\(candidates, coin, st\.mids, st\.ctx\)\)/);
  assert.doesNotMatch(hook, /getState\(\)/, "a memo never reads prices it does not follow");
});
