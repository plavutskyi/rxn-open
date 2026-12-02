import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import { PRIZE } from '../../engine/versus-prize.ts';
import { weekOf } from '../../engine/versus.ts';
import { HAS_REDIS, realRedis } from '../agents/test-redis.mjs';
import { recoverSigner } from '../partners/recover.ts';
import { countWeek } from './board.ts';
import { versusPageOf } from './page.ts';
import { closeOf, noteIn, parseClaim, parseClose, parsePaid, parsePrizes, prizeOf, prizeViewOf, readWalletAge, standingOf } from './prize.ts';
import { claimRoute, joinRoute, keptClose, meRoute, walletHashOf } from './serve.ts';
import { signedAtOf, versusClaimMessageOf, versusMessageOf } from './sign.ts';
import { memoryVersusStore, parseEntrant, redisVersusStore } from './store.ts';
import { venueOf, weekData } from './test-venue.mjs';

/**
 * A week's prize in Versus: the operator's setting, a wallet's age read from Hyperliquid, the table at the close
 * kept once, the winner's claim by the wallet's signature, where an entrant stands for it, the page's words of it, and
 * its records on Redis. The desk's «Mark as paid» is tested with the desk itself. Nothing here pays.
 */

const H = 3_600_000;
const DAY = 24 * H;
const MON = Date.UTC(2026, 10, 16);
const WEEK = weekOf(MON);
const CLOSE = Date.UTC(2026, 10, 20, 12);
const SITE = 'https://rxn.gg';
const SETTING = JSON.stringify([{ week: WEEK.key, usdc: [20], close: '2026-11-20T12:00:00Z', note: { en: 'Part of the thread contest.', uk: 'Частина конкурсу тредів.' } }]);
const ENV = { RXN_VERSUS_PRIZE: SETTING };

const page = (path, init = {}) => new Request(`${SITE}${path}`, { ...init, headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...(init.headers ?? {}) } });
const post = (path, body, headers = {}) => page(path, { method: 'POST', body: JSON.stringify(body), headers });
const OLD = { v: 'old', first: Date.UTC(2026, 5, 1), at: MON };

/** A row of the table as the board writes it. */
const rowOf = (id, place, over = {}) => ({ id, kind: over.kind ?? 'person', name: over.name ?? `Name ${id.slice(0, 4)}`, signed: over.signed ?? true, wallet: null, place, beat: over.beat ?? false, age: over.age ?? null, wait: null, run: { returnBps: 100 - place, netUsd: 10 - place, score: 1 / place, ended: null, orders: 2, curve: [] } });
const boardOf = (rows, at = CLOSE) => ({ week: WEEK, at, over: false, rows, ranked: rows.length, everyone: new Map(rows.map((r) => [r.id, r])), waiting: 0, entrants: rows.length, hold: null, best: null, worst: null });

function deps(over = {}) {
  return {
    on: true,
    store: memoryVersusStore(),
    board: async () => null,
    mids: async () => ({ BTC: 100_000, ETH: 3_000, SOL: 150 }),
    now: MON + DAY,
    onVercel: false,
    salt: 'salt',
    recover: recoverSigner,
    prize: (week) => prizeOf(week, ENV),
    walletAge: async () => OLD,
    boardAt: async () => assert.fail('no close read in this test'),
    ...over,
  };
}

/** Joins the week with a new wallet: its signature of the join's words. */
async function joinWith(d, account, now = d.now) {
  const address = account.address.toLowerCase();
  const signedAt = signedAtOf(now);
  const signature = await account.signMessage({ message: versusMessageOf({ host: 'rxn.gg', address, week: WEEK.key, show: false, signedAt }) });
  const res = await joinRoute({ ...d, now }, post('/api/versus/join', { wallet: { address, show: false, signedAt, signature } }));
  return { status: res.status, body: await res.json() };
}

/** A claim of the week's prize: the wallet's signature of the claim's words. */
async function claimWith(d, account, now = d.now, week = WEEK.key) {
  const address = account.address.toLowerCase();
  const signedAt = signedAtOf(now);
  const signature = await account.signMessage({ message: versusClaimMessageOf({ host: 'rxn.gg', address, week, signedAt }) });
  const res = await claimRoute({ ...d, now }, post('/api/versus/claim', { week, address, signedAt, signature }));
  return { status: res.status, body: await res.json() };
}

describe('the setting: RXN_VERSUS_PRIZE', () => {
  it('none set — no prize, nothing refused', () => {
    assert.deepEqual(parsePrizes(undefined), { weeks: [], problem: null });
    assert.deepEqual(parsePrizes('  '), { weeks: [], problem: null });
    assert.equal(prizeOf(WEEK.key, {}), null);
  });
  it('a week, its places in USDC, its close and the operator’s line; one place may be a number, the close the week’s end', () => {
    const { weeks, problem } = parsePrizes(SETTING);
    assert.equal(problem, null);
    assert.deepEqual(weeks, [{ week: '2026-11-16', usdc: [20], close: CLOSE, note: { en: 'Part of the thread contest.', uk: 'Частина конкурсу тредів.' } }]);
    const one = parsePrizes(JSON.stringify({ week: '2026-11-23', usdc: 12.5 })).weeks[0];
    assert.deepEqual(one, { week: '2026-11-23', usdc: [12.5], close: weekOf(Date.UTC(2026, 10, 23)).to, note: null });
    assert.deepEqual(parsePrizes(JSON.stringify({ week: '2026-11-23', usdc: [25, 15, 10], note: 'One line.' })).weeks[0].note, { en: 'One line.' });
    assert.equal(noteIn(weeks[0], 'uk'), 'Частина конкурсу тредів.');
    assert.equal(noteIn(weeks[0], 'ja'), 'Part of the thread contest.', 'English stands in for a language the line lacks');
    assert.equal(noteIn({ note: null }, 'en'), null);
  });
  it('anything wrong refuses the whole setting, with why: never half a prize on the page', () => {
    const problem = (v) => parsePrizes(typeof v === 'string' ? v : JSON.stringify(v)).problem;
    assert.match(problem('{not json'), /not JSON/);
    assert.match(problem({ week: '2026-11-17', usdc: 20 }), /Monday/);
    assert.match(problem({ week: '2026-11-16', usdc: 0 }), /usdc/);
    assert.match(problem({ week: '2026-11-16', usdc: 20.005 }), /usdc/, 'two places after the point at most');
    assert.match(problem({ week: '2026-11-16', usdc: PRIZE.maxUsdc + 1 }), /usdc/);
    assert.match(problem({ week: '2026-11-16', usdc: Array(PRIZE.places + 1).fill(1) }), /usdc/);
    assert.match(problem({ week: '2026-11-16', usdc: 20, close: '2026-11-20T12:30:00Z' }), /whole hour/);
    assert.match(problem({ week: '2026-11-16', usdc: 20, close: '2026-11-24T12:00:00Z' }), /no later than/);
    assert.match(problem({ week: '2026-11-16', usdc: 20, close: '2026-11-16T00:00:00Z' }), /after Monday/);
    assert.match(problem({ week: '2026-11-16', usdc: 20, prize: 1 }), /unknown field/);
    assert.match(problem({ week: '2026-11-16', usdc: 20, note: { uk: 'Лише українською.' } }), /note/, '«en» among them');
    assert.match(problem({ week: '2026-11-16', usdc: 20, note: '<b>bold</b>' }), /note/, 'no markup');
    assert.match(problem([{ week: '2026-11-16', usdc: 20 }, { week: '2026-11-16', usdc: 30 }]), /twice/);
    assert.equal(prizeOf('2026-11-16', { RXN_VERSUS_PRIZE: '[{"week":"2026-11-16","usdc":20},{"week":"x","usdc":1}]' }), null, 'one bad week, no week at all');
  });
});

describe('a wallet’s age on Hyperliquid', () => {
  const CUTOFF = Date.UTC(2026, 10, 2);
  /** Hyperliquid's `userFillsByTime` on these fills, 2 000 an answer, oldest first; every ask kept. */
  const venue = (fills, asked = []) => async (body) => {
    asked.push(body);
    assert.equal(body.type, 'userFillsByTime');
    return fills.filter((f) => f.time >= body.startTime && f.time <= body.endTime).sort((a, b) => a.time - b.time).slice(0, 2_000);
  };
  const trade = (time) => ({ time, coin: 'BTC', dir: 'Open Long', px: '1', sz: '1' });
  const dust = (time) => ({ time, coin: '@6', dir: 'Spot Dust Conversion', px: '1', sz: '1' });
  it('a trade before the cutoff: old — one ask, from the beginning to the cutoff, every fill apart', async () => {
    const asked = [];
    const age = await readWalletAge(venue([trade(Date.UTC(2026, 3, 1)), trade(Date.UTC(2026, 10, 10))], asked), '0xAbC0000000000000000000000000000000000001', CUTOFF, MON);
    assert.deepEqual(age, { v: 'old', first: Date.UTC(2026, 3, 1), at: MON });
    assert.deepEqual(asked, [{ type: 'userFillsByTime', user: '0xabc0000000000000000000000000000000000001', startTime: 0, endTime: CUTOFF - 1, aggregateByTime: false }]);
  });
  it('the venue’s conversions of dust are not a trade: a wallet with only those before the cutoff is new', async () => {
    const age = await readWalletAge(venue([dust(Date.UTC(2025, 0, 1)), trade(Date.UTC(2026, 10, 10))]), '0x0000000000000000000000000000000000000002', CUTOFF, MON);
    assert.deepEqual(age, { v: 'new', first: Date.UTC(2026, 10, 10), at: MON });
  });
  it('no trade at all: none; as many fills since as the venue serves: unknown', async () => {
    assert.equal((await readWalletAge(venue([]), '0x0000000000000000000000000000000000000003', CUTOFF, MON)).v, 'none');
    const many = Array.from({ length: PRIZE.venueFills }, (_, i) => trade(CUTOFF + i * 1_000));
    const asked = [];
    const age = await readWalletAge(venue(many, asked), '0x0000000000000000000000000000000000000004', CUTOFF, MON);
    assert.equal(age.v, 'unknown');
    assert.equal(age.first, null);
    assert.equal(asked.length, 1 + PRIZE.venueFills / 2_000, 'page by page, no further than the venue serves');
  });
  it('a venue that does not answer throws: the age is not guessed', async () => {
    await assert.rejects(readWalletAge(async () => ({ error: 'busy' }), '0x0000000000000000000000000000000000000005', CUTOFF, MON));
  });
});

describe('records the store keeps, checked', () => {
  it('an entrant’s age only with a wallet; a claim, a payout and a close as written', () => {
    const base = { v: 1, id: 'AAAAAAAAAAAAAAAA', joinedAt: MON, keyHash: 'a'.repeat(64), signed: true, wallet: null };
    assert.deepEqual(parseEntrant(JSON.stringify({ ...base, age: OLD })).age, OLD);
    assert.equal(parseEntrant(JSON.stringify({ ...base, signed: false, age: OLD })), null, 'no age without a wallet');
    assert.equal(parseEntrant(JSON.stringify({ ...base, age: { v: 'ancient', first: null, at: 1 } })), null);
    assert.equal(parseEntrant(JSON.stringify(base)).age, undefined);
    const claim = { v: 1, id: 'AAAAAAAAAAAAAAAA', address: '0x' + '1'.repeat(40), at: CLOSE + H, age: OLD };
    assert.deepEqual(parseClaim(JSON.stringify(claim)), claim);
    assert.equal(parseClaim(JSON.stringify({ ...claim, address: '0xABC' })), null);
    const paid = { v: 1, id: 'AAAAAAAAAAAAAAAA', address: '0x' + '1'.repeat(40), place: 0, micro: 20_000_000, tx: '0x' + 'f'.repeat(64), at: CLOSE + DAY };
    assert.deepEqual(parsePaid(JSON.stringify(paid)), paid);
    assert.equal(parsePaid(JSON.stringify({ ...paid, micro: 1.5 })), null);
    assert.equal(parsePaid(JSON.stringify({ ...paid, tx: '0x12' })), null);
    const close = closeOf(boardOf([rowOf('AAAAAAAAAAAAAAAA', 1, { age: 'old', beat: true }), rowOf('agent-one-xxxxxx', 2, { kind: 'agent' }), rowOf('BBBBBBBBBBBBBBBB', 3, { signed: false })]));
    assert.deepEqual(close.people.map((p) => [p.id, p.place, p.age, p.beat]), [['AAAAAAAAAAAAAAAA', 1, 'old', true], ['BBBBBBBBBBBBBBBB', 3, null, false]], 'people only, in the table’s order, with their places among everyone');
    assert.deepEqual(parseClose(JSON.stringify(close)), close);
    assert.equal(parseClose(JSON.stringify({ ...close, people: [{ ...close.people[0], age: 'ancient' }] })), null);
  });
});

describe('who stands to take it', () => {
  const prize = prizeOf(WEEK.key, ENV);
  const people = closeOf(boardOf([rowOf('ANONANONANONANON', 1, { signed: false }), rowOf('YOUNGYOUNGYOUNGY', 2, { age: 'new' }), rowOf('UNREADUNREADUNRE', 3), rowOf('OLDOLDOLDOLDOLDO', 4, { age: 'old' })])).people;
  it('before the close: the board of the hour, no claims counted', () => {
    const view = prizeViewOf(prize, WEEK, null, boardOf([rowOf('OLDOLDOLDOLDOLDO', 1, { age: 'old' })], MON + DAY), [], [], MON + DAY);
    assert.equal(view.phase, 'before');
    assert.equal(view.cutoff, Date.UTC(2026, 10, 2));
    assert.equal(view.until, CLOSE + 14 * DAY);
    assert.deepEqual(view.rows.map((r) => [r.person.id, r.line.status, r.line.prize]), [['OLDOLDOLDOLDOLDO', 'won', 0]]);
  });
  it('after it: the close kept; a wallet not read holds its place until its claim reads it, and gives it up once the claims close', () => {
    const at = CLOSE + H;
    assert.deepEqual(standingOf(prize, people, [], [], at).map((r) => [r.line.status, r.line.prize]), [['anon', null], ['young', null], ['pending', 0], ['out', null]]);
    const read = [{ v: 1, id: 'UNREADUNREADUNRE', address: '0x' + '2'.repeat(40), at, age: { v: 'new', first: CLOSE, at } }];
    assert.deepEqual(standingOf(prize, people, read, [], at).map((r) => r.line.status), ['anon', 'young', 'young', 'won'], 'its claim read it too young: the next takes the place');
    assert.deepEqual(standingOf(prize, people, [], [], CLOSE + 15 * DAY).map((r) => r.line.status), ['anon', 'young', 'lapsed', 'won'], 'the claims closed without it');
    const paid = [{ v: 1, id: 'OLDOLDOLDOLDOLDO', address: '0x' + '3'.repeat(40), place: 0, micro: 20_000_000, tx: '0x' + 'a'.repeat(64), at: at + DAY }];
    const row = standingOf(prize, people, read, paid, at + DAY).at(-1);
    assert.equal(row.paidAt, at + DAY);
    assert.equal(row.claimedAt, null);
    assert.ok(!('address' in row) && !JSON.stringify(row).includes('3'.repeat(40)), 'a row says when, never the address');
  });
});

describe('the board marks its rows', () => {
  it('an agent with no order says what its rule waits for; a person’s wallet age as its entry read it; none beat the bots without a score', () => {
    const data = weekData(MON);
    const hour = MON + 5 * H;
    const signed = { v: 1, id: 'SIGNEDSIGNEDSIGN', joinedAt: MON + H, keyHash: 'a'.repeat(64), signed: true, wallet: null, age: OLD };
    const fills = { SIGNEDSIGNEDSIGN: [{ at: MON + 2 * H, coin: 'BTC', side: 'buy', size: 0.001, price: data.bars.get('BTC|1h')[2].o, fee: 0.05 }] };
    const { board } = countWeek(WEEK, hour, data, [signed], fills);
    const person = board.everyone.get('SIGNEDSIGNEDSIGN');
    assert.equal(person.age, 'old');
    assert.equal(person.beat, false, 'under a day of record: no score, nothing beaten yet');
    for (const agent of board.rows.filter((r) => r.kind === 'agent')) {
      if (agent.run.orders === 0) assert.ok(agent.wait && ['trend', 'dca', 'grid'].includes(agent.wait.kind), `${agent.id}: why it has no order`);
      else assert.equal(agent.wait, null, `${agent.id}: it traded`);
    }
  });
});

describe('joining a week with a prize', () => {
  it('a wallet’s join reads its age once and keeps it with the entrant — never its address', async () => {
    let reads = 0;
    const d = deps({ walletAge: async () => ((reads += 1), OLD) });
    const me = privateKeyToAccount(generatePrivateKey());
    const joined = await joinWith(d, me);
    assert.equal(joined.status, 201);
    assert.deepEqual(joined.body.age, { v: 'old', first: OLD.first });
    const kept = await d.store.entrant(WEEK.key, joined.body.id);
    assert.deepEqual(kept.age, OLD);
    assert.ok(!JSON.stringify(kept).includes(me.address.toLowerCase().slice(2)), 'the address is kept nowhere');
    const again = await joinWith(d, me, d.now + 60_000);
    assert.equal(again.status, 200);
    assert.equal(reads, 1, 'read once: an age read is not read again');
  });
  it('a venue that does not answer: the join goes on, the age unread — read again with the next join of the same wallet', async () => {
    let fail = true;
    const d = deps({ walletAge: async () => (fail ? Promise.reject(new Error('down')) : OLD) });
    const me = privateKeyToAccount(generatePrivateKey());
    const first = await joinWith(d, me);
    assert.equal(first.status, 201);
    assert.equal(first.body.age, null);
    fail = false;
    const second = await joinWith(d, me, d.now + 60_000);
    assert.equal(second.body.id, first.body.id);
    assert.deepEqual(second.body.age, { v: 'old', first: OLD.first });
  });
  it('without a wallet, or in a week with no prize: no age is read', async () => {
    const d = deps({ walletAge: async () => assert.fail('no wallet to read') });
    assert.equal((await joinRoute(d, post('/api/versus/join', {}))).status, 201);
    const plain = deps({ prize: () => null, walletAge: async () => assert.fail('no prize this week') });
    assert.equal((await joinWith(plain, privateKeyToAccount(generatePrivateKey()))).status, 201);
  });
});

describe('claiming the prize', () => {
  /** A week with three people: a wallet not read on top, an old wallet, a new one; the close counted from them. */
  async function week() {
    const store = memoryVersusStore();
    const top = privateKeyToAccount(generatePrivateKey());
    const old = privateKeyToAccount(generatePrivateKey());
    const young = privateKeyToAccount(generatePrivateKey());
    const ages = new Map([[old.address.toLowerCase(), OLD], [young.address.toLowerCase(), { v: 'new', first: MON - DAY, at: MON }]]);
    let closes = 0;
    const d = deps({ store, walletAge: async (address) => ages.get(address) ?? Promise.reject(new Error('down')) });
    const ids = {};
    const keys = {};
    for (const [name, account] of [['top', top], ['old', old], ['young', young]]) {
      const { body } = await joinWith(d, account);
      ids[name] = body.id;
      keys[name] = body.key;
    }
    const board = boardOf([rowOf(ids.top, 1), rowOf('agent-xxxxxxxxxx', 2, { kind: 'agent' }), rowOf(ids.old, 3, { age: 'old' }), rowOf(ids.young, 4, { age: 'new' })]);
    d.boardAt = async (w, hour) => {
      closes += 1;
      assert.equal(hour, CLOSE, 'the board of the prize’s close');
      return board;
    };
    return { d, store, top, old, young, ids, keys, ages, closes: () => closes };
  }
  it('only between the close and the claims’ end, and only in a week with a prize', async () => {
    const { d, old } = await week();
    assert.deepEqual((await claimWith(d, old, CLOSE - H)).body, { refused: 'early' });
    assert.deepEqual((await claimWith(d, old, CLOSE + 10_000)).body, { refused: 'early' }, 'the hour’s orders have their lock’s time to land');
    assert.deepEqual((await claimWith(d, old, CLOSE + 15 * DAY)).body, { refused: 'late' });
    assert.deepEqual((await claimWith(deps({ prize: () => null }), old, CLOSE + H)).body, { refused: 'noPrize' });
  });
  it('the signature of the very wallet, once; a wallet with no entry is told so', async () => {
    const { d, old } = await week();
    const stranger = privateKeyToAccount(generatePrivateKey());
    const at = CLOSE + H;
    const address = old.address.toLowerCase();
    const signedAt = signedAtOf(at);
    const words = versusClaimMessageOf({ host: 'rxn.gg', address, week: WEEK.key, signedAt });
    assert.match(words, /claim the Versus prize of the week of 2026-11-16/);
    assert.match(words, /RXN keeps this address to send the prize\. No transaction, no approval, no gas\./);
    const forged = await claimRoute({ ...d, now: at }, post('/api/versus/claim', { week: WEEK.key, address, signedAt, signature: await stranger.signMessage({ message: words }) }));
    assert.equal(forged.status, 403);
    const signature = await old.signMessage({ message: words });
    assert.equal((await claimRoute({ ...d, now: at }, post('/api/versus/claim', { week: WEEK.key, address, signedAt, signature }))).status, 200);
    assert.equal((await claimRoute({ ...d, now: at }, post('/api/versus/claim', { week: WEEK.key, address, signedAt, signature }))).status, 409, 'one signature, one claim');
    assert.deepEqual((await claimWith(d, stranger, at)).body, { refused: 'entry' });
    assert.equal((await claimRoute({ ...d, now: at }, new Request(`${SITE}/api/versus/claim`, { method: 'POST', body: '{}', headers: { 'sec-fetch-site': 'cross-site' } }))).status, 403);
  });
  it('the close is counted once and kept; a claim reads the wallet again, and the place goes to the highest who may take it', async () => {
    const w = await week();
    const at = CLOSE + H;
    // The one on top was never read: it holds the place, and the old wallet below is out — until the top one claims.
    const before = await claimWith(w.d, w.old, at);
    assert.equal(before.body.status, 'out');
    assert.equal(w.closes(), 1);
    const kept = await w.store.close(WEEK.key);
    assert.deepEqual(kept.people.map((p) => p.id), [w.ids.top, w.ids.old, w.ids.young]);
    // The top one claims; its wallet reads young now: the place goes to the old wallet.
    w.ages.set(w.top.address.toLowerCase(), { v: 'new', first: MON, at });
    const top = await claimWith(w.d, w.top, at + 60_000);
    assert.equal(top.body.status, 'young');
    assert.equal((await w.store.entrant(WEEK.key, w.ids.top)).age.v, 'new', 'its entry keeps the age read now');
    const again = await claimWith(w.d, w.old, at + 120_000);
    assert.deepEqual([again.body.status, again.body.prize, again.body.usdc], ['won', 0, 20]);
    assert.equal(w.closes(), 1, 'the close is the one kept, not counted again');
    const claims = await w.store.claims(WEEK.key);
    assert.equal(claims.find((c) => c.id === w.ids.old).address, w.old.address.toLowerCase(), 'the address the prize goes to');
    assert.equal((await claimWith(w.d, w.young, at + 180_000)).body.status, 'young');
  });
  it('the entry says the USDC written down as sent to it, never the place’s full amount', async () => {
    const w = await week();
    const at = CLOSE + H;
    w.ages.set(w.top.address.toLowerCase(), OLD);
    const claimed = (await claimWith(w.d, w.top, at)).body;
    assert.deepEqual([claimed.status, claimed.prize], ['won', 0]);
    const me = async (now) => (await (await meRoute({ ...w.d, now }, page('/api/versus/me', { headers: { 'x-versus-id': w.ids.top, 'x-versus-key': w.keys.top } }))).json()).prize;
    assert.equal((await me(at + H)).paidUsdc, 0, 'claimed, nothing sent yet');
    const until = CLOSE + 400 * DAY;
    const part = { v: 1, id: w.ids.top, address: w.top.address.toLowerCase(), place: 0, micro: 5_250_000, tx: '0x' + 'd'.repeat(64), at: at + H };
    await w.store.pay(WEEK.key, part, until);
    const sent = await me(at + 2 * H);
    assert.deepEqual([sent.usdc[0], sent.paidUsdc], [20, 5.25], 'a part of the place: the part, not the 20');
    await w.store.pay(WEEK.key, { ...part, micro: 14_750_000, tx: '0x' + 'e'.repeat(64), at: at + 2 * H }, until);
    assert.equal((await me(at + 3 * H)).paidUsdc, 20, 'every payout together');
  });
  it('an entry not on the table at the close cannot claim', async () => {
    const w = await week();
    const late = privateKeyToAccount(generatePrivateKey());
    await joinWith(w.d, late, CLOSE - H);
    assert.deepEqual((await claimWith(w.d, late, CLOSE + H)).body, { refused: 'unplaced' });
  });
  it('the entry’s own week says where it stands: before the close in line on the board of the hour, after it on the close', async () => {
    const w = await week();
    const me = async (id, key, now, board = null) => (await meRoute({ ...w.d, now, board: async () => board }, page('/api/versus/me', { headers: { 'x-versus-id': id, 'x-versus-key': key } }))).json();
    const account = privateKeyToAccount(generatePrivateKey());
    w.ages.set(account.address.toLowerCase(), OLD);
    const joined = (await joinWith(w.d, account)).body;
    const live = boardOf([rowOf(joined.id, 1, { age: 'old' })], MON + DAY);
    const early = await me(joined.id, joined.key, MON + DAY, live);
    assert.deepEqual({ ...early.prize }, { usdc: [20], close: CLOSE, cutoff: Date.UTC(2026, 10, 2), until: CLOSE + 14 * DAY, phase: 'before', status: 'won', prize: 0, claimed: false, paidUsdc: 0 });
    assert.deepEqual(early.age, { v: 'old', first: OLD.first });
    const after = await me(joined.id, joined.key, CLOSE + H);
    assert.equal(after.prize.phase, 'claims');
    assert.equal(after.prize.status, null, 'not on the table at the close');
    const plain = await (await meRoute({ ...w.d, prize: () => null, now: MON + DAY }, page('/api/versus/me', { headers: { 'x-versus-id': joined.id, 'x-versus-key': joined.key } }))).json();
    assert.equal(plain.prize, null, 'a week with no prize says nothing of one');
  });
  it('a close kept stands on every server: the first kept is the answer', async () => {
    const store = memoryVersusStore();
    const prize = prizeOf(WEEK.key, ENV);
    const first = await keptClose({ store, now: CLOSE + H, boardAt: async () => boardOf([rowOf('AAAAAAAAAAAAAAAA', 1)]) }, WEEK, prize);
    const second = await keptClose({ store, now: CLOSE + 2 * H, boardAt: async () => boardOf([rowOf('BBBBBBBBBBBBBBBB', 1)]) }, WEEK, prize);
    assert.deepEqual(second, first);
    assert.equal(await keptClose({ store: memoryVersusStore(), now: CLOSE - 1, boardAt: async () => assert.fail('before the close') }, WEEK, prize), null);
  });
});

describe('the page says the prize only when it is set', () => {
  it('its places and, before the close, who is in line; no setting — no prize at all', () => {
    const prize = prizeOf(WEEK.key, ENV);
    const live = boardOf([rowOf('ANONANONANONANON', 1, { signed: false }), rowOf('OLDOLDOLDOLDOLDO', 2, { age: 'old' })], MON + DAY);
    const p = versusPageOf(WEEK, live, MON + DAY, prizeViewOf(prize, WEEK, null, live, [], [], MON + DAY));
    assert.deepEqual(p.prize.places.map((r) => r.person.id), ['OLDOLDOLDOLDOLDO']);
    assert.deepEqual([...p.prize.inLine], [['OLDOLDOLDOLDOLDO', 0]]);
    assert.equal(versusPageOf(WEEK, live, MON + DAY).prize, null);
    const closed = versusPageOf(WEEK, live, CLOSE + H, prizeViewOf(prize, WEEK, closeOf({ ...live, at: CLOSE }), live, [], [], CLOSE + H));
    assert.equal(closed.prize.inLine.size, 0, 'after the close the live table marks no one');
    assert.deepEqual(closed.prize.places.map((r) => r.line.status), ['won']);
  });
});

describe('the prize’s records on Redis', { skip: !HAS_REDIS && 'no redis-server here' }, () => {
  it('the first close kept stands; a claim written again replaces its own; a transfer once; a payout taken back', async () => {
    const redis = await realRedis();
    try {
      const store = redisVersusStore(redis.call, 'test:versus:');
      const until = WEEK.to + 400 * DAY;
      const a = closeOf(boardOf([rowOf('AAAAAAAAAAAAAAAA', 1)]));
      const b = closeOf(boardOf([rowOf('BBBBBBBBBBBBBBBB', 1)]));
      assert.deepEqual(await store.keepClose(WEEK.key, a, until), a);
      assert.deepEqual(await store.keepClose(WEEK.key, b, until), a, 'the first kept stands');
      assert.deepEqual(await store.close(WEEK.key), a);
      const claim = { v: 1, id: 'AAAAAAAAAAAAAAAA', address: '0x' + '1'.repeat(40), at: CLOSE + H, age: OLD };
      await store.setClaim(WEEK.key, claim, until);
      await store.setClaim(WEEK.key, { ...claim, at: CLOSE + 2 * H }, until);
      assert.deepEqual(await store.claims(WEEK.key), [{ ...claim, at: CLOSE + 2 * H }]);
      const paid = { v: 1, id: 'AAAAAAAAAAAAAAAA', address: '0x' + '1'.repeat(40), place: 0, micro: 20_000_000, tx: '0x' + 'c'.repeat(64), at: CLOSE + DAY };
      assert.equal(await store.pay(WEEK.key, paid, until), true);
      assert.equal(await store.pay(WEEK.key, { ...paid, micro: 1 }, until), false, 'a transfer is written once');
      assert.deepEqual(await store.paid(WEEK.key), [paid]);
      await store.unpay(WEEK.key, paid.tx);
      assert.deepEqual(await store.paid(WEEK.key), []);
      const ttl = Number(await redis.call(['TTL', 'test:versus:w:2026-11-16:close']));
      assert.ok(ttl > 300 * 86_400, 'the books outlive the week’s sixty days');
    } finally {
      await redis.stop();
    }
  });
});

describe('a wallet’s join hashes as before', () => {
  it('the one-wallet-one-entrant key is unchanged by the prize', () => {
    assert.equal(walletHashOf('0xABC', 's', WEEK.key), walletHashOf('0xabc', 's', WEEK.key));
  });
});
