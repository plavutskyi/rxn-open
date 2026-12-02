import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import { parseReplayView } from '../../engine/replay.ts';
import { weekOf, VERSUS } from '../../engine/versus.ts';
import { DEMO_AGENTS } from '../agents/demo-agents.ts';
import { HAS_REDIS, realRedis } from '../agents/test-redis.mjs';
import { recoverSigner } from '../partners/recover.ts';
import { langOf, replayPage } from '../replay/page.ts';
import { countWeek, entrantName, readWeek, shortWallet, versusReader, weekReads } from './board.ts';
import { entriesOf, errorOf } from './client.ts';
import { cardPathOf, telegramLinkOf, versusPageOf, VERSUS_PATH, weekAsked, weekPathOf, xLinkOf } from './page.ts';
import { joinRoute, meRoute, orderRoute, parseOrder, walletHashOf } from './serve.ts';
import { signedAtOf, versusMessageOf } from './sign.ts';
import { memoryVersusStore, parseEntrant, parseFills, redisVersusStore, versusStoreOf } from './store.ts';
import { openAt, venueOf, weekData } from './test-venue.mjs';

/**
 * Versus on rxn.gg: joining once — a wallet once a week — orders filled at the live mid through the week's
 * mandate, the week's board of people and RXN's agents on the same rules, the page's words, and nothing of it without
 * the flag.
 */

const H = 3_600_000;
const DAY = 24 * H;
const MON = Date.UTC(2026, 10, 16);
const WEEK = weekOf(MON);
const NOW = MON + 2 * DAY + 10 * H + 17 * 60_000;
const SITE = 'https://rxn.gg';

const page = (path, init = {}) => new Request(`${SITE}${path}`, { ...init, headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...(init.headers ?? {}) } });
const post = (path, body, headers = {}) => page(path, { method: 'POST', body: JSON.stringify(body), headers });
const mids = { BTC: 100_000, ETH: 3_000, SOL: 150 };

/** No prize this week: nothing asks Hyperliquid for a wallet's age, and no past board is read. */
const NO_PRIZE = { prize: () => null, walletAge: async () => assert.fail('no wallet is read without a prize'), boardAt: async () => assert.fail('no past board without a prize') };

function deps(over = {}) {
  return { on: true, store: memoryVersusStore(), board: async () => boardOf([]), mids: async () => mids, now: NOW, onVercel: false, salt: 'salt', recover: recoverSigner, ...NO_PRIZE, ...over };
}

/** A board of these rows, each one's place its own. */
const boardOf = (rows, at = Math.floor(NOW / H) * H) => ({ week: WEEK, at, over: false, rows, ranked: rows.length, everyone: new Map(rows.map((r) => [r.id, r])), waiting: 0, entrants: rows.length, hold: null, best: null, worst: null });
/** Every entrant the store holds of a week. */
const everyoneOf = async (store, week) => (await store.records(week, (await store.changed(week, 0)).map((m) => m.id))).map((r) => r.entrant).filter(Boolean);

async function joined(d) {
  const res = await joinRoute(d, post('/api/versus/join', {}));
  assert.equal(res.status, 201);
  return res.json();
}
const auth = (e) => ({ 'x-versus-id': e.id, 'x-versus-key': e.key });

describe('Versus is off without its flag, and only with the arena', () => {
  it('every answer is a 404 while the build has no Versus', async () => {
    const d = deps({ on: false });
    assert.equal((await joinRoute(d, post('/api/versus/join', {}))).status, 404);
    assert.equal((await orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 100 }))).status, 404);
    assert.equal((await meRoute(d, page('/api/versus/me'))).status, 404);
  });
  it('the arena has its tabs only in a build with Versus, and the pages ask for the flag first', () => {
    const arena = readFileSync(new URL('../../components/agents/Arena.tsx', import.meta.url), 'utf8');
    assert.match(arena, /\{VERSUS_ON \? tabs : null\}/);
    const versusPage = readFileSync(new URL('../../components/agents/VersusPage.tsx', import.meta.url), 'utf8');
    assert.match(versusPage, /if \(!VERSUS_ON\) notFound\(\);/);
    const card = readFileSync(new URL('../../app/agents/arena/versus/card.png/route.ts', import.meta.url), 'utf8');
    assert.match(card, /if \(!VERSUS_ON\) return lost\(\);/);
  });
  it('a store only with Redis, or in memory off production', () => {
    assert.equal(versusStoreOf({}), null);
    assert.ok(versusStoreOf({ RXN_VERSUS_STORE: 'memory' }));
    assert.equal(versusStoreOf({ RXN_VERSUS_STORE: 'memory', VERCEL_ENV: 'production' }), null);
    assert.equal(versusStoreOf({ RXN_VERSUS_STORE: 'off', KV_REST_API_URL: 'https://x.upstash.io', KV_REST_API_TOKEN: 't' }), null);
  });
});

describe('joining a week', () => {
  it('one tap: an anonymous name and a key only this browser holds; the store keeps no wallet', async () => {
    const d = deps();
    const e = await joined(d);
    assert.match(e.id, /^[A-Za-z0-9_-]{16}$/);
    assert.match(e.key, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(e.week, WEEK.key);
    assert.equal(e.signed, false);
    assert.equal(e.wallet, null);
    assert.match(e.name, /^[A-Z][a-z]+ [A-Z][a-z]+ \d{2}$/);
    const kept = await d.store.entrant(WEEK.key, e.id);
    assert.notEqual(kept.keyHash, e.key, 'only the key’s hash is kept');
    assert.equal(kept.joinedAt, NOW);
  });
  it('a page of this site only, and a body it can read', async () => {
    const d = deps();
    assert.equal((await joinRoute(d, new Request(`${SITE}/api/versus/join`, { method: 'POST', body: '{}', headers: { 'sec-fetch-site': 'cross-site' } }))).status, 403);
    assert.equal((await joinRoute(d, post('/api/versus/join', { wallet: { address: 'nope' } }))).status, 400);
  });
  it('with a wallet: its signature of the words, one entry a week, the wallet shown only when chosen', async () => {
    const d = deps();
    const me = privateKeyToAccount(generatePrivateKey());
    const signedAt = signedAtOf(NOW);
    const address = me.address.toLowerCase();
    const words = versusMessageOf({ host: 'rxn.gg', address, week: WEEK.key, show: false, signedAt });
    assert.match(words, /join Versus, the week of 2026-11-16, on paper/);
    assert.match(words, /No transaction, no approval, no gas/);
    const signature = await me.signMessage({ message: words });
    const first = await joinRoute(d, post('/api/versus/join', { wallet: { address, show: false, signedAt, signature } }));
    assert.equal(first.status, 201);
    const e = await first.json();
    assert.equal(e.signed, true);
    assert.equal(e.wallet, null, 'hidden by default: the table shows an anonymous name');
    assert.equal(await d.store.byWallet(WEEK.key, walletHashOf(address, 'salt', WEEK.key)), e.id);
    assert.ok(!JSON.stringify(await everyoneOf(d.store, WEEK.key)).includes(address.slice(2)), 'the address itself is kept nowhere');
    // The same words again: one signature joins once.
    assert.equal((await joinRoute(d, post('/api/versus/join', { wallet: { address, show: false, signedAt, signature } }))).status, 409);
    // The same wallet later, showing itself: the same entrant, a new key — the old one no longer answers.
    const later = signedAtOf(NOW + 60_000);
    const again = await joinRoute({ ...d, now: NOW + 60_000 }, post('/api/versus/join', { wallet: { address, show: true, signedAt: later, signature: await me.signMessage({ message: versusMessageOf({ host: 'rxn.gg', address, week: WEEK.key, show: true, signedAt: later }) }) } }));
    assert.equal(again.status, 200);
    const e2 = await again.json();
    assert.equal(e2.id, e.id, 'one wallet, one entrant');
    assert.equal(e2.wallet, address);
    assert.equal(e2.name, shortWallet(address));
    assert.equal((await meRoute(d, page('/api/versus/me', { headers: auth(e) }))).status, 403, 'the first key is no longer its');
    assert.equal((await meRoute(d, page('/api/versus/me', { headers: auth(e2) }))).status, 200);
  });
  it('a signature of another wallet, an old one, or none, joins nothing', async () => {
    const d = deps();
    const me = privateKeyToAccount(generatePrivateKey());
    const other = privateKeyToAccount(generatePrivateKey());
    const address = me.address.toLowerCase();
    const signedAt = signedAtOf(NOW);
    const words = versusMessageOf({ host: 'rxn.gg', address, week: WEEK.key, show: false, signedAt });
    assert.equal((await joinRoute(d, post('/api/versus/join', { wallet: { address, show: false, signedAt, signature: await other.signMessage({ message: words }) } }))).status, 403);
    assert.equal((await joinRoute(d, post('/api/versus/join', { wallet: { address, show: true, signedAt, signature: await me.signMessage({ message: words }) } }))).status, 403, 'a switch turned on after signing is words the wallet never signed');
    const old = signedAtOf(NOW - 11 * 60_000);
    assert.equal((await joinRoute(d, post('/api/versus/join', { wallet: { address, show: false, signedAt: old, signature: await me.signMessage({ message: versusMessageOf({ host: 'rxn.gg', address, week: WEEK.key, show: false, signedAt: old }) }) } }))).status, 401);
    assert.equal((await joinRoute(d, post('/api/versus/join', { wallet: { address, show: false, signedAt } }))).status, 401);
    assert.equal((await everyoneOf(d.store, WEEK.key)).length, 0);
  });
});

describe('an order through the week’s mandate', () => {
  it('fills at the live mid with the slippage against it, and the entry holds it', async () => {
    const d = deps();
    const e = await joined(d);
    const res = await orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 500 }, auth(e)));
    assert.equal(res.status, 201);
    const { fill, live } = await res.json();
    assert.equal(fill.at, NOW, 'at the moment it reached the server');
    assert.ok(fill.price > mids.BTC);
    assert.equal(fill.size, 0.005);
    assert.equal(live.positions.length, 1);
    assert.deepEqual(await d.store.fills(WEEK.key, e.id), [fill]);
    const me = await (await meRoute(d, page('/api/versus/me', { headers: auth(e) }))).json();
    assert.equal(me.fills.length, 1);
    assert.equal(me.hour, 1, 'its orders this hour, by the server’s clock');
    assert.equal(me.live.positions[0].coin, 'BTC');
  });
  it('the mandate refuses: over 3×, a market not of the week, a ceiling the table says was met', async () => {
    const d = deps();
    const e = await joined(d);
    const over = await orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 3_500 }, auth(e)));
    assert.equal(over.status, 200, 'the mandate’s no is an answer, not a failure');
    assert.equal((await over.json()).refused, 'lever');
    assert.equal((await (await orderRoute(d, post('/api/versus/order', { coin: 'DOGE', side: 'buy', usd: 100 }, auth(e)))).json()).refused, 'market');
    const stopped = deps({ store: d.store, board: async () => boardOf([{ id: e.id, kind: 'person', name: 'x', signed: false, wallet: null, place: 1, run: { ended: 'CEILING', curve: [] } }], MON + 50 * H) });
    const refused = await orderRoute(stopped, post('/api/versus/order', { coin: 'SOL', side: 'buy', usd: 100 }, auth(e)));
    assert.equal((await refused.json()).refused, 'stopped');
    assert.deepEqual(await d.store.fills(WEEK.key, e.id), [], 'nothing refused is written');
  });
  it('no board, no fill: nothing could say whether a ceiling was met; a wrong key, no fill either', async () => {
    const d = deps({ board: async () => null });
    const e = await joined(d);
    assert.equal((await orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 100 }, auth(e)))).status, 503);
    assert.equal((await orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 100 }, { ...auth(e), 'x-versus-key': 'A'.repeat(43) }))).status, 403);
    assert.equal((await orderRoute({ ...d, mids: async () => { throw new Error('down'); } }, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 100 }, auth(e)))).status, 503);
  });
  it('one order of an entrant at a time', async () => {
    const d = deps();
    const e = await joined(d);
    const token = await d.store.lock(WEEK.key, e.id, 5_000);
    assert.ok(token);
    assert.equal((await orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 100 }, auth(e)))).status, 409);
    await d.store.unlock(WEEK.key, e.id, token);
    assert.equal((await orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 100 }, auth(e)))).status, 201);
  });
  it('an order as a page sends it, and nothing more', () => {
    assert.deepEqual(parseOrder({ coin: 'ETH', side: 'sell', usd: 120 }), { coin: 'ETH', side: 'sell', usd: 120 });
    assert.deepEqual(parseOrder({ coin: 'ETH', close: true }), { coin: 'ETH', close: true });
    for (const bad of [{ coin: 'ETH', side: 'sell', usd: 120, price: 1 }, { coin: 'ETH', side: 'hold', usd: 1 }, { coin: 'eth', side: 'buy', usd: 1 }, { coin: 'ETH', side: 'buy', usd: -1 }, { coin: 'ETH', close: true, at: 1 }, null]) assert.equal(parseOrder(bad), null, JSON.stringify(bad));
  });
});

describe('the week’s board: people and RXN’s agents on the same rules, beside just holding', () => {
  const data = weekData(MON);
  const hour = Math.floor(NOW / H) * H;
  const entrants = [
    { v: 1, id: 'aaaaaaaaaaaaaaaa', joinedAt: MON + 3 * H, keyHash: '0'.repeat(64), signed: false, wallet: null },
    { v: 1, id: 'bbbbbbbbbbbbbbbb', joinedAt: MON + 5 * H, keyHash: '0'.repeat(64), signed: true, wallet: null },
    { v: 1, id: 'cccccccccccccccc', joinedAt: MON + 6 * H, keyHash: '0'.repeat(64), signed: true, wallet: '0x000000000000000000000000000000000000dead' },
  ];
  const fill = (at, coin, side, size) => {
    const price = openAt(data, coin, at);
    return { at, coin, side, size, price, fee: price * size * VERSUS.takerRate };
  };
  const fills = {
    aaaaaaaaaaaaaaaa: [fill(MON + 4 * H, 'BTC', 'buy', 0.02), fill(MON + 30 * H, 'BTC', 'sell', 0.02)],
    bbbbbbbbbbbbbbbb: [fill(MON + 6 * H, 'SOL', 'sell', 10), fill(MON + 40 * H, 'SOL', 'buy', 10)],
  };
  const counted = countWeek(WEEK, hour, data, entrants, fills);
  it('every agent of RXN’s replayed on the week’s mandate, every person who traded, one who has not — waiting', () => {
    const agents = counted.board.rows.filter((r) => r.kind === 'agent');
    assert.deepEqual(agents.map((r) => r.id).sort(), DEMO_AGENTS.map((a) => a.id).sort());
    for (const r of agents) assert.equal(r.run.from, WEEK.from, 'Monday 00:00');
    assert.deepEqual(counted.board.rows.filter((r) => r.kind === 'person').map((r) => r.id).sort(), ['aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb']);
    assert.equal(counted.board.waiting, 1);
    assert.equal(counted.board.entrants, 3);
    assert.ok(counted.board.rows.every((r) => r.run.curve.length <= 48), 'curves thinned for the page');
    assert.equal(counted.board.at, hour);
  });
  it('a person from the moment they joined; a wallet only when shown; an anonymous name otherwise', () => {
    const a = counted.board.rows.find((r) => r.id === 'aaaaaaaaaaaaaaaa');
    assert.equal(a.run.from, MON + 3 * H);
    assert.equal(a.run.trades, 1);
    assert.equal(a.wallet, null);
    assert.equal(a.name, entrantName(entrants[0]));
    assert.equal(entrantName(entrants[2]), '0x0000…dead');
  });
  it('just holding the week’s three markets, and the best and worst trade of everyone’s', () => {
    assert.ok(counted.board.hold);
    assert.ok(counted.best && counted.worst);
    assert.ok(counted.best.trade.netUsd >= counted.worst.trade.netUsd);
    const all = [...counted.board.rows];
    assert.ok(all.some((r) => r.id === counted.best.id));
  });
  it('the reader: one board an hour, its picks’ replays made once and kept with them', async () => {
    const store = memoryVersusStore();
    await store.join(WEEK.key, entrants[0], null, WEEK.to);
    await store.setFills(WEEK.key, entrants[0].id, fills.aaaaaaaaaaaaaaaa, WEEK.to);
    const counted = { reads: 0 };
    let made = 0;
    const read = venueOf(data, counted);
    const board = versusReader({ read, store: () => store, replays: () => ({ network: 'mainnet', keep: async (view) => (assert.ok(parseReplayView(view)), assert.ok(view.demo), (made += 1), `replay${String(made).padStart(10, '0')}`) }) });
    const first = await board(WEEK, NOW);
    assert.ok(first);
    const n = counted.reads;
    assert.equal(await board(WEEK, NOW + 60_000), first, 'the same hour: the same board, no read');
    assert.equal(counted.reads, n);
    assert.ok(first.best?.replay, 'the best trade has its replay');
    const kept = made;
    const next = await board(WEEK, NOW + H);
    assert.notEqual(next, first);
    assert.equal(next.best.replay, first.best.replay, 'the same trade, the same link');
    assert.equal(made, kept, 'no replay made again');
    assert.equal(weekReads().length, new Set(weekReads().map((r) => `${r.coin}|${r.frame}`)).size);
    const week = await readWeek(read, WEEK, NOW);
    assert.ok(week.bars.get('BTC|1h').length > 0);
  });
});

describe('the page says', () => {
  const board = { week: WEEK, at: MON + 57 * H, over: false, rows: [{ id: 'trend-rider', kind: 'agent', name: 'Trend Rider', signed: false, wallet: null, run: { orders: 2, returnBps: 120, ended: null } }], waiting: 0, entrants: 2, hold: { netUsd: -5, returnBps: -50, drawdownBps: 80, score: null, curve: [] }, best: null, worst: null };
  it('the table, why there is none, and when an older board stands in', () => {
    assert.equal(versusPageOf(WEEK, null, NOW).table, 'unread');
    assert.equal(versusPageOf(WEEK, null, MON + 10 * 60_000).table, 'starts', 'before Monday’s first close');
    const p = versusPageOf(WEEK, board, NOW);
    assert.equal(p.table, 'table');
    assert.equal(p.stale, true);
    assert.equal(p.day, 3);
    assert.equal(p.current, true);
    assert.deepEqual(p.mandate, { budgetUsd: 1_000, markets: ['BTC', 'ETH', 'SOL'], maxLeverage: 3, lossUsd: 100, ceilingUsd: 150 });
    assert.deepEqual(p.post, { leader: 'Trend Rider', returnBps: 120, holdBps: -50 });
    assert.equal(p.trades, 'none');
  });
  it('a week asked for: this one, or one of the last eight — never one to come', () => {
    assert.equal(weekAsked(null, NOW).key, WEEK.key);
    assert.equal(weekAsked('2026-11-09', NOW).key, '2026-11-09');
    assert.equal(weekAsked('2026-11-23', NOW).key, WEEK.key);
    assert.equal(weekAsked('2026-09-07', NOW).key, WEEK.key, 'older than the store keeps');
    assert.equal(weekAsked('2026-11-10', NOW).key, WEEK.key, 'not a Monday');
    assert.equal(weekPathOf(WEEK, NOW), VERSUS_PATH);
    assert.equal(weekPathOf(weekOf(MON - DAY), NOW), `${VERSUS_PATH}?week=2026-11-09`);
    assert.equal(cardPathOf(WEEK), '/agents/arena/versus/card.png?week=2026-11-16');
    assert.equal(VERSUS_PATH, '/agents/arena/versus');
    assert.match(xLinkOf('https://rxn.gg/x', 'a b'), /^https:\/\/x\.com\/intent\/tweet\?text=a%20b&url=https%3A%2F%2Frxn\.gg%2Fx$/);
    assert.match(telegramLinkOf('https://rxn.gg/x', 'a'), /^https:\/\/t\.me\/share\/url\?url=/);
  });
});

describe('the store', () => {
  it('reads back only what it wrote whole', () => {
    assert.equal(parseEntrant({ v: 1, id: 'aaaaaaaaaaaaaaaa', joinedAt: 1, keyHash: '0'.repeat(64), signed: false, wallet: '0x' + '1'.repeat(40) }), null, 'a wallet only with its signature');
    assert.equal(parseFills([{ at: 1, coin: 'BTC', side: 'buy', size: 0, price: 1, fee: 0 }]), null);
    assert.deepEqual(parseFills('[]'), []);
  });
  it('the browser keeps its entries, checked', () => {
    assert.deepEqual(entriesOf('[{"week":"2026-11-16","id":"aaaaaaaaaaaaaaaa","key":"x"}]'), []);
    assert.equal(entriesOf('nope').length, 0);
    assert.equal(errorOf(429, null), 'busy');
    assert.equal(errorOf(422, { error: 'lever' }), 'lever');
    assert.equal(errorOf(500, { error: 'anything' }), 'down');
  });
  it('on Redis: a wallet joins once, fills read back whole, the lock holds', { skip: !HAS_REDIS && 'no redis-server here' }, async () => {
    const redis = await realRedis();
    try {
      const store = redisVersusStore(redis.call, 'test:versus:');
      const e = { v: 1, id: 'aaaaaaaaaaaaaaaa', joinedAt: NOW, keyHash: '1'.repeat(64), signed: true, wallet: null };
      assert.equal(await store.join(WEEK.key, e, 'h1', WEEK.to + 60 * DAY), true);
      assert.equal(await store.join(WEEK.key, { ...e, id: 'bbbbbbbbbbbbbbbb' }, 'h1', WEEK.to + 60 * DAY), false, 'one wallet, one entrant');
      assert.equal(await store.byWallet(WEEK.key, 'h1'), e.id);
      assert.deepEqual(await everyoneOf(store, WEEK.key), [e]);
      assert.deepEqual(await store.changed(WEEK.key, 0), [{ id: e.id, seq: 1 }], 'the wallet that lost wrote nothing');
      const f = [{ at: NOW, coin: 'BTC', side: 'buy', size: 0.01, price: 100_030, fee: 0.65 }];
      await store.setFills(WEEK.key, e.id, f, WEEK.to + 60 * DAY);
      assert.deepEqual(await store.fills(WEEK.key, e.id), f);
      assert.deepEqual(await store.changed(WEEK.key, 1), [{ id: e.id, seq: 2 }], 'a write is a move of its entrant');
      assert.deepEqual(await store.records(WEEK.key, [e.id, 'cccccccccccccccc']), [{ id: e.id, entrant: e, fills: f }, { id: 'cccccccccccccccc', entrant: null, fills: [] }]);
      const token = await store.lock(WEEK.key, e.id, 5_000);
      assert.ok(token);
      assert.equal(await store.lock(WEEK.key, e.id, 5_000), null);
      await store.unlock(WEEK.key, e.id, token);
      assert.ok(await store.lock(WEEK.key, e.id, 5_000));
      await store.setPick(WEEK.key, 'best', { key: 'k', replay: 'abcdefghijklmnop' }, WEEK.to + 60 * DAY);
      assert.deepEqual(await store.picks(WEEK.key), { best: { key: 'k', replay: 'abcdefghijklmnop' } });
      for (const name of ['wallet', `e:${e.id}`, `f:${e.id}`, 'n', 'moved', 'pick']) assert.ok(Number(await redis.call(['TTL', `test:versus:w:2026-11-16:${name}`])) > 0, `${name}: a week is kept for a while, not for good`);
    } finally {
      redis.stop();
    }
  });
});

describe('a Demo trade’s replay says it is paper', () => {
  const view = {
    v: 1, network: 'mainnet', coin: 'SOL', side: 'long', end: 'close', openedAt: MON, closedAt: MON + 5 * H, interval: '1h', grain: H,
    candles: Array.from({ length: 8 }, (_, i) => [MON - H + i * H, 100, 101, 99, 100.5]), open: 1, close: 6, marks: [], levels: [], entry: 100, exit: 101, stop: null, target: null, levelsKnown: true,
    pct: { net: 0.9, price: 1, fees: -0.1, funding: 0 }, usd: { net: 9, price: 10, fees: -1, funding: 0 }, frames: Array(8).fill(0.5), framesUsd: Array(8).fill(5), address: null, proof: null,
  };
  it('a record with the mark reads back; a mark with a wallet or transactions never does', () => {
    assert.equal(parseReplayView({ ...view, demo: 'person' }).demo, 'person');
    assert.equal(parseReplayView({ ...view, demo: 'agent' }).demo, 'agent');
    assert.equal(parseReplayView(view).demo, undefined, 'a real trade, as before');
    assert.equal(parseReplayView({ ...view, demo: 'bot' }), null);
    assert.equal(parseReplayView({ ...view, demo: 'person', address: '0x' + '1'.repeat(40) }), null);
  });
  it('its page: «Demo replay», paper in its source line, no wallet line; an agent’s says no stop it cannot draw', () => {
    const record = { v: 1, replay: { ...view, demo: 'person' }, keyHash: '0'.repeat(64), day: '2026-11-16' };
    const html = replayPage('abcdefghijklmnop', record, SITE, 'en');
    const t = langOf('en').t;
    assert.ok(html.includes(t('page.demoKicker')));
    assert.ok(html.includes(t('page.demoPerson', { interval: '1h' })));
    assert.ok(!html.includes(t('page.hidden')));
    assert.ok(!html.includes('Watch a real'));
    const agent = replayPage('abcdefghijklmnop', { ...record, replay: { ...view, demo: 'agent' } }, SITE, 'en');
    assert.ok(agent.includes(t('page.demoAgent', { interval: '1h' })));
    assert.ok(!agent.includes(`<dt><i class="stop"></i>${t('page.stop')}</dt>`));
    const real = replayPage('abcdefghijklmnop', { ...record, replay: view }, SITE, 'en');
    assert.ok(real.includes(t('page.kicker')) && !real.includes(t('page.demoKicker')), 'a real trade’s page is as it was');
  });
});
