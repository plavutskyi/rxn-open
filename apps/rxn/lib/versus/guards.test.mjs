import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { weekOf } from '../../engine/versus.ts';
import * as client from './client.ts';
import * as page from './page.ts';
import * as serve from './serve.ts';
import * as store from './store.ts';

/**
 * Versus's guards: a refusal that says what happened, a salt of its own, a wallet's join in one step, a fill at a
 * mid no older than a moment, one address per week's card, and none of its styles where it is off.
 */

const H = 3_600_000;
const DAY = 24 * H;
const MON = Date.UTC(2026, 10, 16);
const WEEK = weekOf(MON);
const NOW = MON + 2 * DAY + 10 * H + 17 * 60_000;
const SITE = 'https://rxn.gg';
const LOCALES = ['en', 'es', 'fr', 'id', 'ja', 'ko', 'pt', 'ru', 'tr', 'uk', 'vi', 'zh'];
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

const post = (path, body, headers = {}) => new Request(`${SITE}${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...headers } });
const boardOf = (rows) => ({ week: WEEK, at: Math.floor(NOW / H) * H, over: false, rows, ranked: rows.length, everyone: new Map(rows.map((r) => [r.id, r])), waiting: 0, entrants: rows.length, hold: null, best: null, worst: null });
/** No prize this week: nothing asks Hyperliquid for a wallet's age, and no past board is read. */
const NO_PRIZE = { prize: () => null, walletAge: async () => assert.fail('no wallet is read without a prize'), boardAt: async () => assert.fail('no past board without a prize') };
const deps = (over = {}) => ({ on: true, store: store.memoryVersusStore(), board: async () => boardOf([]), mids: async () => ({ BTC: 100_000, ETH: 3_000, SOL: 150 }), now: NOW, onVercel: false, salt: 's'.repeat(40), recover: async () => null, ...NO_PRIZE, ...over });
const auth = (e) => ({ 'x-versus-id': e.id, 'x-versus-key': e.key });

describe('a refusal says what happened', () => {
  it('a week a ceiling stopped is «stopped» even for a close; the loss limit at live prices is «loss»', async () => {
    const d = deps();
    const e = await (await serve.joinRoute(d, post('/api/versus/join', {}))).json();
    assert.equal((await serve.orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 2_500 }, auth(e)))).status, 201);
    const row = { id: e.id, kind: 'person', name: 'x', signed: false, wallet: null, place: 1, run: { ended: 'LOSS_LIMIT', curve: [] } };
    const stopped = { ...d, board: async () => boardOf([row]) };
    assert.equal((await (await serve.orderRoute(stopped, post('/api/versus/order', { coin: 'BTC', close: true }, auth(e)))).json()).refused, 'stopped');
    const falling = { ...d, now: NOW + 60_000, mids: async () => ({ BTC: 95_000, ETH: 3_000, SOL: 150 }) };
    assert.equal((await (await serve.orderRoute(falling, post('/api/versus/order', { coin: 'ETH', side: 'buy', usd: 100 }, auth(e)))).json()).refused, 'loss');
    assert.equal((await serve.orderRoute(falling, post('/api/versus/order', { coin: 'BTC', close: true }, auth(e)))).status, 201, 'a close still goes through');
  });
  it('the page knows each refusal, and says no close where none can be made', async () => {
    for (const error of ['loss', 'crowded', 'walletOnly', 'stopped']) assert.equal(client.errorOf(200, { error }), error);
    const en = (await import('../../i18n/messages/en/versus.ts')).default;
    assert.doesNotMatch(en.play.refused.stopped, /close/i, 'a stopped week holds nothing to close');
    assert.match(en.play.refused.loss, /loss limit/i);
    assert.match(en.play.refused.loss, /close|lower/i);
    for (const locale of LOCALES) {
      const words = (await import(`../../i18n/messages/${locale}/versus.ts`)).default;
      for (const key of ['loss', 'crowded', 'walletOnly', 'stopped']) assert.equal(typeof words.play.refused[key], 'string', `${locale}: ${key}`);
    }
  });
});

describe('the salt is a secret of Versus’s own, and the week is in a wallet’s hash', () => {
  it('on Vercel only RXN_VERSUS_SALT, never the store’s token; on a person’s machine, one of its own', () => {
    assert.equal(serve.versusSaltOf({ VERCEL: '1', KV_REST_API_TOKEN: 'a-token-of-the-store-long-enough-to-pass' }), null);
    assert.equal(serve.versusSaltOf({ VERCEL: '1', UPSTASH_REDIS_REST_TOKEN: 'a-token-of-the-store-long-enough-to-pass' }), null);
    assert.equal(serve.versusSaltOf({ VERCEL: '1', RXN_VERSUS_SALT: 'short' }), null, 'too short to be a secret');
    const salt = 'f'.repeat(64);
    assert.equal(serve.versusSaltOf({ VERCEL: '1', RXN_VERSUS_SALT: ` ${salt} ` }), salt);
    assert.equal(typeof serve.versusSaltOf({}), 'string');
    assert.doesNotMatch(read('lib/versus/http.ts'), /REST_API_TOKEN|REDIS_REST_TOKEN/, 'the deps read no token of the store');
  });
  it('without a salt nothing joins or fills', async () => {
    const d = deps({ salt: null });
    assert.equal((await serve.joinRoute(d, post('/api/versus/join', {}))).status, 503);
    assert.equal((await serve.orderRoute(d, post('/api/versus/order', { coin: 'BTC', side: 'buy', usd: 100 }, { 'x-versus-id': 'a'.repeat(16), 'x-versus-key': 'b'.repeat(43) }))).status, 503);
  });
  it('a wallet’s hash is the week’s own: the same wallet in two weeks is two hashes no one can match', () => {
    const address = `0x${'ab'.repeat(20)}`;
    const salt = 'f'.repeat(64);
    assert.equal(serve.walletHashOf(address, salt, '2026-11-16'), serve.walletHashOf(address.toUpperCase().replace('0X', '0x'), salt, '2026-11-16'));
    assert.notEqual(serve.walletHashOf(address, salt, '2026-11-16'), serve.walletHashOf(address, salt, '2026-11-23'));
    assert.notEqual(serve.walletHashOf(address, salt, '2026-11-16'), serve.walletHashOf(address, 'e'.repeat(64), '2026-11-16'));
  });
});

describe('a wallet’s join is one step on Redis', () => {
  it('the wallet and its entrant are written by one script: never the wallet without its entrant', async () => {
    const sent = [];
    const call = async (cmd) => (sent.push(cmd), cmd[0] === 'EVAL' ? 1 : 'OK');
    const s = store.redisVersusStore(call, 'p:');
    const e = { v: 1, id: 'aaaaaaaaaaaaaaaa', joinedAt: NOW, keyHash: '1'.repeat(64), signed: true, wallet: null };
    assert.equal(await s.join(WEEK.key, e, 'h'.repeat(64), WEEK.to), true);
    assert.equal(sent.length, 1, sent.map((c) => c[0]).join());
    assert.equal(sent[0][0], 'EVAL');
    assert.match(String(sent[0][1]), /HSETNX/);
    assert.match(String(sent[0][1]), /'SET'/);
    assert.ok(sent[0].includes(JSON.stringify(e)));
  });
});

describe('a fill’s price is the mid now', () => {
  it('one read shared while it is on its way, and kept no more than 250 ms after it came', async () => {
    const { midsReader, MIDS_MS } = await import('./mids.ts');
    assert.equal(MIDS_MS, 250);
    let t = 1_000;
    let reads = 0;
    let answer;
    const mids = midsReader(() => {
      reads += 1;
      return new Promise((resolve) => (answer = resolve));
    }, () => t);
    const a = mids();
    const b = mids();
    assert.equal(reads, 1, 'two orders at once: one read');
    t += 900;
    answer({ BTC: 1 });
    assert.deepEqual(await a, { BTC: 1 });
    assert.deepEqual(await b, { BTC: 1 });
    t += MIDS_MS;
    await mids();
    assert.equal(reads, 1, 'within 250 ms of its answer');
    t += 1;
    const c = mids();
    assert.equal(reads, 2, 'older than that: read again');
    answer({ BTC: 2 });
    assert.deepEqual(await c, { BTC: 2 });
    const failing = midsReader(async () => {
      reads += 1;
      throw new Error('down');
    }, () => t);
    await assert.rejects(failing());
    await assert.rejects(failing());
    assert.equal(reads, 4, 'a read that failed is not kept');
  });
});

describe('the week’s card has one address a week', () => {
  it('a week out of range, not a Monday, not a date, or another parameter — a 404, never another address for this week', () => {
    const at = (search) => page.cardWeekOf(new URLSearchParams(search), NOW)?.key ?? null;
    assert.equal(at(''), WEEK.key);
    assert.equal(at('week=2026-11-16'), WEEK.key);
    assert.equal(at('week=2026-11-09'), '2026-11-09');
    for (const bad of ['week=2026-11-23', 'week=2026-09-07', 'week=2026-11-10', 'week=nope', 'week=', 'week=2026-11-16&x=1', 'v=2', 'week=2026-11-16&week=2026-11-09']) assert.equal(at(bad), null, bad);
    assert.match(read('app/agents/arena/versus/card.png/route.ts'), /cardWeekOf\(/);
  });
});

describe('Versus’s styles only where Versus is', () => {
  it('the arena’s tabs bring their own few lines, not the Versus page’s styles', () => {
    assert.doesNotMatch(read('components/agents/ArenaTabs.tsx'), /versus\.module\.css/);
    assert.doesNotMatch(read('components/agents/Arena.tsx'), /versus\.module\.css|from '\.\/Versus/);
    const users = readdirSync(new URL('../../components/agents/', import.meta.url)).filter((f) => f.endsWith('.tsx') && read(`components/agents/${f}`).includes('versus.module.css'));
    assert.ok(users.length > 0 && users.every((f) => f.startsWith('Versus')), users.join());
  });
  it('a build without Versus holds none of its page or tabs: each is imported only under the build’s own flag', () => {
    // The build reads `process.env.NEXT_PUBLIC_RXN_VERSUS` as it compiles: an import under it is dropped when it is off,
    // and with it every style the page brings — styles it would otherwise share with the arena's.
    const gate = read('components/agents/VersusPage.tsx');
    assert.doesNotMatch(gate, /^import .*\.\/Versus(View)?['"]/m, 'no import of the page itself at the top');
    assert.equal(gate.match(/if \(process\.env\.NEXT_PUBLIC_RXN_VERSUS === 'on'\) \{\n\s+const \{ \w+ \} = await import\('\.\/VersusView'\);/g)?.length, 2);
    const arenaPage = read('components/agents/ArenaPage.tsx');
    assert.match(arenaPage, /if \(process\.env\.NEXT_PUBLIC_RXN_VERSUS === 'on'\) \{\n\s+const \{ ArenaTabs \} = await import\('\.\/ArenaTabs'\);/);
    const tsx = (dir) => readdirSync(new URL(`../../${dir}/`, import.meta.url), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f.replaceAll("\\", "/")}`);
    for (const file of [...tsx('app'), ...tsx('components')]) {
      if (/components\/agents\/Versus\w*\.tsx$/.test(file)) continue;
      assert.doesNotMatch(read(file), /^import [^;]*from '(?:@\/components\/agents|\.)\/(?:Versus(?:View|Play|You|Copy)?|ArenaTabs)';/m, file);
    }
  });
});

describe('the table is said as it is: updated hourly', () => {
  it('no «live table» in Versus’s words — the arena’s Live table is another table’s name', async () => {
    for (const locale of LOCALES) {
      const words = (await import(`../../i18n/messages/${locale}/versus.ts`)).default;
      assert.doesNotMatch(JSON.stringify(words), /[Aa] live table|live table after/, locale);
    }
    const en = (await import('../../i18n/messages/en/versus.ts')).default;
    assert.match(en.metaDescription, /updated hourly/i);
  });
});
