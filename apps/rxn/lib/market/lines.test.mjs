import { test } from "node:test";
import assert from "node:assert/strict";

import { classOf, isListed, parseNotes, preIpoOf } from "./classes.ts";
import { companyWords, lineKeysOf, plainWord, SAME_UNIT, twinName, twinsOf } from "./lines.ts";
import { groupRows, rowsOf, shownRow } from "./markets.ts";
import { linesOf, marketsOf, otherVenuesOf, shownOf, twinsOfMarkets } from "../markets/data.ts";
import { listPage, marketPage } from "../markets/pages.ts";

const asset = (coin) => ({ coin, szDecimals: 2, maxLeverage: 10, onlyIsolated: false });
const day = (markPx, dayNtlVlm) => ({ markPx, midPx: markPx, prevDayPx: markPx * 0.98, dayNtlVlm, openInterest: 1_000, funding: 0.00001, oraclePx: markPx });
const snap = (coins, ctx) => ({ assets: coins.map(asset), ctx });
const coins = (rows) => rows.map((r) => r.coin);

test("a word names a company only where it is some market's name: «anthropic», «openai» do; «claude», «ai», «semis» never", () => {
  const words = companyWords([
    { coin: "xyz:ANT", cls: "stocks", displayName: "ANT", keywords: ["anthropic", "claude"] },
    { coin: "io:ANTH", cls: "preipo", displayName: "ANT", keywords: ["anthropic"] },
    { coin: "xyz:NVDA", cls: "stocks", displayName: "NVDA", keywords: ["nvidia", "semis", "ai"] },
    { coin: "xyz:PLTR", cls: "stocks", displayName: "PLTR", keywords: ["palantir", "ai"] },
    { coin: "xyz:GOLD", cls: "commodities", displayName: "GOLD", keywords: ["gold"] },
    { coin: "BTC", cls: "crypto", displayName: null, keywords: [] },
  ]);
  assert.deepEqual([...words.get("xyz:ANT")].sort(), ["ant", "anthropic"]);
  assert.deepEqual([...words.get("io:ANTH")].sort(), ["ant", "anthropic"]);
  assert.deepEqual([...words.get("xyz:NVDA")].sort(), ["nvda", "nvidia"], "a trade's or a sector's word is no company's name");
  // A market RXN names is known by its name alone: Microsoft's word for OpenAI makes it no OpenAI.
  const partner = companyWords([
    { coin: "xyz:MSFT", cls: "stocks", displayName: "MSFT", keywords: ["microsoft", "openai"] },
    { coin: "io:OAI", cls: "preipo", displayName: "OPENAI", keywords: ["openai"] },
  ]);
  assert.deepEqual([...partner.get("xyz:MSFT")].sort(), ["microsoft", "msft"]);
  assert.equal(words.has("xyz:GOLD"), false, "only companies: stocks and pre-IPO");
  assert.equal(words.has("BTC"), false, "Hyperliquid's own perps stand alone");
  // A word one venue gives two of its markets is neither one's name.
  const shared = companyWords([
    { coin: "xyz:AAA", cls: "stocks", displayName: "ACME", keywords: [] },
    { coin: "xyz:BBB", cls: "stocks", displayName: "BBB", keywords: ["acme"] },
    { coin: "io:CCC", cls: "preipo", displayName: "CCC", keywords: ["acme"] },
  ]);
  assert.equal([...(shared.get("io:CCC") ?? [])].includes("acme"), false);
  assert.equal(plainWord("Anthropic, PBC"), "anthropicpbc");
  assert.equal(plainWord("OPENAI"), "openai");
});

// The next IPO under a ticker RXN has no name for: OpenAI lists, trade.xyz files `OPAI` under stocks with the keyword its
// deployer gave EntropyIO's contract too. RXN's names know `OAI`, never `OPAI`.
const IPO_NOTES = parseNotes([
  ["io:OAI", { category: "preipo", displayName: "OPENAI", keywords: ["openai"] }],
  ["xyz:OPAI", { category: "stocks", displayName: "OPAI", keywords: ["openai", "ai"] }],
  ["xyz:PLTR", { category: "stocks", displayName: "PLTR", keywords: ["palantir", "ai"] }],
  ["io:STRP", { category: "preipo", displayName: "STRIPE", keywords: ["stripe"] }],
]);

test("the next IPO under another ticker: the venue's keyword knows the company — EntropyIO's contract stands in the share's line, in its own unit", () => {
  assert.equal(isListed("io:OAI", IPO_NOTES), true, "«openai» on the share and on the contract");
  assert.deepEqual([classOf("io:OAI", IPO_NOTES), preIpoOf("io:OAI", IPO_NOTES)], ["stocks", true]);
  assert.deepEqual([classOf("io:STRP", IPO_NOTES), isListed("io:STRP", IPO_NOTES)], ["preipo", false], "Stripe no one lists yet");
  assert.equal(classOf("xyz:PLTR", IPO_NOTES), "stocks");
  // A listed company's word for one it deals with lists no one: OpenAI stays pre-IPO beside Microsoft's «openai».
  const partner = parseNotes([["io:OAI", { category: "preipo", displayName: "OPENAI", keywords: ["openai"] }], ["xyz:MSFT", { category: "stocks", displayName: "MSFT", keywords: ["microsoft", "openai"] }]]);
  assert.deepEqual([classOf("io:OAI", partner), isListed("io:OAI", partner)], ["preipo", false]);
  // The terminal's screener: one line, the share shown; Palantir's «ai» joins nothing.
  const rows = rowsOf([asset("io:OAI"), asset("xyz:OPAI"), asset("xyz:PLTR"), asset("io:STRP")], { "io:OAI": day(902, 30_000_000), "xyz:OPAI": day(41.2, 8_000_000), "xyz:PLTR": day(40.5, 90_000_000), "io:STRP": day(55, 1_000_000) }, {}, IPO_NOTES);
  const lines = groupRows(rows);
  const openai = lines.find((g) => g.venues.some((v) => v.coin === "io:OAI"));
  assert.deepEqual(coins(openai.venues), ["xyz:OPAI", "io:OAI"], "the share first, the contract in its own unit last");
  assert.equal(shownRow(openai, "BTC").coin, "xyz:OPAI");
  assert.equal(lines.find((g) => g.lead.coin === "xyz:PLTR").venues.length, 1, "a sector's word joins no two companies");
  assert.equal(lines.length, 3);
  // rxn.gg/markets: the same one line among the stocks, at the share's price; the contract's page names the share's venue.
  const markets = [...marketsOf("io", "EntropyIO", snap(["io:OAI", "io:STRP"], { "io:OAI": day(902, 30_000_000), "io:STRP": day(55, 1_000_000) }), IPO_NOTES), ...marketsOf("xyz", "XYZ", snap(["xyz:OPAI", "xyz:PLTR"], { "xyz:OPAI": day(41.2, 8_000_000), "xyz:PLTR": day(40.5, 90_000_000) }), IPO_NOTES)];
  const line = linesOf(markets).find((l) => l.venues.some((v) => v.coin === "io:OAI"));
  assert.deepEqual(coins(line.venues), ["xyz:OPAI", "io:OAI"]);
  assert.equal(shownOf(line).price, 41.2);
  const oai = markets.find((m) => m.coin === "io:OAI");
  assert.deepEqual([oai.cls, oai.preipo, oai.listed], ["stocks", true, true], "«before it lists» no longer stands");
  assert.deepEqual(coins(otherVenuesOf(oai, markets)), ["xyz:OPAI"]);
  // The list's line reads by the name the contract had: RXN has none for `OPAI` yet.
  assert.match(listPage(markets, null), /<b>OpenAI<\/b><span>OPAI-USD · 2 venues<\/span>/);
});

test("pre-IPO moved to stocks without its unit: the venue files EntropyIO's Anthropic under stocks at 1,540 — a line of its own, never the share's price", () => {
  const notes = parseNotes([
    ["xyz:ANT", { category: "stocks", displayName: "ANT", keywords: ["anthropic", "claude"] }],
    ["para:ANTH", { category: "stocks", displayName: "ANTH", keywords: ["anthropic"] }],
    ["io:ANTH", { category: "stocks", displayName: "ANT", keywords: ["anthropic"] }],
  ]);
  assert.equal(preIpoOf("io:ANTH", notes), false, "the venue no longer says pre-IPO: nothing marks its unit but its price");
  const ctx = { "xyz:ANT": day(87.1, 9_000_000), "para:ANTH": day(86.9, 40_000), "io:ANTH": day(1540, 26_000_000) };
  const lines = groupRows(rowsOf([asset("io:ANTH"), asset("xyz:ANT"), asset("para:ANTH")], ctx, {}, notes));
  assert.deepEqual(lines.map((g) => coins(g.venues)), [["io:ANTH"], ["xyz:ANT", "para:ANTH"]], "1,540 against 87: two units, two lines");
  const markets = [...marketsOf("xyz", "XYZ", snap(["xyz:ANT"], { "xyz:ANT": ctx["xyz:ANT"] }), notes), ...marketsOf("para", "Paragon", snap(["para:ANTH"], { "para:ANTH": ctx["para:ANTH"] }), notes), ...marketsOf("io", "EntropyIO", snap(["io:ANTH"], { "io:ANTH": ctx["io:ANTH"] }), notes)];
  const share = linesOf(markets).find((l) => l.venues.some((v) => v.coin === "xyz:ANT"));
  assert.deepEqual(coins(share.venues), ["xyz:ANT", "para:ANTH"]);
  assert.equal(shownOf(share).price, 87.1, "the share's line shows a share's price");
  assert.deepEqual(coins(otherVenuesOf(markets.find((m) => m.coin === "io:ANTH"), markets)), [], "its page lists no venue of another unit");
  // While the venue still files it pre-IPO, its unit is known and said: it stays one of the line's venues, whatever its price.
  const filed = parseNotes([...Object.entries(notes).map(([c, n]) => [c, c === "io:ANTH" ? { ...n, category: "preipo" } : n])]);
  assert.deepEqual(groupRows(rowsOf([asset("io:ANTH"), asset("xyz:ANT"), asset("para:ANTH")], ctx, {}, filed)).map((g) => coins(g.venues)), [["xyz:ANT", "para:ANTH", "io:ANTH"]]);
});

test("one unit is within twice over: 2× stays one line, a hair past it is two; a market with no price is no evidence", () => {
  const item = (coin, price, volume) => ({ coin, cls: "stocks", price, volume });
  assert.equal(SAME_UNIT, 2);
  const two = lineKeysOf([item("xyz:NVDA", 100, 9), item("io:NVDA", 200, 1)]);
  assert.equal(two.get("xyz:NVDA"), two.get("io:NVDA"));
  const past = lineKeysOf([item("xyz:NVDA", 100, 9), item("io:NVDA", 201, 1)]);
  assert.notEqual(past.get("xyz:NVDA"), past.get("io:NVDA"));
  assert.equal(past.get("xyz:NVDA"), "stocks:NVIDIA", "the busiest unit keeps the line");
  const unread = lineKeysOf([item("xyz:NVDA", 100, 9), item("io:NVDA", null, 1)]);
  assert.equal(unread.get("xyz:NVDA"), unread.get("io:NVDA"));
  assert.equal(lineKeysOf([{ coin: "BTC", cls: "crypto", price: 77_000, volume: 1 }]).get("BTC"), null, "Hyperliquid's own perps stand alone");
});

/**
 * One thing in two units, as Hyperliquid listed it on 22.11: the S&P 500 at 7,000 on XYZ and Felix and at 760 on Markets
 * by Kinetiq (`km`, `mkts` — one venue's two dexes), the Nasdaq 100 the same, Tencent and Xiaomi each in two units on
 * EntropyIO and Kinetiq. The prices are an illustration around those of the day.
 */
const TWIN_NOTES = parseNotes([
  ["xyz:SP500", { category: "indices", displayName: "S&P500" }],
  ["flx:USA500", { category: "indices" }],
  ["km:US500", { category: "indices" }],
  ["mkts:US500", { category: "indices" }],
  ["xyz:XYZ100", { category: "indices", displayName: "XYZ100" }],
  ["km:USTECH", { category: "indices" }],
  ["io:TCNT", { category: "stocks", displayName: "TCNT" }],
  ["km:TENCENT", { category: "stocks" }],
  ["mkts:TENCENT", { category: "stocks" }],
  ["io:XIAOMI", { category: "stocks", displayName: "XIAOMI" }],
  ["mkts:XIAOMI", { category: "stocks" }],
]);
const TWIN_CTX = {
  "xyz:SP500": day(7012, 400_000_000),
  "flx:USA500": day(7006, 20_000_000),
  "km:US500": day(760.4, 3_000_000),
  "mkts:US500": day(760.9, 900_000),
  "xyz:XYZ100": day(25_410, 300_000_000),
  "km:USTECH": day(621.5, 2_000_000),
  "io:TCNT": day(77.2, 1_500_000),
  "km:TENCENT": day(612, 700_000),
  "mkts:TENCENT": day(611.5, 300_000),
  "io:XIAOMI": day(48.3, 900_000),
  "mkts:XIAOMI": day(6.1, 200_000),
};
const TWIN_DEXES = [
  { name: "xyz", fullName: "XYZ" },
  { name: "flx", fullName: "Felix Exchange" },
  { name: "km", fullName: "Markets by Kinetiq" },
  { name: "mkts", fullName: "Markets by Kinetiq" },
  { name: "io", fullName: "EntropyIO" },
];
const venueName = (dex) => TWIN_DEXES.find((d) => d.name === dex)?.fullName ?? (dex || "Hyperliquid");
const twinMarkets = () => TWIN_DEXES.flatMap(({ name, fullName }) => {
  const own = Object.keys(TWIN_CTX).filter((c) => c.startsWith(`${name}:`));
  return marketsOf(name, fullName, snap(own, Object.fromEntries(own.map((c) => [c, TWIN_CTX[c]]))), TWIN_NOTES);
});

test("one thing in two units is two lines, never two of one name: the busiest unit keeps the name, the other says its venue beside it — in the terminal's lists", () => {
  const rows = rowsOf(Object.keys(TWIN_CTX).map(asset), TWIN_CTX, {}, TWIN_NOTES, venueName);
  const lines = groupRows(rows);
  const names = lines.map((g) => g.venues[0].name);
  assert.equal(new Set(names).size, names.length, `every line its own name: ${names.join(" | ")}`);
  const nameOf = (coin) => rows.find((r) => r.coin === coin).name;
  assert.deepEqual(["xyz:SP500", "flx:USA500", "km:US500", "mkts:US500"].map(nameOf), ["S&P 500", "S&P 500", "S&P 500 · Markets by Kinetiq", "S&P 500 · Markets by Kinetiq"], "7,000 and 760: two lines, each venue of a line under its line's name");
  assert.deepEqual(["xyz:XYZ100", "km:USTECH"].map(nameOf), ["Nasdaq 100", "Nasdaq 100 · Markets by Kinetiq"]);
  assert.deepEqual(["io:TCNT", "km:TENCENT", "mkts:TENCENT"].map(nameOf), ["Tencent", "Tencent · Markets by Kinetiq", "Tencent · Markets by Kinetiq"]);
  assert.deepEqual(["io:XIAOMI", "mkts:XIAOMI"].map(nameOf), ["Xiaomi", "Xiaomi · Markets by Kinetiq"]);
  // The lines themselves are as before: the name is only what a person reads.
  assert.deepEqual(lines.filter((g) => g.venues.length > 1).map((g) => coins(g.venues)), [["xyz:SP500", "flx:USA500"], ["km:US500", "mkts:US500"], ["km:TENCENT", "mkts:TENCENT"]]);
  // A market alone in its name says nothing more; without the venues' names, a dex's code.
  assert.equal(rowsOf([asset("xyz:NVDA")], { "xyz:NVDA": day(205, 1) }, {}, {}).find((r) => r.coin === "xyz:NVDA").name, "NVIDIA");
  assert.equal(rowsOf(Object.keys(TWIN_CTX).map(asset), TWIN_CTX, {}, TWIN_NOTES).find((r) => r.coin === "mkts:XIAOMI").name, "Xiaomi · mkts");
});

test("rxn.gg/markets says the same: no two rows of one name, a twin's page and its chips read as its line does", () => {
  const markets = twinMarkets();
  const html = listPage(markets, null);
  const shown = [...html.matchAll(/<span class="nt"><b>([^<]+)<\/b>/g)].map((m) => m[1]);
  assert.equal(new Set(shown).size, shown.length, `every row its own name: ${shown.join(" | ")}`);
  for (const name of ["S&amp;P 500", "S&amp;P 500 · Markets by Kinetiq", "Nasdaq 100", "Nasdaq 100 · Markets by Kinetiq", "Tencent", "Tencent · Markets by Kinetiq", "Xiaomi", "Xiaomi · Markets by Kinetiq"]) assert.ok(shown.includes(name), name);
  // A market's page: its heading as its line reads, and the chips of others of its dex read as theirs.
  const twins = twinsOfMarkets(markets);
  const page = (coin, related) => marketPage({ market: markets.find((m) => m.coin === coin), line: [], weekend: null, related: related.map((c) => markets.find((m) => m.coin === c)), twins, api: "https://api.hyperliquid.xyz/info" });
  assert.match(page("km:US500", ["km:USTECH"]), /<h1 class="mk-name long">[^]*?S&amp;P 500 · Markets by Kinetiq<span class="mk-full">US500-USD<\/span><\/h1>/);
  assert.match(page("km:US500", ["km:USTECH"]), /<b>Nasdaq 100 · Markets by Kinetiq<\/b>/);
  assert.match(page("xyz:SP500", ["xyz:XYZ100"]), /S&amp;P 500<span class="mk-full">SP500-USD<\/span><\/h1>[^]*<b>Nasdaq 100<\/b>/);
});

test("a twin says what is its own: its venue; its ticker where another line of the name shows that venue too; its coin as the last word", () => {
  const line = (key, venue, ticker, coin, volume, name = "S&P 500") => ({ key, name, venue, ticker, coin, volume });
  // One venue listing the index in both units (two of Kinetiq's dexes): the venue tells them apart from neither — the ticker does.
  const same = twinsOf([line("indices:S&P 500", "Markets by Kinetiq", "USA500", "km:USA500", 9), line("indices:S&P 500~km:US500", "Markets by Kinetiq", "US500", "km:US500", 1)]);
  assert.deepEqual([...same], [["indices:S&P 500~km:US500", "US500"]]);
  assert.equal(twinName("S&P 500", same.get("indices:S&P 500~km:US500")), "S&P 500 · US500");
  // Two dexes of one venue, one ticker, two units: neither the venue nor the ticker alone, nor both — the coin.
  // Hyperliquid names the two «Markets by Kinetiq» and «Markets By Kinetiq»: one name to a person, never a mark by a capital.
  const xiaomi = twinsOf([line("stocks:Xiaomi", "EntropyIO", "XIAOMI", "io:XIAOMI", 9, "Xiaomi"), line("stocks:Xiaomi~km:XIAOMI", "Markets by Kinetiq", "XIAOMI", "km:XIAOMI", 2, "Xiaomi"), line("stocks:Xiaomi~mkts:XIAOMI", "Markets By Kinetiq", "XIAOMI", "mkts:XIAOMI", 1, "Xiaomi")]);
  assert.deepEqual([xiaomi.get("stocks:Xiaomi~km:XIAOMI"), xiaomi.get("stocks:Xiaomi~mkts:XIAOMI")], ["km:XIAOMI", "mkts:XIAOMI"]);
  // The line that holds the name's own key keeps the name, however busy its twin; one name in two classes, the busier.
  const split = twinsOf([line("indices:S&P 500~km:US500", "Markets by Kinetiq", "US500", "km:US500", 900), line("indices:S&P 500", "XYZ", "SP500", "xyz:SP500", 1)]);
  assert.deepEqual([...split], [["indices:S&P 500~km:US500", "Markets by Kinetiq"]]);
  const classes = twinsOf([line("stocks:Cerebras", "XYZ", "CBRS", "xyz:CBRS", 5, "Cerebras"), line("preipo:Cerebras", "EntropyIO", "CRBS", "io:CRBS", 9, "Cerebras")]);
  assert.deepEqual([...classes], [["stocks:Cerebras", "XYZ"]]);
  assert.equal(twinsOf([line("indices:S&P 500", "XYZ", "SP500", "xyz:SP500", 1)]).size, 0, "a name of one line says nothing more");
});
