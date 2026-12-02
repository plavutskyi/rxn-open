import assert from "node:assert/strict";
import test from "node:test";

import {
  DAY_MS,
  DEFAULT_RULES,
  EMPTY_LOG,
  MINUTE_MS,
  NO_FILTER,
  boundOf,
  burstOf,
  densityMatches,
  fireDensity,
  firePrices,
  fireSignal,
  filtersOn,
  fundingYear,
  inTab,
  logFired,
  movePct,
  nextLog,
  nextQuoteSort,
  passesFilter,
  priceCrossed,
  quotesOf,
  scan,
  searchQuotes,
  signalMatches,
  sortQuotes,
  tickerOf,
  tradesVolume,
  typeOf,
  wayOf,
  windowVolume,
} from "./screen.ts";

const quote = (coin, extra = {}) => ({
  coin,
  kind: "perp",
  dex: "",
  base: coin,
  quote: "USD",
  name: coin,
  pxSz: 2,
  price: 100,
  change1h: 0,
  change24h: 0,
  volume: 1_000_000,
  funding: 0.0000125,
  openInterest: 5_000_000,
  maxLeverage: 20,
  listedAt: null,
  ...extra,
});

const ROWS = [
  quote("BTC", { name: "Bitcoin", volume: 3e9, change24h: 1.2, change1h: 0.3, maxLeverage: 40 }),
  quote("ETH", { name: "Ethereum", volume: 1.5e9, change24h: -2.4, change1h: -0.8, maxLeverage: 25 }),
  quote("xyz:TSLA", { dex: "xyz", base: "TSLA", name: "Tesla", volume: 40e6, change24h: 5.1, change1h: null, maxLeverage: 10 }),
  quote("@142", { kind: "spot", base: "BTC", quote: "USDC", name: "BTC/USDC", volume: 90e6, change24h: 1.1, change1h: null, funding: null, openInterest: null, maxLeverage: null }),
  quote("@107", { kind: "spot", base: "HYPE", quote: "USDC", name: "HYPE/USDC", volume: 150e6, change24h: -6.5, change1h: -1.5, funding: null, openInterest: null, maxLeverage: null }),
  quote("PURR/USDC", { kind: "spot", base: "PURR", quote: "USDC", name: "PURR/USDC", volume: 40_000, change24h: 12, change1h: 2, funding: null, openInterest: null, maxLeverage: null }),
];

test("market types: Hyperliquid's own perps, HIP-3 perps and spot pairs, each tab its own", () => {
  assert.deepEqual(ROWS.map(typeOf), ["perp", "perp", "hip3", "spot", "spot", "spot"]);
  const favorites = new Set(["ETH", "@107"]);
  assert.deepEqual(ROWS.filter((r) => inTab(r, "perps", favorites)).map((r) => r.coin), ["BTC", "ETH"]);
  assert.deepEqual(ROWS.filter((r) => inTab(r, "spot", favorites)).map((r) => r.coin), ["@142", "@107", "PURR/USDC"]);
  assert.deepEqual(ROWS.filter((r) => inTab(r, "hip3", favorites)).map((r) => r.coin), ["xyz:TSLA"]);
  assert.deepEqual(ROWS.filter((r) => inTab(r, "favorites", favorites)).map((r) => r.coin), ["ETH", "@107"]);
});

test("filters: the floor of volume, the types, and the change from and to — by the window the list reads", () => {
  const f = { ...NO_FILTER, minVolume: 1_000_000 };
  assert.deepEqual(ROWS.filter((r) => passesFilter(r, f, "24h")).map((r) => r.coin), ["BTC", "ETH", "xyz:TSLA", "@142", "@107"]);
  const types = { ...NO_FILTER, types: ["hip3", "spot"] };
  assert.deepEqual(ROWS.filter((r) => passesFilter(r, types, "24h")).map((r) => r.coin), ["xyz:TSLA", "@142", "@107", "PURR/USDC"]);
  const up = { ...NO_FILTER, changeFrom: 1, changeTo: 6 };
  assert.deepEqual(ROWS.filter((r) => passesFilter(r, up, "24h")).map((r) => r.coin), ["BTC", "xyz:TSLA", "@142"]);
  // Over the hour, a market whose hour is not known yet is left out of a bounded list.
  const hourDown = { ...NO_FILTER, changeTo: -0.5 };
  assert.deepEqual(ROWS.filter((r) => passesFilter(r, hourDown, "1h")).map((r) => r.coin), ["ETH", "@107"]);
  assert.equal(filtersOn(NO_FILTER), 0);
  assert.equal(filtersOn({ minVolume: 1, types: ["spot"], changeFrom: -1, changeTo: null }), 3);
});

test("a bound typed by a person: numbers with a sign, a percent or a comma; anything else is no bound", () => {
  assert.equal(boundOf("-3"), -3);
  assert.equal(boundOf("+4%"), 4);
  assert.equal(boundOf("2,5"), 2.5);
  assert.equal(boundOf(""), null);
  assert.equal(boundOf("abc"), null);
  assert.equal(boundOf("1e9"), null);
});

test("order: a header pressed sorts, pressed again turns round; missing figures last; names A to Z first", () => {
  const byVolume = sortQuotes(ROWS, { key: "volume", dir: "desc" }, "24h");
  assert.deepEqual(byVolume.map((r) => r.coin), ["BTC", "ETH", "@107", "@142", "xyz:TSLA", "PURR/USDC"]);
  const lev = sortQuotes(ROWS, { key: "maxLeverage", dir: "desc" }, "24h");
  assert.deepEqual(lev.map((r) => r.coin).slice(0, 3), ["BTC", "ETH", "xyz:TSLA"]);
  // Spot has no leverage: last either way, by volume.
  assert.deepEqual(sortQuotes(ROWS, { key: "maxLeverage", dir: "asc" }, "24h").map((r) => r.coin).slice(3), ["@107", "@142", "PURR/USDC"]);
  const hour = sortQuotes(ROWS, { key: "change", dir: "desc" }, "1h");
  assert.deepEqual(hour.map((r) => r.coin), ["PURR/USDC", "BTC", "ETH", "@107", "@142", "xyz:TSLA"]);
  const names = sortQuotes(ROWS, { key: "base", dir: "asc" }, "24h");
  assert.deepEqual(names.map((r) => r.coin), ["BTC", "@142", "ETH", "@107", "PURR/USDC", "xyz:TSLA"]);
  assert.deepEqual(nextQuoteSort({ key: "volume", dir: "desc" }, "volume"), { key: "volume", dir: "asc" });
  assert.deepEqual(nextQuoteSort({ key: "volume", dir: "desc" }, "base"), { key: "base", dir: "asc" });
  assert.deepEqual(nextQuoteSort({ key: "base", dir: "asc" }, "change"), { key: "change", dir: "desc" });
});

test("a ticker as people type it: case, a dollar sign, -USD, /USDC, -PERP, and a dex before it", () => {
  assert.equal(tickerOf("btc"), "BTC");
  assert.equal(tickerOf("$eth"), "ETH");
  assert.equal(tickerOf("BTC-USD"), "BTC");
  assert.equal(tickerOf("hype/usdc"), "HYPE");
  assert.equal(tickerOf("sol-perp"), "SOL");
  assert.equal(tickerOf("XYZ:tsla"), "xyz:TSLA");
});

test("search: the ticker itself first — perp and spot of BTC together — then a start of the name, then anywhere", () => {
  assert.deepEqual(searchQuotes(ROWS, "btc").map((r) => r.coin), ["BTC", "@142"]);
  assert.deepEqual(searchQuotes(ROWS, "bit").map((r) => r.coin), ["BTC"]);
  assert.deepEqual(searchQuotes(ROWS, "tes").map((r) => r.coin), ["xyz:TSLA"]);
  assert.deepEqual(searchQuotes(ROWS, "xyz:t").map((r) => r.coin), ["xyz:TSLA"]);
  assert.deepEqual(searchQuotes(ROWS, "ur").map((r) => r.coin), ["PURR/USDC"]);
  assert.equal(searchQuotes(ROWS, "").length, ROWS.length);
});

test("the whole list: tab, filter, search; a search without a column pressed keeps how well each matches", () => {
  const q = { tab: "spot", favorites: new Set(), filter: { ...NO_FILTER, minVolume: 1_000_000 }, window: "24h", query: "", sort: null };
  assert.deepEqual(quotesOf(ROWS, q).map((r) => r.coin), ["@107", "@142"]);
  assert.deepEqual(quotesOf(ROWS, { ...q, tab: "perps", query: "e" }).map((r) => r.coin), ["ETH"]);
  assert.deepEqual(quotesOf(ROWS, { ...q, sort: { key: "change", dir: "desc" } }).map((r) => r.coin), ["@142", "@107"]);
});

test("a window's dollars from the rolling day: what the day gained plus its average for the span, scaled to the window", () => {
  const now = 1_000 * DAY_MS;
  const day = 1_440_000; // $1,000 a minute on average
  // The day gained $9,000 over five minutes: $9,000 + $5,000 left at the far end (the average) = $14,000.
  const readings = [[now - 5 * MINUTE_MS, day], [now, day + 9_000]];
  assert.equal(windowVolume(readings, now, 5 * MINUTE_MS), 14_000);
  // A quiet day: nothing gained — the window traded as much as left it, the average.
  assert.equal(windowVolume([[now - MINUTE_MS, day], [now, day]], now, MINUTE_MS), 1_000);
  // The nearest reading to a window before the newest; scaled when the span is a little off.
  const off = [[now - 20 * MINUTE_MS, day], [now - 16 * MINUTE_MS, day], [now - 15.5 * MINUTE_MS, day], [now, day + 15_500]];
  assert.ok(Math.abs(windowVolume(off, now, 15 * MINUTE_MS) - 30_000) < 1e-6);
  // The newest reading too old, or no reading near a window back: unknown.
  assert.equal(windowVolume([[now - 10 * MINUTE_MS, day], [now - 5 * MINUTE_MS, day]], now, MINUTE_MS), null);
  assert.equal(windowVolume([[now - 60 * MINUTE_MS, day], [now, day]], now, 5 * MINUTE_MS), null);
  assert.equal(windowVolume([[now, day]], now, MINUTE_MS), null);
  // A day that fell more than its average: never below nothing.
  assert.equal(windowVolume([[now - MINUTE_MS, day], [now, day - 50_000]], now, MINUTE_MS), 0);
});

test("a window's dollars from the market's own trades: exact, only once they were heard since before the window", () => {
  const now = 10_000_000;
  const prints = [
    { coin: "BTC", time: now - 30_000, price: 100, size: 2, side: "buy", id: 1 },
    { coin: "BTC", time: now - 90_000, price: 100, size: 5, side: "sell", id: 2 },
  ];
  assert.equal(tradesVolume(prints, now, MINUTE_MS, now - 5 * MINUTE_MS), 200);
  assert.equal(tradesVolume(prints, now, 5 * MINUTE_MS, now - 5 * MINUTE_MS), 700);
  assert.equal(tradesVolume(prints, now, 5 * MINUTE_MS, now - 2 * MINUTE_MS), null);
  assert.equal(tradesVolume(prints, now, MINUTE_MS, null), null);
});

test("a burst against the window's usual share of the day; a move in percent; funding held for a year", () => {
  assert.equal(burstOf(3_000, 1_440_000, MINUTE_MS), 3);
  assert.equal(burstOf(5_000, 1_440_000, 5 * MINUTE_MS), 1);
  assert.equal(burstOf(null, 1_440_000, MINUTE_MS), null);
  assert.equal(burstOf(1_000, 0, MINUTE_MS), null);
  assert.equal(movePct(100, 102), 2);
  assert.equal(movePct(100, 97.5), -2.5);
  assert.equal(movePct(null, 100), null);
  assert.ok(Math.abs(fundingYear(0.0000125) - 0.1095) < 1e-12);
});

const market = (coin, extra = {}) => ({ coin, market: "perp", base: coin, price: 100, dayUsd: 1_440_000_000, funding: 0.0000125, listedAt: null, windows: {}, startPrice: 100, ...extra });

test("scan: each rule its signal — a burst per window, a move, funding over the bar, a new listing, a big print", () => {
  const now = 2_000 * DAY_MS;
  const markets = [
    // $1M a minute usual; $4M this minute (exact), $6M over five (estimate): the minute bursts, five does not (1.2×).
    market("BTC", { windows: { 1: { usd: 4_000_000, exact: true }, 5: { usd: 6_000_000, exact: false } } }),
    market("ETH", { price: 103, startPrice: 100 }),
    market("WIF", { funding: 0.0001 }), // 87.6 % a year
    market("NEW", { listedAt: now - 2 * DAY_MS }),
    market("OLD", { listedAt: now - 20 * DAY_MS }),
    market("THIN", { dayUsd: 10_000, price: 150, startPrice: 100, windows: { 1: { usd: 100_000, exact: false } } }),
  ];
  const prints = [
    { coin: "BTC", base: "BTC", market: "perp", time: now - 1_000, price: 100_000, size: 6, side: "sell", id: 77 },
    { coin: "BTC", base: "BTC", market: "perp", time: now - 2_000, price: 100_000, size: 1, side: "buy", id: 78 },
  ];
  const signals = scan(markets, prints, DEFAULT_RULES, now);
  assert.deepEqual(
    signals.map((s) => [s.key, s.kind, s.minutes, s.side, s.exact]),
    [
      ["volume:BTC:1", "volume", 1, null, true],
      ["move:ETH:5", "move", 5, "buy", true],
      ["funding:WIF", "funding", null, "buy", true],
      ["listing:NEW", "listing", null, null, true],
      ["trade:BTC:77", "trade", null, "sell", true],
    ],
  );
  assert.equal(signals[0].value, 4);
  assert.ok(Math.abs(signals[1].value - 3) < 1e-9);
  // A thin market (under the day's floor) gives no burst or move, however large.
  assert.ok(!signals.some((s) => s.coin === "THIN"));
  // Funding the other way: shorts pay.
  assert.equal(scan([market("X", { funding: -0.0001 })], [], DEFAULT_RULES, now)[0].side, "sell");
  // Spot has no funding.
  assert.equal(scan([market("S", { market: "spot", funding: 0.001 })], [], DEFAULT_RULES, now).length, 0);
  // A rule off gives nothing.
  const off = { ...DEFAULT_RULES, trade: { ...DEFAULT_RULES.trade, on: false }, listing: { ...DEFAULT_RULES.listing, on: false } };
  assert.deepEqual(scan(markets, prints, off, now).map((s) => s.kind), ["volume", "move", "funding"]);
});

test("the log: a condition holding stays one line (its figure updated); it comes again only after the cooldown", () => {
  const t0 = 3_000 * DAY_MS;
  const sig = (key, at, value = 3) => ({ key, kind: "volume", coin: "BTC", market: "perp", base: "BTC", at, value, minutes: 1, side: null, exact: false });
  let { log, added } = nextLog(EMPTY_LOG, [sig("volume:BTC:1", t0)], t0);
  assert.equal(added.length, 1);
  assert.equal(log.signals.length, 1);
  // Still holding a minute later: no new line, the figure brought up to date.
  ({ log, added } = nextLog(log, [sig("volume:BTC:1", t0 + MINUTE_MS, 5)], t0 + MINUTE_MS));
  assert.equal(added.length, 0);
  assert.equal(log.signals.length, 1);
  assert.equal(log.signals[0].value, 5);
  assert.equal(log.signals[0].at, t0);
  // Stopped; back within the cooldown: the same line, no sound.
  ({ log } = nextLog(log, [], t0 + 2 * MINUTE_MS));
  ({ log, added } = nextLog(log, [sig("volume:BTC:1", t0 + 3 * MINUTE_MS)], t0 + 3 * MINUTE_MS));
  assert.equal(added.length, 0);
  // Stopped longer than the cooldown: a new line.
  ({ log } = nextLog(log, [], t0 + 4 * MINUTE_MS));
  const later = t0 + 10 * MINUTE_MS;
  ({ log, added } = nextLog(log, [sig("volume:BTC:1", later)], later));
  assert.equal(added.length, 1);
  assert.equal(log.signals.length, 1, "one line per key: the newer one shown");
  assert.equal(log.signals[0].at, later);
});

test("the log: a big print once however many scans hold it; old lines go unless their condition still holds; newest first", () => {
  const t0 = 4_000 * DAY_MS;
  const print = { key: "trade:BTC:9", kind: "trade", coin: "BTC", market: "perp", base: "BTC", at: t0, value: 300_000, minutes: null, side: "buy", exact: true };
  let { log, added } = nextLog(EMPTY_LOG, [print], t0);
  assert.equal(added.length, 1);
  ({ log, added } = nextLog(log, [print], t0 + 10 * MINUTE_MS));
  assert.equal(added.length, 0);
  const holding = { ...print, key: "funding:WIF", kind: "funding", coin: "WIF", base: "WIF", value: 0.9, side: "buy" };
  ({ log } = nextLog(log, [holding], t0 + 11 * MINUTE_MS));
  assert.deepEqual(log.signals.map((s) => s.key), ["funding:WIF", "trade:BTC:9"]);
  // Two hours on: the print is gone, funding still holds and stays.
  ({ log } = nextLog(log, [{ ...holding, at: t0 + 131 * MINUTE_MS }], t0 + 131 * MINUTE_MS));
  assert.deepEqual(log.signals.map((s) => s.key), ["funding:WIF"]);
  // The most lines a log keeps.
  const many = Array.from({ length: 10 }, (_, i) => ({ ...print, key: `trade:BTC:${100 + i}`, at: t0 + i }));
  assert.equal(nextLog(EMPTY_LOG, many, t0 + 20, { most: 4 }).log.signals.length, 4);
  assert.deepEqual(nextLog(EMPTY_LOG, many, t0 + 20, { most: 2 }).log.signals.map((s) => s.key), ["trade:BTC:109", "trade:BTC:108"]);
});

test("a price alert fires when the price crosses its level its way, once; the way follows the price it was set at", () => {
  assert.equal(wayOf(110, 100), "above");
  assert.equal(wayOf(90, 100), "below");
  const above = { level: 110, way: "above" };
  assert.equal(priceCrossed(above, 109, 110), true);
  assert.equal(priceCrossed(above, 109, 112), true);
  assert.equal(priceCrossed(above, 110, 111), false, "already there: no new crossing");
  assert.equal(priceCrossed(above, 112, 109), false);
  assert.equal(priceCrossed({ level: 90, way: "below" }, 91, 89.5), true);
  assert.equal(priceCrossed(above, null, 120), false);
  const rules = [
    { id: "a", kind: "price", coin: "BTC", market: "perp", base: "BTC", level: 110, way: "above", made: 0 },
    { id: "b", kind: "price", coin: "ETH", market: "perp", base: "ETH", level: 90, way: "below", made: 0 },
    { id: "c", kind: "signal", signal: "any", coin: null, base: null, made: 0 },
  ];
  const { fired, remaining } = firePrices(rules, { BTC: 109, ETH: 95 }, { BTC: 111, ETH: 94 }, 5);
  assert.deepEqual(fired.map((f) => [f.rule, f.coin, f.value, f.detail]), [["a", "BTC", 110, "above"]]);
  assert.deepEqual(remaining.map((r) => r.id), ["b", "c"]);
});

test("a wall alert matches the book's event by market, state and its own bar; a signal alert by kind and market", () => {
  const change = { coin: "BTC", market: "perp", side: "bid", price: 99_000, size: 10, usd: 990_000, was: 120_000, state: "appear", at: 7 };
  const any = { id: "d1", kind: "density", coin: null, market: null, base: null, minUsd: 500_000, on: "both", made: 0 };
  assert.equal(densityMatches(any, change), true);
  assert.equal(densityMatches({ ...any, minUsd: 1_000_000 }, change), false, "it did not reach $1M");
  assert.equal(densityMatches({ ...any, minUsd: 100_000 }, change), false, "it held $100K+ already");
  assert.equal(densityMatches({ ...any, on: "vanish" }, change), false);
  assert.equal(densityMatches({ ...any, coin: "ETH" }, change), false);
  const fired = fireDensity([any, { ...any, id: "d2", on: "vanish" }], change, "BTC");
  assert.deepEqual(fired.map((f) => [f.rule, f.detail, f.price, f.value]), [["d1", "bid:appear", 99_000, 990_000]]);
  const gone = { ...change, state: "vanish", usd: 0, was: 990_000 };
  assert.equal(densityMatches(any, gone), true);
  assert.equal(fireDensity([any], gone, "BTC")[0].value, 990_000);
  const signal = { key: "move:ETH:5", kind: "move", coin: "ETH", market: "perp", base: "ETH", at: 9, value: 2.4, minutes: 5, side: "buy", exact: true };
  const rule = { id: "s1", kind: "signal", signal: "move", coin: null, base: null, made: 0 };
  assert.equal(signalMatches(rule, signal), true);
  assert.equal(signalMatches({ ...rule, signal: "volume" }, signal), false);
  assert.equal(signalMatches({ ...rule, coin: "BTC" }, signal), false);
  assert.deepEqual(fireSignal([rule], signal).map((f) => [f.rule, f.coin, f.detail, f.value]), [["s1", "ETH", "move:5:buy", 2.4]]);
});

test("the fired log: newest first, each once, at most the cap", () => {
  const f = (id, at) => ({ id, rule: "r", kind: "price", coin: "BTC", market: "perp", base: "BTC", at, value: 1, detail: "above", price: null });
  const log = logFired([f("a", 1)], [f("b", 3), f("c", 2), f("a", 1)]);
  assert.deepEqual(log.map((x) => x.id), ["b", "c", "a"]);
  assert.equal(logFired(log, [f("d", 4)], 2).length, 2);
});
