/**
 * The partner's cabinet: the week's breakdown by trader and by day adds up to the very lines the money is paid
 * from; a statement whose breakdown does not is refused; the cabinet shows no full address, and a shortened one only for
 * a trader told so; the places of a link are counted; the made-up weeks are what real weeks would be.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { parseStatement } from './books.ts';
import { cabinetsOf, maskOf, parseCabinet } from './cabinet.ts';
import { isSource, sourceOfChannel } from './code.ts';
import { fixtureBooks, FIXTURE_PARTNERS } from './fixtures.ts';
import { signRoute } from './http.ts';
import { keepFirst, parsePartner, sourceOfRef } from './keep.ts';
import { weekBreakdown, weekLines } from './ledger.ts';
import { checksum, recoverSigner } from './recover.ts';
import { messageOf } from './sign.ts';
import { memoryPartnerStore, partnerStoreOf } from './store.ts';

const DAY = 86_400_000;
const M = 1_000_000;
const T0 = Date.parse('2026-11-02T00:00:00Z');
const week = { fromMs: T0, toMs: T0 + 7 * DAY };
const P = '0x' + '1'.repeat(40);
const Q = '0x' + '2'.repeat(40);
const a = (n) => `0x${n.toString(16).padStart(40, 'a')}`;
const FULL = /0x[0-9a-f]{40}/i;

/** A week of three partners' traders, with every kind of fill the ledger must leave out. */
function sample() {
  const bindings = [
    { referee: a(1), referrer: P, code: 'pee', at: T0 - DAY, source: 'x', told: true },
    { referee: a(2), referrer: P, code: 'pee', at: T0 + DAY, source: 'tg' },
    { referee: a(3), referrer: P, code: 'pee', at: T0 + 2 * DAY },
    { referee: a(4), referrer: Q, code: 'queue', at: T0 - 400 * DAY, told: true },
    { referee: a(5), referrer: Q, code: 'queue', at: T0 + 10 * DAY, told: true },
  ];
  const first = { [a(1)]: T0 - DAY, [a(2)]: T0 + DAY + 1, [a(4)]: T0 - 370 * DAY };
  const fills = [
    { user: a(1), at: T0 + 1_000, feeMicro: 400, notionalMicro: 1_000 * M },
    { user: a(1).toUpperCase().replace('0X', '0x'), at: T0 + DAY + 5, feeMicro: 399, notionalMicro: 997 * M },
    { user: a(1), at: T0 + 2 * DAY, feeMicro: 1_000, notionalMicro: 2_500 * M, inferred: true },
    { user: a(1), at: T0 - 5, feeMicro: 9_999, notionalMicro: 9 * M },
    { user: a(2), at: T0 + DAY, feeMicro: 77, notionalMicro: 7 * M },
    { user: a(2), at: T0 + 3 * DAY, feeMicro: 4_003, notionalMicro: 10_007 * M },
    { user: a(2), at: T0 + 3 * DAY + 60_000, feeMicro: 4_003, notionalMicro: 10_007 * M },
    { user: a(4), at: T0 + 4 * DAY, feeMicro: 50_000, notionalMicro: 100 * M },
    { user: a(5), at: T0 + 5 * DAY, feeMicro: 50_000, notionalMicro: 100 * M },
    { user: a(9), at: T0 + 5 * DAY, feeMicro: 50_000, notionalMicro: 100 * M },
  ];
  return { bindings, fills, firstTradeAt: (w) => first[w.toLowerCase()] ?? null };
}

/** A whole statement of the sample's week, as the job writes it. */
function statementOf(extra = {}) {
  const { bindings, fills, firstTradeAt } = sample();
  const lines = weekLines(bindings, fills, firstTradeAt, week);
  const { referrals, days } = weekBreakdown(bindings, fills, firstTradeAt, week);
  return {
    v: 1,
    kind: 'rxn.partners-statement',
    week: { label: '2026-W45', start: '2026-11-02', end: '2026-11-08' },
    readAt: T0 + 9 * DAY,
    complete: true,
    rules: { shareBps: 2_500, months: 12, payoutMinMicro: 10 * M },
    lines,
    standings: lines.map((l) => ({ partner: l.partner, code: l.code, earnedMicro: l.earnedMicro, paidMicro: 0, owedMicro: l.earnedMicro, dueMicro: 0, overpaidMicro: 0 })),
    due: [],
    dueMicro: 0,
    voided: [],
    voidedBy: { self: 0, before: 0, linked: 0, ring: 0, unchecked: 0 },
    bindings: bindings.length,
    totals: lines.map((l) => ({ partner: l.partner, volumeMicro: l.volumeMicro, feesMicro: l.feesMicro })),
    stray: [],
    notes: [],
    referrals,
    days,
    ...extra,
  };
}

describe('the week by trader and by day', () => {
  it('adds up to the lines the money is paid from: the same fills, nothing more', () => {
    const { bindings, fills, firstTradeAt } = sample();
    const lines = weekLines(bindings, fills, firstTradeAt, week);
    const { referrals, days } = weekBreakdown(bindings, fills, firstTradeAt, week);
    for (const l of lines) {
      const rows = referrals.filter((r) => r.partner === l.partner);
      // A row a trader who traded in the week or joined in it: never more than the bound.
      assert.ok(rows.length <= l.referees, l.code);
      assert.equal(rows.filter((r) => r.fills > 0).length, l.traders, l.code);
      assert.equal(rows.reduce((s, r) => s + r.volumeMicro, 0), l.volumeMicro, l.code);
      assert.equal(rows.reduce((s, r) => s + r.feesMicro, 0), l.feesMicro, l.code);
      const ds = days.filter((d) => d.partner === l.partner);
      assert.equal(ds.reduce((s, d) => s + d.volumeMicro, 0), l.volumeMicro);
      assert.equal(ds.reduce((s, d) => s + d.feesMicro, 0), l.feesMicro);
      // Rounded down a trader at a time: never more than the partner's own sum, rounded once.
      assert.ok(rows.reduce((s, r) => s + r.earnedMicro, 0) <= l.earnedMicro);
    }
    const one = referrals.find((r) => r.referee === a(1));
    // Before the week, inferred after the file: left out; a fill under another case is the same wallet.
    assert.deepEqual([one.fills, one.volumeMicro, one.feesMicro, one.earnedMicro, one.source, one.told], [2, 1_997 * M, 799, 199, 'x', true]);
    assert.equal(one.lastAt, T0 + DAY + 5);
    // A fill before the trader's first trade is not counted; the join holds its place and says no words told.
    const two = referrals.find((r) => r.referee === a(2));
    assert.deepEqual([two.fills, two.feesMicro, two.told, two.source, two.firstAt], [2, 8_006, false, 'tg', T0 + DAY + 1]);
    // Joined in the week, never traded: a row with nothing; bound long ago and nothing counted (past the twelve months):
    // no row, a count in the line; joined after the week: not in it.
    assert.deepEqual([referrals.find((r) => r.referee === a(3)).fills, referrals.find((r) => r.referee === a(3)).lastAt], [0, null]);
    assert.equal(referrals.some((r) => r.referee === a(4)), false);
    assert.equal(lines.find((l) => l.partner === Q).referees, 1);
    assert.equal(referrals.some((r) => r.referee === a(5) || r.referee === a(9)), false);
    assert.deepEqual(days.map((d) => [d.partner, d.day, d.traders]), [[P, '2026-11-02', 1], [P, '2026-11-03', 1], [P, '2026-11-05', 1]]);
  });
});

describe('a statement with the cabinet’s lines', () => {
  it('is kept when they add up, refused when they do not; a statement without them reads as before', () => {
    assert.ok(parseStatement(statementOf()));
    const { referrals, days, ...before } = statementOf();
    assert.ok(parseStatement(before), 'an older statement');
    assert.equal(parseStatement({ ...before, referrals }), null, 'both or neither');
    const more = referrals.map((r, i) => (i === 0 ? { ...r, volumeMicro: r.volumeMicro + 1 } : r));
    assert.equal(parseStatement(statementOf({ referrals: more })), null, 'volume off by one micro');
    assert.equal(parseStatement(statementOf({ referrals: referrals.filter((r) => r.referee !== a(1)) })), null, 'a trader who traded missing');
    assert.ok(parseStatement(statementOf({ referrals: referrals.filter((r) => r.referee !== a(3)) })), 'a join with no fill bounds nothing but the count');
    const old = referrals.map((r) => (r.referee === a(3) ? { ...r, at: T0 - 9 * DAY } : r));
    assert.equal(parseStatement(statementOf({ referrals: old })), null, 'a row with no fill that did not join in the week');
    assert.equal(parseStatement(statementOf({ referrals: referrals.map((r) => (r.referee === a(1) ? { ...r, earnedMicro: r.earnedMicro + 1_000 } : r)) })), null, 'earned above the line');
    assert.equal(parseStatement(statementOf({ referrals: referrals.map((r) => (r.referee === a(1) ? { ...r, code: 'queue' } : r)) })), null, 'a code not the partner’s');
    assert.equal(parseStatement(statementOf({ referrals: referrals.map((r) => (r.referee === a(1) ? { ...r, lastAt: T0 + 8 * DAY } : r)) })), null, 'a last fill after the week');
    assert.equal(parseStatement(statementOf({ referrals: [...referrals, referrals[0]] })), null, 'a trader twice');
    assert.equal(parseStatement(statementOf({ days: days.map((d) => ({ ...d, day: '2026-11-09' })) })), null, 'a day outside the week');
    assert.equal(parseStatement(statementOf({ referrals: referrals.map((r) => ({ ...r, source: 'email' })) })), null, 'a place not on the list');
    assert.equal(parseStatement(statementOf({ referrals: referrals.map((r) => ({ ...r, earnedMicro: r.feesMicro + 1 })) })), null, 'earned above the fees');
  });
});

describe('the cabinet', () => {
  it('a row with a shortened address for a trader told so, days only; one sum for those before; no full address anywhere', () => {
    const cabinets = cabinetsOf([statementOf()]);
    const mine = cabinets.get(P);
    assert.equal(mine.since, '2026-11-02');
    assert.equal(mine.through, '2026-11-08');
    assert.equal(mine.referees, 3);
    assert.deepEqual(mine.referrals.map((r) => r.who), [maskOf(a(1))]);
    assert.equal(maskOf(a(1)), '0xaaaa…aaa1');
    // Nothing finer than a day: an hour would match a fill in Hyperliquid's public record of RXN's fees.
    const one = mine.referrals[0];
    assert.deepEqual([one.at, one.firstAt, one.lastAt], [T0 - DAY, T0 - DAY, T0 + DAY]);
    // The two not told: no row, no place, no day of a join — and fewer than three, so how many only: their sum would be
    // one trader's own figures.
    assert.deepEqual(mine.earlier, { count: 2, summed: false, trading: 0, volumeMicro: 0, feesMicro: 0, earnedMicro: 0, lastDays: [] });
    const three = cabinetsOf([statementOf({ referrals: statementOf().referrals.map((r) => (r.referee === a(1) ? { ...r, told: false } : r)) })]).get(P);
    assert.deepEqual(three.earlier, { count: 3, summed: true, trading: 2, volumeMicro: 22_011 * M, feesMicro: 8_805, earnedMicro: 2_200, lastDays: ['2026-11-03', '2026-11-05'] });
    assert.equal(FULL.test(JSON.stringify(mine)), false);
    assert.deepEqual(mine.weeks.map((w) => [w.start, w.traders, w.referees]), [['2026-11-02', 2, 3]]);
    assert.ok(parseCabinet(JSON.parse(JSON.stringify(mine))));
    assert.equal(parseCabinet({ ...mine, referrals: [{ ...one, who: a(1) }] }), null, 'a full address is no cabinet');
    assert.equal(parseCabinet({ ...mine, referrals: [{ ...one, lastAt: one.lastAt + 5 }] }), null, 'a time finer than a day is no cabinet');
  });

  it('adds up a trader over the weeks, keeps the weeks before its lines as totals, marks one no longer counted', () => {
    const { referrals, days, ...first } = statementOf();
    const next = statementOf({ week: { label: '2026-W46', start: '2026-11-09', end: '2026-11-15' } });
    // In the third week the first trader's join is taken back (a ring found): the row stays, marked.
    const third = statementOf({ week: { label: '2026-W47', start: '2026-11-16', end: '2026-11-22' }, voided: [{ referee: a(1), referrer: P, code: 'pee', why: 'ring' }] });
    const c = cabinetsOf([third, first, next]).get(P);
    assert.equal(c.since, '2026-11-09', 'the first week with the lines');
    assert.equal(c.weeks.length, 3, 'every week, totals only before');
    const one = c.referrals.find((r) => r.who === maskOf(a(1)));
    assert.equal(one.volumeMicro, 2 * 1_997 * M, 'two weeks with the lines');
    assert.equal(one.out, true);
    void referrals;
    void days;
  });

  it('is kept for each partner when a statement comes, and goes only to the partner’s own signature', async () => {
    const store = memoryPartnerStore();
    const p = privateKeyToAccount(generatePrivateKey());
    const me = p.address.toLowerCase();
    await store.claim({ code: 'pee', address: me, at: T0 - 2 * DAY });
    const st = statementOf();
    const swap = (x) => JSON.parse(JSON.stringify(x).replaceAll(P, me));
    await store.keep([swap(st)]);
    const fields = { kind: 'view', address: p.address, nonce: 'abcdef0123456789', issuedAt: new Date(T0).toISOString() };
    const signature = await p.signMessage({ message: messageOf({ code: '', ...fields, host: 'rxn.gg' }) });
    const text = JSON.stringify({ ...fields, signature });
    const request = new Request('https://rxn.gg/api/partners', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(text.length), 'sec-fetch-site': 'same-origin' }, body: text });
    const view = await (await signRoute({ store, recover: recoverSigner, checksum, site: 'https://rxn.gg', now: T0, onVercel: false }, request)).json();
    assert.equal(view.cabinet.referrals.length, 1);
    assert.equal(view.cabinet.earlier.count, 2);
    assert.ok(view.counts.sources, 'the places of the link');
    // The page holds the partner's own address and the link — never a trader's.
    const shown = JSON.stringify({ ...view, partner: null });
    assert.equal(FULL.test(shown.replaceAll(me, '')), false);
  });
});

describe('the place a referral came from', () => {
  it('a click says its channel; a visit’s tag says its place; the browser keeps it with the code', () => {
    assert.deepEqual(['x', 'tg', 'li', 'card', 'embed', null, 'toString', 'email'].map(sourceOfChannel), ['x', 'tg', 'li', 'card', 'embed', 'direct', 'direct', 'direct']);
    assert.deepEqual(['partner', 'partner-x', 'partner-tg', 'partner-li', 'partner-card', 'partner-embed', 'pnl', 'practice', 'tg-trade', 'partner-direct', 'embed', null].map(sourceOfRef), ['direct', 'x', 'tg', 'li', 'card', 'embed', 'card', 'card', null, null, null, null]);
    assert.equal(isSource('direct'), true);
    const m = keepFirst(null, 'alpha', T0, 'tg');
    assert.deepEqual(m, { code: 'alpha', at: T0, joined: [], source: 'tg' });
    assert.equal(keepFirst(m, 'alpha', T0 + 1, 'x'), m, 'the first place holds');
    // A card's page keeps the code with no place; its «Trade» button then says it was the card.
    const card = keepFirst(null, 'alpha', T0);
    assert.deepEqual(keepFirst(card, 'alpha', T0 + 1, 'card'), { ...card, source: 'card' });
    assert.equal(keepFirst(card, 'beta', T0 + 1, 'card'), card, 'another code changes nothing');
    assert.equal(parsePartner(JSON.stringify({ ...m, source: 'email' }), T0).source, undefined);
    assert.equal(parsePartner(JSON.stringify(m), T0).source, 'tg');
  });
});

describe('the made-up weeks', () => {
  it('are statements the site reads, and every partner’s cabinet comes out of them', async () => {
    const now = Date.parse('2026-11-05T12:00:00Z');
    const { statements } = fixtureBooks(now);
    assert.equal(statements.length, 6);
    for (const s of statements) assert.ok(parseStatement(JSON.parse(JSON.stringify(s))), s.week.label);
    assert.equal(statements.at(-1).week.end, '2026-11-01', 'the last full week before now');
    const c = cabinetsOf(statements).get(FIXTURE_PARTNERS[0].address);
    assert.equal(c.since, statements[2].week.start);
    assert.ok(c.earlier.count > 0 && c.referrals.length > 0);
    assert.ok(c.referees >= c.referrals.length + c.earlier.count);
    assert.ok(c.days.length > 10);
    const store = partnerStoreOf({ RXN_PARTNERS_STORE: 'fixtures' });
    const shown = await store.cabinet('0x' + '9'.repeat(40));
    assert.ok(shown.referrals.length > 10, 'any partner who signs in sees the made-up cabinet');
    assert.ok(Object.values((await store.counts('anything')).sources.clicks).reduce((s, n) => s + n, 0) > 0);
  });
});
