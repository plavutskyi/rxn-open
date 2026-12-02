import assert from 'node:assert/strict';
import test from 'node:test';
import { recoverMessageAddress } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { CHALLENGE, LEAGUE, weekOf } from '../../engine/league.ts';
import { memoryRedis } from '../memory-redis.ts';
import { priceAt } from '../score/recorded.ts';
import { seedFixtures, seedMarkets, seedPlayer } from './fixtures.ts';
import { leaguesModeOf } from './flag.ts';
import { leagueRoute, runRoute } from './http.ts';
import { PRACTICE_SYNC } from './practice.ts';
import { readLiveWeek } from './read.ts';
import { liveWalletOf, practiceLinesOf, recordedLeagueInfo, YOUNG } from './recorded.ts';
import { closeWeek, refreshPractice, RUN } from './run.ts';
import { leagueMessageOf, signedAtOf } from './sign.ts';
import { redisLeagueStore } from './store.ts';

// Leagues' door, its store and its background run — on made-up answers in the venue's own shapes.

const H = 3_600_000;
const DAY = 24 * H;
/** A Wednesday noon: the week started on Monday. */
const NOW = Date.UTC(2026, 11, 2, 12);
const MAKER = 0.00015;

/** A Practice player's id from the key its device holds. */
const idOf = async (store, key) => store.practiceByKey((await import('node:crypto')).createHash('sha256').update(key).digest('hex'));

/** A player's Challenge set as the server would: changed from the one it holds. */
const setChallenge = async (store, id, c) => assert.ok(await store.swapChallenge(id, (await store.player(id)).challenge, c));

/** One round trip on `coin` at the path's own prices, from `t` until the price moved 0.6 %, ending at `usd`. */
function tradeOn(coin, t, usd) {
  const a = priceAt(coin, t);
  let close = t + H;
  let b = priceAt(coin, close);
  for (let k = 2; Math.abs(b - a) < a * 0.006 && k < 12; k += 1) b = priceAt(coin, (close = t + k * H));
  const long = (b > a) === usd >= 0;
  const size = Number((Math.abs(usd) / Math.abs(b - a)).toFixed(4));
  const id = (k, at) => `${coin}:t:${k}:${at}`;
  return [
    { id: id('o', t), coin, t, what: 'market', side: long ? 'buy' : 'sell', price: String(a), size: String(size), fee: '0', realised: '0', after: String(long ? size : -size) },
    { id: id('c', close), coin, t: close, what: 'close', side: long ? 'sell' : 'buy', price: String(b), size: String(size), fee: '0', realised: '0', after: '0' },
  ];
}

const believe = async (message) => /Wallet: (0x[0-9a-f]{40})/.exec(message)?.[1] ?? null;
const SIG = `0x${'1b'.repeat(65)}`;

function world({ recover = believe, info: wrap = (f) => f, seed = null } = {}) {
  const redis = memoryRedis();
  const store = redisLeagueStore(redis.call);
  let now = NOW;
  const reads = [];
  const recorded = recordedLeagueInfo(() => now);
  const info = wrap(async (body) => {
    reads.push(body.type);
    return recorded(body);
  });
  const prices = async (coins) => new Map(coins.map((c) => [c, priceAt(c, now)]));
  const deps = () => ({ store, info, prices, recover, levelOf: async () => ({ n: 3, name: 'Planner' }), now, onVercel: false, cronSecret: 'cron-secret', minFeeRate: MAKER, seed });
  const ask = async (body, headers = {}) => {
    const res = await leagueRoute(deps(), new Request('https://rxn.gg/api/league', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  const run = async () => (await runRoute(deps(), new Request('https://rxn.gg/api/league/run', { headers: { authorization: 'Bearer cron-secret' } }))).json();
  return { redis, store, ask, run, reads, info, set: (t) => (now = t), get now() { return now; } };
}

test('the switch: «on», or the fixtures off a deployment', () => {
  assert.equal(leaguesModeOf({}), 'off');
  assert.equal(leaguesModeOf({ RXN_LEAGUES: ' On ' }), 'on');
  assert.equal(leaguesModeOf({ RXN_LEAGUES: 'yes' }), 'off');
  assert.equal(leaguesModeOf({ RXN_LEAGUES: 'fixtures' }), 'fixtures');
  assert.equal(leaguesModeOf({ RXN_LEAGUES: 'fixtures', VERCEL_ENV: 'production' }), 'off');
  assert.equal(leaguesModeOf({ RXN_LEAGUES: 'fixtures', VERCEL_ENV: 'preview' }), 'off');
});

test('off: every step is a 404; not from the page: 403; private and out of search', async () => {
  const res = await leagueRoute({ store: null }, new Request('https://rxn.gg/api/league', { method: 'POST', body: '{}' }));
  assert.equal(res.status, 404);
  const w = world();
  const cross = await w.ask({ step: 'me' }, { 'sec-fetch-site': 'cross-site' });
  assert.equal(cross.status, 403);
  const me = await w.ask({ step: 'me' });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.me, { practice: null, live: null });
  assert.equal(me.headers.get('cache-control'), 'no-store, private');
  assert.match(me.headers.get('x-robots-tag'), /noindex/);
});

test('groups: thirty a group, never thirty-one, even when many are placed at once', async () => {
  const { store } = world();
  const week = weekOf(NOW).name;
  const ids = Array.from({ length: 65 }, (_, i) => `p${i}`);
  await Promise.all(ids.map((id) => store.seat('practice', week, id, 'bronze', LEAGUE.groupSize)));
  assert.equal(await store.groupCount('practice', week, 'bronze'), 3);
  const sizes = await Promise.all([1, 2, 3].map(async (n) => (await store.members('practice', week, { tier: 'bronze', n })).length));
  assert.deepEqual(sizes, [30, 30, 5]);
  // Placed again: the same group.
  assert.deepEqual(await store.seat('practice', week, 'p0', 'bronze', LEAGUE.groupSize), await store.groupOf('practice', week, 'p0'));
});

test('keys expire: groups, weeks and Practice lines are kept for a while, not for ever', async () => {
  const w = world();
  const join = await w.ask({ step: 'practice' });
  const key = join.body.key;
  await w.ask({ step: 'sync', practice: key, lines: [{ id: 'BTC:1:paper-1:1', coin: 'BTC', t: NOW - 1_000, what: 'market', side: 'buy', price: '91000', size: '0.01', fee: '0.4', realised: '0', after: '0.01' }], orders: [] });
  const forever = [...w.redis.kv.entries()].filter(([k, v]) => v.until === null && !/^league:(m:|pending|r:live|hit:)/.test(k)).map(([k]) => k);
  assert.deepEqual(forever, []);
});

test('Practice: one tap, no wallet — a made-up name in a Bronze group of this week', async () => {
  const w = world();
  const r = await w.ask({ step: 'practice' });
  assert.equal(r.status, 200);
  assert.match(r.body.key, /^[A-Za-z0-9_-]{43}$/);
  const p = r.body.me.practice;
  assert.match(p.name, /^Trader [A-Z0-9]{4}$/);
  assert.equal(p.tier, 'bronze');
  assert.equal(p.group.week, weekOf(NOW).name);
  assert.equal(p.group.rows.length, 1);
  assert.equal(p.group.rows[0].you, true);
  assert.equal(p.challenge.state, 'none');
  assert.equal(w.reads.length, 0, 'nothing read of Hyperliquid to join');
});

test('Challenge: free; passed from checked lines — and only once every line before it is checked', async () => {
  const w = world({ seed: (store, id, now) => seedPlayer(store, id, now, recordedLeagueInfo(() => now)) });
  const join = await w.ask({ step: 'practice' });
  const c = join.body.me.practice.challenge;
  assert.equal(c.state, 'passed', JSON.stringify(c));
  assert.ok(c.profit >= CHALLENGE.base * CHALLENGE.target);
  assert.ok(c.days >= CHALLENGE.minDays);
  assert.ok(c.topShare <= CHALLENGE.topShare);
  const again = await w.ask({ step: 'challenge', practice: join.body.key });
  assert.equal(again.body.code, 'passed', 'a pass stays a pass');

});

test('Challenge: a loss not checked yet before the pass holds the pass back', async () => {
  const w = world();
  await seedMarkets(w.store, NOW, recordedLeagueInfo(() => NOW));
  const key = (await w.ask({ step: 'practice' })).body.key;
  const id = await w.store.practiceByKey((await import('node:crypto')).createHash('sha256').update(key).digest('hex'));
  const from = Math.floor((NOW - 6 * DAY) / DAY) * DAY;
  // The losing day's trade on a market of its own: unchecked, its close leaves only that market open.
  const lines = practiceLinesOf(7, from, [200, -120, 260, 170, 210, 190]).filter((l, i) => i !== 2 && i !== 3);
  const sol = tradeOn('SOL', from + DAY + 3 * H, -120);
  const all = [...lines, ...sol];
  await w.store.addLines(id, all.map((l) => ({ ...l, at: l.t })));
  const lossClose = sol[1].id;
  await w.store.putVerdicts(id, new Map(all.filter((l) => l.id !== lossClose).map((l) => [l.id, true])));
  await setChallenge(w.store, id, { startedAt: from, state: 'running', endedAt: null });
  await refreshPractice(w.store, id, NOW, MAKER);
  assert.equal((await w.store.player(id)).challenge.state, 'running');
  // Counted without the loss it would pass: the guard is what holds it.
  const { challengeOf } = await import('../../engine/league.ts');
  const { marketsFor } = await import('./run.ts');
  assert.equal(challengeOf(lines, from, MAKER, await marketsFor(w.store, lines, NOW), NOW).state, 'passed');
  await w.store.putVerdicts(id, new Map([[lossClose, true]]));
  await refreshPractice(w.store, id, NOW, MAKER);
  assert.equal((await w.store.player(id)).challenge.state, 'passed');
});

test('Challenge: a new start is free and counts from now', async () => {
  const w = world();
  const key = (await w.ask({ step: 'practice' })).body.key;
  const r = await w.ask({ step: 'challenge', practice: key });
  assert.equal(r.body.me.practice.challenge.state, 'running');
  assert.equal(r.body.me.practice.challenge.startedAt, NOW);
  assert.deepEqual(r.body.me.practice.challenge.missing, ['target', 'days']);
});

test('live: a young wallet without a passed Challenge waits; an account in use long enough takes its place; leave at once', async () => {
  const w = world();
  const young = await w.ask({ step: 'sign', word: 'join', address: YOUNG, signedAt: signedAtOf(NOW), signature: SIG });
  assert.equal(young.status, 403);
  assert.equal(young.body.code, 'young');
  const wallet = liveWalletOf(40);
  const r = await w.ask({ step: 'sign', word: 'join', address: wallet, signedAt: signedAtOf(NOW), signature: SIG });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.me.live.tier, 'bronze');
  assert.equal(r.body.me.live.level.n, 3, 'the missions level beside it');
  assert.equal(r.body.me.live.week, null, 'read in the background, not now');
  assert.deepEqual(w.reads, ['portfolio', 'portfolio'], 'one read a wallet: how long its account is in use');
  const again = await w.ask({ step: 'sign', word: 'join', address: wallet, signedAt: signedAtOf(NOW), signature: SIG });
  assert.equal(again.body.code, 'stale', 'the same words are taken once');
  const left = await w.ask({ step: 'leave', league: 'live', live: r.body.key });
  assert.equal(left.status, 200);
  assert.equal(left.body.me.live, null);
  assert.equal(await w.store.groupOf('live', weekOf(NOW).name, wallet), null);
});

test('live: a passed Challenge opens the place to a young wallet', async () => {
  const w = world();
  const key = (await w.ask({ step: 'practice' })).body.key;
  const id = await w.store.practiceByKey((await import('node:crypto')).createHash('sha256').update(key).digest('hex'));
  await setChallenge(w.store, id, { startedAt: NOW - 7 * DAY, state: 'passed', endedAt: NOW - DAY });
  const r = await w.ask({ step: 'sign', word: 'join', address: YOUNG, signedAt: signedAtOf(NOW), signature: SIG, practice: key });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.me.practice.wallet, '0x7a7a…7a7a');
  assert.equal(await w.store.passOf(YOUNG), id);
  assert.deepEqual(w.reads, [], 'no read of the account: the Challenge opened it');
});

test('signing: the real words, a real signature; another wallet’s signature is refused', async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  const recover = async (message, signature) => recoverMessageAddress({ message, signature }).catch(() => null);
  const w = world({ recover });
  const signedAt = signedAtOf(NOW);
  const address = account.address.toLowerCase();
  const signature = await account.signMessage({ message: leagueMessageOf({ word: 'join', host: 'rxn.gg', address, signedAt, practice: null }) });
  assert.match(leagueMessageOf({ word: 'join', host: 'rxn.gg', address, signedAt, practice: null }), /No entry fee/);
  const other = privateKeyToAccount(generatePrivateKey());
  const bad = await w.ask({ step: 'sign', word: 'join', address: other.address, signedAt, signature });
  assert.equal(bad.body.code, 'signer');
  const ok = await w.ask({ step: 'sign', word: 'join', address, signedAt, signature });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});

test('live reads: in the background only, within the budget; a spent budget sends the wallet to the back and goes on', async () => {
  let spentFor = null;
  const w = world({
    info: (f) => async (body) => {
      if (body.user && body.user === spentFor) {
        const e = new Error('spent');
        e.code = 'WEIGHT_SPENT';
        throw e;
      }
      return f(body);
    },
  });
  const week = weekOf(NOW);
  const wallets = [0, 1, 2].map(liveWalletOf);
  for (const a of wallets) {
    await w.store.putPlace('live', a, { tier: 'bronze', joinedAt: NOW - DAY });
    await w.store.seat('live', week.name, a, 'bronze', LEAGUE.groupSize);
  }
  spentFor = wallets[0];
  const said = await w.run();
  assert.equal(said.read, 2);
  assert.equal(said.busy, true);
  assert.equal(await w.store.weekLine('live', week.name, wallets[0]), null);
  assert.ok(await w.store.weekLine('live', week.name, wallets[1]));
  assert.equal((await w.store.readTimes()).get(wallets[0]), NOW, 'to the back of the line');
  // A view reads Redis only.
  const before = w.reads.length;
  await w.ask({ step: 'me' });
  assert.equal(w.reads.length, before);
});

test('live reads: days with a fill, page by page from the next day; volume never read', async () => {
  const week = weekOf(NOW);
  const calls = [];
  const full = (day) => Array.from({ length: 2_000 }, (_, i) => ({ coin: 'BTC', px: '1', sz: '1', side: 'B', time: week.from + day * DAY + i, tid: day * 10_000 + i, hash: `0x${String(day * 10_000 + i).padStart(64, '0')}`, fee: '0', startPosition: '0', oid: 1 }));
  const info = async (body) => {
    calls.push(body);
    if (body.type === 'portfolio') return recordedLeagueInfo(() => NOW)({ type: 'portfolio', user: liveWalletOf(1) });
    const day = Math.floor((body.startTime - week.from) / DAY);
    return day < 2 ? full(day) : [];
  };
  const line = await readLiveWeek(info, liveWalletOf(1), week, NOW);
  const fillReads = calls.filter((c) => c.type === 'userFillsByTime');
  assert.deepEqual(fillReads.map((c) => c.startTime), [week.from, week.from + DAY, week.from + 2 * DAY]);
  assert.equal(line.activeDays, 2);
  assert.equal(line.status, 'quiet');
});

test('closing a week: results written once, tiers move, everyone takes a seat in the new week — mixed', async () => {
  const w = world();
  const store = w.store;
  await seedFixtures(store, NOW, recordedLeagueInfo(() => NOW), MAKER);
  const week = weekOf(NOW);
  const next = weekOf(week.to);
  const practice = await store.places('practice');
  const live = await store.places('live');
  assert.equal(practice.size, 23);
  assert.equal(live.size, 29);
  // Too early: an hour after the week ends.
  assert.equal(await closeWeek(store, 'practice', week.to + 10 * 60_000, MAKER), null);
  assert.equal(await closeWeek(store, 'practice', week.to + RUN.closeAfterMs, MAKER), 'closed');
  assert.equal(await closeWeek(store, 'practice', week.to + RUN.closeAfterMs, MAKER), null, 'once');
  const results = await Promise.all([...practice.keys()].map((id) => store.result('practice', week.name, id)));
  assert.ok(results.every(Boolean));
  // Up — a sixth of those ranked, at least one — and only with a gain.
  const lines = await store.weekLines('practice', week.name, [...practice.keys()]);
  const gains = lines.filter((l) => l?.status === 'in' && l.score > 0).length;
  assert.equal(results.filter((r) => r.zone === 'up').length, Math.min(5, gains, Math.max(1, Math.floor(results.filter((r) => r.rank !== null).length / 6))));
  assert.ok(results.every((r) => r.zone !== 'down'), 'Bronze goes no lower');
  for (const [id] of practice) {
    const r = await store.result('practice', week.name, id);
    assert.equal((await store.place('practice', id)).tier, r.next);
    assert.equal((await store.groupOf('practice', next.name, id)).tier, r.next);
  }
  // The live league waits for reads after the end, then closes with what it has after `liveCloseMs`.
  assert.equal(await closeWeek(store, 'live', week.to + RUN.closeAfterMs, MAKER), 'waiting');
  assert.equal(await closeWeek(store, 'live', week.to + RUN.closeByMs, MAKER), 'closed');
  const liveIds = [...live.keys()];
  const liveResults = await Promise.all(liveIds.map((id) => store.result('live', week.name, id)));
  const liveLines = await store.weekLines('live', week.name, liveIds);
  assert.ok(liveResults.some((r) => r.tier === 'silver' && r.zone === 'down'), 'Silver: the deepest goes down');
  // A week with a loss never goes up, and a week with a gain never goes down.
  liveResults.forEach((r, k) => {
    if (r.zone === 'up') assert.ok(liveLines[k].score > 0, `up with ${liveLines[k].score}`);
    if (r.zone === 'down') assert.ok(liveLines[k].status === 'deep' || liveLines[k].score < 0);
  });
});

/** Another account's lines that mirror these: the same moments and sizes, the other side. */
const mirror = (lines, tag) => lines.map((l) => ({ ...l, id: `${l.id}:${tag}`, side: l.side === 'buy' ? 'sell' : 'buy', after: String(-Number(l.after)) }));

test('farms: a Challenge whose trades another account of the same network mirrored ends — said so; the same trades alone pass', async () => {
  const from = Math.floor((NOW - 6 * DAY) / DAY) * DAY;
  const lines = practiceLinesOf(7, from, [200, -120, 260, 170, 210, 190]);
  const setUp = async (other) => {
    const w = world();
    await seedMarkets(w.store, NOW, recordedLeagueInfo(() => NOW));
    const keyA = (await w.ask({ step: 'practice' })).body.key;
    const a = await idOf(w.store, keyA);
    const b = await idOf(w.store, (await w.ask({ step: 'practice' })).body.key);
    for (const [id, ls] of [[a, lines], [b, other]]) {
      await w.store.addLines(id, ls.map((l) => ({ ...l, at: l.t })));
      await w.store.putVerdicts(id, new Map(ls.map((l) => [l.id, true])));
    }
    await setChallenge(w.store, a, { startedAt: from, state: 'running', endedAt: null });
    await refreshPractice(w.store, a, NOW, MAKER);
    return { w, a, keyA };
  };
  // Both made on this machine — one network: the second took the other side of every trade.
  const farmed = await setUp(mirror(lines, 'b'));
  const c = (await farmed.w.store.player(farmed.a)).challenge;
  assert.deepEqual([c.state, c.why], ['failed', 'farm']);
  // The page hears why; a new start is free.
  const me = await farmed.w.ask({ step: 'me', practice: farmed.keyA });
  assert.deepEqual([me.body.me.practice.challenge.state, me.body.me.practice.challenge.why], ['failed', 'farm']);
  const again = await farmed.w.ask({ step: 'challenge', practice: farmed.keyA });
  assert.deepEqual([again.body.me.practice.challenge.state, again.body.me.practice.challenge.why], ['running', null]);
  // The same trades with a neighbour who took the same side: no hedge — passed.
  const fair = await setUp(lines.map((l) => ({ ...l, id: `${l.id}:same` })));
  assert.equal((await fair.w.store.player(fair.a)).challenge.state, 'passed');
});

test('farms: closing a week, two accounts that mirrored each other are out of it — unranked, never up; a Challenge one passed that week ends, its pass dropped', async () => {
  const w = world();
  const store = w.store;
  await seedFixtures(store, NOW, recordedLeagueInfo(() => NOW), MAKER);
  const week = weekOf(NOW);
  const lines = practiceLinesOf(41, week.from, [300, 280, 320]);
  const seatWith = async (id, ls, extra = {}) => {
    await store.putPlayer({ id, at: NOW - 20 * DAY, challenge: null, wallet: null, ...extra });
    if (extra.challenge) await store.swapChallenge(id, null, extra.challenge);
    await store.putPlace('practice', id, { tier: 'bronze', joinedAt: NOW - 20 * DAY, seenAt: NOW });
    await store.seat('practice', week.name, id, 'bronze', LEAGUE.groupSize);
    await store.addLines(id, ls.map((l) => ({ ...l, at: l.t })));
    await store.putVerdicts(id, new Map(ls.map((l) => [l.id, true])));
  };
  await seatWith('farmA', lines, { wallet: YOUNG, challenge: { startedAt: week.from, state: 'passed', endedAt: week.from + 2 * DAY } });
  await store.putPass(YOUNG, 'farmA');
  await seatWith('farmB', mirror(lines, 'b'));
  // Alone, its week would lead the group.
  const { practiceWeekOf } = await import('../../engine/league.ts');
  const alone = practiceWeekOf({ lines, week, minFeeRate: MAKER, base: CHALLENGE.base, readAt: week.to });
  assert.equal(alone.status, 'in');
  assert.equal(await closeWeek(store, 'practice', week.to + RUN.closeAfterMs, MAKER), 'closed');
  for (const id of ['farmA', 'farmB']) {
    const r = await store.result('practice', week.name, id);
    assert.deepEqual([r.rank, r.zone, r.next, r.farm], [null, 'stay', 'bronze', true], id);
    assert.equal((await store.weekLine('practice', week.name, id)).status, 'farm');
  }
  assert.deepEqual([(await store.player('farmA')).challenge.state, (await store.player('farmA')).challenge.why], ['failed', 'farm']);
  assert.equal(await store.passOf(YOUNG), null, 'the pass its wallet held is dropped');
  // The others rank as if the two were not there, and one of them goes up.
  const others = await Promise.all([...(await store.places('practice')).keys()].filter((id) => !id.startsWith('farm')).map((id) => store.result('practice', week.name, id)));
  assert.ok(others.some((r) => r.zone === 'up'));
  assert.ok(others.every((r) => !r.farm));
});

test('live: one passed Challenge opens one wallet — a second young wallet of the same person waits', async () => {
  const SECOND = '0x7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b';
  const w = world({ info: (f) => async (body) => f(body.user === SECOND ? { ...body, user: YOUNG } : body) });
  const key = (await w.ask({ step: 'practice' })).body.key;
  const id = await idOf(w.store, key);
  await setChallenge(w.store, id, { startedAt: NOW - 7 * DAY, state: 'passed', endedAt: NOW - DAY });
  const first = await w.ask({ step: 'sign', word: 'join', address: YOUNG, signedAt: signedAtOf(NOW), signature: SIG, practice: key });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const second = await w.ask({ step: 'sign', word: 'join', address: SECOND, signedAt: signedAtOf(NOW), signature: SIG, practice: key });
  assert.equal(second.status, 403);
  assert.equal(second.body.code, 'young');
  assert.equal(await w.store.passOf(SECOND), null);
  assert.equal((await w.store.player(id)).wallet, YOUNG, 'the Challenge stays with the first wallet');
});

test('leave: out at once — no place, no seat; back in a new group', async () => {
  const w = world();
  const key = (await w.ask({ step: 'practice' })).body.key;
  const out = await w.ask({ step: 'leave', league: 'practice', practice: key });
  assert.equal(out.body.me.practice.inLeague, false);
  assert.equal(out.body.me.practice.group, null);
  const back = await w.ask({ step: 'join', practice: key });
  assert.equal(back.body.me.practice.inLeague, true);
  assert.ok(back.body.me.practice.group);
});

test('the run is for Vercel Cron only', async () => {
  const w = world();
  const deps = { store: w.store, info: w.info, now: NOW, cronSecret: 'cron-secret', minFeeRate: MAKER };
  assert.equal((await runRoute(deps, new Request('https://rxn.gg/api/league/run'))).status, 401);
  assert.equal((await runRoute({ ...deps, cronSecret: null }, new Request('https://rxn.gg/api/league/run'))).status, 503);
});

/* Resets, sizes, the week’s closing at scale, limits — each with its own test. */

import { networkOf, LIMITS } from './http.ts';
import { parseLeaguePrizes, prizeToday } from './prize.ts';
import { leaguePage } from './page.ts';
import { nameOf, syncedAfter, syncOf } from './client.ts';
import { practiceReplayOf as replayOf } from '../../engine/league.ts';

const sha256 = async (key) => (await import('node:crypto')).createHash('sha256').update(key).digest('hex');

/** A Reset scenario on the one path of prices: two longs at `t0`, the winner closed two hours on, the loser left open. */
function resetScenario(t0) {
  const coins = ['BTC', 'HYPE'];
  const open = coins.map((coin, k) => ({ coin, t: t0 + k * 1_000, px: priceAt(coin, t0 + k * 1_000) }));
  const at2 = t0 + 2 * H;
  const lines = [];
  const kept = [];
  for (const o of open) {
    const size = Number((9_000 / o.px).toFixed(4));
    lines.push({ id: `${o.coin}:s:o:${o.t}`, coin: o.coin, t: o.t, what: 'market', side: 'buy', price: String(o.px), size: String(size), fee: '0', realised: '0', after: String(size) });
    const now = priceAt(o.coin, at2);
    if (now > o.px) lines.push({ id: `${o.coin}:s:c:${at2}`, coin: o.coin, t: at2, what: 'close', side: 'sell', price: String(now), size: String(size), fee: '0', realised: '0', after: '0' });
    else kept.push({ ...o, size });
  }
  return { lines, kept };
}

/** An hour of the week when one of two markets lost and the other won over the next two hours, the loser lower still after three. */
function resetHour(from, to) {
  for (let t = from + 2 * H; t + 4 * H < to; t += H) {
    const up = ['BTC', 'HYPE'].filter((c) => priceAt(c, t + 2 * H) > priceAt(c, t));
    const down = ['BTC', 'HYPE'].filter((c) => priceAt(c, t + 2 * H) < priceAt(c, t) && priceAt(c, t + 3 * H) < priceAt(c, t) * 0.997);
    if (up.length && down.length) return t;
  }
  throw new Error('no such hour on the path');
}

test('the browser says only what the player wants — orders placed and cancelled, market orders, a Reset — never a fill, and only when something is new', () => {
  const stored = { v: 1, start: 10_000, on: true, since: NOW - DAY, ledger: [], carried: {}, books: {} };
  assert.deepEqual(syncOf(stored, { orders: [], sent: [], since: null }, NOW), { intents: [], first: true }, 'the first look learns the account’s start');
  const last = { orders: [], sent: [], since: stored.since };
  assert.equal(syncOf(stored, last, NOW), null, 'nothing new: no ask');
  // A market buy of the journal: a market order — its price, moment and position never said.
  const line = { id: 'BTC:1:1', coin: 'BTC', t: NOW - 5_000, what: 'market', side: 'buy', price: '1', size: '1', fee: '0', realised: '0', worst: false, after: '1', leverage: 1 };
  const bought = syncOf({ ...stored, ledger: [line] }, last, NOW).intents;
  assert.deepEqual(bought, [{ act: 'place', cid: nameOf('m', 'BTC:1:1'), coin: 'BTC', kind: 'market', side: 'buy', size: '1' }]);
  const after = syncedAfter({ ...stored, ledger: [line] }, last, bought, { took: [{ cid: bought[0].cid, state: 'filled' }] }, NOW);
  assert.equal(syncOf({ ...stored, ledger: [line] }, after, NOW), null, 'said already');
  // A limit resting with a take profit: the limit, and the take profit riding on it.
  const book = { v: 1, coin: 'BTC', at: NOW, last: '1', margin: 'cross', position: null, orders: [{ type: 'entry', kind: 'limit', side: 'buy', size: '0.1', price: '90000', trigger: null, triggerKind: 'last', tp: '95000', sl: null, leverage: '5', key: 'k1' }] };
  const resting = { ...stored, books: { BTC: book } };
  const placed = syncOf(resting, last, NOW).intents;
  assert.deepEqual(placed.map((i) => [i.kind, i.side, i.size, i.px ?? i.trigger, i.on === placed[0].cid]), [['limit', 'buy', '0.1', '90000', false], ['take_profit', 'sell', '0.1', '95000', true]]);
  const held = syncedAfter(resting, last, placed, { took: placed.map((i) => ({ cid: i.cid, state: 'rest' })) }, NOW);
  assert.equal(syncOf(resting, held, NOW), null, 'the same orders: nothing to say');
  // Gone from the account: cancelled. A Reset: said, and nothing held carries over.
  assert.deepEqual(syncOf(stored, held, NOW).intents.map((i) => i.act), ['cancel', 'cancel']);
  assert.deepEqual(syncOf({ ...resting, since: NOW - 1_000 }, held, NOW).intents.map((i) => i.act), ['reset', 'place', 'place']);
  // Refused because the venue did not answer: said again next time.
  const again = syncedAfter({ ...stored, ledger: [line] }, last, bought, { took: [], refusals: [{ cid: bought[0].cid, why: 'venue' }] }, NOW);
  assert.equal(syncOf({ ...stored, ledger: [line] }, again, NOW).intents.length, 1);
});

/** A league of `n` Bronze players, each with three days of trades last week, seated in groups of up to thirty. */
async function bigLeague(store, n, at) {
  const last = weekOf(weekOf(at).from - 1);
  await seedMarkets(store, last.from + 6 * DAY, recordedLeagueInfo(() => last.from + 6 * DAY));
  for (let i = 0; i < n; i += 1) {
    const id = `bp${String(i).padStart(3, '0')}`;
    await store.putPlayer({ id, at: last.from - DAY, challenge: null, wallet: null });
    await store.putPlace('practice', id, { tier: 'bronze', joinedAt: last.from - DAY, seenAt: last.to - DAY });
    await store.seat('practice', last.name, id, 'bronze', LEAGUE.groupSize);
    const lines = practiceLinesOf(500 + i, last.from, [40 + (i % 9) * 20 - 80, 60, -30 + (i % 4) * 25]);
    await store.addLines(id, lines.map((l) => ({ ...l, at: l.t + 5_000 })));
    await store.putVerdicts(id, new Map(lines.map((l) => [l.id, true])));
  }
  return last;
}

test('closing a week at scale: in batches that go on where they stopped — the same results and seats as one go', async () => {
  const at = Date.UTC(2026, 11, 7, 2);
  const one = world();
  const many = world();
  const last = await bigLeague(one.store, 64, at);
  await bigLeague(many.store, 64, at);
  assert.equal(await closeWeek(one.store, 'practice', at, MAKER), 'closed');
  // A clock that runs out after a few steps: each call does a little and leaves the rest.
  let calls = 0;
  let said;
  do {
    let ticks = 0;
    said = await closeWeek(many.store, 'practice', at, MAKER, { batch: 7, budget: { clock: () => ticks++, until: 3 } });
    calls += 1;
  } while (said === 'working' && calls < 200);
  assert.equal(said, 'closed');
  assert.ok(calls > 5, `${calls} calls`);
  const ids = Array.from({ length: 64 }, (_, i) => `bp${String(i).padStart(3, '0')}`);
  assert.deepEqual(await many.store.results('practice', last.name, ids), await one.store.results('practice', last.name, ids));
  const current = weekOf(at).name;
  for (const id of ids) assert.deepEqual(await many.store.groupOf('practice', current, id), await one.store.groupOf('practice', current, id), id);
  // Done once: a call after it changes nothing.
  assert.equal(await closeWeek(many.store, 'practice', at, MAKER), null);
});

test('groups are split evenly: thirty-one become sixteen and fifteen — no one left alone', async () => {
  const at = Date.UTC(2026, 11, 7, 2);
  const w = world();
  await bigLeague(w.store, 31, at);
  assert.equal(await closeWeek(w.store, 'practice', at, MAKER), 'closed');
  const current = weekOf(at).name;
  const sizes = [];
  for (const tier of ['bronze', 'silver']) {
    const n = await w.store.groupCount('practice', current, tier);
    for (let g = 1; g <= n; g += 1) sizes.push((await w.store.members('practice', current, { tier, n: g })).length);
  }
  assert.ok(sizes.every((x) => x >= 2), `groups ${sizes}`);
  assert.equal(sizes.reduce((a, b) => a + b, 0), 31);
  // A newcomer this week joins the smallest group of its tier, never one of its own.
  const g = await w.store.seat('practice', current, 'newcomer', 'bronze', LEAGUE.groupSize);
  assert.ok((await w.store.members('practice', current, g)).length > 1);
});

test('a place not seen for four weeks is dropped when a week closes: its seat is free for someone new', async () => {
  const at = Date.UTC(2026, 11, 7, 2);
  const w = world();
  const last = await bigLeague(w.store, 6, at);
  await w.store.putPlace('practice', 'bp000', { tier: 'bronze', joinedAt: last.from - 60 * DAY, seenAt: last.from - 40 * DAY });
  assert.equal(await closeWeek(w.store, 'practice', at, MAKER), 'closed');
  assert.equal(await w.store.place('practice', 'bp000'), null);
  assert.equal(await w.store.groupOf('practice', weekOf(at).name, 'bp000'), null);
  assert.ok(await w.store.place('practice', 'bp001'));
  assert.equal(await w.store.placeCount('practice'), 5);
});

test('the week closes only once every line of it is checked — or, half a day on, with what is checked', async () => {
  const at = Date.UTC(2026, 11, 7, 2);
  const w = world();
  const last = await bigLeague(w.store, 3, at);
  const lines = await w.store.lines('bp001');
  await w.store.dropLines('bp001', []);
  await w.store.putVerdicts('bp001', new Map());
  // One line not checked: its verdict is gone.
  const raw = w.redis.kv.get('league:pv:bp001');
  raw.value.delete(lines[2].id);
  assert.equal(await closeWeek(w.store, 'practice', at, MAKER), 'waiting');
  assert.equal(await w.store.result('practice', last.name, 'bp000'), null);
  assert.equal(await closeWeek(w.store, 'practice', last.to + RUN.closeByMs, MAKER), 'closed');
});

test('limits: many players behind one address each have their own; keyless asks of a network and keys that open nothing are held apart', async () => {
  const w = world();
  const keys = [];
  for (let i = 0; i < 5; i += 1) keys.push((await w.ask({ step: 'practice' }, { 'x-forwarded-for': '1' })).body.key);
  // Under one network (a machine of one's own is one): each player's own asks, far past the keyless limit together.
  for (let round = 0; round < 20; round += 1) for (const key of keys) assert.equal((await w.ask({ step: 'me', practice: key })).status, 200);
  assert.ok(5 * 20 > LIMITS.caller);
  // Keys that open nothing: held after LIMITS.misses.
  let held = 0;
  for (let i = 0; i < LIMITS.misses + 3; i += 1) if ((await w.ask({ step: 'me', practice: 'q'.repeat(43) })).status === 429) held += 1;
  assert.equal(held, 3);
  // A real player still gets in.
  assert.equal((await w.ask({ step: 'me', practice: keys[0] })).status, 200);
  // Networks are salted codes: another secret, another code; the same address, the same code.
  const req = (ip) => new Request('https://rxn.gg/api/league', { headers: { 'x-real-ip': ip } });
  assert.notEqual(networkOf(req('203.0.113.5'), true, 'a').net, networkOf(req('203.0.113.5'), true, 'b').net);
  assert.equal(networkOf(req('2001:db8:1:2:3::1'), true, 'a').net, networkOf(req('2001:db8:1:2:ffff::9'), true, 'a').net, 'one /64');
  assert.equal(networkOf(req('2001:db8:1:2::1'), true, 'a').range, networkOf(req('2001:db8:1:77::1'), true, 'a').range, 'one /48');
  assert.notEqual(networkOf(req('203.0.113.5'), true, 'a').net, (await sha256('203.0.113.5')).slice(0, 32), 'never a bare hash of the address');
});

test('join keeps a place and its group; during last week’s closing a player it will seat waits for it', async () => {
  const w = world();
  await seedMarkets(w.store, NOW, recordedLeagueInfo(() => NOW));
  const week = weekOf(NOW);
  const key = (await w.ask({ step: 'practice' })).body.key;
  const id = await w.store.practiceByKey(await sha256(key));
  const before = await w.store.groupOf('practice', week.name, id);
  const again = await w.ask({ step: 'join', practice: key });
  assert.equal(again.status, 200);
  assert.deepEqual(await w.store.groupOf('practice', week.name, id), before, 'the same group');
  // The next week, before last week closed: no seat drawn by hand.
  w.set(week.to + 10 * 60_000);
  await w.ask({ step: 'join', practice: key });
  assert.equal(await w.store.groupOf('practice', weekOf(week.to).name, id), null, 'the closing seats it');
  assert.equal(await closeWeek(w.store, 'practice', week.to + RUN.closeAfterMs, MAKER), 'closed');
  assert.ok(await w.store.groupOf('practice', weekOf(week.to).name, id));
});

test('a sync never takes back a Challenge the count passed meanwhile', async () => {
  const w = world();
  const key = (await w.ask({ step: 'practice' })).body.key;
  const id = await w.store.practiceByKey(await sha256(key));
  await setChallenge(w.store, id, { startedAt: NOW - 7 * DAY, state: 'passed', endedAt: NOW - DAY });
  const line = { id: 'late:1', coin: 'BTC', t: NOW - 5_000, what: 'market', side: 'buy', price: String(priceAt('BTC', NOW - 5_000)), size: '0.01', fee: '0', realised: '0', after: '0.01' };
  await w.ask({ step: 'sync', practice: key, lines: [line], orders: [] });
  assert.equal((await w.store.player(id)).challenge.state, 'passed');
  // A Challenge changes only from the state it was read in.
  assert.equal(await w.store.swapChallenge(id, { startedAt: NOW - 7 * DAY, state: 'running', endedAt: null }, { startedAt: NOW, state: 'running', endedAt: null }), false);
});

test('one Challenge, one wallet — even when two wallets sign at the same moment', async () => {
  const SECOND = '0x7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b';
  const w = world({ info: (f) => async (body) => f(body.user === SECOND ? { ...body, user: YOUNG } : body) });
  const key = (await w.ask({ step: 'practice' })).body.key;
  const id = await w.store.practiceByKey(await sha256(key));
  await setChallenge(w.store, id, { startedAt: NOW - 7 * DAY, state: 'passed', endedAt: NOW - DAY });
  const [a, b] = await Promise.all([
    w.ask({ step: 'sign', word: 'join', address: YOUNG, signedAt: signedAtOf(NOW), signature: SIG, practice: key }),
    w.ask({ step: 'sign', word: 'join', address: SECOND, signedAt: signedAtOf(NOW), signature: SIG, practice: key }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 403]);
  assert.equal([await w.store.passOf(YOUNG), await w.store.passOf(SECOND)].filter(Boolean).length, 1);
});

test('the prize: a setting of its own — none set, the page names none; set for today, its own words', () => {
  const env = { RXN_LEAGUES: 'fixtures' };
  assert.equal(leaguePage('en', env, NOW).view.prize, null);
  const day = new Date(NOW).toISOString().slice(0, 10);
  const set = { ...env, RXN_LEAGUE_PRIZE: JSON.stringify([{ day, league: 'practice', note: { en: 'Best Practice score today: a mark on your profile.', uk: 'Найкращий рахунок дня: відзнака в профілі.' } }]) };
  assert.deepEqual(leaguePage('uk', set, NOW).view.prize, { day, league: 'practice', text: 'Найкращий рахунок дня: відзнака в профілі.' });
  assert.equal(leaguePage('ja', set, NOW).view.prize.text, 'Best Practice score today: a mark on your profile.', 'English stands in');
  assert.equal(leaguePage('en', set, NOW + DAY).view.prize, null, 'tomorrow: none');
  assert.equal(parseLeaguePrizes('{"day":"2026-02-30","note":"x"}').problem, '«day» is a UTC day: «2026-11-23»');
  assert.equal(parseLeaguePrizes('{"day":"2026-12-02","note":"<b>x</b>"}').days.length, 0, 'no markup');
  assert.equal(prizeToday({}, NOW, 'en'), null);
});

/* Funding, prices, the week across leave and join, orders the market decides — each through the door. */

import { fillsOrder, firstReach as reachOf, candlesOf as minutesOf, CANDLE_MS } from './practice.ts';

/** Where the market first reached a buy limit (through its price) or a sell exit (a touch). */
const firstReach = (px, minutes, from, to, o = { side: 'buy', kind: 'limit' }) => reachOf({ px, ...o }, minutes, from, to);
const TP = { side: 'sell', kind: 'exit' };
import { midsReader } from './mids.ts';
import { LEAGUE_WEIGHT, leagueWeightPrefixOf } from './budget.ts';
import { scorePrefixOf, SCORE_WEIGHT } from '../score/budget.ts';
import { practiceReplayOf as replay4, practiceWeekOf as week4 } from '../../engine/league.ts';
import { countedLines as counted4, marketsFor as markets4 } from './run.ts';

/** A new Practice player through the door at `at`: its key and its id. */
async function playerAt(w, at) {
  w.set(at);
  const key = (await w.ask({ step: 'practice' })).body.key;
  return { key, id: await idOf(w.store, key) };
}

/** A line sent on time: at its moment and a few seconds after. */
async function sendOnTime(w, key, line, orders = [], late = 5_000) {
  w.set(line.t + late);
  return (await w.ask({ step: 'sync', practice: key, lines: [line], orders })).body;
}

/** Runs a minute apart until nothing is left to check — as the cron runs every minute — at most `most`. */
async function runsUntilDone(w, most = 30) {
  for (let i = 0; i < most; i += 1) {
    await w.run();
    if (!(await w.store.pending()).length) return i + 1;
    w.set(w.now + 60_000);
  }
  return most;
}

const market = (id, coin, t, side, price, size, after, what = 'market') => ({ id, coin, t, what, side, price: String(price), size: String(size), fee: '0', realised: '0', after: String(after) });

/** The week as RXN counts it from what the server holds now: counted lines, the markets' hours and funding. */
async function countedWeek(w, id, readAt = NOW, from) {
  const [lines, verdicts] = await Promise.all([w.store.lines(id), w.store.verdicts(id)]);
  const counted = counted4(lines, verdicts);
  const markets = await markets4(w.store, counted, readAt);
  return { counted, markets, week: week4({ lines: counted, week: weekOf(readAt), minFeeRate: MAKER, base: CHALLENGE.base, readAt, markets, from }), replay: replay4(counted, MAKER, markets, { base: CHALLENGE.base, until: readAt }) };
}

test('orders: an exit backs only a fill of its own side and size; a whole-position exit only a fill that leaves it flat', () => {
  const tp = { coin: 'BTC', px: 95_000, side: 'sell', size: null, kind: 'exit' };
  const sized = { coin: 'BTC', px: 95_000, side: 'sell', size: 0.5, kind: 'exit' };
  const line = (side, size, after) => ({ id: 'x', coin: 'BTC', t: NOW, what: 'take_profit', side, price: '95000', size: String(size), fee: '0', realised: '0', after: String(after) });
  assert.equal(fillsOrder(line('sell', 1, 0), tp), true);
  assert.equal(fillsOrder(line('buy', 1, 0), tp), false, 'the other side');
  assert.equal(fillsOrder(line('sell', 1, 0.5), tp), false, 'a whole-position exit that leaves some open');
  assert.equal(fillsOrder(line('sell', 0.5, 0.5), sized), true);
  assert.equal(fillsOrder(line('sell', 2, -1.5), sized), false, 'bigger than the order');
});

test('the market’s prices when a line comes: one read of allMids for every sync of two seconds, shared by every instance', async () => {
  let reads = 0;
  let now = NOW;
  const info = async (body) => {
    reads += 1;
    return recordedLeagueInfo(() => now)(body);
  };
  const kept = new Map();
  const cache = { get: async (dex) => kept.get(dex) ?? null, put: async (dex, v) => void kept.set(dex, v) };
  const one = midsReader(info, cache, () => now);
  const two = midsReader(info, cache, () => now);
  for (let i = 0; i < 20; i += 1) assert.equal((await one(['BTC'])).get('BTC'), priceAt('BTC', NOW));
  assert.equal((await two(['BTC', 'ETH'])).get('ETH'), priceAt('ETH', NOW));
  assert.equal(reads, 1);
  now += 2_500;
  assert.equal((await two(['BTC'])).get('BTC'), priceAt('BTC', now));
  assert.equal(reads, 2);
  assert.equal((await one(['xyz:TSLA'])).size, 0, 'a dex the venue names no price for: none');
});

test('the leagues’ own weight: windows of their own, apart from the score’s — together with the REST’s 600 within Hyperliquid’s 1,200', () => {
  const env = { VERCEL_ENV: 'production' };
  assert.notEqual(leagueWeightPrefixOf(env, 'run'), scorePrefixOf(env));
  assert.notEqual(leagueWeightPrefixOf(env, 'run'), leagueWeightPrefixOf(env, 'sync'));
  assert.ok(600 + SCORE_WEIGHT.perMinute + LEAGUE_WEIGHT.run.perMinute + LEAGUE_WEIGHT.sync.perMinute <= 1_200);
});
