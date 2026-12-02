/**
 * RXN's own TWAP where the venue's word is late, lost or never comes — each the way Hyperliquid fails: an info node frozen
 * behind the venue, an answer lost, a request that lands long after it went, a tab whose page reads nothing (in the
 * background), «Panic» in another tab while an order is on its way to be signed. What is held each time: a «never heard
 * of» never counts a child as not gone — not on this tab's timer, not on Hyperliquid's clock; every child carries an
 * expiry; never more coins than asked; «filled» only when it is known.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { slicePlan } from '../../engine/slices.ts';
import { BLIND_MS, twapStep, UNSURE_MS } from './twap-run.ts';
import { drive, ETH_PLAN, filledCoins, newTwap, replay, sentCoins, T0 } from './fixtures/replay.mjs';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const childPosts = (s) => s.posts.filter((p) => p.action.type === 'order' && !('trigger' in p.action.orders[0].t));

test('an info node frozen for a minute and the ninth answer lost: the run waits for Hyperliquid’s own clock — 0.1 of 0.1, never 0.11', async () => {
  const v = replay({ lose: new Set([8]) });
  /* The node freezes a moment before the ninth child goes and answers as it stood then for a minute: «never heard of», its
     fills without the ninth, its clock a minute behind. */
  v.s.frozen = { from: T0 + 239_000, until: T0 + 299_000 };
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 600_000);
  close(filledCoins(v.s), 0.1);
  close(sentCoins(v.s), 0.1);
  close(run.filled, 0.1);
  assert.equal(run.end, 'FILLED');
  const ninth = run.children[8];
  assert.equal(ninth.state, 'filled', 'found by its id once the node caught up');
  assert.equal(typeof ninth.expiresAfter, 'number', 'its expiry said with the lost answer');
  /* Not one order while the ninth's fate was not known. */
  const tenth = childPosts(v.s)[9];
  assert.ok(tenth.at >= T0 + 299_000, `the tenth went at ${tenth.at - T0} — only once the node came back`);
});

test('the node stays frozen past the run’s patience: it stops «not known» with what it knows — never «filled», nothing more bought', async () => {
  const v = replay({ lose: new Set([8]) });
  v.s.frozen = { from: T0 + 239_000, until: T0 + 900_000 };
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 600_000);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'UNSURE');
  assert.equal(childPosts(v.s).length, 9, 'nothing past the child whose fate is not known');
  assert.ok(filledCoins(v.s) <= 0.1 + 1e-9);
  assert.ok(run.filled <= 0.09 + 1e-9, `it says ${run.filled}: only what it knows`);
  assert.ok(run.aliveAt - run.children[8].at >= UNSURE_MS);
});

test('a request stuck on its way lands 40 s late: Hyperliquid refuses it for its expiry; the run never took «never heard of» for «did not go» — nothing more sent, it stops not knowing, never past what it was asked', async () => {
  const v = replay({ late: new Map([[3, 40_000]]) });
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 600_000);
  assert.equal(v.s.refusedLate, 1, 'refused when it came: past its expiry');
  assert.equal(run.children[3].state, 'unknown');
  assert.equal(childPosts(v.s).length, 4, 'nothing after the child whose fate is not known');
  assert.equal(run.end, 'UNSURE');
  close(filledCoins(v.s), 0.03);
  close(run.filled, 0.03);
});

test('a tab in the background, its page reading nothing: every part still carries an expiry — at its own time, at its own size', async () => {
  for (const stepMs of [15_000, 10_000]) {
    const v = replay();
    const plan = slicePlan({ ...ETH_PLAN, total: 0.12, durationMs: 120_000, stepMs });
    /* Nothing feeds the engine Hyperliquid's clock here but the run's own door: as in a tab the page no longer reads in. */
    assert.equal(v.tools.engine.venueNow(), null);
    const run = await drive(newTwap(plan), v.port, v.setClock, T0, T0 + 200_000);
    const posted = childPosts(v.s);
    assert.equal(posted.length, plan.children.length, `${stepMs / 1000} s: one order a part`);
    posted.forEach((p, i) => {
      assert.equal(typeof p.expiresAfter, 'number', `part ${i} carries an expiry`);
      assert.ok(p.expiresAfter > p.at && p.expiresAfter <= p.at + 15_001, `part ${i}: expiry within the engine's span`);
      assert.equal(p.at, T0 + i * stepMs, `part ${i} at its own time`);
      assert.equal(Number(p.action.orders[0].s), plan.children[i].size, `part ${i} at its own size`);
    });
    close(filledCoins(v.s), 0.12);
    assert.equal(run.end, 'FILLED');
  }
});

test('Hyperliquid’s clock cannot be read: nothing is signed without an expiry — a minute later the run stops and says so', async () => {
  const v = replay({ clockDown: true });
  const port = { ...v.port, clock: async () => false };
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), port, v.setClock, T0, T0 + 120_000);
  assert.equal(childPosts(v.s).length, 0);
  assert.equal(run.end, 'NO_VENUE');
  assert.ok(run.aliveAt - T0 >= BLIND_MS);
  /* And the engine itself refuses an order that asks for an expiry it cannot give: the door's word is not the only guard. */
  const outcome = await v.tools.algoOrder({ coin: 'ETH', side: 'long', size: '0.01', price: '2006', tif: 'Ioc', reduceOnly: false }, undefined, { needsExpiry: true });
  assert.deepEqual([outcome.state, outcome.problems], ['refused', ['NO_CLOCK']]);
  assert.equal(childPosts(v.s).length, 0);
});

test('«Panic» in another tab while a child is on its way to be signed: the engine asks the run once more right before signing — nothing goes', async () => {
  const v = replay();
  let panic = false;
  /* The word comes while the tools read the markets: after the step's own last check, before the signature. */
  v.s.onInfo = (body) => {
    if (body.type === 'metaAndAssetCtxs') panic = true;
  };
  const run = await twapStep(newTwap(slicePlan(ETH_PLAN)), v.port, T0, undefined, { go: () => !panic });
  assert.equal(panic, true, 'the panic came on the way');
  assert.equal(v.s.posts.length, 0, 'nothing signed, nothing sent');
  assert.equal(run.sending, null);
  assert.equal(run.children[0].state, 'missed');
  /* The run keeps running here: the store holds the end it was stopped with (`merge`). */
  assert.equal(run.state, 'running');
});

test('a lost answer of a child that found nothing: found by its id as «iocCancelRejected» — nothing refused, the run goes on to fill', async () => {
  const v = replay({ misses: new Set([2]), lose: new Set([2]) });
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 600_000);
  assert.equal(run.children[2].state, 'missed');
  assert.notEqual(run.end, 'REFUSED');
  assert.equal(run.end, 'FILLED');
  close(filledCoins(v.s), 0.1);
});
