// The algorithm journal's runs on the device, read back defensively; what each watcher writes down of a run —
// a chase, Hyperliquid's TWAP, a live grid, practice's bots — and that nothing of it is ever in the way of an order or an
// algorithm.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createStore } from 'zustand/vanilla';

import { RUN_ALIVE_MS, runFact } from '../../engine/algo-journal.ts';
import { twapKey } from '../../engine/receipt.ts';
import { CHASE_MARK, chaseRun, gridRun, lineOf, practiceRun, twapChange, twapRun } from './algo-notes.ts';
import { ALGO_RUNS_STORE, later, noted, parseRuns, useAlgoRuns, withRunNote } from './algo-runs.ts';

const NOW = Date.parse('2026-11-07T12:00:00Z');
const OWNER = '0x1111111111111111111111111111111111111111';
const OP = '0x72786e63686173650102030405060700';
const OP2 = '0x72786e63686173650a0b0c0d0e0f1000';

/** A chase as its store keeps it, a moment after «Chase» was pressed: its first order written down, not answered yet. */
const chase = (over = {}) => ({
  id: 'k3f9a2b1',
  owner: OWNER,
  plan: { coin: 'BTC', side: 'long', total: 0, cap: 101_000, takeAt: null, szDecimals: 5, reduceOnly: false },
  filled: 0,
  resting: 0,
  cloid: null,
  price: null,
  sending: OP,
  startedAt: NOW,
  state: 'running',
  opening: true,
  words: null,
  ...over,
});

const PLAN = () => ({ mid: 100_000, estimate: { average: 101_000, taken: 0, slippageBps: 100, exchangeBps: 1.5, rxnBps: 1 } });


test('what the device kept is read back whole or not at all', () => {
  const run = chaseRun({ run: null, chase: chase(), first: true, now: NOW, plan: PLAN });
  assert.ok(run);
  assert.deepEqual(parseRuns(JSON.stringify({ v: 1, runs: [run, { ...run, kind: 'pov' }] })), [run]);
  for (const bad of [null, '', 'not json', '{"v":2,"runs":[]}', '[]']) assert.deepEqual(parseRuns(bad), []);
});

test('a note never stops an order: what it throws stays with it, the order goes and its answer comes back', async () => {
  assert.equal(noted(() => { throw new Error('a full storage'); }), null);
  let sent = 0;
  const outcome = await withRunNote({ before: () => { throw new Error('no book'); }, send: async () => { sent += 1; return { ok: true, twapId: 7 }; }, after: () => { throw new Error('a full storage'); } });
  assert.equal(sent, 1, 'sent once, whatever the note did');
  assert.deepEqual(outcome, { ok: true, twapId: 7 });
  let seen = 'unset';
  await withRunNote({ before: () => { throw new Error('no book'); }, send: async () => ({ ok: true }), after: (ctx) => { seen = ctx; } });
  assert.equal(seen, null, 'the answer is noted without what the press could not read');
  await assert.rejects(withRunNote({ before: () => 1, send: async () => { throw new Error('not sent'); }, after: () => assert.fail('no answer, no note') }), /not sent/);
});

test('a watcher that throws inside an algorithm\'s change leaves the change whole', () => {
  const store = createStore(() => ({ chases: [] }));
  store.subscribe((state, before) => {
    if (state.chases !== before.chases) noted(() => { throw new Error('the journal broke'); });
  });
  assert.doesNotThrow(() => store.setState({ chases: [chase()] }));
  assert.equal(store.getState().chases.length, 1, 'the chase is in its store as without the journal');
});

test('a chase: its run at the start, its size and plan once answered, each order it wrote down, alive while it runs', () => {
  const start = chaseRun({ run: null, chase: chase(), first: true, now: NOW, plan: PLAN });
  assert.equal(start.kind, 'chase');
  assert.equal(start.account, OWNER);
  assert.equal(start.tag, CHASE_MARK);
  assert.equal(start.page, true, 'a chase lives in the page');
  assert.equal(start.plan.coins, null, 'its size comes with its first answer');
  assert.equal(start.plan.estimate, null);
  assert.equal(start.plan.mid, 100_000);
  assert.deepEqual(start.children.map((c) => c.id), [OP]);
  const answered = chaseRun({ run: start, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, sending: null, cloid: OP, price: 99_995 }), first: false, now: NOW + 600, plan: PLAN });
  assert.equal(answered.plan.coins, 0.01);
  assert.equal(answered.plan.estimate.slippageBps, 100);
  assert.equal(answered.children[0].price, 99_995, 'its price, once it rests');
  const moved = chaseRun({ run: answered, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, sending: OP2, cloid: null, filled: 0.004 }), first: false, now: NOW + 3_000, plan: PLAN });
  assert.equal(moved.children.length, 2);
  assert.equal(moved.own.coins, 0.004);
  assert.equal(chaseRun({ run: moved, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, sending: OP2, cloid: null, filled: 0.004 }), first: false, now: NOW + 3_100, plan: PLAN }), null, 'nothing new: nothing written');
  assert.equal(chaseRun({ run: moved, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, sending: OP2, cloid: null, filled: 0.004 }), first: false, now: NOW + 3_000 + RUN_ALIVE_MS, plan: PLAN }).alive, NOW + 3_000 + RUN_ALIVE_MS);
  const done = chaseRun({ run: moved, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, sending: null, cloid: null, filled: 0.01, state: 'done', words: 'Chase filled: 0.01 of 0.01 BTC.' }), first: false, now: NOW + 9_000, plan: PLAN });
  assert.equal(done.state, 'done');
  assert.equal(done.words, 'Chase filled: 0.01 of 0.01 BTC.');
  assert.equal(chaseRun({ run: done, chase: chase({ away: true }), first: false, now: NOW, plan: PLAN }), null, 'another tab writes its own');
});

test('a chase the page closed on: back paused or ended, its run says interrupted — never done', () => {
  const running = chaseRun({ run: null, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, sending: null, cloid: OP, price: 99_995 }), first: true, now: NOW, plan: PLAN });
  assert.equal(running.state, 'running');
  /* the page reloaded: the store brings the chase back paused, its order resting */
  const back = chaseRun({ run: running, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, sending: null, cloid: OP, price: 99_995, state: 'paused' }), first: true, now: NOW + 120_000, plan: PLAN });
  assert.equal(back.state, 'interrupted');
  assert.equal(back.interruptions, 1);
  /* its order filled while it was away: the store ends it — still interrupted, not done */
  const ended = chaseRun({ run: running, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, filled: 0.01, state: 'stopped', words: 'Ended while the page was closed.' }), first: true, now: NOW + 120_000, plan: PLAN });
  assert.equal(ended.state, 'interrupted');
  assert.ok(ended.endedAt);
  /* resumed: it runs again, its interruption remembered; then filled — done */
  const resumed = chaseRun({ run: back, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, cloid: OP, price: 99_995 }), first: false, now: NOW + 130_000, plan: PLAN });
  assert.equal(resumed.state, 'running');
  assert.equal(resumed.interruptions, 1);
  assert.equal(chaseRun({ run: resumed, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, filled: 0.01, state: 'done' }), first: false, now: NOW + 140_000, plan: PLAN }).state, 'done');
  /* paused by a key change in the same page: paused, not interrupted */
  assert.equal(chaseRun({ run: running, chase: chase({ plan: { ...chase().plan, total: 0.01 }, opening: undefined, cloid: OP, state: 'paused' }), first: false, now: NOW + 1_000, plan: PLAN }).state, 'paused');
  assert.equal(chaseRun({ run: null, chase: chase({ state: 'stopped' }), first: true, now: NOW, plan: PLAN }), null, 'an end with no run kept starts none');
});

test('Hyperliquid\'s TWAP: its run by its id, its slices one order; its end as Hyperliquid says it', () => {
  const run = twapRun({ owner: OWNER, coin: 'ETH', side: 'long', twapId: 42, coins: 0.5, usd: 1_000, minutes: 5, at: NOW, mid: 2_000, estimate: null, now: NOW });
  assert.equal(run.tag, `key:${twapKey('ETH', 42)}`);
  assert.equal(run.page, false, 'it runs on Hyperliquid: a page closed does not stop it');
  const half = twapChange(run, { running: true, status: 'activated', executed: 0.25 }, NOW + 60_000);
  assert.equal(half.own.coins, 0.25);
  assert.equal(twapChange(half, { running: true, status: 'activated', executed: 0.25 }, NOW + 61_000), null, 'nothing new');
  const end = twapChange(half, { running: false, status: 'finished', executed: 0.5 }, NOW + 300_000);
  assert.deepEqual([end.state, end.end], ['done', 'FINISHED']);
  assert.deepEqual([twapChange(half, { running: false, status: 'terminated', executed: 0.3 }, NOW).state], ['stopped']);
});

test('Hyperliquid\'s TWAP held at its price bound, or waiting for its trigger, has not ended: paused, then running again — on its recorded history', () => {
  /* Hyperliquid's own history of 13.11.2026 (`engine/fixtures/hl-rules-2026-11-13/`): a buy of 50 ZEC placed with a trigger
     at 930 and a max price of 940 — «waitingForTrigger», then «activated» ten seconds later. */
  const words = JSON.parse(readFileSync(new URL('../../engine/fixtures/hl-rules-2026-11-13/twap-history-bounded.json', import.meta.url), 'utf8'));
  const zec = words.filter((e) => e.twapId === 2660718).sort((a, b) => a.time - b.time);
  assert.deepEqual(zec.map((e) => e.status.status), ['waitingForTrigger', 'activated']);
  const viewOf = (e, held) => ({ status: e.status.status, executed: Number(e.state.executedSz), running: e.status.status === 'activated', held });
  const run = twapRun({ owner: OWNER, coin: 'ZEC', side: 'long', twapId: 2660718, coins: 50, usd: null, minutes: 1440, at: NOW, mid: 935, estimate: null, now: NOW });
  /* Waiting for its trigger: before this it was written down as ended («WAITINGFORTRIGGER», stopped) and stayed so. */
  const waiting = twapChange(run, viewOf(zec[0]), NOW + 1_000);
  assert.deepEqual([waiting.state, waiting.endedAt, waiting.end], ['paused', null, null]);
  /* The trigger reached: it runs. */
  const running = twapChange(waiting, viewOf(zec[1]), NOW + 11_000);
  assert.deepEqual([running.state, running.endedAt], ['running', null]);
  /* The mark above its max price of 940: held — paused, never ended; back under it, running again. */
  const held = twapChange(running, viewOf(zec[1], true), NOW + 60_000);
  assert.deepEqual([held.state, held.endedAt, held.end], ['paused', null, null]);
  assert.equal(twapChange(held, viewOf(zec[1], true), NOW + 61_000), null, 'nothing new while it is held');
  assert.equal(twapChange(held, viewOf(zec[1], false), NOW + 120_000).state, 'running');
  /* A word Hyperliquid has not said before ends nothing and changes nothing. */
  assert.equal(twapChange(running, { status: 'paused', executed: 0 }, NOW + 60_000), null);
  /* What it has sent never goes down while it lives: a fresher read said 20, the history's start entry says 0. */
  const sent = twapChange(running, { status: 'activated', executed: 20 }, NOW + 200_000);
  assert.equal(sent.own.coins, 20);
  assert.equal(twapChange(sent, viewOf(zec[1]), NOW + 201_000), null);
  /* GRASS on the same day: a max price of 0.455 held it, and it ended «finished» with 129 622.3 of 168 459.8 sent — the
     end's own word is what the run counts, short as it is. */
  const grass = words.filter((e) => e.state.coin === 'GRASS').sort((a, b) => a.time - b.time);
  const g = twapRun({ owner: OWNER, coin: 'GRASS', side: 'long', twapId: 2635699, coins: 168459.8, usd: null, minutes: 210, at: NOW, mid: 0.45, estimate: null, now: NOW });
  const gHeld = twapChange(g, viewOf(grass[0], true), NOW + 1_000);
  assert.equal(gHeld.state, 'paused');
  const gEnd = twapChange(gHeld, viewOf(grass[1]), NOW + 210 * 60_000);
  assert.deepEqual([gEnd.state, gEnd.end, gEnd.own.coins, gEnd.plan.coins], ['done', 'FINISHED', 129622.3, 168459.8]);
  /* Ended, it stays ended: a late word changes neither its state nor its end. */
  assert.equal(twapChange(gEnd, viewOf(grass[0]), NOW + 300 * 60_000), null);
});

test('a live grid: every order it wrote down, its end; practice\'s bots and grids by their market and their own count', () => {
  const grid = { id: 'g1', key: 'a1b2c3', owner: OWNER, coin: 'ETH', plan: { side: 'long', lines: [1_900, 1_950, 2_000], size: 0.01, cap: 0.03 }, startedAt: NOW, state: 'running', end: null, endedAt: null, orders: { '0x72786e67726964a1b2c30102030405000': { price: 1_900, size: 0.01, at: NOW } }, fills: 0, fees: 0, words: null };
  const run = gridRun({ run: null, grid, now: NOW, mid: 1_975 });
  assert.equal(run.tag, 'cloid:0x72786e67726964a1b2c3');
  assert.equal(run.plan.rungs, 3);
  const stopped = gridRun({ run, grid: { ...grid, state: 'stopped', end: 'HAND', endedAt: NOW + 5_000, words: 'Grid stopped.' }, now: NOW + 5_000, mid: null });
  assert.deepEqual([stopped.state, stopped.end, stopped.words], ['stopped', 'HAND', 'Grid stopped.']);
  const bot = practiceRun({ run: null, seen: { kind: 'dca', id: 'b1', coin: 'BTC', side: 'long', startedAt: NOW, status: 'running', end: null, endedAt: null, fills: 0, fees: 0, usd: 600, worst: null, rungs: null }, now: NOW, mid: 100_000 });
  assert.deepEqual([bot.place, bot.account, bot.tag, bot.page], ['practice', null, 'market:BTC', false]);
  const later = practiceRun({ run: bot, seen: { kind: 'dca', id: 'b1', coin: 'BTC', side: 'long', startedAt: NOW, status: 'stopped', end: 'DONE', endedAt: NOW + 9_000, fills: 3, fees: 0.6, usd: 600, worst: null, rungs: null }, now: NOW + 9_000, mid: null });
  assert.deepEqual([later.state, later.end, later.own.fills, later.own.fees], ['stopped', 'DONE', 3, 0.6]);
  assert.equal(practiceRun({ run: later, seen: { kind: 'dca', id: 'b1', coin: 'BTC', side: 'long', startedAt: NOW, status: 'stopped', end: 'DONE', endedAt: NOW + 9_000, fills: 3, fees: 0.6, usd: 600, worst: null, rungs: null }, now: NOW + 20_000, mid: null }), null);
});

test('the algorithm\'s own line, one line and not long', () => {
  assert.equal(lineOf('Stopped:\nbudget'), 'Stopped: budget');
  assert.equal(lineOf(''), null);
  assert.equal(lineOf('x'.repeat(500)).length, 400);
});

test('a run is kept in memory at once and on the device a moment later, in one write — never while the order waits', async () => {
  const writes = [];
  let full = false;
  globalThis.localStorage = {
    getItem: () => (writes.length ? writes[writes.length - 1] : null),
    setItem: (_key, value) => {
      if (full) throw new Error('QuotaExceededError');
      writes.push(value);
    },
  };
  try {
    const a = chaseRun({ run: null, chase: chase({ id: 'mem-a' }), first: true, now: NOW, plan: PLAN });
    const b = chaseRun({ run: null, chase: chase({ id: 'mem-b' }), first: true, now: NOW, plan: PLAN });
    useAlgoRuns.getState().put(a);
    useAlgoRuns.getState().put(b);
    assert.equal(writes.length, 0, 'nothing written while the algorithm\'s own change is under way');
    assert.deepEqual(useAlgoRuns.getState().runs.map((r) => r.id).sort(), ['chase-mem-a', 'chase-mem-b'], 'held in memory at once');
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(writes.length, 1, 'both in one write');
    assert.deepEqual(parseRuns(writes[0]).map((r) => r.id).sort(), ['chase-mem-a', 'chase-mem-b']);
    /* A full storage: the runs live on for this visit, and nothing throws into the order's way. */
    full = true;
    assert.doesNotThrow(() => useAlgoRuns.getState().change('chase-mem-a', (r) => ({ ...r, state: 'paused' })));
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(useAlgoRuns.getState().runs.find((r) => r.id === 'chase-mem-a').state, 'paused', 'kept for this visit');
    full = false;
    useAlgoRuns.getState().drop('chase-mem-b');
    await new Promise((resolve) => setTimeout(resolve, 5));
    const last = parseRuns(writes[writes.length - 1]);
    assert.deepEqual(last.map((r) => [r.id, r.state]), [['chase-mem-a', 'paused']], 'tried again with the next change: the one not kept, and the one put away');
    assert.equal(ALGO_RUNS_STORE, 'rxn.algos.v1');
  } finally {
    delete globalThis.localStorage;
  }
});

test('a note asked for inside an algorithm\'s change runs after it, never before its order goes', async () => {
  const order = [];
  later(() => order.push('note'));
  order.push('order');
  await new Promise((resolve) => setTimeout(resolve, 1));
  assert.deepEqual(order, ['order', 'note']);
  later(() => {
    throw new Error('the journal broke');
  });
  await new Promise((resolve) => setTimeout(resolve, 1));
});
