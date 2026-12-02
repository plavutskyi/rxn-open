import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { BOT_DEXES, LIVE_HOSTS, dexRefusal, marketHostRefusal, marketNameAllowed, marketRefusal } from "./allow.ts";
import { dexAgeDays, dexFactsOf, firstCandleAt, oracleGapBps, stakedHypeOf } from "./dex-facts.ts";
import { parsePerpDexs } from "./dexes.ts";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 8);
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const XYZ = BOT_DEXES.xyz;
const deep = { openInterestUsd: 1e9, dayVolumeUsd: 1e9, depthUsd: 1e7 };
const facts = (dex = {}) => ({ coin: "xyz:NVDA", ...deep, dex: { name: "xyz", deployer: XYZ.deployer, stakedHype: 600_000, ageDays: 380, oracleGapBps: 4, ...dex } });

test("the first dex on the bots' list: trade[XYZ], its deployer pinned by address, its stake, age and oracle bounds said", () => {
  assert.deepEqual(Object.keys(BOT_DEXES), ["xyz"], "one dex: a second joins by its own change and reasons");
  assert.match(XYZ.deployer, /^0x[0-9a-f]{40}$/, "an address, lower case");
  assert.ok(XYZ.minStakedHype >= 500_000, "at least HIP-3's own stake on mainnet");
  assert.ok(XYZ.minAgeDays >= 90);
  assert.ok(XYZ.maxOracleGapBps > 0 && XYZ.maxOracleGapBps <= 50);
  assert.ok(Object.isFrozen(BOT_DEXES) || !Object.getOwnPropertyDescriptor(BOT_DEXES, "abc"), "nothing but the change adds a dex");
});

test("a dex's facts: the deployer, the stake, the age and the oracle checked in that order — a look-alike refused", () => {
  assert.equal(marketRefusal(facts()), null);
  assert.equal(dexRefusal(facts()), null);
  assert.equal(marketRefusal({ ...facts(), dex: undefined }), "DEX", "facts not read: refused");
  assert.equal(marketRefusal(facts({ name: "abc" })), "DEX", "facts of another dex");
  assert.equal(marketRefusal({ ...facts(), coin: "abc:NVDA", dex: { ...facts().dex, name: "abc" } }), "DEX", "a dex not on the list");
  assert.equal(marketRefusal(facts({ deployer: "0x1111111111111111111111111111111111111111" })), "DEPLOYER", "the same name, another deployer");
  assert.equal(marketRefusal(facts({ deployer: XYZ.deployer.toUpperCase().replace("0X", "0x") })), null, "the case of an address is not its identity");
  assert.equal(marketRefusal(facts({ stakedHype: XYZ.minStakedHype - 1 })), "STAKE");
  assert.equal(marketRefusal(facts({ ageDays: XYZ.minAgeDays - 1 })), "AGE");
  assert.equal(marketRefusal(facts({ oracleGapBps: XYZ.maxOracleGapBps + 0.1 })), "ORACLE");
  assert.equal(marketRefusal(facts({ oracleGapBps: null })), null, "no other dex lists the symbol: the gap is not known, the rest decides");
  assert.equal(marketRefusal({ ...facts(), depthUsd: 1 }), "DEPTH", "a dex on the list still needs a book");
  assert.equal(dexRefusal({ ...facts(), depthUsd: 1 }), null, "the dex's own check reads no book: a way out never waits for depth");
  assert.equal(dexRefusal({ coin: "BTC" }), null, "Hyperliquid's own perps have no dex");
});

test("a market's name in a mandate: the listed dex yes, any other dex no, «*» never", () => {
  assert.equal(marketNameAllowed("xyz:NVDA"), true);
  assert.equal(marketNameAllowed("flx:NVDA"), false);
  assert.equal(marketNameAllowed("xyz:*"), false);
  assert.equal(marketNameAllowed("BTC"), true);
});

test("a HIP-3 market is a bot's only where its executor lives on with the page closed — never a tab", () => {
  assert.deepEqual([...LIVE_HOSTS].sort(), ["desktop", "mcp", "server"]);
  assert.equal(marketHostRefusal("xyz:NVDA", "tab"), "HOST");
  for (const host of LIVE_HOSTS) assert.equal(marketHostRefusal("xyz:NVDA", host), null, host);
  assert.equal(marketHostRefusal("BTC", "tab"), null, "Hyperliquid's own perps: a tab too");
});

test("the facts read from Hyperliquid's answers: stake, age, the oracle against other dexes — an unknown is never a pass", () => {
  assert.equal(stakedHypeOf({ delegated: "512000.5", undelegated: "0.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 }), 512_000.5);
  assert.equal(stakedHypeOf({ undelegated: "1" }), null);
  assert.equal(stakedHypeOf(null), null);
  assert.equal(dexAgeDays(NOW - 100 * DAY - 5, NOW), 100);
  assert.equal(dexAgeDays(NOW + DAY, NOW), null, "a candle from the future is no age");
  assert.equal(firstCandleAt([{ t: 5 }, { t: 2 }, { t: "x" }]), 2);
  assert.equal(firstCandleAt([]), null);
  assert.equal(oracleGapBps(100.5, [100, null, 99, 101]), 50);
  assert.equal(oracleGapBps(100, []), null);
  assert.equal(oracleGapBps(null, [100]), null);
  const dexes = parsePerpDexs(fixture("perp-dexs.json"));
  const xyz = dexes.find((d) => d.name === "xyz");
  const read = dexFactsOf({ name: "xyz", deployer: xyz.deployer, delegatorSummary: { delegated: "700000" }, firstCandleAt: NOW - 300 * DAY, oracle: 201.33, others: [201.2], now: NOW });
  assert.equal(read.ageDays, 300);
  assert.ok(Math.abs(read.oracleGapBps - 6.46) < 0.01);
  /* The fixtures' addresses are made up: a pinned deployer turns the fixture's dex away — the pin at work. */
  assert.equal(marketRefusal({ coin: "xyz:NVDA", ...deep, dex: read }), "DEPLOYER");
  assert.equal(dexFactsOf({ name: "xyz", deployer: xyz.deployer, delegatorSummary: {}, firstCandleAt: NOW - DAY, oracle: 1, others: [], now: NOW }), null, "the stake not read: no facts");
  assert.equal(dexFactsOf({ name: "xyz", deployer: null, delegatorSummary: { delegated: "1" }, firstCandleAt: NOW - DAY, oracle: 1, others: [], now: NOW }), null, "no deployer: no facts");
  const facts = { name: "xyz", deployer: xyz.deployer, delegatorSummary: { delegated: "700000" }, firstCandleAt: NOW - 300 * DAY, now: NOW };
  assert.equal(dexFactsOf({ ...facts, oracle: null, others: [201.2, 201.3] }), null, "the market's own oracle not read: no facts");
  assert.equal(dexFactsOf({ ...facts, oracle: 0, others: [201.2] }), null, "an oracle of zero is not a price: no facts");
  assert.equal(dexFactsOf({ ...facts, oracle: 201.33, others: [201.2, null] }), null, "a twin's oracle not read: no facts");
  assert.equal(dexFactsOf({ ...facts, oracle: 201.33, others: [] }).oracleGapBps, null, "no twin on another dex: no gap to check");
});

test("a bot's rates are the ticket's: 0.5 bps in growth mode, 1 bp post-only, 2 bps taking; Hyperliquid's own as the ticket scales it", async () => {
  const { BOT_TENTHS, botTenths, venueRateOn } = await import("./bot-rates.ts");
  const { RYNTRA_FEE_TENTHS, RYNTRA_GROWTH_TENTHS, ryntraTenthsFor } = await import("./ticket.ts");
  assert.equal(BOT_TENTHS.growth, RYNTRA_GROWTH_TENTHS);
  assert.equal(BOT_TENTHS.taker, RYNTRA_FEE_TENTHS.order);
  assert.equal(botTenths("ioc", false), ryntraTenthsFor("market", "Ioc"));
  assert.equal(botTenths("ioc", true), ryntraTenthsFor("market", "Ioc", true));
  assert.equal(BOT_TENTHS.passive, 10, "the algorithms' post-only rate (`ALGO_PASSIVE_TENTHS`)");
  assert.ok(Math.abs(venueRateOn(0.00045, { coin: "xyz:TSLA", growth: true, feeScale: 1 }) - 0.00009) < 1e-12, "xyz:TSLA taker 4.5 → 0.9 bps");
  assert.ok(Math.abs(venueRateOn(0.00015, { coin: "xyz:GOLD", feeScale: 1 }) - 0.0003) < 1e-12, "xyz:GOLD maker 1.5 → 3 bps");
  assert.equal(venueRateOn(0.00045, { coin: "BTC" }), 0.00045);
});

test("an order's kind as RXN rates it from the wire, and a bot's whole rate on a market", async () => {
  const { botKindOf, botRateOn, venueRateOn } = await import("./bot-rates.ts");
  assert.equal(botKindOf({ limit: { tif: "Alo" } }), "alo");
  assert.equal(botKindOf({ limit: { tif: "Ioc" } }), "ioc");
  assert.equal(botKindOf({ limit: { tif: "Gtc" } }), "ioc", "a GTC may take");
  assert.equal(botKindOf({ trigger: { isMarket: true, triggerPx: "1", tpsl: "sl" } }), "ioc", "a trigger fills at the market");
  assert.ok(Math.abs(botRateOn("ioc", 0.00045, { coin: "BTC" }) - 0.00065) < 1e-12, "4.5 bps and RXN's 2");
  assert.ok(Math.abs(botRateOn("alo", 0.00015, { coin: "BTC" }) - 0.00025) < 1e-12, "1.5 bps and RXN's 1");
  const tsla = { coin: "xyz:TSLA", growth: true, feeScale: 1 };
  assert.ok(Math.abs(botRateOn("ioc", 0.00045, tsla) - (venueRateOn(0.00045, tsla) + 0.00005)) < 1e-12, "growth mode: 0.9 bps and RXN's 0.5");
});
