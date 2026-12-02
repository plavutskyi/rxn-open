import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createDayReader, DAY_ROOM, DAY_SHARE, DAY_WEIGHT, HOURS_LAG_MS, HOURS_SHARE, HOURS_WEIGHT, hoursBody, hoursUntil, LIST_WEIGHT } from './day.ts';
import { dayPrefixOf, screenerTakes } from './day-serve.ts';
import { levelsOfHours } from './hours-pick.ts';
import { EMPTY_STATE, FAILED_AGAIN_MS, isDue, LEVELS_FLOOR, LIST_EVERY_MS, LIST_STALE_MS, marketsOf, planRun, readsThisRun, RUN_WEIGHT, runCollect, STATE_KEEP_MS } from './levels-collect.ts';
import { hoursStale, LEVELS_CACHE, LEVELS_GRACE_MS, LEVELS_KEEP_S, LEVELS_PATH, levelsTextOf, newerStored, packLevels, parseLevels, storeKeeps, unpackLevels } from './levels-json.ts';
import { levelsServer, redisLevelsStore, SERVED_KEEP_MS, serveLevelsRun, stateOf, STORE_KEYS } from './levels-serve.ts';
import { sharedWeight } from '../v1/budget.ts';
import { V1_LIMITS } from '../v1/limits.ts';
import { memoryWindow } from '../v1/window.ts';

// The levels of the screener's Near a level kept on RXN's server — a job reads every busy market's hours once an
// hour within the hours' share of the server's budget, and every visitor takes them all in one answer.

const H = 3_600_000;
const MIN = 60_000;

// ---------- A venue of some ninety busy markets ----------

/** A market's hours as the venue writes them: a range with a slower swing, so the hourly frame has its turns and levels. */
function hoursOf(coin, from, to) {
  const seed = [...coin].reduce((a, c) => a + c.charCodeAt(0), 0);
  const base = 1 + (seed % 97);
  const out = [];
  for (let t = Math.floor(from / H) * H; t <= to; t += H) {
    const i = t / H + seed;
    const p = base * (1 + 0.05 * Math.sin(i / 7) + 0.012 * Math.sin(i / 2.3));
    const q = base * (1 + 0.05 * Math.sin((i + 1) / 7) + 0.012 * Math.sin((i + 1) / 2.3));
    out.push({ t, T: t + H - 1, s: coin, i: '1h', o: String(p), c: String(q), h: String(Math.max(p, q) * 1.002), l: String(Math.min(p, q) * 0.998), v: '1000', n: 50 });
  }
  return out;
}

const ctx = (usd) => ({ markPx: '10', midPx: '10', prevDayPx: '9.8', dayNtlVlm: String(usd), openInterest: '1000', funding: '0.00001', oraclePx: '10' });
/** Hyperliquid's own perps — eighty over the floor, the busiest first, and ten under it — and two HIP-3 dexes. */
const OWN = [...Array.from({ length: 80 }, (_, i) => [`C${String(i).padStart(2, '0')}`, 200e6 / (i + 1)]), ...Array.from({ length: 10 }, (_, i) => [`Q${i}`, 400_000 + i * 50_000])];
const XYZ = [['xyz:TSLA', 30e6], ['xyz:NVDA', 12e6], ['xyz:GOLD', 2e6], ['xyz:TINY', 300_000]];
const FLX = [['flx:TSLA', 5e6], ['flx:OIL', 1.5e6], ['flx:DEAD', 9e6]];
const metaOf = (list, delisted = []) => JSON.stringify([{ universe: list.map(([name]) => ({ name, szDecimals: 2, maxLeverage: 10, ...(delisted.includes(name) ? { isDelisted: true } : {}) })) }, list.map(([, usd]) => ctx(usd))]);
const BUSY = [...OWN, ...XYZ, ...FLX.filter(([n]) => n !== 'flx:DEAD')].filter(([, usd]) => usd >= 1e6).map(([coin]) => coin);

/** The venue as the job reads it: what it was asked, when, and at what weight. */
function venue({ clock, status = () => 200 } = {}) {
  const asked = [];
  const fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    const kind = body.type === 'candleSnapshot' ? `hours:${body.req.coin}` : body.type === 'metaAndAssetCtxs' ? `list:${body.dex ?? ''}` : body.type;
    asked.push({ kind, at: clock(), weight: body.type === 'candleSnapshot' ? HOURS_WEIGHT : LIST_WEIGHT, body });
    const code = status(kind);
    if (code !== 200) return { status: code, ok: false, text: async () => 'null' };
    const text =
      body.type === 'perpDexs'
        ? JSON.stringify([null, { name: 'xyz', fullName: 'XYZ' }, { name: 'flx', fullName: 'Felix' }])
        : body.type === 'metaAndAssetCtxs'
          ? body.dex === 'xyz'
            ? metaOf(XYZ)
            : body.dex === 'flx'
              ? metaOf(FLX, ['flx:DEAD'])
              : metaOf(OWN)
          : JSON.stringify(hoursOf(body.req.coin, body.req.startTime, body.req.endTime));
    return { status: 200, ok: true, text: async () => text };
  };
  return { asked, fetch };
}

/** The store in memory, as the job and the answer use it. */
function memoryStore() {
  let state = null;
  const levels = new Map();
  const saves = [];
  return {
    levels,
    saves,
    store: {
      state: async () => state,
      async save(next, read, drop, keep) {
        saves.push({ read: [...read.keys()], drop: [...drop], keep });
        state = JSON.parse(JSON.stringify(next));
        for (const [coin, text] of read) levels.set(coin, text);
        for (const coin of drop) levels.delete(coin);
      },
      entries: async () => [...levels],
    },
  };
}

/** The most weight of `log` ([at, weight]) in any rolling minute. */
const mostAMinute = (log) => Math.max(0, ...log.map(([t]) => log.filter(([u]) => u <= t && t - u < MIN).reduce((a, [, w]) => a + w, 0)));

// ---------- What one run reads ----------

test('job: a run reads the lists first, then the markets due — the busiest first, spread over the hour, four at most — and each market once an hour', () => {
  const at = Date.UTC(2026, 10, 29, 10, 0, 20);
  assert.equal(LEVELS_FLOOR, 1_000_000, 'the screener’s first floor');
  assert.equal(RUN_WEIGHT, 4 * HOURS_WEIGHT);
  assert.ok(RUN_WEIGHT < HOURS_SHARE, 'a run fits within the hours’ share of a minute');
  // Nothing known: the venue's dexes and its own perps first.
  assert.deepEqual(planRun(EMPTY_STATE, at), [{ kind: 'dexes' }, { kind: 'list', dex: '' }]);
  const lists = { '': { at, markets: OWN.filter(([, u]) => u >= 1e6) }, xyz: { at, markets: [['xyz:TSLA', 30e6]] } };
  const known = { ...EMPTY_STATE, dexes: { at, names: ['', 'xyz'] }, lists };
  // One market at its busiest listing, the busiest first.
  assert.deepEqual(marketsOf(known).slice(0, 8), ['C00', 'C01', 'C02', 'C03', 'C04', 'C05', 'xyz:TSLA', 'C06']);
  // Spread over the minutes left in the hour, less ten: 81 markets at 10:00:20 — two a run; at 10:40, four at most.
  assert.equal(marketsOf(known).length, 81);
  assert.equal(readsThisRun(81, at), 2);
  assert.equal(readsThisRun(81, at + 40 * MIN), 4);
  assert.equal(readsThisRun(3, at + 55 * MIN), 3);
  assert.equal(readsThisRun(1, at), 1);
  assert.equal(readsThisRun(0, at), 0);
  assert.deepEqual(planRun(known, at), ['C00', 'C01'].map((coin) => ({ kind: 'hours', coin })));
  assert.deepEqual(planRun(known, at + 40 * MIN), ['C00', 'C01', 'C02', 'C03'].map((coin) => ({ kind: 'hours', coin })), 'four at most');
  // Read this hour: not due till the hour closes — a few seconds late, as the chart counts it.
  const read = { ...known, read: { C00: at, C01: at, C02: at, C03: at } };
  assert.deepEqual(planRun(read, at + 40 * MIN), ['C04', 'C05', 'xyz:TSLA', 'C06'].map((coin) => ({ kind: 'hours', coin })));
  assert.equal(isDue(read, 'C00', Date.UTC(2026, 10, 29, 11) + HOURS_LAG_MS - 1), false);
  assert.equal(isDue(read, 'C00', Date.UTC(2026, 10, 29, 11) + HOURS_LAG_MS), true, 'the next hour reads it again');
  // A failed read waits its turn.
  const failed = { ...known, failed: { C00: at } };
  assert.equal(isDue(failed, 'C00', at + FAILED_AGAIN_MS - 1), false);
  assert.equal(isDue(failed, 'C00', at + FAILED_AGAIN_MS), true);
  // After the venue's 429: nothing.
  assert.deepEqual(planRun({ ...known, heldUntil: at + 1 }, at), []);
  // Lists an hour old are read again only once no market is due; three hours old — before anything.
  const hourOld = { ...known, dexes: { at: at - LIST_EVERY_MS, names: ['', 'xyz'] } };
  assert.equal(planRun(hourOld, at)[0].kind, 'hours');
  const allRead = { ...hourOld, read: Object.fromEntries(marketsOf(known).map((c) => [c, at])) };
  assert.deepEqual(planRun(allRead, at + MIN), [{ kind: 'dexes' }]);
  assert.deepEqual(planRun({ ...known, dexes: { at: at - LIST_STALE_MS, names: ['', 'xyz'] } }, at)[0], { kind: 'dexes' });
  // Short of room in an hour, the job goes round: the markets read longest ago first, never the busiest again and again.
  const behind = { ...known, read: { ...Object.fromEntries(marketsOf(known).map((c) => [c, at - 2 * H])), C00: at - 30 * MIN, C01: at - 30 * MIN } };
  const next = planRun(behind, at + 5 * MIN).map((j) => j.coin);
  assert.ok(!next.includes('C00') && !next.includes('C01'), `read last hour come first: ${next}`);
});

// ---------- A whole hour of the job, on the server's budget ----------

/**
 * The job every minute for `minutes`, on the server's one budget as the project's Redis keeps it: the public REST
 * spending `rest` a minute beside it, spread over the minute; where `dayEvery`, a day of a tile on screen asked of the
 * server that often, and where `burst`, a visitor opening the screener every so often — the days of its tiles on screen
 * asked at once — each a market not kept; `job: false` — the same without the job. What the venue was asked, what the
 * store holds, what the days were answered.
 */
async function hourOfJob({ minutes = 120, rest = 30, dayEvery = 0, burst = null, job = true, start = Date.UTC(2026, 10, 29, 10, 0, 20) } = {}) {
  let clock = start;
  const now = () => clock;
  const window = memoryWindow();
  const takes = screenerTakes(window, now);
  const rests = sharedWeight(window, now, V1_LIMITS.weightPerMinute);
  const v = venue({ clock: now });
  const kept = memoryStore();
  const days = { read: 0, busy: 0 };
  /** Of each visitor's burst, how many days the server answered. */
  const bursts = [];
  const dayVenue = async (_u, init) => {
    const body = JSON.parse(init.body);
    if (body.type === 'meta') return { status: 200, ok: true, text: async () => JSON.stringify({ universe: Array.from({ length: 500 }, (_, i) => ({ name: `D${i}` })) }) };
    return { status: 200, ok: true, text: async () => '[]' };
  };
  const dayReader = createDayReader({ infoUrl: 'https://venue/info', fetch: dayVenue, now, ...takes });
  const runs = [];
  let d = 0;
  for (let ms = 0; ms < minutes * MIN; ms += 1_000) {
    clock = start + ms;
    if (ms % 10_000 === 0) await rests.take(rest / 6).catch(() => {});
    const opens = burst && (ms + 20_000) % burst.every === 0;
    const asks = (dayEvery && ms % dayEvery === 0 ? 1 : 0) + (opens ? burst.tiles : 0);
    let answered = 0;
    for (let i = 0; i < asks; i += 1) {
      const got = await dayReader.read(`D${d++ % 500}`);
      days[got.kind === 'read' ? 'read' : 'busy'] += 1;
      if (got.kind === 'read') answered += 1;
    }
    if (opens) bursts.push(answered);
    if (job && ms % MIN === 0) runs.push({ at: clock, ...(await runCollect({ infoUrl: 'https://venue/info', fetch: v.fetch, now, take: takes.takeHours, store: kept.store })) });
  }
  return { asked: v.asked, kept, runs, days, bursts };
}

test('job: within the hours’ share, every busy market is read within the hour — the chart’s own read, its levels as of the read — and once an hour after', async () => {
  const start = Date.UTC(2026, 10, 29, 10, 0, 20);
  const { asked, kept, runs } = await hourOfJob({ start });
  const hours = asked.filter((a) => a.kind.startsWith('hours:'));
  const coins = (list) => new Set(list.map((a) => a.kind.slice(6)));
  // Every market over the floor, on every venue — and nothing under it, nor a market the dex delisted.
  assert.deepEqual([...coins(hours)].sort(), [...BUSY].sort());
  const firstHour = hours.filter((a) => a.at < start + H);
  assert.deepEqual([...coins(firstHour)].sort(), [...BUSY].sort(), 'the whole pick within the first hour');
  const whole = Math.max(...BUSY.map((c) => firstHour.find((a) => a.kind === `hours:${c}`).at)) - start;
  // Spread over the hour, done before its last ten minutes.
  assert.ok(whole <= 50 * MIN, `the whole pick read in ${whole / MIN} min`);
  // The busiest first: the first page of the pick is read in the first minutes.
  const firstPage = BUSY.slice(0, 24).map((c) => firstHour.find((a) => a.kind === `hours:${c}`).at - start);
  assert.ok(Math.max(...firstPage) <= 15 * MIN, `the first page by ${Math.max(...firstPage) / MIN} min`);
  // Once an hour each: the second hour reads each market once more, after its hour closed.
  const second = hours.filter((a) => a.at >= start + H && a.at < start + 2 * H);
  for (const coin of BUSY) {
    const reads = hours.filter((a) => a.kind === `hours:${coin}`).map((a) => a.at);
    assert.ok(reads.length >= 2 && reads.length <= 3, `${coin}: ${reads.length} reads in two hours`);
    for (let i = 1; i < reads.length; i += 1) assert.ok(reads[i] >= hoursUntil(reads[i - 1]), `${coin}: never twice in an hour`);
  }
  assert.equal(coins(second).size, BUSY.length);
  // The chart's own read, and the levels the page itself would count from it, as of the read.
  for (const a of hours.slice(0, 10)) assert.deepEqual(a.body, hoursBody(a.body.req.coin, a.at));
  for (const coin of ['C00', 'xyz:TSLA', 'flx:OIL']) {
    const last = hours.filter((a) => a.kind === `hours:${coin}`).at(-1);
    const levels = levelsOfHours(hoursOf(coin, last.body.req.startTime, last.body.req.endTime), last.at);
    assert.equal(levels.state, 'ok', `${coin} has levels`);
    assert.equal(kept.levels.get(coin), packLevels(levels, last.at));
  }
  // Within the hours' share: never more of the server's minute than the hours always had.
  const weight = asked.map((a) => [a.at, a.weight]);
  assert.ok(mostAMinute(weight) <= HOURS_SHARE, `the job took ${mostAMinute(weight)} a minute at the most`);
  // The lists: read on the first runs, then about once an hour, never a minute of their own each.
  const lists = asked.filter((a) => !a.kind.startsWith('hours:'));
  assert.ok(lists.length >= 4 && lists.length <= 4 * 3, `${lists.length} reads of the lists in two hours`);
  assert.equal(runs.filter((r) => r.ran).length >= 60, true);
});

test('job: the days of the tiles on screen keep their room — every visitor’s screen finds at least six of its days on the server; the job reads in what they leave', async () => {
  assert.ok(HOURS_SHARE + DAY_ROOM <= DAY_SHARE);
  const promised = Math.floor(DAY_ROOM / DAY_WEIGHT);
  assert.equal(promised, 6);
  // A visitor opens the screener every three minutes, the days of its twelve tiles on screen asked of the server at once.
  const burst = { every: 3 * MIN, tiles: 12 };
  const withJob = await hourOfJob({ minutes: 120, burst });
  const without = await hourOfJob({ minutes: 120, burst, job: false });
  assert.ok(Math.min(...withJob.bursts) >= promised, `with the job, a screen found ${Math.min(...withJob.bursts)} days on the server at the least`);
  assert.ok(Math.min(...without.bursts) >= 10, 'without it, ten or eleven of twelve (the REST and the venue’s list beside)');
  // The job spreads its reads over the hour: it holds about three markets of a minute, so a screen finds some seven.
  const mean = withJob.bursts.reduce((a, b) => a + b, 0) / withJob.bursts.length;
  assert.ok(mean >= 7, `a screen found ${mean.toFixed(1)} days on the server on average`);
  // …and the job still reads the whole pick within the first hour, every market again in the second.
  const hours = withJob.asked.filter((a) => a.kind.startsWith('hours:'));
  const start = withJob.runs[0].at;
  const firstRead = BUSY.map((c) => hours.find((a) => a.kind === `hours:${c}`)?.at ?? Number.POSITIVE_INFINITY);
  assert.ok(Math.max(...firstRead) - start <= H, `the whole pick in ${(Math.max(...firstRead) - start) / MIN} min`);
  assert.equal(new Set(hours.filter((a) => a.at >= start + H).map((a) => a.kind)).size, BUSY.length);
  // A day asked every ten seconds without a pause — all the room the days are promised, all hour long: every day is still
  // answered, and the job waits — the days go first.
  assert.ok(DAY_ROOM >= 6 * DAY_WEIGHT);
  const constant = await hourOfJob({ minutes: 30, dayEvery: 10_000 });
  assert.deepEqual(constant.days, { read: 180, busy: 0 }, 'every day answered');
  const yielded = constant.asked.filter((a) => a.kind.startsWith('hours:') && a.at > constant.runs[0].at + MIN).length;
  assert.ok(yielded <= 5, `the job read ${yielded} markets while the days took the minute`);
});

test('job: the venue’s 429 holds every run a minute; a market that failed is tried again ten minutes on; a refused minute writes nothing', async () => {
  let clock = Date.UTC(2026, 10, 29, 10, 0, 20);
  const now = () => clock;
  let limited = false;
  const v = venue({ clock: now, status: (kind) => (limited && kind.startsWith('hours:') ? 429 : kind === 'hours:C01' ? 500 : 200) });
  const kept = memoryStore();
  const open = async () => {};
  const run = () => runCollect({ infoUrl: 'https://venue/info', fetch: v.fetch, now, take: open, store: kept.store });
  for (let i = 0; i < 3; i += 1) {
    await run();
    clock += MIN;
  }
  const state = await kept.store.state();
  assert.equal(state.failed.C01 !== undefined, true, 'C01 failed');
  assert.equal(kept.levels.has('C01'), false);
  assert.equal(planRun(state, clock).some((j) => j.coin === 'C01'), false, 'not tried again at once');
  limited = true;
  const held = await run();
  assert.equal(held.ran, true);
  const after = await kept.store.state();
  assert.ok(after.heldUntil > clock, 'held after the 429');
  assert.equal(Object.keys(after.failed).filter((c) => c !== 'C01').length, 0, 'a market the 429 turned away is no failure: due as before');
  clock += 30_000;
  const before = v.asked.length;
  assert.equal((await run()).ran, false);
  assert.equal(v.asked.length, before, 'nothing asked in the hold');
  // No room in the minute: nothing read, nothing written.
  const saves = kept.saves.length;
  const busy = await runCollect({ infoUrl: 'https://venue/info', fetch: v.fetch, now: () => clock + 2 * MIN, take: async () => Promise.reject(Object.assign(new Error('spent'), { retryInMs: 7_000 })), store: kept.store });
  assert.equal(busy.ran, false);
  assert.equal(busy.busyMs, 7_000);
  assert.equal(kept.saves.length, saves);
});

// ---------- The store in Redis ----------

function fakeRedis() {
  const strings = new Map();
  const hashes = new Map();
  const ttl = new Map();
  const sent = [];
  const call = async (cmd) => {
    sent.push(cmd);
    const [name, key, ...rest] = cmd;
    if (name === 'GET') return strings.get(key) ?? null;
    if (name === 'SET') {
      strings.set(key, rest[0]);
      if (rest[1] === 'PX') ttl.set(key, Number(rest[2]));
      return 'OK';
    }
    const h = hashes.get(key) ?? hashes.set(key, new Map()).get(key);
    if (name === 'HSET') {
      for (let i = 0; i + 1 < rest.length; i += 2) h.set(rest[i], rest[i + 1]);
      return rest.length / 2;
    }
    if (name === 'HDEL') return rest.filter((f) => h.delete(f)).length;
    if (name === 'HGETALL') return [...h].flat();
    if (name === 'PEXPIRE') return ttl.set(key, Number(rest[0])) && 1;
    throw new Error(`fakeRedis: ${name}`);
  };
  return { call, sent, strings, hashes, ttl };
}

test('store: under the deployment’s prefix, four commands a working run and one a quiet one — everything gone three hours after the last run', async () => {
  const redis = fakeRedis();
  const prefix = dayPrefixOf({ VERCEL_ENV: 'production' });
  assert.equal(prefix, 'rxn:v1:');
  assert.equal(dayPrefixOf({ VERCEL_ENV: 'preview' }), 'rxn:v1:preview:', 'a preview keeps its own');
  const store = redisLevelsStore(redis.call, prefix);
  let clock = Date.UTC(2026, 10, 29, 10, 0, 20);
  const v = venue({ clock: () => clock });
  const open = async () => {};
  const run = () => runCollect({ infoUrl: 'https://venue/info', fetch: v.fetch, now: () => clock, take: open, store });
  for (let i = 0; i < 6; i += 1) {
    await run();
    clock += MIN;
  }
  const names = (from) => redis.sent.slice(from).map((c) => c[0]);
  // A working run in the hour: its state, the levels, the state again (the budget is the window's own command).
  let from = redis.sent.length;
  const working = await run();
  assert.equal(working.ran, true);
  assert.deepEqual(names(from), ['GET', 'HSET', 'SET']);
  assert.deepEqual(redis.sent.at(-1).slice(3), ['PX', STATE_KEEP_MS]);
  assert.equal(redis.sent.at(-2)[1], `rxn:v1:${STORE_KEYS.levels}`);
  assert.equal(redis.ttl.get(`rxn:v1:${STORE_KEYS.levels}`), STATE_KEEP_MS, 'the levels given their life on the first run');
  // Every market read: a run with nothing due asks the store once.
  for (let i = 0; i < 60; i += 1) {
    clock += MIN;
    await run();
  }
  clock = Date.UTC(2026, 10, 29, 10, 59);
  from = redis.sent.length;
  assert.equal((await run()).ran, false);
  assert.deepEqual(names(from), ['GET']);
  // The state reads back as written; anything else is none — the job starts over.
  const state = stateOf(redis.strings.get(`rxn:v1:${STORE_KEYS.state}`));
  assert.equal(Object.keys(state.read).length, BUSY.length);
  assert.deepEqual(state.dexes.names, ['', 'xyz', 'flx']);
  for (const bad of [null, '', '{', '[]', '{"lists":3}', 7]) assert.equal(stateOf(bad), null, String(bad));
});

// ---------- One answer for every visitor ----------

test('answer: every market whose levels stand, kept by the instance half a minute and by the CDN five — a store that fails, a refusal nobody keeps', async () => {
  const at = Date.UTC(2026, 10, 29, 10, 40);
  const ok = { state: 'ok', levels: [{ price: 10, low: 9.9, high: 10.1, touches: 3 }] };
  const entries = [
    ['BTC', packLevels(ok, at)],
    ['OLD', packLevels(ok, at - 2 * H)],
    ['BAD', '{"at":1,"s":"ok","l":[[1,2]]}'],
    ['NOPE', 'not json'],
  ];
  let reads = 0;
  let failing = false;
  const store = { state: async () => null, save: async () => {}, entries: async () => (reads++, failing ? Promise.reject(new Error('down')) : entries) };
  let clock = at + 5 * MIN;
  const serve = levelsServer(store, () => clock);
  const first = await serve();
  assert.equal(first.status, 200);
  assert.equal(first.cache, LEVELS_CACHE);
  assert.equal(LEVELS_CACHE, `public, max-age=0, s-maxage=${LEVELS_KEEP_S}, stale-while-revalidate=${LEVELS_KEEP_S}`);
  assert.deepEqual(Object.keys(JSON.parse(first.body).m), ['BTC'], 'only levels that stand, only what reads as levels');
  assert.equal(JSON.parse(first.body).m.BTC.at, at);
  clock += SERVED_KEEP_MS - 1;
  await serve();
  assert.equal(reads, 1, 'kept by the instance');
  clock += 1;
  failing = true;
  const refused = await serve();
  assert.deepEqual(JSON.parse(refused.body), { refused: 'failed' });
  assert.equal(refused.cache, 'no-store');
  failing = false;
  await serve();
  assert.equal(reads, 3, 'a refusal is not kept');
  assert.deepEqual(JSON.parse((await levelsServer(null)()).body), { refused: 'failed' }, 'no store on the deployment');
  assert.equal(levelsTextOf([], clock), `{"at":${clock},"m":{}}`);
});

// ---------- The page: what stands, and for how long ----------

test('page: the store’s levels stand an hour past their own — the page’s own reads only till their hour closes, as before', () => {
  const at = Date.UTC(2026, 10, 29, 10, 40);
  const eleven = Date.UTC(2026, 10, 29, 11) + HOURS_LAG_MS;
  assert.equal(LEVELS_GRACE_MS, H);
  // A read of its own at 10:40 is read again at 11:00:15; one the store gave stands till 12:00:15 — its job reads it
  // again meanwhile, and the page asks the store, not the venue.
  assert.equal(hoursStale(at, eleven - 1, false), false);
  assert.equal(hoursStale(at, eleven, false), true);
  assert.equal(hoursStale(at, eleven, true), false);
  assert.equal(hoursStale(at, eleven + H - 1, true), false);
  assert.equal(hoursStale(at, eleven + H, true), true);
  assert.equal(storeKeeps(at, eleven + H - 1), true);
  assert.equal(storeKeeps(at, eleven + H), false);
  // The page takes every market at once, by its own clock — an older copy than the hours it holds is passed over.
  const ok = { state: 'ok', levels: [{ price: 10, low: 9.9, high: 10.1, touches: 3 }] };
  const raw = { at: eleven, m: { BTC: JSON.parse(packLevels(ok, at)), ETH: JSON.parse(packLevels(ok, at - 20 * MIN)), OLD: JSON.parse(packLevels(ok, at - H)), BAD: { at, s: 'ok', l: [[11, 9.9, 10.1, 3]] } } };
  const got = parseLevels(raw, eleven);
  assert.equal(got.kind, 'levels');
  assert.deepEqual([...got.markets.keys()], ['BTC', 'ETH'], 'what stands by the page’s clock; a band without its turn is no level');
  assert.deepEqual(got.markets.get('BTC'), { at, levels: ok });
  assert.deepEqual(newerStored(got.markets, (coin) => ({ BTC: at + 1, ETH: at - 2 * H })[coin]).map(([c]) => c), ['ETH']);
  assert.deepEqual(parseLevels({ refused: 'failed' }, eleven), { kind: 'none' });
  assert.equal(parseLevels(null, eleven), null);
  assert.equal(parseLevels({ m: [] }, eleven), null);
  // A thin market or a new one carries no levels, whatever it says.
  assert.deepEqual(unpackLevels({ at, s: 'few', l: [[10, 9.9, 10.1, 3]] }), { at, levels: { state: 'few', levels: [] } });
  assert.equal(unpackLevels({ at, s: 'maybe', l: [] }), null);
  assert.equal(LEVELS_PATH, '/api/movers/levels');
});

test('page: with the store on, Near a level asks it first and reads no hours till it answers; then only what it does not hold, straight — off, the page is as it was', () => {
  const feed = readFileSync(new URL('./feed.ts', import.meta.url), 'utf8');
  // Only with the store's switch, only for Near a level, and again every few minutes while it stands.
  assert.match(feed, /const storeWanted = LEVELS_SERVER && want\.hours;/);
  assert.match(feed, /if \(storeWanted && !storeAsking && \(store === 'idle' \|\| now - storeAt >= STORE_AGAIN_MS\)\)/);
  assert.match(feed, /readHours: storeFirst \? new Set\(\[\.\.\.readOf\['1h'\], \.\.\.want\.pool\]\) : readOf\['1h'\],/);
  // Answered, the server's share of the hours is the job's: the markets it does not hold go straight to the venue.
  assert.match(feed, /kind === '1h' && \(hoursOff \|\| now < hoursAfter \|\| store === 'held'\)/);
  // Every market at once, as the server read it, standing an hour longer than the page's own reads.
  assert.match(feed, /const took = newerStored\(got\.markets, \(coin\) => hoursAt\.get\(coin\)\);/);
  assert.match(feed, /hoursStale\(hoursAt\.get\(coin\) \?\? 0, now, fromStore\.has\(coin\)\)/);
  // A read of its own makes the market the page's again.
  assert.match(feed, /hoursAt\.set\(coin, got\.at\);\n\s*fromStore\.delete\(coin\);/);
  // A store that holds nothing yet — its job just switched on — is none: the server's hours as without a store.
  assert.match(feed, /if \(!got \|\| got\.kind === 'none' \|\| got\.markets\.size === 0\) \{\n\s*if \(store !== 'held'\) store = 'none';/);
  // Off: no store is asked — `store` stays idle, nothing held, every hour as before.
  assert.equal((feed.match(/void readStore\(\)/g) ?? []).length, 1);
});

// ---------- The routes, the cron, the switch ----------

test('routes: the answer and the job answer only with the screener and the store’s switch on — the job every minute, Vercel Cron only', async () => {
  const route = readFileSync(new URL('../../app/api/movers/levels/route.ts', import.meta.url), 'utf8');
  // With the screener or Today, whose charts mark a level too.
  assert.match(route, /if \(\(!screenerOn\(\) && !todayOn\(\)\) \|\| !LEVELS_SERVER\) return new NextResponse\(null, \{ status: 404/);
  assert.match(route, /if \(\[\.\.\.request\.nextUrl\.searchParams\.keys\(\)\]\.length\) return NextResponse\.json/);
  const cron = readFileSync(new URL('../../app/api/cron/levels/route.ts', import.meta.url), 'utf8');
  assert.match(cron, /const on = screenerOn\(\) && LEVELS_SERVER;/);
  assert.match(cron, /collect: on \? levelsCollectOf\(HL\.info\) : null/);
  const crons = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')).crons;
  assert.deepEqual(crons.filter((c) => c.path === '/api/cron/levels'), [{ path: '/api/cron/levels', schedule: '* * * * *' }]);
  // The store's switch lives only with levels on the chart (`buildEnv`), so `LEVELS_SERVER` alone says both.
  const { buildEnv } = await import('../network.ts');
  assert.equal(buildEnv({ RXN_LEVELS_SERVER: 'on' }).NEXT_PUBLIC_RXN_LEVELS_SERVER, 'off');

  const lines = [];
  const get = (auth) => new Request('https://rxn.gg/api/cron/levels', { headers: auth ? { authorization: auth } : {} });
  const kept = memoryStore();
  let clock = Date.UTC(2026, 10, 29, 10, 0, 20);
  const v = venue({ clock: () => clock });
  const collect = { infoUrl: 'https://venue/info', fetch: v.fetch, now: () => clock, take: async () => {}, store: kept.store };
  const deps = { on: true, secret: 'made-up-secret', collect, log: (l) => lines.push(l) };
  const off = await serveLevelsRun(get('Bearer made-up-secret'), { ...deps, on: false });
  assert.equal(off.status, 404);
  assert.equal(v.asked.length, 0, 'off: nothing read');
  assert.equal((await serveLevelsRun(get('Bearer made-up-secret'), { ...deps, secret: null })).status, 503);
  assert.equal((await serveLevelsRun(get('Bearer nope'), deps)).status, 401);
  assert.equal((await serveLevelsRun(get(null), deps)).status, 401);
  assert.equal(v.asked.length, 0);
  const none = await serveLevelsRun(get('Bearer made-up-secret'), { ...deps, collect: null });
  assert.deepEqual([none.status, (await none.json()).ran], [200, false]);
  const down = await serveLevelsRun(get('Bearer made-up-secret'), { ...deps, storeDown: () => 'no answer in time' });
  assert.equal((await down.json()).ran, false);
  assert.match(lines.at(-1), /"skipped":"no answer in time"/);
  assert.equal(v.asked.length, 0, 'a store that does not answer: nothing read');
  const ran = await serveLevelsRun(get('Bearer made-up-secret'), deps);
  assert.equal(ran.status, 200);
  assert.equal((await ran.json()).ran, true);
  assert.match(lines.at(-1), /^\{"job":"levels","read":0,"lists":2,"failed":0,/);
});

// ---------- The line over the grid ----------

test('caption: waiting for room, the line says how long the rest takes — never «in a moment» for what goes on for minutes', async () => {
  const langs = ['en', 'es', 'fr', 'id', 'ja', 'ko', 'pt', 'ru', 'tr', 'uk', 'vi', 'zh'];
  for (const lang of langs) {
    const { default: words } = await import(`../../i18n/messages/${lang}/movers.ts`);
    for (const p of ['{read}', '{of}', '{min}']) assert.ok(words.waitRoom.includes(p), `${lang} waitRoom: ${p}`);
    for (const p of ['{read}', '{of}']) assert.ok(words.waitRoomSoon.includes(p), `${lang} waitRoomSoon: ${p}`);
    assert.equal(typeof words.waitCharts, 'string', lang);
    assert.doesNotMatch(words.waitCharts, /\{/, lang);
  }
  const { default: uk } = await import('../../i18n/messages/uk/movers.ts');
  for (const line of [uk.waitRoom, uk.waitRoomSoon, uk.waitCharts]) assert.doesNotMatch(line, /за мить/);
  const screener = readFileSync(new URL('../../components/movers/Screener.tsx', import.meta.url), 'utf8');
  assert.match(screener, /waiting === 'room'\n\s*\? progress\.whole\n\s*\? t\('waitCharts'\)\n\s*: min <= 1\n\s*\? t\('waitRoomSoon', counts\)\n\s*: t\('waitRoom', \{ \.\.\.counts, min: String\(min\) \}\)/);
});
