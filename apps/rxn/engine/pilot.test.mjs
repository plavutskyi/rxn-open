import assert from "node:assert/strict";
import test from "node:test";

import { cancelAction, cancelByCloidAction, modifyAction, orderWire } from "./actions.ts";
import { marketDayRefusal, marketRefusal, NEVER, OWN_PERPS, refusalMeasure } from "./allow.ts";
import { IntentEngine, intentAction, legCloid, readAnswer } from "./intent.ts";
import { draftMandate, revokedKey } from "./mandate.ts";
import { botRates, CLOSE_BAND, closeAsked, closeOrders, closeOutcome, heldAfterEnd, dcaDefaults, dcaHeld, dcaReserveCoins, entryWithStop, fenceProblem, GUARD_TAG as GUARD, hostProblem, isPilotCloid, launchReady, launchStep, launchStepOpen, heldByRun, isStop, leftStops, lossUsed, movedStop, openRisk, pilotOperation, pilotUsage, PILOT_TAG, runFillsEnd, runMoney, runOfCloid, runResult, runStops, stopAllKept, stopAllPlan, stopCoverage, taggedWith, toStopUsd, tpslOf, trendNotional } from "./pilot.ts";
import { gatedSign, PilotRefused, pilotSignProblem } from "./pilot-sign.ts";
import { guardLimit } from "./bots/earnings-guard.ts";
import { signAgentAction } from "./signing.ts";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const AGENT = "0x2222222222222222222222222222222222222222";
const RUN = "0x0123456789abcdef";
const HASH = `0x${"ab".repeat(32)}`;
const NOW = Date.parse("2026-11-07T12:00:00Z");
const DAY = 86_400_000;
const GRID_TAG = "72786e67726964";
const GUARD_TAG = "72786e6775617264";
const BTC = { asset: 0, coin: "BTC", facts: { coin: "BTC", openInterestUsd: 2e9, dayVolumeUsd: 3e9, depthUsd: 5e7 } };
const ETH = { asset: 1, coin: "ETH", facts: { coin: "ETH", openInterestUsd: 1e9, dayVolumeUsd: 2e9, depthUsd: 2e7 } };
const VENUE = { network: "testnet", agent: AGENT, chainId: 421614 };

function mandate(over = {}) {
  return draftMandate({
    account: ACCOUNT,
    agent: AGENT,
    network: "testnet",
    chainId: 421614,
    runId: RUN,
    strategy: { id: "dca", version: 1, paramsHash: HASH },
    maxLossUsd: 100,
    stopLine: 80_000,
    markets: ["BTC"],
    now: NOW - 3_600_000,
    keyValidUntil: NOW + 7 * DAY,
    ...over,
  });
}
const FRESH = { lostUsd: 0, dayLostUsd: 0, openRiskUsd: 0, heldNotionalUsd: 0, opensLastHour: 0 };
function gate(over = {}, run = {}) {
  return {
    now: NOW,
    host: "desktop",
    markets: [BTC, ETH],
    run: { mandate: mandate(), usage: FRESH, revoked: new Set(), venue: VENUE, leverage: 1, exitRate: 0.00065, opens: true, ...run },
    tags: [PILOT_TAG, GRID_TAG],
    ownOids: new Set([77]),
    builder: "0x9999999999999999999999999999999999999999",
    ...over,
  };
}
const wire = (o, cloid) => orderWire({ asset: o.asset ?? 0, isBuy: o.isBuy, price: o.price, size: o.size, reduceOnly: o.reduceOnly, kind: o.kind, cloid });
/** An action of orders as the intent engine builds it: every leg with its cloid of the run. */
function placeAction(place, seq = 1, asset = 0) {
  const op = pilotOperation(RUN, seq);
  return { type: "order", orders: place.orders.map((o, leg) => wire({ ...o, asset }, legCloid(op, leg))), grouping: place.grouping };
}
const dcaBuy = (over = {}) => entryWithStop({ isBuy: true, price: 100_000, size: 0.0002, tif: "Alo", stop: 80_000, szDecimals: 5, ...over });

// ---------- cloids, hosts, steps ----------

test("every order of a run carries «rxnp» and the run's id, and only the autopilot's do", () => {
  const op = pilotOperation(RUN, 1);
  assert.equal(op, `0x${PILOT_TAG}0123456789abcdef00000100`);
  assert.equal(op.length, 34);
  assert.ok(isPilotCloid(op, RUN) && isPilotCloid(legCloid(op, 1), RUN), "every leg of it");
  assert.equal(runOfCloid(legCloid(op, 2)), RUN);
  assert.equal(isPilotCloid(op, "0xfedcba9876543210"), false, "another run's");
  assert.equal(isPilotCloid(`0x${GRID_TAG}${"0".repeat(18)}`), false, "a grid's is not the autopilot's");
  assert.equal(isPilotCloid(null), false);
  assert.throws(() => pilotOperation("0x12", 1));
  assert.throws(() => pilotOperation(RUN, 0));
  assert.ok(taggedWith(op, [GRID_TAG, PILOT_TAG]) && !taggedWith(op, [GRID_TAG]));
});

test("grid, DCA and Trend run in a tab or the desktop app on Hyperliquid perps; desktop-only bots stay on desktop", () => {
  assert.equal(hostProblem("grid", "tab", ["BTC"]), null);
  assert.equal(hostProblem("grid", "desktop", ["BTC"]), null);
  assert.equal(hostProblem("dca", "tab", ["BTC"]), null);
  assert.equal(hostProblem("trend", "tab", ["BTC"]), null);
  assert.equal(hostProblem("dca", "desktop", ["BTC"]), null);
  assert.equal(hostProblem("trend", "desktop", ["BTC"]), null);
  assert.equal(hostProblem("copy", "tab", ["BTC"]), "HOST");
});

test("five steps to start, each only after the one before; other parameters after the test — the test again", () => {
  const p = { bot: null, paramsHash: null, testedHash: null, mandateProblem: null, mandateRead: false, signed: false };
  assert.equal(launchStep(p), "bot");
  assert.equal(launchStepOpen("params", p), false);
  assert.equal(launchStep({ ...p, bot: "dca" }), "params");
  const typed = { ...p, bot: "dca", paramsHash: "0xa" };
  assert.equal(launchStep(typed), "test");
  assert.equal(launchStepOpen("mandate", typed), false, "no mandate before the test");
  const tested = { ...typed, testedHash: "0xa" };
  assert.equal(launchStep(tested), "mandate");
  assert.equal(launchStep({ ...tested, paramsHash: "0xb" }), "test", "the parameters changed: the test is not theirs");
  assert.equal(launchStep({ ...tested, mandateRead: true, mandateProblem: "RISK" }), "mandate", "a worst case above the limit holds it");
  const read = { ...tested, mandateRead: true };
  assert.equal(launchStep(read), "sign");
  assert.ok(launchStepOpen("bot", read) && launchStepOpen("sign", read));
  assert.equal(launchReady(read), false, "not signed yet");
  assert.equal(launchReady({ ...read, signed: true }), true);
});

// ---------- the signer: NEVER, the bot's actions, the market ----------

test("the signer refuses every action of NEVER by name — nothing is signed", async () => {
  let signed = 0;
  const sign = gatedSign(async () => ((signed += 1), { nonce: 1, signature: { r: "0x", s: "0x", v: 27 } }), () => gate());
  for (const type of NEVER) {
    const refusal = pilotSignProblem({ type, destination: ACCOUNT, amount: "1" }, gate());
    assert.equal(refusal?.layer, "NEVER", type);
    await assert.rejects(sign({ type, destination: ACCOUNT, amount: "1" }, null), (e) => e instanceof PilotRefused && e.refusal.code === "NEVER");
  }
  assert.equal(signed, 0);
  assert.ok(NEVER.includes("withdraw3") && NEVER.includes("usdSend") && NEVER.includes("approveAgent"));
});

test("an action outside the bot's six, or of the wrong shape, is refused by botActionProblem", () => {
  assert.equal(pilotSignProblem({ type: "evmUserModify", usingBigBlocks: true }, gate())?.layer, "ACTION");
  const place = placeAction(dcaBuy());
  assert.equal(pilotSignProblem({ ...place, extra: 1 }, gate())?.layer, "ACTION", "a field the key never signs");
  assert.equal(pilotSignProblem({ type: "order", orders: [], grouping: "na" }, gate())?.code, "ACTION", "no orders");
  assert.equal(pilotSignProblem({ ...place, grouping: "positionTpsl" }, gate())?.code, "GROUPING", "never a stop on the person's whole position");
  assert.equal(pilotSignProblem({ ...place, builder: { b: ACCOUNT, f: 10 } }, gate())?.code, "BUILDER");
  assert.equal(pilotSignProblem({ ...place, builder: { b: "0x9999999999999999999999999999999999999999", f: 10 } }, gate()), null, "RXN's builder rides");
});

test("an entry on a market the engine does not list now is refused by marketRefusal; an unread market is never guessed", () => {
  const thin = { ...BTC, facts: { ...BTC.facts, openInterestUsd: OWN_PERPS.openInterestUsd - 1 } };
  assert.deepEqual(pilotSignProblem(placeAction(dcaBuy()), gate({ markets: [thin] })), { layer: "MARKET", code: "OPEN_INTEREST", words: "BTC is off the bots’ list now (OPEN_INTEREST)." });
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({ markets: [{ ...BTC, facts: { ...BTC.facts, depthUsd: 1000 } }] }))?.code, "DEPTH");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({ markets: [{ ...BTC, facts: null }] }))?.code, "UNREAD");
  assert.equal(pilotSignProblem(placeAction(dcaBuy(), 1, 7), gate())?.code, "UNKNOWN", "an asset the signer does not know");
  assert.equal(pilotSignProblem(placeAction(dcaBuy(), 1, 1), gate())?.code, "MARKET", "ETH is listed, but not this run's market");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate()), null, "BTC with its facts now: it goes");
});

// ---------- the mandate ----------

test("the mandate refuses — the loss limit, the pace, the day, leverage, a revoked or ended run, another key — and the refusal names it", () => {
  const big = placeAction(dcaBuy({ size: 0.006 }));
  const loss = pilotSignProblem(big, gate());
  assert.equal(loss?.layer, "MANDATE");
  assert.equal(loss?.code, "LOSS");
  assert.match(loss.words, /loss limit/);
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { usage: { ...FRESH, opensLastHour: 6 } }))?.code, "PACE");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { usage: { ...FRESH, dayLostUsd: 25 } }))?.code, "DAILY");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { usage: { ...FRESH, lostUsd: 99 } }))?.code, "LOSS");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { leverage: 2 }))?.code, "LEVERAGE");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { revoked: new Set([revokedKey(ACCOUNT, RUN)]) }))?.code, "REVOKED");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({ now: NOW + 8 * DAY }))?.code, "ENDED");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { venue: { ...VENUE, agent: ACCOUNT.replace("1", "3") } }))?.code, "AGENT", "a mandate for another key");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { venue: { ...VENUE, network: "mainnet" } }))?.code, "NETWORK");
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { opens: false }))?.code, "STOPPED", "the switch off, the run stopping, or another executor holding it");
});

test("the orders of one action count on top of each other — two that fit alone may not fit together", () => {
  const one = dcaBuy({ size: 0.0025 });
  const alone = toStopUsd(100_000, 80_000, 0.0025, 0.00065);
  assert.ok(alone < 100 && alone * 2 > 100, `${alone}`);
  assert.equal(pilotSignProblem(placeAction(one), gate()), null);
  const two = { type: "order", orders: [...placeAction(one).orders, ...placeAction(one, 2).orders], grouping: "normalTpsl" };
  assert.equal(pilotSignProblem(two, gate())?.code, "LOSS");
});

test("a way out is never stopped — a close, a cancel, a stop moved, margin in — with the run revoked, ended, at its loss or the switch off", () => {
  const stopped = gate({ now: NOW + 9 * DAY }, { revoked: new Set([revokedKey(ACCOUNT, RUN)]), usage: { ...FRESH, lostUsd: 500, dayLostUsd: 500, opensLastHour: 99 }, opens: false });
  const close = { type: "order", orders: [wire({ isBuy: false, price: "73600", size: "0.0002", reduceOnly: true, kind: { limit: { tif: "Ioc" } } }, legCloid(pilotOperation(RUN, 9), 0))], grouping: "na" };
  assert.equal(pilotSignProblem(close, stopped), null);
  assert.equal(pilotSignProblem(cancelByCloidAction([{ asset: 0, cloid: pilotOperation(RUN, 3) }]), stopped), null);
  assert.equal(pilotSignProblem(cancelAction([{ asset: 0, oid: 77 }]), stopped), null, "an oid the run placed");
  const moved = modifyAction(legCloid(pilotOperation(RUN, 3), 1), wire(movedStop({ long: true, stop: 85_000, size: 0.0002, szDecimals: 5 })), true);
  assert.equal(pilotSignProblem(moved, stopped), null);
  assert.equal(pilotSignProblem({ type: "updateIsolatedMargin", asset: 0, isBuy: true, ntli: 5_000_000 }, stopped), null);
  /* With no run at all («Stop all»): its closes go, nothing opens. */
  assert.equal(pilotSignProblem(close, gate({ run: null })), null);
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({ run: null }))?.code, "NO_RUN");
});

test("a bot never touches the person's own: their orders, their other markets, margin out, cross", () => {
  assert.equal(pilotSignProblem(cancelByCloidAction([{ asset: 0, cloid: `0x${"5".repeat(32)}` }]), gate())?.code, "NOT_OWN");
  assert.equal(pilotSignProblem(cancelByCloidAction([{ asset: 0, cloid: `0x${GUARD_TAG}${"0".repeat(16)}` }]), gate())?.code, "NOT_OWN", "never the Guard");
  assert.equal(pilotSignProblem(cancelAction([{ asset: 0, oid: 12 }]), gate())?.code, "NOT_OWN");
  assert.equal(pilotSignProblem(cancelByCloidAction([{ asset: 0, cloid: `0x${GRID_TAG}${"0".repeat(18)}` }]), gate()), null, "a grid's line — a bot's");
  const close = { type: "order", orders: [wire({ asset: 1, isBuy: false, price: "3000", size: "0.1", reduceOnly: true, kind: { limit: { tif: "Ioc" } } })], grouping: "na" };
  assert.equal(pilotSignProblem(close, gate())?.code, "MARKET", "a close on the person's ETH");
  assert.equal(pilotSignProblem({ type: "updateIsolatedMargin", asset: 0, isBuy: true, ntli: -5 }, gate())?.code, "MARGIN_OUT");
  assert.equal(pilotSignProblem({ type: "updateLeverage", asset: 0, isCross: true, leverage: 1 }, gate())?.code, "CROSS");
  assert.equal(pilotSignProblem({ type: "updateLeverage", asset: 0, isCross: false, leverage: 3 }, gate())?.code, "LEVERAGE");
  assert.equal(pilotSignProblem({ type: "updateLeverage", asset: 0, isCross: false, leverage: 1 }, gate()), null);
  const entryMoved = modifyAction(pilotOperation(RUN, 3), wire({ isBuy: true, price: "99000", size: "0.0002", reduceOnly: false, kind: { limit: { tif: "Alo" } } }));
  assert.equal(pilotSignProblem(entryMoved, gate())?.code, "MODIFY_OPENS");
});

// ---------- a stop at the fill ----------

test("an entry without its stop in the same action is refused — the stop must stand on Hyperliquid the moment it fills", () => {
  const entry = dcaBuy();
  const bare = { type: "order", orders: [placeAction(entry).orders[0]], grouping: "na" };
  assert.deepEqual(pilotSignProblem(bare, gate()), { layer: "GUARD", code: "NO_STOP", words: "An entry goes with its stop in the same action, so the stop stands on Hyperliquid the moment it fills." });
  const notGrouped = { ...placeAction(entry), grouping: "na" };
  assert.equal(pilotSignProblem(notGrouped, gate())?.code, "NO_STOP", "a stop not grouped with its entry waits for nothing — it is no stop at the fill");
  const half = placeAction({ ...entry, orders: [entry.orders[0], { ...entry.orders[1], size: "0.0001" }] });
  assert.equal(pilotSignProblem(half, gate())?.code, "NO_STOP", "a stop of half the entry");
  const sameSide = placeAction({ ...entry, orders: [entry.orders[0], { ...entry.orders[1], isBuy: true }] });
  assert.equal(pilotSignProblem(sameSide, gate())?.code, "NO_STOP");
  const beyond = placeAction(dcaBuy({ stop: 79_000 }));
  assert.equal(pilotSignProblem(beyond, gate())?.code, "STOP_BEYOND_LINE", "under a long's stop line");
  const trigger = { type: "order", orders: [wire({ isBuy: true, price: "101000", size: "0.0002", reduceOnly: false, kind: { trigger: { isMarket: true, triggerPx: "100000", tpsl: "tp" } } }), placeAction(entry).orders[1]], grouping: "normalTpsl" };
  assert.equal(pilotSignProblem(trigger, gate())?.code, "TRIGGER_OPENS");
  assert.equal(pilotSignProblem(placeAction(entry), gate()), null, "the entry and its stop leg together");
});

test("a trend's entry goes at the market with its ATR stop in the same action; the stop's leg is reduce-only, the whole size", () => {
  const m = mandate({ strategy: { id: "trend", version: 1, paramsHash: HASH }, stopLine: null, riskPerTradeUsd: 10 });
  const place = entryWithStop({ isBuy: false, price: 100_000, size: 0.0004, tif: "Ioc", stop: 102_000, szDecimals: 5 });
  assert.deepEqual(place.orders.map((o) => [o.isBuy, o.reduceOnly, "trigger" in o.kind]), [[false, false, false], [true, true, true]]);
  assert.equal(place.orders[1].size, place.orders[0].size);
  assert.equal(place.grouping, "normalTpsl");
  assert.equal(pilotSignProblem(placeAction(place), gate({}, { mandate: m, leverage: 3 })), null);
  const big = entryWithStop({ isBuy: false, price: 100_000, size: 0.006, tif: "Ioc", stop: 102_000, szDecimals: 5 });
  assert.equal(pilotSignProblem(placeAction(big), gate({}, { mandate: m, leverage: 3 }))?.code, "PER_TRADE");
  assert.equal(entryWithStop({ isBuy: true, price: 100, size: 1, tif: "Ioc", stop: 101, szDecimals: 2 }), null, "a stop above a long's entry");
  assert.equal(entryWithStop({ isBuy: true, price: 100, size: 0.05, tif: "Ioc", stop: 90, szDecimals: 2 }), null, "under $10");
});

test("the signer stands in the signing call itself: the intent engine's action goes through it, a refusal signs nothing and is told", async () => {
  const key = `0x${"4".repeat(64)}`;
  let signed = 0;
  const told = [];
  let now = gate();
  const sign = gatedSign(
    async (action, expiresAfter) => {
      signed += 1;
      return { nonce: 1, signature: await signAgentAction(key, action, 1, "Testnet", expiresAfter) };
    },
    () => now,
    (refusal) => told.push(refusal.code),
  );
  const entry = dcaBuy();
  const spec = { kind: "place", grouping: "normalTpsl", builder: null, orders: entry.orders.map((o) => ({ asset: 0, coin: "BTC", szDecimals: 5, ...o })) };
  const id = pilotOperation(RUN, 4);
  const action = intentAction({ id, spec });
  await sign(action, null);
  assert.equal(signed, 1);
  now = gate({}, { usage: { ...FRESH, lostUsd: 100 } });
  await assert.rejects(sign(action, null), PilotRefused);
  assert.equal(signed, 1, "nothing signed");
  assert.deepEqual(told, ["LOSS"]);
  /* The engine itself, with the gated signer as its io: the refused order is never posted. */
  let posted = 0;
  const engine = new IntentEngine({ user: ACCOUNT, sign, post: async () => ((posted += 1), { status: "ok" }), info: async () => null, now: () => NOW, sleep: async () => {} });
  await assert.rejects(engine.run(spec, { market: { szDecimals: 5 } }, pilotOperation(RUN, 5)));
  assert.equal(posted, 0);
  await assert.rejects(sign(null, null), (e) => e.refusal.layer === "ACTION");
  const none = gatedSign(async () => ({ nonce: 1, signature: { r: "0x", s: "0x", v: 27 } }), () => null);
  await assert.rejects(none(action, null), (e) => e.refusal.code === "NO_GATE");
});

// ---------- «Stop all», one executor, what the mandate counts ----------

test("«Stop all» from Hyperliquid's list: every bot order that could open goes; the bots' reduce-only stops stay; the person's and the Guard are never touched", () => {
  const run = (seq, leg = 0) => legCloid(pilotOperation(RUN, seq), leg);
  const orders = [
    { coin: "BTC", oid: 1, cloid: run(1), side: "buy", size: 0.0002, reduceOnly: false, trigger: false },
    { coin: "BTC", oid: 2, cloid: run(1, 1), side: "sell", size: 0.0002, reduceOnly: true, trigger: true, tpsl: "sl" },
    { coin: "ETH", oid: 3, cloid: `0x${GRID_TAG}aabbcc001122334400`, side: "buy", size: 0.01, reduceOnly: false, trigger: false },
    { coin: "ETH", oid: 4, cloid: `0x${GRID_TAG}aabbcc001122334401`, side: "sell", size: 0.01, reduceOnly: true, trigger: false },
    { coin: "BTC", oid: 5, cloid: `0x${GUARD_TAG}${"0".repeat(16)}`, side: "sell", size: 0.0002, reduceOnly: true, trigger: true, tpsl: "sl" },
    { coin: "BTC", oid: 6, cloid: null, side: "buy", size: 0.001, reduceOnly: false, trigger: false },
    { coin: "SOL", oid: 7, cloid: `0x${"7".repeat(32)}`, side: "sell", size: 1, reduceOnly: false, trigger: false },
  ];
  const plan = stopAllPlan(orders, [PILOT_TAG, GRID_TAG]);
  assert.deepEqual(plan.cancel.map((o) => o.oid), [1, 3, 4]);
  assert.deepEqual(plan.keep.map((o) => o.oid), [2]);
  /* And its cancels pass the signer with no run: a way out. */
  const action = cancelByCloidAction(plan.cancel.map((o) => ({ asset: o.coin === "BTC" ? 0 : 1, cloid: o.cloid })));
  assert.equal(pilotSignProblem(action, gate({ run: null })), null);
});

test("«Stop all», its second step: the bots' positions close reduce-only within 8 % of the mark; the person's own markets stay", () => {
  const out = closeOrders(
    [
      { coin: "BTC", size: 0.0003, mark: 100_000, szDecimals: 5 },
      { coin: "ETH", size: -0.5, mark: 3_000, szDecimals: 4 },
      { coin: "SOL", size: 10, mark: 150, szDecimals: 2 },
      { coin: "DOGE", size: 0, mark: 0.2, szDecimals: 0 },
    ],
    new Set(["BTC", "ETH", "DOGE"]),
  );
  assert.deepEqual(out, [
    { coin: "BTC", isBuy: false, price: String(100_000 * (1 - CLOSE_BAND)), size: "0.0003" },
    { coin: "ETH", isBuy: true, price: String(3_000 * (1 + CLOSE_BAND)), size: "0.5" },
  ]);
});

test("one executor: an order of the run that this executor did not write down means another drives it", () => {
  const mine = legCloid(pilotOperation(RUN, 1), 0);
  const theirs = legCloid(pilotOperation(RUN, 2), 0);
  const other = legCloid(pilotOperation("0xfedcba9876543210", 1), 0);
  const orders = [mine, theirs, other, null].map((cloid, i) => ({ coin: "BTC", oid: i, cloid, side: "buy", size: 1, reduceOnly: false, trigger: false }));
  assert.deepEqual(fenceProblem(RUN, orders, new Set([mine])), [theirs]);
  assert.deepEqual(fenceProblem(RUN, orders, new Set([mine, theirs])), []);
});

test("what the mandate counts: fills less both fees, funding, the deepest fall, the position to its stop and each resting entry to its own", () => {
  const open = openRisk({ coins: 0.001, mark: 90_000, stop: 80_000, resting: [{ price: 85_000, size: 0.001, stop: 80_000 }], exitRate: 0.00065 });
  assert.ok(Math.abs(open.riskUsd - (toStopUsd(90_000, 80_000, 0.001, 0.00065) + toStopUsd(85_000, 80_000, 0.001, 0.00065))) < 1e-9);
  assert.equal(open.notionalUsd, 175);
  assert.equal(openRisk({ coins: 0.001, mark: 90_000, stop: null, resting: [], exitRate: 0 }).riskUsd, 90, "no stop known: all of it");
  const usage = pilotUsage(mandate(), {
    fills: [
      { time: NOW - 1000, closedPnl: 0, fee: 0.02, builderFee: 0.01, key: "1:1" },
      { time: NOW - 500, closedPnl: -4, fee: 0.02, builderFee: 0.01, key: "2:2" },
    ],
    funding: [{ time: NOW - 100, usdc: -0.5, key: "h1" }],
    open: { coins: 0, mark: 90_000, stop: 80_000, resting: [], exitRate: 0.00065 },
    opens: [NOW - 10, NOW - 4_000_000],
    now: NOW,
  });
  assert.ok(Math.abs(usage.lostUsd - 4.56) < 1e-9, String(usage.lostUsd));
  assert.equal(usage.opensLastHour, 1);
});

// ---------- A held position keeps its stop ----------

const heldBtc = (coins, stops) => new Map([["BTC", { coins, stops }]]);
const STOP = { oid: 41, cloid: legCloid(pilotOperation(RUN, 1), 1), triggerPx: 80_000, size: 0.0004, isBuy: false, tpsl: "sl" };

test("a held position keeps its stop: it only tightens, never shrinks under the position, and is cancelled only while others cover it", () => {
  const g = (stops = [STOP], coins = 0.0004) => gate({ held: heldBtc(coins, stops) });
  const move = (stop, size = 0.0004) => modifyAction(STOP.cloid, wire(movedStop({ long: true, stop, size, szDecimals: 5 })), true);
  assert.equal(pilotSignProblem(move(85_000), g()), null, "up, for a long: closer");
  assert.equal(pilotSignProblem(move(79_000), g())?.code, "STOP_LOOSER");
  assert.equal(pilotSignProblem(move(85_000, 0.0002), g())?.code, "STOP_SIZE");
  const sameSide = modifyAction(STOP.cloid, wire({ isBuy: true, price: "88000", size: "0.0004", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "80000", tpsl: "sl" } } }), true);
  assert.equal(pilotSignProblem(sameSide, g())?.code, "STOP_SIDE");
  assert.equal(pilotSignProblem(move(85_000), g([{ ...STOP, triggerPx: null }]))?.code, "STOP_UNKNOWN", "where it stands not shown yet: it stays");
  assert.equal(pilotSignProblem(move(79_000), g([STOP], 0)), null, "nothing held: a stop moves freely");
  const cancel = cancelByCloidAction([{ asset: 0, cloid: STOP.cloid }]);
  assert.equal(pilotSignProblem(cancel, g())?.code, "STOP_HELD");
  assert.equal(pilotSignProblem(cancel, g([STOP], 0)), null, "flat: its leftover stop goes");
  assert.equal(pilotSignProblem(cancel, g([STOP, { ...STOP, oid: 42, cloid: null }])), null, "another stop still covers it");
  assert.equal(pilotSignProblem(cancel, g([STOP, { ...STOP, oid: 43, cloid: null, triggerPx: 120_000, tpsl: "tp" }]))?.code, "STOP_HELD", "a take-profit left covers nothing");
  assert.equal(pilotSignProblem(cancelAction([{ asset: 0, oid: 77 }]), gate({ held: heldBtc(0.0004, [{ ...STOP, oid: 77 }]) }))?.code, "STOP_HELD", "by oid too");
  /* «Stop all» cancels entries only: with the position held, its stops untouched, it goes. */
  const entry = cancelByCloidAction([{ asset: 0, cloid: pilotOperation(RUN, 2) }]);
  assert.equal(pilotSignProblem(entry, gate({ run: null, held: heldBtc(0.0004, [STOP]) })), null);
});

test("an entry opens only at Hyperliquid's leverage read on the market; unread or not isolated — nothing opens", () => {
  assert.equal(pilotSignProblem(placeAction(dcaBuy()), gate({}, { leverage: null }))?.code, "LEVERAGE_UNREAD");
  const close = { type: "order", orders: [wire({ isBuy: false, price: "73600", size: "0.0002", reduceOnly: true, kind: { limit: { tif: "Ioc" } } })], grouping: "na" };
  assert.equal(pilotSignProblem(close, gate({}, { leverage: null })), null, "a way out still goes");
});

test("a stop on every fill: what the stops cover — reduce-only triggers on the losing side, not the Guard's — and what is left bare", () => {
  const order = (over) => ({ coin: "BTC", oid: 1, cloid: null, side: "sell", size: 0.0002, reduceOnly: true, trigger: true, tpsl: "sl", triggerPx: 80_000, ...over });
  assert.deepEqual(stopCoverage({ coins: 0.0004, orders: [order()], bound: 80_000 }), { covered: 0.0002, shortfall: 0.0002 });
  assert.equal(stopCoverage({ coins: 0.0004, orders: [order(), order({ oid: 2 })], bound: 80_000 }).shortfall, 0);
  assert.equal(stopCoverage({ coins: 0.0004, orders: [order({ cloid: `0x${GUARD}${"0".repeat(16)}`, size: 1 })], bound: 80_000 }).shortfall, 0.0004, "the Guard's is not the bot's");
  assert.equal(stopCoverage({ coins: 0.0004, orders: [order({ triggerPx: 70_000, size: 1 })], bound: 80_000 }).shortfall, 0.0004, "beyond the stop line is not its stop");
  assert.equal(stopCoverage({ coins: 0.0004, orders: [order({ reduceOnly: false, size: 1 })], bound: 80_000 }).shortfall, 0.0004);
  assert.equal(stopCoverage({ coins: -0.5, orders: [order({ side: "buy", size: 0.5, triggerPx: 3_300 })], bound: 3_300 }).shortfall, 0, "a short's stop buys");
  assert.deepEqual(stopCoverage({ coins: 0, orders: [], bound: null }), { covered: 0, shortfall: 0 });
  /* A take-profit is no stop, nor a trigger Hyperliquid did not name. */
  assert.equal(stopCoverage({ coins: 0.0004, orders: [order({ tpsl: "tp", triggerPx: 120_000, size: 1 })], bound: 80_000 }).shortfall, 0.0004, "a take-profit above the stop line covers nothing");
  assert.equal(stopCoverage({ coins: 0.0004, orders: [order({ tpsl: null, size: 1 }), order({ tpsl: undefined, size: 1 })], bound: 80_000 }).shortfall, 0.0004, "a trigger not named a stop is not one");
  assert.deepEqual(["stopMarket", "stopLimit", "takeProfitMarket", "takeProfitLimit", "trailing", "limit"].map(tpslOf), ["sl", "sl", "tp", "tp", null, null]);
  assert.equal(isStop(order()), true);
});

test("the engine's arithmetic of a run: RXN's rates from their one source, what a DCA may hold, its reserve, a run's money, its result, the loss limit used", () => {
  const r = botRates({ venueMaker: 0.00015, venueTaker: 0.00045, makerTenths: 10, takerTenths: 20 });
  assert.ok(Math.abs(r.maker - 0.00025) < 1e-12 && Math.abs(r.taker - 0.00065) < 1e-12 && r.rxnMaker === 0.0001 && r.rxnTaker === 0.0002);
  const p = { coin: "BTC", szDecimals: 5, amountUsd: 12, everyHours: 1, buys: 2, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1, priceCap: 110_000, stopLine: 80_000 };
  assert.equal(dcaHeld(p), 37, "$12 × 2, each raised a lot at the cap ($1.10), and one $10 order more");
  assert.equal(dcaReserveCoins(p), 24 / 80_000);
  assert.equal(trendNotional(50), 1000);
  const money = runMoney([{ time: 1, closedPnl: 2, fee: 0.1, builderFee: 0.05, key: "a" }, { time: 2, closedPnl: -1, fee: 0.1, builderFee: 0.05, key: "b" }], [{ time: 3, usdc: -0.2, key: "f" }]);
  assert.ok(Math.abs(money.fees - 0.3) < 1e-12 && Math.abs(money.realised - 0.5) < 1e-12 && Math.abs(money.funding + 0.2) < 1e-12);
  assert.deepEqual(runResult({ realised: 0.5, coins: 0.001, entry: 100_000, mark: 101_000 }), { unrealised: 1, net: 1.5 });
  assert.deepEqual(runResult({ realised: 0.5, coins: 0, entry: null, mark: 101_000 }), { unrealised: 0, net: 0.5 });
  assert.deepEqual(lossUsed({ lostUsd: 10, openRiskUsd: 15 }, 50), { usd: 25, share: 0.5, lost: 10, risk: 15 }, "what was lost and what stands at risk now — each said apart");
  assert.equal(lossUsed({ lostUsd: 40, openRiskUsd: 40 }, 50).share, 1);
});

// ---------- No stop left behind; a stop found by its price ----------

test("a run's stops on the list: by its cloid, or — Hyperliquid not keeping a stop leg's cloid — with none at a price the run set; never a take-profit, another run's, or the person's at a price of their own", () => {
  const o = (over) => ({ coin: "BTC", oid: 1, cloid: null, side: "sell", size: 0.0002, reduceOnly: true, trigger: true, tpsl: "sl", triggerPx: 80_000, ...over });
  const mine = o({ oid: 1, cloid: legCloid(pilotOperation(RUN, 2), 1) });
  const bare = o({ oid: 2 });
  const persons = o({ oid: 3, triggerPx: 79_500 });
  const tp = o({ oid: 4, tpsl: "tp", triggerPx: 80_000 });
  const others = o({ oid: 5, cloid: legCloid(pilotOperation("0xfedcba9876543210", 2), 1) });
  const eth = o({ oid: 6, coin: "ETH" });
  const found = runStops([mine, bare, persons, tp, others, eth], { runId: RUN, coin: "BTC", prices: [80_000] });
  assert.deepEqual(found.map((x) => x.oid), [1, 2]);
  assert.deepEqual(runStops([mine, bare], { runId: RUN, coin: "BTC", prices: [] }).map((x) => x.oid), [1], "no price set: only by its cloid");
});

test("the bots' stops left with nothing to stop, by their tag: on a flat market, of a run not live here, with nothing of it resting that could open", () => {
  const stop = (run, coin = "BTC", oid = 1) => ({ coin, oid, cloid: legCloid(pilotOperation(run, 2), 1), side: "sell", size: 0.0002, reduceOnly: true, trigger: true, tpsl: "sl", triggerPx: 80_000 });
  const OTHER = "0xfedcba9876543210";
  const flat = new Map();
  assert.deepEqual(leftStops([stop(RUN)], flat, new Set()).map((o) => o.oid), [1]);
  assert.deepEqual(leftStops([stop(RUN)], new Map([["BTC", 0.0002]]), new Set()), [], "something held: its stop stays");
  assert.deepEqual(leftStops([stop(RUN)], flat, new Set([RUN])), [], "a live run's stop line before its first buy stays");
  const entry = { coin: "BTC", oid: 9, cloid: pilotOperation(RUN, 3), side: "buy", size: 0.0002, reduceOnly: false, trigger: false };
  assert.deepEqual(leftStops([stop(RUN), entry], flat, new Set()), [], "an entry of it still resting: a fill on its way would need it");
  assert.deepEqual(leftStops([stop(RUN), stop(OTHER, "ETH", 2), { ...stop(RUN), cloid: null, oid: 3 }], new Map([["ETH", -1]]), new Set()).map((o) => o.oid), [1], "another market held; the person's untagged stop never");
});

test("the arithmetic the page used to do: a DCA's cap and stop line until the person sets them, what a run holds by its own count", () => {
  assert.deepEqual(dcaDefaults(100_000, 5), { priceCap: 110_000, stopLine: 85_000 });
  assert.deepEqual(heldByRun({ dca: { coins: 0.0004, cost: 40 }, stopLine: 80_000, trend: null }), { coins: 0.0004, entry: 100_000, stop: 80_000 });
  assert.deepEqual(heldByRun({ dca: { coins: 0, cost: 0 }, stopLine: 80_000, trend: null }), { coins: 0, entry: null, stop: 80_000 });
  assert.deepEqual(heldByRun({ dca: null, stopLine: null, trend: { position: { side: "short", entry: 3_000, size: 0.5, stop: 3_100 } } }), { coins: -0.5, entry: 3_000, stop: 3_100 });
  assert.deepEqual(heldByRun({ dca: null, stopLine: null, trend: { position: null } }), { coins: 0, entry: null, stop: null });
});

test("Earnings Guard and two legs only in the desktop app; a HIP-3 market never from a tab, whatever the bot", () => {
  for (const bot of ["earnings", "legs"]) {
    assert.equal(hostProblem(bot, "tab", ["BTC"]), "HOST", bot);
    assert.equal(hostProblem(bot, "desktop", ["xyz:NVDA"]), null, bot);
  }
  assert.equal(hostProblem("grid", "tab", ["xyz:NVDA"]), "HOST", "a grid in a tab: own perps only");
  assert.equal(hostProblem("grid", "tab", ["BTC"]), null);
});

test("one action, one dex and one builder rate — two legs on two dexes or two rates go as two actions", () => {
  const XYZ = { asset: 110_001, coin: "xyz:NVDA", facts: null, growth: true };
  const AMD = { asset: 110_002, coin: "xyz:AMD", facts: null, growth: false };
  const two = (a, b) => ({ type: "order", orders: [wire({ asset: a, isBuy: true, price: "200", size: "1", reduceOnly: true, kind: { limit: { tif: "Ioc" } } }), wire({ asset: b, isBuy: false, price: "150", size: "1", reduceOnly: true, kind: { limit: { tif: "Ioc" } } })], grouping: "na" });
  const g = gate({ markets: [BTC, ETH, XYZ, AMD], run: null });
  assert.equal(pilotSignProblem(two(0, 110_001), g)?.code, "DEX_MIXED", "Hyperliquid's own perps and a HIP-3 dex");
  assert.equal(pilotSignProblem(two(110_001, 110_002), g)?.code, "RATE_MIXED", "one dex, 0.5 bps and 2 bps");
  assert.equal(pilotSignProblem(two(0, 1), g), null, "one dex, one rate: the exits of a pair go together");
});

// ---------- the builder's rate, the executor's host, the Guard's band — at the signer ----------

const RXN = "0x9999999999999999999999999999999999999999";
const ioc = (asset, isBuy, price, size, reduceOnly = true) => wire({ asset, isBuy, price, size, reduceOnly, kind: { limit: { tif: "Ioc" } } });
const alo = (asset, isBuy, price, size, reduceOnly = true) => wire({ asset, isBuy, price, size, reduceOnly, kind: { limit: { tif: "Alo" } } });

test("a post-only order (1 bp) and one that takes (2 bps) under one builder fee are refused — on one dex, without growth mode too", () => {
  const g = gate({ run: null });
  const mixed = { type: "order", orders: [alo(0, false, "101000", "0.0002"), ioc(1, false, "3000", "0.01")], grouping: "na" };
  assert.equal(pilotSignProblem({ ...mixed, builder: { b: RXN, f: 10 } }, g)?.code, "RATE_MIXED", "ALO 1 bp and IOC 2 bps under f = 10");
  assert.equal(pilotSignProblem({ ...mixed, builder: { b: RXN, f: 20 } }, g)?.code, "RATE_MIXED", "… and under f = 20");
  assert.equal(pilotSignProblem(mixed, g)?.code, "RATE_MIXED", "two rates are two actions, a builder named or not");
  const sameMarket = { type: "order", orders: [alo(0, false, "101000", "0.0002"), ioc(0, false, "99000", "0.0002")], grouping: "na" };
  assert.equal(pilotSignProblem(sameMarket, g)?.code, "RATE_MIXED", "one market, two kinds");
  const two = { type: "order", orders: [ioc(0, false, "99000", "0.0002"), ioc(1, false, "3000", "0.01")], grouping: "na", builder: { b: RXN, f: 20 } };
  assert.equal(pilotSignProblem(two, g), null, "two takers, one rate: they go together");
});

test("the builder fee `f` is RXN's rate on the order's kind — 1 bp post-only, 2 bps taking, 0.5 bps in growth mode — never another", () => {
  const XYZ = { asset: 110_001, coin: "xyz:NVDA", facts: null, growth: true };
  const g = gate({ run: null, markets: [BTC, ETH, XYZ] });
  const at = (orders, f, grouping = "na") => ({ type: "order", orders, grouping, builder: { b: RXN, f } });
  /* An entry that rests, with its stop leg: the stop rides at its entry's rate. */
  const rests = placeAction(dcaBuy());
  assert.equal(pilotSignProblem({ ...rests, builder: { b: RXN, f: 10 } }, gate()), null, "a post-only entry and its stop: 1 bp");
  assert.deepEqual(pilotSignProblem({ ...rests, builder: { b: RXN, f: 20 } }, gate()), { layer: "ACTION", code: "RATE", words: "RXN’s rate on these orders is 10 tenths of a bp; the action names 20." });
  /* An entry that takes, with its stop. */
  const takes = placeAction(dcaBuy({ tif: "Ioc" }));
  assert.equal(pilotSignProblem({ ...takes, builder: { b: RXN, f: 20 } }, gate()), null, "an IOC entry and its stop: 2 bps");
  assert.equal(pilotSignProblem({ ...takes, builder: { b: RXN, f: 10 } }, gate())?.code, "RATE", "a taker at the post-only rate");
  /* A way out is held to it too: never more than RXN's rate. */
  assert.equal(pilotSignProblem(at([ioc(0, false, "99000", "0.0002")], 20), g), null);
  assert.equal(pilotSignProblem(at([ioc(0, false, "99000", "0.0002")], 50), g)?.code, "RATE", "an exit charged above 2 bps");
  assert.equal(pilotSignProblem(at([ioc(110_001, false, "180", "1")], 5), g), null, "growth mode: 0.5 bps");
  assert.equal(pilotSignProblem(at([ioc(110_001, false, "180", "1")], 20), g)?.code, "RATE", "growth mode at 2 bps");
  assert.equal(pilotSignProblem(at([alo(110_001, false, "200", "1")], 5), g), null, "growth mode: post-only is 0.5 bps too");
  /* A stop alone takes when it fires. */
  const stop = wire({ asset: 0, isBuy: false, price: "72000", size: "0.0002", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "80000", tpsl: "sl" } } });
  assert.equal(pilotSignProblem(at([stop], 20), g), null);
  assert.equal(pilotSignProblem(at([stop], 10), g)?.code, "RATE");
  assert.equal(pilotSignProblem({ type: "order", orders: [stop], grouping: "na" }, g), null, "no builder: RXN takes nothing, nothing to hold");
});

test("the signer holds an opening order to the executor's host — desktop-only bots or a HIP-3 market from a tab — whatever the page said; a way out still goes", () => {
  const entry = placeAction(dcaBuy());
  assert.equal(pilotSignProblem(entry, gate({ host: "desktop" })), null);
  assert.equal(pilotSignProblem(entry, gate({ host: "tab" })), null, "DCA on BTC may open from a browser tab");
  const legsMandate = mandate({ strategy: { id: "legs", version: 1, paramsHash: HASH }, markets: ["BTC"], stopLine: null });
  assert.deepEqual(pilotSignProblem(entry, gate({ host: "tab" }, { mandate: legsMandate })), { layer: "RUN", code: "HOST", words: "This bot does not open on BTC from here: it needs an executor that lives on with the page closed (the RXN desktop app)." });
  assert.equal(pilotSignProblem(entry, gate({ host: undefined }))?.code, "HOST", "a gate that does not say where it runs opens nothing");
  const close = { type: "order", orders: [ioc(0, false, "92000", "0.0002")], grouping: "na" };
  assert.equal(pilotSignProblem(close, gate({ host: "tab" })), null, "a way out goes from anywhere");
  /* A grid may run in a tab — but never on a HIP-3 market there. */
  const XYZ = { asset: 110_001, coin: "xyz:NVDA", facts: { coin: "xyz:NVDA", openInterestUsd: 2e9, dayVolumeUsd: 3e9, depthUsd: 5e7 } };
  const grid = mandate({ strategy: { id: "grid", version: 1, paramsHash: HASH }, markets: ["xyz:NVDA"], stopLine: 150 });
  const buy = placeAction(entryWithStop({ isBuy: true, price: 200, size: 0.1, tif: "Alo", stop: 180, szDecimals: 2 }), 1, 110_001);
  assert.equal(pilotSignProblem(buy, gate({ host: "tab", markets: [XYZ] }, { mandate: grid }))?.code, "HOST", "a HIP-3 market from a tab");
});

test("Earnings Guard's closes keep to its band — within 0.5 % of the mark read now; further, or on a mark not read, nothing closes", () => {
  const NVDA = { asset: 110_001, coin: "xyz:NVDA", facts: null, growth: true, mark: 200, szDecimals: 2 };
  const guard = mandate({ strategy: { id: "earnings", version: 1, paramsHash: HASH }, markets: ["xyz:NVDA"], stopLine: null, maxLeverage: 1 });
  const g = (over = {}) => gate({ markets: [{ ...NVDA, ...over }] }, { mandate: guard });
  const sell = (price) => ({ type: "order", orders: [ioc(110_001, false, price, "1")], grouping: "na", builder: { b: RXN, f: 5 } });
  const buy = (price) => ({ type: "order", orders: [ioc(110_001, true, price, "1")], grouping: "na", builder: { b: RXN, f: 5 } });
  assert.equal(guardLimit("sell", 200, 2), "199");
  assert.equal(pilotSignProblem(sell(guardLimit("sell", 200, 2)), g()), null, "the guard's own limit");
  assert.equal(pilotSignProblem(sell("199.6"), g()), null, "nearer the mark goes");
  assert.deepEqual(pilotSignProblem(sell("198.9"), g()), { layer: "GUARD", code: "BAND", words: "Earnings Guard closes within 0.5 % of the mark: this close reaches further." });
  assert.equal(pilotSignProblem(sell("150"), g())?.code, "BAND", "a close at any price is not the guard's");
  assert.equal(pilotSignProblem(buy("201"), g()), null, "a short's close: no higher than the band");
  assert.equal(pilotSignProblem(buy("201.1"), g())?.code, "BAND");
  assert.equal(pilotSignProblem(sell("199"), g({ mark: null }))?.code, "MARK_UNREAD", "a mark not read: it closes nothing it cannot hold to its band");
  assert.equal(pilotSignProblem(sell("199"), g({ szDecimals: undefined }))?.code, "MARK_UNREAD", "nor on a lot not read");
  assert.equal(pilotSignProblem(sell("199"), g({ mark: 210 }))?.code, "BAND", "the mark now, not the one the step saw");
  /* Its «protect» stop is a trigger at the market: held by the stop's own rules, not by the close's band. */
  const stop = { type: "order", orders: [wire({ asset: 110_001, isBuy: false, price: "171", size: "1", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "190", tpsl: "sl" } } })], grouping: "na" };
  assert.equal(pilotSignProblem(stop, g()), null);
  /* It never opens (the mandate's REDUCE_ONLY), and another bot's way out is not held to the Guard's band. */
  assert.notEqual(pilotSignProblem({ type: "order", orders: [ioc(110_001, true, "201", "1", false)], grouping: "na" }, g()), null, "an order that opens is never the guard's");
  assert.equal(pilotSignProblem({ type: "order", orders: [ioc(0, false, "92000", "0.0002")], grouping: "na" }, gate()), null, "a DCA's close at 8 % goes: a way out");
});

// ---------- The page's notes of the first live run ----------

test("the page's notes: the bots' list before a market's book is read — its day alone; and what each refusal measures against what the list asks", () => {
  const eth = { coin: "ETH", openInterestUsd: 1_170_000, dayVolumeUsd: 1_130_000, depthUsd: 5_500 };
  assert.equal(marketDayRefusal(eth), "OPEN_INTEREST", "testnet's ETH: too little open");
  assert.equal(marketDayRefusal({ ...eth, openInterestUsd: 6e6 }), "VOLUME");
  assert.equal(marketDayRefusal({ coin: "ETH", openInterestUsd: 6e6, dayVolumeUsd: 2e7 }), null, "its day passes: the book decides");
  assert.equal(marketRefusal({ coin: "ETH", openInterestUsd: 6e6, dayVolumeUsd: 2e7, depthUsd: 5_500 }), "DEPTH", "and the whole check still asks the book");
  assert.equal(marketDayRefusal({ coin: "abc:TSLA", openInterestUsd: 1e9, dayVolumeUsd: 1e9 }), "DEX", "a dex off the list is off before its day");
  assert.equal(marketDayRefusal({ coin: "*", openInterestUsd: 1e9, dayVolumeUsd: 1e9 }), "ANY");
  for (const facts of [eth, { ...eth, openInterestUsd: 6e6 }, { ...eth, openInterestUsd: 6e6, dayVolumeUsd: 2e7 }, BTC.facts]) assert.equal(marketRefusal(facts), marketDayRefusal(facts) ?? (facts.depthUsd >= OWN_PERPS.depthUsd ? null : "DEPTH"), "one list, read in two steps");
  assert.deepEqual(refusalMeasure("OPEN_INTEREST", eth), { have: 1_170_000, need: OWN_PERPS.openInterestUsd });
  assert.deepEqual(refusalMeasure("VOLUME", eth), { have: 1_130_000, need: OWN_PERPS.dayVolumeUsd });
  assert.deepEqual(refusalMeasure("DEPTH", eth), { have: 5_500, need: OWN_PERPS.depthUsd });
  assert.equal(refusalMeasure("DEX", eth), null, "a dex's refusal is no number");
  assert.deepEqual(OWN_PERPS, { openInterestUsd: 5_000_000, dayVolumeUsd: 10_000_000, depthUsd: 250_000 }, "the list's thresholds are unchanged");
});

test("the page's notes: the fills that are a run's — from its start until its market first holds nothing after it ended", () => {
  const END = NOW + 3 * 60_000;
  const buy = { time: NOW + 10_000, side: "buy", size: 0.0058 };
  const close = { time: END + 2_000, side: "sell", size: 0.0058 };
  assert.equal(runFillsEnd([buy], END, 0.0001), null, "still held after its end: all of them are its own so far, read again");
  assert.deepEqual(runFillsEnd([buy, close], END, 0.0001), { count: 2, at: close.time }, "«Stop all and close»: the close's fill is the run's");
  const later = { time: END + 3_600_000, side: "buy", size: 0.01 };
  assert.deepEqual(runFillsEnd([buy, close, later], END, 0.0001), { count: 2, at: close.time }, "what the person trades there after it went flat is not");
  assert.deepEqual(runFillsEnd([], END, 0.0001), { count: 0, at: END }, "ended before any fill");
  assert.deepEqual(runFillsEnd([later], END, 0.0001), { count: 0, at: END }, "flat at its end: nothing after it is its own");
  const stop = { time: END - 60_000, side: "sell", size: 0.0058 };
  assert.deepEqual(runFillsEnd([buy, stop, later], END, 0.0001), { count: 2, at: END }, "closed by its stop before it ended");
  const part = { time: END + 1_000, side: "sell", size: 0.003 };
  assert.equal(runFillsEnd([buy, part], END, 0.0001), null, "a part of the close: not flat yet");
  assert.deepEqual(runFillsEnd([buy, part, { time: END + 1_500, side: "sell", size: 0.0028 }], END, 0.0001), { count: 3, at: END + 1_500 });
});

test("the page's notes: what «Stop all» says it kept is what the list read last still holds — a stop Hyperliquid took off with the closed position is not kept", () => {
  const stop = (over = {}) => ({ coin: "ETH", oid: 1, cloid: `0x${PILOT_TAG}${RUN.slice(2)}00000100`, side: "sell", size: 0.0135, reduceOnly: true, trigger: true, tpsl: "sl", triggerPx: 1772.6, ...over });
  const tags = [PILOT_TAG, GRID_TAG];
  assert.equal(stopAllKept(2, [], 0, tags), 0, "the live run of 10.11: two stops before the close, none after it — none kept");
  assert.equal(stopAllKept(2, [stop(), stop({ oid: 2 })], 0, tags), 2, "«Stop all» alone: the positions and their stops stay");
  assert.equal(stopAllKept(2, [stop(), stop({ oid: 2 })], 2, tags), 0, "still listed when read, then taken off by the sweep");
  assert.equal(stopAllKept(1, [stop(), stop({ oid: 3, cloid: `0x${GUARD_TAG}0000000000000000` }), stop({ oid: 4, cloid: null })], 0, tags), 1, "the Guard's and the person's are not the bots'");
  assert.equal(stopAllKept(2, null, 1, tags), 1, "the last list not read: what the earlier one showed, less what went");
  assert.equal(stopAllKept(1, null, 3, tags), 0);
});

// ---------- A close Hyperliquid refused (a live run, 10.11.2026) ----------

test("a close refused: Hyperliquid's own answer says why — its oracle, its book, a part only — and a close is «closed» only when all of it filled", () => {
  /* The answer testnet gave «Stop all and close bot positions»: an `ok` action whose one order is an error. */
  const live = readAnswer({ status: "ok", response: { type: "order", data: { statuses: [{ error: "Price too far from oracle asset=4" }] } } });
  assert.equal(live.state, "rejected");
  assert.equal(closeOutcome({ asked: 0.0061, lot: 0.0001, said: live }), "ORACLE");
  const noMatch = readAnswer({ status: "ok", response: { type: "order", data: { statuses: [{ error: "Order could not immediately match against any resting orders. asset=4" }] } } });
  assert.equal(closeOutcome({ asked: 0.0061, lot: 0.0001, said: noMatch }), "BOOK");
  const whole = readAnswer({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.0061", avgPx: "2089.3", oid: 7 } }] } } });
  assert.equal(closeOutcome({ asked: 0.0061, lot: 0.0001, said: whole }), null, "all of it filled: closed");
  const part = readAnswer({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.0030", avgPx: "2089.3", oid: 8 } }] } } });
  assert.equal(closeOutcome({ asked: 0.0061, lot: 0.0001, said: part }), "BOOK", "the book took a part: the rest is still held");
  assert.equal(closeOutcome({ asked: 0.0061, lot: 0.0001, said: readAnswer({ status: "err", response: "User or API Wallet 0xabc does not exist." }) }), "VENUE");
  assert.equal(closeOutcome({ asked: 0.0061, lot: 0.0001, said: null }), "VENUE", "no answer at all");
  assert.equal(closeOutcome({ asked: 0.0061, lot: 0.0001, said: readAnswer({ status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 9 } }] } } }) }), "BOOK", "an order left resting closed nothing");
});

test("a close refused: what «Stop all and close» was asked to close is every position on a bot's market — whether or not an order could be drawn up for it", () => {
  const positions = [
    { coin: "ETH", size: 0.0061, mark: 2085, szDecimals: 4 },
    { coin: "BTC", size: -0.001, mark: null, szDecimals: 5 },
    { coin: "SOL", size: 3, mark: 160, szDecimals: 2 },
    { coin: "HYPE", size: 0, mark: 30, szDecimals: 2 },
  ];
  const bots = new Set(["ETH", "BTC", "HYPE"]);
  assert.deepEqual(closeAsked(positions, bots), ["ETH", "BTC"], "the person's SOL is never asked; a flat market is nothing to close");
  assert.deepEqual(closeOrders(positions, bots).map((o) => o.coin), ["ETH"], "BTC's mark is not read: no order — and the page must say so");
});

test("a run ended with its position still open: what its card counts — Hyperliquid's own word where the page read it, the run's count where it did not, nothing once settled", () => {
  assert.equal(heldAfterEnd({ settled: false, own: 0.0061, venue: 0.0061 }), 0.0061, "the close was refused: it still holds, and its way to the stop is still at risk");
  assert.equal(heldAfterEnd({ settled: false, own: 0.0061, venue: undefined }), 0.0061, "not read (another tab): its own count");
  assert.equal(heldAfterEnd({ settled: false, own: 0.0061, venue: 0 }), 0, "closed on Hyperliquid, its fills not counted yet: nothing is open");
  assert.equal(heldAfterEnd({ settled: false, own: 0.0061, venue: 0.003 }), 0.003, "closed in part");
  assert.equal(heldAfterEnd({ settled: false, own: 0.0061, venue: 0.02 }), 0.0061, "the person added by hand: the run's own, no more");
  assert.equal(heldAfterEnd({ settled: false, own: 0.0061, venue: -0.01 }), 0, "the other way: not the run's");
  assert.equal(heldAfterEnd({ settled: true, own: 0.0061, venue: 0.0061 }), 0, "settled: nothing, whatever stands there now");
  assert.equal(heldAfterEnd({ settled: false, own: -0.5, venue: -0.2 }), -0.2, "a trend's short");
  /* With what it holds counted, the loss limit says the risk again. */
  const m = mandate({ maxLossUsd: 30, stopLine: 1772.6 });
  const usage = pilotUsage(m, { fills: [], funding: [], open: { coins: heldAfterEnd({ settled: false, own: 0.0061, venue: 0.0061 }), mark: 2085, stop: 1772.6, resting: [], exitRate: 0 }, opens: [], now: NOW });
  assert.ok(lossUsed(usage, 30).risk > 1.8, "at risk if the stop is hit");
  const gone = pilotUsage(m, { fills: [], funding: [], open: { coins: heldAfterEnd({ settled: true, own: 0.0061, venue: 0 }), mark: 2085, stop: 1772.6, resting: [], exitRate: 0 }, opens: [], now: NOW });
  assert.equal(lossUsed(gone, 30).risk, 0);
});

// ---------- shadow in a browser tab ----------

test("in a tab: a DCA and a Trend run live and on paper from a browser tab on Hyperliquid perps; HIP-3 and desktop-only bots stay on desktop — and a paper gate never signs", async () => {
  for (const bot of ["dca", "trend"]) {
    assert.equal(hostProblem(bot, "tab", ["BTC"], "paper"), null, `${bot} in shadow from a tab`);
    assert.equal(hostProblem(bot, "tab", ["BTC"]), null, `${bot} live from a tab: exchange stops rest on Hyperliquid`);
    assert.equal(hostProblem(bot, "tab", ["BTC"], "live"), null);
    assert.equal(hostProblem(bot, "desktop", ["BTC"], "paper"), null);
  }
  assert.equal(hostProblem("dca", "tab", ["xyz:NVDA"], "paper"), "HOST", "a HIP-3 market never from a tab, on paper too");
  assert.equal(hostProblem("dca", "tab", ["xyz:NVDA"], "live"), "HOST", "a HIP-3 market never live from a tab");
  for (const bot of ["earnings", "legs", "copy"]) assert.equal(hostProblem(bot, "tab", ["BTC"], "paper"), "HOST", `${bot}: the desktop app's, on paper too`);
  /* The signer: a DCA entry from a tab passes the host check; a HIP-3 or desktop-only bot from a tab does not. */
  const entry = placeAction(dcaBuy());
  assert.equal(pilotSignProblem(entry, gate({ host: "tab", paper: true })), null);
  assert.equal(pilotSignProblem(entry, gate({ host: "tab" })), null);
  assert.equal(
    pilotSignProblem(entry, gate({ host: "tab" }, { mandate: mandate({ strategy: { id: "earnings", version: 1, paramsHash: HASH } }) }))?.code,
    "HOST",
  );
  /* A paper gate signs nothing, whatever the action: the live signer never runs under a shadow's word. */
  let signed = 0;
  const sign = gatedSign(async () => ((signed += 1), { nonce: 1, signature: { r: "0x", s: "0x", v: 27 } }), () => gate({ host: "desktop", paper: true }));
  await assert.rejects(sign(entry, null), (e) => e instanceof PilotRefused && e.refusal.code === "PAPER_GATE");
  const close = { type: "order", orders: [ioc(0, false, "92000", "0.0002")], grouping: "na" };
  await assert.rejects(sign(close, null), (e) => e instanceof PilotRefused && e.refusal.code === "PAPER_GATE", "not a way out either");
  assert.equal(signed, 0);
});
