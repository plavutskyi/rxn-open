import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { parseNotes } from "./classes.ts";
import { LOGOS } from "./logos.ts";
import { classCounts, groupRows, lineCount, listLines, otherCount, pickRows, rowsOf, searchRows, shownRow } from "./markets.ts";
import { logoOf, monogramOf, nameOf, nameWords, titleOf, venueOf } from "./names.ts";
import { countedRows, NO_FLOORS, screenRowsOf, summaryOf } from "../screener/screen.ts";
import { MarketHistory } from "../screener/history.ts";
import { NO_LISTINGS } from "../screener/listings.ts";

const asset = (coin, maxLeverage = 10) => ({ coin, szDecimals: 2, maxLeverage, onlyIsolated: false });
const day = (markPx, dayNtlVlm, openInterest = 1_000) => ({ markPx, midPx: null, prevDayPx: markPx, dayNtlVlm, openInterest, funding: 0.00001, oraclePx: markPx });

// What the venue said on 3.11: the deployers' display names are the tickers again.
const NOTES = parseNotes([
  ["xyz:NVDA", { category: "stocks", displayName: "NVDA", keywords: ["nvidia", "semis"] }],
  ["xyz:CL", { category: "commodities", displayName: "WTIOIL", keywords: ["crude", "cl"] }],
  ["xyz:BRENTOIL", { category: "commodities", displayName: "BRENTOIL", keywords: ["brent", "bz"] }],
  ["xyz:GOLD", { category: "commodities", displayName: "GOLD", keywords: ["xau", "bullion"] }],
  ["xyz:SP500", { category: "indices", displayName: "S&P500", keywords: ["spx", "es"] }],
  ["xyz:XYZ100", { category: "indices", displayName: "XYZ100", keywords: ["nasdaq", "qqq"] }],
  ["xyz:SKHX", { category: "stocks", displayName: "SKHYNIX", keywords: ["000660", "memory"] }],
  ["xyz:ANT", { category: "preipo", displayName: "ANT", keywords: ["anthropic", "claude"] }],
  ["io:ANTH", { category: "preipo", displayName: "ANT", keywords: ["anthropic"] }],
  ["para:ANTH", { category: "preipo", displayName: "ANT", keywords: ["claude", "anthropic"] }],
  ["xyz:PURRDAT", { category: "stocks", displayName: "PURRDAT", keywords: ["purr"] }],
]);
const ASSETS = ["BTC", "xyz:NVDA", "io:NVDA", "xyz:CL", "xyz:BRENTOIL", "xyz:GOLD", "xyz:SP500", "xyz:XYZ100", "xyz:SKHX", "xyz:ANT", "io:ANTH", "para:ANTH", "xyz:PURRDAT"].map((c) => asset(c));
const CTX = {
  BTC: day(77_000, 2_400_000_000),
  "xyz:NVDA": day(204.68, 105_000_000),
  "io:NVDA": day(204.69, 2_000_000),
  "xyz:CL": day(96.5, 460_000_000),
  "xyz:BRENTOIL": day(104.8, 430_000_000),
  "xyz:GOLD": day(3951, 260_000_000),
  "xyz:SP500": day(7548, 300_000_000),
  "xyz:XYZ100": day(28_126, 414_000_000),
  "xyz:SKHX": day(1054, 352_000_000),
  "xyz:ANT": day(106.4, 9_900_000),
  "io:ANTH": day(1740.5, 26_000_000),
  "para:ANTH": day(106.7, 21_000),
  "xyz:PURRDAT": day(9.8, 50_000),
};
const ROWS = rowsOf(ASSETS, CTX, {}, NOTES);
const row = (coin) => ROWS.find((r) => r.coin === coin);
const coins = (rows) => rows.map((r) => r.coin);

test("a HIP-3 market reads by the name a person knows; the ticker the venue knows stays the row's", () => {
  assert.equal(row("xyz:NVDA").name, "NVIDIA");
  assert.equal(row("xyz:CL").name, "Crude oil (WTI)");
  assert.equal(row("xyz:BRENTOIL").name, "Crude oil (Brent)");
  assert.equal(row("xyz:GOLD").name, "Gold");
  assert.equal(row("xyz:SP500").name, "S&P 500");
  assert.equal(row("xyz:XYZ100").name, "Nasdaq 100");
  assert.equal(row("xyz:SKHX").name, "SK hynix");
  // Anthropic in two units (EntropyIO's 1,740 beside 106): two lines, never two of one name — the busiest unit keeps it,
  // the other says its venue beside it (here, without the venues' names, its dex's code; `lines.ts` `twinsOf`).
  assert.equal(row("io:ANTH").name, "Anthropic");
  for (const c of ["xyz:ANT", "para:ANTH"]) assert.equal(row(c).name, "Anthropic · xyz");
  assert.deepEqual([row("xyz:NVDA").coin, row("xyz:NVDA").symbol, row("xyz:CL").symbol], ["xyz:NVDA", "NVDA", "CL"], "the venue's coin and symbol are untouched");
});

test("Hyperliquid's own perps keep their tickers; a symbol without a sure name stands as it is", () => {
  assert.deepEqual([row("BTC").name, row("BTC").named, row("BTC").group], ["BTC", false, null]);
  assert.deepEqual([row("xyz:PURRDAT").name, row("xyz:PURRDAT").named], ["PURRDAT", false]);
  assert.equal(row("xyz:PURRDAT").group, "stocks:#PURRDAT", "an unnamed HIP-3 symbol still groups by itself");
  assert.equal(nameOf("BTC"), null);
  assert.equal(nameOf("flx:BTC"), "Bitcoin", "a dex's own coin by its name");
});

test("the same market on several venues is one line; it shows and opens the busiest venue, or the open one, and stands where that row stands", () => {
  const lines = groupRows([...ROWS].sort((a, b) => b.volume - a.volume));
  // Anthropic before it listed, as the venue said it on 3.11: three pre-IPO contracts, but EntropyIO's counts a unit of
  // its own (1,740 beside 106) — a line apart, never one line whose price and venues read in two units.
  const anthropic = lines.filter((g) => g.lead.name.startsWith("Anthropic"));
  assert.deepEqual(anthropic.map((g) => coins(g.venues)), [["io:ANTH"], ["xyz:ANT", "para:ANTH"]]);
  assert.deepEqual(anthropic.map((g) => g.lead.name), ["Anthropic", "Anthropic · xyz"], "two lines a person tells apart");
  // Ordered by funding or a move, the thin venue may stand first: the line keeps its place but shows the busiest.
  const thinFirst = groupRows([row("para:ANTH"), row("xyz:ANT")]);
  assert.equal(thinFirst.length, 1);
  assert.equal(thinFirst[0].lead.coin, "para:ANTH");
  assert.equal(shownRow(thinFirst[0], "BTC").coin, "xyz:ANT");
  assert.equal(shownRow(thinFirst[0], "para:ANTH").coin, "para:ANTH", "the venue open now stays shown");
  // Sorted by volume, the smallest first: a line stands where the row it shows stands (trade.xyz's, not Paragon's), so the column reads in order.
  const ascending = [...ROWS].filter((r) => r.cls === "preipo" || r.coin === "xyz:PURRDAT").sort((a, b) => a.volume - b.volume);
  const drawn = listLines(ascending, "BTC");
  assert.deepEqual(drawn.map((g) => g.shown.coin), ["xyz:PURRDAT", "xyz:ANT", "io:ANTH"]);
  assert.deepEqual(drawn.map((g) => g.shown.volume), [...drawn.map((g) => g.shown.volume)].sort((a, b) => a - b));
  // Two dexes listing one symbol RXN has no name for are one line too.
  const purr = rowsOf([asset("xyz:PURRDAT"), asset("io:PURRDAT")], { "xyz:PURRDAT": day(10.8, 500_000), "io:PURRDAT": day(10.8, 20_000) }, {}, parseNotes([["xyz:PURRDAT", { category: "stocks" }], ["io:PURRDAT", { category: "stocks" }]]));
  assert.equal(groupRows(purr).length, 1);
  const nvidia = lines.find((g) => g.lead.name === "NVIDIA");
  assert.deepEqual(coins(nvidia.venues), ["xyz:NVDA", "io:NVDA"]);
  assert.equal(lines.length, ROWS.length - 2, "NVDA ×2 and trade.xyz's and Paragon's ANT make two lines of four rows; EntropyIO's unit its own");
  assert.equal(lineCount(ROWS), ROWS.length - 2);
  // Two names in one class never join: WTI and Brent are two lines.
  assert.notEqual(row("xyz:CL").group, row("xyz:BRENTOIL").group);
});

test("the classes count lines, not rows: a market on three venues counts once", () => {
  assert.equal(summaryOf(ROWS).markets, ROWS.length - 2, "the Markets tile counts lines too");
  assert.equal(summaryOf(ROWS).beyondCrypto, ROWS.length - 3);
  assert.deepEqual(new Map(classCounts(ROWS)).get("preipo"), 2, "Anthropic in trade.xyz's unit and in EntropyIO's");
  assert.deepEqual(new Map(classCounts(ROWS)).get("stocks"), 3, "NVIDIA (two venues), SK hynix, PURRDAT");
});

test("a search finds a market by its ticker and by its name", () => {
  assert.deepEqual(coins(searchRows(ROWS, "nvidia", NOTES)), ["xyz:NVDA", "io:NVDA"], "io:NVDA has no notes at all");
  assert.deepEqual(coins(searchRows(ROWS, "nvda", NOTES)), ["xyz:NVDA", "io:NVDA"]);
  assert.deepEqual(coins(searchRows(ROWS, "gold", NOTES)), ["xyz:GOLD"]);
  assert.deepEqual(coins(searchRows(ROWS, "oil", NOTES)), ["xyz:CL", "xyz:BRENTOIL"], "both crude oils, by volume");
  assert.deepEqual(coins(searchRows(ROWS, "anthropic", NOTES)), ["io:ANTH", "xyz:ANT", "para:ANTH"]);
  assert.deepEqual(coins(searchRows(ROWS, "s&p", NOTES)).slice(0, 1), ["xyz:SP500"]);
  assert.deepEqual(coins(searchRows(ROWS, "nasdaq", NOTES)), ["xyz:XYZ100"]);
  assert.ok(nameWords("xyz:CL").includes("oil"));
});

test("the chips count what the open view, floors and search keep, whatever class is picked", () => {
  const { rows } = screenRowsOf(ROWS, CTX, new MarketHistory(), NO_LISTINGS, Date.now());
  const all = countedRows(rows, { view: "volume", floors: NO_FLOORS, query: "", favourites: new Set(), notes: NOTES });
  assert.equal(all.length, ROWS.length);
  // Movers keeps markets with $1M+ traded: PURRDAT and para:ANTH drop out; Anthropic counts once a unit (io; xyz).
  const movers = countedRows(rows, { view: "movers", floors: NO_FLOORS, query: "", favourites: new Set(), notes: NOTES });
  assert.equal(new Map(classCounts(movers)).get("stocks"), 2);
  assert.equal(new Map(classCounts(movers)).get("preipo"), 2);
  const found = countedRows(rows, { view: "volume", floors: NO_FLOORS, query: "oil", favourites: new Set(), notes: NOTES });
  assert.deepEqual(classCounts(found), [["commodities", 2]]);
  const floors = countedRows(rows, { view: "volume", floors: { ...NO_FLOORS, volume: 100_000_000 }, query: "", favourites: new Set(), notes: NOTES });
  assert.equal(new Map(classCounts(floors)).get("preipo"), undefined, "no pre-IPO market trades $100M");
});

test("a venue reads by its full name, with its short name where two share one", () => {
  const dexes = [
    { name: "xyz", fullName: "XYZ" },
    { name: "km", fullName: "Markets by Kinetiq" },
    { name: "mkts", fullName: "Markets By Kinetiq" },
  ];
  assert.equal(venueOf("xyz", dexes), "XYZ");
  assert.equal(venueOf("km", dexes), "Markets by Kinetiq (km)");
  assert.equal(venueOf("", dexes), "Hyperliquid");
  assert.equal(venueOf("new", dexes), "new", "a dex not read yet by its short name");
});

test("a logo is the venue's own picture, kept in public/coins — or the same market's from another venue — never made up", () => {
  const dir = fileURLToPath(new URL("../../public/coins/", import.meta.url));
  const files = new Set(readdirSync(dir));
  assert.equal(files.size, LOGOS.size, "one file per listed logo");
  for (const coin of LOGOS) assert.ok(files.has(`${coin.toLowerCase().replace(":", "-")}.webp`), coin);
  assert.equal(logoOf("BTC"), LOGOS.has("BTC") ? "/coins/btc.webp" : null);
  // A market the venue shows no picture for borrows the same name's; a name nobody pictures has none.
  // io:NVDA has no picture of its own on the venue: it takes NVIDIA's from another venue.
  assert.match(logoOf("io:NVDA"), /^\/coins\/[a-z]+-nvda\.webp$/);
  assert.equal(logoOf("zzz:NOTHING"), null);
  for (const coin of LOGOS) assert.ok(existsSync(`${dir}${coin.toLowerCase().replace(":", "-")}.webp`));
});

test("the HIP-3 markets a logo or the venue's own list names beyond doubt read by their names", () => {
  // The venue's logo is the company's own mark: SpaceX's swoosh, Jio's, Strategy's orange STRC.
  assert.equal(nameOf("xyz:SPCX"), "SpaceX");
  assert.equal(nameOf("xyz:JIO"), "Jio Platforms");
  assert.equal(nameOf("xyz:STRC"), "Strategy Stretch preferred");
  // EntropyIO's pre-IPO list.
  assert.deepEqual(["io:DBRK", "io:STRP", "io:RVLT", "io:MSTL", "io:CRBS"].map(nameOf), ["Databricks", "Stripe", "Revolut", "Mistral AI", "Cerebras"]);
  // Ventuals' sector baskets by their coins: the plain word on another dex is no name RXN gives.
  assert.deepEqual(["vntl:BIOTECH", "vntl:DEFENSE", "vntl:ENERGY", "vntl:INFOTECH", "vntl:NUCLEAR", "vntl:ROBOT", "vntl:SEMIS"].map(nameOf), ["Biotech index", "Defence index", "Energy index", "Tech index", "Nuclear index", "Robotics index", "Semiconductor index"]);
  assert.equal(nameOf("xyz:ENERGY"), null);
  // The few no logo and no list name beyond doubt stand by their tickers, never a guess.
  // SK hynix's receipts are a name of their own, never the share's line (the chips under a market name both, 9.11).
  assert.equal(nameOf("xyz:SKHY"), "SK hynix ADR");
  assert.notEqual(titleOf("xyz:SKHY", "stocks").group, titleOf("xyz:SKHX", "stocks").group);
  for (const coin of ["xyz:PURRDAT", "io:PLNT"]) assert.equal(nameOf(coin), null, coin);
  // The US listings Nasdaq Trader's directory names under these tickers, the venue's words matching.
  assert.deepEqual(
    ["xyz:PANW", "xyz:QNT", "xyz:SHAZ", "xyz:BOT", "xyz:DRAM", "io:DRAM", "xyz:LYTE", "xyz:NCLD", "xyz:SNXX", "xyz:MUU"].map(nameOf),
    ["Palo Alto Networks", "Quantinuum", "SharonAI", "RoboStrategy", "Memory ETF", "Memory ETF", "Photonics & Optics ETF", "Neocloud ETF", "SanDisk 2× ETF", "Micron 2× ETF"],
  );
  // A name that is one thing on two venues groups them; the same name in two classes stays two lines.
  assert.equal(titleOf("io:SPCX", "stocks").group, titleOf("xyz:SPCX", "stocks").group);
  assert.notEqual(titleOf("vntl:SPACEX", "preipo").group, titleOf("xyz:SPCX", "stocks").group);
});

test("every market has a mark: the venue's logo, the same market's from another venue, or its ticker's letters", () => {
  // An unnamed symbol on two dexes is one line, and shares the one dex's picture.
  assert.equal(logoOf("io:DRAM"), "/coins/xyz-dram.webp");
  assert.ok(["/coins/xyz-spcx.webp", "/coins/vntl-spacex.webp"].includes(logoOf("io:SPCX")), "SpaceX's, from a venue that shows it");
  assert.equal(logoOf("io:CRBS"), logoOf("xyz:CBRS"), "Cerebras's, wherever a venue shows it");
  // A symbol on Hyperliquid's own list lends nothing to a HIP-3 market that only shares its letters.
  assert.equal(logoOf("zzz:BTC"), null);
  assert.equal(logoOf("para:TTWO"), null);
  assert.deepEqual(["para:TTWO", "para:10Y", "para:2Y", "mkts:BVIV", "kPEPE", "xyz:X"].map(monogramOf), ["TT", "10", "2Y", "BV", "KP", "X"]);
});

test("«Other» holds the lines no class names, so the chips add up to All", () => {
  // mkts:ZZZ: its deployer files it under no class, and RXN files it under none. mkts:BVIV, unfiled too, is an index.
  const rows = rowsOf([...ASSETS, asset("mkts:ZZZ"), asset("mkts:BVIV")], { ...CTX, "mkts:ZZZ": day(41.1, 99_727), "mkts:BVIV": day(41.1, 99_727) }, {}, NOTES);
  assert.equal(otherCount(rows), 1);
  assert.equal(classCounts(rows).reduce((n, [, c]) => n + c, 0) + otherCount(rows), lineCount(rows), "every line under one chip");
  assert.deepEqual(coins(pickRows(rows, "other", new Set())), ["mkts:ZZZ"]);
  assert.deepEqual(coins(pickRows(rows, "indices", new Set())).includes("mkts:BVIV"), true);
  assert.equal(summaryOf(rows).beyondCrypto, lineCount(rows) - new Map(classCounts(rows)).get("crypto"), "Beyond crypto is All less Crypto");
  assert.equal(otherCount(ROWS), 0, "no chip where every market has a class");
});
