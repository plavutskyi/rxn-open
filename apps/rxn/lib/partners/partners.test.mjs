import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { codeOf, isCode, landingOf, partnerLink, refOfChannel } from './code.ts';
import { linksOf, partnersOf, referralsFile, resolve } from './graph.ts';
import { linkRoute, LIMITS, readRoute, signRoute } from './http.ts';
import { askJoin, joinedWith, keepFirst, parsePartner, withoutVia } from './keep.ts';
import { microOf, standings, usdcOf, weekLines } from './ledger.ts';
import { checksum, recoverSigner } from './recover.ts';
import { PARTNER, shareBpsOf, shareEndsAt } from './rules.ts';
import { freshAt, messageOf, signedOf } from './sign.ts';
import { memoryPartnerStore, partnerStoreOf } from './store.ts';
import { isRef } from '../ref.ts';

const DAY = 86_400_000;
/** The whole counts of a link, without their places. */
const whole = ({ clicks, joins }) => ({ clicks, joins });
/** A person's browser, as it names itself: what a click on a link comes with. */
const BROWSER = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15' };
const T0 = Date.parse('2026-11-02T00:00:00Z');
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);
const D = '0x' + 'd'.repeat(40);
const P = '0x' + '1'.repeat(40);
const Q = '0x' + '2'.repeat(40);

describe('code', () => {
  it('takes a word and refuses what could carry a wallet, a phone or pass for RXN', () => {
    for (const ok of ['alpha', 'night-desk', 'k9x', 'trader2026']) assert.equal(isCode(ok), true, ok);
    for (const bad of ['ab', 'a'.repeat(21), '-ab', 'ab-', 'a--b', 'Alpha', 'rxn', 'admin', 'r-x-n', 'rxn-team', 'ryntra1', 'rxnsupport', 'officialrxn', 'rxngg-help', 'hyperliquid-team', 'the-admins', '0x4480dcf8', 'deadbeefdeadbeef00', '3805551234', 'a b', 'üser'])
      assert.equal(isCode(bad), false, bad);
    assert.equal(codeOf('  Night-Desk '), 'night-desk');
    assert.equal(codeOf('0x' + 'a'.repeat(40)), null);
  });

  it('a link carries the code and a channel tag that is a place, never a person', () => {
    assert.equal(partnerLink('https://rxn.gg/', 'alpha'), 'https://rxn.gg/r/alpha');
    assert.equal(partnerLink('https://rxn.gg', 'alpha', 'x'), 'https://rxn.gg/r/alpha?c=x');
    assert.equal(refOfChannel('x'), 'partner-x');
    assert.equal(refOfChannel('li'), 'partner-li');
    assert.equal(refOfChannel('toString'), 'partner');
    for (const ref of ['partner', 'partner-x', 'partner-li']) assert.equal(isRef(ref), true, ref);
    assert.equal(landingOf('alpha', 'x', true), '/?ref=partner-x&via=alpha');
    assert.equal(landingOf('alpha', null, false), '/?ref=partner');
    assert.equal(landingOf(null, 'li', false), '/?ref=partner-li');
  });

  it('a prediction event a widget names lands on that event, in its language when RXN speaks it; a code no one holds rides on without it', () => {
    const q = (s) => new URLSearchParams(s);
    assert.equal(landingOf('alpha', 'embed', true, q('event=q545')), '/trade?ref=partner-embed&via=alpha&tab=predictions&event=q545');
    assert.equal(landingOf('alpha', 'embed', true, q('event=agg:ev-fr&lang=uk')), '/uk/trade?ref=partner-embed&via=alpha&tab=predictions&event=agg:ev-fr');
    assert.equal(landingOf('ghost', 'embed', false, q('event=q545&lang=uk')), '/uk/trade?ref=partner-embed&tab=predictions&event=q545');
    // A word that is no event, or no language RXN speaks, is dropped: never a path of someone else's making.
    assert.equal(landingOf('alpha', 'embed', true, q('event=../admin')), '/?ref=partner-embed&via=alpha');
    assert.equal(landingOf('alpha', 'embed', true, q('event=q545&lang=../x')), '/trade?ref=partner-embed&via=alpha&tab=predictions&event=q545');
    assert.equal(landingOf('alpha', 'embed', true, q('event=q545&lang=xx')), '/trade?ref=partner-embed&via=alpha&tab=predictions&event=q545');
  });
});

describe('the browser keeps the first link for 30 days', () => {
  it('first link holds; a second in the window changes nothing', () => {
    const first = keepFirst(null, 'alpha', T0);
    assert.deepEqual(first, { code: 'alpha', at: T0, joined: [] });
    assert.equal(keepFirst(first, 'beta', T0 + DAY), first);
    assert.equal(keepFirst(null, 'not a code', T0), null);
  });

  it('forgets a link after 30 days, joined or not', () => {
    const raw = JSON.stringify({ code: 'alpha', at: T0, joined: [] });
    assert.ok(parsePartner(raw, T0 + 30 * DAY));
    assert.equal(parsePartner(raw, T0 + 30 * DAY + 1), null);
    const joined = JSON.stringify({ code: 'alpha', at: T0, joined: [A] });
    assert.ok(parsePartner(joined, T0 + 29 * DAY));
    assert.equal(parsePartner(joined, T0 + 31 * DAY), null);
    assert.equal(parsePartner('{"code":"rxn","at":1,"joined":[]}', T0), null);
    assert.equal(parsePartner('nope', T0), null);
  });

  it('asks each wallet once; «not now» stops asking', () => {
    const m = keepFirst(null, 'alpha', T0);
    assert.equal(askJoin(m, A), true);
    assert.equal(askJoin(joinedWith(m, A.toUpperCase().replace('0X', '0x')), A), false);
    assert.equal(askJoin({ ...m, dismissed: true }, A), false);
    assert.equal(askJoin(m, null), false);
    assert.equal(withoutVia('https://rxn.gg/?ref=partner&via=alpha'), 'https://rxn.gg/?ref=partner');
  });
});

const partners = [
  { code: 'pee', address: P, at: T0 - DAY },
  { code: 'queue', address: Q, at: T0 - DAY },
];
const never = () => null;
const apart = () => false;

describe('the graph of invitations', () => {
  it('first claim of a code and of a wallet holds; a code the operator took back brings nobody', () => {
    const held = partnersOf([...partners, { code: 'pee', address: A, at: T0 }, { code: 'other', address: P, at: T0 }]);
    assert.equal(held.size, 2);
    assert.equal(held.get('pee').address, P);
    assert.equal(partnersOf(partners, ['pee']).has('pee'), false);
    const g = resolve({ partners, joins: [{ referee: A, code: 'pee', at: T0 }], firstTradeAt: never, linked: apart, revoked: ['pee'] });
    assert.deepEqual([g.bindings.length, g.voided.length], [0, 0]);
  });

  it('holds back a trader whose ledger was not read', () => {
    const g = resolve({ partners, joins: [{ referee: A, code: 'pee', at: T0 }], firstTradeAt: never, linked: apart, unchecked: (w) => w === A });
    assert.equal(g.voided[0].why, 'unchecked');
  });

  it('refuses self-invitation', () => {
    const g = resolve({ partners, joins: [{ referee: P, code: 'pee', at: T0 }], firstTradeAt: never, linked: apart });
    assert.deepEqual(g.bindings, []);
    assert.equal(g.voided[0].why, 'self');
  });

  it('refuses a wallet that traded on RXN before it joined', () => {
    const g = resolve({ partners, joins: [{ referee: A, code: 'pee', at: T0 }], firstTradeAt: () => T0 - 1, linked: apart });
    assert.equal(g.voided[0].why, 'before');
  });

  it('refuses wallets that traded with each other', () => {
    const linked = linksOf([{ user: A, counterparty: P }]);
    const g = resolve({ partners, joins: [{ referee: A, code: 'pee', at: T0 }], firstTradeAt: never, linked });
    assert.equal(g.voided[0].why, 'linked');
    assert.equal(linked(P, A), true);
    assert.equal(linked(P, B), false);
  });

  it('refuses rings of two and of three, and keeps the path that leads into a ring out of it', () => {
    const ps = [...partners, { code: 'abc', address: A, at: T0 - DAY }, { code: 'bcd', address: B, at: T0 - DAY }, { code: 'cde', address: C, at: T0 - DAY }];
    const two = resolve({ partners: ps, joins: [{ referee: A, code: 'bcd', at: T0 }, { referee: B, code: 'abc', at: T0 }], firstTradeAt: never, linked: apart });
    assert.deepEqual(two.bindings, []);
    assert.deepEqual(two.voided.map((v) => v.why), ['ring', 'ring']);
    const three = resolve({
      partners: ps,
      joins: [{ referee: A, code: 'bcd', at: T0 }, { referee: B, code: 'cde', at: T0 }, { referee: C, code: 'abc', at: T0 }, { referee: D, code: 'abc', at: T0 }],
      firstTradeAt: never,
      linked: apart,
    });
    assert.deepEqual(three.bindings.map((b) => b.referee), [D]);
    assert.equal(three.voided.filter((v) => v.why === 'ring').length, 3);
  });

  it('first join holds; a later code replaces it only after 30 days and only before the first trade', () => {
    const joins = [{ referee: A, code: 'pee', at: T0 }, { referee: A, code: 'queue', at: T0 + 29 * DAY }];
    assert.equal(resolve({ partners, joins, firstTradeAt: never, linked: apart }).bindings[0].referrer, P);
    const late = [{ referee: A, code: 'pee', at: T0 }, { referee: A, code: 'queue', at: T0 + 30 * DAY }];
    assert.equal(resolve({ partners, joins: late, firstTradeAt: never, linked: apart }).bindings[0].referrer, Q);
    // Traded on day 10 with the first partner: frozen for good.
    const frozen = resolve({ partners, joins: late, firstTradeAt: () => T0 + 10 * DAY, linked: apart });
    assert.equal(frozen.bindings[0].referrer, P);
  });

  it('a join to an unknown code, or before its code was claimed, is no join', () => {
    const g = resolve({ partners, joins: [{ referee: A, code: 'nobody', at: T0 }, { referee: B, code: 'pee', at: T0 - 2 * DAY }], firstTradeAt: never, linked: apart });
    assert.deepEqual(g.bindings, []);
    assert.deepEqual(g.voided, []);
  });

  it('writes the one graph in the shape points read', () => {
    const g = resolve({ partners, joins: [{ referee: A.toUpperCase().replace('0X', '0x'), code: 'pee', at: T0 }], firstTradeAt: never, linked: apart });
    assert.deepEqual(JSON.parse(referralsFile(g)), { referrals: [{ referee: A, referrer: P, at: T0, code: 'pee' }] });
  });
});

describe('the share', () => {
  it('ends twelve months after the first trade, to the millisecond', () => {
    assert.equal(shareEndsAt(Date.parse('2026-11-05T13:14:15.678Z')), Date.parse('2027-11-05T13:14:15.678Z'));
    assert.equal(shareEndsAt(Date.parse('2028-02-29T10:00:00Z')), Date.parse('2029-03-01T10:00:00Z'));
  });

  it('counts fills inside the twelve months and the week, never before the first trade', () => {
    const first = Date.parse('2026-11-03T10:00:00Z');
    const end = shareEndsAt(first);
    const bindings = [{ referee: A, referrer: P, code: 'pee', at: first - DAY }];
    const fill = (at, feeMicro) => ({ user: A, at, feeMicro, notionalMicro: feeMicro * 5_000 });
    const week = { fromMs: end - 3 * DAY, toMs: end + 3 * DAY };
    const lines = weekLines(bindings, [fill(end - 1, 1_000_000), fill(end, 9_000_000), fill(end + 1, 9_000_000)], () => first, week);
    assert.equal(lines[0].feesMicro, 1_000_000);
    assert.equal(lines[0].earnedMicro, 250_000);
    assert.equal(lines[0].traders, 1);
    const early = weekLines(bindings, [fill(first - 1, 5_000_000)], () => first, { fromMs: first - DAY, toMs: first + DAY });
    assert.equal(early[0].feesMicro, 0);
    assert.equal(early[0].referees, 1);
  });

  it('rounds down once per partner, and an ambassador is held between 25 % and 40 %', () => {
    const first = T0;
    const bindings = [{ referee: A, referrer: P, code: 'pee', at: T0 - 1 }, { referee: B, referrer: P, code: 'pee', at: T0 - 1 }];
    const fills = [{ user: A, at: T0 + 1, feeMicro: 3, notionalMicro: 15_000 }, { user: B, at: T0 + 2, feeMicro: 3, notionalMicro: 15_000 }];
    assert.equal(weekLines(bindings, fills, () => first, { fromMs: T0, toMs: T0 + DAY })[0].earnedMicro, 1); // 6 × 25 % = 1.5 → 1
    assert.equal(shareBpsOf(P, { [P]: 9_000 }), PARTNER.ambassadorMaxBps);
    assert.equal(shareBpsOf(P, { [P]: 100 }), PARTNER.shareBps);
    assert.equal(shareBpsOf(P, { [P]: 3_250 }), 3_250);
    assert.equal(weekLines(bindings, fills, () => first, { fromMs: T0, toMs: T0 + DAY }, { [P]: 4_000 })[0].earnedMicro, 2);
  });

  it('pays from $10 owed; less waits; paid above earned is said, never netted', () => {
    const line = (earnedMicro) => [{ partner: P, code: 'pee', shareBps: 2_500, referees: 1, traders: 1, volumeMicro: 0, feesMicro: 0, earnedMicro, uncreditedMicro: 0 }];
    const below = standings([line(9_999_999)], [], T0).standings[0];
    assert.equal(below.dueMicro, 0);
    assert.equal(below.owedMicro, 9_999_999);
    assert.equal(standings([line(9_999_999), line(1)], [], T0).standings[0].dueMicro, 10_000_000);
    const paid = standings([line(30_000_000)], [{ partner: P, micro: 25_000_000, at: T0, tx: '0x01' }], T0).standings[0];
    assert.deepEqual([paid.owedMicro, paid.dueMicro], [5_000_000, 0]);
    const over = standings([line(5_000_000)], [{ partner: P, micro: 7_000_000, at: T0, tx: '0x02' }], T0);
    assert.deepEqual([over.standings[0].owedMicro, over.standings[0].overpaidMicro], [0, 2_000_000]);
    const stray = standings([line(5_000_000)], [{ partner: Q, micro: 1, at: T0, tx: '0x03' }, { partner: P, micro: 1, at: T0 + 1, tx: '0x04' }], T0);
    assert.equal(stray.stray.length, 1);
    assert.equal(stray.standings[0].paidMicro, 0);
  });

  it('credits only fills in the builder file; a trader’s own fill after the file stops is shown, not credited', () => {
    const bindings = [{ referee: A, referrer: P, code: 'pee', at: T0 - 1 }];
    const fills = [{ user: A, at: T0 + 1, feeMicro: 4_000_000, notionalMicro: 1 }, { user: A, at: T0 + 2, feeMicro: 8_000_000, notionalMicro: 1, inferred: true }];
    const [l] = weekLines(bindings, fills, () => T0, { fromMs: T0, toMs: T0 + DAY });
    assert.deepEqual([l.feesMicro, l.earnedMicro, l.uncreditedMicro], [4_000_000, 1_000_000, 8_000_000]);
  });

  it('counts a payout made after the week once the statement is made after it', () => {
    const line = [{ partner: P, code: 'pee', shareBps: 2_500, referees: 1, traders: 1, volumeMicro: 0, feesMicro: 0, earnedMicro: 25_000_000, uncreditedMicro: 0 }];
    const paidLater = [{ partner: P, micro: 25_000_000, at: T0 + 8 * DAY, tx: '0x01' }];
    assert.equal(standings([line], paidLater, T0 + 9 * DAY).standings[0].dueMicro, 0);
  });

  it('reads and writes micro-USDC without a float', () => {
    assert.equal(microOf('0.040123'), 40_123);
    assert.equal(microOf('12'), 12_000_000);
    assert.equal(microOf('-1'), null);
    assert.equal(usdcOf(12_345_678), '12.345678');
  });
});

describe('the words a wallet signs', () => {
  it('rebuilds the message from fields and keeps it ten minutes', () => {
    const body = { kind: 'claim', code: 'alpha', address: A, nonce: '0123456789abcdef', issuedAt: new Date(T0).toISOString() };
    const s = signedOf(body, 'rxn.gg');
    assert.ok(messageOf(s).startsWith('rxn.gg wants you to sign in with your Ethereum account:\n' + A));
    assert.match(messageOf(s), /Claim the RXN partner link rxn\.gg\/r\/alpha/);
    assert.equal(freshAt(s, T0 + 10 * 60_000), true);
    assert.equal(freshAt(s, T0 + 10 * 60_000 + 1), false);
    assert.equal(freshAt(s, T0 - 3 * 60_000), false);
    assert.equal(signedOf({ ...body, code: 'admin' }, 'rxn.gg'), null);
    assert.equal(signedOf({ ...body, kind: 'pay' }, 'rxn.gg'), null);
    const view = signedOf({ kind: 'view', address: A, nonce: '0123456789abcdef', issuedAt: new Date(T0).toISOString() }, 'rxn.gg');
    assert.match(messageOf(view), /Open my RXN partner page/);
    assert.equal(signedOf({ kind: 'view', code: 'alpha', address: A, nonce: '0123456789abcdef', issuedAt: new Date(T0).toISOString() }, 'rxn.gg'), null);
  });
});

/** A page's request to its own site, signed by `account`. */
async function signedRequest(account, kind, code, now, extra = {}) {
  const fields = { kind, ...(kind === 'view' ? {} : { code }), address: account.address, nonce: 'abcdef0123456789', issuedAt: new Date(now).toISOString() };
  const signature = await account.signMessage({ message: messageOf({ code: '', ...fields, host: 'rxn.gg' }) });
  const text = JSON.stringify({ ...fields, signature, ...extra.body });
  return new Request('https://rxn.gg/api/partners', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': extra.site ?? 'same-origin' },
    body: text,
  });
}

describe('the routes', () => {
  const deps = (store, now = T0) => ({ store, recover: recoverSigner, checksum, site: 'https://rxn.gg', now, onVercel: false });

  it('writes the words to sign itself, the address in EIP-55, so a wallet reads them as a sign-in', async () => {
    const store = memoryPartnerStore();
    const p = privateKeyToAccount(generatePrivateKey());
    const text = JSON.stringify({ step: 'prepare', kind: 'claim', code: 'alpha', address: p.address.toLowerCase() });
    const r = await signRoute(deps(store), new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': 'same-origin' }, body: text }));
    const words = await r.json();
    assert.equal(words.address, p.address);
    assert.ok(words.message.split('\n')[1] === p.address);
    const signature = await p.signMessage({ message: words.message });
    const body = JSON.stringify({ kind: 'claim', code: 'alpha', address: p.address.toLowerCase(), nonce: words.nonce, issuedAt: words.issuedAt, signature });
    const ok = await signRoute(deps(store), new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(body.length), 'sec-fetch-site': 'same-origin' }, body }));
    assert.equal((await ok.json()).partner.code, 'alpha');
  });

  it('«Claim»: a partner owed the least payout asks to be paid now — no signature, their own address only; it stands until a payout after it', async () => {
    const store = memoryPartnerStore();
    const p = privateKeyToAccount(generatePrivateKey());
    assert.equal((await signRoute(deps(store), await signedRequest(p, 'claim', 'payme', T0))).status, 200);
    const me = p.address.toLowerCase();
    const ask = (address, site = 'same-origin', now = T0 + 1_000) => {
      const text = JSON.stringify({ step: 'pay', address });
      return signRoute(deps(store, now), new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': site }, body: text }));
    };
    // Owed less than $10: nothing to ask yet.
    store.putStats(me, { through: '2026-11-08', traders: 2, volumeMicro: 1, feesMicro: 1, earnedMicro: 9_000_000, paidMicro: 0 });
    const early = await ask(me);
    assert.equal(early.status, 409);
    assert.equal((await early.json()).code, 'payMin');
    store.putStats(me, { through: '2026-11-08', traders: 2, volumeMicro: 1, feesMicro: 1, earnedMicro: 24_100_000, paidMicro: 0 });
    assert.equal((await ask(me, 'cross-site')).status, 403, 'another site cannot ask');
    assert.equal((await ask('0x' + '5'.repeat(40))).status, 404, 'no partner at that address');
    const ok = await ask(me);
    assert.equal(ok.status, 200);
    assert.deepEqual((await ok.json()).asked, { at: T0 + 1_000, micro: 24_100_000 });
    // The partner's page says it; a payout after it closes it.
    const page = async () => (await signRoute(deps(store, T0 + 2_000), await signedRequest(p, 'view', '', T0 + 2_000))).json();
    assert.deepEqual((await page()).asked, { at: T0 + 1_000, micro: 24_100_000 });
    await store.pay({ partner: me, micro: 24_100_000, at: T0 + 1_500, tx: '0x' + 'a'.repeat(64) });
    assert.equal((await page()).asked, null);
  });

  it('says the programme is closed while there is no store', async () => {
    assert.equal(partnerStoreOf({}), null);
    assert.equal(partnerStoreOf({ RXN_PARTNERS_STORE: 'fixtures', VERCEL_ENV: 'production' }), null);
    assert.equal(partnerStoreOf({ RXN_PARTNERS_STORE: 'fixtures', VERCEL_ENV: 'preview' }), null);
    const read = await readRoute(deps(null), new Request('https://rxn.gg/api/partners?address=' + A));
    assert.deepEqual(await read.json(), { open: false });
    const sign = await signRoute(deps(null), new Request('https://rxn.gg/api/partners', { method: 'POST' }));
    assert.equal(sign.status, 404);
    const link = await linkRoute(deps(null), new Request('https://rxn.gg/r/alpha'), 'alpha');
    assert.equal(link.status, 302);
    assert.equal(link.headers.get('location'), 'https://rxn.gg/?ref=partner');
  });

  it('claims a code with the wallet’s signature; a second wallet cannot take it; one wallet holds one code', async () => {
    const store = memoryPartnerStore();
    const p = privateKeyToAccount(generatePrivateKey());
    const q = privateKeyToAccount(generatePrivateKey());
    const ok = await signRoute(deps(store), await signedRequest(p, 'claim', 'alpha', T0));
    assert.equal(ok.status, 200);
    const page = await ok.json();
    assert.deepEqual(page.partner, { code: 'alpha', link: 'https://rxn.gg/r/alpha', shareBps: 2_500, revoked: false });
    assert.equal((await signRoute(deps(store), await signedRequest(p, 'claim', 'alpha', T0))).status, 200);
    assert.equal((await signRoute(deps(store), await signedRequest(q, 'claim', 'alpha', T0))).status, 409);
    assert.equal((await signRoute(deps(store), await signedRequest(p, 'claim', 'beta', T0))).status, 409);
    // A partner's page goes to its own signature only: an address alone reads nothing.
    assert.deepEqual(await (await readRoute(deps(store), new Request('https://rxn.gg/api/partners?address=' + p.address))).json(), { open: true });
    const view = await (await signRoute(deps(store), await signedRequest(p, 'view', '', T0))).json();
    assert.equal(view.partner.code, 'alpha');
    assert.deepEqual(whole(view.counts), { clicks: 0, joins: 0 });
    assert.deepEqual(view.payouts, []);
    // Their own payouts only, newest first; one marked for later is not shown yet.
    await store.pay({ partner: p.address.toLowerCase(), micro: 12_500_000, at: T0 - 7 * 86_400_000, tx: `0x${'1'.repeat(64)}` });
    await store.pay({ partner: p.address.toLowerCase(), micro: 20_000_000, at: T0 - 86_400_000, tx: `0x${'2'.repeat(64)}` });
    await store.pay({ partner: q.address.toLowerCase(), micro: 99_000_000, at: T0 - 86_400_000, tx: `0x${'3'.repeat(64)}` });
    await store.pay({ partner: p.address.toLowerCase(), micro: 1_000_000, at: T0 + 86_400_000, tx: `0x${'4'.repeat(64)}` });
    const paid = await (await signRoute(deps(store), await signedRequest(p, 'view', '', T0))).json();
    assert.deepEqual(paid.payouts.map((x) => [x.micro, x.tx.slice(0, 3)]), [[20_000_000, '0x2'], [12_500_000, '0x1']]);
    const stranger = await (await signRoute(deps(store), await signedRequest(q, 'view', '', T0))).json();
    assert.equal(stranger.partner, null);
    assert.deepEqual(await (await readRoute(deps(store), new Request('https://rxn.gg/api/partners?code=alpha'))).json(), { open: true, valid: true, free: false });
  });

  it('refuses a signature from another wallet, an old one, another site and one’s own link', async () => {
    const store = memoryPartnerStore();
    const p = privateKeyToAccount(generatePrivateKey());
    const t = privateKeyToAccount(generatePrivateKey());
    await signRoute(deps(store), await signedRequest(p, 'claim', 'alpha', T0));
    const forged = await signedRequest(t, 'join', 'alpha', T0, { body: { address: privateKeyToAccount(generatePrivateKey()).address } });
    assert.equal((await signRoute(deps(store), forged)).status, 400);
    assert.equal((await signRoute(deps(store, T0 + 11 * 60_000), await signedRequest(t, 'join', 'alpha', T0))).status, 400);
    assert.equal((await signRoute(deps(store), await signedRequest(t, 'join', 'alpha', T0, { site: 'cross-site' }))).status, 403);
    assert.equal((await signRoute(deps(store), await signedRequest(p, 'join', 'alpha', T0))).status, 400);
    assert.equal((await signRoute(deps(store), await signedRequest(t, 'join', 'nobody', T0))).status, 404);
    const joined = await signRoute(deps(store), await signedRequest(t, 'join', 'alpha', T0));
    assert.equal(joined.status, 200);
    const log = await store.log();
    // The words it signed said the partner sees it shortened: the join is `told`; no place said, none kept.
    assert.deepEqual(log.joins, [{ referee: t.address.toLowerCase(), code: 'alpha', at: T0, told: true }]);
    // The place rides beside the signature: one of the closed list is kept, any other word is not.
    const u = privateKeyToAccount(generatePrivateKey());
    const w = privateKeyToAccount(generatePrivateKey());
    assert.equal((await signRoute(deps(store), await signedRequest(u, 'join', 'alpha', T0, { body: { source: 'tg' } }))).status, 200);
    assert.equal((await signRoute(deps(store), await signedRequest(w, 'join', 'alpha', T0, { body: { source: 'toString' } }))).status, 200);
    const later = (await store.log()).joins;
    assert.equal(later.find((j) => j.referee === u.address.toLowerCase()).source, 'tg');
    assert.equal('source' in later.find((j) => j.referee === w.address.toLowerCase()), false);
    assert.match(messageOf({ kind: 'join', code: 'alpha', address: u.address, host: 'rxn.gg', nonce: 'abcdef0123456789', issuedAt: new Date(T0).toISOString() }), /The partner sees my address shortened, the days I joined and traded, and my volume and fees on RXN\./);
  });

  it('counts tries per caller before looking at a signature', async () => {
    const store = memoryPartnerStore();
    const t = privateKeyToAccount(generatePrivateKey());
    for (let i = 0; i < LIMITS.sign.caller; i += 1) await signRoute(deps(store), await signedRequest(t, 'join', 'alpha', T0));
    assert.equal((await signRoute(deps(store), await signedRequest(t, 'join', 'alpha', T0))).status, 429);
  });

  it('a link counts one click for a known code, not for a prefetch, and opens the site', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'alpha', address: P, at: T0 });
    const go = await linkRoute(deps(store), new Request('https://rxn.gg/r/Alpha?c=li', { headers: BROWSER }), 'Alpha');
    assert.equal(go.headers.get('location'), 'https://rxn.gg/?ref=partner-li&via=alpha');
    await linkRoute(deps(store), new Request('https://rxn.gg/r/alpha', { headers: { ...BROWSER, 'sec-purpose': 'prefetch' } }), 'alpha');
    await linkRoute(deps(store), new Request('https://rxn.gg/r/zzz-unknown', { headers: BROWSER }), 'zzz-unknown');
    const odd = await linkRoute(deps(store), new Request('https://rxn.gg/r/%E0'), '%E0');
    assert.equal(odd.headers.get('location'), 'https://rxn.gg/?ref=partner');
    const counts = await store.counts('alpha');
    assert.deepEqual(whole(counts), { clicks: 1, joins: 0 });
    assert.equal(counts.sources.clicks.li, 1, 'counted under its place');
  });

  it('a link answers before its click is counted, when the work may finish after the answer', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'alpha', address: P, at: T0 });
    const queued = [];
    const go = await linkRoute({ ...deps(store), later: (work) => queued.push(work) }, new Request('https://rxn.gg/r/alpha?c=x', { headers: BROWSER }), 'alpha');
    assert.equal(go.headers.get('location'), 'https://rxn.gg/?ref=partner-x&via=alpha', 'the code is checked before the answer');
    assert.equal(queued.length, 1);
    assert.deepEqual(whole(await store.counts('alpha')), { clicks: 0, joins: 0 }, 'not yet counted');
    await queued[0]();
    assert.deepEqual(whole(await store.counts('alpha')), { clicks: 1, joins: 0 });
    await linkRoute({ ...deps(store), later: (work) => queued.push(work) }, new Request('https://rxn.gg/r/zzz-unknown', { headers: BROWSER }), 'zzz-unknown');
    assert.equal(queued.length, 1, 'an unknown code queues nothing');
  });

  it('a HEAD, a link preview or a script is no click — the same answer, counted only as left out', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'alpha', address: P, at: T0 });
    const left = [];
    const skipped = async (day) => void left.push(day);
    const robots = [
      new Request('https://rxn.gg/r/alpha', { method: 'HEAD', headers: BROWSER }),
      new Request('https://rxn.gg/r/alpha', { headers: { 'user-agent': 'Twitterbot/1.0' } }),
      new Request('https://rxn.gg/r/alpha', { headers: { 'user-agent': 'TelegramBot (like TwitterBot)' } }),
      new Request('https://rxn.gg/r/alpha', { headers: { 'user-agent': 'WhatsApp/2.23.20.0 A' } }),
      new Request('https://rxn.gg/r/alpha', { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' } }),
      new Request('https://rxn.gg/r/alpha', { headers: { 'user-agent': 'curl/8.4.0' } }),
      new Request('https://rxn.gg/r/alpha'),
    ];
    for (const request of robots) {
      const go = await linkRoute({ ...deps(store), skipped }, request, 'alpha');
      assert.equal(go.status, 302, request.headers.get('user-agent') ?? request.method);
      assert.equal(go.headers.get('location'), 'https://rxn.gg/?ref=partner&via=alpha', 'the same answer as a person gets');
    }
    assert.deepEqual(whole(await store.counts('alpha')), { clicks: 0, joins: 0 }, 'none of them is a click');
    assert.deepEqual(left, robots.map(() => '2026-11-02'), 'each counted as left out on its day');
    await linkRoute({ ...deps(store), skipped }, new Request('https://rxn.gg/r/zzz-unknown', { headers: { 'user-agent': 'Twitterbot/1.0' } }), 'zzz-unknown');
    await linkRoute({ ...deps(store), skipped }, new Request('https://rxn.gg/r/alpha', { headers: { ...BROWSER, 'sec-purpose': 'prefetch' } }), 'alpha');
    assert.equal(left.length, robots.length, 'an unknown code, or a browser\'s prefetch, is not counted as left out');
    await linkRoute({ ...deps(store), skipped }, new Request('https://rxn.gg/r/alpha', { headers: BROWSER }), 'alpha');
    assert.deepEqual(whole(await store.counts('alpha')), { clicks: 1, joins: 0 }, 'a person is');
    await linkRoute(deps(store), new Request('https://rxn.gg/r/alpha', { method: 'HEAD' }), 'alpha');
    assert.deepEqual(whole(await store.counts('alpha')), { clicks: 1, joins: 0 }, 'without the count of places, left out all the same');
  });
});

describe('the share over the partner’s page', () => {
  it('is the step of this recount under the second rules — the same the desk shows — and 25 % under the first', async () => {
    const { PARTNER2 } = await import('./rules.ts');
    const now = Date.parse('2026-11-26T12:00:00Z');
    const account = privateKeyToAccount(generatePrivateKey());
    const me = account.address.toLowerCase();
    const store = memoryPartnerStore();
    await store.claim({ code: 'alpha', address: me, at: now - 30 * DAY });
    const line = { partner: me, code: 'alpha', shareBps: 3_500, referees: 20, traders: 15, volumeMicro: 0, feesMicro: 0, earnedMicro: 0, uncreditedMicro: 0, active: 15 };
    await store.keep([
      {
        v: 1,
        kind: 'rxn.partners-statement',
        week: { label: '2026-W47', start: '2026-11-16', end: '2026-11-22' },
        readAt: Date.parse('2026-11-25T05:00:00Z'),
        complete: true,
        rules: { shareBps: PARTNER.shareBps, months: PARTNER2.months, payoutMinMicro: PARTNER2.payoutMinMicro, version: 'p2' },
        lines: [line],
        standings: [],
        due: [],
        dueMicro: 0,
        voided: [],
        voidedBy: { self: 0, before: 0, linked: 0, ring: 0, unchecked: 0 },
        bindings: 20,
        totals: [],
        stray: [],
        notes: [],
        held: [],
      },
    ]);
    const deps = (second) => ({ store, recover: recoverSigner, checksum, site: 'https://rxn.gg', now, onVercel: false, second });
    const on = await (await signRoute(deps(true), await signedRequest(account, 'view', '', now))).json();
    assert.deepEqual([on.partner.shareBps, on.partner.months], [3_500, PARTNER2.months]);
    const off = await (await signRoute(deps(false), await signedRequest(account, 'view', '', now))).json();
    assert.deepEqual([off.partner.shareBps, 'months' in off.partner], [2_500, false]);
    // A new recount with no statement of it yet: the least share, never the old step.
    const later = await (await signRoute({ ...deps(true), now: Date.parse('2026-12-01T12:00:00Z') }, await signedRequest(account, 'view', '', Date.parse('2026-12-01T12:00:00Z')))).json();
    assert.equal(later.partner.shareBps, 2_500);
  });
});
