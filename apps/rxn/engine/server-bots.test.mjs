/**
 * The rules of RXN's bots on RXN's server, pure — the key's approval and its name, the markets, the $100 and the
 * other ceilings, the words a person signs, and the signer's own check of every action.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { approveAgentAction } from "./agent-key.ts";
import { USER_SIGNED, userSignedTypedData } from "./signing.ts";
import {
  gapReserveUsd,
  gridTermsOf,
  isServerAgentName,
  serverActionProblem,
  serverAgentDays,
  serverAgentName,
  serverAgentNameUntil,
  serverApproveAgentAction,
  serverBotRefusal,
  serverMarketRefusal,
  serverRequestProblem,
  serverRequestTerms,
  serverRequestTypedData,
  serverRequestTypedDataJson,
  serverTotalCap,
  SERVER_LIMITS,
  SERVER_MARKETS,
} from "./server-bots.ts";

const AGENT = "0x1111111111111111111111111111111111111111";
const UNTIL = 1_800_000_000_000;

test("the server's key: approved under its own name with its end, the same action as the browser key's but for the name", () => {
  const action = serverApproveAgentAction({ agent: AGENT.toUpperCase().replace("0X", "0x"), signatureChainId: 42161, nonce: 7, validUntil: UNTIL, chain: "Testnet" });
  assert.equal(action.agentName, `RXN 24/7 valid_until ${UNTIL}`);
  assert.equal(action.agentAddress, AGENT);
  const browser = approveAgentAction({ agent: AGENT, signatureChainId: 42161, nonce: 7, validUntil: UNTIL, chain: "Testnet" });
  assert.deepEqual(Object.keys(action), Object.keys(browser), "the fields Hyperliquid hashes, in its order");
  assert.deepEqual({ ...action, agentName: browser.agentName }, browser, "only the name differs");
  // The wallet signs it as Hyperliquid's own approveAgent.
  const typed = userSignedTypedData("approveAgent", action);
  assert.equal(typed.primaryType, USER_SIGNED.approveAgent.primaryType);
  assert.equal(typed.message.agentName, `RXN 24/7 valid_until ${UNTIL}`);
  assert.throws(() => serverApproveAgentAction({ agent: "0x12", signatureChainId: 1, nonce: 1, validUntil: UNTIL }));
  assert.equal(serverAgentNameUntil(serverAgentName(UNTIL)), UNTIL);
  assert.equal(serverAgentNameUntil(`RXN valid_until ${UNTIL}`), null, "the browser key's name is not the server's");
  assert.equal(isServerAgentName("RXN 24/7"), true);
  assert.equal(isServerAgentName("RXN"), false);
  assert.equal(serverAgentDays(30), 30);
  assert.equal(serverAgentDays(31), 7);
  assert.equal(serverAgentDays("x"), 7);
});

const FACTS = { coin: "BTC", openInterestUsd: 2e9, dayVolumeUsd: 3e9, depthUsd: 2e7 };
const ASK = { coin: "BTC", network: "mainnet", facts: FACTS, leverage: 2, maxLossUsd: 50, worstUsd: 20, notionalUsd: 800, othersNotionalUsd: 0, totalCapUsd: 25_000, accountBots: 0, serverBots: 0 };
const code = (ask) => serverBotRefusal({ ...ASK, ...ask })?.code ?? null;

test("the markets: the listed perps only, and on mainnet the engine's own list on the facts read now", () => {
  assert.deepEqual([...SERVER_MARKETS], ["BTC", "ETH", "SOL", "HYPE"]);
  assert.equal(code({}), null);
  assert.equal(code({ coin: "DOGE", facts: { ...FACTS, coin: "DOGE" } }), "MARKET");
  assert.equal(code({ coin: "xyz:TSLA", facts: { ...FACTS, coin: "xyz:TSLA" } }), "MARKET", "never a HIP-3 market");
  assert.equal(code({ facts: null }), "MARKET_UNREAD", "mainnet: nothing on a guess");
  assert.equal(code({ facts: { ...FACTS, depthUsd: 1_000 } }), "MARKET_FACTS");
  assert.equal(serverMarketRefusal("ETH", "testnet", null), null, "testnet: the list by name only");
  assert.equal(serverMarketRefusal("PURR", "testnet", null)?.code, "MARKET");
});

test("the ceilings: $100 a bot, its worst case with a gap under its limit, 2×, 20 × the limit, the server's total, the counts", () => {
  assert.equal(SERVER_LIMITS.maxLossUsd, 100);
  assert.equal(code({ maxLossUsd: 100 }), null);
  assert.equal(code({ maxLossUsd: 100.01 }), "LOSS");
  assert.equal(code({ maxLossUsd: 0 }), "LOSS");
  assert.equal(code({ maxLossUsd: Number.NaN }), "LOSS");
  assert.equal(code({ leverage: 3 }), "LEVERAGE");
  assert.equal(code({ leverage: 1.5 }), "LEVERAGE");
  assert.equal(code({ worstUsd: 50 - gapReserveUsd(800) + 0.01 }), "WORST", "the gap's reserve counts");
  assert.equal(code({ worstUsd: 50 - gapReserveUsd(800) }), null);
  assert.equal(code({ worstUsd: Number.NaN }), "WORST");
  assert.equal(code({ notionalUsd: 1_001 }), "NOTIONAL", "at most 20 × a $50 limit");
  assert.equal(code({ othersNotionalUsd: 24_500 }), "TOTAL");
  assert.equal(code({ totalCapUsd: 500 }), "TOTAL", "the deployment's lower total");
  assert.equal(code({ totalCapUsd: 1e9, othersNotionalUsd: 24_900 }), "TOTAL", "never above the code's");
  assert.equal(code({ accountBots: 2 }), "ACCOUNT_BOTS");
  assert.equal(code({ serverBots: 10 }), "SERVER_BOTS", "ten on the server in the beta: the minute's reads of one address");
  assert.equal(code({ serverBots: 9 }), null);
  assert.equal(serverTotalCap(undefined), 25_000);
  assert.equal(serverTotalCap("5000"), 5_000);
  assert.equal(serverTotalCap("1000000"), 25_000, "a setting lowers the total, never raises it");
  assert.equal(serverTotalCap("-1"), 25_000);
});

const REQUEST = { account: "0x2222222222222222222222222222222222222222", network: "testnet", host: "rxn.gg", op: "pause", bot: "a1b2c3", terms: serverRequestTerms("pause"), nonce: `0x${"ab".repeat(32)}`, issuedAt: 1_000_000, expiresAt: 1_000_000 + 120_000, chainId: 42161 };

test("the signed words: their shape, network, site and times — five minutes at most", () => {
  const now = 1_000_000 + 1_000;
  const problem = (r, at = now) => serverRequestProblem({ ...REQUEST, ...r }, at, { network: "testnet", host: "rxn.gg" });
  assert.equal(problem({}), null);
  assert.equal(problem({ account: "0x12" }), "SHAPE");
  assert.equal(problem({ nonce: "0x12" }), "SHAPE");
  assert.equal(problem({ op: "withdraw" }), "OP");
  assert.equal(problem({ network: "mainnet" }), "NETWORK");
  assert.equal(problem({ host: "rxn.gg.evil.com" }), "HOST");
  assert.equal(problem({}, REQUEST.expiresAt), "STALE");
  assert.equal(problem({ issuedAt: now + 61_000, expiresAt: now + 62_000 }), "EARLY");
  assert.equal(problem({ expiresAt: REQUEST.issuedAt + 300_001 }), "LONG");
  const typed = serverRequestTypedData(REQUEST);
  assert.deepEqual(typed.domain, { name: "RXN Bots", version: "1", chainId: 42161 });
  assert.equal(typed.message.expiresAt, 1_120_000n);
  const wire = JSON.parse(serverRequestTypedDataJson(REQUEST));
  assert.equal(wire.message.issuedAt, "1000000");
  assert.equal(wire.types.EIP712Domain.length, 3);
});

test("the terms a wallet shows are written again from the request's figures: another grid, other words", () => {
  const grid = { coin: "BTC", side: "long", lower: 98000, upper: 102000, lines: 5, spacing: "arithmetic", perOrderUsd: 20, leverage: 2, maxLossUsd: 50 };
  const said = serverRequestTerms("start", { grid });
  assert.equal(said, "Start a long grid on BTC: 98000–102000, 5 lines arithmetic, $20 an order, 2× isolated, loss limit $50.");
  assert.notEqual(serverRequestTerms("start", { grid: { ...grid, maxLossUsd: 51 } }), said);
  assert.notEqual(serverRequestTerms("stop", { close: true }), serverRequestTerms("stop", { close: false }));
  assert.notEqual(serverRequestTerms("key", { replace: true }), serverRequestTerms("key"));
  assert.deepEqual(gridTermsOf(grid), grid);
  assert.equal(gridTermsOf({ ...grid, side: "both" }), null);
  assert.equal(gridTermsOf({ ...grid, lower: "98000" }), null);
});

const PREFIX = "0x72786e67726964a1b2c3";
const GATE = { coin: "BTC", asset: 0, prefix: PREFIX, lineSize: 0.0002, heldSize: 0.0008, openRoom: 0.0008, side: "long", lower: 98000, upper: 102000, stopLine: 97000, opens: true, builder: "0x3333333333333333333333333333333333333333" };
const cloid = (n = 0) => `${PREFIX}0102030405${n.toString(16).padStart(2, "0")}`;
const line = (o = {}) => ({ a: 0, b: true, p: "99000", s: "0.0002", r: false, t: { limit: { tif: "Alo" } }, c: cloid(), ...o });
const order = (orders, extra = {}) => ({ type: "order", orders, grouping: "na", builder: { b: GATE.builder, f: 10 }, ...extra });

test("the signer's own check: only the bot's three actions, its market, its ids, its range, its side, its stop line", () => {
  assert.equal(serverActionProblem(order([line()]), GATE), null);
  assert.equal(serverActionProblem(order([line()], { builder: { b: GATE.builder, f: 10 } }), GATE), null);
  assert.match(serverActionProblem(order([line()], { builder: undefined }), GATE), /builder/, "a line that opens never goes without RXN's builder");
  assert.match(serverActionProblem(order([line()]), { ...GATE, builder: null }), /builder/, "nor where the bot has none");
  assert.equal(serverActionProblem(order([line({ b: false, r: true, p: "100000" })], { builder: undefined }), GATE), null, "a way out (reduce-only) goes without it");
  // Never money, approvals or anything not a bot's.
  for (const type of ["withdraw3", "usdSend", "approveAgent", "vaultTransfer", "subAccountTransfer", "createSubAccount", "scheduleCancel", "modify", "cancel", "twapOrder"]) assert.match(serverActionProblem({ type }, GATE), /never signs/, type);
  assert.match(serverActionProblem(order([line({ a: 1 })]), GATE), /own market/);
  assert.match(serverActionProblem(order([line({ c: "0x72786e67726964ffffff0102030405" + "00" })]), GATE), /own id/);
  assert.match(serverActionProblem(order([line({ c: undefined })]), GATE), /own id/);
  assert.match(serverActionProblem(order([line({ p: "103000" })]), GATE), /inside its range/);
  assert.match(serverActionProblem(order([line({ p: "97500", r: true, b: false })]), GATE), /inside its range/, "a close too");
  assert.match(serverActionProblem(order([line({ b: false })]), GATE), /own side/, "a long grid opens buying");
  assert.match(serverActionProblem(order([line()]), { ...GATE, opens: false }), /opens nothing/);
  assert.equal(serverActionProblem(order([line({ b: false, r: true, p: "100000" })]), { ...GATE, opens: false }), null, "a close goes while nothing opens");
  assert.match(serverActionProblem(order([line({ t: { limit: { tif: "Gtc" } } })]), GATE), /post-only/);
  assert.match(serverActionProblem(order([line({ t: { limit: { tif: "Ioc" } } })]), GATE), /only to close/);
  assert.equal(serverActionProblem(order([line({ b: false, r: true, p: "92000", t: { limit: { tif: "Ioc" } } })]), { ...GATE, opens: false }), null, "a close at the market");
  const stop = (o = {}) => line({ b: false, r: true, p: "89240", t: { trigger: { isMarket: true, triggerPx: "97000", tpsl: "sl" } }, ...o });
  assert.equal(serverActionProblem(order([stop()]), { ...GATE, opens: false }), null);
  assert.match(serverActionProblem(order([stop({ r: false })]), GATE), /reduce-only/);
  assert.match(serverActionProblem(order([stop({ t: { trigger: { isMarket: true, triggerPx: "96000", tpsl: "sl" } } })]), GATE), /stop line/);
  assert.match(serverActionProblem(order([stop({ t: { trigger: { isMarket: true, triggerPx: "97000", tpsl: "tp" } } })]), GATE), /reduce-only/);
  assert.match(serverActionProblem(order([stop({ b: true })]), GATE), /own side/);
  assert.match(serverActionProblem(order([line()], { grouping: "normalTpsl" }), GATE), /stand apart/);
  assert.match(serverActionProblem(order([line()], { builder: { b: "0x4444444444444444444444444444444444444444", f: 10 } }), GATE), /RXN’s builder/);
  assert.match(serverActionProblem(order([line()], { builder: { b: GATE.builder, f: 21 } }), GATE), /0.02 %/);
  assert.match(serverActionProblem(order([]), GATE), /one to twenty/);
  // Cancels of its own only.
  assert.equal(serverActionProblem({ type: "cancelByCloid", cancels: [{ asset: 0, cloid: cloid(1) }] }, GATE), null);
  assert.match(serverActionProblem({ type: "cancelByCloid", cancels: [{ asset: 0, cloid: "0x" + "ab".repeat(16) }] }, GATE), /own orders/);
  assert.match(serverActionProblem({ type: "cancelByCloid", cancels: [{ asset: 3, cloid: cloid(1) }] }, GATE), /own orders/);
  // Its own market's leverage, isolated, 2× at most.
  assert.equal(serverActionProblem({ type: "updateLeverage", asset: 0, isCross: false, leverage: 2 }, GATE), null);
  assert.match(serverActionProblem({ type: "updateLeverage", asset: 0, isCross: true, leverage: 2 }, GATE), /isolated/);
  assert.match(serverActionProblem({ type: "updateLeverage", asset: 0, isCross: false, leverage: 3 }, GATE), /2× at most/);
  assert.match(serverActionProblem({ type: "updateLeverage", asset: 5, isCross: false, leverage: 1 }, GATE), /own market/);
  // A gate that is not whole signs nothing.
  assert.match(serverActionProblem(order([line()]), { ...GATE, prefix: "0x" }), /not whole/);
});

test("the signer bounds every size by the sealed record and every opening by Hyperliquid's own room — a forged record's 50 BTC never signs", () => {
  // A line larger than the bot's own size — 50 BTC on a 0.00021 grid — and a close or a stop larger than it can hold.
  assert.match(serverActionProblem(order([line({ s: "50" })]), GATE), /never larger than its own size/);
  assert.match(serverActionProblem(order([line({ s: "0.00021" })]), GATE), /never larger than its own size/);
  assert.match(serverActionProblem(order([line({ b: false, r: true, p: "100000", s: "0.0003" })]), GATE), /never larger than its own size/, "a closing line too");
  assert.match(serverActionProblem(order([line({ b: false, r: true, p: "92000", s: "0.0009", t: { limit: { tif: "Ioc" } } })]), GATE), /no more than its lines can hold/);
  const stop = (s) => line({ b: false, r: true, p: "89240", s, t: { trigger: { isMarket: true, triggerPx: "97000", tpsl: "sl" } } });
  assert.equal(serverActionProblem(order([stop("0.0008")]), GATE), null);
  assert.match(serverActionProblem(order([stop("0.0009")]), GATE), /never larger than its lines can hold/);
  // The room Hyperliquid shows: the sum of what an action opens, never past it; unread — nothing opens, a way out still goes.
  const four = [0, 1, 2, 3].map((n) => line({ c: cloid(n), p: String(98000 + n * 1000) }));
  assert.equal(serverActionProblem(order(four), GATE), null);
  assert.match(serverActionProblem(order(four), { ...GATE, openRoom: 0.0006 }), /no room/);
  assert.match(serverActionProblem(order([line()]), { ...GATE, openRoom: null }), /no room/);
  assert.equal(serverActionProblem(order([line({ b: false, r: true, p: "100000" })]), { ...GATE, openRoom: null }), null);
  // The market by name, whatever a record says; the asset as Hyperliquid's list gives it now — unread, nothing signs.
  assert.match(serverActionProblem(order([line()]), { ...GATE, coin: "DOGE" }), /trades BTC, ETH, SOL, HYPE only/);
  assert.match(serverActionProblem({ type: "cancelByCloid", cancels: [{ asset: 0, cloid: cloid(1) }] }, { ...GATE, coin: "kPEPE" }), /only/);
  assert.match(serverActionProblem(order([line()]), { ...GATE, asset: -1 }), /not whole/);
  assert.match(serverActionProblem(order([line()]), { ...GATE, lineSize: 0 }), /not whole/);
  assert.match(serverActionProblem(order([line()]), { ...GATE, heldSize: 0.0001 }), /not whole/);
});

test("a DCA's gate is tighter than a grid's — its lines only buy to open, its close only sells, its leverage its own 1× only", () => {
  const DCA = { ...GATE, prefix: "0x72786e646361a1b2c3", lower: 90000, upper: 105000, stopLine: 90000, lineSize: 0.00017, heldSize: 0.00085, openRoom: 0.00085, kind: "dca", leverage: 1, dcaUsd: { lineUsd: 15, lot: 0.00001, roomUsd: 72 } };
  const c = `${DCA.prefix}010203040506`;
  const buy = (o = {}) => line({ c: `${c}00`, p: "99990", s: "0.00011", ...o });
  assert.equal(serverActionProblem(order([buy()]), DCA), null);
  // What a grid's gate lets through and a DCA's does not.
  const sellLine = buy({ b: false, r: true, p: "100000" });
  assert.equal(serverActionProblem(order([sellLine]), { ...DCA, kind: undefined }), null, "a grid's closing line");
  assert.match(serverActionProblem(order([sellLine]), DCA), /only buys/);
  assert.match(serverActionProblem(order([buy({ r: true })]), DCA), /only buys/, "a reduce-only buy");
  const ioc = (b) => buy({ b, r: true, s: "0.00085", p: b ? "110000" : "88000", t: { limit: { tif: "Ioc" } } });
  assert.equal(serverActionProblem(order([ioc(true)]), { ...DCA, kind: undefined }), null, "a grid's gate takes a reduce-only buy at the market");
  assert.match(serverActionProblem(order([ioc(true)]), DCA), /only by selling/);
  assert.equal(serverActionProblem(order([ioc(false)]), DCA), null, "its close");
  assert.equal(serverActionProblem({ type: "updateLeverage", asset: 0, isCross: false, leverage: 2 }, { ...DCA, leverage: undefined }), null);
  assert.match(serverActionProblem({ type: "updateLeverage", asset: 0, isCross: false, leverage: 2 }, DCA), /1× only/);
  assert.equal(serverActionProblem({ type: "updateLeverage", asset: 0, isCross: false, leverage: 1 }, DCA), null);
  // What both refuse: out of its band, larger than its largest buy, past its room, another's ids, a stop off its line.
  assert.match(serverActionProblem(order([buy({ p: "105500" })]), DCA), /inside its range/);
  assert.match(serverActionProblem(order([buy({ s: "0.00018" })]), DCA), /never larger/);
  assert.match(serverActionProblem(order([buy({ c: cloid(0) })]), DCA), /own id/, "a grid's id");
  assert.match(serverActionProblem(order([buy({ b: false, r: true, p: "80000", s: "0.00085", t: { trigger: { isMarket: true, triggerPx: "91000", tpsl: "sl" } } })]), DCA), /stop line/);
  assert.match(serverActionProblem(order(Array.from({ length: 7 }, () => buy({ s: "0.00011" }))), DCA), /no room for this buy/, "$77 past its $72, though its coins fit");
});

test("a DCA's gate counts dollars — a buy near its cap worth more than its own amount, or past what it may still put in, never signs", () => {
  const DCA = { ...GATE, prefix: "0x72786e646361a1b2c3", lower: 50000, upper: 105000, stopLine: 50000, lineSize: 0.0003, heldSize: 0.0024, openRoom: 0.0024, kind: "dca", leverage: 1, dcaUsd: { lineUsd: 10, lot: 0.00001, roomUsd: 112 } };
  const buy = (o = {}) => line({ c: `${DCA.prefix}01020304050600`, p: "104000", s: "0.0001", ...o });
  // A stop line half under the price: in coins at the stop line its largest buy is 0.0003 — $31 at 104 000.
  assert.equal(serverActionProblem(order([buy()]), DCA), null, "$10.40: its $10 raised to the lot");
  assert.match(serverActionProblem(order([buy({ s: "0.0002" })]), DCA), /never worth more/, "$20.80, though its coins fit");
  assert.match(serverActionProblem(order([buy({ s: "0.0003" })]), DCA), /never worth more/);
  assert.match(serverActionProblem(order([buy()]), { ...DCA, dcaUsd: { ...DCA.dcaUsd, roomUsd: 10 } }), /no room for this buy/, "past what it may still put in");
  assert.match(serverActionProblem(order([buy()]), { ...DCA, dcaUsd: { ...DCA.dcaUsd, roomUsd: null } }), /no room for this buy/, "not read: nothing opens");
  assert.equal(serverActionProblem(order([buy({ b: false, r: true, s: "0.0024", p: "40000", t: { limit: { tif: "Ioc" } } })]), { ...DCA, dcaUsd: { ...DCA.dcaUsd, roomUsd: null } }), null, "its close goes whatever the room");
  assert.match(serverActionProblem(order([buy()]), { ...DCA, dcaUsd: undefined }), /not whole/, "a DCA's gate without its dollars signs nothing");
  // A grid's gate never reads them.
  assert.equal(serverActionProblem(order([line()]), { ...GATE, dcaUsd: { lineUsd: 1, lot: 1, roomUsd: 0 } }), null);
});
