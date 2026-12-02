/**
 * Where the Assistant keeps its credits, and that its keys stay its own: its own Upstash when the deployment names one,
 * else the site's project store under the `rxnai:` prefix — which no other feature of any app here writes. And the day's
 * dollars hold for answers under way: answers in parallel cannot pass the ceiling together.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { AI_KEY_ROOT, aiPrefixOf, aiRedisOf, aiSettings, missingOf } from './config.ts';
import { fakeClient } from './fake.ts';
import { fixtureInfo } from './fixtures.ts';
import { askRoute, meRoute, ownerReport } from './http.ts';
import { sessionValue, whoOf } from './session.ts';
import { AI_PREFIX, memoryAiStore, redisAiStore } from './store.ts';

const OWN = { RXN_AI_REDIS_URL: 'https://own.upstash.io', RXN_AI_REDIS_TOKEN: 'own-token' };
const KV = { KV_REST_API_URL: 'https://project.upstash.io', KV_REST_API_TOKEN: 'kv-token' };

test('the store: the Assistant’s own Upstash first, else the site’s project store, else none', () => {
  assert.deepEqual(aiRedisOf({ ...OWN, ...KV }), { url: 'https://own.upstash.io', token: 'own-token', shared: false }, 'its own wins');
  assert.deepEqual(aiRedisOf(KV), { url: 'https://project.upstash.io', token: 'kv-token', shared: true }, 'the project’s, shared');
  assert.deepEqual(aiRedisOf({ UPSTASH_REDIS_REST_URL: 'https://u.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' }), { url: 'https://u.upstash.io', token: 't', shared: true }, 'Upstash’s own names too');
  assert.deepEqual(aiRedisOf({ RXN_AI_REDIS_URL: 'https://own.upstash.io', ...KV }), { url: 'https://project.upstash.io', token: 'kv-token', shared: true }, 'an own address without its token is no store');
  assert.equal(aiRedisOf({ KV_REST_API_URL: 'http://project.upstash.io', KV_REST_API_TOKEN: 'kv-token' }), null, 'never plain http');
  assert.equal(aiRedisOf({ KV_REST_API_URL: 'https://project.upstash.io' }), null, 'never without a token');
  assert.equal(aiRedisOf({}), null);
});

test('production opens with the project’s store alone: the key, the secret and KV are all it needs', () => {
  const base = { VERCEL: '1', VERCEL_ENV: 'production', RXN_AI: 'on', ANTHROPIC_API_KEY: 'k', RXN_AI_SECRET: 's'.repeat(32) };
  assert.equal(missingOf(aiSettings(base)), 'no RXN_AI_REDIS_URL nor KV_REST_API_URL');
  assert.equal(missingOf(aiSettings({ ...base, ...KV })), null);
  assert.equal(aiSettings({ ...base, ...KV }).redis?.shared, true);
  assert.equal(missingOf(aiSettings({ ...base, ...KV, RXN_AI_SECRET: 's'.repeat(31) })), 'no RXN_AI_SECRET', 'a short secret is none');
});

test('the prefix: Production’s keys, a preview’s and this machine’s apart', () => {
  assert.equal(AI_KEY_ROOT, AI_PREFIX);
  assert.equal(aiPrefixOf('production'), 'rxnai:');
  assert.equal(aiPrefixOf('preview'), 'rxnai:preview:');
  assert.equal(aiPrefixOf(undefined), 'rxnai:local:');
  assert.equal(aiPrefixOf(' '), 'rxnai:local:');
});

/** A Redis that answers every command plausibly and keeps the names of the keys each one touched. */
function recordingRedis() {
  const keys = new Set();
  const call = async (command) => {
    const [name, ...rest] = command.map(String);
    if (name === 'EVAL') {
      const n = Number(rest[1]);
      for (const k of rest.slice(2, 2 + n)) keys.add(k);
      if (rest[0].startsWith('-- rxnai:balance')) return [0, 0, 0, 0, 0];
      if (rest[0].startsWith('-- rxnai:trial')) return 'granted';
      return 1;
    }
    keys.add(rest[0]);
    if (name === 'SET') return 'OK';
    if (name === 'GET' || name === 'GETDEL') return null;
    if (name === 'LRANGE' || name === 'HGETALL') return [];
    return 1;
  };
  return { call, keys };
}

test('every key the Assistant’s store writes or reads starts with its prefix', async () => {
  for (const prefix of [aiPrefixOf('production'), aiPrefixOf('preview')]) {
    const { call, keys } = recordingRedis();
    const s = redisAiStore(call, undefined, prefix);
    const now = Date.parse('2026-12-01T12:00:00Z');
    const who = 'w'.repeat(16);
    await s.balance(who, now);
    await s.grantTrial(who, { tenths: 1500, until: now + 1, ipKey: 'net', costMicro: 1, perDay: 200, monthMicro: 1e9, now });
    const r = await s.reserve(who, 10, now);
    await s.settle(who, r ?? 'r', { at: now, kind: 'spend', tenths: 5 });
    await s.release(who, 'r', { at: now, kind: 'refund', tenths: 0 });
    await s.journal(who, 10);
    await s.hit('ask:all', 600, 60_000, now);
    await s.count('guest:net', 86_400_000, now);
    await s.pausedUntil(who, now);
    await s.pause(who, now + 60_000, now);
    await s.tally('2026-12-01', { costMicro: 5, heldMicro: -5 });
    await s.day('2026-12-01');
    await s.holdDay('2026-12-01', { heldMicro: 5, guestHeldMicro: 5 }, { dayMicro: 10, guestMicro: 10 });
    await s.propose(who, { at: now, id: 't_1' });
    await s.once('nonce:abc', 60_000, now);
    await s.take('nonce:abc', now);
    await s.put('card:t_1', '{}', 60_000, now);
    await s.get('card:t_1', now);
    assert.ok(keys.size > 10, `${keys.size} keys seen`);
    for (const k of keys) assert.ok(k.startsWith(prefix), `${k} outside ${prefix}`);
    if (prefix !== 'rxnai:') for (const k of keys) assert.ok(!/^rxnai:(acct|res|log|hit|day|pause|prop|once|kept|trial):/.test(k), `${k} would be Production's`);
  }
});

/* ------------------------------------------------- no other feature writes rxnai: -- */

const HERE = dirname(fileURLToPath(import.meta.url));
const APPS = join(HERE, '..', '..', '..');
/* Build output, packages and assets: no feature's own code there. */
const SKIP = new Set(['node_modules', '.next', '.git', 'dist', 'build', 'out', '.turbo', 'coverage', 'target', '.gradle', 'public', 'assets', 'content']);

function* sources(dir) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (SKIP.has(e.name)) continue;
    const path = join(dir, e.name);
    if (e.isDirectory()) yield* sources(path);
    else if (e.isFile() && /\.(ts|tsx|mts|mjs|js|cjs)$/.test(e.name) && !/\.test\.mjs$/.test(e.name)) yield path;
  }
}

test('no other feature of any app here writes under rxnai:, and no other prefix covers it', () => {
  const mine = join(HERE) + sep;
  const others = [];
  const prefixes = new Set();
  let files = 0;
  /* Where a store's keys are written: the site's server code and scripts, and every other app here — never the pages'
     components, the chart, the engine or the translations, which reach no store. */
  const roots = readdirSync(APPS, { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => (e.name === 'rxn' ? ['lib', 'app', 'scripts'].map((d) => join(APPS, 'rxn', d)) : [join(APPS, e.name)]));
  for (const file of roots.flatMap((root) => [...sources(root)])) {
    files += 1;
    const text = readFileSync(file, 'utf8');
    const rel = relative(APPS, file);
    const inAi = file.startsWith(mine);
    for (const m of text.matchAll(/['"`](rxn[a-z0-9-]*:)/g)) {
      if (!inAi) prefixes.add(m[1]);
      if (!inAi && m[1].startsWith('rxnai')) others.push(`${rel}: ${m[1]}`);
    }
  }
  assert.ok(files > 1000, `${files} source files read`);
  assert.deepEqual(others, [], 'rxnai: is the Assistant’s alone');
  /* Another feature's prefix that the Assistant's keys would fall under — a scan or a sweep of it would take them. */
  const covering = [...prefixes].filter((p) => AI_KEY_ROOT.startsWith(p) || p.startsWith(AI_KEY_ROOT));
  assert.deepEqual(covering, []);
  assert.ok(prefixes.has('rxn:'), 'the scan sees the other features’ prefixes');
});

/* ------------------------------------------------------- the day's dollars hold -- */

const SECRET = 'a'.repeat(40);
const NOW = Date.parse('2026-11-05T12:00:00Z');

/** The scripted model, each turn waiting until it is let go — answers under way stay under way. */
function heldClient() {
  const inner = fakeClient();
  let open;
  const gate = new Promise((resolve) => (open = resolve));
  return { client: { turn: async (t, onText) => (await gate, inner.turn(t, onText)) }, go: () => open() };
}

function deps(over = {}) {
  return {
    settings: aiSettings({ RXN_AI: 'on', RXN_AI_MODEL: 'fake', RXN_AI_STORE: 'memory', RXN_AI_LOCAL: '1', RXN_AI_SECRET: SECRET, RXN_AI_PERCENT: '100', RXN_AI_DAY_USD: '50', RXN_AI_GUEST_DAY_USD: '1' }),
    store: memoryAiStore(),
    client: fakeClient(),
    info: fixtureInfo(() => NOW),
    allDexes: true,
    now: () => NOW,
    recover: async () => null,
    checksum: (a) => a,
    onVercel: true,
    news: async () => [],
    trialsOn: false,
    ...over,
  };
}

const ask = (ip) =>
  new Request('https://rxn.gg/api/ai', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', 'x-real-ip': ip, 'x-vercel-ip-country': 'DE' }, body: JSON.stringify({ text: 'What is funding on ETH?', market: 'ETH', locale: 'en' }) });

test('the guests’ dollar a day holds for answers in parallel: each holds its most before the model, gives it back after', async () => {
  const { client, go } = heldClient();
  const d = deps({ client });
  const day = new Date(NOW).toISOString().slice(0, 10);
  /* A guest's Quick answer on Sonnet holds at most 4 × 16 000 input and 4 × 1 500 output: $0.188. A dollar holds five. */
  const started = [];
  for (let i = 0; i < 7; i += 1) started.push(await askRoute(d, ask(`10.${i}.0.1`)));
  const statuses = started.map((r) => r.status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 503, 503], 'five under way; the sixth and seventh would pass the dollar together');
  assert.equal((await started[5].json()).error, 'dayCap');
  const held = await d.store.day(day);
  assert.equal(held.heldMicro, 5 * 188_000);
  assert.equal(held.guestHeldMicro, 5 * 188_000);
  go();
  for (const r of started.slice(0, 5)) await r.text();
  const after = await d.store.day(day);
  assert.equal(after.heldMicro, 0, 'every hold given back');
  assert.equal(after.guestHeldMicro, 0);
  assert.ok(after.guestCostMicro > 0 && after.guestCostMicro < 1e6, `what they cost: ${after.guestCostMicro} µ$`);
  assert.equal(after.actions, 5);
  /* Settled, they cost a fraction of what they held: the next guest asks again. */
  const next = await askRoute(d, ask('10.9.0.1'));
  assert.equal(next.status, 200);
  await next.text();
});

const signedIn = (address) => `__Host-rxn_ai=${sessionValue(SECRET, address, NOW + 3_600_000)}`;
const askAs = (ip, cookie) =>
  new Request('https://rxn.gg/api/ai', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', 'x-real-ip': ip, 'x-vercel-ip-country': 'DE', cookie }, body: JSON.stringify({ text: 'What is funding on ETH?', market: 'ETH', locale: 'en' }) });
const ADDRESS = '0x00000000000000000000000000000000000000a1';
const DAY = new Date(NOW).toISOString().slice(0, 10);

test('a day past its five dollars refuses before anything of the person is spent: no guest answer counted, nothing held', async () => {
  const d = deps({ settings: aiSettings({ RXN_AI: 'on', RXN_AI_MODEL: 'fake', RXN_AI_STORE: 'memory', RXN_AI_LOCAL: '1', RXN_AI_SECRET: SECRET, RXN_AI_PERCENT: '100' }) });
  assert.equal(d.settings.dayUsd, 5, 'unset, the day is five dollars');
  assert.equal(d.settings.guestDayUsd, 1, 'and the guests’ one');
  await d.store.tally(DAY, { costMicro: 4_900_000 });
  const res = await askRoute(d, ask('10.1.0.1'));
  assert.equal(res.status, 503, '$4.90 spent: an answer that may cost $0.19 would pass $5');
  assert.equal((await res.json()).error, 'dayCap');
  const sums = await d.store.day(DAY);
  assert.equal(sums.heldMicro ?? 0, 0, 'a refused hold holds nothing — and gives nothing back');
  assert.equal(sums.guestHeldMicro ?? 0, 0);
  const me = await (await meRoute(d, new Request('https://rxn.gg/api/ai/me', { headers: { 'sec-fetch-site': 'same-origin', 'x-real-ip': '10.1.0.1', 'x-vercel-ip-country': 'DE' } }))).json();
  assert.equal(me.guestLeft, 3, 'no free answer taken by the refusal');
});

test('a signed-in person: no credits held and no free answer taken when the day refuses', async () => {
  const d = deps();
  const who = whoOf(SECRET, ADDRESS);
  await d.store.grantTrial(who, { tenths: 1500, until: NOW + 86_400_000, ipKey: 'x', costMicro: 0, perDay: 200, monthMicro: 1e12, now: NOW });
  await d.store.tally(DAY, { costMicro: 49_900_000 });
  const res = await askRoute(d, askAs('10.3.0.1', signedIn(ADDRESS)));
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'dayCap');
  const b = await d.store.balance(who, NOW);
  assert.equal(b.reserved, 0, 'no credits held for an answer never asked');
  assert.equal(b.available, 1500);

  /* No credits, a free answer's turn — but the guests' dollar is spent: no free answer counted, the day's hold given back whole. */
  const poor = deps();
  const pwho = whoOf(SECRET, ADDRESS);
  await poor.store.tally(DAY, { guestCostMicro: 950_000 });
  const out = await askRoute(poor, askAs('10.4.0.1', signedIn(ADDRESS)));
  assert.equal(out.status, 402);
  assert.equal((await out.json()).error, 'zero');
  assert.equal(await poor.store.count(`free:${pwho}`, 86_400_000, NOW), 0, 'the free answer is still there');
  const sums = await poor.store.day(DAY);
  assert.equal(sums.heldMicro, 0, 'held, then given back');
  assert.equal(sums.guestHeldMicro ?? 0, 0, 'the guests’ hold was refused: nothing to give back');
});

test('the hold and the check are one step; a store that fails holds nothing and never takes the day below zero', async () => {
  const s = memoryAiStore();
  const caps = { dayMicro: 1_000_000, guestMicro: 500_000 };
  assert.equal(await s.holdDay(DAY, { heldMicro: 600_000 }, caps), true);
  assert.equal(await s.holdDay(DAY, { heldMicro: 600_000 }, caps), false, 'the second would pass the dollar');
  assert.equal((await s.day(DAY)).heldMicro, 600_000, 'the refused one left nothing');
  assert.equal(await s.holdDay(DAY, { guestHeldMicro: 400_000 }, caps), true, 'the guests’ ceiling is read only for a guest’s hold');
  assert.equal(await s.holdDay(DAY, { guestHeldMicro: 200_000 }, caps), false);

  const failing = deps();
  const store = failing.store;
  let given = 0;
  failing.store = { ...store, holdDay: async () => Promise.reject(new Error('redis is down')), tally: async (dd, f) => ((given += Object.hasOwn(f, 'heldMicro') ? 1 : 0), store.tally(dd, f)) };
  const down = await askRoute(failing, ask('10.2.0.1'));
  assert.equal(down.status, 503);
  assert.equal((await down.json()).error, 'busy');
  assert.equal(given, 0, 'nothing held, nothing given back');
  assert.equal((await store.day(DAY)).heldMicro ?? 0, 0);
});

test('the operator’s report shows what is held now', async () => {
  const s = memoryAiStore();
  await s.holdDay(DAY, { heldMicro: 188_000, guestHeldMicro: 188_000 }, { dayMicro: 5e6, guestMicro: 1e6 });
  const [today] = await ownerReport(s, NOW, 1);
  assert.equal(today.heldUsd, 0.188);
  assert.equal(today.guestHeldUsd, 0.188);
});
