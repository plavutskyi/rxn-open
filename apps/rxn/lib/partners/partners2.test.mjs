// The programme's second rules — a term that is a setting, a ladder by active traders recounted every few weeks,
// active traders who brought money in from an exchange or a bridge, a held payout the operator lets go with a reason — and the
// first rules' weeks unchanged by them.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { booksOf, parseDecision, parseStatement } from './books.ts';
import { credited, standings, termsOf, usdcOf, weekBreakdown, weekLines } from './ledger.ts';
import {
  activeAt,
  decisionOf,
  fundedOf,
  holdReasonsOf,
  nextRecountOf,
  nextStepOf,
  PARTNER,
  PARTNER2,
  partners2On,
  recountOf,
  shareBps2Of,
  shareEndsAt,
  stepBpsOf,
  walletsOf,
} from './rules.ts';
import { AGENT } from '../agents/rules.ts';

const M = 1_000_000;
const DAY = 86_400_000;
const P = '0x' + '1'.repeat(40);
const Q = '0x' + '2'.repeat(40);
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);
const FROM = Date.parse(`${PARTNER2.recountFrom}T00:00:00Z`);
const WEEK = { fromMs: Date.parse('2026-11-16T00:00:00Z'), toMs: Date.parse('2026-11-23T00:00:00Z') };

describe('the second rules: numbers', () => {
  it('count only with the flag said «on»', () => {
    assert.equal(partners2On({ RXN_PARTNERS2: 'on' }), true);
    assert.equal(partners2On({ RXN_PARTNERS2: ' ON ' }), true);
    for (const v of [undefined, '', 'off', '1', 'true', 'yes']) assert.equal(partners2On({ RXN_PARTNERS2: v }), false, String(v));
  });

  it('are a proposal inside the programme’s bounds: 25 % to 40 %, a ladder that only climbs, recounts on Mondays', () => {
    assert.equal(PARTNER2.version, 'p2');
    assert.equal(PARTNER2.steps[0].active, 0);
    assert.equal(PARTNER2.steps[0].bps, PARTNER.shareBps);
    assert.equal(PARTNER2.steps.at(-1).bps, PARTNER.ambassadorMaxBps);
    for (let i = 1; i < PARTNER2.steps.length; i += 1) {
      assert.ok(PARTNER2.steps[i].active > PARTNER2.steps[i - 1].active);
      assert.ok(PARTNER2.steps[i].bps > PARTNER2.steps[i - 1].bps);
    }
    assert.ok(PARTNER2.recountDays >= 14 && PARTNER2.recountDays <= 30);
    assert.equal(PARTNER2.recountDays % 7, 0, 'a recount is always a statement week’s start');
    assert.equal(new Date(FROM).getUTCDay(), 1);
    assert.equal(PARTNER2.active.fundedMicro, 100 * M);
    assert.ok(PARTNER2.active.days >= 2 && PARTNER2.active.days <= 3);
    assert.equal(PARTNER2.active.windowDays, 30);
    assert.ok(PARTNER2.months === null || PARTNER2.months > PARTNER.months);
  });

  it('leave room on every fee for an agent creator’s share beside the top step: shares never pass the fee', () => {
    // The rewards give back what is left of a fee after the partner's and the creator's shares (`feeBackOf`).
    assert.ok(Math.max(...PARTNER2.steps.map((x) => x.bps), PARTNER.ambassadorMaxBps) + AGENT.creatorShareBps <= 10_000);
  });
});

describe('the term on the pages', () => {
  it('is the rules’ own count of months, and a term with no end refuses until it has words of its own', async () => {
    const { termMonthsOf } = await import('./rules.ts');
    assert.equal(termMonthsOf({}), PARTNER.months);
    assert.equal(termMonthsOf({ RXN_PARTNERS2: 'on' }), PARTNER2.months);
    // The pages say «for {months} months»: a term with no end needs new words before the flag is on.
    assert.ok(Number.isInteger(PARTNER2.months) && PARTNER2.months > 0, 'PARTNER2.months: give the pages words for «no end» first');
  });

  it('the desk reads the statement weeks its figures span, this one among them', async () => {
    const { weeksToRead } = await import('./desk-read.ts');
    const labels = weeksToRead(Date.parse('2026-11-26T12:00:00Z'));
    assert.equal(labels.at(-1), '2026-W48');
    assert.ok(labels.length >= 6 && labels.length <= 7, String(labels));
    assert.deepEqual(labels, [...labels].sort());
  });
});

describe('the ladder', () => {
  it('takes the highest rung reached, never below 25 % nor above 40 %', () => {
    const at = (n) => stepBpsOf(n);
    assert.equal(at(0), 2_500);
    assert.equal(at(4), 2_500);
    assert.equal(at(5), 3_000);
    assert.equal(at(14), 3_000);
    assert.equal(at(15), 3_500);
    assert.equal(at(29), 3_500);
    assert.equal(at(30), 4_000);
    assert.equal(at(10_000), 4_000);
    assert.equal(at(Number.NaN), 2_500);
    assert.equal(at(-3), 2_500);
    assert.equal(stepBpsOf(100, { ...PARTNER2, steps: [{ active: 0, bps: 1_000 }, { active: 1, bps: 9_000 }] }), PARTNER.ambassadorMaxBps);
  });

  it('says the next rung, and none on the top one', () => {
    assert.deepEqual(nextStepOf(0), { active: 5, bps: 3_000 });
    assert.deepEqual(nextStepOf(14), { active: 15, bps: 3_500 });
    assert.equal(nextStepOf(30), null);
  });

  it('keeps an ambassador’s agreed share where it is higher than the step', () => {
    assert.equal(shareBps2Of(P, 0, PARTNER2, { [P]: 3_200 }), 3_200);
    assert.equal(shareBps2Of(P, 30, PARTNER2, { [P]: 3_200 }), 4_000);
    assert.equal(shareBps2Of(Q, 15, PARTNER2, { [P]: 3_200 }), 3_500);
  });
});

describe('the recount', () => {
  it('runs every few weeks from its first Monday; before it, no recount', () => {
    assert.equal(recountOf(FROM - 1), null);
    assert.equal(recountOf(FROM), FROM);
    const period = PARTNER2.recountDays * DAY;
    assert.equal(recountOf(FROM + period - 1), FROM);
    assert.equal(recountOf(FROM + period), FROM + period);
    assert.equal(recountOf(FROM + 5 * period + 3 * DAY), FROM + 5 * period);
    for (let k = 0; k < 20; k += 1) assert.equal(new Date(recountOf(FROM + k * period + 1)).getUTCDay(), 1);
    assert.equal(nextRecountOf(FROM - DAY), FROM);
    assert.equal(nextRecountOf(FROM + DAY), FROM + period);
  });
});

describe('an active trader', () => {
  const R = FROM + 8 * 7 * DAY;
  const days3 = [R - 1 * DAY, R - 2 * DAY + 5, R - 10 * DAY];
  const BRIDGE = '0x' + '5'.repeat(40);
  const SOURCES = [BRIDGE];
  const mine = walletsOf(P);
  const deposit = (at, usd) => ({ at, micro: usd * M, way: 'in', from: null });
  const sent = (at, usd, from) => ({ at, micro: usd * M, way: 'in', from });
  const out = (at, usd) => ({ at, micro: usd * M, way: 'out', from: null });
  const funded = [deposit(R - 20 * DAY, 100)];
  const active = (flows, fills = days3, wallets = mine) => activeAt({ flows, fills }, wallets, R, PARTNER2, SOURCES);

  it('brought $100 in through Hyperliquid’s bridge or a funding source by the recount, and traded on three different days of the thirty before', () => {
    assert.equal(active(funded), true);
    assert.equal(active([sent(R - 20 * DAY, 100, BRIDGE)]), true, 'a bridge’s or an exchange’s own account');
    assert.equal(active([sent(R - 3 * DAY, 60, BRIDGE), deposit(R - 2 * DAY, 40)]), true, 'both add up');
  });

  it('is not one on money sent from another wallet — anyone’s — whatever the sum', () => {
    assert.equal(active([sent(R - 20 * DAY, 5_000, Q)]), false);
    assert.equal(fundedOf([sent(R - 20 * DAY, 5_000, Q)], R, mine, SOURCES), 0);
    assert.equal(active([sent(R - 3 * DAY, 60, Q), deposit(R - 2 * DAY, 40)]), false, 'a send from a wallet adds nothing');
    assert.equal(active([sent(R - 20 * DAY, 100, BRIDGE)], days3, mine), true);
    assert.equal(activeAt({ flows: [sent(R - 20 * DAY, 100, BRIDGE)], fills: days3 }, mine, R), false, 'a source not on the list is a wallet like any');
  });

  it('takes withdrawals and sends out off what came in', () => {
    assert.equal(active([deposit(R - 20 * DAY, 150), out(R - 10 * DAY, 50)]), true);
    assert.equal(active([deposit(R - 20 * DAY, 150), out(R - 10 * DAY, 51)]), false);
    assert.equal(active([deposit(R - 20 * DAY, 100), out(R - 10 * DAY, 100), deposit(R - 5 * DAY, 100)]), true, 'brought in again');
    assert.equal(active([deposit(R - 20 * DAY, 100), out(R + DAY, 100)]), true, 'out after the recount: not yet');
  });

  it('is never one with anything from the partner’s wallets — the link’s own or one the record ties to it', () => {
    const tied = '0x' + '7'.repeat(40);
    const wallets = walletsOf(P.toUpperCase().replace('0X', '0x'), [tied, 'not an address']);
    assert.deepEqual([...wallets].sort(), [P, tied].sort());
    assert.equal(active([...funded, sent(R - 2 * DAY, 1, P)], days3, wallets), false);
    assert.equal(active([...funded, sent(R - 2 * DAY, 1, tied)], days3, wallets), false);
    assert.equal(fundedOf([...funded, sent(R - 2 * DAY, 1, tied)], R, wallets, SOURCES), null);
    assert.equal(active([...funded, sent(R + DAY, 1, tied)], days3, wallets), true, 'after the recount: not yet');
  });

  it('one $100 passed along five wallets — sends, or out through the bridge and in again — makes one active trader at the recount, never five', () => {
    const W = ['0x' + 'a'.repeat(40), '0x' + 'b'.repeat(40), '0x' + 'c'.repeat(40), '0x' + 'd'.repeat(40), '0x' + 'e'.repeat(40)];
    // By sends: in to the first by the bridge, then each sends it to the next.
    const bySends = new Map(W.map((w) => [w, []]));
    bySends.get(W[0]).push(deposit(R - 25 * DAY, 100));
    for (let i = 0; i < W.length - 1; i += 1) {
      bySends.get(W[i]).push(out(R - (20 - i) * DAY, 100));
      bySends.get(W[i + 1]).push(sent(R - (20 - i) * DAY, 100, W[i]));
    }
    assert.equal(W.filter((w) => active(bySends.get(w))).length, 0, 'the last got it from a wallet: nobody');
    // Through the bridge: each takes it out to its own chain and the next deposits it.
    const byBridge = new Map(W.map((w) => [w, []]));
    for (let i = 0; i < W.length; i += 1) {
      byBridge.get(W[i]).push(deposit(R - (25 - 2 * i) * DAY, 100));
      if (i < W.length - 1) byBridge.get(W[i]).push(out(R - (24 - 2 * i) * DAY, 100));
    }
    assert.equal(W.filter((w) => active(byBridge.get(w))).length, 1, 'only the one holding it at the recount');
  });

  it('is not one with fills on fewer days, outside the thirty, or at the recount itself', () => {
    assert.equal(active(funded, [R - DAY, R - DAY + 60_000, R - DAY + 120_000]), false);
    assert.equal(active(funded, [R - 1 * DAY, R - 2 * DAY, R - 31 * DAY]), false);
    assert.equal(active(funded, [R - 1 * DAY, R - 2 * DAY, R]), false);
    assert.equal(active(funded, [R - 1 * DAY, R - 2 * DAY, R - 30 * DAY]), true);
    assert.equal(active([deposit(R - DAY, 100 - 1e-6)]), false, 'a micro-dollar short');
    assert.equal(active([deposit(R, 500)]), false, 'money at the recount itself');
  });

  it('never counts volume: one fill a day is as active as a thousand', () => {
    const many = Array.from({ length: 3_000 }, (_, i) => R - DAY + i);
    assert.equal(active(funded, many), false);
  });
});

describe('a held payout', () => {
  const END = Date.parse('2026-11-30T00:00:00Z');
  const RECOUNT = END - 7 * DAY;
  const joinsAt = (n, voided, at) => Array.from({ length: n }, (_, i) => ({ at: at + i, voided }));
  const base = { partner: P, weekEnd: END, recount: RECOUNT, joins: joinsAt(10, false, END - 5 * DAY), active: 3, activeBefore: 2, madeAt: END + 2 * DAY };
  const decide = (kind, at, reason = 'looked at the wallets') => ({ partner: P, kind, reason, at });

  it('holds on many of the recount window’s joins taken back, a jump of active traders, or the operator’s hand', () => {
    assert.deepEqual(holdReasonsOf(base), []);
    assert.deepEqual(holdReasonsOf({ ...base, joins: [...joinsAt(7, false, END - 5 * DAY), ...joinsAt(3, true, END - 4 * DAY)] }), ['voided']);
    assert.deepEqual(holdReasonsOf({ ...base, joins: [...joinsAt(8, false, END - 5 * DAY), ...joinsAt(2, true, END - 4 * DAY)] }), [], 'two are not many');
    assert.deepEqual(holdReasonsOf({ ...base, joins: [...joinsAt(8, false, END - 5 * DAY), ...joinsAt(3, true, END - 4 * DAY)] }), [], 'under 30 %');
    assert.deepEqual(holdReasonsOf({ ...base, active: 12, activeBefore: 2 }), ['jump']);
    assert.deepEqual(holdReasonsOf({ ...base, active: 11, activeBefore: 2 }), []);
    assert.deepEqual(holdReasonsOf({ ...base, active: 40, activeBefore: null }), [], 'no recount before: nothing to jump from');
    assert.deepEqual(holdReasonsOf(base, [decide('hold', END)]), ['manual']);
  });

  it('counts joins taken back within the recount window only, never all time', () => {
    const old = joinsAt(30, true, END - 60 * DAY);
    assert.deepEqual(holdReasonsOf({ ...base, joins: [...old, ...base.joins] }), [], 'thirty taken back two months ago hold nothing now');
    assert.deepEqual(holdReasonsOf({ ...base, joins: [...joinsAt(3, true, END - 27 * DAY), ...joinsAt(2, false, END - DAY)] }), ['voided']);
    assert.deepEqual(holdReasonsOf({ ...base, joins: [...joinsAt(3, true, END - 29 * DAY), ...joinsAt(2, false, END - DAY)] }), [], 'just outside the window');
  });

  it('lets go what the operator looked at — the joins before the release, the jump of its recount — and holds again on what is new', () => {
    const loud = { ...base, joins: joinsAt(5, true, END - 6 * DAY), active: 30, activeBefore: 0 };
    assert.deepEqual(holdReasonsOf(loud), ['voided', 'jump']);
    const looked = [decide('release', END - DAY)];
    assert.deepEqual(holdReasonsOf(loud, looked), []);
    // Three more taken back after the release hold it again; the jump of that recount stays let go.
    assert.deepEqual(holdReasonsOf({ ...loud, joins: [...loud.joins, ...joinsAt(3, true, END - DAY / 2)] }, looked), ['voided']);
    // The next recount's jump is new: the release was given in the one before.
    assert.deepEqual(holdReasonsOf({ ...loud, recount: END, weekEnd: END + 7 * DAY, madeAt: END + 9 * DAY }, looked), ['jump']);
    // No commit a week: a release holds over the weeks after it while nothing new comes.
    for (let k = 0; k < 3; k += 1) assert.deepEqual(holdReasonsOf({ ...loud, weekEnd: END + k * 7 * DAY, madeAt: END + k * 7 * DAY + 2 * DAY, active: 30, activeBefore: 0 }, looked), []);
  });

  it('reads the operator’s latest decision known when the statement is made; a hold after a release holds by hand', () => {
    const both = [decide('release', END - 2 * DAY), decide('hold', END - DAY, 'a complaint came in')];
    assert.equal(decisionOf(both, P.toUpperCase().replace('0X', '0x'), END).kind, 'hold');
    assert.equal(decisionOf(both, P, END - 1.5 * DAY).kind, 'release');
    assert.equal(decisionOf(both, Q, END), null);
    assert.deepEqual(holdReasonsOf(base, both), ['manual']);
    assert.deepEqual(holdReasonsOf({ ...base, madeAt: END - 1.5 * DAY }, both), [], 'a decision after the statement is not in it');
  });

  it('a decision is a reason the operator wrote: words, not a blank, not a page', () => {
    assert.deepEqual(parseDecision(decide('release', END)), decide('release', END));
    assert.equal(parseDecision(decide('release', END, ' ok ')), null);
    assert.equal(parseDecision(decide('release', END, 'x'.repeat(301))), null);
    assert.equal(parseDecision({ ...decide('release', END), kind: 'forget' }), null);
    assert.equal(parseDecision({ ...decide('release', END), partner: 'me' }), null);
  });
});

describe('the term', () => {
  it('is a setting: null runs with no end', () => {
    const first = Date.parse('2026-11-10T12:00:00Z');
    assert.equal(shareEndsAt(first, null), Number.POSITIVE_INFINITY);
    assert.equal(shareEndsAt(first, 24), Date.parse('2028-11-10T12:00:00Z'));
    const late = Date.parse('2031-01-01T00:00:00Z');
    assert.equal(credited({ fromMs: late, toMs: late + 1 }, first - DAY, first, null), true);
    assert.equal(credited({ fromMs: late, toMs: late + 1 }, first - DAY, first, 24), false);
    assert.equal(credited({ fromMs: late, toMs: late + 1 }, first - DAY, first), false, 'the first rules: twelve months');
  });
});

/** Three traders of P, one of Q; each fill $1,000 of volume. */
const bindings = [
  { referee: A, referrer: P, code: 'alpha', at: WEEK.fromMs - 10 * DAY },
  { referee: B, referrer: P, code: 'alpha', at: WEEK.fromMs - 10 * DAY, told: true },
  { referee: C, referrer: Q, code: 'kiyo', at: WEEK.fromMs - 10 * DAY },
];
const first = new Map([
  [A, WEEK.fromMs - 5 * DAY],
  [B, WEEK.fromMs - 5 * DAY],
  [C, WEEK.fromMs - 5 * DAY],
]);
const firstTradeAt = (w) => first.get(w) ?? null;
const fill = (user, day, feeMicro, extra = {}) => ({ user, at: WEEK.fromMs + day * DAY + 3_600_000, feeMicro, notionalMicro: 1_000 * M, ...extra });
const fills = [fill(A, 0, 1_000), fill(A, 2, 2_000), fill(A, 4, 3_000), fill(B, 1, 4_000), fill(C, 3, 10_000), fill(A, 5, 500, { inferred: true })];

describe('a week under the first rules', () => {
  it('is what it was: no new field, the same sums', () => {
    const lines = weekLines(bindings, fills, firstTradeAt, WEEK);
    assert.deepEqual(lines, weekLines(bindings, fills, firstTradeAt, WEEK, undefined, termsOf()));
    assert.deepEqual(
      lines.map((l) => Object.keys(l)),
      lines.map(() => ['partner', 'code', 'shareBps', 'referees', 'traders', 'volumeMicro', 'feesMicro', 'earnedMicro', 'uncreditedMicro']),
    );
    const p = lines.find((l) => l.partner === P);
    assert.deepEqual([p.feesMicro, p.earnedMicro, p.uncreditedMicro, p.shareBps], [10_000, 2_500, 500, 2_500]);
    const { referrals } = weekBreakdown(bindings, fills, firstTradeAt, WEEK);
    assert.ok(referrals.every((r) => !('refundedMicro' in r)));
  });
});

describe('a week under the second rules', () => {
  const terms = { months: PARTNER2.months, shareOf: (p) => (p === P ? 3_500 : 2_500), activeOf: (p) => (p === P ? 15 : 0) };

  it('pays each partner at the step of the recount, on the fees the builder file writes', () => {
    const lines = weekLines(bindings, fills, firstTradeAt, WEEK, undefined, terms);
    const p = lines.find((l) => l.partner === P);
    assert.deepEqual([p.feesMicro, p.shareBps, p.earnedMicro, p.active, p.traders, p.uncreditedMicro], [10_000, 3_500, 3_500, 15, 2, 500]);
    assert.equal('refundedMicro' in p, false, 'a fee given back takes nothing off a partners’ week: the refund leaves their share out');
    const q = lines.find((l) => l.partner === Q);
    assert.deepEqual([q.feesMicro, q.shareBps, q.earnedMicro, q.active], [10_000, 2_500, 2_500, 0]);
  });

  it('counts the rows and the days from the very same fees as the lines', () => {
    const lines = weekLines(bindings, fills, firstTradeAt, WEEK, undefined, terms);
    const { referrals, days } = weekBreakdown(bindings, fills, firstTradeAt, WEEK, undefined, terms);
    for (const l of lines) {
      const rows = referrals.filter((r) => r.partner === l.partner);
      const ds = days.filter((d) => d.partner === l.partner);
      assert.equal(rows.reduce((a, r) => a + r.feesMicro, 0), l.feesMicro);
      assert.equal(ds.reduce((a, d) => a + d.feesMicro, 0), l.feesMicro);
      assert.ok(rows.reduce((a, r) => a + r.earnedMicro, 0) <= l.earnedMicro);
    }
  });

  it('makes a statement the books take, and refuses its fields on a statement of the first rules', () => {
    const s = statementOf(terms, { held: [] });
    assert.ok(parseStatement(s), 'a statement of the second rules');
    assert.ok(parseStatement({ ...s, rules: { ...s.rules, months: null } }), 'a term with no end');
    assert.equal(parseStatement({ ...s, rules: { ...s.rules, version: 'p3' } }), null);
    const { version: _v, ...first1 } = s.rules;
    assert.equal(parseStatement({ ...s, rules: first1 }), null, 'a line with active traders under the first rules');
    assert.equal(parseStatement({ ...s, rules: { ...first1, months: null } }), null);
    assert.equal(parseStatement({ ...s, lines: s.lines.map((l) => ({ ...l, active: -1 })) }), null);
  });
});

describe('a held payout in the books', () => {
  const terms = { months: PARTNER2.months, shareOf: () => 4_000, activeOf: () => 30 };
  const decide = (kind, at, reason = 'looked at the wallets') => ({ partner: P, kind, reason, at });

  it('is owed, never due — in the statement and on the operator’s table', () => {
    const s = statementOf(terms, { held: [{ partner: P, code: 'alpha', reasons: ['jump'] }] });
    assert.ok(parseStatement(s));
    assert.equal(s.due.some((d) => d.partner === P), false);
    const books = booksOf([s], [], WEEK.toMs + DAY);
    const row = books.rows.find((r) => r.partner === P);
    assert.ok(row.owedMicro > 0);
    assert.equal(row.dueMicro, 0);
    assert.deepEqual(row.held, ['jump']);
    assert.equal(books.dueMicro, books.rows.filter((r) => r.partner !== P).reduce((a, r) => a + r.dueMicro, 0));
    // Due and held at once is a statement that lies: refused whole.
    assert.equal(parseStatement({ ...s, due: [...s.due, { partner: P, code: 'alpha', micro: 1, usdc: usdcOf(1) }], dueMicro: s.dueMicro + 1 }), null);
    assert.equal(parseStatement({ ...s, held: [{ partner: P, code: 'alpha', owedMicro: 1, reasons: ['why-not'] }] }), null);
    assert.equal(parseStatement({ ...s, held: [{ partner: P, code: 'alpha', owedMicro: 1, reasons: [] }] }), null);
  });

  it('is let go on the table the moment the operator lets it go with a reason, and held by hand the same way — no commit', () => {
    const s = statementOf(terms, { held: [{ partner: P, code: 'alpha', reasons: ['jump'] }] });
    const now = WEEK.toMs + 3 * DAY;
    const released = booksOf([s], [], now, [decide('release', s.readAt + 60_000)]).rows.find((r) => r.partner === P);
    assert.equal(released.held, undefined);
    const unheld = booksOf([{ ...s, held: [] }], [], now).rows.find((r) => r.partner === P);
    assert.deepEqual([released.owedMicro, released.dueMicro], [unheld.owedMicro, unheld.dueMicro]);
    assert.equal(released.decided.reason, 'looked at the wallets');
    // A release made before the statement was in it already: the statement's own hold stands.
    assert.deepEqual(booksOf([s], [], now, [decide('release', s.readAt - 60_000)]).rows.find((r) => r.partner === P).held, ['jump']);
    // A hold by hand since the statement: held at once, the statement's reasons beside it.
    const free = statementOf(terms, { held: [] });
    const held = booksOf([free], [], now, [decide('hold', free.readAt + 60_000, 'asked to check')]).rows.find((r) => r.partner === P);
    assert.deepEqual([held.held, held.dueMicro], [['manual'], 0]);
    // Switched on before the first statement of these rules: a hold by hand holds already.
    const { version: _v, ...first1 } = free.rules;
    const plain = { ...free, rules: first1, lines: free.lines.map(({ active: _a, ...l }) => l), held: undefined };
    assert.deepEqual(booksOf([plain], [], now, [decide('hold', free.readAt + 60_000)]).rows.find((r) => r.partner === P).held, ['manual']);
    assert.equal(booksOf([plain], [], now).rows.find((r) => r.partner === P).held, undefined, 'no decision read: nothing held');
  });
});

/** A statement of the second rules from the week above, as the weekly job writes one; `held` — partners whose payout waits. */
function statementOf(terms, { held }) {
  const lines = weekLines(bindings, fills, firstTradeAt, WEEK, undefined, terms);
  const { referrals, days } = weekBreakdown(bindings, fills, firstTradeAt, WEEK, undefined, terms);
  const { standings: stand } = standings([lines.map((l) => ({ ...l, earnedMicro: l.earnedMicro + 20 * M }))], [], WEEK.toMs + DAY);
  const heldBy = new Map(held.map((h) => [h.partner, h]));
  const due = stand.filter((s) => s.dueMicro > 0 && !heldBy.has(s.partner)).map((s) => ({ partner: s.partner, code: s.code, micro: s.dueMicro, usdc: usdcOf(s.dueMicro) }));
  return {
    v: 1,
    kind: 'rxn.partners-statement',
    week: { label: '2026-W47', start: '2026-11-16', end: '2026-11-22' },
    readAt: WEEK.toMs + DAY,
    complete: true,
    rules: { shareBps: PARTNER.shareBps, months: PARTNER2.months, payoutMinMicro: PARTNER2.payoutMinMicro, version: 'p2' },
    lines,
    standings: stand,
    due,
    dueMicro: due.reduce((a, d) => a + d.micro, 0),
    voided: [],
    voidedBy: { self: 0, before: 0, linked: 0, ring: 0, unchecked: 0 },
    bindings: bindings.length,
    totals: lines.map((l) => ({ partner: l.partner, volumeMicro: l.volumeMicro, feesMicro: l.feesMicro })),
    stray: [],
    notes: [],
    referrals,
    days,
    held: held.map((h) => ({ ...h, owedMicro: stand.find((s) => s.partner === h.partner)?.owedMicro ?? 0 })),
  };
}

describe('the desk under the second rules', () => {
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const file = (d, traders) => ({ v: 1, day: d, status: 'ok', readAt: 0, traders, kinds: {}, rows: 0, skipped: 0, lastAt: null });
  // Two statement weeks of P in the recount of 2 November: W46 at 30 % (8 active), W47 at 35 % (15 active).
  const stated = (label, start, end, bps, active) => ({ ...statementOf({ months: PARTNER2.months, shareOf: () => bps, activeOf: () => active }, { held: [] }), week: { label, start, end } });
  const w46 = stated('2026-W46', '2026-11-09', '2026-11-15', 3_000, 8);
  const w47 = stated('2026-W47', '2026-11-16', '2026-11-22', 3_500, 15);

  it('the step is the latest statement’s of this recount; the least share once a new recount began; never a guess upward', async () => {
    const { stepOf } = await import('./desk.ts');
    const now = Date.parse('2026-11-26T12:00:00Z');
    assert.deepEqual(stepOf([w46, w47], P, now), { active: 15, shareBps: 3_500, next: { active: 30, bps: 4_000 }, nextCountAt: Date.parse('2026-11-30T00:00:00Z') });
    assert.deepEqual(stepOf([w47, w46], P, now), stepOf([w46, w47], P, now), 'any order');
    // 30 November begins a new recount: no statement of it yet — the least share, no count.
    const later = stepOf([w46, w47], P, Date.parse('2026-12-01T12:00:00Z'));
    assert.deepEqual([later.active, later.shareBps, later.next], [null, 2_500, null]);
    assert.equal(stepOf([w47], P, Date.parse('2026-12-01T12:00:00Z'), PARTNER2, { [P]: 3_200 }).shareBps, 3_200, 'an ambassador’s least is their agreed share');
    assert.deepEqual(stepOf([], P, now).active, null);
    assert.equal(stepOf([w47], Q.replace('2', '3'), now).shareBps, 2_500, 'no line: the least share');
    // A statement of the first rules is no step.
    const { version: _v, ...first1 } = w47.rules;
    assert.equal(stepOf([{ ...w47, rules: first1 }], P, now).active, null);
  });

  it('the estimate after the statements is at the lower of the step and the latest statement’s share', async () => {
    const { deskOf, statedOf } = await import('./desk.ts');
    const days = [];
    for (let t = Date.parse('2026-11-09T00:00:00Z'); t <= Date.parse('2026-11-25T00:00:00Z'); t += DAY) days.push(day(t));
    const files = days.map((d) => file(d, { [A]: [1_000, 1, 1] }));
    const now = Date.parse('2026-11-26T12:00:00Z');
    const input = { referees: [{ wallet: A, at: Date.parse('2026-11-01T00:00:00Z'), told: true }], days, files, now, steps: null, clicks: 0, joins: 1, months: PARTNER2.months };
    // The latest statement paid 35 %, the step now 35 %: the three days after it ($1 of fee each) at 35 %.
    const at35 = deskOf({ ...input, shareBps: 3_500, stated: statedOf([w46, w47], P) });
    // A step lower than the statement's share (a new recount): the lower one — the weeks the statements cover unchanged.
    const lower = deskOf({ ...input, shareBps: 2_500, stated: statedOf([w46, w47], P) });
    assert.equal(at35.figures.d30.earnedMicro - lower.figures.d30.earnedMicro, Math.floor(3 * M * 0.35) - Math.floor(3 * M * 0.25));
    // A step higher than the statement's share: never above the statement.
    const higher = deskOf({ ...input, shareBps: 4_000, stated: statedOf([w46, w47], P) });
    assert.equal(higher.figures.d30.earnedMicro, at35.figures.d30.earnedMicro);
    assert.equal(at35.months, PARTNER2.months);
  });

  it('says the step and the term; with no end nobody is past it', async () => {
    const { deskOf, stepOf } = await import('./desk.ts');
    const now = Date.parse('2026-11-26T12:00:00Z');
    const step = stepOf([w46, w47], P, now);
    const desk = deskOf({ shareBps: step.shareBps, step, months: null, referees: [{ wallet: A, at: Date.parse('2026-11-01T00:00:00Z'), told: true }], days: [day(now - DAY)], files: [file(day(now - DAY), { [A]: [1_000, 1, 1] })], now, steps: null, clicks: 0, joins: 1 });
    assert.deepEqual(desk.step, step);
    assert.equal(desk.shareBps, 3_500);
    assert.equal(desk.months, null);
    assert.equal(desk.ended, 0);
    assert.equal('step' in deskOf({ shareBps: 2_500, referees: [], days: [], files: [], now, steps: null, clicks: 0, joins: 0 }), false, 'the first rules: no step');
  });
});
