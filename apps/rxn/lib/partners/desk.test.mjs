/**
 * The partner's desk: figures from the daily summaries of the builder file, the share at the edge of its months, a day
 * not read yet «updating» and never a zero, the same sums the weekly statement pays from when no edge is near, and the
 * traders bound by the programme's own graph.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { weekLabelOf } from './books.ts';
import { EARLIER_MIN } from './cabinet.ts';
import { countsOn, dayStateOf, deskOf, firstDaysOf, statedOf, stepsOf, throughOf } from './desk.ts';
import { readDesk } from './desk-read.ts';
import { resolve } from './graph.ts';
import { weekBreakdown, weekLines } from './ledger.ts';
import { earnedOf, PARTNER, shareEndsAt } from './rules.ts';
import { memoryPartnerStore } from './store.ts';

const DAY = 86_400_000;
const M = 1_000_000;
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const at = (d) => Date.parse(`${d}T00:00:00Z`);
const P = '0x' + 'a1'.repeat(20);
const Q = '0x' + 'b2'.repeat(20);
const T = (n) => `0x${n.toString(16).padStart(40, 'c')}`;

/** A day's summary as the stats cron keeps it. */
const file = (d, traders, status = 'ok') => ({ v: 1, day: d, status, readAt: 0, traders, kinds: {}, rows: 0, skipped: 0, lastAt: null });

/** Days from `from` to `to`, both in. */
const span = (from, to) => {
  const out = [];
  for (let t = at(from); t <= at(to); t += DAY) out.push(day(t));
  return out;
};

describe('the share at the edge of its months', () => {
  it('counts every whole day before the anniversary and never the anniversary itself', () => {
    assert.equal(PARTNER.months, 12);
    assert.equal(countsOn('2026-11-20', '2026-11-20'), true, 'the first trade’s own day');
    assert.equal(countsOn('2026-11-19', '2026-11-20'), false, 'a day before the first trade');
    assert.equal(countsOn('2027-11-19', '2026-11-20'), true, 'the last whole day inside the months');
    assert.equal(countsOn('2027-11-20', '2026-11-20'), false, 'the anniversary: the months end during it');
    assert.equal(countsOn('2028-01-01', '2026-11-20'), false, 'after');
  });

  it('a first trade on 29 February: the rules end on 1 March, the desk counts to 28 February', () => {
    // The rules: a first trade on 29 February 2028 at any hour counts until that hour on 1 March 2029.
    assert.equal(shareEndsAt(Date.parse('2028-02-29T10:00:00Z')), Date.parse('2029-03-01T10:00:00Z'));
    assert.equal(countsOn('2029-02-28', '2028-02-29'), true);
    assert.equal(countsOn('2029-03-01', '2028-02-29'), false, 'the desk never shows more than the rules give');
  });

  it('a desk on the anniversary counts the trader as ended, and their fees of that day for nobody', () => {
    const first = '2026-11-03';
    const through = '2027-11-03';
    const days = span('2027-10-01', through);
    // The trader's first day is in the files read; then a fill on each of the last two days.
    const files = [file(first, { [T(1)]: [1_000, 0.2, 1] }), ...days.map((d) => file(d, d >= '2027-11-02' ? { [T(1)]: [10_000, 2, 3] } : {}))];
    const desk = deskOf({ shareBps: 2_500, referees: [{ wallet: T(1), at: at(first) - DAY, told: true }], days: [first, ...days], files, now: at(through) + 3 * DAY, steps: null, clicks: 0, joins: 1 });
    assert.equal(desk.through, through);
    assert.equal(desk.ended, 1);
    assert.equal(desk.figures.d1.volumeMicro, 0, 'the anniversary is not counted');
    assert.equal(desk.figures.d7.volumeMicro, 10_000 * M, 'the day before it is');
    assert.equal(desk.figures.d7.earnedMicro, earnedOf(2 * M, 2_500));
  });
});

describe('a day not read yet', () => {
  const now = Date.parse('2026-11-20T09:00:00Z');

  it('a read file counts; no file counts as no fill only once the cron stops looking; a failed read it gave up on is a gap', () => {
    assert.equal(dayStateOf(file('2026-11-19', {}), '2026-11-19', now), 'counted');
    assert.equal(dayStateOf(null, '2026-11-01', now), 'pending', 'never read: the cron reads it');
    assert.equal(dayStateOf(file('2026-11-19', {}, 'none'), '2026-11-19', now), 'pending', 'the file comes the night after');
    assert.equal(dayStateOf(file('2026-11-15', {}, 'none'), '2026-11-15', now), 'counted', 'a day with no fill never gets a file');
    assert.equal(dayStateOf(file('2026-11-19', {}, 'error'), '2026-11-19', now), 'pending');
    assert.equal(dayStateOf(file('2026-11-10', {}, 'error'), '2026-11-10', now), 'gap');
  });

  it('the periods end on the latest settled day; a day of a period not read makes it «updating», not zero', () => {
    const days = span('2026-11-01', '2026-11-19');
    const files = days.map((d) => (d === '2026-11-19' ? null : d === '2026-11-14' ? null : file(d, { [T(1)]: [2_000, 0.4, 2] })));
    assert.equal(throughOf(days, files, now), '2026-11-18', 'yesterday’s file is not in yet');
    const desk = deskOf({ shareBps: 2_500, referees: [{ wallet: T(1), at: at('2026-11-01') - 1, told: true }], days, files, now, steps: null, clicks: 3, joins: 1 });
    assert.equal(desk.through, '2026-11-18');
    assert.deepEqual(desk.figures.d1, { from: '2026-11-18', to: '2026-11-18', traders: 1, volumeMicro: 2_000 * M, feesMicro: 400_000, earnedMicro: 100_000, gaps: 0, hidden: 0, statedTo: null });
    assert.equal(desk.figures.d7, null, 'the 14th is not read: updating');
    assert.equal(desk.figures.d30, null);
  });

  it('nothing settled in the last week: every figure is updating', () => {
    const days = span('2026-11-01', '2026-11-19');
    const desk = deskOf({ shareBps: 2_500, referees: [], days, files: days.map(() => null), now, steps: null, clicks: 0, joins: 0 });
    assert.equal(desk.through, null);
    assert.deepEqual(desk.figures, { d1: null, d7: null, d30: null });
  });

  it('a period reaching before the launch counts only the days there were', () => {
    const days = span('2026-11-01', '2026-11-19');
    const desk = deskOf({ shareBps: 2_500, referees: [{ wallet: T(1), at: 0, told: true }], days, files: days.map((d) => file(d, { [T(1)]: [100, 0.02, 1] })), now, steps: null, clicks: 0, joins: 1 });
    assert.equal(desk.figures.d30.from, '2026-10-21');
    assert.equal(desk.figures.d30.volumeMicro, 19 * 100 * M);
  });

  it('a gap is counted as nothing and said', () => {
    const days = span('2026-11-01', '2026-11-19');
    const files = days.map((d) => (d === '2026-11-10' ? file(d, {}, 'error') : file(d, {})));
    assert.equal(deskOf({ shareBps: 2_500, referees: [], days, files, now, steps: null, clicks: 0, joins: 0 }).figures.d30.gaps, 1);
  });
});

describe('the figures', () => {
  it('only the partner’s traders, from their first trade; a trader who traded before the join is nobody’s; the share rounded down once a week', () => {
    const days = span('2026-11-10', '2026-11-19');
    const files = days.map((d) =>
      file(d, {
        [T(1)]: [1_000.5, 0.123456, 2],
        // Traded from the 12th, joined on the 15th: the statement voids the join, and so does the desk.
        ...(d >= '2026-11-12' ? { [T(2)]: [500, 0.1, 1] } : {}),
        [T(9)]: [99_999, 20, 9],
      }),
    );
    const desk = deskOf({
      shareBps: 2_500,
      referees: [
        { wallet: T(1), at: at('2026-11-01'), told: true },
        { wallet: T(2), at: Date.parse('2026-11-15T12:00:00Z'), told: true },
        { wallet: T(3), at: at('2026-11-16'), told: true },
      ],
      days,
      files,
      now: Date.parse('2026-11-20T09:00:00Z'),
      steps: null,
      clicks: 0,
      joins: 3,
    });
    assert.equal(desk.referees, 3);
    assert.equal(desk.traded, 2, 'the third never traded');
    assert.equal(desk.waiting, 0);
    const d7 = desk.figures.d7;
    assert.equal(d7.from, '2026-11-13');
    assert.equal(d7.traders, 1, 'T(2) traded before its join: nothing of it counts');
    assert.equal(d7.volumeMicro, 7 * 1_000_500_000);
    assert.equal(d7.feesMicro, 7 * 123_456);
    // The 13th to the 15th are one statement week, the 16th to the 19th the next: the share rounded down in each.
    assert.equal(d7.earnedMicro, Math.floor((3 * 123_456 * 2_500) / 10_000) + Math.floor((4 * 123_456 * 2_500) / 10_000));
  });

  it('adds up to the very sums the weekly statement pays from, when no edge is near', () => {
    const from = at('2026-11-09');
    const bindings = [
      { referee: T(1), referrer: P, code: 'pee', at: from - 3 * DAY },
      { referee: T(2), referrer: P, code: 'pee', at: from - 2 * DAY },
      { referee: T(3), referrer: P, code: 'pee', at: from - DAY },
    ];
    const fills = [];
    for (let k = 0; k < 7; k += 1) {
      for (const [i, b] of bindings.entries()) {
        if ((k + i) % 3 === 0) continue;
        fills.push({ user: b.referee, at: from + k * DAY + (i + 1) * 3_600_000, feeMicro: 41_234 * (i + 1) + k, notionalMicro: 205_000_000 * (i + 1) });
      }
    }
    const firstAt = Object.fromEntries(bindings.map((b) => [b.referee, Math.min(...fills.filter((f) => f.user === b.referee).map((f) => f.at))]));
    const [line] = weekLines(bindings, fills, (w) => firstAt[w] ?? null, { fromMs: from, toMs: from + 7 * DAY });
    // The same fills as the stats cron sums them: a trader's day, in dollars.
    const days = span('2026-11-09', '2026-11-15');
    const files = days.map((d) => {
      const traders = {};
      for (const f of fills.filter((x) => day(x.at) === d)) {
        const t = traders[f.user] ?? [0, 0, 0];
        traders[f.user] = [t[0] + f.notionalMicro / M, t[1] + f.feeMicro / M, t[2] + 1];
      }
      return file(d, traders);
    });
    const desk = deskOf({ shareBps: line.shareBps, referees: bindings.map((b) => ({ wallet: b.referee, at: b.at, told: true })), days, files, now: at('2026-11-20'), steps: null, clicks: 0, joins: 3 });
    assert.equal(desk.figures.d7.volumeMicro, line.volumeMicro);
    assert.equal(desk.figures.d7.feesMicro, line.feesMicro);
    assert.equal(desk.figures.d7.earnedMicro, line.earnedMicro);
    assert.equal(desk.figures.d7.traders, line.traders);
  });

  it('the steps of a code: new visits, wallets, money, first trades — another code’s and a known browser’s left out', () => {
    const rows = [
      { day: '2026-11-18', ref: 'partner-x', via: 'pee', step: 'visit', count: 30 },
      { day: '2026-11-19', ref: 'partner', via: 'pee', step: 'visit', count: 11 },
      { day: '2026-11-19', ref: 'partner', via: 'pee', step: 'known', count: 4 },
      { day: '2026-11-19', ref: 'partner-tg', via: 'pee', step: 'wallet', count: 9 },
      { day: '2026-11-19', ref: 'partner-tg', via: 'pee', step: 'funded', count: 5 },
      { day: '2026-11-19', ref: 'partner-tg', via: 'pee', step: 'trade', count: 3 },
      { day: '2026-11-19', ref: 'partner-tg', via: 'pee', step: 'second', count: 2 },
      { day: '2026-11-19', ref: 'partner', via: 'other', step: 'visit', count: 500 },
      { day: '2026-11-19', ref: 'tg', step: 'visit', count: 70 },
    ];
    assert.deepEqual(stepsOf(rows, 'pee'), { opened: 41, wallet: 9, funded: 5, traded: 3 });
  });

  it('the first day of each wallet is the earliest read file that names it', () => {
    const days = ['2026-11-01', '2026-11-02', '2026-11-03'];
    const first = firstDaysOf(days, [null, file('2026-11-02', { [T(2)]: [1, 0, 1] }), file('2026-11-03', { [T(1)]: [1, 0, 1], [T(2)]: [1, 0, 1] })]);
    assert.deepEqual(Object.fromEntries(first), { [T(2)]: '2026-11-02', [T(1)]: '2026-11-03' });
  });
});

describe('the traders bound by the programme’s own graph', () => {
  /** A stats store over made-up files. */
  const statsOf = (byDay) => ({ files: async (days) => days.map((d) => byDay[d] ?? null), putFile: async () => {}, indexer: async (d) => d.map(() => null), putIndexer: async () => {}, sync: async () => null, putSync: async () => {} });

  it('the first link wins, a wallet that traded before its join is nobody’s, a ring is nobody’s, and only this partner’s count', async () => {
    const store = memoryPartnerStore();
    const t0 = at('2026-11-02');
    await store.claim({ code: 'pee', address: P, at: t0 });
    await store.claim({ code: 'queue', address: Q, at: t0 });
    await store.join({ referee: T(1), code: 'pee', at: t0 + DAY, told: true });
    await store.join({ referee: T(1), code: 'queue', at: t0 + 2 * DAY, told: true });
    await store.join({ referee: T(2), code: 'pee', at: t0 + 5 * DAY, told: true });
    await store.join({ referee: T(3), code: 'queue', at: t0 + DAY, told: true });
    await store.join({ referee: T(4), code: 'pee', at: Date.parse('2026-11-06T18:00:00Z'), told: true });
    // The partner's own link and a ring: Q joined by P's link, P by Q's.
    await store.join({ referee: Q, code: 'pee', at: t0 + DAY });
    await store.join({ referee: P, code: 'queue', at: t0 + DAY });
    await store.click('pee', '2026-11-03', 'x');
    const byDay = {};
    for (const d of span('2026-11-01', '2026-11-19')) {
      byDay[d] = file(d, {
        // T(1) trades from the day after its join on.
        ...(d >= '2026-11-04' ? { [T(1)]: [1_000, 0.2, 1] } : {}),
        // T(2) traded on the 3rd, before its join on the 7th.
        ...(d >= '2026-11-03' ? { [T(2)]: [1_000, 0.2, 1] } : {}),
        [T(3)]: [5_000, 1, 1],
        // T(4) joined at 18:00 on the 6th and traded the same day, the hour not in these summaries: it holds, and waits.
        ...(d >= '2026-11-06' ? { [T(4)]: [2_000, 0.4, 1] } : {}),
        [Q]: [9_000, 2, 1],
      });
    }
    const desk = await readDesk({ store, stats: statsOf(byDay), tally: null }, { code: 'pee', address: P, at: t0 }, Date.parse('2026-11-20T09:00:00Z'));
    assert.equal(desk.referees, 2, 'T(1) by the first link, T(4) on its join day');
    assert.equal(desk.clicks, 1);
    // No statement has checked them yet (one person's wallets, a trade before the join): their days wait for it.
    assert.equal(desk.waiting, 2, 'T(1) and T(4)');
    assert.equal(desk.figures.d1.volumeMicro, 0);
    assert.equal(desk.steps, null, 'the count of places is off');
    assert.doesNotMatch(JSON.stringify(desk), /0x[0-9a-f]{40}/, 'no address in the desk');
  });

  it('no store of summaries here: the people still show, every figure is updating', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'pee', address: P, at: at('2026-11-02') });
    await store.join({ referee: T(1), code: 'pee', at: at('2026-11-03') });
    const desk = await readDesk({ store, stats: null, tally: null }, { code: 'pee', address: P, at: 0 }, Date.parse('2026-11-20T09:00:00Z'));
    assert.equal(desk.referees, 1);
    assert.deepEqual(desk.figures, { d1: null, d7: null, d30: null });
  });

  it('the steps come from the count of places over the last 30 days', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'pee', address: P, at: at('2026-11-02') });
    let asked = null;
    const tally = { read: async (days) => ((asked = days), { rows: [{ day: '2026-11-19', ref: 'partner', via: 'pee', step: 'visit', count: 7 }], skipped: [] }) };
    const desk = await readDesk({ store, stats: null, tally }, { code: 'pee', address: P, at: 0 }, Date.parse('2026-11-20T09:00:00Z'));
    assert.equal(asked.length, 30);
    assert.equal(asked.at(-1), '2026-11-20');
    assert.deepEqual(desk.steps, { opened: 7, wallet: 0, funded: 0, traded: 0, from: '2026-10-22', to: '2026-11-20' });
  });
});

/** A stats store over made-up files, counting what it is asked. */
function statsStore(byDay, { fail = () => false } = {}) {
  const asked = [];
  return {
    asked,
    files: async (days) => {
      asked.push(days);
      if (days.some(fail)) throw new Error('read failed');
      return days.map((d) => byDay[d] ?? null);
    },
    putFile: async () => {},
    indexer: async (d) => d.map(() => null),
    putIndexer: async () => {},
    sync: async () => null,
    putSync: async () => {},
  };
}

/** Fills as the stats cron sums them into a day's summary — with the hour of each wallet's first fill, or without. */
function summaries(fills, days, { hours = true } = {}) {
  return days.map((d) => {
    const traders = {};
    const firsts = {};
    // Only the builder file's own fills: a trader's fill after the file stops is in no summary.
    for (const f of fills.filter((x) => day(x.at) === d && !x.inferred)) {
      const t = traders[f.user] ?? [0, 0, 0];
      traders[f.user] = [t[0] + f.notionalMicro / M, t[1] + f.feeMicro / M, t[2] + 1];
      if (!(f.user in firsts) || f.at < firsts[f.user]) firsts[f.user] = f.at;
    }
    return { ...file(d, traders), ...(hours ? { firsts } : {}) };
  });
}

/**
 * A week's statement as the weekly job makes it (`apps/rxn-partners` `statementOf`): a first trade from every builder
 * file to the week's end and the trader's own fills of the week (`inferred`), the graph over the log as it stood at the
 * week's end, the week's fills through the ledger's own `weekLines` and `weekBreakdown`.
 */
function statementOf({ start, partners, joins, fills, linked = () => false, ambassadors }) {
  const fromMs = at(start);
  const toMs = fromMs + 7 * DAY;
  const first = new Map();
  for (const f of fills) if (f.at < toMs && (!f.inferred || f.at >= fromMs) && (!first.has(f.user) || f.at < first.get(f.user))) first.set(f.user, f.at);
  const firstTradeAt = (w) => first.get(w) ?? null;
  const graph = resolve({ partners, joins: joins.filter((j) => j.at < toMs), firstTradeAt, linked });
  const week = { fromMs, toMs };
  const weekFills = fills.filter((f) => f.at >= fromMs && f.at < toMs);
  const lines = weekLines(graph.bindings, weekFills, firstTradeAt, week, ambassadors);
  const { referrals, days } = weekBreakdown(graph.bindings, weekFills, firstTradeAt, week, ambassadors);
  return {
    v: 1,
    kind: 'rxn.partners-statement',
    week: { label: weekLabelOf(start), start, end: day(toMs - DAY) },
    readAt: toMs + 2 * DAY,
    complete: true,
    rules: { shareBps: PARTNER.shareBps, months: PARTNER.months, payoutMinMicro: PARTNER.payoutMinMicro },
    lines,
    standings: [],
    due: [],
    dueMicro: 0,
    voided: graph.voided.map((v) => ({ referee: v.referee, referrer: v.referrer, code: v.code, why: v.why })),
    voidedBy: { self: 0, before: 0, linked: 0, ring: 0, unchecked: 0 },
    bindings: graph.bindings.length,
    totals: [],
    stray: [],
    notes: [],
    referrals,
    days,
  };
}

/** What the statements pay the partner over `from`…`to` (both in), a week's share rounded down once, as the desk counts. */
function statedEarned(statements, partner, from, to) {
  let earned = 0;
  for (const s of statements) {
    const line = s.lines.find((l) => l.partner === partner);
    if (!line) continue;
    const fees = (s.days ?? []).filter((d) => d.partner === partner && d.day >= from && d.day <= to).reduce((a, d) => a + d.feesMicro, 0);
    earned += Math.min(earnedOf(fees, line.shareBps), line.earnedMicro);
  }
  return earned;
}

describe('never more than the statement', () => {
  const H = 3_600_000;

  it('the daily summary keeps each wallet’s first fill of the day', async () => {
    const { fileDayOf } = await import('../stats/stats.ts');
    const head = 'time,user,coin,side,px,sz,crossed,special_trade_type,tif,is_trigger,counterparty,closed_pnl,twap_id,builder_fee';
    const row = (time, user) => `${time},${user},BTC,Bid,70000,0.001,true,Na,Ioc,false,0xf1c700000000000000000000000000002599207b,0,0,0.01`;
    const summary = fileDayOf('2026-11-19', [head, row('2026-11-19T18:00:00Z', T(1)), row('2026-11-19T09:00:00Z', T(1)), row('2026-11-19T10:00:00Z', T(2))].join('\n'), 0);
    assert.deepEqual(Object.keys(summary.traders).sort(), [T(1), T(2)].sort());
    assert.deepEqual(summary.firsts, { [T(1)]: Date.parse('2026-11-19T09:00:00Z'), [T(2)]: Date.parse('2026-11-19T10:00:00Z') });
  });

  // Traded at 09:00, confirmed the link at 18:00 the same day — the statement pays nothing, for the
  // whole twelve months, and the desk must show nothing either.
  it('traded at 09:00, joined at 18:00 the same day: $0 in the statement and $0 on the desk', async () => {
    const join = Date.parse('2026-11-16T18:00:00Z');
    const fills = [];
    for (let k = 0; k < 4; k += 1) fills.push({ user: T(1), at: at('2026-11-16') + k * DAY + 9 * H, feeMicro: 400_000, notionalMicro: 2_000 * M });
    const firstAt = (w) => (w === T(1) ? fills[0].at : null);
    // The statement: its graph voids the join (a trade before it), so its week has nothing for the partner.
    const { resolve } = await import('./graph.ts');
    const graph = resolve({ partners: [{ code: 'pee', address: P, at: 0 }], joins: [{ referee: T(1), code: 'pee', at: join }], firstTradeAt: firstAt, linked: () => false });
    assert.deepEqual(graph.voided.map((v) => v.why), ['before']);
    const lines = weekLines(graph.bindings, fills, firstAt, { fromMs: at('2026-11-16'), toMs: at('2026-11-23') });
    assert.equal(lines.reduce((a, l) => a + l.earnedMicro, 0), 0);
    // The desk, reading the same fills a day at a time — with the hour of the first fill, and without it.
    for (const hours of [true, false]) {
      const store = memoryPartnerStore();
      await store.claim({ code: 'pee', address: P, at: 0 });
      await store.join({ referee: T(1), code: 'pee', at: join, told: true });
      const days = span('2026-11-01', '2026-11-19');
      const byDay = Object.fromEntries(days.map((d, i) => [d, summaries(fills, days, { hours })[i]]));
      const desk = await readDesk({ store, stats: statsStore(byDay), tally: null }, { code: 'pee', address: P, at: 0 }, Date.parse('2026-11-20T09:00:00Z'));
      for (const p of ['d1', 'd7', 'd30']) assert.equal(desk.figures[p].earnedMicro, 0, `${p}, ${hours ? 'with' : 'without'} the hour`);
      // With the hour the desk knows the trade came first: the trader is nobody's, as in the statement. Without it, the
      // trader stays on the desk and waits for the statement.
      assert.deepEqual([desk.referees, desk.waiting], hours ? [0, 0] : [1, 1]);
    }
  });

  // Joined at 08:00, traded at 09:00 the same day, in summaries read before they kept the hour: the desk alone cannot
  // tell the order. It waits — but only until the statement of that week is kept, which counted the first trade itself.
  it('joined at 08:00, traded at 09:00 the same day: waits only for the week’s statement, then is the statement to the micro-dollar', async () => {
    const partner = { code: 'pee', address: P, at: 0 };
    const joins = [{ referee: T(1), code: 'pee', at: Date.parse('2026-11-16T08:00:00Z'), told: true }];
    const fills = [];
    for (let k = 0; k < 10; k += 1) fills.push({ user: T(1), at: at('2026-11-16') + k * DAY + 9 * H, feeMicro: 412_345 + k, notionalMicro: 2_061_725_000 });
    const days = span('2026-11-01', '2026-11-25');
    const stats = statsStore(Object.fromEntries(summaries(fills, days, { hours: false }).map((f) => [f.day, f])));
    const store = memoryPartnerStore();
    await store.claim(partner);
    await store.join(joins[0]);
    const before = await readDesk({ store, stats, tally: null }, partner, Date.parse('2026-11-20T09:00:00Z'));
    assert.deepEqual([before.referees, before.waiting, before.figures.d7.earnedMicro], [1, 1, 0], 'its week not stated yet: it waits');
    // Wednesday the 25th: the weekly job makes the week of the 16th.
    const w47 = statementOf({ start: '2026-11-16', partners: [partner], joins, fills });
    assert.ok(w47.lines[0].earnedMicro > 0, 'the statement credits it');
    await store.keep([w47]);
    const after = await readDesk({ store, stats, tally: null }, partner, Date.parse('2026-11-26T09:00:00Z'));
    assert.equal(after.waiting, 0);
    assert.equal(after.figures.d30.statedTo, '2026-11-22');
    // To the 22nd the statement's own figures; the 23rd–25th estimated with the first trade the statement counted —
    // what the next statement pays for them.
    const w48 = statementOf({ start: '2026-11-23', partners: [partner], joins, fills });
    assert.equal(after.figures.d30.earnedMicro, w47.lines[0].earnedMicro + statedEarned([w48], P, '2026-11-23', '2026-11-25'));
    assert.equal(after.figures.d30.feesMicro, fills.filter((f) => f.at < at('2026-11-26')).reduce((a, f) => a + f.feeMicro, 0));
  });

  it('a first trade long before the figures’ window: the statement of its week is read, and the trader counts ever after', async () => {
    const partner = { code: 'pee', address: P, at: 0 };
    const joins = [{ referee: T(1), code: 'pee', at: Date.parse('2026-11-02T08:00:00Z'), told: true }];
    const fills = [];
    // Trades the week it joined, stops, comes back in December.
    for (const d of [...span('2026-11-02', '2026-11-06'), ...span('2026-12-21', '2026-12-23')]) fills.push({ user: T(1), at: at(d) + 9 * H, feeMicro: 300_000, notionalMicro: 1_500 * M });
    const days = span('2026-11-01', '2026-12-23');
    const stats = statsStore(Object.fromEntries(summaries(fills, days, { hours: false }).map((f) => [f.day, f])));
    const store = memoryPartnerStore();
    await store.claim(partner);
    await store.join(joins[0]);
    // Every week to the 20th of December made: only the first has a row of the trader.
    const weeks = span('2026-11-02', '2026-12-14').filter((d) => new Date(at(d)).getUTCDay() === 1);
    await store.keep(weeks.map((start) => statementOf({ start, partners: [partner], joins, fills })));
    const desk = await readDesk({ store, stats, tally: null }, partner, Date.parse('2026-12-24T09:00:00Z'));
    assert.equal(desk.waiting, 0);
    assert.equal(desk.figures.d7.earnedMicro, earnedOf(3 * 300_000, 2_500), 'the 21st–23rd: one estimated week');
  });
  it('over many made-up weeks, whatever the hours of joins and fills, the desk’s share never passes the statement’s', () => {
    let seed = 259;
    const rnd = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
    for (let run = 0; run < 300; run += 1) {
      const week = { fromMs: at('2026-11-16'), toMs: at('2026-11-23') };
      const wallets = [T(1), T(2), T(3), T(4)];
      const fills = [];
      for (const w of wallets) {
        const start = week.fromMs - 3 * DAY + Math.floor(rnd() * 9 * DAY);
        for (let at = start; at < week.toMs; at += Math.floor(rnd() * 20 * H) + H) fills.push({ user: w, at, feeMicro: Math.floor(rnd() * 900_000), notionalMicro: Math.floor(rnd() * 5_000) * M });
      }
      const firsts = new Map();
      for (const f of fills) if (!firsts.has(f.user) || f.at < firsts.get(f.user)) firsts.set(f.user, f.at);
      const joins = wallets.map((w) => ({ referee: w, code: 'pee', at: (firsts.get(w) ?? week.fromMs) + Math.floor((rnd() - 0.6) * 2 * DAY) }));
      const firstAt = (w) => firsts.get(w) ?? null;
      const bindings = joins.filter((j) => firstAt(j.referee) === null || firstAt(j.referee) >= j.at).map((j) => ({ referee: j.referee, referrer: P, code: 'pee', at: j.at }));
      const [line] = weekLines(bindings, fills, firstAt, week);
      const days = span('2026-11-10', '2026-11-22');
      for (const hours of [true, false]) {
        const desk = deskOf({ shareBps: 2_500, referees: bindings.map((b) => ({ wallet: b.referee, at: b.at, told: true })), days, files: summaries(fills, days, { hours }), now: at('2026-11-26'), steps: null, clicks: 0, joins: 4 });
        const d7 = desk.figures.d7;
        assert.equal(d7.from, '2026-11-16');
        assert.ok(d7.earnedMicro <= (line?.earnedMicro ?? 0), `run ${run}: desk ${d7.earnedMicro} > statement ${line?.earnedMicro}`);
        assert.ok(d7.feesMicro <= (line?.feesMicro ?? 0));
      }
    }
  });
});

describe('never more than the statement: a day not read, a share changed, one person’s wallets', () => {
  const H = 3_600_000;
  const partner = { code: 'pee', address: P, at: 0 };
  const deskAt = async ({ joins, fills, statements = [], files, now, shareBps }) => {
    const store = memoryPartnerStore();
    await store.claim(partner);
    for (const j of joins) await store.join(j);
    if (statements.length) await store.keep(statements);
    return readDesk({ store, stats: statsStore(files), tally: null, ...(shareBps ? {} : {}) }, partner, now);
  };
  const filesOf = (fills, days, override = {}) => Object.fromEntries(summaries(fills, days).map((f) => [f.day, override[f.day] ?? f]));

  // A trade on the 10th that no summary shows — no file that day though a later one is in, or a read the cron gave up
  // on — and a join on the 11th: the statement sees the trade (the trader's own fills of the week, or the builder file it
  // reads itself) and pays nothing for the trader. Neither may the desk, before the statement or after it.
  for (const [what, status, inferred] of [
    ['no file that day', 'none', true],
    ['a read the cron gave up on', 'error', false],
  ]) {
    it(`a trade on a day with ${what}, a join the day after: $0 on the desk as in the statement`, async () => {
      const joins = [{ referee: T(1), code: 'pee', at: Date.parse('2026-11-11T08:00:00Z'), told: true }];
      const fills = [{ user: T(1), at: Date.parse('2026-11-10T09:00:00Z'), feeMicro: 400_000, notionalMicro: 2_000 * M, inferred }];
      for (let k = 0; k < 9; k += 1) fills.push({ user: T(1), at: Date.parse('2026-11-11T09:00:00Z') + k * DAY, feeMicro: 400_000, notionalMicro: 2_000 * M });
      const days = span('2026-11-01', '2026-11-19');
      const files = filesOf(fills, days, { '2026-11-10': file('2026-11-10', {}, status) });
      const w46 = statementOf({ start: '2026-11-09', partners: [partner], joins, fills });
      assert.deepEqual(w46.voided.map((v) => v.why), ['before'], 'the statement: a trade before the join');
      assert.equal(w46.lines.reduce((a, l) => a + l.earnedMicro, 0), 0);
      const early = await deskAt({ joins, fills, files, now: Date.parse('2026-11-14T09:00:00Z') });
      assert.equal(early.figures.d7.earnedMicro, 0, 'before the statement');
      const late = await deskAt({ joins, fills, files, statements: [w46], now: Date.parse('2026-11-20T09:00:00Z') });
      assert.deepEqual([late.figures.d1.earnedMicro, late.figures.d7.earnedMicro, late.figures.d30.earnedMicro], [0, 0, 0], 'after it');
      assert.equal(late.referees, 0, 'the statement took the join back');
    });
  }

  // A trade on the 5th the cron could not read, a join on Sunday the 8th, trades from Monday the 9th: the statement reads
  // the builder file of the 5th itself and takes the join back; the desk, first seeing the trader on the 9th, may not
  // credit the week after the join.
  it('a day the cron gave up on before the join: a trader first seen after it waits for the statement', async () => {
    const joins = [{ referee: T(1), code: 'pee', at: Date.parse('2026-11-08T08:00:00Z'), told: true }];
    const fills = [{ user: T(1), at: Date.parse('2026-11-05T09:00:00Z'), feeMicro: 400_000, notionalMicro: 2_000 * M }];
    for (let k = 0; k < 4; k += 1) fills.push({ user: T(1), at: Date.parse('2026-11-09T09:00:00Z') + k * DAY, feeMicro: 400_000, notionalMicro: 2_000 * M });
    const w46 = statementOf({ start: '2026-11-09', partners: [partner], joins, fills });
    assert.deepEqual(w46.voided.map((v) => v.why), ['before']);
    const days = span('2026-11-01', '2026-11-13');
    const desk = await deskAt({ joins, fills, files: filesOf(fills, days, { '2026-11-05': file('2026-11-05', {}, 'error') }), now: Date.parse('2026-11-14T09:00:00Z') });
    assert.equal(desk.figures.d7.earnedMicro, 0);
    assert.equal(desk.waiting, 1);
  });

  // An ambassador's share raised from 25 % to 40 % between two weeks: each week paid at its own share.
  it('a share raised between weeks: each statement week at the share its line paid, never today’s share backwards', async () => {
    const joins = [{ referee: T(1), code: 'pee', at: at('2026-11-01'), told: true }];
    const fills = [];
    for (const d of span('2026-11-02', '2026-11-19')) fills.push({ user: T(1), at: at(d) + 9 * H, feeMicro: 1_300_000, notionalMicro: 6_500 * M });
    const files = filesOf(fills, span('2026-11-01', '2026-11-19'));
    const w45 = statementOf({ start: '2026-11-02', partners: [partner], joins, fills });
    const w46 = statementOf({ start: '2026-11-09', partners: [partner], joins, fills, ambassadors: { [P]: 4_000 } });
    assert.deepEqual([w45.lines[0].shareBps, w46.lines[0].shareBps], [2_500, 4_000]);
    const store = memoryPartnerStore();
    await store.claim(partner);
    await store.join(joins[0]);
    await store.keep([w45, w46]);
    const desk = await readDesk({ store, stats: statsStore(files), tally: null }, partner, Date.parse('2026-11-20T09:00:00Z'));
    // The 16th–19th: no statement yet — at the lower of today's share (25 % here) and the latest statement's.
    assert.equal(desk.figures.d30.earnedMicro, w45.lines[0].earnedMicro + w46.lines[0].earnedMicro + earnedOf(4 * 1_300_000, 2_500));
    // Raised in the rules today, the estimate still at what the latest statement paid until a statement pays more.
    const { deskOf: rawDesk } = await import('./desk.ts');
    const days = span('2026-11-01', '2026-11-19');
    const raised = rawDesk({ shareBps: 4_000, referees: [{ wallet: T(1), at: at('2026-11-01'), told: true }], days, files: days.map((d) => files[d]), now: Date.parse('2026-11-20T09:00:00Z'), steps: null, clicks: 0, joins: 1, stated: statedOf([w45], P) });
    assert.equal(raised.figures.d7.earnedMicro, earnedOf(1_300_000, 2_500) + earnedOf(6 * 1_300_000, 2_500), 'the 13th–19th: the 9th’s week is not stated in this read');
  });

  // The trader and the partner are one person's as far as the record shows (they traded with each other, or moved money):
  // the statement takes the join back. The desk follows it, in the weeks it covers and in the estimate after them.
  it('one person’s wallets: $0 in the statement, $0 on the desk', async () => {
    const joins = [{ referee: T(1), code: 'pee', at: at('2026-11-01'), told: true }, { referee: T(2), code: 'pee', at: at('2026-11-01'), told: true }];
    const fills = [];
    for (const d of span('2026-11-02', '2026-11-19')) for (const w of [T(1), T(2)]) fills.push({ user: w, at: at(d) + 9 * H, feeMicro: 700_000, notionalMicro: 3_500 * M });
    const linked = (a, b) => [a, b].sort().join() === [T(1), P].sort().join();
    const statements = ['2026-11-02', '2026-11-09'].map((start) => statementOf({ start, partners: [partner], joins, fills, linked }));
    assert.deepEqual(statements[1].voided.map((v) => [v.referee, v.why]), [[T(1), 'linked']]);
    const desk = await deskAt({ joins, fills, statements, files: filesOf(fills, span('2026-11-01', '2026-11-19')), now: Date.parse('2026-11-20T09:00:00Z') });
    assert.equal(desk.referees, 1, 'T(2) alone');
    assert.equal(desk.figures.d30.earnedMicro, statements[0].lines[0].earnedMicro + statements[1].lines[0].earnedMicro + earnedOf(4 * 700_000, 2_500), 'T(2)’s fees only');
    assert.equal(desk.figures.d30.traders, 1);
  });

  // The partner's own second wallet, funded from the first, joins by the link and trades: the statement reads the
  // ledgers and takes the join back. Before it is made the desk has no such check — and counts nobody it has not checked.
  it('a second wallet of the partner before any statement: nothing on the desk; its statement takes it back', async () => {
    const joins = [{ referee: T(1), code: 'pee', at: Date.parse('2026-11-03T08:00:00Z'), told: true }];
    const fills = [];
    for (const d of span('2026-11-04', '2026-11-19')) fills.push({ user: T(1), at: at(d) + 9 * H, feeMicro: 2_000_000, notionalMicro: 10_000 * M });
    const files = filesOf(fills, span('2026-11-01', '2026-11-19'));
    const early = await deskAt({ joins, fills, files, now: Date.parse('2026-11-09T09:00:00Z') });
    assert.deepEqual([early.referees, early.waiting, early.figures.d7.earnedMicro, early.figures.d7.volumeMicro], [1, 1, 0, 0], 'waits for its first statement');
    const linked = (a, b) => [a, b].sort().join() === [T(1), P].sort().join();
    const w45 = statementOf({ start: '2026-11-02', partners: [partner], joins, fills, linked });
    assert.deepEqual(w45.voided.map((v) => v.why), ['linked']);
    const late = await deskAt({ joins, fills, files, statements: [w45], now: Date.parse('2026-11-12T09:00:00Z') });
    assert.deepEqual([late.referees, late.figures.d30.earnedMicro], [0, 0]);
  });

  it('over many made-up worlds, every week a statement covers is on the desk as the statement has it, and no period more', async () => {
    let seed = 2_259;
    const rnd = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
    let told = 0;
    for (let run = 0; run < 60; run += 1) {
      const wallets = [T(1), T(2), T(3), T(4), T(5)];
      const fills = [];
      for (const w of wallets) {
        const start = at('2026-11-01') + Math.floor(rnd() * 16 * DAY);
        for (let t = start; t < at('2026-11-23'); t += Math.floor(rnd() * 30 * H) + H) fills.push({ user: w, at: t, feeMicro: Math.floor(rnd() * 900_000), notionalMicro: Math.floor(rnd() * 5_000) * M, inferred: rnd() < 0.15 });
      }
      const joins = wallets.map((w, i) => ({ referee: w, code: 'pee', at: at('2026-11-01') + Math.floor(rnd() * 18 * DAY), ...(i === 4 && rnd() < 0.5 ? {} : { told: true }) }));
      const linked = (a, b) => (a === T(3) || b === T(3)) && (a === P || b === P) && run % 3 === 0;
      const days = span('2026-11-01', '2026-11-22');
      const lost = days[Math.floor(rnd() * days.length)];
      const files = filesOf(fills, days, { [lost]: file(lost, {}, rnd() < 0.5 ? 'none' : 'error') });
      const statements = ['2026-11-02', '2026-11-09'].map((start) => statementOf({ start, partners: [partner], joins, fills, linked, ambassadors: start === '2026-11-09' && run % 2 ? { [P]: 3_000 } : undefined }));
      const desk = await deskAt({ joins, fills, statements, files, now: Date.parse('2026-11-23T09:00:00Z') });
      const later = statementOf({ start: '2026-11-16', partners: [partner], joins, fills, linked });
      for (const p of ['d1', 'd7', 'd30']) {
        const f = desk.figures[p];
        const whole = statedEarned([...statements, later], P, f.from, f.to);
        assert.ok(f.earnedMicro <= whole, `run ${run} ${p}: desk ${f.earnedMicro} > statements ${whole}`);
      }
      // With every trader told, the two stated weeks inside the 30 days are the statements' own lines to the
      // micro-dollar, and the estimate after them no more than the next statement pays for those days.
      const d30 = desk.figures.d30;
      assert.equal(d30.statedTo, '2026-11-15');
      if (joins.some((j) => !j.told)) continue;
      const estimate = d30.earnedMicro - statedEarned(statements, P, d30.from, '2026-11-15');
      assert.ok(estimate >= 0 && estimate <= statedEarned([later], P, '2026-11-16', '2026-11-22'), `run ${run}: estimate ${estimate}`);
      told += 1;
    }
    assert.ok(told >= 20, `only ${told} worlds with every trader told`);
  });
});

describe('other traders’ figures', () => {
  const days = span('2026-11-10', '2026-11-19');
  const now = Date.parse('2026-11-20T09:00:00Z');
  const files = days.map((d) => file(d, { [T(1)]: [1_000, 0.2, 1], [T(2)]: [2_000, 0.4, 1], [T(3)]: [3_000, 0.6, 1], [T(4)]: [4_000, 0.8, 1] }));
  const ref = (n, told = false) => ({ wallet: T(n), at: at('2026-11-01'), told });

  // A partner with one trader who joined before the words said a partner sees their volume: the desk's day would be that
  // wallet's own line in Hyperliquid's public file. Fewer than three such traders are left out of the sums.
  it('one or two traders who were not told: left out of every sum, counted as hidden', () => {
    const one = deskOf({ shareBps: 2_500, referees: [ref(1)], days, files, now, steps: null, clicks: 0, joins: 1 });
    assert.deepEqual([one.figures.d1.traders, one.figures.d1.volumeMicro, one.figures.d1.feesMicro, one.figures.d1.earnedMicro, one.figures.d1.hidden], [0, 0, 0, 0, 1]);
    assert.equal(one.referees, 1, 'still counted among the people');
    const two = deskOf({ shareBps: 2_500, referees: [ref(1), ref(2), ref(4, true)], days, files, now, steps: null, clicks: 0, joins: 3 });
    assert.deepEqual([two.figures.d1.traders, two.figures.d1.volumeMicro, two.figures.d1.hidden], [1, 4_000 * M, 2], 'only the told trader’s figures');
  });

  it('three or more who were not told are summed; a told trader is always summed', () => {
    const three = deskOf({ shareBps: 2_500, referees: [ref(1), ref(2), ref(3)], days, files, now, steps: null, clicks: 0, joins: 3 });
    assert.deepEqual([three.figures.d1.traders, three.figures.d1.volumeMicro, three.figures.d1.hidden], [3, 6_000 * M, 0]);
    const told = deskOf({ shareBps: 2_500, referees: [ref(4, true)], days, files, now, steps: null, clicks: 0, joins: 1 });
    assert.deepEqual([told.figures.d1.traders, told.figures.d1.volumeMicro, told.figures.d1.hidden], [1, 4_000 * M, 0]);
  });

  it('the threshold holds per period: two in a day are hidden though three traded in the week', () => {
    const files2 = days.map((d) => file(d, { [T(1)]: [1_000, 0.2, 1], [T(2)]: [2_000, 0.4, 1], ...(d === '2026-11-15' ? { [T(3)]: [3_000, 0.6, 1] } : {}) }));
    const desk = deskOf({ shareBps: 2_500, referees: [ref(1), ref(2), ref(3)], days, files: files2, now, steps: null, clicks: 0, joins: 3 });
    assert.equal(desk.figures.d1.hidden, 2);
    assert.equal(desk.figures.d1.volumeMicro, 0);
    assert.equal(desk.figures.d7.traders, 3);
  });
});

describe('other traders’ figures: no difference of two figures is one wallet', () => {
  const now = Date.parse('2026-11-20T09:00:00Z');
  const days = span('2026-11-01', '2026-11-19');
  const untold = (n) => ({ wallet: T(n), at: at('2026-11-01') });

  // Three who were not told; yesterday all three traded, the six days before only one of them. Summed per period, the
  // day and the 7 days were both shown, and the 7 days less the day was that one wallet's volume and fee.
  it('three early traders yesterday, one on the six days before: the 7 days less the day is nothing', () => {
    const files = days.map((d) => file(d, d === '2026-11-19' ? { [T(1)]: [1_000, 0.2, 1], [T(2)]: [2_000, 0.4, 1], [T(3)]: [3_000, 0.6, 1] } : { [T(1)]: [1_111, 0.2222, 1] }));
    const desk = deskOf({ shareBps: 2_500, referees: [untold(1), untold(2), untold(3)], days, files, now, steps: null, clicks: 0, joins: 3 });
    assert.equal(desk.figures.d1.volumeMicro, 6_000 * M, 'three that day: summed');
    assert.equal(desk.figures.d7.volumeMicro - desk.figures.d1.volumeMicro, 0, 'one each day before: left out');
    assert.equal(desk.figures.d30.feesMicro - desk.figures.d7.feesMicro, 0);
    assert.equal(desk.figures.d7.hidden, 1);
  });

  it('read on two days, the 7 days never differ by one wallet either', () => {
    const files = days.map((d) => file(d, { [T(1)]: [1_000, 0.2, 1], [T(2)]: [2_000, 0.4, 1], ...(d === '2026-11-12' || d === '2026-11-19' ? { [T(3)]: [3_000, 0.6, 1] } : {}) }));
    const today = deskOf({ shareBps: 2_500, referees: [untold(1), untold(2), untold(3)], days, files, now, steps: null, clicks: 0, joins: 3 });
    const yesterday = deskOf({ shareBps: 2_500, referees: [untold(1), untold(2), untold(3)], days: days.slice(0, -1), files: files.slice(0, -1), now: now - DAY, steps: null, clicks: 0, joins: 3 });
    // The 7 days moved from the 12th–18th to the 13th–19th: out went the 12th (three traded), in came the 19th (three).
    assert.equal(today.figures.d7.volumeMicro - yesterday.figures.d7.volumeMicro, 0);
  });

  it('over many made-up weeks, every figure is a sum of whole days each of no early trader or of three or more', () => {
    let seed = 78;
    const rnd = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
    for (let run = 0; run < 200; run += 1) {
      // Joined before the launch's week: every fill of theirs counts.
      const referees = [1, 2, 3, 4, 5].map((n) => ({ wallet: T(n), at: at('2026-10-20'), told: n === 5 && rnd() < 0.5 }));
      const files = days.map((d) => {
        const traders = {};
        for (let n = 1; n <= 5; n += 1) if (rnd() < 0.45) traders[T(n)] = [1 + Math.floor(rnd() * 9_000), Math.floor(rnd() * 900_000) / M, 1];
        return file(d, traders);
      });
      const desk = deskOf({ shareBps: 2_500, referees, days, files, now, steps: null, clicks: 0, joins: 5 });
      // What each day may show: its told traders, and its early ones only with three or more of them that day.
      const shownOn = (f) => {
        const early = referees.filter((r) => !r.told && f.traders[r.wallet]);
        const list = referees.filter((r) => f.traders[r.wallet] && (r.told || early.length >= EARLIER_MIN));
        return list.reduce((a, r) => a + Math.round(f.traders[r.wallet][0] * M), 0);
      };
      for (const p of ['d1', 'd7', 'd30']) {
        const f = desk.figures[p];
        const want = files.filter((x) => x.day >= f.from && x.day <= f.to).reduce((a, x) => a + shownOn(x), 0);
        assert.equal(f.volumeMicro, want, `run ${run} ${p}`);
      }
    }
  });

  // A week a statement covers, a told trader and one who was not: the statement's day holds both, the desk shows the
  // told trader's own figures of the day and leaves the other out — never more than the statement's day.
  it('in a week a statement covers: one early trader that day is left out of the statement’s day', async () => {
    const partner = { code: 'pee', address: P, at: 0 };
    const joins = [{ referee: T(1), code: 'pee', at: at('2026-11-01'), told: true }, { referee: T(2), code: 'pee', at: at('2026-11-01') }];
    const fills = [];
    for (const d of span('2026-11-02', '2026-11-19')) {
      fills.push({ user: T(1), at: at(d) + 9 * 3_600_000, feeMicro: 500_000, notionalMicro: 2_500 * M });
      if (d <= '2026-11-12') fills.push({ user: T(2), at: at(d) + 10 * 3_600_000, feeMicro: 900_000, notionalMicro: 4_500 * M });
    }
    const statements = ['2026-11-02', '2026-11-09'].map((start) => statementOf({ start, partners: [partner], joins, fills }));
    const store = memoryPartnerStore();
    await store.claim(partner);
    for (const j of joins) await store.join(j);
    await store.keep(statements);
    const byDay = Object.fromEntries(summaries(fills, span('2026-11-01', '2026-11-19')).map((f) => [f.day, f]));
    const desk = await readDesk({ store, stats: statsStore(byDay), tally: null }, partner, now);
    const d30 = desk.figures.d30;
    assert.equal(d30.volumeMicro, 18 * 2_500 * M, 'T(1) alone, every day');
    assert.equal(d30.traders, 1);
    assert.equal(d30.hidden, 1);
    assert.ok(d30.earnedMicro <= statedEarned(statements, P, d30.from, '2026-11-15') + earnedOf(4 * 500_000, 2_500));
    assert.doesNotMatch(JSON.stringify(desk), /0x[0-9a-f]{40}/);
  });
});

describe('the days the desk reads', () => {
  const H = 3_600_000;

  // Twelve months after a first trade in November 2026, read in January 2028: the old desk read only the last 400 days,
  // the first trade fell out, and the fees counted again.
  it('a first trade more than 400 days back still ends the months on time', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'pee', address: P, at: 0 });
    await store.join({ referee: T(1), code: 'pee', at: at('2026-11-02'), told: true });
    const byDay = {};
    for (const d of span('2026-11-01', '2028-01-19')) byDay[d] = file(d, d >= '2026-11-03' ? { [T(1)]: [1_000, 0.2, 1] } : {});
    const now = Date.parse('2028-01-20T09:00:00Z');
    const desk = await readDesk({ store, stats: statsStore(byDay), tally: null }, { code: 'pee', address: P, at: 0 }, now);
    assert.equal(desk.ended, 1);
    assert.equal(desk.figures.d30.volumeMicro, 0, 'the months ended in November 2027');
    // The index the store keeps: the next read asks only the figures’ window.
    const index = await store.deskIndex();
    assert.equal(index.first[T(1)].day, '2026-11-03');
    const stats = statsStore(byDay);
    const again = await readDesk({ store, stats, tally: null }, { code: 'pee', address: P, at: 0 }, now + 2 * 60_000);
    assert.equal(again.ended, 1);
    assert.ok(stats.asked.flat().length <= 40, `read ${stats.asked.flat().length} days`);
  });

  // A batch of old days that failed to read must not move a first trade later: a trader who traded before the join
  // would turn into the partner's.
  it('a failed read of old days never moves the first trade past them', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'pee', address: P, at: 0 });
    await store.join({ referee: T(1), code: 'pee', at: Date.parse('2026-11-05T12:00:00Z'), told: true });
    const byDay = {};
    for (const d of span('2026-11-01', '2027-03-19')) byDay[d] = file(d, d >= '2026-11-03' ? { [T(1)]: [1_000, 0.2, 1] } : {});
    const now = Date.parse('2027-03-20T09:00:00Z');
    // The first batch of days (November and December) fails; the figures' window, in February and March, is read.
    const stats = statsStore(byDay, { fail: (d) => d === '2026-11-03' });
    const desk = await readDesk({ store, stats, tally: null }, { code: 'pee', address: P, at: 0 }, now);
    assert.equal(desk.figures.d30.volumeMicro, 0, 'the first trade may be in the days not read: nothing credited');
    assert.equal(desk.waiting, 1, 'the trader waits until those days are read');
    assert.equal(await store.deskIndex(), null, 'no index past a day not read');
    // Read later in full, the trade on the 3rd is before the join on the 5th: the trader is nobody's.
    const read = await readDesk({ store, stats: statsStore(byDay), tally: null }, { code: 'pee', address: P, at: 0 }, now + 2 * 60_000);
    assert.equal(read.referees, 0);
  });

  // A day nobody traded on gets no file; once a later day's file is in, it is a day of no fills, not «updating».
  it('a day without a fill, followed by a day with one, leaves the 7 and 30 days settled', () => {
    const days = span('2026-11-01', '2026-11-19');
    const now = Date.parse('2026-11-20T09:00:00Z');
    const files = days.map((d) => (d === '2026-11-18' ? file(d, {}, 'none') : file(d, { [T(1)]: [1_000, 0.2, 1] })));
    const desk = deskOf({ shareBps: 2_500, referees: [{ wallet: T(1), at: 0, told: true }], days, files, now, steps: null, clicks: 0, joins: 1 });
    assert.equal(desk.through, '2026-11-19');
    assert.notEqual(desk.figures.d7, null);
    assert.equal(desk.figures.d7.volumeMicro, 6 * 1_000 * M);
    assert.equal(dayStateOf(file('2026-11-18', {}, 'none'), '2026-11-18', now, true), 'counted');
    assert.equal(dayStateOf(file('2026-11-18', {}, 'error'), '2026-11-18', now, true), 'pending', 'a failed read is not a day of no fills');
  });

  // Every signed view used to read the whole log of joins and every day: now one read a minute serves everyone.
  it('the log and the days are read once a minute, whoever signs in', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'pee', address: P, at: 0 });
    await store.claim({ code: 'queue', address: Q, at: 0 });
    let logs = 0;
    const counted = { ...store, log: async () => ((logs += 1), store.log()) };
    const stats = statsStore(Object.fromEntries(span('2026-11-01', '2026-11-19').map((d) => [d, file(d, {})])));
    const now = Date.parse('2026-11-20T09:00:00Z');
    await readDesk({ store: counted, stats, tally: null }, { code: 'pee', address: P, at: 0 }, now);
    await readDesk({ store: counted, stats, tally: null }, { code: 'queue', address: Q, at: 0 }, now + 30_000);
    assert.equal(logs, 1);
    assert.equal(stats.asked.length, 1);
    await readDesk({ store: counted, stats, tally: null }, { code: 'pee', address: P, at: 0 }, now + 61_000 + H);
    assert.equal(logs, 2, 'a minute later it is read again');
  });

  it('two sign-ins at the same moment share one read of the log, the days and the statements', async () => {
    const store = memoryPartnerStore();
    await store.claim({ code: 'pee', address: P, at: 0 });
    await store.claim({ code: 'queue', address: Q, at: 0 });
    let logs = 0;
    let weeks = 0;
    const counted = { ...store, log: async () => ((logs += 1), store.log()), statement: async (label) => ((weeks += 1), store.statement(label)) };
    const stats = statsStore(Object.fromEntries(span('2026-11-01', '2026-11-19').map((d) => [d, file(d, {})])));
    const now = Date.parse('2026-11-20T09:00:00Z');
    await Promise.all([readDesk({ store: counted, stats, tally: null }, { code: 'pee', address: P, at: 0 }, now), readDesk({ store: counted, stats, tally: null }, { code: 'queue', address: Q, at: 0 }, now + 5)]);
    assert.equal(logs, 1);
    assert.equal(stats.asked.length, 1);
    assert.ok(weeks > 0 && weeks <= 8, `${weeks} statements read once`);
  });

  // The route asks for its wire on every request: a store made anew each time kept nothing between sign-ins, and every
  // one read the whole log and every day again.
  it('the route’s wire is one a process for the same settings, so the reads are kept between requests', async () => {
    const { deskWireOf } = await import('./desk-wire.ts');
    const env = { RXN_PARTNER_DESK: 'on', KV_REST_API_URL: 'https://example.upstash.io', KV_REST_API_TOKEN: 'made-up', VERCEL_ENV: 'development' };
    const first = deskWireOf(env);
    assert.ok(first);
    assert.equal(deskWireOf(env), first);
    assert.equal(deskWireOf(env).store, first.store);
    assert.notEqual(deskWireOf({ ...env }), first, 'another settings object: its own wire');
    env.RXN_PARTNER_DESK = 'off';
    assert.equal(deskWireOf(env), null, 'settings changed: made again');
  });
});

describe('the made-up desk', () => {
  // The made-up desk once showed «$14.20 paid» and a payout row under «No weekly statement yet». Its weeks are now made
  // by the weekly job's own code from the very fills of its days, and the operator pays what they say is due.
  it('its statements come from its own days, its payouts from its statements; it shows a trader waiting and one left out', async () => {
    const { deskWorld } = await import('./desk-fixtures.ts');
    for (const d of span('2026-11-16', '2026-11-29')) {
      const now = Date.parse(`${d}T10:00:00Z`);
      const world = deskWorld(now);
      const statements = (await world.store.statements()).sort((a, b) => (a.week.label < b.week.label ? -1 : 1));
      assert.ok(statements.length >= 4, d);
      for (const s of statements) assert.ok(now >= Date.parse(`${s.week.end}T00:00:00Z`) + DAY + 2 * DAY, `${d}: ${s.week.label} made before it could be`);
      const payouts = await world.store.payouts();
      for (const p of payouts) {
        const earned = statements.filter((s) => s.readAt <= p.at).reduce((a, s) => a + s.lines.reduce((x, l) => x + l.earnedMicro, 0), 0);
        const paid = payouts.filter((q) => q.at <= p.at).reduce((a, q) => a + q.micro, 0);
        assert.ok(paid <= earned, `${d}: paid ${paid} > earned ${earned}`);
      }
      const stats = await world.store.stats(world.partner.address);
      assert.equal(stats.through, statements.at(-1).week.end, 'the payouts line is dated by the latest statement');
      const desk = await readDesk({ store: world.store, stats: world.stats, tally: world.tally }, world.partner, now);
      assert.ok(desk.waiting >= 1, `${d}: the trader who joined yesterday waits for the statement that checks them`);
      assert.ok(desk.figures.d30.hidden >= 1, `${d}: the early trader`);
      assert.ok(desk.figures.d30.statedTo !== null);
      // Every whole statement week inside the 30 days, to the micro-dollar: the told traders' own figures where the early
      // trader traded alone among early ones, never above the line.
      assert.ok(desk.figures.d30.earnedMicro <= statedEarned(statements, world.partner.address, desk.figures.d30.from, desk.figures.d30.statedTo) + desk.figures.d7.earnedMicro);
    }
  });
});
