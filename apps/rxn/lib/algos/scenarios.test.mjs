/**
 * RXN's own TWAP and trailing stop where things go wrong, each the way the real venue and the real browser fail: the
 * venue's answer lost after the order executed (a 5xx, a 429, a timeout), an order it has not heard of yet, its fills
 * unread, RXN's switch closed, two presses, «Panic» in another tab, a computer asleep, the socket down, a tab the browser
 * slowed. What is held each time: never more coins than asked, nothing sent past a stop, and the run says why it ended.
 */

import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

import { slicePlan } from '../../engine/slices.ts';
import { createTradeTools } from '../trading/tools/tools.ts';
import { liveMark, liveMid } from './prices.ts';
import { TOP_QUIET_MS } from './top-book.ts';
import { trailRun } from './runs.ts';
import { toolsPort } from './tools-port.ts';
import { trailStep } from './trail-run.ts';
import { BLIND_MS, twapStep, UNSURE_MS } from './twap-run.ts';
import { drive, ETH_PLAN, filledCoins, newTwap, replay, sentCoins, T0, USER } from './fixtures/replay.mjs';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const orders = (s) => s.sent.filter((a) => a.type === 'order' && !('trigger' in a.orders[0].t));
const stops = (s) => s.sent.filter((a) => a.type === 'order' && 'trigger' in a.orders[0].t);

/* ------------------------------------------------- answers lost on the way -- */

for (const lostAs of ['502 Bad Gateway', '429 Too Many Requests', 'The operation timed out']) {
  test(`every answer lost after the order executed (${lostAs}): the run buys what it was asked, never more`, async () => {
    const v = replay({ loseAll: true, lostAs });
    const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 400_000);
    close(filledCoins(v.s), 0.1);
    close(sentCoins(v.s), 0.1);
    close(run.filled, 0.1);
    assert.equal(run.end, 'FILLED');
    /* The average is the venue's fills', read by the children's ids: never a fill left out for want of its price. */
    close(run.averagePrice, 2_000);
    assert.equal(orders(v.s).length, 10);
  });
}

test('one answer lost and the fills unread: its coins count from the order status — no part bought twice', async () => {
  const v = replay({ lose: new Set([0]), fillsDown: true });
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), v.port, v.setClock, T0, T0 + 400_000);
  close(filledCoins(v.s), 0.1);
  assert.ok(sentCoins(v.s) <= 0.1 + 1e-9, `sent ${sentCoins(v.s)}`);
  assert.equal(run.end, 'FILLED');
});

test('an answer lost, its status and the fills unread: nothing more is sent, and the run stops saying it could not read', async () => {
  const v = replay({ lose: new Set([0]), statusDown: true, fillsDown: true });
  let run = await twapStep(newTwap(slicePlan(ETH_PLAN)), v.port, T0);
  assert.equal(run.children[0].state, 'unknown');
  run = await drive(run, v.port, v.setClock, T0 + 500, T0 + 300_000);
  assert.equal(orders(v.s).length, 1, 'not one order past the one whose fate is not known');
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'UNSURE');
  assert.ok(run.aliveAt - T0 >= UNSURE_MS);
});

test('a request refused on the way (a 429 that never reached the book): «never heard of» is no proof it did not go — nothing more is sent, and the run stops not knowing, never past what it was asked', async () => {
  const v = replay({ drop: new Set([0]) });
  const run0 = await twapStep(newTwap(slicePlan(ETH_PLAN)), v.port, T0);
  const first = v.s.posts[0];
  assert.equal(typeof first.expiresAfter, 'number', 'the child carried an expiry');
  assert.equal(run0.children[0].state, 'unknown', 'handed back not known — never «missed» on a node’s word');
  assert.equal(v.s.posts.filter((p) => p.action.type === 'order').length, 1);
  /* Hyperliquid's clock far past its expiry the whole time: it settles nothing. */
  const run = await drive(run0, v.port, v.setClock, v.clock(), T0 + 400_000);
  assert.equal(orders(v.s).length, 1, 'not one order beside the one whose fate is not known');
  assert.equal(run.end, 'UNSURE');
  assert.equal(filledCoins(v.s), 0);
  assert.equal(run.filled, 0);
});

test('fills on a HIP-3 market are read by the children’s ids: a builder dex’s coins count, whatever their fee token', async () => {
  const cloid = '0x72786e736c69636501020304050607' + '00';
  const io = {
    user: USER,
    sign: async () => ({ nonce: 1, signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter: null }),
    post: async () => ({ status: 'err', response: 'no' }),
    info: async (body) =>
      body.type === 'userFillsByTime'
        ? [
            { coin: 'xyz:TSLA', px: '250', sz: '0.4', side: 'B', time: T0, fee: '0.06', builderFee: '0.02', feeToken: 'USDC', tid: 1, oid: 1, cloid },
            { coin: 'abc:GOLD', px: '10', sz: '2', side: 'B', time: T0, fee: '0.01', builderFee: '0', feeToken: 'USDH', tid: 2, oid: 2, cloid },
          ]
        : null,
    now: () => T0,
    sleep: async () => {},
  };
  const tools = createTradeTools({ io, builder: () => null, rates: () => ({ taker: 0.00045, maker: 0.00015 }) });
  const port = toolsPort({ tools: () => tools, owner: () => USER, mid: () => 250, mark: () => 250 });
  const read = await port.fills('xyz:TSLA', [cloid], T0 - 5_000);
  close(read.byKey[cloid].coins, 2.4);
  close(read.coins, 2.4);
  assert.equal(read.feesWhole, false, 'a fee in USDH is not dollars: said, not added');
});

/* ------------------------------------------------------------- the switch -- */

test('RXN paused: a TWAP that opens stops before its next child and sends nothing; one that only reduces goes on', async () => {
  const v = replay();
  let open = true;
  const port = { ...v.port, mayOpen: async () => open };
  let run = await drive(newTwap(slicePlan(ETH_PLAN)), port, v.setClock, T0, T0 + 30_000);
  assert.equal(orders(v.s).length, 2);
  open = false;
  run = await drive(run, port, v.setClock, T0 + 30_500, T0 + 300_000);
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'PAUSED');
  assert.equal(orders(v.s).length, 2, 'nothing after the pause');
  /* Reduce-only: a close goes on through a pause. */
  const w = replay({ position: 0.1 });
  const closing = slicePlan({ ...ETH_PLAN, side: 'short', reduceOnly: true });
  const reduce = { ...newTwap(closing), side: 'short', reduceOnly: true };
  const done = await drive(reduce, { ...w.port, mayOpen: async () => false }, w.setClock, T0, T0 + 400_000);
  assert.equal(done.end, 'FILLED');
});

test('RXN’s switch unread for a minute: the run waits, then stops — it never opens on a word it could not read', async () => {
  const v = replay();
  const port = { ...v.port, mayOpen: async () => null };
  const run = await drive(newTwap(slicePlan(ETH_PLAN)), port, v.setClock, T0, T0 + 120_000);
  assert.equal(orders(v.s).length, 0);
  assert.equal(run.end, 'PAUSED');
});

test('a step that slept on its way (a computer put to sleep mid-step) sends nothing on its old figures', async () => {
  const v = replay();
  let now = T0;
  const port = { ...v.port, mayOpen: async () => ((now += 3 * 3_600_000), true) };
  const run = await twapStep(newTwap(slicePlan(ETH_PLAN)), port, T0, undefined, { clock: () => now });
  assert.equal(orders(v.s).length, 0);
  assert.equal(run.aliveAt, T0, 'the run as it was: the loop weighs the gap next');
});

test('stopped while the step was on its way: nothing goes', async () => {
  const v = replay();
  const run = await twapStep(newTwap(slicePlan(ETH_PLAN)), v.port, T0, undefined, { go: () => false });
  assert.equal(orders(v.s).length, 0);
  assert.equal(run.state, 'running');
});

/* ------------------------------------------------------------- the prices -- */

test('the socket down: no middle and no mark — a child is never limited by a book the page stopped hearing', () => {
  const heard = { heardAt: T0, now: T0 + 1_000 };
  assert.equal(liveMid({ socketUp: false, bid: 1_999, ask: 2_001, held: true, ...heard, dataMid: 2_000 }), null);
  assert.equal(liveMid({ socketUp: true, bid: 1_999, ask: 2_001, held: true, ...heard, dataMid: 1_960 }), 2_000);
  /* A held book not heard since its hold or the drop is no price — never the market data's, as old, in its place. */
  assert.equal(liveMid({ socketUp: true, bid: null, ask: null, held: true, ...heard, dataMid: 1_960 }), null);
  assert.equal(liveMid({ socketUp: true, bid: 1_999, ask: 2_001, held: true, heardAt: null, now: T0, dataMid: 1_960 }), null);
  /* Not heard for 20 s: a socket gone quiet without a close. */
  assert.equal(liveMid({ socketUp: true, bid: 1_999, ask: 2_001, held: true, heardAt: T0, now: T0 + TOP_QUIET_MS, dataMid: 1_960 }), 2_000);
  assert.equal(liveMid({ socketUp: true, bid: 1_999, ask: 2_001, held: true, heardAt: T0, now: T0 + TOP_QUIET_MS + 1, dataMid: 1_960 }), null);
  /* Not held yet (a start): the market data's. */
  assert.equal(liveMid({ socketUp: true, bid: null, ask: null, held: false, heardAt: null, now: T0, dataMid: 1_960 }), 1_960);
  assert.equal(liveMark({ socketUp: false, coin: 'ETH', followed: 'ETH', dataMark: 2_000 }), null);
  assert.equal(liveMark({ socketUp: true, coin: 'ETH', followed: 'BTC', dataMark: 2_000 }), null, 'another market’s mark is not live here');
  assert.equal(liveMark({ socketUp: true, coin: 'ETH', followed: 'ETH', dataMark: 2_000 }), 2_000);
});

test('the socket down for a minute while a child is due: the run sends nothing, then stops with no price', async () => {
  const v = replay();
  let socket = true;
  const port = { ...v.port, mid: () => liveMid({ socketUp: socket, bid: v.s.mid - 0.1, ask: v.s.mid + 0.1, held: true, heardAt: v.clock(), now: v.clock(), dataMid: v.s.mid }) };
  let run = await drive(newTwap(slicePlan(ETH_PLAN)), port, v.setClock, T0, T0 + 1_000);
  assert.equal(orders(v.s).length, 1);
  socket = false;
  v.s.mid = 2_040;
  run = await drive(run, port, v.setClock, T0 + 1_500, T0 + 30_000 + BLIND_MS + 1_000);
  assert.equal(orders(v.s).length, 1, 'no limit counted from the old book');
  assert.equal(run.end, 'NO_PRICE');
});

test('55 s without a price at 10 s steps, then the price back: one child of the due ones, never six in five seconds', async () => {
  const v = replay();
  const plan = slicePlan({ ...ETH_PLAN, total: 0.12, durationMs: 120_000, stepMs: 10_000 });
  let priced = true;
  const port = { ...v.port, mid: () => (priced ? v.s.mid : null) };
  let run = await drive(newTwap(plan), port, v.setClock, T0, T0 + 1_000);
  priced = false;
  run = await drive(run, port, v.setClock, T0 + 1_500, T0 + 55_000);
  assert.equal(orders(v.s).length, 1);
  priced = true;
  run = await drive(run, port, v.setClock, T0 + 55_500, T0 + 60_000 - 500);
  assert.equal(orders(v.s).length, 2, 'one order for the five due');
  assert.equal(orders(v.s)[1].orders[0].s, '0.03', 'their share, within three children’s worth');
  run = await drive(run, port, v.setClock, T0 + 60_000, T0 + 200_000);
  assert.ok(filledCoins(v.s) <= 0.12 + 1e-9);
});

test('a tab in the background, its timer once a minute: the run goes on, one child a minute — never stuck, never a burst', async () => {
  const v = replay();
  const plan = slicePlan({ ...ETH_PLAN, total: 0.1, durationMs: 600_000, stepMs: 30_000 });
  let run = newTwap(plan);
  const counts = [];
  for (let at = T0; at <= T0 + 900_000 && run.state === 'running'; at += 60_000) {
    v.setClock(at);
    const before = orders(v.s).length;
    /* One tick, and the few steps a tick takes to settle a child's answer. */
    for (let k = 0; k < 3; k += 1) run = await twapStep(run, v.port, at + k * 10);
    counts.push(orders(v.s).length - before);
  }
  assert.ok(orders(v.s).length >= 5, `${orders(v.s).length} children in the background`);
  assert.ok(counts.every((n) => n <= 1), `at most one order a tick: ${counts}`);
  assert.ok(filledCoins(v.s) <= 0.1 + 1e-9);
  assert.notEqual(run.state, 'running');
});

/* --------------------------------------------------------- trailing stops -- */

const newTrail = (patch = {}) => trailRun({ id: 'own-trail', place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', pct: 2, activation: null, best: 2_000, now: T0, ...patch });

test('a stop whose answer was lost and that the venue has not heard of yet: no second stop is placed beside it', async () => {
  /* The answer lost and the order's status unread while the engine asks: the stop's fate is not known when the step ends. */
  const v = replay({ position: 0.5, loseStops: true, statusDown: true });
  let run = await trailStep(newTrail(), v.port, T0);
  assert.equal(stops(v.s).length, 1);
  assert.ok(run.placing);
  assert.equal(typeof run.placing.expiresAfter, 'number', 'its expiry said, to settle it by');
  /* Then the venue answers again — from a node frozen behind since before the stop went: «never heard of», its clock
     behind too, for 30 s more, long past the stop's own expiry by this tab's clock. */
  const back = v.clock();
  assert.ok(back - T0 > 15_000, 'past the stop’s expiry by this tab’s clock');
  v.s.statusDown = false;
  v.s.frozen = { from: T0 - 1, until: back + 30_000 };
  run = await drive(run, v.port, v.setClock, back, back + 29_500, trailStep);
  assert.equal(stops(v.s).length, 1, 'no second stop while the first may still stand');
  assert.ok(run.placing, 'a «never heard of» is not taken for «never placed» while it lags');
  run = await drive(run, v.port, v.setClock, back + 30_000, back + 35_000, trailStep);
  assert.equal(stops(v.s).length, 1, 'one stop, found by its id once the venue says it');
  assert.equal(run.placing, null);
  assert.equal(run.stop.trigger, 1_960);
});

test('the stop fired: the run ends as the position closed — never «its stop was taken off»', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  v.s.orders.get(run.stop.key).status = 'triggered';
  v.setClock(T0 + 15_000);
  run = await trailStep(run, v.port, T0 + 15_000);
  assert.equal(run.state, 'running', 'fired, the position still reads');
  v.s.position = 0;
  v.setClock(T0 + 20_000);
  run = await trailStep(run, v.port, T0 + 20_000);
  assert.equal(run.end, 'FLAT', 'its stop fired: one read of no position is enough');
});

test('an old stop that will not come off is tried again at a pace, within the minute’s weight — not every half second', async () => {
  const v = replay({ position: 0.5 });
  let run = await trailStep(newTrail(), v.port, T0);
  const first = run.stop.key;
  /* The cancel answers an error from now on: the old stop stays on the venue. */
  const port = { ...v.port, cancelStop: async () => false };
  v.s.mid = 2_100;
  v.setClock(T0 + 6_000);
  run = await trailStep(run, port, T0 + 6_000);
  assert.equal(run.old.key, first);
  let tries = 0;
  const counting = { ...port, cancelStop: async () => (tries++, false) };
  run = await drive(run, counting, v.setClock, T0 + 6_500, T0 + 36_000, trailStep);
  assert.ok(tries <= 7, `${tries} tries in 30 s`);
  assert.ok(tries >= 5);
});

test('a price come back near its best: the trailing stop goes just clear of it and says why it waits, never «Running · —»', async () => {
  const v = replay({ position: 0.5, mid: 1_997 });
  const run = await trailStep(newTrail({ pct: 0.3 }), v.port, T0);
  assert.equal(stops(v.s).length, 1);
  assert.equal(run.stop.trigger, 1_993, 'the nearest place clear of the price, below the distance asked');
  /* A short's stop with the minute's weight spent: waiting, and said. */
  const w = replay({ position: -0.5 });
  const spent = { ...newTrail({ side: 'short' }), sent: Array.from({ length: 12 }, () => T0 - 1_000) };
  const waiting = await trailStep(spent, w.port, T0);
  assert.equal(waiting.wait, 'WEIGHT');
});

test('another market than the one in sight: the trailing stop follows the best price by the held book, the mark not live there', async () => {
  const v = replay({ position: 0.5 });
  const port = { ...v.port, mark: () => liveMark({ socketUp: true, coin: 'ETH', followed: 'BTC', dataMark: 2_000 }), mid: () => v.s.mid };
  let run = await trailStep(newTrail(), port, T0);
  v.s.mid = 2_100;
  v.setClock(T0 + 6_000);
  run = await trailStep(run, port, T0 + 6_000);
  assert.equal(run.best, 2_100);
  assert.equal(run.stop.trigger, 2_058);
});

/* ------------------------------------------------------- the tab's store -- */

/** A tab of this browser: its own store and channels, the clock and the storage shared as a browser shares them. */
const storage = new Map();
globalThis.window = globalThis;
globalThis.sessionStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, String(v)), removeItem: (k) => void storage.delete(k) };
/** A fresh tab: its own store, nothing of an earlier test's tab in its storage. */
const tab = (name) => (storage.clear(), import(`./store.ts?tab=${name}`));

/** A venue door for the store: every child fills at once at the middle; what it was sent is kept. */
function door(place = 'live', over = {}) {
  const sent = [];
  return {
    sent,
    port: {
      place,
      ready: () => true,
      mayOpen: async () => true,
      owner: () => (place === 'live' ? USER : null),
      mid: () => 2_000,
      mark: () => 2_000,
      sendChild: async (o) => (sent.push(o), { kind: 'settled', filled: Number(o.size), price: 2_000 }),
      childStatus: async () => null,
      fills: async () => null,
      position: async () => 0.5,
      placeStop: async () => ({ ok: true, problems: [], detail: null }),
      cancelStop: async () => true,
      stopStatus: async () => 'open',
      requestsLeft: async () => 1_000,
      ...over,
    },
  };
}

const START = { place: 'live', owner: USER, coin: 'ETH', szDecimals: 4, side: 'long', coins: 0.1, durationMs: 300_000, stepMs: 30_000, bandBps: 30, maxLossUsd: null, reduceOnly: false };
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('the store: two presses 40 ms apart start one run, not two', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 });
  const { useOwnAlgos, registerPort } = await tab('presses');
  let release;
  const slow = door('live', { mayOpen: () => new Promise((r) => (release = () => r(true))) });
  registerPort(slow.port);
  const first = useOwnAlgos.getState().startTwap(START);
  t.mock.timers.tick(40);
  const second = await useOwnAlgos.getState().startTwap(START);
  assert.equal(second, 'RUNNING', 'the market is taken from the first press, before anything is awaited');
  release();
  assert.equal(await first, null);
  assert.equal(useOwnAlgos.getState().runs.filter((r) => r.state === 'running').length, 1);
  useOwnAlgos.getState().stopAll('live', 'HAND');
});

test('the store: RXN paused refuses a start that opens', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 });
  const { useOwnAlgos, registerPort } = await tab('paused');
  registerPort(door('live', { mayOpen: async () => false }).port);
  assert.equal(await useOwnAlgos.getState().startTwap(START), 'PAUSED');
  assert.equal(useOwnAlgos.getState().runs.length, 0);
});

test('the store: «Panic» in another tab stops this tab’s runs, and none starts for a while after it', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 });
  const a = await tab('panic-a');
  const b = await tab('panic-b');
  const venue = door();
  a.registerPort(venue.port);
  assert.equal(await a.useOwnAlgos.getState().startTwap(START), null);
  await a.tickOwnAlgos();
  assert.equal(venue.sent.length, 1);
  b.sayOwnAlgos({ owner: USER.toUpperCase().replace('0X', '0x'), kind: 'panic' });
  await settle();
  const run = a.useOwnAlgos.getState().runs[0];
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'PANIC');
  t.mock.timers.tick(30_000);
  await a.tickOwnAlgos();
  assert.equal(venue.sent.length, 1, 'nothing after the panic');
  t.mock.timers.setTime(T0 + 5_000);
  assert.equal(await a.useOwnAlgos.getState().startTwap(START), 'PANIC', 'none starts right after a panic');
});

test('the store: «Panic» said on the chases’ channel reaches the runs too; «Stop all» from the bots’ pages stops them', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 + 100_000 });
  const a = await tab('words');
  a.registerPort(door().port);
  assert.equal(await a.useOwnAlgos.getState().startTwap(START), null);
  assert.equal(await a.useOwnAlgos.getState().startTwap({ ...START, coin: 'BTC', szDecimals: 5 }), null, 'another market');
  const { askOwnAlgosStop } = await import('../bots-where.ts');
  askOwnAlgosStop(USER);
  await settle();
  assert.deepEqual(a.useOwnAlgos.getState().runs.map((r) => `${r.coin} ${r.state} ${r.end}`).sort(), ['BTC stopped HAND', 'ETH stopped HAND']);
  t.mock.timers.setTime(T0 + 200_000);
  assert.equal(await a.useOwnAlgos.getState().startTwap(START), null);
  const chases = new BroadcastChannel('rxn.chases');
  chases.postMessage({ owner: USER, kind: 'panic' });
  chases.close();
  await settle();
  assert.equal(a.useOwnAlgos.getState().runs.find((r) => r.state !== 'running' && r.end === 'PANIC')?.coin, 'ETH');
});

test('the store: the lid closed for three hours — the run wakes stopped, and buys nothing at the new price', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: T0 + 400_000 });
  const a = await tab('lid');
  const venue = door();
  a.registerPort(venue.port);
  assert.equal(await a.useOwnAlgos.getState().startTwap(START), null);
  await a.tickOwnAlgos();
  await settle();
  assert.equal(venue.sent.length, 1);
  t.mock.timers.setTime(T0 + 400_000 + 3 * 3_600_000);
  await a.tickOwnAlgos();
  const run = a.useOwnAlgos.getState().runs[0];
  assert.equal(run.state, 'stopped');
  assert.equal(run.end, 'AWAY');
  assert.equal(venue.sent.length, 1);
});
