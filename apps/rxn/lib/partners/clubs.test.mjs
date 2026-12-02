/**
 * The partner's desk on the routes, and a community page asked for: the desk rides only on a page the partner signed
 * for, never to a guest or a stranger; a request is a partner's alone, its word held for one; once RXN turns it on, the
 * desk shows it live and no second page is asked for. The press that turns it on is the admin's own test.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { memoryCompetitionStore } from '../competitions/store.ts';
import { memoryRedis } from '../memory-redis.ts';
import { clubAskable } from './club-view.ts';
import { clubNameOf, clubViewOf, memoryClubStore, parseClub, redisClubStore } from './clubs.ts';
import { readRoute, signRoute } from './http.ts';
import { checksum, recoverSigner } from './recover.ts';
import { askOf, messageOf } from './sign.ts';
import { memoryPartnerStore } from './store.ts';

const T0 = Date.parse('2026-11-20T10:00:00Z');
const DAY = 86_400_000;
/** Signed `ms` after T0: a partner's later signature. */
const later = (ms) => ({ issuedAt: new Date(T0 + ms).toISOString() });
const FULL = /0x[0-9a-f]{40}/i;

/** A page's request to its own site, signed by `account`. */
async function signed(account, kind, code, extra = {}) {
  const fields = { kind, ...(kind === 'view' ? {} : { code }), address: account.address, nonce: 'abcdef0123456789', issuedAt: new Date(T0).toISOString(), ...extra };
  const signature = await account.signMessage({ message: messageOf({ code: '', ...fields, host: 'rxn.gg' }) });
  const text = JSON.stringify({ ...fields, signature });
  return new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': 'same-origin' }, body: text });
}

const prepare = (body) => {
  const text = JSON.stringify({ step: 'prepare', ...body });
  return new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': 'same-origin' }, body: text });
};

/** A desk that says whose it is: the route must ask it for the signer's partner alone. */
const deskOf = (partner) => ({ v: 1, through: '2026-11-19', figures: { d1: null, d7: null, d30: null }, shareBps: 2_500, months: 12, referees: partner.code.length, traded: 0, ended: 0, steps: null, clicks: 0, joins: 0 });

function world() {
  const store = memoryPartnerStore();
  const clubs = memoryClubStore();
  const competitions = memoryCompetitionStore(() => T0);
  const asked = [];
  const base = { store, recover: recoverSigner, checksum, site: 'https://rxn.gg', now: T0, onVercel: false };
  const on = {
    ...base,
    desk: async (partner) => (asked.push(partner.code), deskOf(partner)),
    clubs,
    pageTaken: async (code) => (await competitions.get(code)) !== null,
  };
  return { store, clubs, competitions, asked, base, on };
}

describe('the desk on the routes', () => {
  it('only a page the partner signed for carries it; a guest asking by address or code gets nothing of it', async () => {
    const { store, asked, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    const q = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    await store.claim({ code: 'beta', address: q.address.toLowerCase(), at: T0 - 1 });
    // A guest: the open read says only whether the programme is open, or whether a word is free.
    assert.deepEqual(await (await readRoute(on, new Request(`https://rxn.gg/api/partners?address=${p.address}`))).json(), { open: true });
    assert.deepEqual(await (await readRoute(on, new Request('https://rxn.gg/api/partners?code=alpha'))).json(), { open: true, valid: true, free: false });
    // The partner: their own desk, worked out for their own link only.
    const mine = await (await signRoute(on, await signed(p, 'view', ''))).json();
    assert.equal(mine.partner.code, 'alpha');
    assert.equal(mine.desk.referees, 'alpha'.length);
    assert.equal(mine.club, null);
    assert.deepEqual(asked, ['alpha']);
    // Words signed by one wallet sent with another's address: refused before anything is read.
    const forged = await signed(p, 'view', '');
    const body = { ...(await forged.json()), address: q.address };
    const text = JSON.stringify(body);
    const refused = await signRoute(on, new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': 'same-origin' }, body: text }));
    assert.equal(refused.status, 400);
    assert.deepEqual(asked, ['alpha'], 'no desk was worked out for the forged page');
    // A signed-in wallet with no link has no desk: there is nothing of anyone's to show it.
    const none = privateKeyToAccount(generatePrivateKey());
    assert.deepEqual(await (await signRoute(on, await signed(none, 'view', ''))).json(), { open: true, partner: null });
  });

  it('off, the partner’s page is as it was: no desk, no request', async () => {
    const { store, base } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    const page = await (await signRoute(base, await signed(p, 'view', ''))).json();
    assert.equal('desk' in page, false);
    assert.equal('club' in page, false);
    assert.equal((await signRoute(base, prepare({ kind: 'club', code: 'night-club', name: 'Night Club', lang: 'en', address: p.address }))).status, 404);
    assert.equal((await signRoute(base, await signed(p, 'club', 'night-club', { name: 'Night Club', lang: 'en' }))).status, 404);
  });

  it('a failed read of the desk costs the desk, never the page', async () => {
    const { store, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    const page = await (await signRoute({ ...on, desk: async () => Promise.reject(new Error('no store')) }, await signed(p, 'view', ''))).json();
    assert.equal(page.partner.code, 'alpha');
    assert.equal(page.desk, null);
  });
});

describe('a community page asked for', () => {
  it('the words: a word, a name tidied as a competition’s, one of the site’s languages — all signed', () => {
    const address = '0x' + '1'.repeat(40);
    assert.deepEqual(askOf({ kind: 'club', code: 'night-club', name: '  Night   Club ', lang: 'uk', address }), { kind: 'club', code: 'night-club', address, name: 'Night Club', lang: 'uk' });
    assert.equal(askOf({ kind: 'club', code: 'night-club', name: 'Night Club', lang: 'xx', address }), null, 'not a language of the site');
    assert.equal(askOf({ kind: 'club', code: 'rxn-club', name: 'Night Club', lang: 'en', address }), null, 'not a word a page may have');
    assert.equal(askOf({ kind: 'club', code: 'night-club', name: '<', lang: 'en', address }), null, 'no name left');
    const words = messageOf({ kind: 'club', code: 'night-club', name: 'Night Club', lang: 'uk', address, host: 'rxn.gg', nonce: 'abcdef0123456789', issuedAt: '2026-11-20T10:00:00.000Z' });
    assert.match(words, /Ask RXN for the community page rxn\.gg\/c\/night-club named “Night Club”, language uk\. No transaction, no approval, no gas\./);
  });

  it('a partner asks; it waits in review; a word another partner holds or a competition has is taken; a stranger cannot ask', async () => {
    const { store, clubs, competitions, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    const q = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    await store.claim({ code: 'beta', address: q.address.toLowerCase(), at: T0 - 1 });
    const stranger = privateKeyToAccount(generatePrivateKey());
    const refused = await signRoute(on, await signed(stranger, 'club', 'night-club', { name: 'Night Club', lang: 'en' }));
    assert.equal(refused.status, 403);
    assert.equal((await refused.json()).reason, 'noLink');

    const page = await (await signRoute(on, await signed(p, 'club', 'night-club', { name: 'Night Club', lang: 'uk' }))).json();
    assert.deepEqual(page.club, { code: 'night-club', name: 'Night Club', lang: 'uk', state: 'review', path: '/uk/c/night-club', endsAt: null, reason: null });
    const taken = await signRoute(on, await signed(q, 'club', 'night-club', { name: 'Other', lang: 'en' }));
    assert.equal(taken.status, 409);
    assert.equal((await taken.json()).reason, 'pageTaken');
    // The partner changes their mind while in review: the old word is let go.
    assert.equal((await signRoute(on, await signed(p, 'club', 'night-desk', { name: 'Night Desk', lang: 'en', ...later(1_000) }))).status, 200);
    assert.equal((await clubs.of(p.address)).code, 'night-desk');
    assert.equal((await signRoute(on, await signed(q, 'club', 'night-club', { name: 'Other', lang: 'en' }))).status, 200);
    // A word a competition already has.
    await competitions.create({ code: 'tg-week', name: 'TG week', partner: null, from: '2026-11-21', to: '2026-11-28', rules: { rank: 'return', minVolumeUsd: 0, maxDrawdownBps: null }, at: T0, closedAt: null });
    const busy = await signRoute(on, await signed(p, 'club', 'tg-week', { name: 'TG', lang: 'en', ...later(2_000) }));
    assert.equal(busy.status, 409);
    // Another partner's link word: a page under it would pass for theirs. The partner's own link word is theirs to use.
    const theirs = await signRoute(on, await signed(p, 'club', 'beta', { name: 'Beta fans', lang: 'en', ...later(3_000) }));
    assert.equal(theirs.status, 409);
    assert.equal((await theirs.json()).reason, 'pageTaken');
    assert.equal((await signRoute(on, await signed(p, 'club', 'alpha', { name: 'Alpha fans', lang: 'en', ...later(4_000) }))).status, 200);
  });

  it('once RXN turns it on, the desk shows it live — its words, no address — and no second page is asked for', async () => {
    const { store, clubs, competitions, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    const address = p.address.toLowerCase();
    await store.claim({ code: 'alpha', address, at: T0 - 1 });
    await signRoute(on, await signed(p, 'club', 'night-club', { name: 'Night Club', lang: 'uk' }));
    assert.deepEqual((await clubs.list()).map((c) => [c.code, c.name, c.lang, c.partnerCode, c.state]), [['night-club', 'Night Club', 'uk', 'alpha', 'review']]);
    // As the admin's press does it: the page made, then the request marked live.
    await competitions.create({ code: 'night-club', name: 'Night Club', partner: 'alpha', from: '2026-11-20', to: '2026-12-17', rules: { rank: 'return', minVolumeUsd: 0, maxDrawdownBps: null }, at: T0, closedAt: null });
    await clubs.live(address, T0 + 1);
    const page = await (await signRoute(on, await signed(p, 'view', ''))).json();
    assert.deepEqual(page.club, { code: 'night-club', name: 'Night Club', lang: 'uk', state: 'live', path: '/uk/c/night-club', endsAt: Date.parse('2026-12-18T00:00:00Z'), reason: null });
    assert.doesNotMatch(JSON.stringify(page.club), FULL);
    const again = await signRoute(on, await signed(p, 'club', 'night-two', { name: 'Two', lang: 'en', ...later(1_000) }));
    assert.equal(again.status, 409);
    assert.equal((await again.json()).reason, 'pageLive');
  });

  it('the store on Redis answers as in memory', async () => {
    const redis = memoryRedis(() => T0);
    for (const store of [memoryClubStore(), redisClubStore(redis.call, 'rxn:partners:test:')]) {
      const a = '0x' + 'a'.repeat(40);
      const b = '0x' + 'b'.repeat(40);
      const ask = (partner, code, at = T0) => ({ partner, partnerCode: partner === a ? 'alpha' : 'beta', code, name: 'Club', lang: 'en', at, state: 'review', liveAt: null });
      assert.equal(await store.ask(ask(a, 'one-club')), 'ok');
      assert.equal(await store.ask(ask(b, 'one-club')), 'taken');
      assert.equal(await store.ask(ask(a, 'two-club', T0 + 1)), 'ok');
      assert.equal(await store.ask(ask(b, 'one-club', T0 + 2)), 'ok', 'the word let go');
      assert.deepEqual((await store.list()).map((c) => [c.partner, c.code]), [[b, 'one-club'], [a, 'two-club']]);
      const { clubPrintOf } = await import('./clubs.ts');
      assert.equal(await store.live(a, T0 + 3, 'f'.repeat(20)), null, 'not the request shown: not marked');
      assert.equal((await store.live(a, T0 + 3, clubPrintOf(await store.of(a)))).liveAt, T0 + 3);
      assert.equal(await store.live(a, T0 + 4), null, 'once');
      assert.equal(await store.ask(ask(a, 'three-club')), 'live');
      assert.equal(parseClub({ ...ask(a, 'x'), lang: 'en' }), null, 'a word no page may have');
    }
    assert.deepEqual(clubViewOf({ partner: '0x' + 'a'.repeat(40), partnerCode: 'alpha', code: 'one-club', name: 'One', lang: 'en', at: T0, state: 'review', liveAt: null }, T0), { code: 'one-club', name: 'One', lang: 'en', state: 'review', path: '/c/one-club', endsAt: null, reason: null });
  });

  // The name is the community's, never RXN's: the request «RXN Official Airdrop — claim now» is refused before the wallet
  // is asked to sign it, and after.
  it('a name with RXN’s words, a web address or a character that turns text around is refused', async () => {
    for (const bad of ['RXN Official Airdrop', 'rxn fans', 'R.X.N club', 'RХN club', 'RΧΝ club', 'Hyperliquid Whales', 'Hyper Liquid desk', 'Official Night Desk', 'Night ofﬁcial', 'claim at rxn.gg', 'join t.me/nightdesk', 'www.nightdesk', 'https://night', 'Night\u202eDesk', 'Night\u2066Desk', 'Ni\u200bght Desk', 'Офіційний клуб', 'Официальный чат', 'Club oficial', 'Club officiel', 'Grup resmi', '公式クラブ', '공식 클럽', 'Nhóm chính thức', '官方社区', 'TheRXN Airdrop', 'MyRXN Rewards', 'MyRXNClub', 'R×N', 'R✕N Club', 'Offical Night Desk', '0fficial desk']) {
      assert.equal(clubNameOf(bad), null, bad);
    }
    for (const good of ['Night Desk', 'Starxnova Club', 'StarXnova', 'Mr. Crypto', 'Box Office', 'Ночная секция', '夜の部', 'Алмазні руки', 'Team 0x']) assert.equal(clubNameOf(good), good, good);
    const { store, clubs, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    const before = await signRoute(on, prepare({ kind: 'club', code: 'claim-usdc', name: 'RXN Official Airdrop', lang: 'en', address: p.address }));
    assert.equal(before.status, 400);
    assert.equal((await before.json()).reason, 'pageName');
    const after = await signRoute(on, await signed(p, 'club', 'claim-usdc', { name: 'RXN Official Airdrop', lang: 'en' }));
    assert.equal(after.status, 400);
    assert.equal((await after.json()).reason, 'pageName');
    assert.equal(await clubs.of(p.address), null, 'nothing kept');
  });

  // Sent again, an old signature must not bring back words the partner has since changed — the same request sent twice
  // changes nothing.
  it('an old signature sent again is refused; the request kept now stays', async () => {
    const { store, clubs, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    const first = await signed(p, 'club', 'night-club', { name: 'Night Club', lang: 'uk' });
    const replay = first.clone();
    assert.equal((await signRoute(on, first)).status, 200);
    const twice = await signRoute(on, replay.clone());
    assert.equal(twice.status, 200, 'the very request kept, sent twice: nothing changes');
    assert.equal((await clubs.of(p.address)).code, 'night-club');
    assert.equal((await signRoute({ ...on, now: T0 + 60_000 }, await signed(p, 'club', 'night-desk', { name: 'Night Desk', lang: 'en', ...later(30_000) }))).status, 200);
    const old = await signRoute({ ...on, now: T0 + 90_000 }, replay);
    assert.equal(old.status, 409);
    assert.equal((await old.json()).reason, 'stale');
    assert.deepEqual([(await clubs.of(p.address)).code, (await clubs.of(p.address)).name], ['night-desk', 'Night Desk']);
  });

  // A page runs 28 days; on the 29th the desk says it ended, and the partner may ask for the next with a new word. A
  // request RXN returned, or one nobody looked at in two weeks, leaves room for a new one too.
  it('a page that ended, a request returned or stale: the desk says so and a new request is taken', async () => {
    const { store, clubs, competitions, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    const address = p.address.toLowerCase();
    await store.claim({ code: 'alpha', address, at: T0 - 40 * DAY });
    const start = T0 - 30 * DAY;
    await clubs.ask({ partner: address, partnerCode: 'alpha', code: 'night-club', name: 'Night Club', lang: 'en', at: start, signedAt: start, state: 'review', liveAt: null });
    await clubs.live(address, start + 3_600_000);
    await competitions.create({ code: 'night-club', name: 'Night Club', partner: 'alpha', from: '2026-10-21', to: '2026-11-17', rules: { rank: 'return', minVolumeUsd: 0, maxDrawdownBps: null }, at: start, closedAt: null });
    const view = await (await signRoute(on, await signed(p, 'view', ''))).json();
    assert.equal(view.club.state, 'ended', 'the 28 days are over: not «Live»');
    assert.equal(clubAskable(view.club), true);
    assert.equal(clubViewOf(await clubs.of(address), start + 27 * DAY).state, 'live', 'on its last day it is live');
    // The ended page keeps its word: the competition holds it.
    assert.equal((await signRoute(on, await signed(p, 'club', 'night-club', { name: 'Night Club', lang: 'en' }))).status, 409);
    const next = await (await signRoute(on, await signed(p, 'club', 'night-club-2', { name: 'Night Club 2', lang: 'en' }))).json();
    assert.equal(next.club.state, 'review');

    // Returned: the desk says so and why, the word is free, the partner asks again.
    assert.equal(await clubs.back(address, ''), null, 'no reason: not returned');
    await clubs.back(address, 'Pick a name of your own community.');
    const returned = await (await signRoute(on, await signed(p, 'view', ''))).json();
    assert.equal(returned.club.state, 'returned');
    assert.equal(returned.club.reason, 'Pick a name of your own community.');
    assert.equal(clubAskable(returned.club), true);
    assert.equal((await signRoute(on, await signed(p, 'club', 'night-club-3', { name: 'Night Club 3', lang: 'en', ...later(1_000) }))).status, 200);

    // Stale: two weeks in review, the word goes to the next partner who asks; the first sees it expired.
    const q = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'beta', address: q.address.toLowerCase(), at: T0 - 1 });
    const soon = { ...on, now: T0 + 13 * DAY };
    assert.equal((await signRoute(soon, await signed(q, 'club', 'night-club-3', { name: 'Beta club', lang: 'en', ...later(13 * DAY) }))).status, 409, 'still held');
    const gone = { ...on, now: T0 + 15 * DAY };
    assert.equal((await signRoute(gone, await signed(q, 'club', 'night-club-3', { name: 'Beta club', lang: 'en', ...later(15 * DAY) }))).status, 200, 'let go');
    assert.equal(clubViewOf(await clubs.of(address), T0 + 15 * DAY).state, 'expired');
  });

  // A link word that is a community's page word would pass for that community's own link: refused, whether the page is a
  // competition already or another partner's request in review.
  it('a link under a community page’s word is not given: a competition’s word, another partner’s request in review', async () => {
    const { store, clubs, competitions, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    const q = privateKeyToAccount(generatePrivateKey());
    await store.claim({ code: 'alpha', address: p.address.toLowerCase(), at: T0 - 1 });
    await clubs.ask({ partner: p.address.toLowerCase(), partnerCode: 'alpha', code: 'night-club', name: 'Night Club', lang: 'en', at: T0, state: 'review', liveAt: null });
    await competitions.create({ code: 'cup-club', name: 'Cup Club', partner: 'alpha', from: '2026-11-21', to: '2026-11-28', rules: { rank: 'return', minVolumeUsd: 0, maxDrawdownBps: null }, at: T0, closedAt: null });
    for (const code of ['night-club', 'cup-club']) {
      assert.equal((await (await readRoute(on, new Request(`https://rxn.gg/api/partners?code=${code}`))).json()).free, false, code);
      assert.equal((await signRoute(on, await signed(q, 'claim', code))).status, 409, code);
    }
    assert.equal(await store.byAddress(q.address.toLowerCase()), null);
    assert.equal((await signRoute(on, await signed(q, 'claim', 'quiet-club'))).status, 200, 'another word is free');
  });

  // RXN took a live page down on its desk before its 28 days: the desk said «Live» for the rest of them, and a new
  // request was refused as «already live».
  it('a live page RXN took down: the desk says so, and the partner may ask again', async () => {
    const { store, clubs, competitions, on } = world();
    const p = privateKeyToAccount(generatePrivateKey());
    const address = p.address.toLowerCase();
    await store.claim({ code: 'alpha', address, at: T0 - 1 });
    await clubs.ask({ partner: address, partnerCode: 'alpha', code: 'night-club', name: 'Night Club', lang: 'en', at: T0 - DAY, signedAt: T0 - DAY, state: 'review', liveAt: null });
    await competitions.create({ code: 'night-club', name: 'Night Club', partner: 'alpha', from: '2026-11-19', to: '2026-12-16', rules: { rank: 'return', minVolumeUsd: 0, maxDrawdownBps: null }, at: T0 - DAY, closedAt: null });
    await clubs.live(address, T0 - DAY + 3_600_000);
    assert.equal((await (await signRoute(on, await signed(p, 'view', ''))).json()).club.state, 'live');
    assert.equal((await signRoute(on, await signed(p, 'club', 'night-club-2', { name: 'Night Club 2', lang: 'en', ...later(1_000) }))).status, 409, 'live: no second page');
    await competitions.remove('night-club');
    const view = (await (await signRoute(on, await signed(p, 'view', '', later(2_000)))).json()).club;
    assert.equal(view.state, 'removed');
    assert.equal(clubAskable(view), true);
    const next = await (await signRoute(on, await signed(p, 'club', 'night-club-2', { name: 'Night Club 2', lang: 'en', ...later(3_000) }))).json();
    assert.equal(next.club.state, 'review');
  });

  // Two partners asking for one word at the same moment: the second read the word held before the first's request was
  // written, took it as stale and kept its own — both waited «in review» for one page.
  it('two partners asking for one word at once: one holds it, the other is told it is taken', async () => {
    const redis = memoryRedis(() => T0);
    let first = 0;
    // The first partner's request is slow to write after it holds the word; the second's fast.
    const slow = async (cmd) => ((first += 1), first > 2 && (await new Promise((r) => setTimeout(r, 30))), redis.call(cmd));
    const fast = async (cmd) => (await new Promise((r) => setTimeout(r, 5)), redis.call(cmd));
    const a = '0x' + 'a'.repeat(40);
    const b = '0x' + 'b'.repeat(40);
    const ask = (partner) => ({ partner, partnerCode: partner === a ? 'alpha' : 'beta', code: 'same-club', name: 'Club', lang: 'en', at: T0, state: 'review', liveAt: null });
    const results = await Promise.all([redisClubStore(slow, 'rxn:partners:race:').ask(ask(a)), redisClubStore(fast, 'rxn:partners:race:').ask(ask(b))]);
    assert.deepEqual(results, ['ok', 'taken']);
    const held = (await redisClubStore(redis.call, 'rxn:partners:race:').list()).filter((c) => c.code === 'same-club');
    assert.deepEqual(held.map((c) => c.partner), [a]);
  });

  it('on Redis too: a returned word is free, a stale one is taken over, an ended page asks again', async () => {
    const redis = memoryRedis(() => T0);
    for (const store of [memoryClubStore(), redisClubStore(redis.call, 'rxn:partners:again:')]) {
      const a = '0x' + 'a'.repeat(40);
      const b = '0x' + 'b'.repeat(40);
      const ask = (partner, code, at = T0) => ({ partner, partnerCode: partner === a ? 'alpha' : 'beta', code, name: 'Club', lang: 'en', at, state: 'review', liveAt: null });
      assert.equal(await store.ask(ask(a, 'one-club')), 'ok');
      assert.equal(await store.back(a, ' '), null, 'no reason: not returned');
      assert.equal(await store.back(a, 'Too close to RXN.', 'f'.repeat(20)), null, 'another print: not returned');
      const back = await store.back(a, 'Too close to RXN.');
      assert.deepEqual([back.state, back.reason, (await store.of(a)).reason], ['returned', 'Too close to RXN.', 'Too close to RXN.']);
      assert.equal(await store.back(a, 'Again.'), null, 'once');
      assert.equal(await store.ask(ask(b, 'one-club', T0 + 1)), 'ok', 'returned: the word is free');
      assert.equal(await store.ask(ask(a, 'one-club', T0 + 2)), 'taken');
      assert.equal(await store.ask(ask(a, 'one-club', T0 + 1 + 14 * DAY)), 'ok', 'two weeks in review: taken over');
      assert.equal(await store.ask(ask(b, 'two-club', T0 + 15 * DAY)), 'ok');
      assert.equal((await store.live(b, T0 + 15 * DAY)).state, 'live');
      assert.equal(await store.ask(ask(b, 'three-club', T0 + 16 * DAY)), 'live');
      assert.equal(await store.ask(ask(b, 'three-club', T0 + 44 * DAY)), 'ok', 'the page ended');
      assert.equal((await store.of(b)).code, 'three-club');
    }
  });
});
