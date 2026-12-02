/**
 * RXN's own TWAP and trailing stop, run against Hyperliquid's own answers recorded on its testnet (`fixtures/`): the
 * page's trade tools under them, as the page has them (`createTradeTools`), every action they sign read here — its kind,
 * its orders, the builder on it. What is held: each child is an ordinary order with RXN's builder at the rate of an order
 * by hand, within its band of the middle and under its own id; a child that found nothing is carried; the fees are the
 * venue's fills; a trailing stop is a reduce-only stop with the builder, placed anew before the old one comes off; a
 * reload goes on or says it stopped.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { slicePlan } from '../../engine/slices.ts';
import { afterGap, RESUME_MS, trailRun } from './runs.ts';
import { isSliceCloid, isTrailCloid, sliceId, SLICE_TAG, trailId, TRAIL_TAG } from './tags.ts';
import { childOf, toolsPort } from './tools-port.ts';
import { trailStep } from './trail-run.ts';
import { twapStep } from './twap-run.ts';

import { BUILDER, drive, ETH_PLAN, newTwap, REC, replay, T0, USER } from './fixtures/replay.mjs';

test('ids say whose an order is: a TWAP child «rxnslice», a trailing stop «rxntrail», each the engine’s shape', () => {
  const slice = sliceId();
  const trail = trailId();
  assert.match(slice, new RegExp(`^0x${SLICE_TAG}[0-9a-f]{14}00$`));
  assert.match(trail, new RegExp(`^0x${TRAIL_TAG}[0-9a-f]{14}00$`));
  assert.ok(isSliceCloid(slice) && !isSliceCloid(trail) && isTrailCloid(trail) && !isTrailCloid(slice));
  assert.equal(Buffer.from(SLICE_TAG, 'hex').toString(), 'rxnslice');
  assert.equal(Buffer.from(TRAIL_TAG, 'hex').toString(), 'rxntrail');
  assert.equal(isSliceCloid('0x72786e7363616c65000000000000000000'), false, 'a scale’s tag is another');
});

test('recorded answers: a TWAP of ten children, each an ordinary order with RXN’s builder, within 30 bps of the middle', async () => {
  const v = replay();
  const plan = slicePlan(ETH_PLAN);
  assert.equal(plan.children.length, 10);
  const run = await drive(newTwap(plan), v.port, v.setClock, T0, T0 + 300_000);
  assert.equal(run.state, 'done');
  assert.equal(run.end, 'FILLED');
  const orders = v.s.sent.filter((a) => a.type === 'order');
  assert.equal(orders.length, 10, 'ten orders, one a child');
  for (const a of orders) {
    assert.deepEqual(a.builder, { b: BUILDER, f: 20 }, 'RXN’s builder at 2 bps — the rate of a market order by hand');
    assert.equal(a.grouping, 'na');
    const o = a.orders[0];
    assert.deepEqual(o.t, { limit: { tif: 'Ioc' } });
    assert.equal(o.b, true);
    assert.equal(o.r, false);
    assert.equal(o.s, '0.01');
    assert.ok(isSliceCloid(o.c), `${o.c} is a TWAP child’s id`);
    assert.ok(Number(o.p) <= 2_000 * 1.003 + 1e-9 && Number(o.p) > 2_000, `limit ${o.p} within 30 bps above the middle`);
  }
  assert.equal(new Set(orders.map((a) => a.orders[0].c)).size, 10, 'each child its own id');
  assert.equal(v.s.sent.some((a) => a.type === 'twapOrder'), false, 'no Hyperliquid TWAP: it would carry no builder');
  assert.equal(run.made, 10);
  assert.ok(Math.abs(run.filled - 0.1) < 1e-9);
  assert.ok(Math.abs(run.averagePrice - 2_000) < 1e-9);
  /* The fees are the venue's fills: Hyperliquid's 4.5 bps and RXN's 2 bps on $200. */
  assert.ok(Math.abs(run.builderUsd - 0.04) < 1e-9, `RXN's fee ${run.builderUsd}`);
  assert.ok(Math.abs(run.feesUsd - 200 * 0.00065) < 1e-9, `fees ${run.feesUsd}`);
  /* The children went on time: the first at once, then every 30 s. */
  assert.deepEqual(
    run.children.map((c) => c.at - T0),
    [0, 30_000, 60_000, 90_000, 120_000, 150_000, 180_000, 210_000, 240_000, 270_000],
  );
});

test('recorded answers: a child that found nothing within its limit is carried by the next ones; the run still fills', async () => {
  const v = replay({ misses: new Set([2]) });
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 300_000);
  assert.equal(run.children[2].state, 'missed');
  assert.equal(run.children[2].filled, 0);
  /* 0.08 over the seven left: 0.0114 a child, the last what is left. */
  const sizes = v.s.sent.filter((a) => a.type === 'order').map((a) => a.orders[0].s);
  assert.deepEqual(sizes.slice(0, 4), ['0.01', '0.01', '0.01', '0.0114']);
  assert.equal(run.end, 'FILLED');
  assert.ok(Math.abs(run.filled - 0.1) < 1e-9);
});

test('recorded answers: the last child finds nothing — the run ends with the rest said, never sent past its children', async () => {
  const v = replay({ misses: new Set([9]) });
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 400_000);
  assert.equal(run.state, 'done');
  assert.equal(run.end, 'PART');
  assert.ok(Math.abs(run.filled - 0.09) < 1e-9);
  assert.equal(v.s.sent.filter((a) => a.type === 'order').length, 10);
});

test('the loss limit stops a run: the price falls under what it bought, fees in, and nothing more goes', async () => {
  const v = replay();
  const plan = slicePlan({ ...ETH_PLAN, maxLossUsd: 1 });
  let run = await drive(newTwap(plan), v.port, v.setClock, T0, T0 + 60_000);
  assert.equal(run.state, 'running');
  assert.equal(run.made, 3);
  /* 0.03 ETH at $2,000; the middle at $1,960 is $1.20 down. */
  v.s.mid = 1_960;
  run = await drive(run, v.port, v.setClock, T0 + 60_500, T0 + 300_000);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'LOSS');
  assert.equal(v.s.sent.filter((a) => a.type === 'order').length, 3);
});

test('a child refused before it went stops the run with its words — nothing is sent around a refusal', async () => {
  const v = replay();
  /* The Guard's count of orders that open a minute is full: the engine refuses before signing. */
  const strict = toolsPort({ tools: () => ({ ...v.tools, algoOrder: async () => ({ ok: false, state: 'refused', id: null, problems: ['GUARD_RATE'], legs: [], detail: null }) }), owner: () => USER, mid: () => 2_000, mark: () => 2_000 });
  const run = await twapStep(newTwap(slicePlan(ETH_PLAN)), strict, T0);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'REFUSED');
  assert.equal(run.detail, 'GUARD_RATE');
});

test('a child on its way when the tab went away is asked about by its id before anything else goes', async () => {
  const v = replay();
  let run = newTwap(slicePlan(ETH_PLAN));
  /* The step wrote the child down and the tab closed before the answer: the venue filled it. */
  let noted = null;
  run = await twapStep(run, v.port, T0, (r) => (noted = r));
  assert.equal(noted.sending, noted.children[0].key, 'its id was written before it went');
  assert.equal(noted.children[0].state, 'sending');
  const reloaded = afterGap(noted, T0 + 20_000);
  assert.equal(reloaded.state, 'running');
  const after = await twapStep(reloaded, v.port, T0 + 20_000);
  assert.equal(after.sending, null);
  assert.equal(after.children[0].state, 'filled');
  assert.ok(Math.abs(after.children[0].filled - 0.01) < 1e-9, 'found by its id: Hyperliquid’s orderStatus says filled');
  assert.equal(v.s.sent.filter((a) => a.type === 'order').length, 1, 'never sent twice');
});

test('a reload: within two minutes the run goes on as it stands; past it, the run says it stopped', () => {
  const run = { ...newTwap(slicePlan(ETH_PLAN)), made: 3, aliveAt: T0 + 61_000 };
  const back = afterGap(run, T0 + 61_000 + 40_000);
  assert.equal(back.state, 'running');
  assert.equal(back.plan.children[3].at, T0 + 90_000, 'its plan as it was: the children due meanwhile go as one, by the engine');
  const gone = afterGap(run, T0 + 61_000 + RESUME_MS + 1);
  assert.equal(gone.state, 'stopped');
  assert.equal(gone.end, 'AWAY');
  const over = { ...run, state: 'done', end: 'FILLED' };
  assert.equal(afterGap(over, T0 + 10 * RESUME_MS), over, 'an ended run is as it was');
});

test('childOf: what an algorithm order’s outcome says of the child', () => {
  assert.deepEqual(childOf({ ok: true, state: 'confirmed', id: null, problems: [], legs: [{ kind: 'filled', oid: 1, cloid: null, size: 0.01, averagePrice: 2_000 }], detail: null }), { kind: 'settled', filled: 0.01, price: 2_000 });
  assert.deepEqual(childOf({ ok: false, state: 'rejected', id: null, problems: [], legs: [{ kind: 'error', detail: REC.orderNoMatch.response.data.statuses[0].error }], detail: null }), { kind: 'settled', filled: 0, price: null });
  assert.deepEqual(childOf({ ok: false, state: 'refused', id: null, problems: ['BUILDER'], legs: [], detail: null }), { kind: 'refused', problems: ['BUILDER'], detail: null });
  assert.deepEqual(childOf({ ok: false, state: 'unknown', id: null, problems: [], legs: [], detail: null }), { kind: 'unknown', expiresAfter: null });
  assert.deepEqual(childOf({ ok: false, state: 'unknown', id: null, problems: [], legs: [], detail: null, expiresAfter: T0 + 15_000 }), { kind: 'unknown', expiresAfter: T0 + 15_000 }, 'a lost answer says when its action can no longer land');
  /* The answer lost and the order found by its id: an immediate-or-cancel that found nothing is «iocCancelRejected». */
  assert.deepEqual(childOf({ ok: false, state: 'rejected', id: null, problems: [], legs: [{ kind: 'error', detail: 'iocCancelRejected' }], detail: 'iocCancelRejected', settledBy: 'status' }), { kind: 'settled', filled: 0, price: null });
  /* Hyperliquid's clock not known: nothing was signed — the child did not go. */
  assert.deepEqual(childOf({ ok: false, state: 'refused', id: null, problems: ['NO_CLOCK'], legs: [], detail: null }), { kind: 'unsent', detail: 'NO_CLOCK' });
  /* Refused by Hyperliquid itself for its expiry: nothing done. Settled «never placed» on a node's word: not known. */
  assert.deepEqual(childOf({ ok: false, state: 'expired', id: null, problems: [], legs: [], detail: 'Action expired', settledBy: 'answer' }), { kind: 'settled', filled: 0, price: null });
  assert.deepEqual(childOf({ ok: false, state: 'expired', id: null, problems: [], legs: [], detail: 'not placed', settledBy: 'status', expiresAfter: T0 + 15_000 }), { kind: 'unknown', expiresAfter: T0 + 15_000 });
  assert.deepEqual(childOf({ ok: false, state: 'rejected', id: null, problems: [], legs: [{ kind: 'error', detail: 'Insufficient margin to place order.' }], detail: null }), { kind: 'refused', problems: [], detail: 'Insufficient margin to place order.' });
});

test('recorded answers: a trailing stop is an ordinary reduce-only stop with RXN’s builder; a move places anew, then takes the old off', async () => {
  const v = replay({ position: 0.5 });
  let run = trailRun({ id: 'own-trail', place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', pct: 2, activation: null, best: 2_000, now: T0 });
  run = await trailStep(run, v.port, T0);
  const first = v.s.sent.filter((a) => a.type === 'order');
  assert.equal(first.length, 1);
  assert.deepEqual(first[0].builder, { b: BUILDER, f: 20 }, 'RXN’s builder at 2 bps — the rate of a stop by hand');
  const o = first[0].orders[0];
  assert.equal(o.b, false, 'a long’s stop sells');
  assert.equal(o.r, true, 'reduce-only');
  assert.equal(o.s, '0.5');
  assert.deepEqual(o.t, { trigger: { isMarket: true, triggerPx: '1960', tpsl: 'sl' } });
  assert.ok(isTrailCloid(o.c));
  assert.equal(run.stop.trigger, 1_960);
  assert.equal(v.s.sent.some((a) => a.type === 'trailingStop'), false, 'no Hyperliquid trailing stop: it would carry no builder');
  /* The price runs to 2,100: the stop goes to 2,058 — the new one first, the old one off after. */
  v.s.mid = 2_100;
  v.setClock(T0 + 10_000);
  run = await trailStep(run, v.port, T0 + 10_000);
  const tail = v.s.sent.slice(-2);
  assert.equal(tail[0].type, 'order');
  assert.equal(tail[0].orders[0].t.trigger.triggerPx, '2058');
  assert.deepEqual(tail[0].builder, { b: BUILDER, f: 20 });
  assert.equal(tail[1].type, 'cancelByCloid');
  assert.equal(tail[1].cancels[0].cloid, o.c, 'the old stop came off by its id');
  assert.equal(run.stop.trigger, 2_058);
  assert.equal(run.moves, 1);
  assert.equal(run.old, null);
  /* A tick later and a hair higher: too small a gain to spend two requests on. */
  v.s.mid = 2_101;
  const sentBefore = v.s.sent.length;
  v.setClock(T0 + 20_000);
  run = await trailStep(run, v.port, T0 + 20_000);
  assert.equal(v.s.sent.length, sentBefore);
  /* The position closed elsewhere: read gone once, it is read again a moment later before the run ends. */
  v.s.position = 0;
  v.setClock(T0 + 30_000);
  run = await trailStep(run, v.port, T0 + 30_000);
  assert.equal(run.state, 'running', 'one read of no position is not yet no position');
  v.setClock(T0 + 32_000);
  run = await trailStep(run, v.port, T0 + 32_000);
  assert.equal(run.state, 'done');
  assert.equal(run.end, 'FLAT');
  assert.equal(v.s.sent.at(-1).type, 'cancelByCloid', 'its stop, still waiting, came off');
});

test('a trailing run whose stop was taken off elsewhere says so and places nothing the person took away', async () => {
  const v = replay({ position: 0.5 });
  let run = trailRun({ id: 'own-trail', place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', pct: 2, activation: null, best: 2_000, now: T0 });
  run = await trailStep(run, v.port, T0);
  v.s.orders.get(run.stop.key).status = 'canceled';
  const sent = v.s.sent.length;
  v.setClock(T0 + 15_000);
  run = await trailStep(run, v.port, T0 + 15_000);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'STOP_GONE');
  assert.equal(v.s.sent.length, sent);
});
