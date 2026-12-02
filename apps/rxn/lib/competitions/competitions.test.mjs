import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { DEFAULT_COMPETITION_RULES, tallyFrom } from '../../engine/competition.ts';
import { formatOf } from '../../i18n/format.ts';
import { getT } from '../../i18n/server.ts';
import { memoryRedis } from '../memory-redis.ts';
import { checksum, recoverSigner } from '../partners/recover.ts';
import { memoryPartnerStore } from '../partners/store.ts';
import { fixtureAccount, fixtureCompetitions, fixtureWallet, seedFixtures } from './fixtures.ts';
import { competitionRoute, LIMITS, makeWay, partnerFor } from './http.ts';
import { daysOf, joinable, joinBlock, nameOf, parseCompetition, periodOf, phaseOf } from './model.ts';
import { BATCH, budgeted, builderVolumes, dueOf, FAIL_WAIT_MS, FILL_PAGE, FINAL_AFTER_MS, FRESH_MS, GIVE_UP_MS, hyperliquidAccount, hyperliquidLive, PAGES_PER_WALLET, RESERVE, SPENT, tableOf, weightOf } from './read.ts';
import { competitionMessageOf } from './sign.ts';
import { competitionsOpen, competitionStoreOf, JOIN_SCRIPT, KEEP_SCRIPT, MAX_MEMBERS, memoryCompetitionStore, openCompetitionStore, redisCompetitionStore, REFUND_SCRIPT, SPEND_SCRIPT } from './store.ts';
import { pageView, shortOf } from './view.ts';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = Date.parse('2026-11-12T10:00:00Z');
const cup = (over = {}) => ({ code: 'night-cup', name: 'Night Cup', partner: null, from: '2026-11-10', to: '2026-11-16', rules: DEFAULT_COMPETITION_RULES, at: NOW - DAY, closedAt: null, ...over });
const W = (n) => `0x${n.toString(16).padStart(40, '0')}`;
/** A whole reading of a made-up account, as the made-up reader gives it. */
const whole = (address, from) => {
  const read = { ...tallyFrom(from), caughtUp: true, settled: true };
  return { progress: { from, fills: read, funding: read }, account: fixtureAccount(address), spent: false };
};
/** The builder's days of a period, every wallet `usd` a day, the days that are out (before `through`, both in). */
const daysThrough = (through, usd = 1_000) => async (days, addresses) => {
  const out = days.filter((d) => d <= through).map((day) => ({ day, traders: Object.fromEntries(addresses.map((a) => [a, typeof usd === 'function' ? usd(a) : usd])) }));
  return { days: out, through: out.at(-1)?.day ?? null };
};

/**
 * Redis in memory with the store's own scripts (`rxncomp:*`) done here in JavaScript as Redis runs them — all at once: every
 * command waits for the one before (one script is never cut in two by another), as a Redis server does.
 */
function scriptedRedis(clock) {
  const r = memoryRedis(clock);
  const num = (v) => Number(v ?? 0);
  const run = async ([name, ...rest]) => {
    const n = String(name).toUpperCase();
    if (n === 'HEXISTS') return (await r.call(['HGET', rest[0], rest[1]])) === null ? 0 : 1;
    if (n === 'SISMEMBER') return ((await r.call(['SMEMBERS', rest[0]])) ?? []).includes(String(rest[1])) ? 1 : 0;
    if (n === 'EXISTS') return r.kv.has(String(rest[0])) && (await r.call(['GET', rest[0]])) !== null ? 1 : 0;
    if (n === 'INCRBY' || n === 'DECRBY') {
      const next = num(await r.call(['GET', rest[0]])) + (n === 'INCRBY' ? 1 : -1) * Number(rest[1]);
      await r.call(['SET', rest[0], String(next)]);
      return next;
    }
    if (n !== 'EVAL' || !String(rest[0]).startsWith('-- rxncomp:')) return r.call([name, ...rest]);
    const [script, count, ...more] = rest.map(String);
    const keys = more.slice(0, Number(count));
    const args = more.slice(Number(count));
    const len = async (k) => ((await r.call(['HGETALL', k])) ?? []).length / 2;
    if (script === JOIN_SCRIPT) {
      if ((await run(['HEXISTS', keys[0], args[0]])) === 1) return 1;
      if ((await run(['SISMEMBER', keys[1], args[0]])) === 1) return 2;
      if ((await len(keys[0])) >= Number(args[2])) return 0;
      await r.call(['HSET', keys[0], args[0], args[1]]);
      return 1;
    }
    if (script === KEEP_SCRIPT) {
      let kept = 0;
      for (let i = 0; i < args.length; i += 2) if ((await run(['HEXISTS', keys[0], args[i]])) === 1) kept += Number(await r.call(['HSET', keys[1], args[i], args[i + 1]])) >= 0 ? 1 : 0;
      return kept;
    }
    if (script === REFUND_SCRIPT) return (await run(['EXISTS', keys[0]])) === 1 ? run(['DECRBY', keys[0], args[0]]) : 0;
    if (script === SPEND_SCRIPT) {
      const used = await run(['INCRBY', keys[0], args[0]]);
      if (used > Number(args[1])) {
        await run(['DECRBY', keys[0], args[0]]);
        return 0;
      }
      return 1;
    }
    throw new Error(`no script ${script.split('\n')[0]}`);
  };
  let line = Promise.resolve();
  const call = (command) => {
    const next = line.then(() => run(command));
    line = next.catch(() => {});
    return next;
  };
  return { ...r, call };
}

test('a competition kept: a name tidied to one line, the whole shape checked', () => {
  assert.equal(nameOf('<b>Cup</b>\n'), 'bCup/b');
  assert.equal(parseCompetition(JSON.parse(JSON.stringify(cup()))).code, 'night-cup');
  assert.equal(parseCompetition({ ...cup(), name: ' Night Cup' }), null, 'a name kept only as tidied');
  assert.equal(parseCompetition({ ...cup(), partner: 'RXN' }), null);
});

test('the period: soon, live, ended by whole UTC days; joining until the last day is over, and not once closed', () => {
  const c = cup();
  assert.deepEqual(periodOf(c), { start: Date.parse('2026-11-10T00:00:00Z'), end: Date.parse('2026-11-17T00:00:00Z') });
  assert.equal(phaseOf(c, Date.parse('2026-11-09T23:59:59Z')), 'soon');
  assert.equal(phaseOf(c, Date.parse('2026-11-16T23:59:59Z')), 'live');
  assert.equal(phaseOf(c, Date.parse('2026-11-17T00:00:00Z')), 'ended');
  assert.equal(daysOf(c).length, 7);
  assert.equal(joinable(c, NOW), true);
  assert.equal(joinable({ ...c, closedAt: NOW }, NOW), false);
  assert.equal(joinable(c, Date.parse('2026-11-17T00:00:00Z')), false);
  // The last day: no whole day left to count a new wallet's volume — joining has closed, said as such.
  assert.equal(joinBlock(c, Date.parse('2026-11-15T23:59:59Z')), null);
  assert.equal(joinBlock(c, Date.parse('2026-11-16T00:00:00Z')), 'lastDay');
  assert.equal(joinBlock(c, Date.parse('2026-11-17T00:00:00Z')), 'ended');
  assert.equal(joinBlock({ ...c, closedAt: NOW }, NOW), 'closed');
  assert.equal(joinBlock(cup({ from: '2026-11-20', to: '2026-11-20' }), NOW), null, 'a one-day competition before its day: open');
});

test('the words a wallet signs: what the table shows, and the partner’s own words when the join carries a partner', () => {
  const base = { kind: 'join', code: 'night-cup', partner: null, address: checksum(W(1)), host: 'rxn.gg', nonce: '0123456789abcdef', issuedAt: '2026-11-12T10:00:00.000Z' };
  const plain = competitionMessageOf(base);
  assert.match(plain, /^rxn\.gg wants you to sign in with your Ethereum account:\n0x/);
  assert.match(plain, /shortened, with my volume on RXN, PnL after fees and drawdown/);
  assert.match(plain, /No transaction, no approval, no gas\./);
  assert.doesNotMatch(plain, /partner link/);
  assert.match(competitionMessageOf({ ...base, partner: 'nightdesk' }), /I joined RXN by the partner link rxn\.gg\/r\/nightdesk\. The partner sees my address shortened/);
  assert.match(competitionMessageOf({ ...base, kind: 'leave' }), /Take my address off/);
  assert.match(plain, /URI: https:\/\/rxn\.gg\/c\/night-cup/);
});

for (const [name, make] of [
  ['memory', () => memoryCompetitionStore(() => NOW)],
  ['Redis', () => redisCompetitionStore(scriptedRedis(() => NOW).call)],
]) {
  test(`the ${name} store: a word once, each wallet once and at most ${MAX_MEMBERS} even all at once, readings only for those in, a turn, a budget`, async () => {
    const store = make();
    assert.equal(await store.create(cup()), 'ok');
    assert.equal(await store.create({ ...cup(), name: 'Other' }), 'taken');
    assert.equal((await store.get('night-cup')).name, 'Night Cup');
    await store.join('night-cup', W(2).toUpperCase().replace('0X', '0x'), NOW + 1);
    await store.join('night-cup', W(1), NOW);
    await store.join('night-cup', W(1), NOW + 5);
    assert.deepEqual(await store.members('night-cup'), [{ address: W(1), at: NOW }, { address: W(2), at: NOW + 1 }]);
    assert.equal(await store.isMember('night-cup', W(1).toUpperCase().replace('0X', '0x')), true);
    assert.equal(await store.isMember('night-cup', W(3)), false);
    await store.putReadings('night-cup', { [W(1)]: { readAt: NOW, account: fixtureAccount(W(1)) }, [W(3)]: { readAt: NOW, account: fixtureAccount(W(3)) } });
    assert.deepEqual(Object.keys(await store.readings('night-cup')), [W(1)], 'a wallet not in gets no row');
    await store.leave('night-cup', W(1), true);
    assert.deepEqual((await store.members('night-cup')).map((m) => m.address), [W(2)]);
    assert.deepEqual(await store.readings('night-cup'), {});
    // Left after the start: never back. Left before it: free to come back.
    assert.equal(await store.hasLeft('night-cup', W(1)), true);
    assert.equal(await store.join('night-cup', W(1), NOW + 9), 'left');
    await store.join('night-cup', W(4), NOW);
    await store.leave('night-cup', W(4), false);
    assert.equal(await store.join('night-cup', W(4), NOW + 9), 'ok');
    await store.leave('night-cup', W(4), false);
    // A reading that lands after the wallet left: not written (the privacy policy's «your row is gone»).
    await store.putReadings('night-cup', { [W(1)]: { readAt: NOW, account: fixtureAccount(W(1)) } });
    assert.deepEqual(await store.readings('night-cup'), {});
    // Every place taken at once by more than there are: never more than the most.
    const answers = await Promise.all(Array.from({ length: MAX_MEMBERS + 10 }, (_, i) => store.join('night-cup', W(1_000 + i), NOW)));
    assert.equal((await store.members('night-cup')).length, MAX_MEMBERS);
    assert.equal(answers.filter((a) => a === 'full').length, 11, 'the one already in keeps its place');
    assert.equal(await store.join('night-cup', W(2), NOW), 'ok', 'one already in stays in');
    assert.equal(await store.close('night-cup', NOW), true);
    assert.equal((await store.get('night-cup')).closedAt, NOW);
    assert.equal(await store.turn('refresh:night-cup', 60_000), true);
    assert.equal(await store.turn('refresh:night-cup', 60_000), false);
    assert.equal(await store.hit('sign:a', 1, 60_000, NOW), true);
    assert.equal(await store.hit('sign:a', 1, 60_000, NOW), false);
    // The minute's budget: all of a weight or none of it; what was not used comes back.
    const minute = await store.spend(500, 600, NOW);
    assert.ok(minute);
    assert.equal(await store.spend(120, 600, NOW), null);
    await store.refund(minute, 100);
    assert.ok(await store.spend(120, 600, NOW));
    assert.ok(await store.spend(500, 600, NOW + 60_000), 'a new minute, a new budget');
    // What comes back to a minute already gone makes nothing: no key left below zero.
    await store.refund('budget:read:7', 50);
    assert.ok(await store.spend(600, 600, 7 * 60_000), 'a minute never spent is whole, not 650');
    // The join checks spend their own budget: a crowd of joins leaves the tables theirs.
    const t0 = NOW + 9 * 60_000;
    assert.ok(await store.spend(200, 200, t0, 'join'));
    assert.equal(await store.spend(20, 200, t0, 'join'), null);
    assert.ok(await store.spend(600, 600, t0, 'read'));
    assert.equal(await store.remove('night-cup'), true);
    assert.equal(await store.get('night-cup'), null);
    assert.deepEqual(await store.list(), []);
    assert.deepEqual(await store.members('night-cup'), []);
  });
}

test('the scripts hold at once what must: a place, never for one that left, a row only for one still in, a minute’s weight', () => {
  assert.match(JOIN_SCRIPT, /HEXISTS[^]*SISMEMBER[^]*HLEN[^]*HSET/);
  assert.match(REFUND_SCRIPT, /EXISTS[^]*DECRBY/);
  assert.match(KEEP_SCRIPT, /HEXISTS[^]*HSET/);
  assert.match(SPEND_SCRIPT, /INCRBY[^]*DECRBY/);
});

test('the switch: closed unless RXN_COMPETITIONS=open with a Redis; fixtures never on a deployment; the desk writes whenever there is a Redis', () => {
  const redis = { UPSTASH_REDIS_REST_URL: 'https://example.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' };
  assert.equal(competitionsOpen({}), false);
  assert.equal(competitionsOpen({ RXN_COMPETITIONS: 'open' }), false);
  assert.equal(competitionsOpen(redis), false);
  assert.equal(competitionsOpen({ ...redis, RXN_COMPETITIONS: 'open' }), true);
  assert.equal(openCompetitionStore(redis), null);
  assert.ok(competitionStoreOf(redis), 'the desk can make one before the pages open');
  assert.equal(competitionsOpen({ RXN_COMPETITIONS: 'fixtures' }), true);
  for (const VERCEL_ENV of ['production', 'preview']) {
    assert.equal(competitionsOpen({ RXN_COMPETITIONS: 'fixtures', VERCEL_ENV }), false);
    assert.equal(competitionStoreOf({ RXN_COMPETITIONS: 'fixtures', VERCEL_ENV }), null);
    assert.equal(competitionStoreOf({ VERCEL_ENV }, true), null, 'the desk’s fixtures never on a deployment');
  }
});

/* ———— the door ———— */

const post = (body, headers = {}) => {
  const text = JSON.stringify(body);
  return new Request('https://rxn.gg/api/competitions', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': 'same-origin', ...headers }, body: text });
};

async function setup(over = {}) {
  const store = memoryCompetitionStore(() => NOW);
  const partners = memoryPartnerStore();
  const host = privateKeyToAccount(generatePrivateKey());
  await partners.claim({ code: 'nightdesk', address: host.address.toLowerCase(), at: NOW - 10 * DAY });
  await store.create(cup({ partner: 'nightdesk', ...over }));
  const deps = { store, partners, live: async () => 'live', idle: async () => 'idle', recover: recoverSigner, checksum, now: NOW, onVercel: false };
  return { store, partners, host, deps };
}

async function signed(deps, account, kind = 'join', code = 'night-cup') {
  const prepared = await competitionRoute(deps, post({ step: 'prepare', kind, code, address: account.address.toLowerCase() }));
  if (prepared.status !== 200) return prepared;
  const words = await prepared.json();
  const signature = await account.signMessage({ message: words.message });
  return competitionRoute(deps, post({ kind, code, address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature }));
}

test('over HTTP: a join signed by the wallet puts it on the table and joins the partner’s link — told; a leave takes it off', async () => {
  const { store, partners, host, deps } = await setup();
  const t = privateKeyToAccount(generatePrivateKey());
  const prepared = await (await competitionRoute(deps, post({ step: 'prepare', kind: 'join', code: 'night-cup', address: t.address.toLowerCase() }))).json();
  assert.match(prepared.message, /rxn\.gg\/r\/nightdesk/, 'the words name the partner');
  assert.equal(prepared.address, t.address, 'EIP-55 as a sign-in wants');
  const r = await signed(deps, t);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, joined: true });
  assert.deepEqual((await store.members('night-cup')).map((m) => m.address), [t.address.toLowerCase()]);
  const joins = (await partners.log()).joins;
  assert.deepEqual(joins.map((j) => [j.referee, j.code, j.source, j.told]), [[t.address.toLowerCase(), 'nightdesk', 'direct', true]]);
  // The partner's own wallet joins the table, never its own link.
  assert.equal((await signed(deps, host)).status, 200);
  assert.equal((await partners.log()).joins.length, 1);
  assert.equal(await partnerFor(partners, cup({ partner: 'nightdesk' }), host.address), null);
  const left = await signed(deps, t, 'leave');
  assert.deepEqual(await left.json(), { ok: true, joined: false });
  assert.deepEqual((await store.members('night-cup')).map((m) => m.address), [host.address.toLowerCase()]);
  // Left after the start: −35 % on day ten cannot be wiped by leaving and joining again.
  const back = await signed(deps, t);
  assert.equal((await back.json()).code, 'left');
  assert.match((await (await competitionRoute(deps, post({ step: 'prepare', kind: 'leave', code: 'night-cup', address: t.address }))).json()).message, /Once it has started, this address cannot join it again/);
});

test('over HTTP: before the start a leave is free; a signed message is taken once', async () => {
  const { store, deps } = await setup({ from: '2026-11-14', to: '2026-11-20' });
  const t = privateKeyToAccount(generatePrivateKey());
  assert.equal((await signed(deps, t)).status, 200);
  assert.equal((await signed(deps, t, 'leave')).status, 200);
  assert.equal((await signed(deps, t)).status, 200, 'not started yet: back in');
  // The same words and signature sent twice: the second changes nothing.
  const words = await (await competitionRoute(deps, post({ step: 'prepare', kind: 'leave', code: 'night-cup', address: t.address }))).json();
  const body = { kind: 'leave', code: 'night-cup', address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature: await t.signMessage({ message: words.message }) };
  assert.equal((await competitionRoute(deps, post(body))).status, 200);
  await store.join('night-cup', t.address, NOW);
  const again = await competitionRoute(deps, post(body));
  assert.equal((await again.json()).code, 'stale');
  assert.equal(await store.isMember('night-cup', t.address), true);
});

test('over HTTP: closed is a 404; only from this site, only fresh and only the wallet’s own signature; no join once over or full', async () => {
  const { store, deps } = await setup();
  const t = privateKeyToAccount(generatePrivateKey());
  const closed = await competitionRoute({ ...deps, store: null }, post({ step: 'prepare', kind: 'join', code: 'night-cup', address: t.address }));
  assert.equal(closed.status, 404);
  assert.equal((await closed.json()).code, 'closed');
  assert.equal((await competitionRoute(deps, post({ step: 'prepare', kind: 'join', code: 'night-cup', address: t.address }, { 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await (await competitionRoute(deps, post({ step: 'prepare', kind: 'join', code: 'no-such', address: t.address }))).json()).code, 'unknown');
  // Another wallet's signature over these words is not this wallet's.
  const words = await (await competitionRoute(deps, post({ step: 'prepare', kind: 'join', code: 'night-cup', address: t.address }))).json();
  const other = privateKeyToAccount(generatePrivateKey());
  const forged = await competitionRoute(deps, post({ kind: 'join', code: 'night-cup', address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature: await other.signMessage({ message: words.message }) }));
  assert.equal((await forged.json()).code, 'signer');
  // Ten minutes on, the same signature is stale.
  const sig = await t.signMessage({ message: words.message });
  const stale = await competitionRoute({ ...deps, now: NOW + 11 * 60_000 }, post({ kind: 'join', code: 'night-cup', address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature: sig }));
  assert.equal((await stale.json()).code, 'stale');
  assert.equal((await store.members('night-cup')).length, 0);
  // Over: no join, a leave still goes.
  const over = { ...deps, now: Date.parse('2026-11-17T00:00:01Z') };
  assert.equal((await (await signed(over, t)).json()).code, 'over');
  await store.close('night-cup', NOW);
  assert.equal((await (await signed(deps, t)).json()).code, 'over');
  assert.equal((await signed(deps, t, 'leave')).status, 200);
});

test('over HTTP: no join on the last day — no whole day is left to count; a full competition makes way for a live wallet by letting go of a thin one', async () => {
  const { store, deps } = await setup();
  const t = privateKeyToAccount(generatePrivateKey());
  const last = { ...deps, now: Date.parse('2026-11-16T09:00:00Z') };
  const r = await competitionRoute(last, post({ step: 'prepare', kind: 'join', code: 'night-cup', address: t.address }));
  assert.equal((await r.json()).code, 'late');
  // Full, and one of the 300 is thin (no fill in its period, under $100): looked at again, still idle — it makes way.
  for (let n = 1; n <= MAX_MEMBERS; n += 1) await store.join('night-cup', W(n), NOW - DAY);
  const thin = (n, readAt) => ({ [W(n)]: { readAt, account: { ...fixtureAccount(W(n)), fills: 0, thin: true } } });
  await store.putReadings('night-cup', { ...thin(5, NOW - HOUR), [W(6)]: { readAt: NOW, account: fixtureAccount(W(6)) } });
  const looked = [];
  assert.equal((await signed({ ...deps, idle: async (a) => (looked.push(a), 'idle') }, t)).status, 200);
  assert.deepEqual(looked, [W(5)], 'a fresh look first');
  assert.equal(await store.isMember('night-cup', W(5)), false, 'the thin one made way');
  assert.equal(await store.hasLeft('night-cup', W(5)), false, 'not barred: it may come back with money');
  assert.equal((await store.members('night-cup')).length, MAX_MEMBERS);
  assert.equal(await makeWay(store, 'night-cup', async () => 'idle'), false, 'no thin one left');
  assert.equal((await (await signed(deps, privateKeyToAccount(generatePrivateKey()))).json()).code, 'full');
  // A thin reading that is old: the fresh look finds money came in or a trade — it stays, and the next one is looked at.
  await store.putReadings('night-cup', { ...thin(7, NOW - 3 * HOUR), ...thin(8, NOW - 2 * HOUR) });
  const fresh = (answers) => async (a) => answers[a];
  assert.equal(await makeWay(store, 'night-cup', fresh({ [W(7)]: 'active', [W(8)]: 'idle' })), true);
  assert.equal(await store.isMember('night-cup', W(7)), true, 'active since: never let go');
  assert.equal(await store.isMember('night-cup', W(8)), false);
  // No budget for the look, or Hyperliquid silent: nobody is let go.
  await store.join('night-cup', W(8), NOW);
  await store.putReadings('night-cup', thin(9, NOW - 4 * HOUR));
  assert.equal(await makeWay(store, 'night-cup', async () => 'spent'), false);
  assert.equal(await makeWay(store, 'night-cup', async () => { throw new Error('down'); }), false);
  assert.equal(await store.isMember('night-cup', W(9)), true);
  // A wallet with a fill in its period is never a candidate, whatever its old reading said.
  await store.putReadings('night-cup', { [W(9)]: { readAt: NOW - 5 * HOUR, account: { ...fixtureAccount(W(9)), fills: 2, thin: true } }, [W(7)]: { readAt: NOW, account: fixtureAccount(W(7)) } });
  const asked = [];
  assert.equal(await makeWay(store, 'night-cup', async (a) => (asked.push(a), 'idle')), false);
  assert.deepEqual(asked, []);
});

test('over HTTP: tries are counted per caller before any signature is looked at', async () => {
  const { deps } = await setup();
  const t = privateKeyToAccount(generatePrivateKey());
  let last;
  for (let i = 0; i <= LIMITS.caller; i += 1) last = await competitionRoute(deps, post({ step: 'prepare', kind: 'join', code: 'night-cup', address: t.address }));
  assert.equal(last.status, 429);
  assert.equal((await last.json()).code, 'busy');
});

test('over HTTP: a new wallet must be a live account on Hyperliquid first; only a join takes a place; checks are counted per caller', async () => {
  const { store, deps } = await setup();
  const t = privateKeyToAccount(generatePrivateKey());
  const asked = [];
  const as = (answer) => ({ ...deps, live: async (a) => (asked.push(a), typeof answer === 'function' ? answer() : answer) });
  assert.equal((await (await signed(as('empty'), t)).json()).code, 'empty');
  assert.equal((await (await signed(as('spent'), t)).json()).code, 'busy');
  assert.equal((await (await signed(as(() => { throw new Error('down'); }), t)).json()).code, 'venue');
  assert.equal((await store.members('night-cup')).length, 0);
  assert.equal((await signed(as('live'), t)).status, 200);
  assert.deepEqual(asked, Array(4).fill(t.address.toLowerCase()));
  // One already in is not asked again.
  assert.equal((await signed(as('empty'), t)).status, 200);
  assert.equal(asked.length, 4);
  // Empty wallets take none of the competition's places: a real one still gets in after them (from another caller).
  const fresh = await setup();
  const ip = () => ({ ...fresh.deps, onVercel: true, live: async () => 'empty' });
  const from = (n) => ({ 'x-real-ip': `10.0.0.${n}` });
  const signedFrom = async (deps, account, headers) => {
    const words = await (await competitionRoute(deps, post({ step: 'prepare', kind: 'join', code: 'night-cup', address: account.address }, headers))).json();
    return competitionRoute(deps, post({ kind: 'join', code: 'night-cup', address: words.address, nonce: words.nonce, issuedAt: words.issuedAt, signature: await account.signMessage({ message: words.message }) }, headers));
  };
  const codes = [];
  for (let i = 0; i < LIMITS.live + 1; i += 1) codes.push((await (await signedFrom(ip(), privateKeyToAccount(generatePrivateKey()), from(1))).json()).code);
  assert.deepEqual(codes, [...Array(LIMITS.live).fill('empty'), 'busy'], 'so many checks a caller');
  const real = await signedFrom({ ...fresh.deps, onVercel: true }, privateKeyToAccount(generatePrivateKey()), from(2));
  assert.equal(real.status, 200);
  // Live wallets do take places: past the competition's in ten minutes, busy.
  for (let i = 0; i < LIMITS.joins; i += 1) await fresh.store.hit('join:night-cup', LIMITS.joins, 600_000, NOW);
  const r = await signedFrom({ ...fresh.deps, onVercel: true }, privateKeyToAccount(generatePrivateKey()), from(3));
  assert.equal((await r.json()).code, 'busy');
});

/* ———— reading Hyperliquid, gently ———— */

const fillRow = (time, oid = time) => ({ coin: 'BTC', px: '100000', sz: '0.01', side: 'B', time, dir: 'Close Long', fee: '0.5', builderFee: '0.2', feeToken: 'USDC', closedPnl: '3', startPosition: '0.01', hash: '0x', oid, tid: oid });

test('the budget: a call reserves its most, gives back what it did not use, and none is made past the minute’s', async () => {
  const store = memoryCompetitionStore(() => NOW);
  const answers = { userFillsByTime: Array.from({ length: 30 }, (_, i) => fillRow(NOW - i)), portfolio: [['week', {}]] };
  const pay = budgeted(async (body) => answers[body.type], store, () => NOW, 200);
  assert.equal((await pay({ type: 'userFillsByTime' }, RESERVE.fills, true)).length, 30);
  // 30 rows weigh 20 + 2: the rest of the 120 reserved came back.
  assert.equal(weightOf(30), 22);
  assert.ok(await store.spend(200 - 22, 200, NOW));
  assert.equal(await pay({ type: 'portfolio' }, RESERVE.portfolio, false), SPENT);
  assert.equal(RESERVE.fills, 120);
  assert.equal(RESERVE.funding, 45);
  // A call that fails costs its base only.
  const other = memoryCompetitionStore(() => NOW);
  await assert.rejects(budgeted(async () => { throw new Error('down'); }, other, () => NOW, 200)({ type: 'userFunding' }, RESERVE.funding, true));
  assert.ok(await other.spend(180, 200, NOW));
});

test('a wallet read on from where it stopped: at most a few pages a turn, a page the budget cannot pay waits, the whole period never again', async () => {
  const store = memoryCompetitionStore(() => NOW);
  const start = Date.parse('2026-11-10T00:00:00Z');
  const asked = [];
  // 7,000 fills in the period: four pages of 2,000 (each starts at the last one's last millisecond); funding one short page.
  const fills = Array.from({ length: 7_000 }, (_, i) => fillRow(start + 1_000 + i * 10, i + 1));
  const info = async (body) => {
    asked.push([body.type, body.startTime]);
    if (body.type === 'userFillsByTime') return fills.filter((f) => f.time >= body.startTime && f.time <= body.endTime).slice(0, FILL_PAGE);
    if (body.type === 'userFunding') return [{ time: start + 1, delta: { type: 'funding', coin: 'BTC', usdc: '-0.5', szi: '0.01', fundingRate: '0.0001' } }];
    return [['week', { accountValueHistory: [[start, '1000'], [NOW, '1100']], pnlHistory: [[start, '0'], [NOW, '100']], vlm: '1' }]];
  };
  const read = hyperliquidAccount(budgeted(info, store, () => NOW, 10_000));
  const one = await read(W(7), start, NOW, start + 7 * DAY, null);
  assert.equal(one.account, null, 'three pages a turn: not whole yet');
  assert.equal(asked.length, PAGES_PER_WALLET);
  assert.equal(one.progress.fills.count, 3 * FILL_PAGE - 2, 'the row at a page’s last millisecond comes again and counts once');
  const two = await read(W(7), start, NOW, start + 7 * DAY, one.progress);
  assert.equal(two.progress.fills.count, 7_000);
  assert.ok(two.account);
  assert.equal(two.account.closedUsd, Math.round((7_000 * (3 - 0.5) - 0.5) * 100) / 100);
  assert.equal(two.account.pnlUsd, 100, 'never more than the account’s own');
  // The next turn reads only what came since: one short page of fills, one of funding, the portfolio.
  asked.length = 0;
  const three = await read(W(7), start, NOW, start + 7 * DAY, two.progress);
  assert.deepEqual(asked.map(([type]) => type), ['userFillsByTime', 'userFunding', 'portfolio']);
  assert.equal(asked[0][1], two.progress.fills.cursor);
  assert.equal(three.progress.fills.count, 7_000);
  // No budget: the reading stops where it is, nothing lost.
  const poor = hyperliquidAccount(budgeted(info, memoryCompetitionStore(() => NOW), () => NOW, 100));
  const stopped = await poor(W(7), start, NOW, start + 7 * DAY, null);
  assert.deepEqual([stopped.spent, stopped.account, stopped.progress.fills.count], [true, null, 0]);
  await assert.rejects(hyperliquidAccount(budgeted(async () => ({ error: 'x' }), store, () => NOW, 10_000))(W(7), start, NOW, start + 7 * DAY, null));
  // Live or empty: one portfolio.
  assert.equal(await hyperliquidLive(budgeted(info, store, () => NOW, 10_000))(W(7)), 'live');
  assert.equal(await hyperliquidLive(budgeted(async () => [['allTime', { accountValueHistory: [[1, '0']], pnlHistory: [], vlm: '0' }]], store, () => NOW, 10_000))(W(8)), 'empty');
});

test('the table: the never-read first, a turn a minute, at most a batch; what did not answer waits; the budget stops a turn', async () => {
  const store = memoryCompetitionStore(() => NOW);
  const c = cup();
  await store.create(c);
  for (let n = 1; n <= BATCH + 3; n += 1) await store.join(c.code, W(n), NOW - 3 * DAY - n);
  const read = [];
  const account = async (address, from) => {
    read.push(address);
    if (address === W(2)) throw new Error('timeout');
    return whole(address, from);
  };
  const one = await tableOf({ store, account, volumes: daysThrough('2026-11-11', 2_500), now: NOW }, c);
  assert.equal(read.length, BATCH);
  assert.equal(one.members, BATCH + 3);
  assert.equal(one.rows.filter((r) => r.why === 'waiting').length, 3 + 1, 'three not read yet, one that did not answer');
  assert.equal(one.volumeThrough, '2026-11-11');
  assert.ok(one.rows.filter((r) => r.rank !== null).every((r) => r.volumeUsd === 5_000), 'two days out of the three so far');
  await tableOf({ store, account, volumes: daysThrough('2026-11-11'), now: NOW }, c);
  assert.equal(read.length, BATCH, 'the same minute: no turn');
  const readings = await store.readings(c.code);
  const members = await store.members(c.code);
  assert.deepEqual(dueOf(c, members, readings, NOW + 60_000).sort(), [W(9), W(10), W(11)].sort(), 'the one that failed waits');
  assert.ok(dueOf(c, members, readings, NOW + FAIL_WAIT_MS).includes(W(2)));
  assert.equal(dueOf(c, members, readings, NOW + FRESH_MS).length, BATCH);
  // A turn whose budget runs out stops: the rest wait for the next.
  const fresh = memoryCompetitionStore(() => NOW);
  await fresh.create(c);
  for (let n = 1; n <= BATCH; n += 1) await fresh.join(c.code, W(n), NOW - DAY);
  let calls = 0;
  await tableOf({ store: fresh, account: async (a, from) => (calls += 1, { ...whole(a, from), account: null, spent: true }), volumes: daysThrough('2026-11-11'), now: NOW }, c);
  assert.equal(calls, 4, 'the first four at once, then no more');
});

test('a late joiner counts from the moment it joined: its account from then, its volume from its first whole day, «counting» till then', async () => {
  const store = memoryCompetitionStore(() => NOW);
  const c = cup();
  await store.create(c);
  await store.join(c.code, W(1), Date.parse('2026-11-08T12:00:00Z'));
  await store.join(c.code, W(2), Date.parse('2026-11-12T08:30:00Z'));
  await store.join(c.code, W(3), Date.parse('2026-11-11T20:00:00Z'));
  const from = {};
  const table = await tableOf({ store, account: async (a, f) => ((from[a] = f), whole(a, f)), volumes: daysThrough('2026-11-12'), now: NOW }, c);
  assert.equal(from[W(1)], Date.parse('2026-11-10T00:00:00Z'), 'joined before the start: from the start');
  assert.equal(from[W(2)], Date.parse('2026-11-12T08:30:00Z'), 'from the very moment, not the morning before it');
  assert.equal(from[W(3)], Date.parse('2026-11-11T20:00:00Z'));
  const row = (a) => table.rows.find((r) => r.address === a);
  assert.equal(row(W(1)).volumeUsd, 3_000);
  assert.equal(row(W(3)).volumeUsd, 1_000, 'from its first whole day: not the day it joined on');
  assert.equal(row(W(2)).volumeUsd, null);
  assert.equal(row(W(2)).why, 'waiting', 'counting until its first whole day is out, not «under the floor»');
});

test('the first day of a competition: no builder file out yet — everyone is counting', async () => {
  const store = memoryCompetitionStore(() => NOW);
  const c = cup({ from: '2026-11-12', to: '2026-11-18' });
  await store.create(c);
  await store.join(c.code, W(1), NOW - HOUR);
  const table = await tableOf({ store, account: async (a, f) => whole(a, f), volumes: daysThrough('2026-11-11'), now: NOW }, c);
  assert.equal(table.volumeThrough, null);
  assert.equal(table.rows[0].why, 'waiting');
  const view = pageView(table, null, { t: getT('en', 'competitions'), f: formatOf('en') }, NOW);
  assert.equal(view.rows[0].why, 'Counting…');
});

test('a week’s competition: read for the last time an hour after its end, final only with every figure the rule needs; never read after giving up', async () => {
  const store = memoryCompetitionStore(() => NOW);
  const c = cup({ from: '2026-11-03', to: '2026-11-09' });
  const { end } = periodOf(c);
  await store.create(c);
  await store.join(c.code, W(1), end - 5 * DAY);
  await store.join(c.code, W(2), end - 5 * DAY);
  // Read half an hour after the end — not final: the last samples may not be out — then due again at the hour, fresh or not.
  const before = { [W(1)]: { readAt: end + 30 * 60_000, account: fixtureAccount(W(1)) }, [W(2)]: { readAt: end + 30 * 60_000, account: fixtureAccount(W(2)) } };
  await store.putReadings(c.code, before);
  const members = await store.members(c.code);
  assert.deepEqual(dueOf(c, members, before, end + 40 * 60_000), [], 'fresh');
  assert.deepEqual(dueOf(c, members, before, end + FINAL_AFTER_MS).sort(), [W(1), W(2)], 'the final reading is due at once');
  const unreadable = (a, f) => ({ ...whole(a, f), account: { ...fixtureAccount(a), returnBps: null, capitalUsd: null } });
  await tableOf({ store, account: async (a, f) => (a === W(1) ? whole(a, f) : unreadable(a, f)), volumes: daysThrough('2026-11-09'), now: end + FINAL_AFTER_MS }, c);
  const after = await store.readings(c.code);
  assert.equal(after[W(1)].final, true);
  assert.equal(after[W(2)].final, undefined, 'its figures are not all there: not final');
  assert.deepEqual(dueOf(c, members, after, end + FINAL_AFTER_MS + FRESH_MS), [W(2)]);
  assert.deepEqual(dueOf(c, members, after, end + GIVE_UP_MS), [], 'two days on: left as it stands');
  // Before the first day nothing is read.
  assert.deepEqual(dueOf(cup({ from: '2026-11-13', to: '2026-11-14' }), members, {}, NOW), []);
});

test('volume on RXN: the builder’s days the overview read whole, each with only the wallets asked for', async () => {
  const files = {
    '2026-11-10': { v: 1, day: '2026-11-10', status: 'ok', traders: { [W(1)]: [1_000, 0.2, 3], [W(3)]: [9, 0, 1] } },
    '2026-11-11': { v: 1, day: '2026-11-11', status: 'ok', traders: { [W(1).toUpperCase().replace('0X', '0x')]: [500.5, 0.1, 1] } },
    '2026-11-12': { v: 1, day: '2026-11-12', status: 'none', traders: {} },
  };
  const stats = { files: async (days) => days.map((d) => files[d] ?? null) };
  assert.deepEqual(await builderVolumes(stats)(['2026-11-10', '2026-11-11', '2026-11-12'], [W(1), W(2)]), {
    days: [
      { day: '2026-11-10', traders: { [W(1)]: 1_000 } },
      { day: '2026-11-11', traders: { [W(1)]: 500.5 } },
    ],
    through: '2026-11-11',
  });
  assert.equal(await builderVolumes(null)(['2026-11-10'], [W(1)]), null);
});

/* ———— the page ———— */

test('the page in words: every address shortened, a loss as plain as a gain, why each one is unranked, the rules of this competition', async () => {
  const store = memoryCompetitionStore(() => NOW);
  await seedFixtures(store, NOW);
  const c = await store.get('nightdesk-cup');
  const members = (await store.members(c.code)).map((m) => m.address);
  const volumes = daysThrough('2026-11-11', (a) => (members.indexOf(a) % 4 === 0 ? 100 : 20_000));
  const table = await tableOf({ store, account: async (a, f) => whole(a, f), volumes, now: NOW }, c);
  const say = { t: getT('en', 'competitions'), f: formatOf('en') };
  const view = pageView(table, 'rxn.gg/r/nightdesk', say, NOW);
  const text = JSON.stringify(view);
  for (const m of await store.members(c.code)) {
    assert.ok(!text.includes(m.address), 'never a whole address');
    assert.ok(view.rows.some((r) => r.trader === shortOf(m.address)));
  }
  assert.equal(view.status, `Live · ends ${say.f.date(Date.parse(`${c.to}T00:00:00Z`), { month: 'short', day: 'numeric', timeZone: 'UTC' })}`);
  assert.equal(view.people, '17 traders');
  assert.equal(view.rankedBy, 'Ranked by return');
  assert.ok(view.rows.some((r) => r.why === 'Under $1,000 on RXN'));
  assert.ok(view.rows.some((r) => r.return.startsWith('−') && r.up === false), 'a loss stands as one');
  assert.ok(view.rows.some((r) => r.return.startsWith('+') && r.up === true));
  assert.ok(view.rules.includes('To be ranked: at least $1,000 traded on RXN in the period.'));
  assert.ok(view.rules.includes('You count from the moment you join: PnL from then, volume on RXN from your first whole UTC day.'));
  assert.ok(view.rules.includes('A row needs a live account: at least $100 in it or a trade. One with no trade in the period and under $100 now is not counted.'));
  const thin = pageView({ ...table, rows: [{ ...table.rows[0], rank: null, why: 'thin' }] }, null, say, NOW);
  assert.equal(thin.rows[0].why, 'Not counted: no trade yet and under $100');
  assert.ok(view.rules.includes('A drawdown deeper than 25% is not ranked.'));
  assert.equal(view.joinable, true);
  assert.equal(view.block, null);
  assert.equal(pageView(table, null, say, Date.parse(`${c.to}T08:00:00Z`)).block, 'lastDay');
  // In Ukrainian: the language's own figures and words.
  const uk = pageView(table, null, { t: getT('uk', 'competitions'), f: formatOf('uk') }, NOW);
  assert.equal(uk.people, '17 трейдерів');
  assert.equal(uk.rankedBy, 'Рейтинг за дохідністю');
  // Before the start: the people, no reasons; the ended one stays as it ended, no join.
  const soon = await tableOf({ store, account: async (a, f) => whole(a, f), volumes, now: NOW }, await store.get('kiyo-volume-week'));
  const soonView = pageView(soon, null, say, NOW);
  assert.ok(soonView.rows.length === 4 && soonView.rows.every((r) => r.why === null && r.rank === '—'));
  assert.deepEqual(soonView.notes, ['The table fills from the first day. Join now to be on it.']);
  const ended = pageView(await tableOf({ store, account: async (a, f) => whole(a, f), volumes, now: NOW }, await store.get('delta-sprint')), null, say, NOW);
  assert.equal(ended.joinable, false);
});

test('the fixtures: three competitions around now, made-up wallets, the same figures every run', () => {
  const list = fixtureCompetitions(NOW);
  assert.deepEqual(list.map((c) => phaseOf(c, NOW)), ['live', 'soon', 'ended']);
  for (const c of list) assert.ok(parseCompetition(c), c.code);
  assert.deepEqual(fixtureAccount(fixtureWallet(3)), fixtureAccount(fixtureWallet(3)));
  assert.match(fixtureWallet(12), /^0x[0-9a-f]{40}$/);
});

test('the page never imports the trading code or signs: the wallet only discovers and signs words', () => {
  const live = readFileSync(new URL('../../components/competitions/Live.tsx', import.meta.url), 'utf8');
  const client = readFileSync(new URL('./client.ts', import.meta.url), 'utf8');
  for (const text of [live, client]) {
    assert.doesNotMatch(text, /components\/trading|lib\/trading|engine\/(?:signing|intent|actions|agent-key)|viem/);
    assert.doesNotMatch(text, /eth_sendTransaction|eth_signTypedData/);
  }
  assert.match(client, /personal_sign/);
});
