import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { weekOf, VERSUS } from '../../engine/versus.ts';
import { DEMO_AGENTS } from '../agents/demo-agents.ts';
import { HAS_REDIS, realRedis } from '../agents/test-redis.mjs';
import * as board from './board.ts';
import * as page from './page.ts';
import * as serve from './serve.ts';
import * as store from './store.ts';
import { openAt, venueOf, weekData } from './test-venue.mjs';

/**
 * Versus with a thousand entrants: each entrant's fills under its own key, a board built from what changed since
 * it last read, a page of the top hundred and one's own row — and joins no crowd of addresses can pour in within minutes.
 */

const H = 3_600_000;
const DAY = 24 * H;
const MIN = 60_000;
const MON = Date.UTC(2026, 10, 16);
const WEEK = weekOf(MON);
const NOW = MON + 2 * DAY + 10 * H + 17 * MIN;
const SITE = 'https://rxn.gg';
const mids = { BTC: 100_000, ETH: 3_000, SOL: 150 };

const post = (path, body, headers = {}) => new Request(`${SITE}${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...headers } });
const emptyBoard = async () => ({ week: WEEK, at: Math.floor(NOW / H) * H, over: false, rows: [], ranked: 0, everyone: new Map(), waiting: 0, entrants: 0, hold: null, best: null, worst: null });
/** Words signed by whoever they name: a join's signature checked as far as these tests need it. */
const named = async (message) => message.match(/Wallet: (0x[0-9a-f]{40})/)?.[1] ?? null;
/** No prize this week: nothing asks Hyperliquid for a wallet's age, and no past board is read. */
const NO_PRIZE = { prize: () => null, walletAge: async () => assert.fail('no wallet is read without a prize'), boardAt: async () => assert.fail('no past board without a prize') };
const deps = (over = {}) => ({ on: true, store: store.memoryVersusStore(), board: emptyBoard, mids: async () => mids, now: NOW, onVercel: true, salt: 's'.repeat(40), recover: named, ...NO_PRIZE, ...over });
const from = (ip) => ({ 'x-real-ip': ip });
const addressOf = (i) => `0x${(i + 1).toString(16).padStart(40, '0')}`;
const SIG = `0x${'1'.repeat(130)}`;
const walletBody = (i, now) => ({ wallet: { address: addressOf(i), show: false, signedAt: new Date(now).toISOString(), signature: SIG } });
const said = async (res) => (res.status === 201 || res.status === 200 ? 'in' : (await res.json()).error);

describe('a week of a thousand entrants: each one’s fills apart, the board from what changed', () => {
  const data = weekData(MON);
  const fillAt = (at, coin, side, size) => {
    const price = openAt(data, coin, at);
    return { at, coin, side, size, price, fee: price * size * VERSUS.takerRate };
  };
  const entrantOf = (i, joinedAt) => ({ v: 1, id: `e${String(i).padStart(15, '0')}`, joinedAt, keyHash: '0'.repeat(64), signed: false, wallet: null });

  it('a thousand entrants a week at most, a hundred rows on the page', () => {
    assert.equal(serve.LIMITS.join.week, 1_000);
    assert.equal(board.TOP_ROWS, 100);
  });

  it('the board reads only the entrants that joined or traded since it last read', async () => {
    const kept = store.memoryVersusStore();
    const read = [];
    const counting = { ...kept, records: async (week, ids) => (read.push(...ids), kept.records(week, ids)) };
    const people = Array.from({ length: 60 }, (_, i) => entrantOf(i, MON + H));
    for (const [i, e] of people.entries()) {
      await kept.join(WEEK.key, e, null, WEEK.to);
      await kept.setFills(WEEK.key, e.id, [fillAt(MON + 2 * H + i * MIN, 'BTC', 'buy', 0.001 * (i + 1)), fillAt(MON + 20 * H, 'BTC', 'sell', 0.001 * (i + 1))], WEEK.to);
    }
    const reader = board.versusReader({ read: venueOf(data), store: () => counting, replays: () => null });
    const first = await reader(WEEK, NOW);
    assert.ok(first);
    assert.equal(new Set(read).size, 60, 'a server that never read the week reads it once');
    read.length = 0;
    const one = people[7];
    await kept.setFills(WEEK.key, one.id, [...(await kept.fills(WEEK.key, one.id)), fillAt(NOW, 'ETH', 'buy', 0.1)], WEEK.to);
    const late = entrantOf(99, NOW + MIN);
    await kept.join(WEEK.key, late, null, WEEK.to);
    const next = await reader(WEEK, NOW + H);
    assert.notEqual(next, first);
    assert.deepEqual(read.sort(), [one.id, late.id].sort(), 'the next hour: only the one who traded and the one who joined');
    assert.equal(next.entrants, 61);
    assert.equal(board.rowOf(next, one.id).run.orders, 3, 'its new fill counts');
    read.length = 0;
    await reader(WEEK, NOW + 2 * H);
    assert.deepEqual(read, [], 'nothing changed: nothing read');
  });

  it('a board carried from hour to hour is the board a server counts afresh', async () => {
    const kept = store.memoryVersusStore();
    for (let i = 0; i < 40; i += 1) {
      const e = entrantOf(i, MON + H + i * MIN);
      await kept.join(WEEK.key, e, null, WEEK.to);
      const coin = ['BTC', 'ETH', 'SOL'][i % 3];
      const size = (i % 4 === 0 ? 2_900 : 300) / openAt(data, coin, MON + 2 * H);
      // Some trade and close, some still hold, some lose to the loss limit in Wednesday's dip.
      const own = [i % 4 === 0 ? fillAt(MON + 2 * DAY + i * MIN, coin, 'buy', size) : fillAt(MON + 2 * H + i * MIN, coin, i % 2 ? 'buy' : 'sell', size)];
      if (i % 4 === 1) own.push(fillAt(MON + 20 * H, coin, i % 2 ? 'sell' : 'buy', size));
      await kept.setFills(WEEK.key, e.id, own, WEEK.to);
    }
    const warm = board.versusReader({ read: venueOf(data), store: () => kept, replays: () => null });
    await warm(WEEK, NOW);
    await warm(WEEK, NOW + H);
    const moved = entrantOf(5, MON + H + 5 * MIN);
    await kept.setFills(WEEK.key, moved.id, [...(await kept.fills(WEEK.key, moved.id)), fillAt(NOW + H + MIN, 'BTC', 'buy', 0.002)], WEEK.to);
    const thursday = MON + 3 * DAY + 4 * H;
    await warm(WEEK, thursday - H);
    const carried = await warm(WEEK, thursday);
    const fresh = await board.versusReader({ read: venueOf(data), store: () => kept, replays: () => null })(WEEK, thursday);
    assert.ok(carried.rows.some((r) => r.run.ended) && carried.rows.some((r) => r.kind === 'person' && r.run.held > 0), 'stopped and holding rows among them');
    assert.deepEqual(carried.rows, fresh.rows);
    assert.deepEqual([...carried.everyone.entries()], [...fresh.everyone.entries()]);
    assert.deepEqual([carried.best, carried.worst, carried.waiting, carried.entrants], [fresh.best, fresh.worst, fresh.waiting, fresh.entrants]);
  });

  it('the page shows the top hundred and RXN’s agents; every entrant keeps its own row and place', async () => {
    const people = Array.from({ length: 150 }, (_, i) => entrantOf(i, MON + H));
    const fills = Object.fromEntries(people.map((e, i) => [e.id, [fillAt(MON + 2 * H, 'SOL', 'buy', 1 + i / 10), fillAt(MON + 30 * H, 'SOL', 'sell', 1 + i / 10)]]));
    const counted = board.countWeek(WEEK, Math.floor(NOW / H) * H, data, people, fills);
    const b = { ...counted.board, best: null, worst: null };
    const ranked = 150 + DEMO_AGENTS.length;
    assert.equal(b.ranked, ranked);
    assert.equal(b.everyone.size, ranked, 'a place for everyone on the table');
    const top = b.rows.filter((r) => r.place <= board.TOP_ROWS);
    assert.equal(top.length, board.TOP_ROWS);
    assert.ok(b.rows.every((r) => r.place <= board.TOP_ROWS || r.kind === 'agent'), 'below the hundred, only RXN’s agents');
    assert.ok(DEMO_AGENTS.every((a) => b.rows.some((r) => r.id === a.id)), 'every agent shown, wherever it stands');
    assert.deepEqual(b.rows.map((r) => r.place), [...b.rows.map((r) => r.place)].sort((x, y) => x - y));
    const last = [...b.everyone.values()].filter((r) => r.kind === 'person').sort((x, y) => y.place - x.place)[0];
    assert.ok(last.place > board.TOP_ROWS && !b.rows.some((r) => r.id === last.id), 'not on the page');
    assert.equal(board.rowOf(b, last.id).place, last.place);
    assert.equal(board.rowOf(b, last.id).run.curve.length, 0, 'a row off the page keeps no curve');
    const p = page.versusPageOf(WEEK, b, NOW);
    assert.equal(p.ranked, ranked);
    assert.ok(p.rows.length <= board.TOP_ROWS + DEMO_AGENTS.length);
    // Its own row through `/api/versus/me`: its place among everyone, though the page does not list it.
    const d = deps({ onVercel: false, board: async () => b });
    const key = serve.newEntrantKey();
    await d.store.join(WEEK.key, { ...people.find((e) => e.id === last.id), keyHash: createHash('sha256').update(key).digest('hex') }, null, WEEK.to);
    const me = await (await serve.meRoute(d, new Request(`${SITE}/api/versus/me`, { headers: { 'x-versus-id': last.id, 'x-versus-key': key } }))).json();
    assert.deepEqual([me.row.place, me.row.of], [last.place, ranked]);
    assert.equal(me.row.run.trades, 1);
  });

  it('on Redis: no hash of the week read whole; an order reads and writes its own entrant’s keys only', { skip: !HAS_REDIS && 'no redis-server here' }, async () => {
    const redis = await realRedis();
    try {
      const sent = [];
      const call = (cmd) => (sent.push(cmd), redis.call(cmd));
      const s = store.redisVersusStore(call, 'test:versus:');
      const d = deps({ onVercel: false, store: s });
      const ids = [];
      for (let i = 0; i < 3; i += 1) {
        const r = await serve.joinRoute({ ...d, now: NOW + i }, post('/api/versus/join', {}));
        ids.push(await r.json());
      }
      sent.length = 0;
      const res = await serve.orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 200 }, { 'x-versus-id': ids[0].id, 'x-versus-key': ids[0].key }));
      assert.equal(res.status, 201);
      const keys = sent.flatMap((cmd) => cmd.filter((a) => typeof a === 'string' && a.startsWith('test:versus:w:')));
      assert.ok(keys.length > 0);
      for (const other of ids.slice(1)) assert.ok(!keys.some((k) => k.includes(other.id)), 'nobody else’s key');
      assert.ok(!sent.some((cmd) => cmd[0] === 'HGETALL' || cmd[0] === 'HVALS'), 'no hash read whole');
      const reader = board.versusReader({ read: venueOf(data), store: () => s, replays: () => null });
      sent.length = 0;
      assert.ok(await reader(WEEK, NOW));
      assert.ok(!sent.some((cmd) => cmd[0] === 'HGETALL' || cmd[0] === 'HVALS'), 'the board pages through what changed');
      assert.equal(Number(await redis.call(['EXISTS', 'test:versus:w:2026-11-16:fills'])), 0, 'no hash of every fill');
    } finally {
      redis.stop();
    }
  });
});

describe('joins: a caller a week, an IPv6 network by its /48, and no crowd of anonymous joins within minutes', () => {
  it('an IPv6 address is its /48 written in full; an IPv4 one inside IPv6 is that IPv4', () => {
    const c = (ip) => serve.callerOf(ip, 'salt');
    assert.equal(c('2001:db8::1'), c('2001:0DB8:0000:0000:ffff::2'), 'the same /48, written short or in full');
    assert.equal(c('2001:db8::1'), c('2001:db8:0:beef:1:2:3:4'), 'every /64 of a /48 is one caller');
    assert.notEqual(c('2001:db8::1'), c('2001:db8:1::1'), 'the next /48 is another');
    assert.equal(c('::ffff:203.0.113.9'), c('203.0.113.9'));
    assert.equal(c('fe80::1%eth0'), c('fe80::2'));
    assert.notEqual(c('203.0.113.9'), c('203.0.113.10'));
  });

  it('one caller joins at most twenty times a week, however it spreads them over the days', async () => {
    assert.equal(serve.LIMITS.join.callerWeek, 20);
    const d = deps();
    let joinedN = 0;
    for (let day = 0; day < 3; day += 1) {
      for (let i = 0; i < 10; i += 1) {
        const r = await serve.joinRoute({ ...d, now: MON + day * DAY + 12 * H + i * 3 * MIN }, post('/api/versus/join', {}, from('203.0.113.7')));
        if (r.status === 201) joinedN += 1;
        else assert.equal((await r.json()).error, 'busy');
      }
    }
    assert.equal(joinedN, 20);
  });

  it('anonymous joins from many addresses: forty in ten minutes, the rest asked to wait or bring a wallet', async () => {
    assert.equal(serve.LIMITS.join.anonPace, 40);
    const d = deps();
    const answers = [];
    for (let i = 0; i < 60; i += 1) answers.push(await said(await serve.joinRoute({ ...d, now: NOW + i * 5_000 }, post('/api/versus/join', {}, from(`198.51.100.${i}`)))));
    assert.equal(answers.filter((a) => a === 'in').length, 40);
    assert.ok(answers.slice(40).every((a) => a === 'crowded'), answers.slice(40).join());
    assert.equal(await said(await serve.joinRoute({ ...d, now: NOW + 300_000 }, post('/api/versus/join', walletBody(0, NOW + 300_000), from('192.0.2.1')))), 'in', 'a wallet still joins');
    assert.equal(await said(await serve.joinRoute({ ...d, now: NOW + 11 * MIN }, post('/api/versus/join', {}, from('192.0.2.2')))), 'in', 'ten minutes on, anonymous joins go on');
  });

  it('anonymous entrants take at most 700 of the week’s thousand: the rest of the week is for wallets', async () => {
    assert.equal(serve.LIMITS.join.anonWeek, 700);
    const d = deps();
    let t = MON + H;
    const step = Math.ceil((10 * MIN) / serve.LIMITS.join.anonPace) + 1;
    const ip = (i) => `10.${(i >> 8) & 255}.${i & 255}.1`;
    for (let i = 0; i < 700; i += 1, t += step) assert.equal(await said(await serve.joinRoute({ ...d, now: t }, post('/api/versus/join', {}, from(ip(i))))), 'in', `anonymous ${i}`);
    assert.equal(await said(await serve.joinRoute({ ...d, now: (t += step) }, post('/api/versus/join', {}, from(ip(700))))), 'walletOnly');
    for (let i = 0; i < 300; i += 1, t += step) assert.equal(await said(await serve.joinRoute({ ...d, now: t }, post('/api/versus/join', walletBody(i, t), from(ip(1_000 + i))))), 'in', `wallet ${i}`);
    assert.equal(await said(await serve.joinRoute({ ...d, now: (t += step) }, post('/api/versus/join', walletBody(300, t), from(ip(1_400))))), 'full');
    assert.ok(t < WEEK.to);
  });
});
