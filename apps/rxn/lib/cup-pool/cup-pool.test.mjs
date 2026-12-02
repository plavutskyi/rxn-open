import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CUP_POOL } from '../../engine/cup-pool.ts';
import { PARTNER } from '../partners/rules.ts';
import { boardOf, keptBoardOf } from './board.ts';
import { communityOk, communityOf, COMMUNITY_CUPS } from './communities.ts';
import { cupPoolCronRoute, drawBoards } from './cron.ts';
import { fixtureAddress, FIXTURE_COMMUNITY, fixtureNamed, seedFixtures } from './fixtures.ts';
import { CUP_POOL_PATH, cupPoolModeOf, cupPoolSetupOf, shareBpsOf } from './flag.ts';
import { cupPoolJoinRoute, joinMessageOf } from './join.ts';
import { countFromOf, dueOf, FILLS_PAGE, PARTNER_RESERVE_BPS, readWallet, termsOf, turnOf } from './read.ts';
import { excludedOf } from './review.ts';
import { keptOf, memoryCupPoolStore } from './store.ts';
import { CUP_POOL_WEIGHT, cupPoolPrefixOf } from './weight.ts';

const MICRO = 1_000_000;
const DAY = 86_400_000;
const MIN = 60_000;
const HOUR = 3_600_000;
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
const OTHER = '0x7777777777777777777777777777777777777777';
const A = '0x5555555555555555555555555555555555555555';
const B = '0x6666666666666666666666666666666666666666';
const FROM = '2026-12-07';
const START = Date.parse('2026-12-07T00:00:00Z');

const setup = (over = {}) => ({ mode: 'on', from: FROM, shareBps: 3_000, builder: BUILDER, ...over });

test('the switch — off by default, on only with its first day, made-up only off a deployment, closed while sub-builders are on; the share a whole percent', () => {
  assert.equal(cupPoolModeOf({}), 'off');
  assert.equal(cupPoolModeOf({ RXN_CUP_POOL: 'on' }), 'off', 'no day: off');
  assert.equal(cupPoolModeOf({ RXN_CUP_POOL: 'on', RXN_CUP_POOL_FROM: '2026-02-30' }), 'off');
  assert.equal(cupPoolModeOf({ RXN_CUP_POOL: ' ON ', RXN_CUP_POOL_FROM: FROM }), 'on');
  assert.equal(cupPoolModeOf({ RXN_CUP_POOL: 'on', RXN_CUP_POOL_FROM: FROM, RXN_SUB_BUILDERS: 'on' }), 'closed', 'a part of the builder fee may be another builder’s: closed, never paused');
  assert.equal(cupPoolModeOf({ RXN_CUP_POOL: 'closed', RXN_CUP_POOL_FROM: FROM }), 'closed');
  assert.equal(cupPoolModeOf({ RXN_SUB_BUILDERS: 'on' }), 'off');
  assert.equal(cupPoolModeOf({ RXN_CUP_POOL: 'fixtures' }), 'fixtures');
  assert.equal(cupPoolModeOf({ RXN_CUP_POOL: 'fixtures', VERCEL_ENV: 'production' }), 'off');
  assert.equal(cupPoolModeOf({ RXN_CUP_POOL: 'fixtures', VERCEL_ENV: 'preview' }), 'off');
  assert.deepEqual(['', undefined, '30', '0', '100', '101', '2.5', '-5', '30%', 'abc'].map(shareBpsOf), [0, 0, 3_000, 0, 10_000, 0, 0, 0, 0, 0]);
  assert.deepEqual(cupPoolSetupOf({ RXN_CUP_POOL: 'on', RXN_CUP_POOL_FROM: FROM }), { mode: 'on', from: FROM, shareBps: 0, builder: BUILDER });
  assert.equal(cupPoolSetupOf({ RXN_CUP_POOL: 'on', RXN_CUP_POOL_FROM: FROM, RXN_CUP_POOL_SHARE: '25' }).shareBps, 2_500);
  assert.deepEqual(cupPoolSetupOf({ RXN_CUP_POOL: 'fixtures' }, START + 10 * DAY + 5), { mode: 'fixtures', from: FROM, shareBps: 5_000, builder: BUILDER });
  assert.equal(CUP_POOL_PATH, '/cup');
});

test('a community’s cup — none yet; a line needs a partner’s code, its name, region, language and a Telegram link or none', () => {
  assert.deepEqual(COMMUNITY_CUPS, []);
  const ok = { code: 'l-club', name: 'L Club', lang: 'ko', region: 'Korea', telegram: 'https://t.me/l_club' };
  assert.equal(communityOk(ok), true);
  for (const bad of [{ ...ok, code: 'rules' }, { ...ok, code: 'rxn-club' }, { ...ok, lang: 'xx' }, { ...ok, telegram: 'https://evil.example/t' }, { ...ok, name: '<b>L</b>' }, { ...ok, region: ' Korea' }]) assert.equal(communityOk(bad), false, JSON.stringify(bad));
  assert.equal(communityOf('L-CLUB', [ok]).code, 'l-club');
  assert.equal(communityOk(FIXTURE_COMMUNITY), true);
});

test('the partners’ most kept back is their ceiling — for a community’s player and anyone a partner’s code named; the cup’s weight window is its own', () => {
  assert.equal(PARTNER_RESERVE_BPS, PARTNER.ambassadorMaxBps);
  // A wallet in the cup earns the pool instead of cashback.
  assert.deepEqual(termsOf(setup(), { cup: null }, false), { shareBps: 3_000, partnerBps: 0, cashback: false });
  assert.deepEqual(termsOf(setup(), { cup: null }, true), { shareBps: 3_000, partnerBps: 4_000, cashback: false });
  assert.deepEqual(termsOf(setup(), { cup: 'l-club' }, false), { shareBps: 3_000, partnerBps: 4_000, cashback: false });
  // Its count begins when it joined — or at the season's first moment, if it joined before.
  assert.equal(countFromOf(setup(), { at: START - DAY }), START);
  assert.equal(countFromOf(setup(), { at: START + 3 * DAY }), START + 3 * DAY);
  assert.equal(CUP_POOL_WEIGHT, 300);
  assert.equal(cupPoolPrefixOf({ VERCEL_ENV: 'production' }), 'rxn:cup-pool:');
  assert.deepEqual([...excludedOf(FROM, [{ season: FROM, address: A.toUpperCase().replace('0X', '0x'), why: 'linked' }])], [A]);
});

/* ———— joining ———— */

const L_CLUB = { code: 'l-club', name: 'L Club', lang: 'ko', region: 'Korea', telegram: null };

function joinDeps(store, over = {}) {
  const joins = [];
  return {
    deps: { setup: setup(), store, partners: { join: async (j) => joins.push(j) }, communities: [L_CLUB], recover: async (message) => (message.includes('Nonce: ') ? A : null), checksum: (a) => a, now: START + DAY, onVercel: false, ...over },
    joins,
  };
}

const post = (body, headers = {}) => new Request('https://rxn.gg/api/cup-pool', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://rxn.gg', ...headers }, body: JSON.stringify(body) });
const SIG = `0x${'1'.repeat(130)}`;

test('joining — the words say what the table shows; one signature, taken once; one cup a wallet a season; a community’s join is its partner’s link too', async () => {
  const store = memoryCupPoolStore(FROM, () => START + DAY);
  const { deps, joins } = joinDeps(store);
  const prepared = await (await cupPoolJoinRoute(post({ step: 'prepare', address: A, cup: null }), deps)).json();
  assert.match(prepared.message, /Put my address on the table of the RXN Cup at rxn\.gg\/cup, the season that starts on 2026-12-07\. Anyone sees it shortened/);
  assert.match(prepared.message, /No transaction, no approval, no gas\./);
  assert.match(prepared.message, /the result of my perp trades/, 'the table shows the result of every perp trade: the words say so');
  assert.match(prepared.message, /From now to the season's end my perp trades through RXN earn no cashback: instead they fill the cup's prize pool, 30% of RXN's fee\./);
  // In the page's language, the same terms: a Ukrainian page signs Ukrainian words, and the server checks those words.
  const uk = await (await cupPoolJoinRoute(post({ step: 'prepare', address: B, cup: null, lang: 'uk' }), deps)).json();
  assert.match(uk.message, /не дають кешбеку — натомість вони наповнюють призовий пул кубка: 30% комісії RXN/);
  assert.match(uk.message, /^rxn\.gg wants you to sign in with your Ethereum account:/, 'the standard’s own lines stay as the standard writes them');
  const ukSigned = joinDeps(memoryCupPoolStore(FROM, () => START + DAY), { recover: async (message) => (message === uk.message ? B : null) });
  assert.equal((await cupPoolJoinRoute(post({ address: B, cup: null, lang: 'uk', nonce: uk.nonce, issuedAt: uk.issuedAt, signature: SIG }), ukSigned.deps)).status, 200);
  const otherLang = joinDeps(memoryCupPoolStore(FROM, () => START + DAY), { recover: async (message) => (message === uk.message ? B : null) });
  assert.equal((await (await cupPoolJoinRoute(post({ address: B, cup: null, lang: 'en', nonce: uk.nonce, issuedAt: uk.issuedAt, signature: SIG }), otherLang.deps)).json()).code, 'signer', 'words signed in one language are not taken as another’s');
  const sent = await cupPoolJoinRoute(post({ address: A, cup: null, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature: SIG }), deps);
  assert.equal(sent.status, 200);
  assert.deepEqual(await store.joined(A), { address: A, cup: null, at: START + DAY, shareBps: 3_000 });
  // The same words again: taken once.
  assert.equal((await cupPoolJoinRoute(post({ address: A, cup: null, nonce: prepared.nonce, issuedAt: prepared.issuedAt, signature: SIG }), deps)).status, 400);
  // Another cup this season: no.
  const moved = await cupPoolJoinRoute(post({ step: 'prepare', address: A, cup: 'l-club' }), deps);
  assert.equal((await moved.json()).code, 'other');
  // A community's join carries its partner's link; the words say what the partner sees.
  const other = joinDeps(memoryCupPoolStore(FROM, () => START + DAY), { recover: async () => B });
  const words = await (await cupPoolJoinRoute(post({ step: 'prepare', address: B, cup: 'l-club' }), other.deps)).json();
  assert.match(words.message, /L Club's RXN Cup at rxn\.gg\/cup\/l-club/);
  assert.match(words.message, /The partner sees my address shortened/);
  assert.equal((await cupPoolJoinRoute(post({ address: B, cup: 'l-club', nonce: words.nonce, issuedAt: words.issuedAt, signature: SIG }), other.deps)).status, 200);
  assert.deepEqual(other.joins.map((j) => [j.referee, j.code, j.told]), [[B, 'l-club', true]]);
  // GET says whether a wallet is in, and where.
  assert.deepEqual(await (await cupPoolJoinRoute(new Request(`https://rxn.gg/api/cup-pool?address=${A}`), deps)).json(), { joined: true, cup: null });
});

test('the join’s door — off, over, a restricted place, a sanctioned address, a wrong signer, another site, no such community', async () => {
  const store = memoryCupPoolStore(FROM, () => START + DAY);
  const { deps } = joinDeps(store);
  const code = async (r, d = deps) => (await (await cupPoolJoinRoute(r, d)).json()).code;
  assert.equal(await code(post({ step: 'prepare', address: A, cup: null }), { ...deps, setup: null }), 'closed');
  assert.equal(await code(post({ step: 'prepare', address: A, cup: null }), { ...deps, now: START + 28 * DAY }), 'over');
  assert.equal(await code(post({ step: 'prepare', address: A, cup: null }, { 'x-vercel-ip-country': 'US' })), 'region');
  assert.equal(await code(post({ step: 'prepare', address: A, cup: 'nope-club' })), 'unknown');
  assert.equal(await code(post({ step: 'prepare', address: A, cup: null }, { 'sec-fetch-site': 'cross-site' })), 'bad');
  const words = await (await cupPoolJoinRoute(post({ step: 'prepare', address: A, cup: null }), deps)).json();
  assert.equal(await code(post({ address: A, cup: null, nonce: words.nonce, issuedAt: words.issuedAt, signature: SIG }), { ...deps, recover: async () => B }), 'signer');
  assert.equal(await code(post({ address: A, cup: null, nonce: words.nonce, issuedAt: '2026-12-01T00:00:00.000Z', signature: SIG })), 'stale');
  assert.equal(joinMessageOf({ address: A, cup: null, name: null, from: FROM, host: 'rxn.gg', nonce: '0123456789abcdef', issuedAt: '2026-12-08T00:00:00.000Z', lang: 'en', shareBps: 5_000 }).split('\n')[0], 'rxn.gg wants you to sign in with your Ethereum account:');
});

test('the join is the one record of a wallet’s time in the cup — cashback reads it: from the join to the season’s end, or to the moment the cup was closed for good', async () => {
  const { memoryCupPool } = await import('./store.ts');
  const { cupTimeIn } = await import('./pause.ts');
  const { store, seasons } = memoryCupPool(FROM, () => START + DAY);
  const { deps } = joinDeps(store);
  const w = await (await cupPoolJoinRoute(post({ step: 'prepare', address: A, cup: null }), deps)).json();
  assert.deepEqual(await cupTimeIn(seasons, A), [], 'preparing the words changes nothing');
  assert.equal((await cupPoolJoinRoute(post({ address: A, cup: null, nonce: w.nonce, issuedAt: w.issuedAt, signature: SIG }), deps)).status, 200);
  assert.deepEqual(await cupTimeIn(seasons, A), [[START + DAY, START + 28 * DAY]], 'from the join to the season’s end');
  assert.equal((await store.joined(A)).shareBps, 3_000, 'the join keeps the share its words named');
  assert.deepEqual(await seasons.seasons(), [FROM]);
  // Closed for good on day 6: the time ends there; the first close stands.
  const shut = START + 6 * DAY;
  assert.deepEqual(await seasons.close(FROM, shut, shut), { at: shut, written: shut });
  assert.deepEqual(await seasons.close(FROM, START + 9 * DAY, START + 9 * DAY), { at: shut, written: shut });
  assert.deepEqual(await cupTimeIn(seasons, A), [[START + DAY, shut]]);
  assert.equal(await store.season.closed(), shut);
});

test('only the word closes a cup — «closed» stands before sub-builders, sub-builders on close a cup on; switched off, it closes nothing', async () => {
  const { memoryCupPool } = await import('./store.ts');
  const { closingSeasonOf } = await import('./pause.ts');
  assert.equal(closingSeasonOf({ RXN_CUP_POOL: 'closed', RXN_CUP_POOL_FROM: FROM }, START), FROM);
  assert.equal(closingSeasonOf({ RXN_CUP_POOL: 'closed', RXN_CUP_POOL_FROM: FROM, RXN_SUB_BUILDERS: 'on' }, START), FROM, 'the word read first');
  assert.equal(closingSeasonOf({ RXN_CUP_POOL: 'on', RXN_CUP_POOL_FROM: FROM, RXN_SUB_BUILDERS: 'on' }, START), FROM, 'sub-builders close, never pause');
  assert.equal(closingSeasonOf({ RXN_CUP_POOL: 'on', RXN_CUP_POOL_FROM: FROM, RXN_CUP_POOL_SHARE: '0' }, START), null, 'no share: nothing closed');
  assert.equal(closingSeasonOf({}, START), null, 'switched off or rolled back: nothing closed');
  // The clock writes the close at its moment, within the season.
  const { seasons } = memoryCupPool(FROM, () => START);
  const late = await seasons.close(FROM, Math.min(START + 40 * DAY, START + 28 * DAY), START + 40 * DAY);
  assert.equal(late.at, START + 28 * DAY);
});

/** The pool and the cashback over one wallet's fills: the clock's reading of every season to read, and the cashback's count. */
async function bothWays(fills, joinAt, served = () => -Infinity) {
  const { memoryCupPool } = await import('./store.ts');
  const { cupTimeIn } = await import('./pause.ts');
  const { seasonReadersOf } = await import('./wire.ts');
  const { countNow } = await import('../cashback/count.ts');
  const { redisCashbackStore } = await import('../cashback/store.ts');
  const { memoryRedis } = await import('../memory-redis.ts');
  let clock = joinAt;
  const { store, seasons } = memoryCupPool(FROM, () => clock);
  assert.equal(await store.join({ address: A, cup: null, at: joinAt, shareBps: 5_000 }), 'ok');
  const visible = (startTime, endTime) => fills.filter((f) => f.time >= Math.max(startTime, served(clock)) && f.time <= endTime);
  const txs = fills.map((f) => placing({ hash: f.hash, time: f.time }));
  const info = async (b) => {
    if (b.type === 'userFillsByTime') return visible(b.startTime, b.endTime);
    throw new Error(b.type);
  };
  const explorer = async (b) => (b.type === 'userDetails' ? { txs } : { tx: txs.find((t) => t.hash === b.hash) ?? null });
  /** One turn of the clock at `now`, the cup on here (`on`) or not (null). */
  const clockAt = async (now, on = null) => {
    clock = now;
    const readers = await seasonReadersOf(seasons, () => store, on, BUILDER, { info, explorer, named: async () => () => false, room: async () => 1_000, now: () => now }, now);
    for (const r of readers) await turnOf(r);
    return readers.length;
  };
  const cash = redisCashbackStore(memoryRedis().call);
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.type === 'approvedBuilders') return new Response(JSON.stringify([BUILDER]));
    if (body.type === 'userFillsByTime') return new Response(JSON.stringify(visible(body.startTime, body.endTime)));
    throw new Error(body.type);
  };
  const cashAt = (now, joined = true) => {
    clock = now;
    return countNow(A, { store: cash, infoUrl: 'x', filesUrl: 'y', builder: BUILDER, from: START, now, fetch, fresh: true, ...(joined ? { paused: (u) => cupTimeIn(seasons, u) } : {}) });
  };
  return { store, seasons, clockAt, cashAt };
}

test('a joined wallet’s spot sale through RXN earns cashback as ever — only its perp fills are the cup’s', async () => {
  const perp = row({ time: START + 2 * DAY, tid: 1, oid: 1, hash: '0x01' });
  const spot = row({ coin: '@107', px: '40.0', sz: '10', side: 'A', time: START + 2 * DAY + 5 * MIN, fee: '0.2', builderFee: '0.1', feeToken: 'USDC', tid: 2, oid: 2, hash: '0x02' });
  const w = await bothWays([perp, spot], START + DAY);
  await w.clockAt(START + 3 * DAY, setup({ shareBps: 5_000 }));
  assert.equal((await w.store.wallet(A)).tally.fills, 1, 'the cup counts the perp');
  const cash = await w.cashAt(START + 5 * DAY);
  assert.equal(cash.fills, 1, 'the spot sale earns cashback');
});

test('switched off, its share taken away, or across the season’s end — the clock reads every joined wallet on to the end all the same: a perp fill of the cup’s time lands in its pool', async () => {
  const f1 = row({ time: START + 5 * DAY, tid: 1, oid: 1, hash: '0x01' });
  const f2 = row({ time: START + 12 * DAY, tid: 2, oid: 2, hash: '0x02' });
  const f3 = row({ time: START + 28 * DAY - HOUR, tid: 3, oid: 3, hash: '0x03' });
  const f4 = row({ time: START + 29 * DAY, tid: 4, oid: 4, hash: '0x04' });
  // The venue serves the last two days only.
  const w = await bothWays([f1, f2, f3, f4], START, (now) => now - 2 * DAY);
  await w.clockAt(START + 6 * DAY, setup({ shareBps: 5_000 }));
  assert.equal((await w.store.wallet(A)).tally.fills, 1);
  // Switched off from day 6: the clock goes on all the same, at the share the wallet was counted at.
  for (let day = 7; day <= 30; day += 1) await w.clockAt(START + day * DAY);
  const kept = await w.store.wallet(A);
  assert.equal(kept.tally.fills, 3, 'f1, f2 and f3 in the pool; f4 after the season');
  assert.equal(kept.terms.shareBps, 5_000);
  assert.ok(kept.tally.poolMicro > 0);
  const cash = await w.cashAt(START + 31 * DAY);
  assert.equal(cash.fills, 1, 'f4 only: after the season, cashback as ever');
  // A week after the season's end, nothing is left to read.
  assert.equal(await w.clockAt(START + 36 * DAY), 0);
});

test('closed mid-season — the wallets are read up to the close: a fill before it lands in the pool, one after it earns cashback; never neither, never both', async () => {
  const t1 = START + 2 * DAY;
  const f1 = row({ time: t1 - 10 * MIN, tid: 1, oid: 1, hash: '0x01' });
  const f2 = row({ time: t1 + 5 * MIN, tid: 2, oid: 2, hash: '0x02' });
  const f3 = row({ time: t1 + 2 * HOUR, tid: 3, oid: 3, hash: '0x03' });
  const w = await bothWays([f1, f2, f3], START + DAY);
  await w.clockAt(t1, setup({ shareBps: 5_000 }));
  assert.equal((await w.store.wallet(A)).tally.fills, 1);
  // Named closed seven minutes on, before the wallet was due again: the clock reads it up to that moment.
  await w.seasons.close(FROM, t1 + 7 * MIN, t1 + 7 * MIN);
  await w.clockAt(t1 + 30 * MIN);
  const kept = await w.store.wallet(A);
  assert.equal(kept.tally.fills, 2, 'f2 before the close: the pool’s');
  assert.equal(kept.tally.through, t1 + 7 * MIN - 1, 'and nothing after');
  const cash = await w.cashAt(t1 + 4 * DAY);
  assert.equal(cash.fills, 1, 'f3 after the close: cashback');
});

test('the clock did not run for days — it catches up when it does, as far as the venue still serves; the cashback never counts the cup’s perp fills meanwhile', async () => {
  const f = row({ time: START + 2 * DAY, tid: 1, oid: 1, hash: '0x01' });
  const w = await bothWays([f], START + DAY);
  assert.equal((await w.cashAt(START + 5 * DAY)).fills, 0, 'the cup’s time: no cashback');
  await w.clockAt(START + 6 * DAY);
  assert.equal((await w.store.wallet(A)).tally.fills, 1, 'read days later, into the pool at the share its join named');
  assert.equal((await w.store.wallet(A)).terms.shareBps, 5_000);
});

test('sub-builders on close every running season anyone joined, whatever the switch says — at that moment, never a season not begun; a fill after it earns cashback', async () => {
  const { sealCupsIn, cupTimeIn } = await import('./pause.ts');
  const { memoryCupPool } = await import('./store.ts');
  const subs = { RXN_SUB_BUILDERS: 'on' };
  const { store, seasons } = memoryCupPool(FROM, () => START);
  await store.join({ address: A, cup: null, at: START + DAY, shareBps: 5_000 });
  // The next season, joined ahead: not begun — not closed ahead.
  const next = memoryCupPool('2027-01-04', () => START);
  const nextStore = (await import('./store.ts')).redisCupPoolStore(next.call, (await import('./weight.ts')).CUP_POOL_PREFIX, '2027-01-04');
  assert.equal(await nextStore.join({ address: B, cup: null, at: START + DAY, shareBps: 5_000 }), 'ok');
  assert.deepEqual(await sealCupsIn(seasons, subs, START - DAY), [], 'before the season begins: nothing closed');
  const shut = START + 3 * DAY;
  assert.deepEqual(await sealCupsIn(seasons, subs, shut), [{ at: shut, written: shut }], 'the switch off: closed all the same, at that moment');
  assert.deepEqual(await cupTimeIn(seasons, A), [[START + DAY, shut]]);
  assert.deepEqual(await sealCupsIn(seasons, subs, shut + DAY), [{ at: shut, written: shut }], 'the first close stands');
  assert.deepEqual(await sealCupsIn(seasons, {}, shut), [{ at: shut, written: shut }].slice(0, 0), 'no word, no sub-builders: nothing to write');
  assert.deepEqual(await sealCupsIn(next.seasons, subs, shut), [], 'a season not begun is left open: it takes no join instead');
});

test('the share taken away with wallets in — the board and the rules show the share they are counted at; a new join sees none', async () => {
  const { memoryCupPool } = await import('./store.ts');
  const { store } = memoryCupPool(FROM, () => START + 3 * DAY);
  await store.join({ address: A, cup: null, at: START + DAY, shareBps: 5_000 });
  const off = setup({ shareBps: 0 });
  const board = boardOf(await store.all(), () => false, null, off, START + 3 * DAY, null);
  assert.equal(board.shareBps, 5_000, 'counted at the share its join named');
  assert.equal(board.joinShareBps, 0, 'no new join');
  assert.ok(keptBoardOf(JSON.parse(JSON.stringify(board)), off, null), 'kept and read back under the same switch');
  assert.equal(keptBoardOf(JSON.parse(JSON.stringify(board)), setup({ shareBps: 5_000 }), null), null, 'a share set again draws it anew');
  assert.equal(boardOf(await store.all(), () => false, null, setup({ shareBps: 4_000 }), START + 3 * DAY, null).shareBps, 4_000, 'a share set here is the share');
});

test('a proof the venue never gives for this fill — three tries and two hours at least — is preliminary («unanswered»), and the fills after it count; the explorer down for a while takes no fill', async () => {
  const stuck = row({ tid: 1, oid: 1, hash: '0xdead', time: START + 2 * DAY });
  const fine = row({ tid: 2, oid: 2, hash: '0xa2', time: START + 3 * DAY });
  let now = START + 4 * DAY;
  let down = false;
  const store = memoryCupPoolStore(FROM, () => now);
  await store.join({ address: A, cup: null, at: START + DAY });
  const window = [placing({ hash: '0xa2', time: START + 3 * DAY })];
  const info = async (b) => {
    if (b.type === 'userFillsByTime') return [stuck, fine].filter((f) => f.time >= b.startTime && f.time <= b.endTime);
    throw new Error(b.type);
  };
  const explorer = async (b) => {
    if (down) throw new Error('hyperliquid explorer 502');
    if (b.type === 'userDetails') return { txs: window };
    if (b.hash === '0xdead') throw new SyntaxError('Unexpected end of JSON input');
    return { tx: window.find((t) => t.hash === b.hash) ?? null };
  };
  const turn = () => turnOf({ store, setup: setup(), info, explorer, named: async () => () => false, room: async () => 1_000, now: () => now });
  // The explorer down for three hours: no try at the fill is counted.
  down = true;
  for (let i = 0; i < 6; i += 1, now += 30 * MIN) await turn();
  assert.equal((await store.wallet(A)).stuck ?? null, null, 'an outage is no try at the fill');
  down = false;
  const counts = [];
  for (let i = 0; i < 6; i += 1, now += 30 * MIN) {
    await turn();
    counts.push((await store.wallet(A)).tally.fills);
  }
  assert.deepEqual(counts.slice(0, 4), [0, 0, 0, 0], 'three tries are not enough before two hours pass');
  const kept = await store.wallet(A);
  assert.equal(kept.tally.fills, 1, 'the later fill counted');
  assert.equal(kept.why.unanswered, 30_000 * MICRO, 'the stuck one preliminary, «unanswered»');
  assert.equal(kept.stuck, null);
});

test('a season whose days overlap another season anyone joined takes no join — a fill would count in both', async () => {
  const { overlapsOf } = await import('./pause.ts');
  const { memoryCupPool } = await import('./store.ts');
  const { store, seasons } = memoryCupPool(FROM, () => START);
  await store.join({ address: A, cup: null, at: START });
  assert.equal(await overlapsOf(seasons, FROM), false, 'itself');
  assert.equal(await overlapsOf(seasons, '2026-12-21'), true, 'starts inside it');
  assert.equal(await overlapsOf(seasons, '2026-11-30'), true, 'ends inside it');
  assert.equal(await overlapsOf(seasons, '2027-01-04'), false, 'after its end');
  await seasons.close(FROM, START + 5 * DAY, START + 5 * DAY);
  assert.equal(await overlapsOf(seasons, '2026-12-14'), false, 'after its close');
});

test('a turn with nobody due asks nothing of the partners’ joins; the clock draws the boards of every season still read', async () => {
  const store = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  let asked = 0;
  assert.deepEqual(await turnOf(readDeps(store, venue(), { named: async () => { asked += 1; return () => false; } })), { took: true, read: 0, failed: 0, spent: false });
  assert.equal(asked, 0);
  // An older season, the switch off: its board is drawn as its wallets are read.
  const old = memoryCupPoolStore('2026-11-09', () => START);
  await old.join({ address: A, cup: null, at: Date.parse('2026-11-10T00:00:00Z'), shareBps: 5_000 });
  const reader = readDeps(old, venue(), { setup: setup({ from: '2026-11-09', shareBps: 0 }), now: () => START + 2 * DAY, board: { communities: [], income: async () => ({}) } });
  const req = new Request('https://rxn.gg/api/cron/cup-pool', { headers: { authorization: 'Bearer yes' } });
  const ran = await (await cupPoolCronRoute(req, { open: async () => null, readers: async () => [reader], now: START + 2 * DAY, log: () => {} }, { CRON_SECRET: 'yes' })).json();
  assert.equal(ran.cups, 1);
  const board = await old.board('main');
  assert.equal(board.from, '2026-11-09');
  assert.equal(board.shareBps, 5_000);
});

test('the switch naming a season not begun, closed or with sub-builders on — the clock reads every other season on, and the page offers no join', async () => {
  const req = new Request('https://rxn.gg/api/cron/cup-pool', { headers: { authorization: 'Bearer yes' } });
  const now = START + 3 * DAY;
  const running = memoryCupPoolStore(FROM, () => now);
  await running.join({ address: A, cup: null, at: START, shareBps: 5_000 });
  const next = memoryCupPoolStore('2027-01-04', () => now);
  const ahead = { setup: setup({ mode: 'closed', from: '2027-01-04', shareBps: 5_000 }), store: next, communities: [], named: async () => () => false, income: async () => ({}), closedAt: null };
  const ran = await cupPoolCronRoute(req, { open: async () => ahead, readers: async () => [readDeps(running, venue(), { now: () => now })], now, log: () => {} }, { CRON_SECRET: 'yes' });
  assert.equal(ran.status, 200, 'not begun: nothing to close, nothing in the way');
  assert.equal((await ran.json()).read, 1);
  // Begun, named closed, the close not written yet: the next run tries again.
  const begun = { ...ahead, setup: setup({ mode: 'closed' }), store: running };
  assert.equal((await cupPoolCronRoute(req, { open: async () => begun, readers: async () => [], now, log: () => {} }, { CRON_SECRET: 'yes' })).status, 503);
  // The page: no join while the cup reads as closed; the share shown is the one its wallets count at.
  const board = boardOf(await running.all(), () => false, null, setup({ mode: 'closed', shareBps: 2_000 }), now, null);
  assert.equal(board.joinShareBps, 0);
  assert.equal(board.shareBps, 3_000, 'closed: the share its wallets count at (read at 30 %), not the 20 % set here');
  assert.ok(keptBoardOf(JSON.parse(JSON.stringify(board)), setup({ mode: 'closed', shareBps: 2_000 }), null), 'kept and read back while closed');
  assert.equal(boardOf([], () => false, null, setup({ mode: 'closed', from: '2027-01-04' }), now, {}).joinShareBps, 0, 'a season not begun under sub-builders: no button');
});

test('closed for good, the switch back on before the clock redraws — the page’s board offers no join; a season the cup reads as closed says joining is closed, not «once a share is set»', async () => {
  const { boardBeforeClockOf } = await import('./board.ts');
  const shut = boardBeforeClockOf(setup(), null, START + 3 * DAY, START + 2 * DAY);
  assert.equal(shut.closedAt, START + 2 * DAY, 'the close it was given');
  assert.equal(shut.joinClosed, true);
  const ahead = boardBeforeClockOf(setup({ mode: 'closed', from: '2027-01-04', shareBps: 5_000 }), null, START, null);
  assert.equal(ahead.phase, 'soon');
  assert.equal(ahead.joinShareBps, 0);
  assert.equal(ahead.joinClosed, true, 'the page says «Joining this season is closed»');
  assert.equal(ahead.shareBps, 0, 'and shows no share of a pool that will not be');
  const open = boardBeforeClockOf(setup({ from: '2027-01-04', shareBps: 0 }), null, START, null);
  assert.equal(open.joinClosed, false, 'no share yet: «Joining opens once a share is set» stands');
});

test('a fill’s own call failing — only an answer that came and cannot be read is a try; the venue down, slow or busy is not', async () => {
  const { unreadable } = await import('./read.ts');
  assert.equal(unreadable(new SyntaxError('Unexpected end of JSON input')), true);
  assert.equal(unreadable(Object.assign(new Error('hyperliquid explorer 422'), { status: 422 })), true);
  for (const status of [429, 500, 502, 503]) assert.equal(unreadable(Object.assign(new Error(`hyperliquid explorer ${status}`), { status })), false, String(status));
  assert.equal(unreadable(new DOMException('The operation timed out.', 'TimeoutError')), false);
  assert.equal(unreadable(new Error('fetch failed')), false);
});

test('a join is whole or not at all — an answer lost after it was written leaves the wallet in, its cashback held; two cups at once: one wins, nothing undone', async () => {
  const { memoryCupPool } = await import('./store.ts');
  const { cupTimeIn } = await import('./pause.ts');
  // The script wrote the join, its answer was lost: 503 — and yet the wallet is in and its cashback held, by the same record.
  const { store, seasons } = memoryCupPool(FROM, () => START + DAY);
  const flaky = { ...store, join: async (j, max) => { await store.join(j, max); throw new Error('redis: answer lost'); } };
  const { deps } = joinDeps(flaky);
  const w = await (await cupPoolJoinRoute(post({ step: 'prepare', address: A, cup: null }), deps)).json();
  assert.equal((await cupPoolJoinRoute(post({ address: A, cup: null, nonce: w.nonce, issuedAt: w.issuedAt, signature: SIG }), deps)).status, 503);
  assert.deepEqual(await (await cupPoolJoinRoute(new Request(`https://rxn.gg/api/cup-pool?address=${A}`), deps)).json(), { joined: true, cup: null });
  assert.deepEqual(await cupTimeIn(seasons, A), [[START + DAY, START + 28 * DAY]]);
  // A try again answers 200, the join and its time unchanged.
  const w2 = await (await cupPoolJoinRoute(post({ step: 'prepare', address: A, cup: null }), { ...deps, store, now: START + DAY + MIN })).json();
  assert.equal((await cupPoolJoinRoute(post({ address: A, cup: null, nonce: w2.nonce, issuedAt: w2.issuedAt, signature: SIG }), { ...deps, store, now: START + DAY + MIN })).status, 200);
  assert.deepEqual(await cupTimeIn(seasons, A), [[START + DAY, START + 28 * DAY]]);
  // Two cups at once before the season: one script wins, the other answers «another cup» — nothing taken back.
  const two = memoryCupPool(FROM, () => START - DAY);
  const [x, y] = await Promise.all([two.store.join({ address: A, cup: null, at: START - DAY }), two.store.join({ address: A, cup: 'l-club', at: START - DAY })]);
  assert.deepEqual([x, y].sort(), ['ok', 'other']);
  assert.deepEqual(await cupTimeIn(two.seasons, A), [[START, START + 28 * DAY]]);
  // A record without the season's set is no join (a store written by hand, a half-written key): not in the cup.
  const { CUP_POOL_PREFIX } = await import('./weight.ts');
  await two.call(['SET', `${CUP_POOL_PREFIX}${FROM}:joined:${B}`, JSON.stringify({ address: B, cup: null, at: START })]);
  assert.equal(await two.store.joined(B), null);
});

test('no share of RXN’s fee set — no join (it would stop cashback for a pool of nothing); the cups full — no join', async () => {
  const store = memoryCupPoolStore(FROM, () => START + DAY);
  const { deps } = joinDeps(store, { setup: setup({ shareBps: 0 }) });
  assert.equal((await (await cupPoolJoinRoute(post({ step: 'prepare', address: A, cup: null }), deps)).json()).code, 'closed');
  const { JOIN_MAX } = await import('./join.ts');
  const full = memoryCupPoolStore(FROM, () => START + DAY);
  for (let i = 0; i < JOIN_MAX; i += 1) await full.join({ address: `0x${String(i).padStart(40, '0')}`, cup: null, at: START });
  const crowded = joinDeps(full);
  assert.equal((await (await cupPoolJoinRoute(post({ step: 'prepare', address: A, cup: null }), crowded.deps)).json()).code, 'full');
  // A wallet already in gets its words again.
  assert.equal((await cupPoolJoinRoute(post({ step: 'prepare', address: `0x${'0'.repeat(40)}`, cup: null }), joinDeps(full, { recover: async () => `0x${'0'.repeat(40)}` }).deps)).status, 200);
});

/* ———— reading ———— */

const MINE = '0x7777777777777777777777777777777777777777';
const ZERO = `0x${'0'.repeat(64)}`;

/** A fill row as `userFillsByTime` gives it: a taker through RXN unless said otherwise. */
const row = (over = {}) => ({ coin: 'BTC', px: '60000.0', sz: '0.5', side: 'B', time: START + 3_600_000, fee: '19.5', builderFee: '6.0', tid: 11, feeToken: 'USDC', closedPnl: '0', oid: 101, hash: '0xa1', crossed: true, ...over });
/** The transaction that placed an order, as the explorer gives it. */
const placing = (over = {}, builder = { b: BUILDER, f: 20 }, wire = {}) => ({ hash: '0xa1', time: START + 3_600_000, user: A, error: null, action: { type: 'order', orders: [{ a: 0, b: true, p: '60000', s: '0.5', r: false, t: { limit: { tif: 'Ioc' } }, ...wire }], grouping: 'na', builder }, ...over });
/** An order read back, as `orderStatus` gives it. */
const ordered = (over = {}) => ({ coin: 'BTC', side: 'B', limitPx: '60000.0', sz: '0.0', oid: 201, timestamp: START + 3_000_000, origSz: '0.5', cloid: null, ...over });

/** Hyperliquid's public reads and its explorer, made up: the fills, the orders and the transactions a test says. */
function venue({ fills = null, txs = null, orders = {}, details = {}, fail = false, rows = null, detailsFail = false } = {}) {
  const asked = [];
  const ofA = fills ?? [
    row(),
    row({ coin: 'ETH', px: '3000.0', sz: '5', side: 'A', time: START + DAY + 3_600_000, fee: '9.75', builderFee: '3.0', tid: 12, closedPnl: '120.5', oid: 102, hash: '0xa2' }),
    row({ coin: '@107', px: '40.0', sz: '10', time: START + DAY + 7_200_000, fee: '0.2', builderFee: '0.0', tid: 13, feeToken: 'HYPE', oid: 103, hash: '0xa3' }),
  ];
  const latest = txs ?? [placing(), placing({ hash: '0xa2', time: START + DAY + 3_600_000 })];
  const info = async (body) => {
    asked.push(body.type);
    if (fail) throw new Error('down');
    if (body.type === 'userFillsByTime') return rows ? rows(body) : ofA.filter((f) => f.time >= body.startTime && f.time <= body.endTime);
    if (body.type === 'orderStatus') return orders[body.oid] ? { status: 'order', order: { order: orders[body.oid], status: 'filled', statusTimestamp: 0 } } : { status: 'unknownOid' };
    if (body.type === 'perpDexs') return [null];
    if (body.type === 'meta') return { universe: [{ name: 'BTC' }, { name: 'ETH' }] };
    throw new Error(`unexpected ${body.type}`);
  };
  const explorer = async (body) => {
    asked.push(body.type);
    if (fail) throw new Error('down');
    if (body.type === 'userDetails') return { type: 'userDetails', txs: latest };
    // The explorer answers a hash it cannot read with an empty body: the reader's JSON fails.
    if (body.type === 'txDetails') {
      if (detailsFail) throw new SyntaxError('Unexpected end of JSON input');
      return details[body.hash] ? { type: 'txDetails', tx: details[body.hash] } : { type: 'txDetails', tx: null };
    }
    throw new Error(`unexpected ${body.type}`);
  };
  return { info, explorer, asked };
}

function readDeps(store, v, over = {}) {
  return { store, setup: setup(), info: v.info, explorer: v.explorer, named: async () => () => false, room: async () => 1_000, now: () => START + 2 * DAY, ...over };
}

const TERMS = { shareBps: 3_000, partnerBps: 0, cashback: false };
const spent = (error) => error?.constructor?.name === 'Spent';

test('a fill counts only when its order is proven RXN’s — the placing transaction is the wallet’s own order with RXN’s builder', async () => {
  const store = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  const v = venue();
  const kept = await readWallet(A, readDeps(store, v), TERMS);
  assert.equal(kept.tally.fills, 2, 'spot paid RXN nothing');
  assert.equal(kept.tally.volumeMicro, 30_000 * MICRO + 15_000 * MICRO);
  assert.equal(kept.tally.unprovenMicro, 0);
  assert.equal(kept.tally.pnlMicro, 120_500_000 - 19_500_000 - 9_750_000, 'every perp fill’s result; a spot fill moves nothing');
  assert.deepEqual(kept.orders, { 101: 'rxn', 102: 'rxn' }, 'each order proven once, kept');
  assert.equal(v.asked.filter((t) => t === 'userDetails').length, 1, 'the wallet’s latest transactions read once a reading');
  assert.deepEqual(keptOf(JSON.stringify(kept)), kept);
});

test('attack — a builder of the wallet’s own, approved, traded through and taken back between two readings: its orders carry it, nothing counts', async () => {
  const store = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  const own = { b: MINE, f: 20 };
  const v = venue({ txs: [placing({}, own), placing({ hash: '0xa2', time: START + DAY + 3_600_000 }, own)] });
  const kept = await readWallet(A, readDeps(store, v), TERMS);
  assert.deepEqual([kept.tally.fills, kept.tally.volumeMicro, kept.tally.poolMicro], [0, 0, 0]);
  assert.equal(kept.tally.unprovenMicro, 0, 'not RXN’s — not even preliminary');
  assert.deepEqual(kept.orders, { 101: 'not', 102: 'not' });
  const dear = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ txs: [placing({}, { b: BUILDER, f: 50 })], fills: [row()] })), TERMS);
  assert.equal(dear.tally.fills, 0);
  const shared = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ txs: [placing({}, { b: BUILDER, f: 20, s: [{ b: MINE }] })], fills: [row()] })), TERMS);
  assert.equal(shared.tally.fills, 0);
  const others = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ txs: [placing({ user: MINE })], fills: [row()] })), TERMS);
  assert.equal(others.tally.fills, 0, 'another account’s transaction proves nothing');
});

test('attack — twins in one second: a maker of one’s own builder unproven and RXN’s taker proven by its transaction — one counted; twin takers each by their own transaction', async () => {
  const at = START + 3_600_000;
  // A maker of one's own builder, its order's placing transaction out of the window; RXN's taker, the same key, later ms.
  const f1 = row({ tid: 1, oid: 201, hash: '0xc0ffee', crossed: false, time: at + 300 });
  const f2 = row({ tid: 2, oid: 202, hash: '0xf2', crossed: true, time: at + 700 });
  const crowd = Array.from({ length: 300 }, (_, i) => placing({ hash: `0xbeef${i}`, time: at + DAY + i }, { b: MINE, f: 0 }));
  const v = venue({ fills: [f1, f2], txs: crowd, orders: { 201: ordered({ timestamp: at - 1_000 }) }, details: { '0xf2': placing({ hash: '0xf2', time: at + 700 }) } });
  const kept = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), v), TERMS);
  assert.equal(kept.tally.fills, 1, 'only RXN’s taker');
  assert.equal(kept.tally.unprovenMicro, 30_000 * MICRO);
  assert.deepEqual(kept.why, { window: 30_000 * MICRO }, 'the maker’s why: placed before RXN could see it');
  // Twin takers: one through a builder of one's own, one through RXN — each said by its own transaction.
  const t = row({ tid: 3, oid: 3, hash: '0xf03', time: at });
  const r = row({ tid: 4, oid: 4, hash: '0xf04', time: at + 100 });
  const v2 = venue({ fills: [t, r], txs: [], details: { '0xf03': placing({ hash: '0xf03' }, { b: MINE, f: 20 }), '0xf04': placing({ hash: '0xf04' }) } });
  const twins = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), v2), TERMS);
  assert.equal(twins.tally.fills, 1);
  assert.deepEqual(twins.orders, { 3: 'not', 4: 'rxn' });
});

test('a maker — its order’s moment, market, side, price and size match one transaction; two match — preliminary, never guessed', async () => {
  const maker = row({ crossed: false, hash: '0xc0ffee', oid: 201, tid: 21 });
  const own = placing({ hash: '0xa11', time: START + 3_000_000 });
  const one = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ fills: [maker], orders: { 201: ordered() }, txs: [own] })), TERMS);
  assert.equal(one.tally.fills, 1);
  const twin = placing({ hash: '0xa12', time: START + 3_000_000 }, { b: MINE, f: 20 });
  const two = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ fills: [maker], orders: { 201: ordered() }, txs: [own, twin] })), TERMS);
  assert.equal(two.tally.fills, 0);
  assert.deepEqual(two.why, { twice: 30_000 * MICRO });
  const eth = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ fills: [maker], orders: { 201: ordered({ coin: 'ETH' }) }, txs: [own] })), TERMS);
  assert.equal(eth.tally.fills, 0);
  const theirs = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ fills: [maker], orders: {}, txs: [placing({ hash: '0xc0ffee', user: MINE })] })), TERMS);
  assert.equal(theirs.tally.fills, 0, 'the counterparty’s RXN order under the maker’s hash proves nothing');
  assert.deepEqual(theirs.why, { unread: 30_000 * MICRO });
});

test('a modify that crossed the book proves neither way — preliminary, «moved»', async () => {
  const at = START + 3_600_000;
  const f = row({ tid: 1, oid: 7, hash: '0xd1', time: at });
  const modify = { hash: '0xd1', time: at, user: A, error: null, action: { type: 'batchModify', modifies: [{ oid: 7, order: { a: 0, b: true, p: '60000', s: '0.5', r: false, t: { limit: { tif: 'Gtc' } } } }] } };
  const kept = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ fills: [f], txs: [modify] })), TERMS);
  assert.equal(kept.tally.fills, 0);
  assert.deepEqual(kept.why, { moved: 30_000 * MICRO });
  assert.deepEqual(kept.orders, {}, 'never «not»: nothing kept against the order');
});

test('takers out of the explorer’s window are read one by one, as many as the weight allows — none lost, read over the next minutes', async () => {
  const fills = Array.from({ length: 60 }, (_, i) => row({ tid: i + 1, oid: i + 1, hash: `0x${(i + 1).toString(16)}f`, time: START + 3_600_000 + i * 1_000 }));
  const details = Object.fromEntries(fills.map((f) => [f.hash, placing({ hash: f.hash, time: f.time })]));
  const crowd = Array.from({ length: 300 }, (_, i) => ({ hash: `0xbeef${i}`, time: START + DAY + i, user: A, action: { type: 'cancel' } }));
  // At the cup's own 300 a minute: the page, the window, then 40 a transaction — each reading goes on from where it stopped.
  const store = memoryCupPoolStore(FROM, () => START);
  let now = START + 2 * DAY;
  const deps = readDeps(store, venue({ fills, txs: crowd, details }), { now: () => now, room: async () => 300 });
  let readings = 0;
  for (; readings < 40; readings += 1) {
    try {
      await readWallet(A, deps, TERMS);
      break;
    } catch (error) {
      if (!spent(error)) throw error;
      now += MIN;
    }
  }
  const done = await store.wallet(A);
  assert.equal(done.tally.fills, 60, `none lost, in ${readings + 1} readings`);
  assert.equal(done.tally.unprovenMicro, 0);
});

test('a fill with no hash (a take profit or stop that fired) is proven by its order; an answer the venue cannot give stops the reading there, what came before kept', async () => {
  const fired = row({ hash: ZERO, oid: 501, tid: 51, time: START + 3_600_000 });
  const own = placing({ hash: '0xe1', time: START + 3_000_000 }, { b: BUILDER, f: 20 }, { t: { trigger: { isMarket: true, triggerPx: '59000', tpsl: 'sl' } } });
  const v = venue({ fills: [fired], orders: { 501: ordered({ oid: 501 }) }, txs: [own] });
  const kept = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), v), TERMS);
  assert.equal(kept.tally.fills, 1);
  assert.equal(v.asked.includes('txDetails'), false, 'never asked for the zero hash');
  // The explorer fails on a taker's hash: the reading stops there, the fill before it counted and kept.
  const later = row({ coin: 'ETH', px: '3000.0', sz: '5', tid: 52, oid: 502, hash: '0xd0d0', time: START + 3_700_000, builderFee: '3.0' });
  const store = memoryCupPoolStore(FROM, () => START);
  await assert.rejects(readWallet(A, readDeps(store, venue({ fills: [fired, later], orders: { 501: ordered({ oid: 501 }) }, txs: [own], detailsFail: true })), TERMS), /Unexpected end of JSON input/);
  const stopped = await store.wallet(A);
  assert.equal(stopped.tally.fills, 1);
  assert.deepEqual(stopped.anchor, { at: START + 3_600_000, tid: 51 });
  // The next reading, the explorer back: on from there.
  const back = await readWallet(A, readDeps(store, venue({ fills: [fired, later], orders: { 501: ordered({ oid: 501 }) }, txs: [own], details: { '0xd0d0': placing({ hash: '0xd0d0', time: START + 3_700_000 }) } }), { now: () => START + 2 * DAY + 20 * MIN }), TERMS);
  assert.equal(back.tally.fills, 2);
});

test('a reading cut short keeps what it decided — a page that does not fit in one turn is counted over the next ones; a reading that did nothing keeps its place', async () => {
  const makers = Array.from({ length: 40 }, (_, i) => i);
  const rows = Array.from({ length: FILLS_PAGE }, (_, i) => {
    const m = i % 50 === 0 && i / 50 < 40;
    return row({ time: START + 600_000 + i * 1_000, tid: 1_000 + i, oid: 10_000 + i, hash: `0xd${i}`, crossed: !m, sz: '0.01', fee: '0.27', builderFee: m ? '0.12' : '0.0' });
  });
  const orders = Object.fromEntries(makers.map((k) => [10_000 + k * 50, ordered({ oid: 10_000 + k * 50, timestamp: START + 500_000 + k, origSz: '0.01' })]));
  const txs = makers.map((k) => placing({ hash: `0xe${k}`, time: START + 500_000 + k }, { b: BUILDER, f: 20 }, { s: '0.01' }));
  const v = venue({ rows: (body) => rows.filter((f) => f.time >= body.startTime && f.time <= body.endTime).slice(0, FILLS_PAGE), orders, txs });
  const store = memoryCupPoolStore(FROM, () => START);
  let now = START + 2 * DAY;
  const deps = readDeps(store, v, { now: () => now, room: async () => 260 });
  await assert.rejects(readWallet(A, deps, TERMS), spent);
  const first = await store.wallet(A);
  assert.ok(first.tally.fills > 0 && first.tally.fills < 40, `part counted: ${first.tally.fills}`);
  let turns = 1;
  for (; turns < 4; turns += 1) {
    now += MIN;
    try {
      await readWallet(A, deps, TERMS);
      break;
    } catch (error) {
      if (!spent(error)) throw error;
    }
  }
  const done = await store.wallet(A);
  assert.equal(done.tally.fills, 40, `every maker counted, in ${turns + 1} readings`);
  assert.ok(turns + 1 <= 3);
  // A reading out of weight before its first call counts nothing and keeps its place in the line: it is first next time.
  const idle = memoryCupPoolStore(FROM, () => START);
  await assert.rejects(readWallet(A, readDeps(idle, v, { room: async () => 20 }), TERMS), spent);
  assert.equal(await idle.wallet(A), null, 'nothing written: neither read nor tried');
  // One the venue could not answer goes to the back of the line.
  const failing = memoryCupPoolStore(FROM, () => START);
  await assert.rejects(readWallet(A, readDeps(failing, venue({ fail: true })), TERMS), /down/);
  const tried = await failing.wallet(A);
  assert.equal(tried.readAt, -1, 'freshness does not lie');
  assert.equal(tried.triedAt, START + 2 * DAY);
});

test('a wallet whose transactions outran the explorer’s window is busy — read sooner, on half the weight at most while quiet ones wait; alone, on all of it', async () => {
  const store = memoryCupPoolStore(FROM, () => START);
  const crowd = Array.from({ length: 300 }, (_, i) => placing({ hash: `0xc${i}`, time: START + 2 * DAY - 1_000 + i }));
  const maker = row({ crossed: false, hash: '0xc0ffee', oid: 401, tid: 41 });
  const v = venue({ fills: [maker], orders: { 401: ordered({ oid: 401 }) }, txs: crowd });
  const kept = await readWallet(A, readDeps(store, v), TERMS);
  assert.equal(kept.busy, true);
  assert.deepEqual(kept.why, { window: 30_000 * MICRO }, 'its order placed before the window: preliminary at once');
  const line = { address: A, joined: { address: A, cup: null, at: START }, kept };
  const quiet = { address: B, joined: { address: B, cup: null, at: START }, kept: { ...kept, busy: false } };
  assert.deepEqual(dueOf([quiet, line], START + 2 * DAY + 4 * MIN), [A], 'read again within minutes');
  assert.deepEqual(dueOf([quiet, line], START + 2 * DAY + 20 * MIN), [A, B], 'both, by when each was last tried');
  // Twelve busy wallets and thirty quiet ones: half the places a turn are the quiet ones' — none waits two hours.
  const addr = (i) => `0x${i.toString(16).padStart(40, '0')}`;
  const crowdLines = [...Array.from({ length: 12 }, (_, i) => ({ address: addr(i + 1), joined: {}, kept: { ...kept, busy: true, triedAt: -1, readAt: -1 } })), ...Array.from({ length: 30 }, (_, i) => ({ address: addr(100 + i), joined: {}, kept: { ...kept, busy: false, triedAt: -1, readAt: -1 } }))];
  const quietRead = new Set();
  let t = START + 2 * DAY;
  for (let minute = 0; minute < 120; minute += 1, t += MIN) {
    for (const a of dueOf(crowdLines, t)) {
      const l = crowdLines.find((x) => x.address === a);
      l.kept = { ...l.kept, triedAt: t };
      if (!l.kept.busy) quietRead.add(a);
    }
  }
  assert.equal(quietRead.size, 30, 'every quiet wallet read within two hours');
  // In a turn, a busy wallet out of its half gives way: the quiet one is read.
  const turnStore = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  await turnStore.join({ address: A, cup: null, at: START });
  await turnStore.join({ address: B, cup: null, at: START });
  const { freshKept } = await import('./read.ts');
  await turnStore.keep(A, { ...freshKept(A, START, TERMS), busy: true });
  const heavy = venue({ rows: () => Array.from({ length: FILLS_PAGE }, (_, i) => row({ tid: i + 1, oid: i + 1, hash: `0x${(i + 1).toString(16)}`, time: START + 3_600_000 + i, sz: '0.01', builderFee: '0.0', fee: '0.27' })), txs: [] });
  await turnOf(readDeps(turnStore, heavy, { now: () => START + 2 * DAY, room: async () => 300 }));
  assert.ok((await turnStore.wallet(B))?.readAt > 0, 'the quiet wallet was read after the busy one gave way');
  // Alone in a turn — no quiet wallet waiting —, a busy wallet may take the whole window.
  const alone = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  await alone.join({ address: A, cup: null, at: START });
  await alone.keep(A, { ...freshKept(A, START, TERMS), busy: true });
  const takers = [1, 2, 3, 4].map((k) => row({ tid: k, oid: k, hash: `0xab${k}`, time: START + 3_600_000 + k }));
  const solo = venue({ fills: takers, txs: [], details: Object.fromEntries(takers.map((f) => [f.hash, placing({ hash: f.hash, time: f.time })])) });
  await turnOf(readDeps(alone, solo, { now: () => START + 2 * DAY, room: async () => 300 }));
  assert.equal((await alone.wallet(A)).tally.fills, 4, 'four placing transactions read one by one: more than half the window');
});

test('a page of fills reserves what the wallet’s last page weighed, not the most a page may — a quiet wallet is read in a window too small for that most', async () => {
  const store = memoryCupPoolStore(FROM, () => START);
  const first = await readWallet(A, readDeps(store, venue(), { now: () => START + 2 * DAY, room: async () => 300 }), TERMS);
  assert.ok(first.rows > 0 && first.rows < 100, `its page held ${first.rows}`);
  // Minutes on, the window nearly spent by others: a page that would reserve the most (120) is refused, this one is not.
  const later = await readWallet(A, readDeps(store, venue(), { now: () => START + 2 * DAY + 20 * MIN, room: async () => 30 }), TERMS);
  assert.equal(later.readAt, START + 2 * DAY + 20 * MIN);
});

test('a history the venue no longer holds — before any anchor, a full page that starts well after the count stood marks the wallet not whole', async () => {
  const fullFrom = (from) => () => Array.from({ length: FILLS_PAGE }, (_, i) => row({ sz: '0.01', time: from + i, tid: i + 1, oid: i + 1, hash: `0x${i + 1}`, builderFee: '0.0', fee: '0.27' }));
  const late = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue({ rows: fullFrom(START + 3 * DAY) }), { now: () => START + 5 * DAY }), TERMS);
  assert.equal(late.complete, false);
  const near = venue({ rows: (body) => fullFrom(Math.max(body.startTime, START) + 1)() });
  const whole = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), near, { now: () => START + 5 * DAY }), TERMS);
  assert.equal(whole.complete, true);
  assert.ok(whole.anchor.at > START);
});

test('a hole, not a guess — the last fill read still served means nothing was lost, a pause or a burst after it marks nothing', async () => {
  const r = (time, tid) => row({ sz: '0.01', time, tid, oid: tid, hash: `0x${tid}`, builderFee: '0.0', fee: '0.27' });
  let held = [r(START + 3_600_000, 1)];
  const v = venue({ rows: (body) => held.filter((f) => f.time >= body.startTime && f.time <= body.endTime).slice(0, FILLS_PAGE) });
  const store = memoryCupPoolStore(FROM, () => START);
  let at = START + 2 * 3_600_000;
  const deps = readDeps(store, v, { now: () => at });
  assert.deepEqual((await readWallet(A, deps, TERMS)).anchor, { at: START + 3_600_000, tid: 1 });
  held = [r(START + 3_600_000, 1), ...Array.from({ length: FILLS_PAGE + 10 }, (_, i) => r(START + 6 * 3_600_000 + i, i + 2))];
  at = START + 8 * 3_600_000;
  assert.equal((await readWallet(A, deps, TERMS)).complete, true, 'a pause and a burst lose nothing');
  const store2 = memoryCupPoolStore(FROM, () => START);
  const deps2 = readDeps(store2, v, { now: () => at });
  held = [r(START + 3_600_000, 1)];
  at = START + 2 * 3_600_000;
  await readWallet(A, deps2, TERMS);
  held = Array.from({ length: FILLS_PAGE }, (_, i) => r(START + 7 * 3_600_000 + i, i + 500));
  at = START + 8 * 3_600_000;
  assert.equal((await readWallet(A, deps2, TERMS)).complete, false);
});

test('a cup closed for good is read up to its close and no further — then no wallet is due again', async () => {
  const { memoryCupPool } = await import('./store.ts');
  const { store, seasons } = memoryCupPool(FROM, () => START + 2 * DAY);
  await store.join({ address: A, cup: null, at: START });
  await seasons.close(FROM, START + DAY, START + DAY);
  assert.deepEqual(await turnOf(readDeps(store, venue())), { took: true, read: 1, failed: 0, spent: false });
  const kept = await store.wallet(A);
  assert.equal(kept.tally.fills, 1, 'the ETH fill came after the close');
  assert.equal(kept.tally.through, START + DAY - 1);
  assert.deepEqual(dueOf(await store.all(), START + 3 * DAY, 8, START + DAY), [], 'counted to the close: never due again');
});

test('one turn a minute — up to a batch of wallets; out of weight, what was counted is kept; a failed read waits; no wallet started past the turn’s time', async () => {
  const store = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  await store.join({ address: A, cup: null, at: START });
  await store.join({ address: B, cup: null, at: START });
  const deps = readDeps(store, venue());
  assert.deepEqual(await turnOf(deps), { took: true, read: 2, failed: 0, spent: false });
  assert.equal((await turnOf(deps)).took, false, 'inside the minute: no second turn');
  const tight = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  await tight.join({ address: A, cup: null, at: START });
  assert.equal((await turnOf(readDeps(tight, venue(), { room: async () => 10 }))).spent, true);
  const broken = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  await broken.join({ address: A, cup: null, at: START });
  assert.equal((await turnOf(readDeps(broken, venue({ fail: true })))).failed, 1);
  const all = await broken.all();
  assert.ok(all[0].kept.failAt !== null);
  assert.deepEqual(dueOf(all, START + 2 * DAY + MIN), []);
  const blind = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  await blind.join({ address: A, cup: null, at: START });
  assert.deepEqual(await turnOf(readDeps(blind, venue(), { named: async () => Promise.reject(new Error('no store')) })), { took: true, read: 0, failed: 0, spent: false });
  const slow = memoryCupPoolStore(FROM, () => START + 2 * DAY);
  await slow.join({ address: A, cup: null, at: START });
  await slow.join({ address: B, cup: null, at: START });
  let clock = START + 2 * DAY;
  const sv = venue();
  const lagging = { ...sv, info: async (b) => ((clock += 21_000), sv.info(b)) };
  const note = await turnOf(readDeps(slow, lagging, { now: () => clock }));
  assert.ok(note.read <= 1, JSON.stringify(note));
});

test('a late joiner counts from its join; its fills before it are not the cup’s', async () => {
  const late = await readWallet(A, readDeps(memoryCupPoolStore(FROM, () => START), venue()), TERMS, START + DAY + 3_600_000 + 1);
  assert.equal(late.tally.from, START + DAY + 3_600_000 + 1);
  assert.equal(late.tally.fills, 0, 'both fills came before the join');
  assert.equal(late.tally.cashbackMicro, 0);
});

test('terms that change count from the moment they changed — what was counted stands, nothing is read again from the start', async () => {
  const store = memoryCupPoolStore(FROM, () => START);
  const v = venue();
  const first = await readWallet(A, readDeps(store, v, { now: () => START + 3 * 3_600_000 }), TERMS);
  assert.equal(first.tally.fills, 1);
  assert.equal(first.tally.poolMicro, 1_800_000);
  const asked = v.asked.filter((t) => t === 'userFillsByTime').length;
  const later = await readWallet(A, readDeps(store, v, { now: () => START + 2 * DAY }), { ...TERMS, partnerBps: 4_000 });
  assert.equal(later.tally.fills, 2);
  assert.equal(later.tally.poolMicro, 1_800_000 + 900_000, 'the ETH fill: 30 % of $3, under what the partner leaves');
  assert.equal(later.tally.partnerMicro, 1_200_000);
  assert.equal(v.asked.filter((t) => t === 'userFillsByTime').length - asked, 1, 'read on from where it stood, once');
});

test('a cup closed for good takes no join', async () => {
  const closed = joinDeps(memoryCupPoolStore(FROM, () => START + DAY), { closed: true });
  assert.equal((await (await cupPoolJoinRoute(post({ step: 'prepare', address: B, cup: null }), closed.deps)).json()).code, 'closed');
});

test('the ceiling of joins — a join past it is taken back at once', async () => {
  const full = memoryCupPoolStore(FROM, () => START + DAY);
  assert.equal(await full.join({ address: A, cup: null, at: START }, 1), 'ok');
  assert.equal(await full.join({ address: B, cup: null, at: START }, 1), 'full');
  assert.equal(await full.joined(B), null);
  assert.equal(await full.joinedCount(), 1);
  assert.equal(await full.join({ address: A, cup: null, at: START }, 1), 'ok', 'a wallet in already stays in');
});

/* ———— the board and the clock ———— */

test('the board — the cup each wallet signed for; terms from when they changed; the pool under RXN’s income; review only once all are counted', async () => {
  const now = START + 12 * DAY;
  const store = memoryCupPoolStore(FROM, () => now);
  const s = setup();
  await seedFixtures(store, s, now);
  const lines = await store.all();
  const main = boardOf(lines, fixtureNamed, null, s, now, null);
  const community = boardOf(lines, fixtureNamed, FIXTURE_COMMUNITY.code, s, now, null);
  const inMain = new Set(main.rows.map((r) => r.address));
  assert.ok(community.rows.length > 0 && main.rows.length > 0);
  assert.ok(community.rows.every((r) => !inMain.has(r.address)), 'a wallet plays in one cup');
  for (const b of [main, community]) {
    assert.ok(b.pool.poolMicro + b.pool.cashbackMicro + b.pool.partnerMicro <= b.pool.earnedMicro);
    assert.equal(b.rows.reduce((sum, r) => sum + r.prizeMicro, 0), b.paidMicro);
    assert.equal(b.pool.poolMicro % CUP_POOL.stepMicro, 0);
  }
  assert.ok(community.pool.partnerMicro > 0, 'a community’s players keep the partners’ most back');
  assert.ok(main.rows.some((r) => r.miss === 'incomplete'), 'a history not whole is listed, not placed');
  // RXN reported no income: the pool waits, the volume stands.
  const noIncome = boardOf(lines, fixtureNamed, null, s, now, {});
  assert.equal(noIncome.pool.poolMicro, 0);
  assert.ok(noIncome.pool.heldMicro > 0);
  assert.equal(noIncome.pool.volumeMicro, main.pool.volumeMicro);
  // Another share than the wallets were counted at: it counts from now on; what was counted stands, nothing read again.
  const unset = boardOf(lines, fixtureNamed, null, setup({ shareBps: 0 }), now, null);
  assert.equal(unset.rows.length, main.rows.length);
  assert.equal(unset.pool.volumeMicro, main.pool.volumeMicro);
  assert.equal(boardOf(lines, fixtureNamed, null, s, START + 40 * DAY, null).phase, 'settling', 'past the end, not all counted to the last day');
  // Every wallet counted to the last day: in review.
  const counted = lines.map((l) => (l.kept ? { ...l, kept: { ...l.kept, tally: { ...l.kept.tally, through: START + 28 * DAY - 1 } } } : l)).filter((l) => l.kept);
  assert.equal(boardOf(counted, fixtureNamed, null, s, START + 40 * DAY, null).phase, 'review');
  // A row says why its trades were not proven; a cup closed for good says when.
  assert.ok(main.rows.some((r) => r.unprovenMicro > 0 && r.why === 'window'));
  assert.equal(boardOf(lines, fixtureNamed, null, s, now, null, new Set(), START + 5 * DAY).closedAt, START + 5 * DAY);
  assert.equal(fixtureAddress(3), '0xffffffffffffffffffffffffffffff0000000003');
  // Kept and read back only for its season, cup and share.
  const kept = JSON.parse(JSON.stringify(main));
  assert.ok(keptBoardOf(kept, s, null));
  assert.equal(keptBoardOf(kept, setup({ shareBps: 2_000 }), null), null);
  assert.equal(keptBoardOf(kept, s, 'demo-desk'), null);
});

test('the clock — closed without its secret, refused with a wrong one; a run reads every season still to read, whatever the switch says, and keeps every cup’s board', async () => {
  const req = (auth) => new Request('https://rxn.gg/api/cron/cup-pool', { headers: auth ? { authorization: `Bearer ${auth}` } : {} });
  const now = START + 3 * DAY;
  const store = memoryCupPoolStore(FROM, () => now);
  await store.join({ address: A, cup: null, at: START });
  const wire = { setup: setup(), store, communities: [L_CLUB], named: async () => () => false, income: async () => ({}), closedAt: null };
  const readers = async () => [readDeps(store, venue(), { now: () => now })];
  const silent = () => {};
  assert.equal((await cupPoolCronRoute(req(null), { open: async () => wire, readers, now, log: silent }, {})).status, 503);
  assert.equal((await cupPoolCronRoute(req('nope'), { open: async () => wire, readers, now, log: silent }, { CRON_SECRET: 'yes' })).status, 401);
  const ran = await cupPoolCronRoute(req('yes'), { open: async () => wire, readers, now, log: silent }, { CRON_SECRET: 'yes' });
  assert.equal(ran.status, 200);
  const answer = await ran.json();
  assert.equal(answer.ran, true);
  assert.equal(answer.read, 1);
  assert.equal(answer.cups, 2);
  assert.ok(await store.board('main'));
  assert.ok(await store.board('l-club'));
  assert.equal((await (await cupPoolCronRoute(req('yes'), { open: async () => null, now, log: silent }, { CRON_SECRET: 'yes' })).json()).ran, false, 'off here, nothing to read');
  // Switched off, a season still to read: read all the same, no board drawn.
  const off = memoryCupPoolStore(FROM, () => now);
  await off.join({ address: A, cup: null, at: START, shareBps: 3_000 });
  const read = await (await cupPoolCronRoute(req('yes'), { open: async () => null, readers: async () => [readDeps(off, venue(), { now: () => now, setup: setup({ shareBps: 0 }) })], now, log: silent }, { CRON_SECRET: 'yes' })).json();
  assert.equal(read.read, 1);
  assert.equal((await off.wallet(A)).terms.shareBps, 3_000, 'at the share its join named');
  assert.equal(await off.board('main'), null);
  // Named closed, the close not written yet: nothing read, and the next run tries again.
  const quiet = memoryCupPoolStore(FROM, () => now);
  await quiet.join({ address: A, cup: null, at: START });
  const shut = { ...wire, setup: setup({ mode: 'closed' }), store: quiet };
  const quietReaders = async () => [readDeps(quiet, venue(), { now: () => now })];
  assert.equal((await cupPoolCronRoute(req('yes'), { open: async () => shut, readers: quietReaders, now, log: silent }, { CRON_SECRET: 'yes' })).status, 503);
  assert.equal(await quiet.wallet(A), null);
  // Closed: the boards drawn, saying so; the wallets read up to the close.
  const closed = await (await cupPoolCronRoute(req('yes'), { open: async () => ({ ...shut, closedAt: START + 2 * DAY }), readers: quietReaders, now, log: silent }, { CRON_SECRET: 'yes' })).json();
  assert.equal(closed.closed, true);
  assert.equal((await quiet.board('main')).closedAt, START + 2 * DAY);
  await drawBoards(wire, now);
});
