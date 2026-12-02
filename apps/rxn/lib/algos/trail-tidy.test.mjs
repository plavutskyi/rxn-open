/**
 * RXN's own trailing stop where its stop would be left behind: the position closed by hand and the stop's cancel answered
 * with a 502; cancels that keep failing; the tab closed in the middle of a move and opened again three minutes later.
 * What is held: never «the position is closed» while a stop of its own still stands; never two stops left.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { afterGap } from './runs.ts';
import { trailRun } from './runs.ts';
import { TIDY_MS, trailStep } from './trail-run.ts';
import { replay, T0, USER } from './fixtures/replay.mjs';

const newTrail = (patch = {}) => trailRun({ id: 'own-trail', place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', pct: 2, activation: null, best: 2_000, now: T0, ...patch });
const cancels = (s) => s.sent.filter((a) => a.type === 'cancelByCloid');
const openStops = (s) => [...s.orders.values()].filter((o) => o.trigger && o.status === 'open');

test('the position closed by hand, its stop’s cancel answered 502: never «closed» while the stop stands — tried again, then «closed» once it is off', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  const key = run.stop.key;
  assert.equal(openStops(v.s).length, 1);
  v.s.position = 0;
  v.s.failCancels = 2;
  let tidying = false;
  for (let at = v.setClock(T0 + 500); run.state === 'running' && at < T0 + 300_000; at = v.setClock(at + 500)) {
    run = await trailStep(run, v.port, at);
    if (run.state === 'running' && run.wait === 'TIDY') tidying = true;
    if (run.state !== 'running' && run.end === 'FLAT') assert.equal(v.s.orders.get(key).status, 'canceled', '«closed» only once its stop is off');
    if (run.state === 'running') assert.equal(run.end, null);
  }
  assert.ok(tidying, 'it said it was taking its stop off');
  assert.equal(run.end, 'FLAT');
  assert.equal(run.stop, null);
  assert.equal(cancels(v.s).length, 3, 'two cancels answered 502, the third took it off');
  assert.equal(openStops(v.s).length, 0, 'no stop of its own left on the market');
});

test('cancels that keep failing: after a minute the run stops saying its stop still stands — never «closed»', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  const key = run.stop.key;
  v.s.position = 0;
  v.s.failCancels = Infinity;
  for (let at = v.setClock(T0 + 500); run.state === 'running' && at < T0 + 600_000; at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'STOP_LEFT');
  assert.equal(run.stop.key, key, 'the stop that stands is said with its price');
  assert.equal(v.s.orders.get(key).status, 'open');
  assert.ok(cancels(v.s).length >= 2, 'tried more than once');
  assert.ok(run.aliveAt - T0 >= TIDY_MS);
});

test('the tab closed in the middle of a move and opened three minutes later: «stopped while away» with one stop — the new one; the old taken off', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  assert.equal(run.stop.trigger, 1_960);
  /* The price runs to 2,100: the new stop goes to 2,058 — and the tab closes before the old one comes off. What the tab
     kept is the run as written right before the new stop went. */
  v.s.mid = 2_100;
  v.setClock(T0 + 6_000);
  let kept = null;
  await trailStep(run, { ...v.port, cancelStop: async () => Promise.reject(new Error('the tab closed')) }, T0 + 6_000, (r) => (kept = r));
  assert.ok(kept.placing, 'the new stop’s id written down before it went');
  assert.equal(openStops(v.s).length, 2, 'two stops on the market when the tab closed');
  /* Three minutes later: the tab opens again and reads what it kept. */
  const back = v.setClock(T0 + 6_000 + 180_000);
  run = afterGap({ ...kept, away: undefined }, back);
  assert.equal(run.state, 'running', 'caught in a move: it tidies before it says it stopped');
  assert.equal(run.finish.end, 'AWAY');
  for (let at = back; run.state === 'running' && at < back + 120_000; at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  assert.equal(run.end, 'AWAY');
  const left = openStops(v.s);
  assert.equal(left.length, 1, 'one stop left, never two');
  assert.equal(left[0].triggerPx, '2058', 'the new one, where the move put it');
  assert.equal(run.stop.trigger, 2_058);
  assert.equal(v.s.sent.filter((a) => a.type === 'order').length, 2, 'nothing placed after it came back');
});

test('the tab came back after three minutes with no move under way: «stopped while away» at once, its stop where it stood', () => {
  const run = afterGap({ ...newTrail(), stop: { key: '0x72786e747261696c0000000000000100', trigger: 1_960, size: 0.5 } }, T0 + 180_001);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'AWAY');
  assert.equal(run.stop.trigger, 1_960);
});

test('frozen for minutes while taking its stop off after the position closed: back, it finishes taking it off before it says «closed»', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  const key = run.stop.key;
  v.s.position = 0;
  v.s.failCancels = 1;
  for (let at = v.setClock(T0 + 500); run.state === 'running' && !(run.finish && run.oldTriedAt); at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  assert.equal(run.state, 'running');
  assert.equal(run.finish.end, 'FLAT');
  assert.equal(v.s.orders.get(key).status, 'open', 'its first cancel failed: the stop stands');
  /* The computer sleeps for three minutes; the tab wakes and reads what it kept. */
  const back = v.setClock(v.clock() + 180_000);
  run = afterGap(run, back);
  assert.equal(run.state, 'running', 'still ending: its stop is taken off first');
  for (let at = back; run.state === 'running' && at < back + 60_000; at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  assert.equal(run.end, 'FLAT');
  assert.equal(v.s.orders.get(key).status, 'canceled');
});
