import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { recoverMessageAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

import { addDays, dayResultOf, priceQuestion, windowOf } from '../../engine/daily-call.ts';
import { memoryRedis } from '../memory-redis.ts';
import { fixtureRead, fixtureStore, fixtureWallet, seedFixtures } from './fixtures.ts';
import { dailyModeOf, sourceKindOf } from './flag.ts';
import { CROWD_FLOOR, answersShown, boardShown } from './floor.ts';
import { BOARD_ROWS, LIMITS, dailyRoute, dayView, settled } from './http.ts';
import { dailyMessageOf, signedAtOf } from './sign.ts';
import { hip4QuestionOf, priceSource, sourceOf } from './source.ts';
import { redisDailyStore } from './store.ts';

// Daily Call — one question a day, the streak, a wallet by signature or a guest, two together, the day's result.

const DAY = '2026-11-18';
const at = (day, hh, mm = 0) => Date.parse(`${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);
const recover = async (message, signature) => {
  try {
    return await recoverMessageAddress({ message, signature });
  } catch {
    return null;
  }
};

function world() {
  const store = redisDailyStore(memoryRedis().call);
  const source = priceSource(fixtureRead);
  let now = at(DAY, 9);
  const deps = (more = {}) => ({ store, source, recover, now, onVercel: false, botKey: 'bot-secret-key', ...more });
  const ask = async (body, { headers = {}, more = {} } = {}) => {
    const res = await dailyRoute(deps(more), new Request('https://rxn.gg/api/daily', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  return { store, source, ask, set: (t) => (now = t), get now() { return now; } };
}

test('the switch: «on» or the fixtures off a deployment; the source BTC unless it names HIP-4', () => {
  assert.equal(dailyModeOf({}), 'off');
  assert.equal(dailyModeOf({ RXN_DAILY_CALL: ' On ' }), 'on');
  assert.equal(dailyModeOf({ RXN_DAILY_CALL: 'yes' }), 'off');
  assert.equal(dailyModeOf({ RXN_DAILY_CALL: 'fixtures' }), 'fixtures');
  assert.equal(dailyModeOf({ RXN_DAILY_CALL: 'fixtures', VERCEL_ENV: 'preview' }), 'off');
  assert.equal(sourceKindOf({}), 'price');
  assert.equal(sourceKindOf({ RXN_DAILY_SOURCE: 'hip4' }), 'hip4');
});

test('off — 404; a request from another site — 403; every answer private', async () => {
  const w = world();
  const off = await dailyRoute({ store: null, source: w.source, recover, now: w.now, onVercel: false, botKey: null }, new Request('https://rxn.gg/api/daily', { method: 'POST' }));
  assert.equal(off.status, 404);
  const other = await w.ask({ step: 'me' }, { headers: { 'sec-fetch-site': 'cross-site' } });
  assert.equal(other.status, 403);
  const me = await w.ask({ step: 'me' });
  assert.equal(me.status, 200);
  assert.equal(me.body.me, null);
  assert.match(me.headers.get('cache-control'), /no-store/);
  assert.match(me.headers.get('x-robots-tag'), /noindex/);
});

test('a guest answers in one tap: a key back, the BTC mid stamped, once a day', async () => {
  const w = world();
  const first = await w.ask({ step: 'answer', pick: 'higher' });
  assert.equal(first.status, 201);
  assert.match(first.body.key, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(first.body.answer.ref, 91_234.5);
  assert.equal(first.body.answer.via, 'guest');
  assert.equal(first.body.me.streak.current, 1);
  assert.equal(first.body.me.streak.next, 3);
  assert.equal(first.body.me.kind, 'guest');
  const again = await w.ask({ step: 'answer', key: first.body.key, pick: 'lower' });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'answered');
  const me = await w.ask({ step: 'me', key: first.body.key });
  assert.equal(me.body.me.answer.pick, 'higher');
  assert.equal(await w.store.count(DAY), 1);
  // A pick the question does not take.
  assert.equal((await w.ask({ step: 'answer', key: first.body.key, pick: 'yes' })).status, 400);
});

test('the window: shut at 23:00 UTC, open again at midnight', async () => {
  const w = world();
  w.set(at(DAY, 23, 5));
  const shut = await w.ask({ step: 'answer', pick: 'higher' });
  assert.equal(shut.status, 409);
  assert.equal(shut.body.code, 'shut');
  w.set(at(addDays(DAY, 1), 0, 0));
  assert.equal((await w.ask({ step: 'answer', pick: 'higher' })).status, 201);
});

test('the venue silent: no answer taken, nothing counted', async () => {
  const w = world();
  const down = { question: w.source.question, ref: async () => { throw new Error('down'); }, settle: async () => null };
  const res = await dailyRoute({ store: w.store, source: down, recover, now: w.now, onVercel: false, botKey: null }, new Request('https://rxn.gg/api/daily', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ step: 'answer', pick: 'lower' }) }));
  assert.equal(res.status, 503);
  assert.equal(await w.store.count(DAY), 0);
});

test('a streak over days: the 3rd day celebrated, a missed day after a week covered by its freeze', async () => {
  const w = world();
  let key = null;
  const milestones = [];
  for (let i = 0; i < 7; i++) {
    w.set(at(addDays(DAY, i), 10));
    const r = await w.ask({ step: 'answer', key, pick: i % 2 ? 'lower' : 'higher' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    key ??= r.body.key;
    milestones.push(r.body.milestone);
    if (i === 6) assert.equal(r.body.earned, true);
  }
  assert.deepEqual(milestones, [null, null, 3, null, null, null, 7]);
  // Day 8 missed; day 9 answered — the freeze covers day 8.
  w.set(at(addDays(DAY, 8), 10));
  const before = await w.ask({ step: 'me', key });
  assert.equal(before.body.me.streak.atRisk, true);
  assert.equal(before.body.me.streak.covering, 1);
  const r = await w.ask({ step: 'answer', key, pick: 'higher' });
  assert.equal(r.body.spent, 1);
  assert.equal(r.body.me.streak.current, 8);
  assert.equal(r.body.me.streak.freezes, 0);
  assert.deepEqual(
    r.body.me.week.map((d) => d.mark),
    ['answered', 'answered', 'answered', 'answered', 'answered', 'frozen', 'answered'],
  );
});

test('a wallet signs once; a guest’s streak and today’s answer move to it; the board shows it shortened', async () => {
  const w = world();
  const account = privateKeyToAccount('0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d');
  let guestKey = null;
  for (let i = 0; i < 3; i++) {
    w.set(at(addDays(DAY, i), 11));
    const r = await w.ask({ step: 'answer', key: guestKey, pick: 'higher' });
    guestKey ??= r.body.key;
  }
  const signedAt = signedAtOf(w.now);
  const address = account.address.toLowerCase();
  const message = dailyMessageOf({ host: 'rxn.gg', address, signedAt });
  assert.match(message, /No trade\. No transaction, no approval, no gas\./);
  const signature = await account.signMessage({ message });
  // Another wallet's words: refused.
  const wrong = await w.ask({ step: 'sign', address: fixtureWallet(1), signedAt, signature, key: guestKey });
  assert.equal(wrong.body.code, 'signer');
  const ok = await w.ask({ step: 'sign', address, signedAt, signature, key: guestKey });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.me.kind, 'wallet');
  assert.equal(ok.body.me.streak.current, 3);
  assert.equal(ok.body.me.answer.via, 'wallet');
  assert.equal(await w.store.count(addDays(DAY, 2)), 1, 'counted once still');
  // The same signature again: taken once.
  assert.equal((await w.ask({ step: 'sign', address, signedAt, signature })).body.code, 'stale');
  // Too old.
  w.set(w.now + 11 * 60_000);
  assert.equal((await w.ask({ step: 'sign', address, signedAt, signature: await account.signMessage({ message }) })).body.code, 'stale');
  const view = await dayView(w.store, w.source, w.now);
  assert.deepEqual(view.board, [{ wallet: `${address.slice(0, 6)}…${address.slice(-4)}`, current: 3 }]);
  // The old guest key opens nothing now: it cannot answer today again, nor hand today's answer to another wallet.
  assert.equal((await w.ask({ step: 'me', key: guestKey })).body.me, null);
});

test('signed in, the guest’s key is spent: no second answer today, no answer handed to a second wallet', async () => {
  const w = world();
  const g = await w.ask({ step: 'answer', pick: 'higher' });
  const one = privateKeyToAccount('0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a');
  const two = privateKeyToAccount('0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6');
  const signedAt = signedAtOf(w.now);
  const sign = async (account) => {
    const address = account.address.toLowerCase();
    return w.ask({ step: 'sign', address, signedAt, signature: await account.signMessage({ message: dailyMessageOf({ host: 'rxn.gg', address, signedAt }) }), key: g.body.key });
  };
  assert.equal((await sign(one)).body.me.answer.via, 'wallet');
  const second = await sign(two);
  assert.equal(second.body.me.answer, null, 'the second wallet gets no answer of today');
  const again = await w.ask({ step: 'answer', key: g.body.key, pick: 'lower' });
  assert.notEqual(again.body.key, g.body.key, 'the spent key is no player: a new guest, with its own key');
  assert.equal((await w.store.answers(DAY)).filter((a) => a.via === 'wallet').length, 1);
});

test('a signature is taken once whatever way it is written: its v, its high s', async () => {
  const w = world();
  const account = privateKeyToAccount('0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d');
  const address = account.address.toLowerCase();
  const signedAt = signedAtOf(w.now);
  const signature = await account.signMessage({ message: dailyMessageOf({ host: 'rxn.gg', address, signedAt }) });
  assert.equal((await w.ask({ step: 'sign', address, signedAt, signature })).status, 200);
  const v = parseInt(signature.slice(130), 16);
  const lowV = `${signature.slice(0, 130)}${(v - 27).toString(16).padStart(2, '0')}`;
  const n = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  const highS = `${signature.slice(0, 66)}${(n - BigInt(`0x${signature.slice(66, 130)}`)).toString(16).padStart(64, '0')}${v === 27 ? '1c' : '1b'}`;
  assert.equal((await w.ask({ step: 'sign', address, signedAt, signature: lowV })).body.code, 'stale');
  assert.equal((await w.ask({ step: 'sign', address, signedAt, signature: highS })).body.code, 'stale');
});

test('two together: an invitation, a shared streak, either may end it', async () => {
  const w = world();
  const a = await w.ask({ step: 'answer', pick: 'higher' });
  const b = await w.ask({ step: 'answer', pick: 'lower' });
  const invite = await w.ask({ step: 'invite', key: a.body.key });
  assert.match(invite.body.code, /^[A-Za-z0-9_-]{12}$/);
  assert.equal((await w.ask({ step: 'accept', key: a.body.key, code: invite.body.code })).body.code, 'self');
  const accepted = await w.ask({ step: 'accept', key: b.body.key, code: invite.body.code });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.me.pair.with, 'Guest');
  assert.equal(accepted.body.me.pair.current, 1);
  // The code is spent.
  const c = await w.ask({ step: 'answer', pick: 'higher' });
  assert.equal((await w.ask({ step: 'accept', key: c.body.key, code: invite.body.code })).body.code, 'code');
  w.set(at(addDays(DAY, 1), 8));
  await w.ask({ step: 'answer', key: a.body.key, pick: 'higher' });
  assert.equal((await w.ask({ step: 'me', key: b.body.key })).body.me.pair.current, 1, 'today not yet answered by both');
  await w.ask({ step: 'answer', key: b.body.key, pick: 'higher' });
  assert.equal((await w.ask({ step: 'me', key: a.body.key })).body.me.pair.current, 2);
  assert.equal((await w.ask({ step: 'invite', key: a.body.key })).body.code, 'paired');
  const apart = await w.ask({ step: 'unpair', key: b.body.key });
  assert.equal(apart.body.me.pair, null);
  assert.equal((await w.ask({ step: 'me', key: a.body.key })).body.me.pair, null);
});

test('one live invitation a player: asked twice, one link; once taken, no older link pairs a stranger later', async () => {
  const w = world();
  const a = await w.ask({ step: 'answer', pick: 'higher' });
  const b = await w.ask({ step: 'answer', pick: 'lower' });
  const c = await w.ask({ step: 'answer', pick: 'lower' });
  const first = await w.ask({ step: 'invite', key: a.body.key });
  const second = await w.ask({ step: 'invite', key: a.body.key });
  assert.equal(second.body.code, first.body.code);
  assert.equal(second.body.until, first.body.until);
  assert.equal((await w.ask({ step: 'accept', key: b.body.key, code: first.body.code })).status, 200);
  await w.ask({ step: 'unpair', key: b.body.key });
  assert.equal((await w.ask({ step: 'accept', key: c.body.key, code: second.body.code })).body.code, 'code');
  assert.equal((await w.ask({ step: 'me', key: a.body.key })).body.me.pair, null, 'nobody paired with A without A');
});

test('two accepting one invitation at once: one pairs, the other is turned away', async () => {
  const w = world();
  const a = await w.ask({ step: 'answer', pick: 'higher' });
  const b = await w.ask({ step: 'answer', pick: 'lower' });
  const c = await w.ask({ step: 'answer', pick: 'lower' });
  const { code } = (await w.ask({ step: 'invite', key: a.body.key })).body;
  const [rb, rc] = await Promise.all([w.ask({ step: 'accept', key: b.body.key, code }), w.ask({ step: 'accept', key: c.body.key, code })]);
  assert.deepEqual([rb.status, rc.status].sort(), [200, 409]);
  const paired = [(await w.ask({ step: 'me', key: b.body.key })).body.me.pair, (await w.ask({ step: 'me', key: c.body.key })).body.me.pair].filter(Boolean);
  assert.equal(paired.length, 1);
});

test('the day settles after midnight from the candle that ends there, once, for everyone', async () => {
  const w = world();
  // The recorded close of the minute before midnight is 91,188: a «higher» at 91,234.5 misses, a «lower» hits.
  const g = await w.ask({ step: 'answer', pick: 'higher' });
  await w.ask({ step: 'answer', pick: 'lower' });
  await w.ask({ step: 'answer', pick: 'lower' });
  assert.equal(await settled(w.store, w.source, DAY, at(DAY, 23, 59)), null, 'not before midnight');
  w.set(windowOf(DAY).settles + 30_000);
  const view = await dayView(w.store, w.source, w.now);
  assert.equal(view.last.day, DAY);
  assert.deepEqual(view.last.settle, { kind: 'price', price: 91_188 });
  assert.equal(view.last.all.total, 3);
  assert.equal(view.last.all.picks.higher, 1);
  assert.deepEqual([view.last.all.hits, view.last.all.misses], [2, 1]);
  assert.equal(view.last.signed.total, 0);
  assert.equal(view.last.guests.total, 3);
  const me = await w.ask({ step: 'me', key: g.body.key });
  assert.equal(me.body.me.yesterday.verdict, 'miss');
  // Kept: the venue is not asked again.
  const silent = { ...w.source, settle: async () => { throw new Error('asked again'); } };
  assert.equal((await dayView(w.store, silent, w.now + 120_000)).last.all.total, 3);
});

test('RXN’s bot answers for a Telegram account with its own key — and only with it', async () => {
  const w = world();
  const bad = await w.ask({ step: 'answer', telegram: '12345', pick: 'higher' }, { headers: { authorization: 'Bearer nope', 'sec-fetch-site': 'cross-site' } });
  assert.equal(bad.status, 403);
  const ok = await w.ask({ step: 'answer', telegram: '12345', pick: 'higher' }, { headers: { authorization: 'Bearer bot-secret-key', 'sec-fetch-site': 'cross-site' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.answer.via, 'telegram');
  assert.equal(ok.body.me.player, 'Telegram');
  const me = await w.ask({ step: 'me', telegram: '12345' }, { headers: { authorization: 'Bearer bot-secret-key' } });
  assert.equal(me.body.me.streak.current, 1);
  assert.equal(me.body.today.question.kind, 'price');
  assert.equal(me.body.today.open, true);
  const today = await w.ask({ step: 'today' }, { headers: { authorization: 'Bearer bot-secret-key' } });
  assert.deepEqual(today.body.today, me.body.today);
  // The page never asks for the morning's question: a step only the bot takes.
  assert.equal((await w.ask({ step: 'today' })).status, 400);
});

test('guests are counted per caller: a crowd of new ones is turned away', async () => {
  const w = world();
  for (let i = 0; i < LIMITS.guests; i++) assert.equal((await w.ask({ step: 'answer', pick: 'higher' })).status, 201);
  assert.equal((await w.ask({ step: 'answer', pick: 'higher' })).body.code, 'busy');
});

test('a request that is no answer counts as no guest and leaves nothing; IPv6 callers by their /64', async () => {
  const w = world();
  for (let i = 0; i < LIMITS.guests; i++) assert.equal((await w.ask({ step: 'answer', pick: 'bogus' })).body.code, 'bad');
  assert.equal((await w.ask({ step: 'answer', pick: 'higher' })).status, 201, 'the bad tries spent no guest');
  assert.equal(await w.store.count(DAY), 1);
  const v6 = (i) => ({ headers: { 'x-real-ip': `2001:db8:7:9::${(i + 1).toString(16)}` }, more: { onVercel: true } });
  for (let i = 0; i < LIMITS.guests; i++) assert.equal((await w.ask({ step: 'answer', pick: 'higher' }, v6(i))).status, 201);
  assert.equal((await w.ask({ step: 'answer', pick: 'higher' }, v6(99))).body.code, 'busy', 'one /64 is one caller');
});

test('a HIP-4 day: no answers once the market has all but decided; settled when it falls due, days after its own', async () => {
  const w = world();
  const due = windowOf(DAY).settles + 30 * 3_600_000;
  let chance = 0.97;
  const source = {
    question: async (day) => ({ kind: 'outcome', day, outcome: 7, coin: '#70', title: 'Will it?', sides: ['Yes', 'No'], due }),
    ref: async () => chance,
    settle: async (q, now) => (now >= q.due ? { kind: 'outcome', won: 'yes' } : null),
  };
  const ask = (body) => dailyRoute({ store: w.store, source, recover, now: w.now, onVercel: false, botKey: null }, new Request('https://rxn.gg/api/daily', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) })).then(async (r) => ({ status: r.status, body: await r.json() }));
  assert.equal((await ask({ step: 'answer', pick: 'yes' })).body.code, 'shut', 'at 97 % it asks nothing');
  chance = 0.6;
  assert.equal((await ask({ step: 'answer', pick: 'yes' })).status, 201);
  // Due the day after next: nobody asks for the day by name, the page's read settles it.
  const later = due + 60_000;
  const view = await dayView(w.store, source, later);
  assert.equal(view.last?.day, DAY);
  assert.deepEqual(view.last.settle, { kind: 'outcome', won: 'yes' });
  assert.equal(view.last.all.hits, 1);
});

test('the board keeps no wallet past its streak: a row whose streak ended is dropped when read', async () => {
  const w = world();
  await w.store.putBoard('0x1111111111111111111111111111111111111111', 5, addDays(DAY, -9), 0);
  await w.store.putBoard('0x2222222222222222222222222222222222222222', 4, addDays(DAY, -1), 0);
  const view = await dayView(w.store, w.source, w.now);
  assert.deepEqual(view.board.map((r) => r.current), [4]);
  assert.deepEqual((await w.store.board()).map((r) => r.wallet), ['0x2222222222222222222222222222222222222222']);
});

test('the fixtures: made-up wallets on the board, yesterday settled, today counting', async () => {
  const store = redisDailyStore(memoryRedis().call);
  const now = at(DAY, 14);
  await seedFixtures(store, now);
  const view = await dayView(store, priceSource(fixtureRead), now);
  assert.equal(view.board.length, Math.min(BOARD_ROWS, 7));
  assert.equal(view.board[0].current, 41);
  assert.ok(view.board.every((r) => /^0x(\d)\1{3}…\1{4}$/.test(r.wallet)), 'made-up addresses only');
  assert.equal(view.last.all.total, 25);
  assert.equal(view.count, 6);
  assert.equal(view.question.kind, 'price');
  assert.ok(fixtureStore());
});

test('a HIP-4 day asks the yes-or-no market due soonest after the window, and BTC when none fits', async () => {
  const FIX = JSON.parse(readFileSync(new URL('../predictions/fixtures/outcomes.json', import.meta.url), 'utf8'));
  const mids = Object.fromEntries(Object.entries(FIX.chance).map(([o, p]) => [`#${Number(o) * 10}`, String(p)]));
  const read = async (body) => {
    if (body.type === 'outcomeMeta') return FIX.outcomeMeta;
    if (body.type === 'outcomeTemplates') return FIX.outcomeTemplates;
    if (body.type === 'spotMetaAndAssetCtxs') return [{}, FIX.ctxs];
    if (body.type === 'allMids') return mids;
    throw new Error(body.type);
  };
  const q = await hip4QuestionOf(read, '2026-11-01');
  assert.equal(q.kind, 'outcome');
  assert.ok([6297, 6298, 6299].includes(q.outcome), String(q.outcome));
  assert.equal(q.due, Date.parse('2026-11-02T06:00:00Z'));
  assert.equal(q.coin, `#${q.outcome * 10}`);
  assert.equal(q.sides.length, 2);
  // A day with no market due in its horizon asks BTC.
  const none = await sourceOf('hip4', read).question('2026-12-20', 0);
  assert.equal(none.kind, 'price');
});

test('the page’s words say nothing of money, a trade or a prize', async () => {
  const { default: en } = await import('../../i18n/messages/en/daily.ts');
  const flat = (o) => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v)));
  // The league's prize sentence is drawn only when a prize is set (`lib/daily/league/flag.ts` `prizeOf`): apart from these words.
  const { prize: _prize, prizeTerms: _terms, ...league } = en.league;
  const all = flat({ ...en, league }).join('\n');
  assert.doesNotMatch(all, /\$|USDC|USDH|\bprize|\bearn|\bwin money|\bcash|reward/i);
  assert.doesNotMatch(all, /open a (trade|position)|place an order/i);
});

test('the page names RXN’s Telegram bot only where the bot can ask: its key set — never a promise of a bot that is not there', async () => {
  const { dailyPage } = await import('./page.ts');
  const base = { RXN_DAILY_CALL: 'fixtures' };
  const without = await dailyPage('en', {}, base);
  assert.equal(without.view.telegram, null);
  const withKey = await dailyPage('en', {}, { ...base, RXN_DAILY_BOT_KEY: 'k'.repeat(32) });
  assert.match(withKey.view.telegram, /Telegram/);
});

test('yesterday’s line of the signed names Telegram only where the bot answers: «Wallets only» without its key', async () => {
  const { dailyPage } = await import('./page.ts');
  const store = redisDailyStore(memoryRedis().call);
  const now = at(DAY, 14);
  const yesterday = addDays(DAY, -1);
  const answers = Array.from({ length: 12 }, (_, i) => ({ pick: i % 3 ? 'higher' : 'lower', at: at(yesterday, 8 + (i % 10)), ref: 91_000, via: i < 6 ? 'wallet' : 'guest' }));
  for (const [i, a] of answers.entries()) await store.answer(yesterday, a.via === 'wallet' ? `w:0x${String(i).padStart(40, '0')}` : `g:crowd${i}`, a);
  const q = await store.keepQuestion(priceQuestion(yesterday));
  await store.keepResult(dayResultOf(q, answers, { kind: 'price', price: 91_188 }, at(DAY, 0, 1)));
  const key = Symbol.for('rxn-daily-fixtures');
  const held = globalThis[key];
  globalThis[key] = store;
  try {
    const without = await dailyPage('en', {}, { RXN_DAILY_CALL: 'fixtures' }, now);
    const withBot = await dailyPage('en', {}, { RXN_DAILY_CALL: 'fixtures', RXN_DAILY_BOT_KEY: 'k'.repeat(32) }, now);
    assert.match(without.view.crowd.signed, /^Wallets only: /);
    assert.match(withBot.view.crowd.signed, /^Wallets and Telegram only: /);
    // Every language has the line without Telegram, and it names no bot.
    for (const locale of ['es', 'fr', 'id', 'ja', 'ko', 'pt', 'ru', 'tr', 'uk', 'vi', 'zh']) {
      const { default: words } = await import(`../../i18n/messages/${locale}/daily.ts`);
      assert.doesNotMatch(words.signedWallets, /Telegram/, locale);
      assert.match(words.signedWallets, /\{right\}/, locale);
    }
  } finally {
    globalThis[key] = held;
  }
});

// A crowd is said only once there is one: under its floor a count of people gives way to a fact of the market.

test('the floors: answers from 10, the board of streaks from 3 wallets — each said from its floor up', () => {
  assert.deepEqual(CROWD_FLOOR, { answers: 10, streaks: 3 });
  assert.equal(answersShown(0), false);
  assert.equal(answersShown(CROWD_FLOOR.answers - 1), false);
  assert.equal(answersShown(CROWD_FLOOR.answers), true);
  assert.equal(boardShown(0), false);
  assert.equal(boardShown(CROWD_FLOOR.streaks - 1), false);
  assert.equal(boardShown(CROWD_FLOOR.streaks), true);
});

/** The page drawn over a store of one's own: the fixtures' place, held for one call. */
async function pageOver(store, now) {
  const { dailyPage } = await import('./page.ts');
  const key = Symbol.for('rxn-daily-fixtures');
  const held = globalThis[key];
  globalThis[key] = store;
  try {
    return await dailyPage('en', {}, { RXN_DAILY_CALL: 'fixtures' }, now);
  } finally {
    globalThis[key] = held;
  }
}

test('a quiet day: no count, no crowd card, no board — the price today opened at stands where the count would', async () => {
  const store = redisDailyStore(memoryRedis().call);
  const now = at(DAY, 14);
  const yesterday = addDays(DAY, -1);
  const answers = [0, 1, 2].map((i) => ({ pick: 'higher', at: at(yesterday, 10 + i), ref: 91_000, via: 'guest' }));
  for (const [i, a] of answers.entries()) await store.answer(yesterday, `g:quiet${i}`, a);
  const q = await store.keepQuestion(priceQuestion(yesterday));
  await store.keepResult(dayResultOf(q, answers, { kind: 'price', price: 91_188 }, at(DAY, 0, 1)));
  for (let i = 0; i < 2; i++) await store.answer(DAY, `g:today${i}`, { pick: 'lower', at: at(DAY, 9 + i), ref: 91_234.5, via: 'guest' });
  await store.putBoard('0x1111111111111111111111111111111111111111', 4, yesterday, 0);
  await store.putBoard('0x2222222222222222222222222222222222222222', 3, yesterday, 0);
  const { view } = await pageOver(store, now);
  assert.equal(view.count, 2, 'counted, for the floor to read');
  assert.equal(view.crowd, null, 'three answers yesterday: no crowd card');
  assert.deepEqual(view.board, [], 'two wallets: no board');
  assert.equal(view.opened, 'BTC at 00:00 UTC: $91,188.00', 'yesterday’s settle: the price today opened at');
});

test('a day with its crowd: the count, yesterday’s crowd and the board — and no second settle line in the count’s place', async () => {
  const store = redisDailyStore(memoryRedis().call);
  const now = at(DAY, 14);
  await seedFixtures(store, now);
  const { view } = await pageOver(store, now);
  assert.equal(view.crowd?.people, '25 answers');
  assert.equal(view.board.length, 7);
  assert.equal(view.opened, null, 'the crowd card says the settle already');
});

test('the card says the count only from its floor, and the page draws no empty crowd card or board', () => {
  const play = readFileSync(new URL('../../components/daily/Play.tsx', import.meta.url), 'utf8');
  assert.match(play, /answersShown\(view\.count \+ added\) \? <span>\{say\(words\.count, \{ n: view\.count \+ added \}\)\}<\/span> : view\.opened \? <span>\{view\.opened\}<\/span> : null/);
  const page = readFileSync(new URL('../../components/daily/Daily.tsx', import.meta.url), 'utf8');
  assert.match(page, /\{view\.crowd && \(/);
  assert.match(page, /\{view\.board\.length > 0 && \(/);
  assert.doesNotMatch(page, /noCrowd|noBoard/);
});


test('the docs say Daily Call is in RXN’s Telegram bot only where the bot can ask the site — its key set', async () => {
  const { flagsOf } = await import('../docs/facts.ts');
  const { chapterOf } = await import('../docs/content/index.ts');
  const { LIVE_LOCALES } = await import('../../i18n/config.ts');
  const redis = { KV_REST_API_URL: 'https://example.upstash.io', KV_REST_API_TOKEN: 'made-up', RXN_DAILY_CALL: 'on' };
  assert.equal(flagsOf(redis).dailyBot, false);
  assert.equal(flagsOf({ ...redis, RXN_DAILY_BOT_KEY: ' ' }).dailyBot, false);
  assert.equal(flagsOf({ ...redis, RXN_DAILY_BOT_KEY: 'bot-secret-key' }).dailyBot, true);
  assert.equal(flagsOf({ RXN_DAILY_BOT_KEY: 'bot-secret-key' }).dailyBot, false, 'Daily Call off: no bot line either');
  // In every language the bot is named in one block, and that block waits on the bot's key.
  const walk = (blocks) => blocks.flatMap((b) => ('more' in b ? walk(b.body) : [b]));
  for (const locale of LIVE_LOCALES) {
    const blocks = walk(chapterOf(locale, 'season').chapter.blocks);
    const naming = blocks.filter((b) => JSON.stringify(b).includes('`/daily`'));
    assert.equal(naming.length, 1, `${locale}: one block names the bot`);
    assert.equal(naming[0].when, 'dailyBot', `${locale}: it stands only with the bot's key`);
  }
});
