/**
 * RXN's own TWAP and trailing stop when the info node behind Hyperliquid's API lags its book while the clock it says
 * (`clearinghouseState.time`) is fresh — its server's own time, or a node other than the one asked about the order. A
 * «never heard of» then proves nothing, whatever any clock reads: a TWAP never sends a child beside one that may have
 * filled, a trailing run never leaves a second stop unsaid. The waits here run far past the engine's span and margin
 * (15 s and 5 s), and the engine is given no margin at all: nothing holds on it.
 *
 * Also: this tab's patience counted from its own asking (a reload starts it again); a trailing run that cannot learn
 * what became of its stop still tidies; a trailing run whose old stop will not come off ends once the position is gone.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { slicePlan } from '../../engine/slices.ts';
import { askAgain, UNSURE_MS, UNSURE_READS } from './patience.ts';
import { afterGap, trailRun } from './runs.ts';
import { STOP_RECHECK_MS, TIDY_MS, trailStep } from './trail-run.ts';
import { twapStep } from './twap-run.ts';
import { drive, ETH_PLAN, filledCoins, newTwap, replay, sentCoins, T0, USER } from './fixtures/replay.mjs';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const childPosts = (s) => s.posts.filter((p) => p.action.type === 'order' && !('trigger' in p.action.orders[0].t));
const stopPosts = (s) => s.posts.filter((p) => p.action.type === 'order' && 'trigger' in p.action.orders[0].t);
const openStops = (s) => [...s.orders.values()].filter((o) => o.trigger && o.status === 'open');
const NO_MARGIN = { settleGraceMs: 0 };
const newTrail = (patch = {}) => trailRun({ id: 'own-trail', place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', pct: 2, activation: null, best: 2_000, now: T0, ...patch });

/* ------------------------------------------------------------------ a TWAP -- */

for (const lagMs of [30_000, 60_000, 85_000]) {
  test(`M1: the node lags ${lagMs / 1000} s behind the book, its clock fresh, the third answer lost, no engine margin: found once the node catches up — 0.1 of 0.1, nothing sent meanwhile`, async () => {
    const v = replay({ lose: new Set([2]), engine: NO_MARGIN });
    /* The node's orders and fills freeze a moment before the third child goes; the clock it says keeps the time now. */
    v.s.frozen = { from: T0 + 59_000, until: T0 + 59_000 + lagMs, clock: 'fresh' };
    const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 700_000);
    close(filledCoins(v.s), 0.1);
    close(sentCoins(v.s), 0.1);
    close(run.filled, 0.1);
    assert.equal(run.end, 'FILLED');
    assert.equal(run.children[2].state, 'filled');
    const fourth = childPosts(v.s)[3];
    assert.ok(fourth.at >= T0 + 59_000 + lagMs, `the fourth went at ${(fourth.at - T0) / 1000} s — only once the node said what the third did`);
    /* Hyperliquid's clock was read past the third's expiry long before: it settled nothing. */
    assert.ok(v.s.posts[2].expiresAfter + 2_000 < T0 + 59_000 + lagMs);
  });
}

test('M1: the node lags ten minutes, its clock fresh, no engine margin: the run stops «not known» — not one child beside the lost one, never past what was asked', async () => {
  const v = replay({ lose: new Set([2]), engine: NO_MARGIN });
  v.s.frozen = { from: T0 + 59_000, until: T0 + 659_000, clock: 'fresh' };
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 700_000);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'UNSURE');
  assert.equal(childPosts(v.s).length, 3, 'nothing after the child whose fate is not known');
  assert.ok(filledCoins(v.s) <= 0.1 + 1e-9);
  assert.ok(run.filled <= 0.02 + 1e-9, `it says ${run.filled}: only what it knows`);
  assert.equal(run.children[2].state, 'unknown');
});

test('M1: the node lags, its clock fresh, but the fills it serves already hold the lost child: its coins there are proof it went — counted, the run goes on', async () => {
  const v = replay({ lose: new Set([2]), engine: NO_MARGIN, unheardUntil: T0 + 400_000 });
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 400_000);
  close(filledCoins(v.s), 0.1);
  close(run.filled, 0.1);
  assert.equal(run.end, 'FILLED');
});

/* ------------------------------------------------------- a trailing stop -- */

test('M1: a stop whose answer was lost, the node lagging two minutes with a fresh clock: settled by a cancel past its expiry — never two stops of its own standing', async () => {
  const v = replay({ position: 0.5, loseStops: true, engine: NO_MARGIN });
  v.s.frozen = { from: T0 - 1, until: T0 + 120_000, clock: 'fresh' };
  let run = await trailStep(newTrail(), v.port, T0);
  assert.ok(run.placing, 'its fate not known when the step ends');
  for (let at = v.setClock(v.clock() + 500); at < T0 + 240_000 && run.state === 'running'; at = v.setClock(at + 500)) {
    run = await trailStep(run, v.port, at);
    assert.ok(openStops(v.s).length <= 1, `at ${(at - T0) / 1000} s: ${openStops(v.s).length} stops of its own stand`);
  }
  /* The cancel went only once Hyperliquid's clock read past the stop's expiry, and the venue's own answer settled it. */
  const first = v.s.cancelled[0];
  assert.ok(first, 'a cancel by its id settled it');
  assert.ok(first.at > stopPosts(v.s)[0].expiresAfter + 5_000);
  assert.equal(first.said, 'success', 'it stood, and is off');
  assert.equal(openStops(v.s).length, 1, 'one stop of its own protects the position');
  assert.equal(run.state, 'running');
  assert.equal(run.placing, null);
  assert.equal(run.stop.key, openStops(v.s)[0] && [...v.s.orders.entries()].find(([, o]) => o === openStops(v.s)[0])[0]);
});

test('M1: a stop request held on its way lands 40 s late and is refused for its expiry; the cancel past its expiry is answered «never placed» — one stop placed after, never two', async () => {
  const v = replay({ position: 0.5, lateStops: new Map([[0, 40_000]]), engine: NO_MARGIN });
  v.s.frozen = { from: T0 - 1, until: T0 + 120_000, clock: 'fresh' };
  let run = await trailStep(newTrail(), v.port, T0);
  assert.ok(run.placing);
  for (let at = v.setClock(v.clock() + 500); at < T0 + 200_000 && run.state === 'running'; at = v.setClock(at + 500)) {
    run = await trailStep(run, v.port, at);
    assert.ok(openStops(v.s).length <= 1);
  }
  assert.equal(v.s.refusedLate, 1, 'Hyperliquid refused the late stop');
  assert.equal(v.s.cancelled[0].said.error, 'Order was never placed, already canceled, or filled.');
  assert.equal(openStops(v.s).length, 1, 'one stop, placed once the first was known never to stand');
  assert.equal(stopPosts(v.s).length, 2);
  assert.equal(run.state, 'running');
});

test('M1: the chain behind Hyperliquid’s clock by 20 s — a stop held 30 s on its way still lands after the cancel said «never placed»; the second cancel a minute later takes it off: never two stops for good', async () => {
  const v = replay({ position: 0.5, lateStops: new Map([[0, 30_000]]), chainLagMs: 20_000, engine: NO_MARGIN });
  let run = await trailStep(newTrail(), v.port, T0);
  assert.ok(run.placing);
  for (let at = v.setClock(v.clock() + 500); at < T0 + 200_000 && run.state === 'running'; at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  /* The first cancel said «never placed»; the held stop landed after it all the same. */
  assert.equal(v.s.refusedLate, 0, 'the chain behind took the held stop');
  assert.equal(v.s.cancelled[0].said.error, 'Order was never placed, already canceled, or filled.');
  assert.equal(openStops(v.s).length, 1, 'one stop of its own protects the position — never the held one beside it');
  const held = stopPosts(v.s)[0].action.orders[0].c;
  const again = v.s.cancelled.filter((c) => c.cloid === held);
  assert.equal(again.length, 2, 'cancelled once more by its id');
  assert.ok(again[1].at - again[0].at >= STOP_RECHECK_MS);
  assert.equal(again[1].said, 'success', 'the stop that landed late came off');
  assert.equal(run.state, 'running');
  assert.deepEqual(run.rechecks, []);
});

test('M1: a stop settled «never placed» and the position closed before its second cancel: the run cancels once more, then says «closed» — not before', async () => {
  const v = replay({ position: 0.5, lateStops: new Map([[0, 30_000]]), chainLagMs: 20_000, engine: NO_MARGIN });
  let run = await trailStep(newTrail(), v.port, T0);
  let at = v.clock();
  for (at = v.setClock(at + 500); !run.rechecks?.length && at < T0 + 120_000; at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  assert.equal(run.rechecks?.length, 1, 'settled «never placed», a second cancel due');
  const due = run.rechecks[0].at;
  v.s.position = 0;
  for (at = v.setClock(at + 500); at < T0 + 300_000 && run.state === 'running'; at = v.setClock(at + 500)) {
    run = await trailStep(run, v.port, at);
    if (run.state !== 'running') assert.ok(at >= due, 'not over before its second cancel');
  }
  assert.equal(run.state, 'done');
  assert.equal(run.end, 'FLAT');
  assert.equal(v.s.cancelled.filter((c) => c.cloid === stopPosts(v.s)[0].action.orders[0].c).length, 2);
  assert.equal(openStops(v.s).length, 0, 'no stop of its own left');
});

test('M1: two stops in a row settled «never placed» within a minute, both landed late behind the chain: each is cancelled once more — never a stop of its own left beside the one that protects', async () => {
  const v = replay({ position: 0.5, lateStops: new Map([[0, 30_000], [1, 30_000]]), chainLagMs: 20_000, engine: NO_MARGIN });
  let run = await trailStep(newTrail(), v.port, T0);
  for (let at = v.setClock(v.clock() + 500); at < T0 + 300_000 && run.state === 'running'; at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  const held = stopPosts(v.s).slice(0, 2).map((p) => p.action.orders[0].c);
  assert.equal(v.s.refusedLate, 0, 'the chain behind took both held stops');
  for (const key of held) assert.equal(v.s.cancelled.filter((c) => c.cloid === key).length, 2, `${key}: cancelled once more`);
  assert.equal(openStops(v.s).length, 1, 'one stop of its own protects the position');
  assert.equal(run.state, 'running');
  assert.deepEqual(run.rechecks, []);
});

/* ------------------------------------------------- this tab's own patience -- */

test('a tab reloaded 100 s after a child went, its fate still unread: it asks its own full patience — not «not known» at once', async () => {
  const v = replay({ lose: new Set([0]), statusDown: true, fillsDown: true });
  const kept = await twapStep(newTwap(slicePlan(ETH_PLAN)), v.port, T0);
  assert.equal(kept.children[0].state, 'unknown');
  /* The tab closed at once and opened 100 s later — within the time a run goes on. */
  const back = v.setClock(T0 + 100_000);
  let run = afterGap(askAgain({ ...kept, aliveAt: T0 + 20_000 }), back);
  assert.equal(run.state, 'running');
  for (let at = back; run.state === 'running' && at < back + 30_000; at = v.setClock(at + 500)) run = await twapStep(run, v.port, at);
  assert.equal(run.state, 'running', 'still asking 30 s after the reload');
  run = await drive(run, v.port, v.setClock, v.clock() + 500, back + 300_000);
  assert.equal(run.end, 'UNSURE');
  assert.ok(run.aliveAt - back >= UNSURE_MS, `«not known» ${(run.aliveAt - back) / 1000} s after the reload`);
  assert.equal(childPosts(v.s).length, 1);
});

test('a tab whose timer the browser slowed asks fewer times than its clock says: «not known» only after enough asks too', async () => {
  const v = replay({ lose: new Set([0]), statusDown: true, fillsDown: true });
  let run = await twapStep(newTwap(slicePlan(ETH_PLAN)), v.port, T0);
  /* One step every 40 s. */
  const seen = [];
  for (let at = T0 + 40_000; run.state === 'running' && at < T0 + 600_000; at += 40_000) {
    v.setClock(at);
    run = await twapStep(run, v.port, at);
    seen.push(run.asks ?? 0);
  }
  assert.equal(run.end, 'UNSURE');
  assert.ok(seen.length >= UNSURE_READS, `${seen.length} steps before it gave up`);
});

test('a trailing run that cannot learn what became of its stop: past its patience it ends tidying — still settling that stop — then «not known»; found meanwhile, it leaves one stop', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  const first = run.stop.key;
  /* The price runs up; the new stop's answer is lost, and the venue's status and its clock cannot be read. */
  v.s.mid = 2_100;
  v.s.loseStops = true;
  v.s.statusDown = true;
  const blindClock = { ...v.port, venueTime: async () => null };
  v.setClock(T0 + 6_000);
  run = await trailStep(run, blindClock, T0 + 6_000);
  assert.ok(run.placing);
  const placed = run.placing.key;
  for (let at = v.setClock(v.clock() + 500); at < T0 + 6_000 + UNSURE_MS + 30_000; at = v.setClock(at + 500)) run = await trailStep(run, blindClock, at);
  assert.equal(run.state, 'running', 'it does not drop its stops: it tidies');
  assert.equal(run.finish.end, 'UNSURE');
  assert.equal(run.wait, 'TIDY');
  /* The venue answers again: the new stop stands — the run's now — and the old one is taken off before it is over. */
  v.s.statusDown = false;
  for (let at = v.setClock(v.clock() + 500); run.state === 'running' && at < T0 + 400_000; at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  assert.equal(run.end, 'UNSURE');
  assert.equal(v.s.orders.get(first).status, 'canceled', 'the old stop taken off');
  assert.equal(v.s.orders.get(placed).status, 'open');
  assert.equal(openStops(v.s).length, 1, 'one stop left, never two');
  assert.equal(stopPosts(v.s).length, 2, 'nothing placed after it stopped knowing');
});

test('a trailing run that never learns what became of its stop: «not known» within its patience and the tidying after — never «running» for good', async () => {
  const v = replay({ position: 0.5, loseStops: true, statusDown: true });
  const blindClock = { ...v.port, venueTime: async () => null };
  let run = await trailStep(newTrail(), blindClock, T0);
  assert.ok(run.placing);
  for (let at = v.setClock(v.clock() + 500); run.state === 'running' && at < T0 + 600_000; at = v.setClock(at + 500)) run = await trailStep(run, blindClock, at);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'UNSURE');
  assert.ok(run.aliveAt - T0 <= 20_000 + UNSURE_MS + TIDY_MS + 2_000);
});

/* ------------------------------------------------ an old stop that stays -- */

test('the position closed while the old stop of a move will not come off: the run ends within TIDY_MS saying its stop still stands — never «running» for good', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  v.s.mid = 2_100;
  v.setClock(T0 + 6_000);
  const port = { ...v.port, cancelStop: async () => false };
  run = await trailStep(run, port, T0 + 6_000);
  assert.ok(run.old, 'the old stop waits to come off');
  /* Closed by hand. */
  v.s.position = 0;
  const closedAt = v.clock();
  for (let at = v.setClock(closedAt + 500); run.state === 'running' && at < closedAt + 600_000; at = v.setClock(at + 500)) run = await trailStep(run, port, at);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'STOP_LEFT');
  assert.ok(run.aliveAt - closedAt <= TIDY_MS + 10_000, `over ${(run.aliveAt - closedAt) / 1000} s after the close`);
});

test('the position closed while the old stop will not come off — then it does: both its stops off, then «closed»', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  v.s.mid = 2_100;
  v.setClock(T0 + 6_000);
  v.s.failCancels = 3;
  run = await trailStep(run, v.port, T0 + 6_000);
  assert.ok(run.old);
  v.s.position = 0;
  for (let at = v.setClock(v.clock() + 500); run.state === 'running' && at < T0 + 300_000; at = v.setClock(at + 500)) run = await trailStep(run, v.port, at);
  assert.equal(run.end, 'FLAT');
  assert.equal(openStops(v.s).length, 0, 'no stop of its own left');
});

/* ------------------------------------------------- «Panic» while signing -- */

test('«Panic» in another tab while the key signs a child: the engine asks the run again right before the send — signed, never sent', async () => {
  let panic = false;
  const v = replay({ onSign: (action) => void (action.type === 'order' && (panic = true)) });
  const run = await twapStep(newTwap(slicePlan(ETH_PLAN)), v.port, T0, undefined, { go: () => !panic });
  assert.equal(panic, true);
  assert.equal(v.s.posts.length, 0, 'nothing sent');
  assert.equal(run.sending, null);
  assert.equal(run.children[0].state, 'missed');
});

test('the tab back after three minutes with a child on its way: «stopped while away» — and that child still learned, its coins counted', async () => {
  const v = replay({ lose: new Set([0]), statusDown: true, fillsDown: true });
  const kept = await twapStep(newTwap(slicePlan(ETH_PLAN)), v.port, T0);
  assert.equal(kept.children[0].state, 'unknown');
  const back = v.setClock(T0 + 200_000);
  let run = afterGap(askAgain(kept), back);
  assert.deepEqual([run.state, run.end, run.sending], ['stopped', 'AWAY', kept.sending]);
  v.s.statusDown = false;
  v.s.fillsDown = false;
  for (let at = back; run.sending && at < back + 30_000; at = v.setClock(at + 500)) run = await twapStep(run, v.port, at);
  assert.equal(run.sending, null);
  assert.equal(run.end, 'AWAY');
  close(run.filled, 0.01);
  assert.equal(run.children[0].state, 'filled');
  assert.equal(childPosts(v.s).length, 1, 'nothing sent after it stopped');
});
