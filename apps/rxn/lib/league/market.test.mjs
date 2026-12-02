import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { weekOf } from '../../engine/league.ts';
import { memoryRedis } from '../memory-redis.ts';
import { priceAt } from '../score/recorded.ts';
import { budgetedInfo, scoreBudget } from '../score/budget.ts';
import { memoryWindow } from '../v1/window.ts';
import { LEAGUE_WEIGHT } from './budget.ts';
import { LIMITS, leagueRoute, runRoute } from './http.ts';
import { midsReader } from './mids.ts';
import { candlesOf, CANDLE_MS, firstReach as reachOf, PRACTICE_SYNC } from './practice.ts';
import { existsSync } from 'node:fs';
import { instrumentOf } from '../chart/hyperliquid.ts';
import { entryDraft, exitsDraft } from '../practice/drafts.ts';
import { practiceRules } from '../practice/rules.ts';

/* Demo's paper account is the chart core's (`@ryntra/core`), installed with the app where the tree has it; a tree without it skips Demo's half. */
const NO_CORE = existsSync(new URL('../../node_modules/@ryntra/core/package.json', import.meta.url)) ? false : 'Demo’s paper account reads the chart core (@ryntra/core), which is not in this tree';
const PracticeBook = NO_CORE ? null : (await import('../practice/book.ts')).PracticeBook;
import { liveWalletOf, RECORDED_META, recordedLeagueInfo } from './recorded.ts';
import { countedLines, leagueRun, readPlan, RUN } from './run.ts';
import { redisLeagueStore } from './store.ts';

// The market decides every order the server saw resting, the door takes only Hyperliquid's own
// perps, a fill without the market's price counts at its minute's worst, a fill said for an order at no better than its
// price, the run's weight shared among its steps — on made-up answers in the venue's own shapes.

const H = 3_600_000;
const DAY = 24 * H;
/** A Wednesday noon: the week started on Monday. */
const NOW = Date.UTC(2026, 11, 2, 12);
const MAKER = 0.00015;
const WEEK = weekOf(NOW);

function world({ prices = 'fixed', wrap = (f) => f } = {}) {
  let now = NOW;
  // Redis keeps time by the world's clock: what expires in a minute expires a minute on.
  const redis = memoryRedis(() => now);
  /** Every command sent to Redis, in order. */
  const calls = [];
  const store = redisLeagueStore((command) => {
    calls.push(command);
    return redis.call(command);
  });
  const reads = [];
  const recorded = recordedLeagueInfo(() => now);
  const info = wrap(async (body) => {
    reads.push(body);
    return recorded(body);
  });
  const priceOf = prices === 'none' ? async () => new Map() : prices === 'mids' ? midsReader(info, null, () => now) : async (coins) => new Map(coins.map((c) => [c, priceAt(c, now)]));
  const deps = () => ({ store, info, prices: priceOf, recover: async () => null, levelOf: null, now, onVercel: false, cronSecret: 'cron-secret', minFeeRate: MAKER, seed: null });
  const ask = async (body) => {
    const res = await leagueRoute(deps(), new Request('https://rxn.gg/api/league', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  const run = async () => (await runRoute(deps(), new Request('https://rxn.gg/api/league/run', { headers: { authorization: 'Bearer cron-secret' } }))).json();
  return { redis, store, ask, run, reads, calls, set: (t) => (now = t), get now() { return now; } };
}

async function playerAt(w, at) {
  w.set(at);
  const key = (await w.ask({ step: 'practice' })).body.key;
  return { key, id: await w.store.practiceByKey(createHash('sha256').update(key).digest('hex')) };
}

/** Runs a minute apart until nothing is left to check — as the cron runs every minute — at most `most`. */
async function runsUntilDone(w, most = 30) {
  for (let i = 0; i < most; i += 1) {
    await w.run();
    if (!(await w.store.pending()).length) return;
    w.set(w.now + 60_000);
  }
}

const market = (id, coin, t, side, price, size, after, what = 'market') => ({ id, coin, t, what, side, price: String(price), size: String(size), fee: '0', realised: '0', after: String(after) });
/** The first minute the market reached a buy limit at `px` — only once the price traded through it, as Demo fills it. */
const firstReach = (px, minutes, from, to) => reachOf({ px, side: 'buy', kind: 'limit' }, minutes, from, to);
const minutesOf = async (coin, from, to) => candlesOf(await recordedLeagueInfo(() => to)({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime: from, endTime: to } }));

const buyOrder = (px, size = '0.02') => ({ coin: 'BTC', px: String(px), side: 'buy', size, kind: 'limit' });

/**
 * Three hours of Tuesday on the made-up path whose lowest minute is well inside them: the market's one dip there, to a
 * whole dollar of BTC — Hyperliquid's own tick at this price.
 */
async function dipOnPath() {
  for (let a = WEEK.from + DAY; a < NOW - 6 * H; a += H) {
    const minutes = (await minutesOf('BTC', a - CANDLE_MS, a + 3 * H)).filter((c) => c.t >= a && c.t < a + 3 * H);
    const low = Math.min(...minutes.map((c) => c.l));
    const m = minutes.find((c) => c.l === low).t;
    if (Number.isInteger(low) && m - a >= 90 * CANDLE_MS && a + 3 * H - m >= 45 * CANDLE_MS) return { a, low, m, minutes };
  }
  throw new Error('no dip on the path');
}

/** Demo's paper account on the same minutes: a buy limit at `px` rests from the first one; the fills it made. */
function demoFillsOf(px, minutes) {
  const btc = instrumentOf({ coin: 'BTC', szDecimals: 5, symbol: 'BTC-USD' }, minutes[0].o);
  const book = new PracticeBook({ instrument: btc, rules: practiceRules({ coin: 'BTC', marketMax: 40, onlyIsolated: false, leverage: 5, margin: 'isolated', funding: null, start: 10_000 }), mode: 'live', onNote: () => {} });
  const still = String(minutes[0].o);
  book.push({ at: minutes[0].t, bar: { o: still, h: still, l: still, c: still } });
  assert.equal(book.take(entryDraft('BTC', { kind: 'limit', side: 'buy', size: '0.02', price: String(px) }, 'last')).ok, true);
  for (const c of minutes.slice(1)) book.push({ at: c.t + CANDLE_MS - 1, bar: { o: String(c.o), h: String(c.h), l: String(c.l), c: String(c.c) } });
  return book.state().trades.filter((t) => t.cause === 'limit').map((t) => Number(t.price));
}

test('Demo on the same minutes: a wick exactly to its limit fills it not; one tick through fills it — as the server books it', { skip: NO_CORE }, async () => {
  const { low, minutes } = await dipOnPath();
  assert.deepEqual(demoFillsOf(low, minutes), [], 'Demo’s paper account (`limit_fill: through`): a touch is no fill');
  assert.deepEqual(demoFillsOf(low + 1, minutes), [low + 1], 'through by a tick fills, at its price');
});

test('Demo and the server take one rule for a resting limit — the engine’s', async () => {
  const fills = await import('../../engine/league-fills.ts');
  const r = practiceRules({ coin: 'BTC', marketMax: 40, onlyIsolated: false, leverage: 5, margin: 'isolated', funding: null, start: 10_000 });
  assert.equal(r.limit_fill, fills.LIMIT_FILL);
  assert.equal(fills.LIMIT_FILL, 'through');
});

/**
 * Demo's paper account holding a long from `p` with a stop loss at `sl` placed as the ticket places it — on the mark —
 * then a second whose trades wick to `low` while the mark stays at `mark`: the stop-loss fills it made. `league` — the
 * book of a device in the Practice league, whose triggers go by the league's price (`engine.ts` `leagueTrigger`).
 */
function demoStopOf({ p, sl, low, mark, league = null }) {
  const btc = instrumentOf({ coin: 'BTC', szDecimals: 5, symbol: 'BTC-USD' }, p);
  const book = new PracticeBook({ instrument: btc, rules: practiceRules({ coin: 'BTC', marketMax: 40, onlyIsolated: false, leverage: 5, margin: 'isolated', funding: null, start: 10_000 }), mode: 'live', onNote: () => {}, triggerKind: () => league });
  const t0 = NOW;
  const still = (at, px, m = px) => book.push({ at, bar: { o: String(px), h: String(px), l: String(px), c: String(px) }, prices: { mark: String(m) } });
  still(t0, p);
  // A limit over the price: it takes at once, as a taker.
  assert.equal(book.take(entryDraft('BTC', { kind: 'limit', side: 'buy', size: '0.02', price: String(p + 100) }, 'mark')).ok, true);
  still(t0 + 1_000, p);
  still(t0 + 2_000, p);
  assert.ok(book.state().position, 'the long is open');
  assert.equal(book.take(exitsDraft('BTC', 'sell', null, String(sl), 'mark')).ok, true);
  still(t0 + 3_000, p);
  book.push({ at: t0 + 4_000, bar: { o: String(p), h: String(p), l: String(low), c: String(p) }, prices: { mark: String(mark) } });
  still(t0 + 5_000, p);
  return book.state().trades.filter((t) => t.cause === 'stop_loss').map((t) => Number(t.price));
}

test('a wick of trades through a stop loss the mark never reached: Demo in the league fills it, as the server does — one trigger price for both', { skip: NO_CORE }, async () => {
  const { reaches, LEAGUE_TRIGGER, ORDER_SLACK } = await import('../../engine/league-fills.ts');
  assert.equal(LEAGUE_TRIGGER, 'last');
  const p = 90_000;
  const sl = 89_500;
  const wick = { p, sl, low: 89_400, mark: 89_900 };
  // RXN's server: the minute's candle of trades holds the stop's price — reached.
  assert.ok(reaches({ px: sl, side: 'sell', kind: 'exit' }, { t: NOW, o: p, h: p, l: wick.low, c: p }, { t: NOW - CANDLE_MS, o: p, h: p, l: p, c: p }));
  const filled = demoStopOf({ ...wick, league: LEAGUE_TRIGGER });
  assert.equal(filled.length, 1, 'in the league: filled, as the server books it');
  assert.ok(filled[0] <= sl && sl - filled[0] <= sl * ORDER_SLACK, `at its price or a stop's slip under it — a fill the server takes for the order: ${filled[0]}`);
  assert.deepEqual(demoStopOf(wick), [], 'outside it, on the mark as Hyperliquid triggers it: not reached');
  // And the other way: the mark through the stop, the trades never at it — the server books nothing; Demo in the league neither.
  assert.equal(reaches({ px: sl, side: 'sell', kind: 'exit' }, { t: NOW, o: p, h: p, l: 89_800, c: p }, { t: NOW - CANDLE_MS, o: p, h: p, l: p, c: p }), null);
  assert.deepEqual(demoStopOf({ p, sl, low: 89_800, mark: 89_400, league: LEAGUE_TRIGGER }), []);
});

test('a player’s own lines are read first, with reads of their own — never behind orders that rested for days', async () => {
  const M = CANDLE_MS;
  // Twenty markets' orders that rested for three days, and three players' lines of the last minutes.
  const orders = new Map(Array.from({ length: 20 }, (_, k) => [`C${k}`, [[NOW - 70 * H, NOW - 2 * H]]]));
  const lines = new Map([['BTC', [[NOW - 5 * M, NOW - 5 * M]]], ['ETH', [[NOW - 3 * M, NOW - 3 * M]]], ['SOL', [[NOW - 2 * M, NOW - 2 * M]]]]);
  const plan = readPlan(lines, orders).slice(0, RUN.readsPerRun);
  assert.equal(plan.length, RUN.readsPerRun);
  assert.deepEqual(plan.slice(0, 3).map((j) => j.coin), ['BTC', 'ETH', 'SOL'], 'the lines first, though the orders’ time is older');
  assert.ok(plan.slice(3).every((j) => j.coin.startsWith('C')), 'the orders with what is left');
  // Many lines and few orders: the lines take what the orders leave.
  const many = new Map(Array.from({ length: 15 }, (_, k) => [`L${k}`, [[NOW - (k + 1) * M, NOW - (k + 1) * M]]]));
  const few = new Map([['C0', [[NOW - 70 * H, NOW - 69 * H]]]]);
  const mixed = readPlan(many, few).slice(0, RUN.readsPerRun);
  assert.equal(mixed.length, RUN.readsPerRun);
  assert.equal(mixed.filter((j) => j.coin === 'C0').length, 1, 'the order still has its read');
  assert.equal(mixed.filter((j) => j.coin.startsWith('L')).length, RUN.readsPerRun - 1);
  assert.ok(RUN.lineReads > 0 && RUN.lineReads < RUN.readsPerRun);
  // Fills said for orders, each checked from where its order's time began days ago, and three lines of one minute: the
  // lines' own minutes take the lines' reads first.
  const claims = new Map(Array.from({ length: 10 }, (_, k) => [`F${k}`, [[NOW - 60 * H - k * M, NOW - 3 * M]]]));
  const first = readPlan(lines, new Map(), claims).slice(0, RUN.lineReads);
  assert.equal(first.length, RUN.lineReads);
  assert.deepEqual(first.slice(0, 3).map((j) => j.coin), ['BTC', 'ETH', 'SOL'], 'a line of one minute is never behind a long check');
  assert.ok(first.slice(3).every((j) => j.coin.startsWith('F')));
});

test('a sync the run read meanwhile is never lost: a change marked while the run worked on the player stands', async () => {
  const w = world();
  const { id } = await playerAt(w, NOW - H);
  await w.store.setPending(id, NOW - 60_000);
  // The run took it while it was due from a minute ago; a sync marked it now in between.
  const [[, took]] = [...(await w.store.due(NOW, 10))];
  assert.equal(took.at, NOW - 60_000);
  await w.store.setPending(id, NOW);
  assert.equal(await w.store.settlePending(id, took, null), false);
  const [[, still]] = [...(await w.store.due(NOW, 10))];
  assert.equal(still.at, NOW - 60_000, 'still due — from the earliest moment marked, its place in the line kept');
  assert.equal(await w.store.settlePending(id, still, NOW + 90_000), true);
  assert.deepEqual([...(await w.store.due(NOW, 10))], [], 'due later: not now');
  assert.deepEqual([...(await w.store.due(NOW + 90_000, 10))].map(([who, d]) => [who, d.at]), [[id, NOW + 90_000]]);
  // A sync before then: due at once again.
  await w.store.setPending(id, NOW + 30_000);
  assert.deepEqual([...(await w.store.due(NOW + 30_000, 10))].map(([who, d]) => [who, d.at]), [[id, NOW + 30_000]]);
});

test('a player that syncs every few seconds keeps its place in the line — it never goes behind everyone due after it', async () => {
  const w = world();
  const busy = await playerAt(w, NOW - H);
  await w.store.setPending(busy.id, NOW - 60_000);
  // Many players marked after it, more than a run takes.
  for (let i = 0; i < 30; i += 1) await w.store.setPending(`other${i}`, NOW - 50_000 + i);
  // It syncs again and again: on the old rule each sync sent it to the back of the line.
  for (let t = NOW - 40_000; t <= NOW; t += 5_000) await w.store.setPending(busy.id, t);
  const first = [...(await w.store.due(NOW, 10)).keys()];
  assert.equal(first[0], busy.id, 'still first: due from when its work began');
});

test('the page syncs at once on a change — a cancel said while a sync is on its way goes right after it, never skipped; hidden or gone, at once, in an ask that outlives the page', async () => {
  const { syncerOf } = await import('./client.ts');
  const asked = [];
  const open = [];
  let flushed = 0;
  let kept = { practice: 'k'.repeat(43), live: null, wallet: null };
  const syncer = syncerOf({
    kept: () => kept,
    flush: () => {
      flushed += 1;
      // The page keeps the account as it flushes: that sync carries it, no second one is asked for it.
      syncer.soon({ since: 2 });
    },
    sync: (k, how) => {
      asked.push(how);
      return new Promise((r) => open.push(r));
    },
  });
  const settle = async () => {
    open.shift()();
    await new Promise((r) => setTimeout(r, 0));
  };
  syncer.soon({ since: 1 });
  assert.deepEqual(asked, [{ stored: { since: 1 } }], 'at once, with the account as the page kept it');
  // The order is cancelled while that sync is on its way: once more right after — not on the next look, and not lost.
  syncer.soon();
  syncer.soon();
  assert.equal(asked.length, 1);
  await settle();
  assert.equal(asked.length, 2, 'once more after it, for every change meanwhile');
  await settle();
  assert.equal(asked.length, 2);
  // The page is hidden (the phone locked): the account kept now, and said in an ask that outlives the page — at once,
  // though a sync is on its way.
  syncer.soon();
  syncer.urgent();
  assert.equal(flushed, 1);
  assert.deepEqual(asked.slice(2), [{}, { keepalive: true, lock: false, stored: { since: 2 } }]);
  await settle();
  await settle();
  // A device out of the Practice league: nothing at all.
  kept = { practice: null, live: null, wallet: null };
  syncer.soon();
  syncer.urgent();
  assert.equal(asked.length, 4);
  assert.equal(flushed, 1);
});

test('a sync said as the page goes away is a fetch that outlives it, of the account as the page kept it — what the player wants, never a fill', async () => {
  const { syncPractice } = await import('./client.ts');
  const { emptyStored } = await import('../practice/ledger.ts');
  const real = globalThis.fetch;
  const had = globalThis.localStorage;
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
  const asks = [];
  globalThis.fetch = async (url, init) => {
    asks.push({ url, keepalive: init.keepalive === true, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ took: [], refused: 0, refusals: [], now: NOW }), { status: 200 });
  };
  try {
    const base = emptyStored(NOW - H);
    const k = { practice: 'k'.repeat(43), live: null, wallet: null };
    assert.deepEqual(await syncPractice(k, NOW, { stored: base, lock: false }), { sent: 0 }, 'the first look only learns the account');
    const stored = { ...base, ledger: [{ id: 'gone:1', coin: 'BTC', t: NOW - 1_000, what: 'market', side: 'buy', price: '90000', size: '0.01', fee: '0', realised: '0', after: '0.01' }] };
    assert.deepEqual(await syncPractice(k, NOW, { stored, keepalive: true, lock: false }), { sent: 1 });
    assert.deepEqual(asks.map((a) => [a.url, a.keepalive, a.body.step, a.body.intents.map((i) => [i.act, i.kind, i.side, i.size, i.price ?? null])]), [['/api/league', true, 'orders', [['place', 'market', 'buy', '0.01', null]]]]);
    await syncPractice(k, NOW, { stored: { ...stored, ledger: [...stored.ledger, { ...stored.ledger[0], id: 'on:2' }] } });
    assert.equal(asks[1].keepalive, false, 'a sync of the page’s own rhythm is a plain ask');
    // No Demo account kept on this device: a sync says nothing — never a Reset of an account that is not here.
    assert.deepEqual(await syncPractice(k, NOW + 60_000, { lock: false }), { sent: 0 });
    assert.deepEqual(await syncPractice(k, NOW + 120_000, { lock: false }), { sent: 0 });
    assert.equal(asks.length, 2, 'no ask at all');
  } finally {
    globalThis.fetch = real;
    globalThis.localStorage = had;
  }
});

test('a browser syncs from one tab at a time, and the door leaves room for two that do not', async () => {
  assert.ok(LIMITS.syncs >= 240);
  const { oneTab, SYNC_LOCK } = await import('./client.ts');
  let held = false;
  const locks = {
    async request(name, opts, run) {
      assert.equal(name, SYNC_LOCK);
      assert.equal(opts.ifAvailable, true);
      if (held) return run(null);
      held = true;
      try {
        return await run({ name });
      } finally {
        held = false;
      }
    },
  };
  let runs = 0;
  const slow = () => new Promise((r) => setTimeout(() => r(++runs), 20));
  const [a, b] = await Promise.all([oneTab(slow, locks), oneTab(slow, locks)]);
  assert.deepEqual([a, b, runs], [1, undefined, 1], 'the second tab skips while the first syncs');
  assert.equal(await oneTab(async () => 'alone', null), 'alone', 'no locks: it runs');
  // Two tabs that sync anyway: 200 syncs in ten minutes are not refused.
  const w = world();
  const { key } = await playerAt(w, NOW);
  let refused = 0;
  for (let i = 0; i < 200; i += 1) {
    w.set(NOW + i * 2_500);
    if ((await w.ask({ step: 'sync', practice: key, lines: [], orders: [] })).status === 429) refused += 1;
  }
  assert.equal(refused, 0);
});

test('the fills’ math lives in the engine: the server’s modules take it from there', async () => {
  const fills = await import('../../engine/league-fills.ts');
  const practice = await import('./practice.ts');
  const run = await import('./run.ts');
  for (const name of ['firstReach', 'fillsOrder', 'candlesOf', 'wholeFrom', 'kindOfLine', 'reaches']) assert.equal(practice[name], fills[name], name);
  assert.equal(run.ratesOf, fills.ratesOf);
});
