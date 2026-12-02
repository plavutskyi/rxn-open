import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { privateKeyToAccount } from "viem/accounts";

import { BOT_ACTIONS, marketNameAllowed, marketRefusal, NEVER, OWN_PERPS } from "./allow.ts";
import { botActionProblem } from "./bot-sign.ts";
import { AGENT_ACTIONS } from "./signing.ts";
import {
  BOT_RULES,
  deepestFall,
  draftMandate,
  entriesRisk,
  fundingAllowance,
  gridEntries,
  keyLoad,
  launchProblem,
  MANDATE,
  mandateLive,
  mandateProblem,
  mandateTypedData,
  newRunId,
  orderProblem,
  paramsHash,
  revocationTypedData,
  revokedKey,
  runUsage,
  trendRisk,
  utcDay,
} from "./mandate.ts";
import { revocationSigned, signedMandateProblem } from "./mandate-sign.ts";
import { sha256Hex } from "./sha256.ts";
import { VENUE_MAX_LEVERAGE } from "./market.ts";

const PERSON = privateKeyToAccount(`0x${"11".repeat(32)}`);
const BOT_KEY = privateKeyToAccount(`0x${"22".repeat(32)}`);
const NOW = Date.UTC(2026, 10, 5, 12);
const DAY = 86_400_000;
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

const draft = (over = {}) =>
  draftMandate({
    account: PERSON.address,
    agent: BOT_KEY.address,
    network: "testnet",
    chainId: 421614,
    runId: "0x00112233445566aa",
    strategy: { id: "grid", version: 1, paramsHash: paramsHash({ lines: 11 }) },
    maxLossUsd: 50,
    stopLine: 70_000,
    markets: ["BTC"],
    now: NOW,
    keyValidUntil: NOW + 7 * DAY,
    ...over,
  });

test("sha256 matches node:crypto, empty, short and across blocks", () => {
  for (const text of ["", "abc", "RXN mandate v2", "x".repeat(55), "y".repeat(56), "z".repeat(64), "ї".repeat(200)]) {
    assert.equal(sha256Hex(text), `0x${createHash("sha256").update(text, "utf8").digest("hex")}`, text.slice(0, 10));
  }
});

test("the bot's action list: trading only, nothing that moves money, a subset of what the browser key signs", () => {
  for (const type of BOT_ACTIONS) assert.ok(AGENT_ACTIONS.includes(type), type);
  for (const type of BOT_ACTIONS) assert.ok(!NEVER.includes(type), type);
  for (const type of ["vaultTransfer", "subAccountTransfer", "createSubAccount", "agentSendAsset", "cDeposit2", "usdSend", "withdraw3", "twapOrder", "trailingStop"]) {
    assert.match(botActionProblem({ type }), /never signs/, type);
  }
  assert.equal(botActionProblem({ type: "cancel", cancels: [{ a: 0, o: 1 }] }), null);
  assert.equal(botActionProblem({ type: "order", orders: [{ a: 0 }], grouping: "na" }), null);
  assert.match(botActionProblem({ type: "order", orders: [], grouping: "na" }), /no orders/);
  /* The engine's own shape check still holds: a field the trading key never signs. */
  assert.ok(botActionProblem({ type: "cancel", cancels: [], vaultAddress: "0x1" }));
});

test("the market list: own perps with depth; never «*», never an unlisted dex or a look-alike", () => {
  const good = { coin: "BTC", openInterestUsd: 1e9, dayVolumeUsd: 1e9, depthUsd: 1e7 };
  assert.equal(marketRefusal(good), null);
  assert.equal(marketRefusal({ ...good, coin: "*" }), "ANY");
  assert.equal(marketRefusal({ ...good, coin: "xyz:TSLA" }), "DEX");
  assert.equal(marketRefusal({ ...good, coin: "abc:TSLA", dex: { name: "abc", deployer: "0x1", stakedHype: 1e6, ageDays: 400, oracleGapBps: 1 } }), "DEX");
  assert.equal(marketRefusal({ ...good, openInterestUsd: OWN_PERPS.openInterestUsd - 1 }), "OPEN_INTEREST");
  assert.equal(marketRefusal({ ...good, dayVolumeUsd: 1 }), "VOLUME");
  assert.equal(marketRefusal({ ...good, depthUsd: 1 }), "DEPTH");
  assert.equal(marketNameAllowed("ETH"), true);
  assert.equal(marketNameAllowed("xyz:NVDA"), true, "the dex on the list");
  assert.equal(marketNameAllowed("abc:NVDA"), false);
  assert.equal(marketNameAllowed("*"), false);
});

test("defaults: a tenth a trade, a quarter a day, 20 × held, the bot's leverage, 7 days within the key", () => {
  const m = draft();
  assert.equal(m.riskPerTradeUsd, 5);
  assert.equal(m.dailyLossUsd, 12.5);
  assert.equal(m.maxNotionalUsd, 1000);
  assert.equal(m.maxLeverage, BOT_RULES.grid.leverage);
  assert.equal(m.validUntil, NOW + 7 * DAY);
  assert.equal(draft({ keyValidUntil: NOW + DAY }).validUntil, NOW + DAY, "never past the key");
  assert.equal(mandateProblem(m), null);
});

test("the rules: a stop line for grid and DCA, DCA 1× only, leverage above the bot's needs a yes, no «*», 30 days at most", () => {
  assert.equal(mandateProblem(draft({ stopLine: null })).code, "STOP_LINE");
  assert.equal(mandateProblem(draft({ strategy: { id: "trend", version: 1, paramsHash: paramsHash({}) }, stopLine: null })), null);
  assert.equal(mandateProblem(draft({ strategy: { id: "dca", version: 1, paramsHash: paramsHash({}) }, maxLeverage: 2, leverageConfirmed: true })).code, "LEVERAGE");
  assert.equal(mandateProblem(draft({ maxLeverage: 3 })).code, "LEVERAGE_CONFIRM");
  assert.equal(mandateProblem(draft({ maxLeverage: 3, leverageConfirmed: true })), null);
  /* A grid has no ceiling of its own: up to Hyperliquid's highest, the market's own holding the run below it. */
  assert.equal(mandateProblem(draft({ maxLeverage: 20, leverageConfirmed: true })), null);
  assert.equal(mandateProblem(draft({ maxLeverage: VENUE_MAX_LEVERAGE, leverageConfirmed: true })), null);
  assert.equal(mandateProblem(draft({ maxLeverage: VENUE_MAX_LEVERAGE + 1, leverageConfirmed: true })).code, "LEVERAGE");
  assert.equal(mandateProblem(draft({ strategy: { id: "trend", version: 1, paramsHash: paramsHash({}) }, stopLine: null, maxLeverage: 4, leverageConfirmed: true })).code, "LEVERAGE", "a trend still 3× at most");
  assert.equal(mandateProblem(draft({ markets: ["*"] })).code, "MARKETS");
  assert.equal(mandateProblem(draft({ markets: ["xyz:TSLA"] })).code, "MARKETS");
  assert.equal(mandateProblem(draft({ markets: ["BTC", "BTC"] })).code, "MARKETS");
  assert.equal(mandateProblem(draft({ validUntil: NOW + 31 * DAY, keyValidUntil: NOW + 60 * DAY })).code, "TIME");
  assert.equal(mandateProblem({ ...draft(), validUntil: NOW + 8 * DAY }).code, "KEY");
  assert.equal(mandateProblem(draft({ riskPerTradeUsd: 60 })).code, "PER_TRADE");
  assert.equal(mandateProblem(draft({ maxNotionalUsd: 1000.01 })).code, "NOTIONAL");
  assert.equal(mandateProblem({ ...draft(), maxLossUsd: 50.005 }).code, "MONEY");
  assert.equal(mandateProblem(draft({ runId: "0x12" })).code, "RUN");
  assert.equal(mandateProblem({ ...draft(), agent: draft().account }).code, "ADDRESS");
  assert.match(newRunId(), /^0x[0-9a-f]{16}$/);
});

test("signed by the account: the signature recovers it; an edit or another signer breaks it", async () => {
  const m = draft();
  const typed = mandateTypedData(m);
  const signature = await PERSON.signTypedData(typed);
  assert.equal(await signedMandateProblem({ ...m, signature }), null);
  assert.equal((await signedMandateProblem({ ...m, maxLossUsd: 500, maxNotionalUsd: 1000, signature })).code, "SIGNER");
  const other = await BOT_KEY.signTypedData(typed);
  assert.equal((await signedMandateProblem({ ...m, signature: other })).code, "SIGNER");
  assert.equal((await signedMandateProblem({ ...m, signature: "0x12" })).code, "SIGNATURE");
  /* The parameters' hash is signed: other parameters, another mandate. */
  assert.notEqual(paramsHash({ lines: 11 }), paramsHash({ lines: 12 }));
  assert.equal(paramsHash({ a: 1, b: 2 }), paramsHash({ b: 2, a: 1 }));
});

test("revoked by the person's signature on the run: it stops standing at once; another's signature revokes nothing", async () => {
  const m = draft();
  const r = { account: m.account, runId: m.runId, revokedAt: NOW + 1000, chainId: m.chainId };
  const sig = await PERSON.signTypedData(revocationTypedData(r));
  assert.equal(await revocationSigned(r, sig), true);
  assert.equal(await revocationSigned(r, await BOT_KEY.signTypedData(revocationTypedData(r))), false);
  const revoked = new Set([revokedKey(m.account, m.runId)]);
  assert.equal(mandateLive(m, NOW, new Set()), null);
  assert.equal(mandateLive(m, NOW, revoked), "REVOKED");
  assert.equal(mandateLive(m, m.validUntil, new Set()), "ENDED");
  const usage = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, [], NOW);
  assert.equal(orderProblem(m, { coin: "BTC", side: "sell", price: 71_000, size: 0.001, leverage: 2, reduces: true, stop: null, exitRate: 0.00065 }, usage, NOW, revoked).code, "REVOKED");
});

test("a grid's worst case: the cap bought at its highest buy lines, the price at the stop line, fees, a gap, funding", () => {
  const lines = [70_000, 71_000, 72_000, 73_000, 74_000];
  const entries = gridEntries({ side: "long", lines, size: 0.001, cap: 0.0025 });
  assert.deepEqual(entries, [
    { price: 73_000, size: 0.001 },
    { price: 72_000, size: 0.001 },
    { price: 71_000, size: 0.0005 },
  ]);
  const stopLine = 69_000;
  const r = entriesRisk({ side: "long", entries, stopLine, entryRate: 0.00025, exitRate: 0.00065, fundingUsd: 1 });
  close(r.toStop, 4 + 3 + 1);
  close(r.coins, 0.0025);
  close(r.fees, (73 + 72 + 35.5) * 0.00025 + stopLine * 0.0025 * 0.00065);
  close(r.gap, stopLine * 0.0025 * (MANDATE.gapBps / 10_000));
  close(r.usd, r.toStop + r.fees + r.gap + 1);
  /* A short grid: its lowest sell lines. */
  assert.deepEqual(gridEntries({ side: "short", lines, size: 0.001, cap: 0.001 }), [{ price: 71_000, size: 0.001 }]);
  /* An entry at or past the stop line is no worst case: refused. */
  assert.equal(entriesRisk({ side: "long", entries: [{ price: 69_000, size: 1 }], stopLine, entryRate: 0, exitRate: 0, fundingUsd: 0 }), null);
});

test("funding counts only against the position, at 1.5 × the average; a trend run counts one trade and a gap", () => {
  close(fundingAllowance({ side: "long", ratePerHour: 0.0000125, hours: 168, notional: 1000 }), 0.0000125 * 168 * 1000 * 1.5);
  assert.equal(fundingAllowance({ side: "short", ratePerHour: 0.0000125, hours: 168, notional: 1000 }), 0);
  const r = trendRisk({ riskPerTradeUsd: 5, maxNotionalUsd: 1000, fundingUsd: 2 });
  close(r.usd, 5 + 20 + 2);
});

test("the launch: the worst case inside the loss, one run a market, all runs on a key inside the account, a week of requests", () => {
  const m = draft({ maxLossUsd: 50 });
  const risk = { usd: 40, toStop: 30, fees: 1, gap: 5, funding: 4, notional: 900, coins: 0.012 };
  const base = { risk, runs: [], revoked: new Set(), accountValueUsd: 500, now: NOW };
  assert.equal(launchProblem(m, base), null);
  assert.equal(launchProblem(m, { ...base, risk: { ...risk, usd: 50.01 } }).code, "RISK");
  assert.equal(launchProblem(m, { ...base, risk: { ...risk, notional: 1000.5 } }).code, "NOTIONAL");
  assert.equal(launchProblem(m, { ...base, risk: null }).code, "STOP_SIDE");
  assert.equal(launchProblem(m, { ...base, personOnMarket: true }).code, "PERSON");
  const other = draft({ runId: "0x0000000000000001", markets: ["BTC"] });
  assert.equal(launchProblem(m, { ...base, runs: [{ mandate: other }] }).code, "MARKET_TAKEN");
  /* A revoked or ended run holds nothing. */
  assert.equal(launchProblem(m, { ...base, runs: [{ mandate: other }], revoked: new Set([revokedKey(other.account, other.runId)]) }), null);
  const eth = draft({ runId: "0x0000000000000002", markets: ["ETH"], maxLossUsd: 480 });
  assert.equal(launchProblem(m, { ...base, runs: [{ mandate: eth }] }).code, "KEY_LOSS");
  const load = keyLoad(m.account, [{ mandate: eth }], NOW, new Set());
  assert.equal(load.lossUsd, 480);
  assert.ok(load.markets.has("ETH"));
  assert.equal(launchProblem(m, { ...base, actionDays: 6.5 }).code, "ACTIONS");
  assert.equal(launchProblem(m, { ...base, actionDays: 30 }), null);
  /* One run, one id: a second mandate under a live run's id is refused, and the first still counts. */
  const twin = draft({ markets: ["ETH"] });
  assert.equal(launchProblem(twin, { ...base, runs: [{ mandate: m }] }).code, "RUN_TAKEN");
  /* Where it runs: another network, key or chain refuses it. */
  const on = { network: "testnet", agent: m.agent, chainId: m.chainId };
  assert.equal(launchProblem(m, { ...base, on }), null);
  assert.equal(launchProblem(m, { ...base, on: { ...on, network: "mainnet" } }).code, "NETWORK");
  assert.equal(launchProblem(m, { ...base, on: { ...on, agent: PERSON.address } }).code, "AGENT");
  assert.equal(launchProblem(m, { ...base, on: { ...on, chainId: 42161 } }).code, "CHAIN");
  const fresh = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, [], NOW);
  assert.equal(orderProblem(m, { coin: "BTC", side: "buy", price: 72_000, size: 0.001, leverage: 2, reduces: false, stop: null, exitRate: 0 }, fresh, NOW, new Set(), { ...on, network: "mainnet" }).code, "NETWORK");
});

test("every order: the way out always; an entry inside the stop line, the loss, the day, the pace, the notional, a trend's per-trade risk", () => {
  const m = draft({ maxLossUsd: 50 });
  const order = { coin: "BTC", side: "buy", price: 72_000, size: 0.001, leverage: 2, reduces: false, stop: null, exitRate: 0.00065 };
  const fresh = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, [], NOW);
  assert.equal(orderProblem(m, order, fresh, NOW, new Set()), null);
  assert.equal(orderProblem(m, { ...order, coin: "ETH" }, fresh, NOW, new Set()).code, "MARKET");
  assert.equal(orderProblem(m, { ...order, price: 69_000 }, fresh, NOW, new Set()).code, "STOP_SIDE");
  assert.equal(orderProblem(m, { ...order, leverage: 3 }, fresh, NOW, new Set()).code, "LEVERAGE");
  const spent = runUsage(m, [{ time: NOW + 1000, pnl: -13, key: "a" }], { riskUsd: 0, notionalUsd: 0 }, [], NOW + 2000);
  assert.equal(orderProblem(m, order, spent, NOW + 2000, new Set()).code, "DAILY");
  /* A loss before the mandate was signed is not the run's. */
  assert.equal(runUsage(m, [{ time: NOW - 1000, pnl: -48, key: "a" }], { riskUsd: 0, notionalUsd: 0 }, [], NOW).lostUsd, 0);
  /* Yesterday's loss counts for the whole run, not for today. */
  const yesterday = runUsage(m, [{ time: NOW + 1000, pnl: -13, key: "a" }], { riskUsd: 0, notionalUsd: 0 }, [], NOW + DAY);
  assert.equal(yesterday.dayLostUsd, 0, "a new UTC day");
  assert.equal(yesterday.lostUsd, 13, "the run's loss stays");
  assert.equal(orderProblem(m, order, yesterday, NOW + DAY, new Set()), null);
  const deep = { ...fresh, lostUsd: 48 };
  assert.equal(orderProblem(m, order, deep, NOW, new Set()).code, "LOSS");
  assert.equal(orderProblem(m, { ...order, reduces: true, side: "sell" }, deep, NOW, new Set()), null, "a way out is never stopped");
  const paced = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, Array.from({ length: m.ordersPerHour }, (_, i) => NOW - i * 1000), NOW);
  assert.equal(orderProblem(m, order, paced, NOW, new Set()).code, "PACE");
  assert.equal(orderProblem(m, order, { ...fresh, heldNotionalUsd: 950 }, NOW, new Set()).code, "NOTIONAL");
  const trend = draft({ strategy: { id: "trend", version: 1, paramsHash: paramsHash({}) }, stopLine: null, maxLeverage: 3 });
  assert.equal(orderProblem(trend, order, fresh, NOW, new Set()).code, "NO_STOP");
  assert.equal(orderProblem(trend, { ...order, stop: 71_000 }, fresh, NOW, new Set()), null);
  assert.equal(orderProblem(trend, { ...order, stop: 60_000 }, fresh, NOW, new Set()).code, "PER_TRADE");
});

test("what was lost stays lost: the deepest fall from the high-water mark; the UTC day starts at midnight", () => {
  const rows = [
    { time: 1, pnl: 10, key: "a" },
    { time: 2, pnl: -15, key: "b" },
    { time: 3, pnl: 20, key: "c" },
    { time: 3, pnl: 20, key: "c" },
    { time: 4, pnl: -8, key: "d" },
  ];
  assert.equal(deepestFall(rows, 0), 15);
  assert.equal(deepestFall(rows, 3), 8);
  assert.equal(utcDay(NOW), Date.UTC(2026, 10, 5));
});

test("a HIP-3 market for the bots that keep sessions and reports; Earnings Guard one market, two legs two", () => {
  const h = paramsHash({ x: 1 });
  for (const id of ["grid", "dca", "trend"]) assert.equal(mandateProblem(draft({ strategy: { id, version: 1, paramsHash: h }, markets: ["xyz:NVDA"], stopLine: 100 })).code, "MARKETS", id);
  assert.equal(mandateProblem(draft({ strategy: { id: "earnings", version: 1, paramsHash: h }, markets: ["xyz:NVDA"], stopLine: null })), null);
  assert.equal(mandateProblem(draft({ strategy: { id: "earnings", version: 1, paramsHash: h }, markets: ["xyz:NVDA", "xyz:AMD"], stopLine: null })).code, "MARKETS");
  assert.equal(mandateProblem(draft({ strategy: { id: "legs", version: 1, paramsHash: h }, markets: ["xyz:NVDA", "xyz:AMD"], stopLine: null })), null);
  assert.equal(mandateProblem(draft({ strategy: { id: "legs", version: 1, paramsHash: h }, markets: ["BTC", "ETH"], stopLine: null })), null);
  assert.equal(mandateProblem(draft({ strategy: { id: "legs", version: 1, paramsHash: h }, markets: ["BTC"], stopLine: null })).code, "MARKETS");
  assert.equal(mandateProblem(draft({ strategy: { id: "legs", version: 1, paramsHash: h }, markets: ["BTC", "flx:BTC"], stopLine: null })).code, "MARKETS", "a dex off the list");
  assert.equal(mandateProblem(draft({ strategy: { id: "legs", version: 1, paramsHash: h }, markets: ["BTC", "ETH"], stopLine: null, maxLeverage: 3, leverageConfirmed: true })).code, "LEVERAGE", "two legs: 2× a leg at most");
  assert.equal(BOT_RULES.earnings.reduceOnly, true);
});

test("Earnings Guard guards the person's own position — it must be there — and its every order only reduces", () => {
  const h = paramsHash({ guard: 1 });
  const m = draft({ strategy: { id: "earnings", version: 1, paramsHash: h }, markets: ["xyz:NVDA"], stopLine: null, maxLossUsd: 20 });
  const risk = { usd: 11, toStop: 0, fees: 1, gap: 10, funding: 0, notional: 0, coins: 0 };
  const base = { risk, runs: [], revoked: new Set(), accountValueUsd: 10_000, now: NOW };
  assert.equal(launchProblem(m, base).code, "NO_POSITION");
  assert.equal(launchProblem(m, { ...base, personOnMarket: true }), null);
  assert.equal(launchProblem(m, { ...base, personOnMarket: true, risk: { ...risk, usd: 25 } }).code, "RISK", "its own close must fit its loss limit");
  const usage = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, [], NOW);
  const order = { coin: "xyz:NVDA", side: "sell", price: 200, size: 5, leverage: 1, reduces: true, stop: null, exitRate: 0.0005 };
  assert.equal(orderProblem(m, order, usage, NOW, new Set()), null, "a way out goes");
  assert.equal(orderProblem(m, { ...order, reduces: false, stop: 210 }, usage, NOW, new Set()).code, "REDUCE_ONLY", "an order that opens never does");
  /* Another bot's market is never the person's: the grid's start still refuses one. */
  assert.equal(launchProblem(draft(), { ...base, risk: { ...risk, usd: 10, notional: 100 }, personOnMarket: true }).code, "PERSON");
});
