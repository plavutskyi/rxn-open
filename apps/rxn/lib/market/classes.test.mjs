import { test } from "node:test";
import assert from "node:assert/strict";

import { CLASS_NAMES, classOf, classOfCategory, isListed, MARKET_CLASSES, parseNotes, preIpoOf, symbolClasses, symbolOf } from "./classes.ts";

// `perpConciseAnnotations` as Hyperliquid answered it on 31.10 (a part of its 228 entries, spelled as sent).
const RAW = [
  ["xyz:TSLA", { category: "stocks", displayName: "TSLA", keywords: ["tesla", "ev"] }],
  ["xyz:SP500", { category: "indices", displayName: "S&P500" }],
  ["xyz:XYZ100", { category: "indices", displayName: "XYZ100" }],
  ["xyz:GOLD", { category: "commodities", displayName: "GOLD" }],
  ["xyz:CL", { category: "commodities", displayName: "WTIOIL", keywords: ["oil", "crude"] }],
  ["xyz:NATGAS", { category: "commodities", displayName: "NATGAS" }],
  ["xyz:EUR", { category: "fx", displayName: "EURUSD" }],
  ["xyz:JPY", { category: "fx", displayName: "USDJPY" }],
  ["xyz:NVDA", { category: "stocks", displayName: "NVDA" }],
  ["xyz:ANT", { category: "preipo", displayName: "ANT" }],
  ["km:EUR", { category: "FX" }],
  ["io:OAI", { category: "preipo", displayName: "OPENAI", keywords: ["openai"] }],
  ["io:ANTH", { category: "preipo", displayName: "ANT", keywords: ["anthropic"] }],
  ["para:UNITREE", { category: "stocks" }],
  ["para:10Y", { category: "rates" }],
  ["para:30Y", { category: "rates" }],
  ["para:AAOI", { category: "stock" }],
  ["para:TOTAL2", { category: "crypto", displayName: "TOTAL2" }],
  ["mkts:USBOND", { category: "stocks", displayName: "TLT" }],
];
const NOTES = parseNotes(RAW);

test("the venue's notes are read as sent; anything that is not a plain word or a coin is left out", () => {
  assert.deepEqual(NOTES["xyz:CL"], { category: "commodities", displayName: "WTIOIL", keywords: ["oil", "crude"] });
  assert.deepEqual(NOTES["para:10Y"], { category: "rates", displayName: null, keywords: [] });
  const odd = parseNotes([["<b>", { category: "stocks" }], ["xyz:X", { category: "<script>", displayName: 7, keywords: ["ok", "<img>", 3] }], "x", ["xyz:Y"]]);
  assert.deepEqual(odd, { "xyz:X": { category: null, displayName: null, keywords: ["ok"] } });
  assert.equal(parseNotes({}), null);
});

test("the venue's own words become the classes, however a deployer spells them", () => {
  assert.equal(classOfCategory("stocks"), "stocks");
  assert.equal(classOfCategory("stock"), "stocks", "para:AAOI on 31.10");
  assert.equal(classOfCategory("FX"), "fx", "km:EUR on 31.10");
  assert.equal(classOfCategory("fx"), "fx");
  assert.equal(classOfCategory("preipo"), "preipo");
  assert.equal(classOfCategory("Pre-IPO"), "preipo");
  assert.equal(classOfCategory("rates"), "rates");
  assert.equal(classOfCategory("weather"), null, "a category RXN has no class for");
  assert.equal(classOfCategory(null), null);
  assert.deepEqual(
    MARKET_CLASSES.map((c) => CLASS_NAMES[c]),
    ["Crypto", "Stocks", "Indices", "Pre-IPO", "Commodities", "FX", "Rates"],
  );
});

test("the live markets of 31.10 fall into their classes: stocks, indices, gold and oil, FX, pre-IPO, rates", () => {
  const cases = {
    "xyz:TSLA": "stocks",
    "xyz:SP500": "indices",
    "xyz:XYZ100": "indices",
    "xyz:GOLD": "commodities",
    "xyz:CL": "commodities",
    "xyz:NATGAS": "commodities",
    "xyz:EUR": "fx",
    "xyz:JPY": "fx",
    "km:EUR": "fx",
    "io:OAI": "preipo",
    "io:ANTH": "preipo",
    "para:UNITREE": "stocks",
    "para:10Y": "rates",
    "para:30Y": "rates",
    "para:TOTAL2": "crypto",
  };
  for (const [coin, cls] of Object.entries(cases)) assert.equal(classOf(coin, NOTES), cls, coin);
});

test("the one rule for a market the venue did not file: Hyperliquid's own perps are crypto, a HIP-3 market takes its symbol's class elsewhere, else none", () => {
  // Hyperliquid's own perps go unannotated: crypto.
  for (const coin of ["BTC", "ETH", "kPEPE", "HYPE"]) assert.equal(classOf(coin, NOTES), "crypto", coin);
  // io:NVDA was not annotated on 31.10; xyz:NVDA is stocks.
  assert.equal(classOf("io:NVDA", NOTES), "stocks");
  // mkts:BVIV was not annotated and no other dex lists BVIV: bitcoin's volatility index, which RXN files among the indices.
  assert.equal(classOf("mkts:BVIV", NOTES), "indices");
  // xyz:SOXS went unannotated on 25.11, the 3× short semiconductor ETF: among the stocks, with the venue's other ETFs.
  assert.equal(classOf("xyz:SOXS", NOTES), "stocks");
  assert.equal(classOf("xyz:SOXS", { ...NOTES, "xyz:SOXS": { category: "indices", displayName: null, keywords: [] } }), "indices", "the venue's own filing wins");
  // A symbol no venue files and RXN files under nothing: under All only.
  assert.equal(classOf("mkts:ZZZ", NOTES), null);
  // A symbol filed under two classes on two dexes lends none.
  const split = parseNotes([["a:X", { category: "stocks" }], ["b:X", { category: "indices" }]]);
  assert.equal(classOf("c:X", split), null);
  assert.equal(symbolClasses(split).has("X"), false);
  // Both dexes that list EUR file it under FX.
  assert.equal(symbolClasses(NOTES).get("EUR"), "fx");
  assert.equal(symbolOf("xyz:TSLA"), "TSLA");
  assert.equal(symbolOf("BTC"), "BTC");
});

test("a crypto market the deployer calls an index or a dominance stands among the indices — one rule for the terminal and rxn.gg/markets", () => {
  const notes = parseNotes([
    ["para:TOTAL2", { category: "crypto", displayName: "TOTAL2", keywords: ["index", "altcoins"] }],
    ["para:BTCD", { category: "crypto", displayName: "BTCD", keywords: ["Dominance"] }],
    ["para:ETH2", { category: "crypto", keywords: ["eth"] }],
  ]);
  assert.equal(classOf("para:TOTAL2", notes), "indices");
  assert.equal(classOf("para:BTCD", notes), "indices");
  assert.equal(classOf("para:ETH2", notes), "crypto", "crypto without such a word stays crypto");
  assert.equal(classOf("BTC", notes), "crypto");
});

// The venue's notes on Anthropic as Hyperliquid answered on 21.11, two days after its Nasdaq listing (ANT): trade.xyz and
// Paragon file it under stocks, EntropyIO still under pre-IPO; OpenAI and Oura no one lists.
const LISTED = parseNotes([
  ["xyz:ANT", { category: "stocks", displayName: "ANT", keywords: ["anthropic", "claude"] }],
  ["para:ANTH", { category: "stocks", displayName: "ANTH", keywords: ["anthropic", "claude"] }],
  ["io:ANTH", { category: "preipo", displayName: "ANT", keywords: ["anthropic"] }],
  ["io:OAI", { category: "preipo", displayName: "OPENAI", keywords: ["openai"] }],
  ["io:OURA", { category: "preipo", displayName: "OURA" }],
  ["io:CRBS", { category: "preipo", displayName: "CRBS" }],
]);

test("a company any venue files under stocks is a stock on every venue; its pre-IPO contract keeps its own mark", () => {
  for (const coin of ["xyz:ANT", "para:ANTH", "io:ANTH"]) assert.equal(classOf(coin, LISTED), "stocks", coin);
  // EntropyIO's contract is still the venue's own: a pre-IPO price in its own unit, now of a listed company.
  assert.equal(preIpoOf("io:ANTH", LISTED), true);
  assert.equal(isListed("io:ANTH", LISTED), true);
  assert.equal(preIpoOf("xyz:ANT", LISTED), false);
  // No venue lists OpenAI or Oura as a stock: they stay pre-IPO, before their listing.
  for (const coin of ["io:OAI", "io:OURA"]) {
    assert.equal(classOf(coin, LISTED), "preipo", coin);
    assert.equal(isListed(coin, LISTED), false, coin);
  }
  // A company whose ticker is a listed one's (Cerebras, CBRS at EDGAR) is a stock though no venue's note says so here.
  assert.equal(classOf("io:CRBS", LISTED), "stocks");
  // On 31.10 no venue filed Anthropic under stocks: every market of it stood among the pre-IPO ones.
  for (const coin of ["xyz:ANT", "io:ANTH"]) assert.equal(classOf(coin, NOTES), "preipo", coin);
  // Hyperliquid's own perps are never a company's.
  assert.equal(isListed("BTC", LISTED), false);
});
