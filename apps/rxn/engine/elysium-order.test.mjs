/**
 * What the keeper counts from Hyperliquid's answers before it signs an intent's order, the order itself, and the
 * reconciliation of fills with the journal. Answers in Hyperliquid's own shape (`userFillsByTime`, `userFunding`,
 * `frontendOpenOrders`), without the network.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { NEVER } from "./allow.ts";
import { botActionProblem } from "./bot-sign.ts";
import { e8, elysiumCloid, TIF } from "./elysium-mandate.ts";
import { fundingRowsOf, intentActions, intentWire, keeperFillsOf, keeperIntentProblem, keeperUsage, keyProblem, reconcile } from "./elysium-order.ts";
import { parseAgents, parseOpenOrders } from "./info.ts";
import { orderRiskUsd } from "./mandate.ts";

const NOW_S = 1_794_000_000n;
const OPENED_MS = 1_793_900_000_000;
const BUILDER = "0x9999999999999999999999999999999999999999";
const limits = (over = {}) => ({ budget: 1_000_000_000n, maxLoss: 50_000_000n, maxLeverage: 5, validUntil: NOW_S + 86_400n, assets: [0, 1], ...over });
const intent = (over = {}) => ({ asset: 0, isBuy: true, limitPx: e8("90000"), sz: e8("0.002"), stopPx: e8("88000"), reduceOnly: false, tif: TIF.ioc, leverage: 3, ...over });
const live = { killed: false, paused: false, now: NOW_S };
const BTC = { asset: 0, coin: "BTC", szDecimals: 5, maxLeverage: 40, mark: 90_000, growth: null, facts: { coin: "BTC", openInterestUsd: 2e9, dayVolumeUsd: 3e9, depthUsd: 5e6 } };
const clean = { lostUsd: 0, openRiskUsd: 0, heldUsd: 0, unbounded: [], unread: [] };
const exitRate = 0.00065;

const fill = (over = {}) => ({ coin: "BTC", px: "90000", sz: "0.002", side: "B", time: OPENED_MS + 60_000, startPosition: "0", dir: "Open Long", closedPnl: "0", hash: "0xaa", oid: 11, crossed: true, fee: "0.081", tid: 1, feeToken: "USDC", builderFee: "0.036", ...over });

test("fills with their cloid on every dex; a fee in a token that is no dollar leaves its market unread", () => {
  const read = keeperFillsOf([fill({ cloid: elysiumCloid(7, 1n) }), fill({ coin: "xyz:TSLA", tid: 2, feeToken: "USDH" }), fill({ coin: "kPEPE", tid: 3, feeToken: "PEPE" }), fill({ coin: "@107", tid: 4 }), { junk: true }]);
  assert.equal(read.fills.length, 2);
  assert.equal(read.fills[0].cloid, elysiumCloid(7, 1n));
  assert.equal(read.fills[0].fee, 0.081, "the whole fee, the builder's inside it");
  assert.equal(read.fills[1].coin, "xyz:TSLA");
  assert.deepEqual(read.unreadCoins, ["kPEPE"]);
  assert.equal(keeperFillsOf({ error: "rate" }), null);
});

test("funding on the mandate's markets only, paid below zero", () => {
  const rows = fundingRowsOf(
    [
      { time: OPENED_MS + 3_600_000, hash: "0x1", delta: { type: "funding", coin: "BTC", usdc: "-0.12", szi: "0.002", fundingRate: "0.0000125" } },
      { time: OPENED_MS + 3_600_000, hash: "0x2", delta: { type: "funding", coin: "DOGE", usdc: "-9", szi: "1", fundingRate: "0.0001" } },
      { time: OPENED_MS, hash: "0x3", delta: { type: "deposit", usdc: "100" } },
    ],
    ["BTC", "ETH"],
  );
  assert.deepEqual(rows.map((r) => r.pnl), [-0.12]);
  assert.equal(fundingRowsOf("nope", ["BTC"]), null);
});

test("lost: the deepest fall of fills less fees and funding since the mandate opened — a gain after it does not give it back", () => {
  const { fills } = keeperFillsOf([
    fill({ time: OPENED_MS - 1, closedPnl: "-500", tid: 1 }),
    fill({ closedPnl: "-10", fee: "0.5", tid: 2, time: OPENED_MS + 1_000 }),
    fill({ closedPnl: "+30", fee: "0.5", tid: 3, time: OPENED_MS + 2_000 }),
    fill({ closedPnl: "-8", fee: "0.5", tid: 4, time: OPENED_MS + 3_000 }),
    fill({ coin: "DOGE", closedPnl: "-99", tid: 5, time: OPENED_MS + 4_000 }),
  ]);
  const usage = keeperUsage({ coins: ["BTC", "ETH"], openedAtMs: OPENED_MS, fills, funding: [{ time: OPENED_MS + 3_500, pnl: -1, key: "f" }], positions: [], marks: {}, orders: [], stopOf: () => null, exitRate: () => exitRate });
  assert.equal(usage.lostUsd, 10.5, "the fall before the gain is the deepest; the one after is 8.5 + 1 = 9.5 from the peak");
  assert.equal(usage.openRiskUsd, 0);
});

test("at risk: a position to its stops, the nearest first; one its stops do not cover is unbounded", () => {
  const position = { coin: "BTC", size: 0.01, entry: 90_000, value: 900, pnl: 0, liquidation: null, margin: 300, leverage: { type: "isolated", value: 3 }, roe: 0, fundingPaid: 0 };
  const orders = parseOpenOrders([
    { coin: "BTC", side: "A", limitPx: "79200", sz: "0.006", oid: 1, timestamp: 2, triggerPx: "88000", isTrigger: true, orderType: "Stop Market", reduceOnly: true, cloid: null, isPositionTpsl: false },
    { coin: "BTC", side: "A", limitPx: "77400", sz: "0.004", oid: 2, timestamp: 1, triggerPx: "86000", isTrigger: true, orderType: "Stop Market", reduceOnly: true, cloid: null, isPositionTpsl: false },
  ]);
  const usage = keeperUsage({ coins: ["BTC"], openedAtMs: OPENED_MS, fills: [], funding: [], positions: [position], marks: { BTC: 91_000 }, orders, stopOf: () => null, exitRate: () => exitRate });
  const expected = (2000 * 0.006 + 178_000 * 0.006 * 0.00165) + (4000 * 0.004 + 176_000 * 0.004 * 0.00165);
  assert.ok(Math.abs(usage.openRiskUsd - expected) < 1e-9, `${usage.openRiskUsd} vs ${expected}`);
  assert.equal(usage.heldUsd, 910);
  assert.deepEqual(usage.unbounded, []);
  const half = keeperUsage({ coins: ["BTC"], openedAtMs: OPENED_MS, fills: [], funding: [], positions: [position], marks: { BTC: 91_000 }, orders: orders.slice(0, 1), stopOf: () => null, exitRate: () => exitRate });
  assert.deepEqual(half.unbounded, ["BTC"]);
  const whole = parseOpenOrders([{ coin: "BTC", side: "A", limitPx: "79200", sz: "0.0", oid: 3, timestamp: 1, triggerPx: "95000", isTrigger: true, orderType: "Stop Market", reduceOnly: true, isPositionTpsl: true }]);
  const locked = keeperUsage({ coins: ["BTC"], openedAtMs: OPENED_MS, fills: [], funding: [], positions: [position], marks: { BTC: 96_000 }, orders: whole, stopOf: () => null, exitRate: () => exitRate });
  assert.ok(Math.abs(locked.openRiskUsd - 185_000 * 0.01 * 0.00165) < 1e-9, "a stop above a long's entry risks its fees only");
  const unmarked = keeperUsage({ coins: ["BTC"], openedAtMs: OPENED_MS, fills: [], funding: [], positions: [position], marks: {}, orders, stopOf: () => null, exitRate: () => exitRate });
  assert.deepEqual(unmarked.unread, ["BTC"], "no mark — not read, never guessed");
});

test("a resting entry: to its intent's stop — and one that is no intent of this mandate is unbounded", () => {
  const ours = elysiumCloid(7, 3n);
  const orders = parseOpenOrders([
    { coin: "BTC", side: "B", limitPx: "89000", sz: "0.002", oid: 5, timestamp: 1, triggerPx: "0", isTrigger: false, orderType: "Limit", reduceOnly: false, cloid: ours, tif: "Alo" },
    { coin: "ETH", side: "B", limitPx: "3000", sz: "0.1", oid: 6, timestamp: 1, triggerPx: "0", isTrigger: false, orderType: "Limit", reduceOnly: false, cloid: null, tif: "Gtc" },
    { coin: "SOL", side: "B", limitPx: "150", sz: "1", oid: 7, timestamp: 1, isTrigger: false, orderType: "Limit", reduceOnly: false },
  ]);
  const usage = keeperUsage({ coins: ["BTC", "ETH"], openedAtMs: OPENED_MS, fills: [], funding: [], positions: [], marks: {}, orders, stopOf: (c) => (c === ours ? 87_000 : null), exitRate: () => exitRate });
  assert.ok(Math.abs(usage.openRiskUsd - orderRiskUsd(89_000, 87_000, 0.002, exitRate)) < 1e-12);
  assert.equal(usage.heldUsd, 178 + 300);
  assert.deepEqual(usage.unbounded, ["ETH"], "SOL is not the mandate's: not counted at all");
});

test("an intent's prices on Hyperliquid's tick and its size on the lot — refused, never rounded", () => {
  assert.deepEqual(intentWire(intent(), 5), { price: "90000", size: "0.002", stop: "88000" });
  assert.equal(intentWire(intent({ limitPx: e8("90000.5") }), 5), "TICK", "BTC has 6 − 5 = 1 decimal, and 5 significant figures");
  assert.equal(intentWire(intent({ limitPx: e8("9000.5") }), 5).price, "9000.5", "one decimal, five figures: on the tick");
  assert.equal(intentWire(intent({ stopPx: e8("88000.12") }), 5), "TICK");
  assert.equal(intentWire(intent({ sz: e8("0.000001") }), 5), "LOT");
  assert.deepEqual(intentWire(intent({ limitPx: e8("123456"), stopPx: 0n }), 5), { price: "123456", size: "0.002", stop: null }, "a whole price always goes");
});

test("the keeper's check after the contract's: list, market's leverage, read, bounded, the loss left and the budget held", () => {
  const base = { limits: limits(), intent: intent(), state: live, market: BTC, usage: clean, exitRate };
  assert.equal(keeperIntentProblem(base), null);
  assert.equal(keeperIntentProblem({ ...base, state: { ...live, killed: true } }).code, "KILLED", "the contract's codes first");
  assert.equal(keeperIntentProblem({ ...base, market: { ...BTC, asset: 1 } }).code, "MARKET");
  assert.equal(keeperIntentProblem({ ...base, market: null }).code, "MARKET");
  assert.equal(keeperIntentProblem({ ...base, intent: intent({ limitPx: e8("90000.5") }) }).code, "TICK");
  assert.equal(keeperIntentProblem({ ...base, intent: intent({ sz: e8("0.0020001") }) }).code, "LOT");
  assert.equal(keeperIntentProblem({ ...base, market: { ...BTC, facts: null } }).code, "UNREAD");
  const thin = keeperIntentProblem({ ...base, market: { ...BTC, facts: { ...BTC.facts, depthUsd: 1 } } });
  assert.deepEqual([thin.code, thin.list], ["LIST", "DEPTH"]);
  assert.equal(keeperIntentProblem({ ...base, market: { ...BTC, maxLeverage: 2 } }).code, "MARKET_LEVERAGE");
  assert.equal(keeperIntentProblem({ ...base, usage: null }).code, "UNREAD");
  assert.equal(keeperIntentProblem({ ...base, usage: { ...clean, unread: ["BTC"] } }).code, "UNREAD");
  assert.equal(keeperIntentProblem({ ...base, usage: { ...clean, unbounded: ["ETH"] } }).code, "UNBOUNDED");
  const left = keeperIntentProblem({ ...base, usage: { ...clean, lostUsd: 40, openRiskUsd: 6 } });
  assert.equal(left.code, "LEFT");
  assert.match(left.words, /\$4\.59; \$4\.00 of the \$50\.00/);
  const held = keeperIntentProblem({ ...base, usage: { ...clean, heldUsd: 900 } });
  assert.equal(held.code, "HELD");
  assert.match(held.words, /\$900\.00 held .* \$1000\.00 budget/);
});

test("a way out goes whatever is read, left or held, paused or killed — only the contract's own codes and the tick stop it", () => {
  const out = intent({ isBuy: false, reduceOnly: true, stopPx: 0n, leverage: 0, tif: TIF.ioc });
  const usage = { lostUsd: 49.99, openRiskUsd: 99, heldUsd: 1e9, unbounded: ["BTC"], unread: ["BTC"] };
  assert.equal(keeperIntentProblem({ limits: limits(), intent: out, state: { ...live, paused: true }, market: { ...BTC, facts: null }, usage, exitRate }), null);
  assert.equal(keeperIntentProblem({ limits: limits(), intent: out, state: { ...live, killed: true }, market: BTC, usage, exitRate }), null, "the stop crane only lowers risk");
  assert.equal(keeperIntentProblem({ limits: limits(), intent: intent(), state: { ...live, killed: true }, market: BTC, usage: clean, exitRate }).code, "KILLED", "nothing opens after a kill");
  assert.equal(keeperIntentProblem({ limits: limits(), intent: { ...out, limitPx: e8("90000.5") }, state: { ...live, killed: true }, market: BTC, usage, exitRate }).code, "TICK");
  const l = limits();
  assert.equal(keeperIntentProblem({ limits: l, intent: out, state: { ...live, killed: true, now: l.validUntil }, market: BTC, usage, exitRate }).code, "ENDED");
});

test("the order: isolated leverage first, the entry with its stop as one action, both legs marked, RXN's builder at a bot's rate", () => {
  const actions = intentActions({ intent: intent(), seq: 9n, agentN: 7, market: BTC, builder: BUILDER, leverageNow: { isolated: false, value: 20 } });
  assert.equal(actions.length, 2);
  assert.deepEqual(actions[0], { type: "updateLeverage", asset: 0, isCross: false, leverage: 3 });
  const order = actions[1];
  assert.equal(order.grouping, "normalTpsl");
  assert.deepEqual(order.builder, { b: BUILDER, f: 20 });
  assert.deepEqual(order.orders[0], { a: 0, b: true, p: "90000", s: "0.002", r: false, t: { limit: { tif: "Ioc" } }, c: elysiumCloid(7, 9n, 0) });
  assert.equal(order.orders[1].c, elysiumCloid(7, 9n, 1));
  assert.equal(order.orders[1].r, true);
  assert.equal(order.orders[1].b, false);
  assert.deepEqual(order.orders[1].t, { trigger: { isMarket: true, triggerPx: "88000", tpsl: "sl" } });
  for (const a of actions) {
    assert.equal(botActionProblem(a), null, "a bot's own trading actions, in the shape the key signs");
    assert.ok(!NEVER.includes(a.type));
  }
  const same = intentActions({ intent: intent({ tif: TIF.alo }), seq: 9n, agentN: 7, market: BTC, builder: BUILDER, leverageNow: { isolated: true, value: 3 } });
  assert.equal(same.length, 1, "the leverage stands: no change");
  assert.equal(same[0].builder.f, 10, "post-only: 1 bp");
  const noBuilder = intentActions({ intent: intent(), seq: 9n, agentN: 7, market: BTC, builder: null, leverageNow: null });
  assert.equal("builder" in noBuilder[1], false);
  const hip3 = intentActions({ intent: intent({ asset: 110_005, limitPx: e8("400"), sz: e8("1"), stopPx: e8("380") }), seq: 2n, agentN: 7, market: { asset: 110_005, szDecimals: 2, growth: false }, builder: BUILDER, leverageNow: null });
  assert.equal(hip3[1].builder.f, 20, "growth read as off: taking 2 bps");
});

test("a way out: reduce-only, alone, no leverage change; off the tick — no action at all", () => {
  const out = intentActions({ intent: intent({ isBuy: false, reduceOnly: true, stopPx: 0n, leverage: 0, tif: TIF.gtc }), seq: 4n, agentN: 7, market: BTC, builder: BUILDER, leverageNow: null });
  assert.equal(out.length, 1);
  assert.equal(out[0].grouping, "na");
  assert.deepEqual(out[0].orders, [{ a: 0, b: false, p: "90000", s: "0.002", r: true, t: { limit: { tif: "Gtc" } }, c: elysiumCloid(7, 4n, 0) }]);
  assert.equal(botActionProblem(out[0]), null);
  assert.equal(intentActions({ intent: intent({ limitPx: e8("90000.5") }), seq: 4n, agentN: 7, market: BTC, builder: BUILDER, leverageNow: null }), null);
});

test("the reconciliation: each intent with its fills by cloid; a forged mark and an unmarked fill on its markets are named", () => {
  const journal = [
    { seq: 1n, agentN: 7, coin: "BTC", reduceOnly: false, sz: 0.002 },
    { seq: 2n, agentN: 7, coin: "BTC", reduceOnly: true, sz: 0.002 },
    { seq: 3n, agentN: 7, coin: "ETH", reduceOnly: false, sz: 0.1 },
  ];
  const { fills } = keeperFillsOf([
    fill({ cloid: elysiumCloid(7, 1n), sz: "0.001", px: "90000", tid: 1 }),
    fill({ cloid: elysiumCloid(7, 1n), sz: "0.001", px: "90010", tid: 2 }),
    fill({ cloid: elysiumCloid(7, 1n, 1), side: "A", px: "88000", tid: 3 }),
    fill({ cloid: elysiumCloid(7, 2n), side: "A", tid: 4 }),
    fill({ cloid: elysiumCloid(7, 99n), tid: 5 }),
    fill({ cloid: elysiumCloid(8, 3n), coin: "ETH", tid: 6 }),
    fill({ cloid: null, tid: 7 }),
    fill({ cloid: null, coin: "DOGE", tid: 8 }),
    fill({ cloid: elysiumCloid(7, 1n), tid: 9, time: OPENED_MS - 1 }),
  ]);
  const r = reconcile(journal, fills, ["BTC", "ETH"], OPENED_MS);
  assert.deepEqual(
    r.intents.map((i) => [i.seq, i.filled, i.avgPx === null ? null : Math.round(i.avgPx * 100) / 100, i.fills, i.stopFills]),
    [
      [1n, 0.002, 90_005, 2, 1],
      [2n, 0.002, 90_000, 1, 0],
      [3n, 0, null, 0, 0],
    ],
  );
  assert.ok(Math.abs(r.intents[0].builderFee - 0.108) < 1e-12, "RXN's fee on the entry's fills and its stop's");
  assert.deepEqual(r.forged.map((f) => f.tid), [5, 6], "an intent not in the journal, and another agent's number on one that is");
  assert.deepEqual(r.unmarked.map((f) => f.tid), [7], "DOGE is not the mandate's market");
});

test("the agent key: approved on the account and in time — a mandate never outlives its key; unread is a no", () => {
  const key = "0x4444444444444444444444444444444444444444";
  const now = 1_794_000_000_000;
  const agents = parseAgents([{ name: "RXN Elysium", address: key.toUpperCase().replace("0X", "0x"), validUntil: now + 86_400_000 }]);
  assert.equal(keyProblem(agents, key, now), null);
  assert.equal(keyProblem(agents, "0x5555555555555555555555555555555555555555", now).code, "KEY");
  assert.equal(keyProblem(parseAgents([{ name: "x", address: key, validUntil: now + 30_000 }]), key, now).code, "KEY");
  assert.equal(keyProblem(null, key, now).code, "UNREAD");
});
