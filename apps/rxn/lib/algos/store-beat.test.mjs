/**
 * The tab's store of RXN's own runs where the browser gets in the way: a tab two minutes in the background (its own timers
 * slowed to once a minute), «Stop» pressed while a trailing stop is in the middle of a move, «Panic» in another tab while
 * a child is on its way to be signed. What is held: the beat is a worker's, so the parts go at their own times with an
 * expiry; a stopped trailing run places nothing more and leaves one stop; a run stopped by «Panic» says so.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { replay, T0, USER } from './fixtures/replay.mjs';

const storage = new Map();
globalThis.window = globalThis;
globalThis.sessionStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) };
/** A fresh tab: its own store, nothing of an earlier test's tab in its storage. */
const tab = (name) => (storage.clear(), import(`./store.ts?beat=${name}`));
const flush = async (n = 30) => {
  for (let i = 0; i < n; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

test('a tab two minutes in the background: the beat is a worker’s — every part at its own time and size, each with an expiry', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  /* The browser slows the tab's own timers in the background: none of them beats here. */
  const intervals = [];
  const realSetInterval = globalThis.setInterval;
  globalThis.setInterval = (fn, ms) => (intervals.push(ms), 0);
  const workers = [];
  globalThis.Worker = class {
    constructor(url, options) {
      this.url = String(url);
      this.options = options;
      workers.push(this);
    }
    postMessage(message) {
      this.every = message.every;
    }
    terminate() {
      this.gone = true;
    }
  };
  globalThis.document = { visibilityState: 'hidden', hidden: true, addEventListener: () => {} };
  try {
    const a = await tab('background');
    const v = replay();
    a.registerPort(v.port);
    const start = { place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', coins: 0.08, durationMs: 120_000, stepMs: 15_000, bandBps: 30, maxLossUsd: null, reduceOnly: false };
    assert.equal(await a.useOwnAlgos.getState().startTwap(start), null);
    await flush();
    assert.equal(workers.length, 1, 'one worker beats the loop');
    assert.match(workers[0].url, /tick-worker\.ts$/);
    assert.equal(workers[0].every, 500);
    /* Two minutes and more of beats from the worker, the page reading nothing. */
    for (let ms = 500; ms <= 140_000; ms += 500) {
      t.mock.timers.tick(500);
      v.setClock(Date.now());
      workers[0].onmessage({ data: 0 });
      await flush(10);
    }
    const posted = v.s.posts.filter((p) => p.action.type === 'order');
    assert.equal(posted.length, 8);
    posted.forEach((p, i) => {
      assert.equal(p.at, T0 + i * 15_000, `part ${i} at its own time`);
      assert.equal(p.action.orders[0].s, '0.01', `part ${i} at its own size`);
      assert.equal(typeof p.expiresAfter, 'number', `part ${i} carries an expiry`);
    });
    const run = a.useOwnAlgos.getState().runs[0];
    assert.equal(run.end, 'FILLED');
    assert.ok(Math.abs(run.filled - 0.08) < 1e-9);
    assert.deepEqual(intervals.filter((ms) => ms === 500), [], 'the tab’s own timer is not the beat');
    assert.equal(workers[0].gone, true, 'the beat stops once nothing runs');
  } finally {
    globalThis.setInterval = realSetInterval;
    delete globalThis.Worker;
    delete globalThis.document;
  }
});

/** A venue door for the store with a price and a stop book the test moves. */
function door(over = {}) {
  const venue = { mid: 2_000, position: 0.5, placed: [], cancels: 0, open: new Set() };
  const port = {
    place: 'live',
    ready: () => true,
    mayOpen: async () => true,
    owner: () => USER,
    mid: () => venue.mid,
    mark: () => venue.mid,
    sendChild: async (o) => ({ kind: 'settled', filled: Number(o.size), price: venue.mid }),
    childStatus: async () => null,
    fills: async () => null,
    position: async () => venue.position,
    placeStop: async (o) => (venue.placed.push(o), venue.open.add(o.key), { ok: true, problems: [], detail: null }),
    cancelStop: async (_coin, key) => (venue.cancels += 1, venue.open.delete(key)),
    stopStatus: async (_coin, key) => (venue.open.has(key) ? 'open' : 'gone'),
    requestsLeft: async () => 1_000,
    ...over,
  };
  return { venue, port };
}

test('«Stop» pressed while a trailing stop is in the middle of a move: no new stop, the old one taken off, over — and a second press changes nothing', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 + 1_000_000 });
  const a = await tab('stop-move');
  let cancelWorks = false;
  const d = door();
  d.port.cancelStop = async (_coin, key) => (d.venue.cancels += 1, cancelWorks ? d.venue.open.delete(key) : false);
  a.registerPort(d.port);
  assert.equal(await a.useOwnAlgos.getState().startTrail({ place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, pct: 2, activation: null }), null);
  await flush();
  assert.equal(d.venue.placed.length, 1);
  /* The price runs up: the new stop goes, the old one will not come off yet. */
  d.venue.mid = 2_100;
  t.mock.timers.tick(6_000);
  await a.tickOwnAlgos();
  await flush();
  assert.equal(d.venue.placed.length, 2);
  assert.equal(d.venue.open.size, 2, 'two stops while the old one waits to come off');
  const id = a.useOwnAlgos.getState().runs[0].id;
  a.useOwnAlgos.getState().stop(id);
  let run = a.useOwnAlgos.getState().runs[0];
  assert.equal(run.state, 'running', 'it tidies before it is over');
  assert.equal(run.wait, 'TIDY');
  a.useOwnAlgos.getState().stop(id);
  assert.equal(a.useOwnAlgos.getState().runs[0].finish.end, 'HAND', 'a second press changes nothing');
  /* The price runs on: an ending run places nothing. */
  d.venue.mid = 2_300;
  cancelWorks = true;
  for (let i = 0; i < 4; i += 1) {
    t.mock.timers.tick(6_000);
    await a.tickOwnAlgos();
    await flush();
  }
  run = a.useOwnAlgos.getState().runs[0];
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'HAND');
  assert.equal(d.venue.placed.length, 2, 'no stop placed after Stop');
  assert.equal(d.venue.open.size, 1, 'one stop left — the newer, where the move put it');
  assert.equal([...d.venue.open][0], run.stop.key);
});

test('«Panic» in another tab while a child is on its way to be signed: nothing goes, and the run says «Panic» — not «refused»', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 + 2_000_000 });
  const a = await tab('panic-sign-a');
  const b = await tab('panic-sign-b');
  const sent = [];
  const d = door({
    async sendChild(o) {
      /* The other tab's word comes while this child is on its way: the engine asks the run right before it signs. */
      b.sayOwnAlgos({ owner: USER, kind: 'panic' });
      await flush(5);
      if (o.go && !o.go()) return { kind: 'refused', problems: ['HALTED'], detail: 'HALTED' };
      sent.push(o);
      return { kind: 'settled', filled: Number(o.size), price: 2_000 };
    },
  });
  a.registerPort(d.port);
  const start = { place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', coins: 0.1, durationMs: 300_000, stepMs: 30_000, bandBps: 30, maxLossUsd: null, reduceOnly: false };
  assert.equal(await a.useOwnAlgos.getState().startTwap(start), null);
  await flush();
  assert.equal(sent.length, 0, 'nothing signed after the panic');
  const run = a.useOwnAlgos.getState().runs[0];
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'PANIC');
});

test('«Stop» while a child’s answer is lost: nothing more goes, but that child is still learned — the run says what it bought', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 + 3_000_000 });
  const a = await tab('stop-lost');
  let found = false;
  const sent = [];
  const d = door({
    sendChild: async (o) => (sent.push(o), { kind: 'unknown', expiresAfter: Date.now() + 15_000 }),
    childStatus: async () => (found ? { kind: 'settled', filled: 0.01, price: 2_000 } : { kind: 'unheard' }),
  });
  a.registerPort(d.port);
  const start = { place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', coins: 0.1, durationMs: 300_000, stepMs: 30_000, bandBps: 30, maxLossUsd: null, reduceOnly: false };
  assert.equal(await a.useOwnAlgos.getState().startTwap(start), null);
  await flush();
  const id = a.useOwnAlgos.getState().runs[0].id;
  const key = a.useOwnAlgos.getState().runs[0].sending;
  assert.ok(key, 'a child on its way, its answer lost');
  a.useOwnAlgos.getState().stop(id);
  let run = a.useOwnAlgos.getState().runs[0];
  assert.deepEqual([run.state, run.end, run.sending], ['stopped', 'HAND', key], 'stopped — the child on its way not forgotten');
  for (let i = 0; i < 20; i += 1) {
    t.mock.timers.tick(500);
    await a.tickOwnAlgos();
    await flush(5);
  }
  assert.equal(a.useOwnAlgos.getState().runs[0].sending, key, 'still asked about while the venue has not said');
  found = true;
  for (let i = 0; i < 10; i += 1) {
    t.mock.timers.tick(500);
    await a.tickOwnAlgos();
    await flush(5);
  }
  run = a.useOwnAlgos.getState().runs[0];
  assert.deepEqual([run.state, run.end, run.sending], ['stopped', 'HAND', null]);
  assert.ok(Math.abs(run.filled - 0.01) < 1e-9, `it says ${run.filled}: what that child bought`);
  assert.equal(run.children[0].state, 'filled');
  assert.equal(sent.length, 1, 'nothing sent after Stop');
});

test('«Stop» while a child’s answer is lost, and the tab copied with its storage: only the tab that ran it goes on learning that child — the copy shows it, steps nothing', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 + 4_000_000 });
  const a = await tab('learn-lock-a');
  const d = door({
    sendChild: async () => ({ kind: 'unknown', expiresAfter: Date.now() + 15_000 }),
    childStatus: async () => ({ kind: 'unheard' }),
  });
  a.registerPort(d.port);
  const start = { place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', coins: 0.1, durationMs: 300_000, stepMs: 30_000, bandBps: 30, maxLossUsd: null, reduceOnly: false };
  assert.equal(await a.useOwnAlgos.getState().startTwap(start), null);
  await flush();
  const id = a.useOwnAlgos.getState().runs[0].id;
  a.useOwnAlgos.getState().stop(id);
  assert.ok(a.useOwnAlgos.getState().runs[0].sending, 'stopped, its child still to be learned');
  /* The browser copies the tab, storage and all: a second tab of the same page. */
  const b = await import('./store.ts?beat=learn-lock-b');
  let asked = 0;
  const e = door({ childStatus: async () => (asked += 1, { kind: 'unheard' }) });
  b.registerPort(e.port);
  b.loadOwnAlgos();
  await flush();
  for (let i = 0; i < 10; i += 1) {
    t.mock.timers.tick(500);
    await b.tickOwnAlgos();
    await flush(5);
  }
  assert.equal(asked, 0, 'the copy asks nothing of a child another tab is learning');
  assert.equal(b.useOwnAlgos.getState().runs.find((r) => r.id === id)?.away, true, 'shown as another tab’s');
});
