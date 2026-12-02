import { test } from "node:test";
import assert from "node:assert/strict";

import { parseNotes } from "../market/classes.ts";
import { rowsOf } from "../market/markets.ts";
import { MarketHistory } from "./history.ts";
import { CANDLE_SPAN_MS, NO_LISTINGS, noteCandles, observe } from "./listings.ts";
import { DEFAULT_SORT, floorsOn, LIQUID_USD, marketPulseOf, nextSort, NO_FLOORS, screen, screenRowsOf, sortScreen, summaryOf, underWindow, VIEW_SORT } from "./screen.ts";

const MIN = 60_000;
const DAY = 86_400_000;
const NOW = 1_793_462_400_000;

const asset = (coin, maxLeverage = 10, szDecimals = 2) => ({ coin, szDecimals, maxLeverage, onlyIsolated: false });
const day = (markPx, prevDayPx, dayNtlVlm, openInterest, funding) => ({ markPx, midPx: null, prevDayPx, dayNtlVlm, openInterest, funding, oraclePx: markPx });

const ASSETS = [asset("BTC", 40, 5), asset("ETH", 25, 4), asset("PURR", 3), asset("xyz:TSLA"), asset("xyz:SP500", 50), asset("xyz:ICE"), asset("io:OAI", 6, 3), asset("para:10Y")];
const CTX = {
  BTC: day(77_500, 77_000, 2_200_000_000, 41_000, 0.0000125),
  ETH: day(2_250, 2_300, 560_000_000, 980_000, -0.00001),
  PURR: day(0.1225, 0.1, 11_000_000, 100_000_000, 0.0000125),
  "xyz:TSLA": day(399, 392, 24_000_000, 99_000, -0.00007),
  "xyz:SP500": day(7_580, 7_620, 221_000_000, 48_000, 0.000006),
  "xyz:ICE": day(160, 150, 31_000, 500, 0.0002),
  "io:OAI": day(1_370, 1_419, 4_200_000, 5_000, 0.000002),
  "para:10Y": day(4.2, 4.2, 30_000, 1_000, 0),
};
const NOTES = parseNotes([
  ["xyz:TSLA", { category: "stocks" }],
  ["xyz:SP500", { category: "indices" }],
  ["xyz:ICE", { category: "stocks" }],
  ["io:OAI", { category: "preipo" }],
  ["para:10Y", { category: "rates" }],
]);
const BASE = rowsOf(ASSETS, CTX, {}, NOTES);

const history = new MarketHistory();
history.record("BTC", NOW - 61 * MIN, 70_000, 40_000);
history.record("ETH", NOW - 61 * MIN, 2_300, 1_000_000);
history.record("PURR", NOW - 61 * MIN, 0.12, 80_000_000);
history.record("xyz:TSLA", NOW - 61 * MIN, 400, 90_000);
history.record("xyz:SP500", NOW - 20 * MIN, 7_600, 40_000);

let listings = observe(NO_LISTINGS, { "": [{ coin: "BTC" }, { coin: "ETH" }, { coin: "PURR" }], xyz: [{ coin: "xyz:TSLA" }, { coin: "xyz:SP500" }] }, NOW - 20 * DAY);
listings = observe(listings, { xyz: [{ coin: "xyz:TSLA" }, { coin: "xyz:SP500" }, { coin: "xyz:ICE" }] }, NOW - 2 * DAY);
listings = noteCandles(listings, "io:OAI", NOW - 9 * DAY, NOW - CANDLE_SPAN_MS);
listings = noteCandles(listings, "BTC", NOW - CANDLE_SPAN_MS - DAY, NOW - CANDLE_SPAN_MS);

const { rows: ROWS, oiWindow } = screenRowsOf(BASE, CTX, history, listings, NOW);
const coins = (rows) => rows.map((r) => r.coin);
const Q = { view: "volume", pick: "all", floors: NO_FLOORS, query: "", sort: null, favourites: new Set(), notes: NOTES };

test("a screener row adds the hour's move, the change of open contracts, funding over a year and the listing", () => {
  const btc = ROWS.find((r) => r.coin === "BTC");
  assert.equal(btc.change1h.toFixed(4), (((77_500 - 70_000) / 70_000) * 100).toFixed(4));
  assert.equal(btc.oiChange.toFixed(2), "2.50", "open contracts, not dollars: 40,000 to 41,000");
  assert.equal(btc.fundingYear, 0.0000125 * 24 * 365);
  assert.equal(btc.listed, null, "older than the candles read");
  assert.equal(oiWindow, 60 * MIN);
  const sp = ROWS.find((r) => r.coin === "xyz:SP500");
  assert.equal(sp.change1h, null, "no price an hour ago");
  assert.equal(sp.oiChange, null, "20 minutes of open interest under an hour's window is not told");
  const ice = ROWS.find((r) => r.coin === "xyz:ICE");
  assert.deepEqual([ice.fresh, ice.listed.source], [true, "sight"]);
  const oai = ROWS.find((r) => r.coin === "io:OAI");
  assert.deepEqual([oai.fresh, oai.listed.source, oai.listed.t], [true, "candle", NOW - 9 * DAY]);
});

test("Movers rank the day's biggest moves either way among markets trading a million or more", () => {
  const shown = screen(ROWS, { ...Q, view: "movers" });
  assert.deepEqual(coins(shown), ["PURR", "io:OAI", "ETH", "xyz:TSLA", "BTC", "xyz:SP500"]);
  assert.ok(shown.every((r) => r.volume >= LIQUID_USD));
});

test("Funding ranks the strongest funding either way; OI up — open interest growing, fastest first", () => {
  assert.deepEqual(coins(screen(ROWS, { ...Q, view: "funding" })), ["xyz:TSLA", "BTC", "PURR", "ETH", "xyz:SP500", "io:OAI"], "a tie goes to the day's volume");
  assert.deepEqual(coins(screen(ROWS, { ...Q, view: "oi" })), ["PURR", "xyz:TSLA", "BTC"]);
});

test("New lists the last 30 days' markets, newest first; Stocks 24/7 — stocks and indices", () => {
  assert.deepEqual(coins(screen(ROWS, { ...Q, view: "new" })), ["xyz:ICE", "io:OAI"]);
  assert.deepEqual(coins(screen(ROWS, { ...Q, view: "equities" })), ["xyz:SP500", "xyz:TSLA", "xyz:ICE"]);
});

test("floors, a class, favourites and a search narrow any view; a column pressed orders it instead of the view", () => {
  assert.deepEqual(coins(screen(ROWS, { ...Q, floors: { volume: 100_000_000, openInterest: 0, leverage: 0 } })), ["BTC", "ETH", "xyz:SP500"]);
  assert.deepEqual(coins(screen(ROWS, { ...Q, floors: { volume: 0, openInterest: 0, leverage: 40 } })), ["BTC", "xyz:SP500"]);
  assert.equal(floorsOn({ volume: 1, openInterest: 0, leverage: 5 }), 2);
  assert.deepEqual(coins(screen(ROWS, { ...Q, view: "movers", pick: "crypto" })), ["PURR", "ETH", "BTC"]);
  assert.deepEqual(coins(screen(ROWS, { ...Q, pick: "favourites", favourites: new Set(["ETH", "io:OAI"]) })), ["ETH", "io:OAI"]);
  assert.deepEqual(coins(screen(ROWS, { ...Q, query: "ts" })), ["xyz:TSLA"]);
  assert.deepEqual(coins(screen(ROWS, { ...Q, view: "movers", sort: { key: "change1h", dir: "desc" } })).slice(0, 2), ["BTC", "PURR"]);
});

test("a column sorts largest first, again the other way; from a view's order by size, a column starts afresh", () => {
  assert.deepEqual(nextSort(DEFAULT_SORT, "change1h"), { key: "change1h", dir: "desc" });
  assert.deepEqual(nextSort({ key: "change1h", dir: "desc" }, "change1h"), { key: "change1h", dir: "asc" });
  assert.deepEqual(nextSort(VIEW_SORT.movers, "change"), { key: "change", dir: "desc" }, "the movers' order by size gives way to the plain column");
  assert.deepEqual(nextSort(DEFAULT_SORT, "symbol"), { key: "symbol", dir: "asc" });
  const byHour = sortScreen(ROWS, { key: "change1h", dir: "asc" });
  assert.equal(byHour.at(-1).change1h, null, "a market without the figure goes last either way");
  const byListed = sortScreen(ROWS, { key: "listed", dir: "desc" });
  assert.deepEqual(coins(byListed).slice(0, 2), ["xyz:ICE", "io:OAI"]);
});

test("the summary counts every market, the day's volume and open interest of all, and the markets beyond crypto", () => {
  const sum = summaryOf(ROWS);
  assert.equal(sum.markets, ASSETS.length);
  assert.equal(sum.beyondCrypto, 5);
  assert.equal(sum.volume, Object.values(CTX).reduce((a, c) => a + c.dayNtlVlm, 0));
});

test("marketPulseOf summarizes unique-market breadth, top liquid mover, and strongest liquid funding", () => {
  const pulse = marketPulseOf(ROWS);
  assert.equal(pulse.volume, Object.values(CTX).reduce((a, c) => a + c.dayNtlVlm, 0));
  assert.equal(pulse.up, 4, "BTC, PURR, xyz:TSLA, xyz:ICE are up");
  assert.equal(pulse.down, 3, "ETH, xyz:SP500, io:OAI are down");
  assert.equal(pulse.pctUp, 57);
  assert.equal(pulse.topMover?.coin, "PURR", "highest liquid 24h gain");
  assert.equal(pulse.topFunding?.coin, "xyz:TSLA", "strongest absolute funding among liquid markets (xyz:ICE is illiquid)");
  const empty = marketPulseOf([]);
  assert.deepEqual(empty, { volume: 0, up: 0, down: 0, pctUp: 50, topMover: null, topFunding: null });
});

test("a change of open interest stands under its column's window: an hour exactly, or within a minute of a shorter one", () => {
  assert.equal(underWindow(60 * MIN, 60 * MIN), true);
  assert.equal(underWindow(50 * MIN, 60 * MIN), false, "50 minutes is not «1h»");
  assert.equal(underWindow(12 * MIN - 20_000, 12 * MIN), true);
  assert.equal(underWindow(9 * MIN, 12 * MIN), false);
  assert.equal(underWindow(MIN, 0), false, "no window, no change");
  assert.deepEqual(nextSort(null, "volume"), { key: "volume", dir: "desc" }, "with a search ordering the list, a column starts on its natural order");
});
