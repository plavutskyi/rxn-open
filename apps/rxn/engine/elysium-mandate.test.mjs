/**
 * The rules of an agent's mandate on Elysium — from the engine's own numbers, in the contract's integers. The
 * contract's side of the same cases is `contracts/elysium/test/parity.test.ts`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { AGENT_MANDATE } from "./agent-mandate.ts";
import { BOT_DEXES, marketNameAllowed } from "./allow.ts";
import { BOT_TENTHS } from "./bot-rates.ts";
import {
  ELYSIUM,
  ELYSIUM_CODES,
  RISK_TENTHS,
  RXNA,
  TIF,
  assetAllowed,
  builderTenthsOn,
  chainLimitsOf,
  e8,
  e8Text,
  elysiumCloid,
  intentNotional,
  intentOfCloid,
  intentRisk,
  intentShapeProblem,
  killTypedData,
  limitsProblem,
  loosens,
  mandateAgentOf,
  marketAllowed,
  openTypedData,
  termsProblem,
} from "./elysium-mandate.ts";
import { MANDATE, orderRiskUsd } from "./mandate.ts";
import { HYPERLIQUID_BASE_TAKER_RATE, MIN_ORDER_USD } from "./market.ts";

const NOW = 1_794_000_000n;
const A = "0x1111111111111111111111111111111111111111";
const B = "0x2222222222222222222222222222222222222222";
const C = "0x3333333333333333333333333333333333333333";
const D = "0x4444444444444444444444444444444444444444";
const XYZ_TSLA = 100_000 + 1 * 10_000 + 5;

const limits = (over = {}) => ({ budget: 1_000_000_000n, maxLoss: 50_000_000n, maxLeverage: 5, validUntil: NOW + 7n * 86_400n, assets: [0, 1, XYZ_TSLA], ...over });
const intent = (over = {}) => ({ asset: 0, isBuy: true, limitPx: e8("90000"), sz: e8("0.002"), stopPx: e8("88000"), reduceOnly: false, tif: TIF.ioc, leverage: 3, ...over });
const live = { killed: false, paused: false, now: NOW };

test("the contract's numbers are the engine's: the agent mandate's ranges, the 20 × ceiling, 30 days, $10", () => {
  assert.equal(ELYSIUM.minLossUsd, AGENT_MANDATE.minLossUsd);
  assert.equal(ELYSIUM.maxLossUsd, AGENT_MANDATE.maxLossUsd);
  assert.equal(ELYSIUM.maxLeverage, AGENT_MANDATE.maxLeverage);
  assert.equal(ELYSIUM.maxMarkets, AGENT_MANDATE.maxMarkets);
  assert.equal(ELYSIUM.maxSeconds * 1000, MANDATE.maxMs);
  assert.equal(ELYSIUM.notionalPerLoss, MANDATE.notionalPerLoss);
  assert.equal(ELYSIUM.minOrderUsd, MIN_ORDER_USD);
  assert.equal(ELYSIUM.loosenDelaySec, 86_400);
  assert.deepEqual(ELYSIUM.chains, { mainnet: 99901, testnet: 99801 });
});

test("the risk reserve: Hyperliquid's base taker, RXN's 2 bps and the mandate's 10 bps of slippage — doubled Hyperliquid's part on HIP-3", () => {
  assert.equal(HYPERLIQUID_BASE_TAKER_RATE, 0.00045);
  assert.equal(BOT_TENTHS.taker, 20);
  assert.equal(RISK_TENTHS.own, 165);
  assert.equal(RISK_TENTHS.hip3, 210);
});

test("a HIP-3 dex on chain is one of the engine's list, by its index in perpDexs", () => {
  assert.deepEqual(Object.keys(ELYSIUM.dexIndex).sort(), Object.keys(BOT_DEXES).sort());
  const dexes = JSON.parse(readFileSync(new URL("./fixtures/perp-dexs.json", import.meta.url), "utf8"));
  for (const [name, index] of Object.entries(ELYSIUM.dexIndex)) assert.equal(dexes[index]?.name, name);
});

test("an asset a contract may name: own perps, the listed dex — never spot, never another dex", () => {
  for (const ok of [0, 1, 9_999, 110_000, XYZ_TSLA, 119_999]) assert.equal(assetAllowed(ok), true, String(ok));
  for (const no of [-1, 10_000, 10_107, 99_999, 100_000, 120_000, 2 ** 32, 1.5]) assert.equal(assetAllowed(no), false, String(no));
  assert.equal(marketAllowed("BTC", 0), true);
  assert.equal(marketAllowed("xyz:TSLA", XYZ_TSLA), true);
  assert.equal(marketAllowed("xyz:TSLA", 120_005), false, "another dex's id");
  assert.equal(marketAllowed("abc:TSLA", XYZ_TSLA), false, "a look-alike name");
  assert.equal(marketAllowed("BTC", XYZ_TSLA), false, "own perp's name, a dex's id");
  assert.equal(marketAllowed("*", 0), false);
  assert.equal(marketNameAllowed("xyz:TSLA"), true);
});

test("limits from dollars and a date, as the contract stores them", () => {
  const l = chainLimitsOf({ budgetUsd: 1000, maxLossUsd: 50, maxLeverage: 5, assets: [0, 1], validUntilMs: 1_794_604_800_999 });
  assert.deepEqual(l, { budget: 1_000_000_000n, maxLoss: 50_000_000n, maxLeverage: 5, validUntil: 1_794_604_800n, assets: [0, 1] });
});

test("the limits the contract takes, and the one code for each it does not", () => {
  assert.equal(limitsProblem(limits(), NOW), null);
  assert.equal(limitsProblem(limits({ maxLoss: 9_999_999n }), NOW), "LOSS");
  assert.equal(limitsProblem(limits({ maxLoss: 100_000_000_001n, budget: 1n }), NOW), "LOSS");
  assert.equal(limitsProblem(limits({ budget: 0n }), NOW), "BUDGET");
  assert.equal(limitsProblem(limits({ budget: 1_000_000_001n }), NOW), "BUDGET", "above 20 × $50");
  assert.equal(limitsProblem(limits({ budget: 1_000_000_000n }), NOW), null, "20 × $50 exactly");
  assert.equal(limitsProblem(limits({ maxLeverage: 0 }), NOW), "LEVERAGE");
  assert.equal(limitsProblem(limits({ maxLeverage: 51 }), NOW), "LEVERAGE");
  assert.equal(limitsProblem(limits({ maxLeverage: 50 }), NOW), null);
  assert.equal(limitsProblem(limits({ assets: [] }), NOW), "MARKETS");
  assert.equal(limitsProblem(limits({ assets: [0, 0] }), NOW), "MARKETS");
  assert.equal(limitsProblem(limits({ assets: [10_000] }), NOW), "MARKETS", "spot");
  assert.equal(limitsProblem(limits({ assets: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }), NOW), "MARKETS");
  assert.equal(limitsProblem(limits({ validUntil: NOW }), NOW), "TIME");
  assert.equal(limitsProblem(limits({ validUntil: NOW + 30n * 86_400n }), NOW), null);
  assert.equal(limitsProblem(limits({ validUntil: NOW + 30n * 86_400n + 1n }), NOW), "TIME");
});

test("the terms: four addresses, the agent's key never the account, a number of three bytes", () => {
  const t = { agent: B, operator: C, keeper: D, agentN: 7 };
  assert.equal(termsProblem(A, t), null);
  assert.equal(termsProblem(A, { ...t, agent: A }), "ACCOUNT");
  assert.equal(termsProblem(A, { ...t, keeper: "0x0000000000000000000000000000000000000000" }), "ACCOUNT");
  assert.equal(termsProblem(A, { ...t, operator: "0x12" }), "ACCOUNT");
  assert.equal(termsProblem(A, { ...t, agentN: 0x1_000_000 }), "ACCOUNT");
});

test("what loosens waits a day: more budget, more loss, more leverage, later, a market added — and nothing else", () => {
  const l = limits();
  assert.equal(loosens(l, l), false);
  assert.equal(loosens(l, limits({ budget: l.budget - 1n, maxLoss: l.maxLoss - 1n, maxLeverage: 2, validUntil: l.validUntil - 1n, assets: [0] })), false);
  assert.equal(loosens(l, limits({ budget: l.budget + 1n })), true);
  assert.equal(loosens(l, limits({ maxLoss: l.maxLoss + 1n })), true);
  assert.equal(loosens(l, limits({ maxLeverage: 6 })), true);
  assert.equal(loosens(l, limits({ validUntil: l.validUntil + 1n })), true);
  assert.equal(loosens(l, limits({ assets: [0, 1, 2] })), true);
  assert.equal(loosens(l, limits({ assets: [1, 0, XYZ_TSLA] })), false, "the same markets in another order");
});

test("an intent's notional and risk in millionths: the mandate's own orderRiskUsd, rounded up", () => {
  const i = intent();
  assert.equal(intentNotional(i), 180_000_000n);
  const float = orderRiskUsd(90_000, 88_000, 0.002, RISK_TENTHS.own / 100_000 - 0.001);
  assert.ok(Math.abs(Number(intentRisk(i)) / 1e6 - float) < 1e-6, `${intentRisk(i)} vs ${float}`);
  assert.equal(intentRisk(i), 4_587_400n, "$4 to the stop and 16.5 bps of ($90 000 + $88 000) × 0.002");
  const hip3 = intent({ asset: XYZ_TSLA, limitPx: e8("400"), sz: e8("1"), stopPx: e8("380") });
  assert.ok(Math.abs(Number(intentRisk(hip3)) / 1e6 - orderRiskUsd(400, 380, 1, RISK_TENTHS.hip3 / 100_000 - 0.001)) < 1e-6);
  assert.equal(intentRisk(intent({ limitPx: 1n, sz: 1n, stopPx: 2n })), 1n, "never rounded to nothing");
});

test("the contract's check of an intent alone, code for code", () => {
  const l = limits();
  assert.equal(intentShapeProblem(l, intent(), live), null);
  assert.equal(intentShapeProblem(l, intent(), { ...live, killed: true }), "KILLED");
  assert.equal(intentShapeProblem(l, intent(), { ...live, now: l.validUntil }), "ENDED");
  assert.equal(intentShapeProblem(l, intent({ asset: 2 }), live), "MARKET");
  assert.equal(intentShapeProblem(l, intent({ sz: 0n }), live), "SIZE");
  assert.equal(intentShapeProblem(l, intent({ tif: TIF.gtc }), live), "TIF", "an entry takes at once");
  assert.equal(intentShapeProblem(l, intent({ tif: TIF.alo }), live), "TIF", "v1: no entry rests — a cancel of a partly filled one would take its stop");
  assert.equal(intentShapeProblem(l, intent({ isBuy: false, reduceOnly: true, stopPx: 0n, leverage: 0, tif: TIF.alo }), live), null, "a way out may rest");
  assert.equal(intentShapeProblem(l, intent({ tif: 0 }), live), "TIF");
  assert.equal(intentShapeProblem(l, intent(), { ...live, paused: true }), "PAUSED");
  assert.equal(intentShapeProblem(l, intent({ leverage: 6 }), live), "LEVERAGE");
  assert.equal(intentShapeProblem(l, intent({ leverage: 0 }), live), "LEVERAGE");
  assert.equal(intentShapeProblem(l, intent({ stopPx: 0n }), live), "NO_STOP");
  assert.equal(intentShapeProblem(l, intent({ stopPx: e8("91000") }), live), "STOP_SIDE");
  assert.equal(intentShapeProblem(l, intent({ isBuy: false }), live), "STOP_SIDE", "a short's stop above");
  assert.equal(intentShapeProblem(l, intent({ isBuy: false, stopPx: e8("92000") }), live), null);
  assert.equal(intentShapeProblem(l, intent({ sz: e8("0.0001") }), live), "MIN_ORDER", "$9");
  assert.equal(intentShapeProblem(l, intent({ sz: e8("0.012") }), live), "BUDGET", "$1 080 against $1 000");
  assert.equal(intentShapeProblem(limits({ budget: 10_000_000_000n, maxLoss: 50_000_000n }), intent({ sz: e8("0.05"), stopPx: e8("89000") }), live), "LOSS", "$50 to the stop and fees");
});

test("a way out passes a pause and a kill and needs no stop — but not the end", () => {
  const out = intent({ isBuy: false, reduceOnly: true, stopPx: 0n, leverage: 0, tif: TIF.gtc });
  const l = limits();
  const killed = { ...live, killed: true };
  assert.equal(intentShapeProblem(l, out, { ...live, paused: true }), null);
  assert.equal(intentShapeProblem(l, { ...out, sz: e8("50") }, live), null, "no budget on a way out: Hyperliquid's reduce-only holds it");
  assert.equal(intentShapeProblem(l, { ...out, stopPx: 1n }, live), "STOP_ON_EXIT");
  assert.equal(intentShapeProblem(l, out, killed), null, "the stop crane only lowers risk: a way out still goes");
  assert.equal(intentShapeProblem(l, { ...out, tif: TIF.ioc }, { ...killed, paused: true }), null, "killed and paused: still a way out");
  assert.equal(intentShapeProblem(l, intent(), killed), "KILLED", "nothing new opens");
  assert.equal(intentShapeProblem(l, intent({ isBuy: false, stopPx: e8("92000") }), killed), "KILLED", "on either side");
  assert.equal(intentShapeProblem(l, { ...out, asset: 2 }, killed), "MARKET", "a way out after a kill is still the mandate's market");
  assert.equal(intentShapeProblem(l, { ...out, stopPx: 1n }, killed), "STOP_ON_EXIT");
  assert.equal(intentShapeProblem(l, out, { ...live, now: l.validUntil }), "ENDED");
  assert.equal(intentShapeProblem(l, out, { ...killed, now: l.validUntil }), "ENDED", "the end stops a way out too: the person closes on Hyperliquid");
  assert.equal(intentShapeProblem(l, intent(), { ...killed, now: l.validUntil }), "KILLED", "an entry after a kill is refused as killed first");
  assert.equal(intentShapeProblem(l, { ...out, tif: 4 }, live), "TIF");
});

test("every code of the engine is one the contract can say (ELYSIUM_CODES)", () => {
  assert.equal(new Set(ELYSIUM_CODES).size, ELYSIUM_CODES.length);
  for (const code of ELYSIUM_CODES) assert.ok(code.length <= 31 && /^[A-Z_]+$/.test(code), code);
});

test("the cloid: the agent's mark of the Arena, then «e1» and the intent's number — the leg last", () => {
  const c = elysiumCloid(100, 42n);
  assert.equal(c, `0x${RXNA}00000064e100000000002a00`);
  assert.equal(c.length, 34);
  assert.equal(RXNA, Buffer.from("rxna").toString("hex"));
  assert.deepEqual(intentOfCloid(c), { agentN: 100, seq: 42n, leg: 0 });
  assert.deepEqual(intentOfCloid(elysiumCloid(100, 42n, 1).toUpperCase().replace("0X", "0x")), { agentN: 100, seq: 42n, leg: 1 });
  assert.deepEqual(intentOfCloid(elysiumCloid(0, (1n << 48n) - 1n)), { agentN: 0, seq: (1n << 48n) - 1n, leg: 0 });
  assert.equal(intentOfCloid(`0x${RXNA}000000641200000000002a00`), null, "an agent's random bytes, not an intent's");
  assert.equal(intentOfCloid(`0x${RXNA}00000064e1000000000000`), null);
  assert.equal(intentOfCloid(`0x${RXNA}00000064e100000000000000`), null, "intent 0 is none");
  assert.equal(intentOfCloid(null), null);
  assert.throws(() => elysiumCloid(0x1_000_000, 1n));
  assert.throws(() => elysiumCloid(1, 0n));
  assert.throws(() => elysiumCloid(1, 1n << 48n));
});

test("the mark alone is no agent's: a mandate counts as agent N's only when its operator is one N's listing names", () => {
  const operator = "0x5555555555555555555555555555555555555555";
  const shelf = new Map([[7, [operator.toUpperCase().replace("0X", "0x")]], [8, []]]);
  const operatorsOf = (n) => shelf.get(n) ?? null;
  assert.equal(mandateAgentOf({ agentN: 7, operator }, operatorsOf), 7, "the link holds: in any case of letters");
  assert.equal(mandateAgentOf({ agentN: 7, operator: "0x6666666666666666666666666666666666666666" }, operatorsOf), null, "another's number on a mandate the contract took: the Arena counts it for nobody");
  assert.equal(mandateAgentOf({ agentN: 8, operator }, operatorsOf), null, "a listing that names no operator on Elysium");
  assert.equal(mandateAgentOf({ agentN: 9, operator }, operatorsOf), null, "no agent 9 on the shelf");
  assert.equal(mandateAgentOf({ agentN: 0, operator }, () => [operator]), null, "number 0 is no agent's");
  assert.equal(mandateAgentOf({ agentN: 7, operator: "not an address" }, () => ["not an address"]), null);
});

test("RXN's rate is a bot's; a HIP-3 market not read rates as growth — never above its mode", () => {
  assert.equal(builderTenthsOn(0, TIF.ioc, null), BOT_TENTHS.taker);
  assert.equal(builderTenthsOn(0, TIF.gtc, null), BOT_TENTHS.taker);
  assert.equal(builderTenthsOn(0, TIF.alo, null), BOT_TENTHS.passive);
  assert.equal(builderTenthsOn(XYZ_TSLA, TIF.ioc, null), BOT_TENTHS.growth);
  assert.equal(builderTenthsOn(XYZ_TSLA, TIF.ioc, true), BOT_TENTHS.growth);
  assert.equal(builderTenthsOn(XYZ_TSLA, TIF.ioc, false), BOT_TENTHS.taker);
  assert.equal(builderTenthsOn(XYZ_TSLA, TIF.alo, false), BOT_TENTHS.passive);
});

test("prices and sizes at 1e8 from text and back, exact", () => {
  assert.equal(e8("90000"), 9_000_000_000_000n);
  assert.equal(e8("0.00000001"), 1n);
  assert.equal(e8("0.000000001"), null);
  assert.equal(e8("1e5"), null);
  assert.equal(e8("-1"), null);
  assert.equal(e8("1.50"), 150_000_000n);
  for (const t of ["0.002", "90000", "123.45", "0.00000001", "1"]) assert.equal(e8Text(e8(t)), t);
});

test("what a wallet signs without gas: one contract's domain, the limits as stored, a nonce and a deadline", () => {
  const open = openTypedData({ chainId: 99801, contract: "0xABCDEF0000000000000000000000000000000001", account: A, terms: { agent: B, operator: C, keeper: D, agentN: 7 }, limits: limits(), nonce: 0n, deadline: NOW + 600n });
  assert.deepEqual(open.domain, { name: "RXN Elysium", version: "1", chainId: 99801, verifyingContract: "0xabcdef0000000000000000000000000000000001" });
  assert.deepEqual(open.types.Open.map((f) => `${f.type} ${f.name}`), ["address account", "address agent", "address operator", "address keeper", "uint24 agentN", "uint64 budget", "uint64 maxLoss", "uint8 maxLeverage", "uint64 validUntil", "uint32[] assets", "uint256 nonce", "uint64 deadline"]);
  assert.deepEqual(open.message.assets, [0, 1, XYZ_TSLA]);
  const kill = killTypedData({ chainId: 99801, contract: C, id: 3n, nonce: 1n, deadline: NOW });
  assert.deepEqual(kill.types.Kill.map((f) => f.name), ["id", "nonce", "deadline"]);
});
