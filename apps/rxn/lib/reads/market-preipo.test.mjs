import { test } from "node:test";
import assert from "node:assert/strict";

import { parseDexMarkets } from "../../engine/dexes.ts";
import { classOf, parseNotes } from "../market/classes.ts";
import { V1_SCHEMAS } from "../v1/openapi.ts";
import { lineKeyIn, marketView } from "./market.ts";
import { READS } from "./read.ts";

// Anthropic on 21.11, two days after its Nasdaq listing: trade.xyz files it under stocks; EntropyIO's contract is still
// pre-IPO, in its own unit; OpenAI no one lists.
const NOTES = parseNotes([
  ["xyz:ANT", { category: "stocks", displayName: "ANT", keywords: ["anthropic", "claude"] }],
  ["io:ANTH", { category: "preipo", displayName: "ANT", keywords: ["anthropic"] }],
  ["io:OAI", { category: "preipo", displayName: "OPENAI", keywords: ["openai"] }],
]);
const dex = (index, name, fullName) => ({ index, name, fullName, deployer: null, oracleUpdater: null, feeRecipient: null, oiCaps: {} });
const day = (px, vlm) => ({ markPx: String(px), midPx: String(px), oraclePx: String(px), prevDayPx: String(px * 0.98), dayNtlVlm: String(vlm), openInterest: "100", funding: "0.0000125" });
const body = (rows) => [{ universe: rows.map(([name]) => ({ name, szDecimals: 2, maxLeverage: 5 })) }, rows.map(([, px, vlm]) => day(px, vlm))];
const MARKETS = [...parseDexMarkets(body([["xyz:ANT", 87.1, 9e6]]), dex(1, "xyz", "XYZ")), ...parseDexMarkets(body([["io:ANTH", 1540, 2.6e7], ["io:OAI", 902, 3e6]]), dex(2, "io", "EntropyIO"))];
const DATA = { markets: MARKETS, dexes: [], collateral: new Map(), notes: NOTES, classOf: (coin) => classOf(coin, NOTES), unanswered: [], at: Date.parse("2026-11-21T12:00:00Z") };
const DEPS = { hl: { network: "mainnet" }, markets: { read: async () => DATA }, now: () => DATA.at };
const view = (coin) => marketView(MARKETS.find((m) => m.coin === coin), DATA);

test("the reads for agents (MCP, SDK, REST): a pre-IPO contract says preipo: true whatever its class — EntropyIO's Anthropic among the stocks", () => {
  assert.deepEqual([view("io:ANTH").class, view("io:ANTH").preipo], ["stocks", true]);
  assert.deepEqual([view("io:OAI").class, view("io:OAI").preipo], ["preipo", true]);
  assert.equal("preipo" in view("xyz:ANT"), false, "the share is no contract: the field is left out");
  // The REST's schema names the field, and needs it only where it stands.
  assert.deepEqual(V1_SCHEMAS.MarketSummary.properties.preipo.const, true);
  assert.equal(V1_SCHEMAS.MarketSummary.required.includes("preipo"), false);
  assert.equal(V1_SCHEMAS.Market.required.includes("preipo"), false);
  // The line agents read is the terminal's: the share and the contract in its own unit, one company.
  assert.equal(lineKeyIn(DATA, "io:ANTH"), lineKeyIn(DATA, "xyz:ANT"));
});

test("class=preipo gives every pre-IPO contract, a listed company's too; class=stocks still holds it, beside the share", async () => {
  const pre = (await READS.list_markets(DEPS, { class: "preipo" })).data.markets.map((m) => m.coin);
  assert.deepEqual(pre, ["io:ANTH", "io:OAI"]);
  const stocks = (await READS.list_markets(DEPS, { class: "stocks" })).data.markets.map((m) => m.coin);
  assert.deepEqual(stocks, ["io:ANTH", "xyz:ANT"]);
  const screened = (await READS.screen_markets(DEPS, { class: "preipo" })).data.rows.map((m) => m.coin);
  assert.deepEqual([...screened].sort(), ["io:ANTH", "io:OAI"]);
});
