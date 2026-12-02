/**
 * The stop's guard: a stop only moves closer, stays while its market holds a position; the sweep after a kill or
 * the end takes off only what could open — a partly filled order with its own stop first. Answers in Hyperliquid's own
 * shape (`frontendOpenOrders`, `clearinghouseState`), without the network.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { NEVER } from "./allow.ts";
import { botActionProblem } from "./bot-sign.ts";
import { e8, elysiumCloid } from "./elysium-mandate.ts";
import { answerProblem, INTENT_MAX_AGE_S, intentAgeProblem, SWEEP_RETRY, sweepDueAt, tailState } from "./elysium-guard.ts";
import { stopCancelProblem, stopMoveAction, stopMoveCode, sweepActions, sweepPlan, SWEEP_STOP_LEG } from "./elysium-guard.ts";
import { parseOpenOrders } from "./info.ts";

const order = (o) => ({ timestamp: 1, triggerCondition: "N/A", isTrigger: false, triggerPx: "0.0", children: [], isPositionTpsl: false, reduceOnly: false, orderType: "Limit", tif: "Gtc", origSz: o.sz, ...o });
const stop = (o) => order({ side: "A", orderType: "Stop Market", isTrigger: true, triggerCondition: "Price below", reduceOnly: true, tif: null, ...o });

/** The journal of mandate 1, agent 7: 1 and 2 open (BTC long, stops 107 000 and 107 500), 3 a way out; 9 — mandate 2's. */
const JOURNAL = new Map([
  [1n, { id: 1n, asset: 0, isBuy: true, reduceOnly: false, stopPx: e8("107000") }],
  [2n, { id: 1n, asset: 0, isBuy: true, reduceOnly: false, stopPx: e8("107500") }],
  [3n, { id: 1n, asset: 0, isBuy: false, reduceOnly: true, stopPx: null }],
  [9n, { id: 2n, asset: 0, isBuy: true, reduceOnly: false, stopPx: e8("100000") }],
]);
const plan = (orders, over = {}) => sweepPlan({ orders: parseOpenOrders(orders), id: 1n, agentN: 7, intentOf: (seq) => JOURNAL.get(seq) ?? null, szDecimals: () => 5, ...over });

test("a stop moves only closer to the price: up for a long, down for a short, never to zero — the contract's stopMoveCode", () => {
  assert.equal(stopMoveCode(true, e8("107000"), e8("108000")), null);
  assert.equal(stopMoveCode(true, e8("107000"), e8("107000")), "STOP_FAR", "the same price is no move");
  assert.equal(stopMoveCode(true, e8("107000"), e8("106000")), "STOP_FAR", "further from a long's price: more risk");
  assert.equal(stopMoveCode(false, e8("3950"), e8("3900")), null);
  assert.equal(stopMoveCode(false, e8("3950"), e8("4000")), "STOP_FAR");
  assert.equal(stopMoveCode(false, e8("3950"), 0n), "STOP_FAR", "a short's stop at zero would be no stop");
});

test("a stop stays while its market holds a position; positions unread — it stays too", () => {
  const long = [{ coin: "BTC", size: 0.002 }];
  assert.equal(stopCancelProblem(long, "BTC").code, "STOP_HELD");
  assert.equal(stopCancelProblem([{ coin: "BTC", size: -0.1 }], "BTC").code, "STOP_HELD", "a short too");
  assert.equal(stopCancelProblem(long, "ETH"), null, "another market's position is not this stop's");
  assert.equal(stopCancelProblem([{ coin: "BTC", size: 0 }], "BTC"), null, "flat: an orphan stop may go");
  assert.equal(stopCancelProblem(null, "BTC").code, "UNREAD");
  assert.equal(stopCancelProblem(long, null).code, "UNREAD", "a market not read is no market");
});

test("a stop moved in one action: modify by its cloid, the same reduce-only trigger and size, only closer", () => {
  const cloid = elysiumCloid(7, 1n, 1);
  const moved = stopMoveAction({ asset: 0, entryIsBuy: true, cloid, restingPx: 107_000, restingSize: 0.001, to: e8("108000"), szDecimals: 5 });
  assert.equal(moved.action.type, "modify");
  assert.equal(moved.action.oid, cloid, "by the stop's own cloid");
  assert.deepEqual({ ...moved.action.order, p: undefined }, { a: 0, b: false, p: undefined, s: "0.001", r: true, t: { trigger: { isMarket: true, triggerPx: "108000", tpsl: "sl" } }, c: cloid });
  assert.equal(botActionProblem(moved.action), null);
  assert.ok(!NEVER.includes(moved.action.type));
  assert.equal(stopMoveAction({ asset: 0, entryIsBuy: true, cloid, restingPx: 108_000, restingSize: 0.001, to: e8("107500"), szDecimals: 5 }).code, "STOP_FAR", "against the stop resting now: a later move that came first wins");
  assert.equal(stopMoveAction({ asset: 1, entryIsBuy: false, cloid, restingPx: 3950, restingSize: 0.05, to: e8("3900"), szDecimals: 4 }).action.order.b, true, "a short's stop buys");
  assert.equal(stopMoveAction({ asset: 0, entryIsBuy: true, cloid, restingPx: 107_000, restingSize: 0.001, to: e8("108000.5"), szDecimals: 5 }).code, "TICK");
});

test("the sweep takes off only what could open: a stop, a way out, another mandate's, the person's own stay", () => {
  const p = plan([
    stop({ coin: "BTC", limitPx: "96300.0", sz: "0.001", oid: 1, triggerPx: "107000.0", cloid: elysiumCloid(7, 1n, 1) }),
    order({ coin: "BTC", side: "B", limitPx: "105000.0", sz: "0.001", oid: 2, tif: "Alo", cloid: elysiumCloid(7, 2n, 0) }),
    order({ coin: "BTC", side: "A", limitPx: "115000.0", sz: "0.0005", oid: 3, reduceOnly: true, cloid: elysiumCloid(7, 3n, 0) }),
    order({ coin: "BTC", side: "B", limitPx: "99000.0", sz: "0.001", oid: 4, cloid: elysiumCloid(7, 9n, 0) }),
    order({ coin: "BTC", side: "B", limitPx: "98000.0", sz: "0.001", oid: 5, cloid: elysiumCloid(8, 2n, 0) }),
    stop({ coin: "BTC", limitPx: "95000.0", sz: "0.001", oid: 6, triggerPx: "106000.0" }),
  ]);
  assert.deepEqual(p.cancels.map((c) => c.cloid), [elysiumCloid(7, 2n, 0)], "the entry still resting, alone, not partly filled");
  assert.deepEqual(p.stops, [], "nothing filled: no stop needed");
  assert.deepEqual(p.kept.map((k) => [k.cloid, k.why]), [[elysiumCloid(7, 1n, 1), "stop"], [elysiumCloid(7, 3n, 0), "exit"]]);
  assert.deepEqual(sweepActions(p).map((a) => a.type), ["cancelByCloid"]);
  assert.deepEqual(sweepActions(plan([])), [], "nothing rests: nothing to send");
});

test("the sweep of a partly filled order: its own reduce-only stop first, of its whole size, at its intent's stop — then the cancel", () => {
  const p = plan([order({ coin: "BTC", side: "B", limitPx: "109300.0", origSz: "0.002", sz: "0.001", oid: 7, tif: "Alo", cloid: elysiumCloid(7, 2n, 0), children: [stop({ coin: "BTC", sz: "0.002", oid: 8, triggerPx: "107500.0", cloid: elysiumCloid(7, 2n, 1) })] })]);
  assert.deepEqual(p.cancels, [{ asset: 0, cloid: elysiumCloid(7, 2n, 0), coin: "BTC", filled: 0.001 }]);
  assert.equal(p.stops.length, 1);
  const s = p.stops[0];
  assert.deepEqual([s.a, s.b, s.s, s.r, s.c], [0, false, "0.002", true, elysiumCloid(7, 2n, SWEEP_STOP_LEG)], "sells, the whole original size, reduce-only, leg 02");
  assert.deepEqual(s.t, { trigger: { isMarket: true, triggerPx: "107500", tpsl: "sl" } }, "at the intent's stop as it stands");
  const actions = sweepActions(p);
  assert.deepEqual(actions.map((a) => a.type), ["order", "cancelByCloid"], "the stop before the cancel: a cancel never goes without it");
  for (const a of actions) assert.equal(botActionProblem(a), null);
  const moved = plan([order({ coin: "BTC", side: "B", limitPx: "109300.0", origSz: "0.002", sz: "0.001", oid: 7, cloid: elysiumCloid(7, 2n, 0) })], { intentOf: (seq) => (seq === 2n ? { ...JOURNAL.get(2n), stopPx: e8("108000") } : null) });
  assert.equal(moved.stops[0].t.trigger.triggerPx, "108000", "a stop moved closer is the one used");
  const retry = plan([
    order({ coin: "BTC", side: "B", limitPx: "109300.0", origSz: "0.002", sz: "0.001", oid: 7, cloid: elysiumCloid(7, 2n, 0) }),
    stop({ coin: "BTC", limitPx: "96000.0", sz: "0.002", oid: 10, triggerPx: "107500.0", cloid: elysiumCloid(7, 2n, SWEEP_STOP_LEG) }),
  ]);
  assert.deepEqual([retry.stops.length, retry.cancels.length], [0, 1], "a try whose stop went and cancel did not: the stop stands, only the cancel again");
  assert.deepEqual(retry.kept.map((k) => k.why), ["stop"]);
});

test("a partly filled order with no stop known — a way out's number, the lot unread — is named unbounded, still taken off", () => {
  const forged = order({ coin: "BTC", side: "B", limitPx: "100000.0", origSz: "0.002", sz: "0.001", oid: 9, cloid: elysiumCloid(7, 3n, 0) });
  const p = plan([forged]);
  assert.deepEqual([p.cancels.length, p.stops.length, p.unbounded], [1, 0, [elysiumCloid(7, 3n, 0)]]);
  const lot = plan([order({ coin: "BTC", side: "B", limitPx: "109300.0", origSz: "0.002", sz: "0.001", oid: 7, cloid: elysiumCloid(7, 2n, 0) })], { szDecimals: () => null });
  assert.deepEqual(lot.unbounded, [elysiumCloid(7, 2n, 0)]);
});

/* ------------------------------------------------------------- before live -- */


test("before live: an entry older than a minute is STALE with its age; a way out never is", () => {
  assert.equal(INTENT_MAX_AGE_S, 60);
  assert.equal(intentAgeProblem(1_000n, 1_060_000, false), null, "a minute old: still opened");
  const stale = intentAgeProblem(1_000n, 1_061_000, false);
  assert.equal(stale.code, "STALE");
  assert.match(stale.words, /^Posted 61 s ago, more than 60 s/);
  assert.equal(intentAgeProblem(1_000n, 9_999_000, true), null, "a way out of any age");
  assert.equal(intentAgeProblem(1_000n, 1_010_000, false, 5).code, "STALE", "a tighter bound when asked");
});

test("before live: the tail's kills and its last word on the pause", () => {
  const t = tailState([{ name: "IntentPosted", args: { id: 1n } }, { name: "MandateKilled", args: { id: 2n } }, { name: "PausedSet", args: { paused: true } }, { name: "PausedSet", args: { paused: false } }]);
  assert.deepEqual([...t.killed], [2n]);
  assert.equal(t.paused, false, "the last pause event wins");
  assert.equal(tailState([]).paused, null, "no word on it");
});

test("before live: every leg of Hyperliquid's answer is read — an «ok» with one refused leg is LEG, a refused action REFUSED", () => {
  const filled = { filled: { totalSz: "0.001", avgPx: "100", oid: 1 } };
  assert.equal(answerProblem({ status: "ok", response: { type: "order", data: { statuses: [filled, "waitingForTrigger"] } } }), null);
  assert.equal(answerProblem({ status: "ok", response: { type: "default" } }), null, "an action with no legs");
  const leg = answerProblem({ status: "ok", response: { type: "order", data: { statuses: [filled, { error: "Invalid TP/SL price." }] } } });
  assert.deepEqual([leg.code, leg.refused], ["LEG", [1]]);
  assert.match(leg.words, /refused 1 of the 2 legs \(#1\): Invalid TP\/SL price\./);
  const all = answerProblem({ status: "ok", response: { type: "cancel", data: { statuses: [{ error: "Order was never placed" }] } } });
  assert.equal(all.code, "REFUSED", "every leg refused is the whole action refused");
  assert.equal(answerProblem({ status: "err", response: "User or API Wallet does not exist." }).code, "REFUSED");
  assert.equal(answerProblem(null).code, "REFUSED");
});

test("before live: a sweep that did not go waits 5 s, then twice as long, at most five minutes", () => {
  assert.equal(sweepDueAt(100n, 0), 100n, "no failure: now");
  assert.deepEqual([1, 2, 3, 4, 7, 8, 30].map((f) => Number(sweepDueAt(100n, f) - 100n)), [5, 10, 20, 40, 300, 300, 300]);
  assert.equal(SWEEP_RETRY.maxS, 300);
});
