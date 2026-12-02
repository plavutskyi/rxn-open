import { test } from "node:test";
import assert from "node:assert/strict";

import { parseNotes } from "./classes.ts";
import { CLASS_WORDS, findPlain, findsBy, findWordsOf } from "./find.ts";
import { rowsOf, searchRows } from "./markets.ts";

const asset = (coin) => ({ coin, szDecimals: 2, maxLeverage: 10, onlyIsolated: false });
const day = (markPx, dayNtlVlm) => ({ markPx, midPx: null, prevDayPx: markPx, dayNtlVlm, openInterest: 1_000, funding: 0, oraclePx: markPx });
const ASSETS = ["BTC", "ETH", "SOL", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD", "xyz:SILVER", "xyz:CL", "xyz:EUR", "xyz:SP500", "para:10Y"].map(asset);
const CTX = Object.fromEntries(ASSETS.map((a, i) => [a.coin, day(100 + i, 1_000_000 * (20 - i))]));
const NOTES = parseNotes([
  ["xyz:TSLA", { category: "stocks", keywords: ["tesla"] }],
  ["xyz:NVDA", { category: "stocks", keywords: ["nvidia"] }],
  ["xyz:GOLD", { category: "commodities" }],
  ["xyz:SILVER", { category: "commodities" }],
  ["xyz:CL", { category: "commodities", keywords: ["oil"] }],
  ["xyz:EUR", { category: "fx" }],
  ["xyz:SP500", { category: "indices" }],
  ["para:10Y", { category: "rates" }],
]);
const ROWS = rowsOf(ASSETS, CTX, {}, NOTES);
const coins = (rows) => rows.map((r) => r.coin);

test("a word of any script is compared in small letters, without accents or signs", () => {
  assert.equal(findPlain("АКЦІЇ"), findPlain("акції"));
  assert.equal(findPlain("Matières premières"), "matierespremieres");
  assert.equal(findPlain("Pre-IPO"), "preipo");
  assert.equal(findPlain("金"), "金");
});

test("a class is found by its word in every language of the site", () => {
  for (const word of ["stocks", "акції", "акции", "acciones", "saham", "hisse", "주식", "株式", "股票"]) {
    assert.deepEqual(coins(searchRows(ROWS, word, NOTES)), ["xyz:TSLA", "xyz:NVDA"], word);
  }
  assert.deepEqual(coins(searchRows(ROWS, "валюти", NOTES)), ["xyz:EUR"]);
  assert.deepEqual(coins(searchRows(ROWS, "forex", NOTES)), ["xyz:EUR"]);
  assert.deepEqual(coins(searchRows(ROWS, "крипта", NOTES)), ["BTC", "ETH", "SOL"]);
  assert.deepEqual(coins(searchRows(ROWS, "облігації", NOTES)), ["para:10Y"]);
});

test("a metal, a fuel and a currency by their own names", () => {
  assert.deepEqual(coins(searchRows(ROWS, "золото", NOTES)), ["xyz:GOLD"]);
  assert.deepEqual(coins(searchRows(ROWS, "oro", NOTES)), ["xyz:GOLD"]);
  assert.deepEqual(coins(searchRows(ROWS, "金", NOTES)), ["xyz:GOLD"]);
  assert.deepEqual(coins(searchRows(ROWS, "нафта", NOTES)), ["xyz:CL"]);
  assert.deepEqual(coins(searchRows(ROWS, "євро", NOTES)), ["xyz:EUR"]);
  assert.deepEqual(coins(searchRows(ROWS, "біткоїн", NOTES)), ["BTC"]);
});

test("a search in letters the ticker has none of is never the whole list", () => {
  assert.deepEqual(coins(searchRows(ROWS, "щось", NOTES)), [], "before: every market, unfiltered");
  assert.deepEqual(coins(searchRows(ROWS, "ак", NOTES)), [], "two letters never pull a class in");
});

test("the ticker and the name stay first; the class's words come after them", () => {
  // «sil» is SILVER by its ticker; nothing else is a «sil…» class.
  assert.deepEqual(coins(searchRows(ROWS, "sil", NOTES)), ["xyz:SILVER"]);
  // «ind» finds the index by its class after nothing by ticker or name.
  assert.deepEqual(coins(searchRows(ROWS, "ind", NOTES)), ["xyz:SP500"]);
  // «oil» finds WTI by its venue's keyword first, and by the fuel's word only once.
  assert.deepEqual(coins(searchRows(ROWS, "oil", NOTES)), ["xyz:CL"]);
});

test("short words match only whole; dense scripts from two signs", () => {
  assert.equal(findsBy(["fx"], "fx"), true);
  assert.equal(findsBy(["forex"], "fo"), false);
  assert.equal(findsBy(["暗号資産"], "暗号"), true);
  assert.equal(findsBy(["стоки"], ""), false);
});

test("every class has words, and a market with no class has only its name's", () => {
  for (const [cls, words] of Object.entries(CLASS_WORDS)) assert.ok(words.length > 0, cls);
  assert.deepEqual(findWordsOf({ symbol: "BVIV", cls: null }), []);
  assert.ok(findWordsOf({ symbol: "GOLD", cls: "commodities" }).includes("золото"));
});

test("a Korean syllable is one sign: «금» is gold alone, never every rate and metal by its letters", () => {
  assert.equal(findPlain("금"), "금");
  assert.deepEqual(coins(searchRows(ROWS, "금", NOTES)), ["xyz:GOLD"]);
  assert.deepEqual(coins(searchRows(ROWS, "금리", NOTES)), ["para:10Y"], "the rates' own word, whole");
  assert.deepEqual(coins(searchRows(ROWS, "주식", NOTES)), ["xyz:TSLA", "xyz:NVDA"]);
  assert.equal(findsBy(["금리", "금속"], findPlain("금")), false, "one sign matches only a whole word");
});
