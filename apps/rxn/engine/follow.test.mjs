import assert from "node:assert/strict";
import test from "node:test";
import { privateKeyToAccount } from "viem/accounts";

import { BOT_ACTIONS, COPY_ACTIONS, NEVER, botActionsOf } from "./allow.ts";
import { copyPlan } from "./copy.ts";
import { COPYABLE, copyableLive, copyableProblem, copyableRevokeTypedData, copyableTypedData, draftCopyable } from "./copyable.ts";
import { copyableRevokeSigned, signedCopyableProblem } from "./copyable-sign.ts";
import {
  COPY_TAG,
  COPY_SEQ_MAX,
  FLAT,
  FOLLOW,
  FOLLOW_SKIPS,
  CLOSE_AGAIN,
  closeAgainMs,
  closedUsd,
  copyAgentOf,
  copyBooksStart,
  copyBooksStep,
  copyHeld,
  copyMandateOf,
  copyOperation,
  copyRisk,
  copyStopPrice,
  dayLostMicro,
  draftFollow,
  followDrag,
  followFunding,
  followProblem,
  isCopyCloid,
  leaderCapital,
  leaderMonth,
  microOf,
  openMicroOf,
  positionAfter,
  reducedCoins,
  seqLeft,
  stopCoins,
  stopSold,
  stopStatus,
  stopsDue,
} from "./follow.ts";
import { copyClose, copyEntry, copyStopPlace, copyUsage } from "./follow-run.ts";
import { BOT_RULES, MANDATE, launchProblem, orderRiskUsd, paramsHash } from "./mandate.ts";
import { HYPERLIQUID_BASE_TAKER_RATE } from "./market.ts";
import { PILOT_HOSTS, PILOT_TAG, hostProblem, isPilotCloid } from "./pilot.ts";
import { pilotSignProblem } from "./pilot-sign.ts";
import { HYPERLIQUID_BASE_MAKER_RATE } from "./ticket.ts";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const KEY = "0x2222222222222222222222222222222222222222";
const LEADER = "0x3333333333333333333333333333333333333333";
const BUILDER = "0x4480000000000000000000000000000000000001";
const NOW = Date.UTC(2026, 10, 11, 12);
const DAY = 86_400_000;
const RUN = "0x0123456789abcdef";
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

const draft = (over = {}) =>
  draftFollow({ account: ACCOUNT, key: KEY, network: "mainnet", chainId: 42161, runId: RUN, now: NOW, keyValidUntil: NOW + 60 * DAY, leader: LEADER, agent: 2, budgetUsd: 1_000, markets: ["BTC", "ETH"], rateTenths: 20, authorBps: 0, ...over });

test("a copy is a bot of its own: Hyperliquid's own perps, 1× unless said, 3× at most, the desktop only", () => {
  assert.deepEqual(BOT_RULES.copy, { leverage: 1, maxLeverage: 3, ordersPerHour: 30, needsStopLine: false, dexes: false, markets: null, reduceOnly: false });
  assert.deepEqual(PILOT_HOSTS.copy, ["desktop"]);
  assert.equal(hostProblem("copy", "tab", ["BTC"]), "HOST");
  assert.equal(hostProblem("copy", "desktop", ["BTC"]), null);
});

test("a copy signs fewer actions than any bot: no modify, never money", () => {
  assert.deepEqual([...COPY_ACTIONS], ["order", "cancel", "cancelByCloid", "updateLeverage", "updateIsolatedMargin"]);
  assert.ok(COPY_ACTIONS.every((a) => BOT_ACTIONS.includes(a)));
  assert.ok(!COPY_ACTIONS.includes("modify"));
  for (const a of NEVER) assert.ok(!COPY_ACTIONS.includes(a), a);
  assert.equal(botActionsOf("copy"), COPY_ACTIONS);
  assert.equal(botActionsOf("trend"), BOT_ACTIONS);
});

test("the copy's cloid: «rxna» · c0 · the agent · the run · the sequence · leg 00 — never an agent's own, never the autopilot's", () => {
  const op = copyOperation(2, RUN, 7);
  assert.equal(op, `0x${COPY_TAG}0000020123456789000700`);
  assert.equal(op.length, 34);
  assert.ok(op.startsWith("0x72786e61c0"));
  assert.equal(isCopyCloid(op), true);
  assert.equal(isCopyCloid(op, RUN), true);
  assert.equal(isCopyCloid(op, "0x0123456799abcdef"), false, "another run");
  assert.equal(isCopyCloid(`0x72786e6100000002${"0".repeat(14)}00`), false, "an agent's own order");
  assert.equal(isPilotCloid(op), false);
  assert.equal(copyAgentOf(op), 2);
  assert.equal(copyAgentOf(copyOperation(0, RUN, 1)), 0, "a trader");
  assert.equal(copyAgentOf(`0x${PILOT_TAG}${"0".repeat(24)}`), null);
  assert.throws(() => copyOperation(-1, RUN, 1));
  assert.throws(() => copyOperation(2, RUN, 0));
  assert.throws(() => copyOperation(2, RUN, 0x10000));
  assert.throws(() => copyOperation(2, "0x12", 1));
});

test("the follower's mandate: the budget at its leverage, a fifth of it the most loss, a quarter of that the day, 7 days", () => {
  const { params, mandate } = draft();
  assert.equal(mandate.strategy.id, "copy");
  assert.equal(mandate.strategy.paramsHash, paramsHash(params));
  assert.equal(mandate.maxNotionalUsd, 1_000);
  assert.equal(mandate.maxLossUsd, 200);
  assert.equal(mandate.dailyLossUsd, 50);
  assert.equal(mandate.maxLeverage, 1);
  assert.equal(mandate.validUntil - mandate.issuedAt, 7 * DAY);
  assert.equal(params.leader, LEADER);
  assert.equal(params.maxPositionUsd, 1_000);
  /* What the most loss leaves after a 2 % gap on all it may hold: $180 of $1 000 — 1 800 bps a position. */
  assert.equal(params.stopBps, 1_800);
  assert.equal(followProblem(params, mandate), null);
  const risk = copyRisk(mandate, params);
  close(risk.usd, 200);
  assert.equal(launchProblem(mandate, { risk, runs: [], revoked: new Set(), accountValueUsd: 1_500, now: NOW, on: { network: "mainnet", agent: KEY, chainId: 42161 } }), null);
});

test("the follower's mandate: what it refuses", () => {
  const { params, mandate } = draft();
  assert.equal(followProblem({ ...params, budgetUsd: 50 }, draft({ budgetUsd: 50 }).mandate)?.code, "PARAMS", "the hash first");
  const small = draft({ budgetUsd: 50, maxLossUsd: 10 });
  assert.equal(followProblem(small.params, small.mandate)?.code, "BUDGET");
  assert.equal(followProblem({ ...params, rateTenths: 25 }, mandate)?.code, "PARAMS", "another rate is another signature");
  const dear = draft({ rateTenths: 51 });
  assert.equal(followProblem(dear.params, dear.mandate)?.code, "RATE", "above the 5 bps the person approved");
  const author = draft({ authorBps: 10_001 });
  assert.equal(followProblem(author.params, author.mandate)?.code, "AUTHOR");
  const self = draft({ leader: ACCOUNT });
  assert.equal(followProblem(self.params, self.mandate)?.code, "LEADER");
  const over = draft({ maxLossUsd: 1_200 });
  assert.equal(followProblem(over.params, over.mandate)?.code, "LOSS", "never more than the budget");
  const hip3 = draft({ markets: ["xyz:TSLA"] });
  assert.equal(followProblem(hip3.params, hip3.mandate)?.code, "MARKETS", "Hyperliquid's own perps only");
  const four = draft({ maxLeverage: 4, maxLossUsd: 400 });
  assert.equal(followProblem(four.params, four.mandate)?.code, "LEVERAGE", "3× at most");
  const three = draft({ maxLeverage: 3, maxLossUsd: 200 });
  assert.equal(three.mandate.leverageConfirmed, true, "above 1× the person says yes");
  assert.equal(three.mandate.maxNotionalUsd, 3_000);
  assert.equal(followProblem(three.params, three.mandate), null);
  /* A gap on $3 000 at 2 % and $140 of funding leave nothing of $200: no stop could stand. */
  const thin = draft({ maxLeverage: 3, maxLossUsd: 200, fundingUsd: 140 });
  assert.equal(thin.params.stopBps, 0);
  assert.equal(followProblem(thin.params, thin.mandate)?.code, "STOP");
  const days = draft({ days: 45 });
  assert.equal(days.mandate.validUntil - days.mandate.issuedAt, 30 * DAY, "30 days at most");
  assert.equal(followProblem({ ...params, maxMoveBps: 0 }, { ...mandate, strategy: { ...mandate.strategy, paramsHash: paramsHash({ ...params, maxMoveBps: 0 }) } })?.code, "MOVE");
});

test("copyMandateOf: the gates of a copied fill are the signed mandate's", () => {
  const { params, mandate } = draft({ maxMoveBps: 40 });
  assert.deepEqual(copyMandateOf(mandate, params), { markets: ["BTC", "ETH"], maxLeverage: 1, dayLossUsd: 50, maxPositionUsd: 1_000, maxMoveBps: 40, maxLossUsd: 200 });
  /* The leader at $100 000 opens 1 ETH at 3 000: the copy, a hundredth, 0.01 ETH — $30, IOC within 40 bps. */
  const plan = copyPlan({
    fill: { coin: "ETH", isBuy: true, price: 3_000, size: 1, startPosition: 0 },
    leaderCapitalUsd: 100_000,
    leaderNow: 1,
    market: { szDecimals: 4, price: 3_001 },
    follower: { budgetUsd: params.budgetUsd, held: 0, heldNotionalUsd: 0, dayLostUsd: 0, lostUsd: 0 },
    mandate: copyMandateOf(mandate, params),
  });
  assert.equal(plan.open.order.size, "0.01");
  assert.equal(plan.open.order.limitPrice, "3012");
});

test("a stop at the fill: at the share of the loss limit, the fees and the slippage in, rounded toward the entry", () => {
  const exitRate = HYPERLIQUID_BASE_TAKER_RATE + 0.0002;
  const long = copyStopPrice({ isBuy: true, price: 3_012, coins: 0.01, stopBps: 1_800, exitRate, szDecimals: 4 });
  assert.ok(long < 3_012 && long > 3_012 * 0.8, String(long));
  assert.ok(orderRiskUsd(3_012, long, 0.01, exitRate) <= 3_012 * 0.01 * 0.18 + 1e-9);
  /* A tick further would cost more than the share: it stands as far as it may and no farther. */
  assert.ok(orderRiskUsd(3_012, long - 0.1, 0.01, exitRate) > 3_012 * 0.01 * 0.18 - 0.01);
  const short = copyStopPrice({ isBuy: false, price: 2_988, coins: 0.01, stopBps: 1_800, exitRate, szDecimals: 4 });
  assert.ok(short > 2_988 && short < 2_988 * 1.2, String(short));
  assert.ok(orderRiskUsd(2_988, short, 0.01, exitRate) <= 2_988 * 0.01 * 0.18 + 1e-9);
  assert.equal(copyStopPrice({ isBuy: true, price: 3_000, coins: 0.01, stopBps: 0, exitRate, szDecimals: 4 }), null);
  assert.equal(copyStopPrice({ isBuy: true, price: 3_000, coins: 0, stopBps: 1_800, exitRate, szDecimals: 4 }), null);
  /* The share less than the fees and slippage of both orders: no stop on the losing side. */
  assert.equal(copyStopPrice({ isBuy: true, price: 3_000, coins: 0.01, stopBps: 5, exitRate, szDecimals: 4 }), null);
});

test("copyEntry: IOC with its stop in the same action — what the signer asks of an opening", () => {
  const order = { coin: "ETH", isBuy: true, size: "0.01", limitPrice: "3012", reduceOnly: false, coins: 0.01, notionalUsd: 30.01 };
  const place = copyEntry(order, { stopBps: 1_800, exitRate: 0.00065, szDecimals: 4 });
  assert.equal(place.grouping, "normalTpsl");
  assert.deepEqual(place.orders[0], { isBuy: true, price: "3012", size: "0.01", reduceOnly: false, kind: { limit: { tif: "Ioc" } } });
  assert.equal(place.orders[1].reduceOnly, true);
  assert.equal(place.orders[1].isBuy, false);
  assert.equal(place.orders[1].kind.trigger.tpsl, "sl");
  assert.equal(copyEntry({ ...order, reduceOnly: true }, { stopBps: 1_800, exitRate: 0.00065, szDecimals: 4 }), null);
  const out = copyClose({ ...order, isBuy: false, reduceOnly: true, limitPrice: "2760" });
  assert.deepEqual(out, { grouping: "na", orders: [{ isBuy: false, price: "2760", size: "0.01", reduceOnly: true, kind: { limit: { tif: "Ioc" } } }] });
});

test("the signer holds a copy run to its own actions and its signed rate", () => {
  const { params, mandate } = draft();
  const exitRate = 0.00065;
  const order = { coin: "ETH", isBuy: true, size: "0.01", limitPrice: "3012", reduceOnly: false, coins: 0.01, notionalUsd: 30.12 };
  const place = copyEntry(order, { stopBps: params.stopBps, exitRate, szDecimals: 4 });
  const wire = (o, i) => ({ a: 1, b: o.isBuy, p: o.price, s: o.size, r: o.reduceOnly, t: o.kind, c: `${copyOperation(2, RUN, 1).slice(0, 32)}0${i}` });
  const action = (f) => ({ type: "order", orders: place.orders.map(wire), grouping: "normalTpsl", builder: { b: BUILDER, f } });
  const facts = { coin: "ETH", openInterestUsd: 1e9, dayVolumeUsd: 1e9, depthUsd: 1e7 };
  const gate = (rateTenths) => ({
    now: NOW,
    host: "desktop",
    markets: [{ asset: 1, coin: "ETH", facts, mark: 3_001, szDecimals: 4 }],
    run: { mandate, usage: { lostUsd: 0, dayLostUsd: 0, openRiskUsd: 0, heldNotionalUsd: 0, opensLastHour: 0 }, revoked: new Set(), venue: { network: "mainnet", agent: KEY, chainId: 42161 }, leverage: 1, exitRate, opens: true, rateTenths },
    tags: [COPY_TAG],
    ownOids: new Set(),
    builder: BUILDER,
  });
  assert.equal(pilotSignProblem(action(20), gate(20)), null);
  /* Configured at 5 bps: the order carries 50 — and only 50. */
  assert.equal(pilotSignProblem(action(50), gate(50)), null);
  assert.equal(pilotSignProblem(action(20), gate(50))?.code, "RATE");
  assert.equal(pilotSignProblem(action(51), gate(51))?.code, "RATE", "above the approved 5 bps — never");
  /* No modify for a copy, whatever it asks. */
  const modify = { type: "modify", oid: 12, order: { a: 1, b: false, p: "2500", s: "0.01", r: true, t: { trigger: { isMarket: true, triggerPx: "2500", tpsl: "sl" } } } };
  assert.equal(pilotSignProblem(modify, gate(20))?.code, "ACTION");
  for (const type of ["withdraw3", "usdSend", "approveAgent", "vaultTransfer"]) assert.equal(pilotSignProblem({ type }, gate(20))?.layer, "NEVER", type);
  /* From a tab: an opening of a copy never goes. */
  assert.equal(pilotSignProblem(action(20), { ...gate(20), host: "tab" })?.code, "HOST");
  /* Without its stop leg: refused at the fill. */
  const bare = { type: "order", orders: [wire(place.orders[0], 0)], grouping: "na", builder: { b: BUILDER, f: 20 } };
  assert.equal(pilotSignProblem(bare, gate(20))?.code, "NO_STOP");
  /* A close goes whatever the run says. */
  const out = { type: "order", orders: [{ a: 1, b: false, p: "2760", s: "0.01", r: true, t: { limit: { tif: "Ioc" } }, c: copyOperation(2, RUN, 2) }], grouping: "na", builder: { b: BUILDER, f: 20 } };
  assert.equal(pilotSignProblem(out, { ...gate(20), run: { ...gate(20).run, opens: false } }), null);
});

test("its own count, apart from the person's: never more than the account holds; more there — a trade by hand", () => {
  const lot = 1e-4;
  assert.deepEqual(copyHeld(0.01, 0.01, lot), { coins: 0.01, mixed: false });
  assert.deepEqual(copyHeld(0.01, null, lot), { coins: 0.01, mixed: false }, "the account not read: its own");
  assert.deepEqual(copyHeld(0.01, 0, lot), { coins: 0, mixed: false }, "its stop fired: nothing left to close");
  assert.deepEqual(copyHeld(0.01, 0.004, lot), { coins: 0.004, mixed: false });
  assert.deepEqual(copyHeld(0.01, 0.05, lot), { coins: 0.01, mixed: true }, "the person added by hand: the copy closes its own only");
  assert.deepEqual(copyHeld(0, 0.05, lot), { coins: 0, mixed: true }, "the person's own position");
  assert.deepEqual(copyHeld(0.01, -0.02, lot), { coins: 0, mixed: true }, "turned the other way");
  assert.deepEqual(copyHeld(-0.01, -0.01, lot), { coins: -0.01, mixed: false });
});

test("positionAfter: an add averages, a cut keeps the entry, a turn starts again", () => {
  let p = positionAfter(FLAT, { isBuy: true, size: 1, price: 100 });
  assert.deepEqual(p, { coins: 1, entry: 100 });
  p = positionAfter(p, { isBuy: true, size: 1, price: 110 });
  assert.deepEqual(p, { coins: 2, entry: 105 });
  p = positionAfter(p, { isBuy: false, size: 0.5, price: 120 });
  assert.deepEqual(p, { coins: 1.5, entry: 105 });
  p = positionAfter(p, { isBuy: false, size: 2, price: 90 });
  assert.deepEqual(p, { coins: -0.5, entry: 90 });
  assert.deepEqual(positionAfter(p, { isBuy: true, size: 0.5, price: 80 }), FLAT);
});

test("a price-only step on every look: the most loss and the day count what is open at the mark, not the last fill", () => {
  let b = copyBooksStart(NOW);
  /* A buy of 0.1 ETH at 3 000: $0.135 Hyperliquid, $0.06 RXN. */
  b = copyBooksStep(b, { time: NOW + 1, exchangeFeeMicro: 135_000, rxnFeeMicro: 60_000, openMicro: 0 }, 0);
  assert.equal(b.netMicro, -195_000);
  /* No fill: the price falls to 2 800 — open −$20. */
  const open = openMicroOf([{ coin: "ETH", pos: { coins: 0.1, entry: 3_000 } }], () => 2_800);
  assert.equal(open, -20_000_000);
  b = copyBooksStep(b, { time: NOW + 60_000, openMicro: open }, 0);
  assert.equal(b.deepestMicro, 20_195_000);
  assert.equal(dayLostMicro(b, NOW + 60_000), 20_195_000);
  /* It comes back: the deepest fall stays — what was lost stays lost. */
  b = copyBooksStep(b, { time: NOW + 120_000, openMicro: 0 }, 0);
  assert.equal(b.deepestMicro, 20_195_000);
  /* The next UTC day starts its own best. */
  const tomorrow = Date.UTC(2026, 10, 12, 1);
  assert.equal(dayLostMicro(b, tomorrow), 0);
  b = copyBooksStep(b, { time: tomorrow, openMicro: -5_000_000 }, 0);
  assert.equal(b.dayDeepestMicro, 5_000_000);
  assert.equal(b.deepestMicro, 20_195_000);
  assert.equal(openMicroOf([{ coin: "ETH", pos: { coins: 0.1, entry: 3_000 } }], () => null), null, "a mark not read: no step");
});

test("the author's share: only of RXN's fee, only on a fill that leaves the copy above its best", () => {
  let b = copyBooksStart(NOW);
  b = copyBooksStep(b, { time: NOW + 1, closedMicro: 5_000_000, exchangeFeeMicro: 100_000, rxnFeeMicro: 200_000, openMicro: 0 }, 3_000);
  assert.equal(b.authorMicro, 60_000);
  b = copyBooksStep(b, { time: NOW + 2, closedMicro: -1_000_000, exchangeFeeMicro: 100_000, rxnFeeMicro: 200_000, openMicro: 0 }, 3_000);
  assert.equal(b.authorMicro, 60_000, "under its best: nothing");
  assert.equal(b.rxnFeeMicro, 400_000);
});

test("copyUsage: every position of the copy to its stop, and its fills less every fee", () => {
  const { mandate } = draft();
  const usage = copyUsage(mandate, {
    fills: [{ time: NOW + 1, closedPnl: 0, fee: 0.135, builderFee: 0.06, key: "a" }],
    funding: [{ time: NOW + 3_000_000, usdc: -0.02, key: "f" }],
    open: [
      { coins: 0.1, mark: 3_000, stop: 2_500, resting: [], exitRate: 0.00065 },
      { coins: -0.001, mark: 100_000, stop: null, resting: [], exitRate: 0.00065 },
    ],
    opens: [NOW + 1],
    now: NOW + 3_500_000,
  });
  close(usage.lostUsd, 0.215);
  close(usage.heldNotionalUsd, 400);
  /* A position with no stop known counts whole: an unknown is never a zero. */
  assert.ok(usage.openRiskUsd > 100 + 50);
  assert.equal(usage.opensLastHour, 1);
});

test("the fees before the signature: every order takes, at the leader's turns", () => {
  const month = leaderMonth(
    [
      { time: NOW - 10 * DAY, price: 3_000, size: 10, crossed: true },
      { time: NOW - 5 * DAY, price: 3_100, size: 10, crossed: false },
      { time: NOW - 40 * DAY, price: 3_000, size: 100, crossed: true },
    ],
    100_000,
    NOW,
  );
  assert.equal(month.fills, 2);
  close(month.volumeUsd, 61_000);
  close(month.takerUsd, 30_000);
  close(month.days, 10);
  close(month.turns, 1.83);
  const drag = followDrag({ budgetUsd: 1_000, turnsPerMonth: 30, takerRate: HYPERLIQUID_BASE_TAKER_RATE, makerRate: HYPERLIQUID_BASE_MAKER_RATE, rateTenths: 20 });
  /* 30 turns × (4.5 bps + 2 bps) = 1.95 % of the budget a month. */
  close(drag.totalPct, 1.95);
  close(drag.rxnUsd, 6);
  close(drag.exchangeUsd, 13.5);
  const five = followDrag({ budgetUsd: 1_000, turnsPerMonth: 30, takerRate: HYPERLIQUID_BASE_TAKER_RATE, makerRate: HYPERLIQUID_BASE_MAKER_RATE, rateTenths: 50 });
  close(five.totalPct, 2.85);
  assert.equal(leaderMonth([], null, NOW).turns, null, "a capital not read: no turns");
});

test("followFunding: the worst 30-day rate of its markets, on all it may hold, its days, × safety", () => {
  close(followFunding({ ratesPerHour: [0.0000125, -0.00002, Number.NaN], days: 7, notionalUsd: 1_000 }), 5.04);
  assert.equal(followFunding({ ratesPerHour: [], days: 7, notionalUsd: 1_000 }), 0);
});

test("the skips a copy says, each a code of its own", () => {
  assert.equal(new Set(FOLLOW_SKIPS).size, FOLLOW_SKIPS.length);
  for (const code of ["STOPPED", "MARKET", "DAY_LOSS", "PRICE_MOVED", "BELOW_MINIMUM", "LEADER_CLOSED", "NO_POSITION", "MIXED", "NOT_COPYABLE", "NO_STOP", "UNREAD", "SIGNER"]) assert.ok(FOLLOW_SKIPS.includes(code), code);
  assert.equal(FOLLOW.minBudgetUsd, 100);
  assert.equal(MANDATE.gapBps, 200);
});

/* ------------------------------------------------------------ Copyable -- */

const LEADER_KEY = privateKeyToAccount(`0x${"33".repeat(32)}`);

test("Copyable: the leader's own word, 90 days by default, 180 at most", () => {
  const c = draftCopyable({ leader: LEADER_KEY.address, agent: 2, network: "mainnet", chainId: 42161, now: NOW });
  assert.equal(c.leader, LEADER_KEY.address.toLowerCase());
  assert.equal(c.validUntil - c.issuedAt, COPYABLE.defaultMs);
  assert.equal(copyableProblem(c), null);
  assert.equal(draftCopyable({ leader: LEADER, agent: 0, network: "mainnet", chainId: 1, now: NOW, days: 400 }).validUntil - NOW, COPYABLE.maxMs);
  assert.equal(copyableProblem({ ...c, agent: -1 })?.code, "AGENT");
  assert.equal(copyableProblem({ ...c, leader: "0x12" })?.code, "ADDRESS");
  assert.equal(copyableProblem({ ...c, validUntil: c.issuedAt + COPYABLE.maxMs + 1 })?.code, "TIME");
  assert.equal(copyableLive(c, NOW + DAY), null);
  assert.equal(copyableLive(c, c.validUntil), "ENDED");
  assert.equal(copyableLive(c, NOW + DAY, NOW + 1), "WITHDRAWN");
  assert.equal(copyableLive(c, NOW + DAY, NOW - 1), null, "a withdrawal before it was given again stands for nothing");
  assert.equal(copyableTypedData(c).domain.name, "RXN Copyable");
});

test("Copyable: signed by the leader, or it does not stand", async () => {
  const c = draftCopyable({ leader: LEADER_KEY.address, agent: 2, network: "mainnet", chainId: 42161, now: NOW });
  const signature = await LEADER_KEY.signTypedData(copyableTypedData(c));
  assert.equal(await signedCopyableProblem({ ...c, signature }), null);
  const other = privateKeyToAccount(`0x${"44".repeat(32)}`);
  const forged = await other.signTypedData(copyableTypedData(c));
  assert.equal((await signedCopyableProblem({ ...c, signature: forged }))?.code, "SIGNER");
  assert.equal((await signedCopyableProblem({ ...c, agent: 3, signature }))?.code, "SIGNER", "another agent — another signature");
  assert.equal((await signedCopyableProblem({ ...c, signature: "0x12" }))?.code, "SIGNATURE");
  const revoke = { leader: c.leader, revokedAt: NOW + DAY, chainId: 42161 };
  const withdrawn = await LEADER_KEY.signTypedData(copyableRevokeTypedData(revoke));
  assert.equal(await copyableRevokeSigned(revoke, withdrawn), true);
  assert.equal(await copyableRevokeSigned(revoke, await other.signTypedData(copyableRevokeTypedData(revoke))), false);
});

test("its own result, from its own entry: what a fill closed of the copy — never more than the copy held", () => {
  const long = { coins: 0.5, entry: 3_000 };
  // A sale of 0.2 at 3 100: (3 100 − 3 000) × 0.2 = +$20. A sale of all at 2 900: −$50.
  close(closedUsd(long, { isBuy: false, size: 0.2, price: 3_100 }), 20);
  close(closedUsd(long, { isBuy: false, size: 0.5, price: 2_900 }), -50);
  // A sale of 2 — more than the copy holds: its own 0.5 only. The rest was never the copy's.
  assert.equal(reducedCoins(long, { isBuy: false, size: 2 }), 0.5);
  close(closedUsd(long, { isBuy: false, size: 2, price: 2_900 }), -50);
  // A buy adds to a long: nothing closed. A flat copy closes nothing.
  assert.equal(closedUsd(long, { isBuy: true, size: 1, price: 3_100 }), 0);
  assert.equal(reducedCoins(FLAT, { isBuy: false, size: 1 }), 0);
  assert.equal(closedUsd(FLAT, { isBuy: false, size: 1, price: 3_100 }), 0);
  // A short: a buy closes it — up is a loss.
  const short = { coins: -0.01, entry: 80_000 };
  close(closedUsd(short, { isBuy: true, size: 0.01, price: 81_000 }), -10);
  close(closedUsd(short, { isBuy: true, size: 0.004, price: 79_000 }), 4);
  assert.equal(closedUsd(short, { isBuy: false, size: 0.01, price: 79_000 }), 0);
  // The result and the count agree: what positionAfter leaves is what was not closed.
  assert.deepEqual(positionAfter(long, { isBuy: false, size: 0.2, price: 3_100 }), { coins: 0.3, entry: 3_000 });
  assert.equal(microOf(20.0000004), 20_000_000);
  assert.equal(microOf(-0.0000016), -2);
});

test("its stops come to what it holds: off when it holds nothing, cut when it holds less, added to when a part has none", () => {
  const stop = (key, size, price = 2_700) => ({ key, size, price });
  // Exactly covered: nothing to do.
  assert.deepEqual(stopsDue(0.5, [stop("a", 0.5)], 4), { cancel: [], place: null });
  assert.deepEqual(stopsDue(0.5, [stop("a", 0.2), stop("b", 0.3)], 4), { cancel: [], place: null });
  // Nothing held: every stop goes — whatever else the account holds there.
  assert.deepEqual(stopsDue(0, [stop("a", 0.5), stop("b", 0.1)], 4), { cancel: ["a", "b"], place: null });
  assert.deepEqual(stopsDue(0.00001, [stop("a", 0.5)], 4), { cancel: ["a"], place: null }, "under a lot is nothing held");
  assert.deepEqual(stopsDue(0, [], 4), { cancel: [], place: null });
  // More than held, and some of the stops come to exactly what is held: those stay, the rest go — the fewest that do.
  assert.deepEqual(stopsDue(0.3, [stop("a", 0.2), stop("b", 0.3)], 4), { cancel: ["a"], place: null });
  assert.deepEqual(stopsDue(0.5, [stop("a", 0.2), stop("b", 0.3), stop("c", 0.5)], 4), { cancel: ["a", "b"], place: null });
  // More than held and no choice comes to it: one new stop of exactly what is held, at the nearest of the resting ones —
  // a long's highest, a short's lowest: never a looser stop. The old ones stay until it rests.
  assert.deepEqual(stopsDue(0.3, [stop("a", 0.5, 2_700), stop("b", 0.5, 2_650)], 4), { cancel: [], place: { coins: 0.3, price: 2_700 } });
  assert.deepEqual(stopsDue(-0.3, [stop("a", 0.5, 3_300), stop("b", 0.5, 3_350)], 4), { cancel: [], place: { coins: 0.3, price: 3_300 } });
  // …and on the look after, with the new one resting, the old ones go.
  assert.deepEqual(stopsDue(0.3, [stop("a", 0.5), stop("b", 0.5), stop("n", 0.3)], 4), { cancel: ["a", "b"], place: null });
  // Less than held: a stop for the part with none, at the bound the executor keeps (no price here).
  assert.deepEqual(stopsDue(0.5, [stop("a", 0.2)], 4), { cancel: [], place: { coins: 0.3, price: null } });
  assert.deepEqual(stopsDue(-0.5, [], 4), { cancel: [], place: { coins: 0.5, price: null } });
  // Never a stop taken off while what is left would not cover the copy's own coins.
  for (const [own, resting] of [[0.5, [stop("a", 0.2), stop("b", 0.1)]], [0.3, [stop("a", 0.5)]], [0.31, [stop("a", 0.3), stop("b", 0.2)]], [1, [stop("a", 0.4), stop("b", 0.4), stop("c", 0.4)]]]) {
    const due = stopsDue(own, resting, 4);
    const left = resting.filter((s) => !due.cancel.includes(s.key)).reduce((sum, s) => sum + s.size, 0);
    assert.ok(left >= Math.min(own, resting.reduce((sum, s) => sum + s.size, 0)) - 1e-9, `${own}: ${left} left`);
  }
  // Sizes to the market's lot, cut down: 0.00075 BTC of 5 decimals.
  assert.deepEqual(stopsDue(0.00075, [stop("a", 0.0015, 66_000)], 5), { cancel: [], place: { coins: 0.00075, price: 66_000 } });
});

test("a stop apart from an entry: a reduce-only trigger of exactly the coins — a way out the signer never stops", () => {
  const place = copyStopPlace({ long: true, stop: 66_414, coins: 0.00075, szDecimals: 5 });
  assert.equal(place.grouping, "na");
  assert.equal(place.orders.length, 1);
  assert.deepEqual({ isBuy: place.orders[0].isBuy, size: place.orders[0].size, reduceOnly: place.orders[0].reduceOnly, kind: place.orders[0].kind }, { isBuy: false, size: "0.00075", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "66414", tpsl: "sl" } } });
  assert.equal(copyStopPlace({ long: false, stop: 90_000, coins: 0.002, szDecimals: 5 }).orders[0].isBuy, true);
  assert.equal(copyStopPlace({ long: true, stop: 0, coins: 0.001, szDecimals: 5 }), null);
  assert.equal(copyStopPlace({ long: true, stop: 66_000, coins: 0.000001, szDecimals: 5 }), null, "under the lot");
});

test("a copy's sequence: the last 512 operations only reduce, and the very last is never an order's", () => {
  assert.deepEqual(seqLeft(0), { opens: true, any: true });
  assert.deepEqual(seqLeft(COPY_SEQ_MAX - 2 - FOLLOW.seqReserve), { opens: true, any: true });
  assert.deepEqual(seqLeft(COPY_SEQ_MAX - 1 - FOLLOW.seqReserve), { opens: false, any: true });
  assert.deepEqual(seqLeft(COPY_SEQ_MAX - 2), { opens: false, any: true });
  assert.deepEqual(seqLeft(COPY_SEQ_MAX - 1), { opens: false, any: false });
  assert.deepEqual(seqLeft(Number.NaN), { opens: false, any: false });
  // The next operation after any sequence that may still place is one `copyOperation` takes.
  assert.doesNotThrow(() => copyOperation(2, RUN, COPY_SEQ_MAX - 1));
  assert.throws(() => copyOperation(2, RUN, COPY_SEQ_MAX + 1));
});

test("the leader's capital: the perps' value and USDC in spot; a unified account's spot alone; nothing read — none", () => {
  // A standard account: $8 000 on perps, $42 000 USDC in spot — $50 000, never the $8 000 alone.
  assert.equal(leaderCapital({ perpUsd: 8_000, spotUsdc: 42_000, mode: "standard" }), 50_000);
  // A unified account: its USDC in spot already carries the perps' result; the perps' own figure is not counted twice.
  assert.equal(leaderCapital({ perpUsd: 1_200, spotUsdc: 50_000, mode: "unified" }), 50_000);
  // The mode not read: both — the larger capital, a smaller copy.
  assert.equal(leaderCapital({ perpUsd: 1_200, spotUsdc: 50_000, mode: null }), 51_200);
  // Either not read, or nothing at all: no capital — nothing opens.
  assert.equal(leaderCapital({ perpUsd: null, spotUsdc: 50_000, mode: "standard" }), null);
  assert.equal(leaderCapital({ perpUsd: 8_000, spotUsdc: null, mode: "standard" }), null);
  assert.equal(leaderCapital({ perpUsd: 0, spotUsdc: 0, mode: "standard" }), null);
});

test("a close that did not fill goes again ever slower: 15 s, twice the wait before, 5 minutes at most", () => {
  assert.equal(closeAgainMs(0), 0, "none failed: at once");
  assert.equal(closeAgainMs(Number.NaN), 0);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 50, 1e9].map(closeAgainMs), [15_000, 30_000, 60_000, 120_000, 240_000, 300_000, 300_000, 300_000, 300_000]);
  assert.equal(CLOSE_AGAIN.maxMs, 5 * 60_000);
  // A close the book never takes, tried as soon as its wait is over: 16 in the first hour, 12 in each after — never 240.
  const tries = [];
  for (let t = 0, fails = 0; t < 3 * 3_600_000; fails += 1) {
    tries.push(t);
    t += closeAgainMs(fails + 1);
  }
  const inHour = (h) => tries.filter((t) => t >= h * 3_600_000 && t < (h + 1) * 3_600_000).length;
  assert.equal(inHour(0), 16);
  assert.equal(inHour(1), 12);
  assert.equal(inHour(2), 12);
});

test("a stop of the copy fires for its leg, never more than the copy holds there on its side", () => {
  const lot = 1e-5;
  assert.equal(stopCoins(0.0015, 0.0015, lot, true), 0.0015);
  assert.equal(stopCoins(0.0015, 0.001, lot, true), 0.001, "an opening filled in part: the copy's 0.001, not the leg's 0.0015");
  assert.equal(stopCoins(0.0015, -0.001, lot, false), 0.001, "a short's stop the same");
  assert.equal(stopCoins(0.001, 0.0115, lot, true), 0.001, "a leg of a larger count: the leg");
  assert.equal(stopCoins(0.0015, 0, lot, true), 0.0015, "the copy holding nothing there: the leg");
  assert.equal(stopCoins(0.0015, Number.NaN, lot, true), 0.0015);
  // The other side is not the stop's: a long's stop never buys back the copy's short.
  assert.equal(stopCoins(0.01, -0.0091, lot, true), 0.01, "the copy short after the leader's flip: its old long's stop holds nothing of it — the leg");
  assert.equal(stopCoins(0.0091, 0.01, lot, false), 0.0091);
});

test("a stop gone with no fill named: sold when the account fell by its coins, not when nothing moved there, sold on a market mixed meanwhile", () => {
  const lot = 1e-5;
  const at = (over) => stopSold({ size: 0.0015, long: true, own: 0.0015, was: 0.0015, venue: 0.0015, lot, traded: false, ...over });
  // The account fell by the stop's coins: it sold — beside the person's coins too, or turned to the other side.
  assert.equal(at({ venue: 0 }), true);
  assert.equal(at({ was: 0.0115, venue: 0.01 }), true);
  assert.equal(at({ venue: -0.01 }), true);
  assert.equal(at({ own: 0.001, was: 0.001, venue: 0 }), true, "an opening filled in part: the fall of the copy's 0.001 is the whole stop");
  // S1: nothing moved there since it was last seen — dropped by Hyperliquid, or taken off by hand: not sold, the copy's coins stand.
  assert.equal(at({}), false);
  assert.equal(at({ was: 0.0115, venue: 0.0115 }), false, "beside the person's coins held all along, as well");
  // S3: the account moved beside the person's coins — it fell less than the stop, or rose — and no fill named it: sold.
  assert.equal(at({ venue: 0.01 }), true, "the stop sold 0.0015 and the person bought 0.01: the account's word fell below zero, and it sold all the same");
  assert.equal(at({ was: 0.0115, venue: 0.0215 }), true);
  assert.equal(at({ was: 0.0115, venue: 0.0105 }), true, "fell less than its coins beside the person's: not known — sold");
  // A trade there that is none of the copy's own orders — by hand, or the stop's own fill not named: sold, whatever the account says.
  assert.equal(at({ traded: true }), true);
  assert.equal(at({ was: 0.0115, venue: 0.0115, traded: true }), true);
  // The account moved by the copy's own orders, and holds no more than the copy: not sold.
  assert.equal(at({ own: 0.003, venue: 0.003 }), false, "an opening of the copy's while its stop was in doubt");
  // The account when it was placed not known: sold only on a market mixed now.
  assert.equal(at({ was: null }), false);
  assert.equal(at({ was: null, venue: 0.01 }), true);
});

test("a stop gone with no fill named is judged on its own side: the copy's own close and its turn to the other side are no fall", () => {
  const lot = 1e-4;
  // testnet 12.11: the copy's long 0.01 closed by its own order, its short 0.0091 opened — the account the stop was seen at moves with them (−0.0091).
  const flip = { size: 0.01, long: true, own: -0.0091, venue: -0.0091, lot, traded: false };
  assert.equal(stopSold({ ...flip, was: -0.0091 }), false, "nothing long on the account since: the long's stop sold nothing — Hyperliquid took it off");
  assert.equal(stopSold({ ...flip, was: 0 }), false, "flat after the copy's own close: the same");
  // Before the copy's own fills moved what the stop was seen at, the turn of the account read as the stop's fill.
  assert.equal(stopSold({ ...flip, was: 0.01 }), true, "the account's word as it was read on testnet: +0.01 → −0.0091, a fall of 0.01");
  // A short's stop buys: it is the fall of the short that counts.
  const short = { size: 0.0091, long: false, own: -0.0091, lot, traded: false };
  assert.equal(stopSold({ ...short, was: -0.0091, venue: 0 }), true, "the short bought back: its stop sold");
  assert.equal(stopSold({ ...short, was: -0.0091, venue: -0.0091 }), false);
  assert.equal(stopSold({ ...short, was: -0.0091, venue: 0.01 }), true, "turned long beside it: it bought back its coins, at least");
});

test("Hyperliquid's word on a stop of the copy: filled — what filled of it; cancelled by anyone, Hyperliquid too, or rejected — nothing; open — it rests; else not said", () => {
  const lot = 1e-4;
  const at = (status, origSize = 0.01, size = 0) => stopStatus({ status, origSize, size, lot });
  assert.deepEqual(at("filled"), { fired: 0.01 });
  assert.deepEqual(at("filled", 0.01, 0.0009), { fired: 0.0091 }, "a part of it left: what filled");
  assert.equal(at("filled", 0.01, 0.01), null, "a fill of nothing is not a word");
  for (const status of ["canceled", "reduceOnlyCanceled", "marginCanceled", "siblingFilledCanceled", "liquidatedCanceled", "selfTradeCanceled", "scheduledCancel", "rejected", "reduceOnlyRejected"]) {
    assert.deepEqual(at(status, 0.01, 0.01), { off: true }, status);
  }
  assert.deepEqual(at("open", 0.01, 0.01), { rests: true });
  for (const status of ["triggered", "unknownOid", "", "Canceled"]) assert.equal(at(status, 0.01, 0.01), null, status || "(empty)");
});
