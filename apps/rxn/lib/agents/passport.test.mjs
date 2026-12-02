// The agent's passport: what its runs really did on Hyperliquid, every figure from fills and their funding,
// each with its days; how it was checked; nothing leaves the record; the creator's share untouched.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { agentLines, rankOf, recordsOf } from './ledger.ts';
import { canonicalOf, draftOf, listingOf } from './listing.ts';
import { dayOf, pnlOf } from './format.ts';
import { medianOf, passportOf, proofOf, spanOf } from './passport.ts';
import { AGENT } from './rules.ts';
import { agentExitId, agentOperationId, agentTagOf, protectiveOf } from './tag.ts';
import { digestOf } from './http.ts';
import { fixtureWeeksOf } from './store.ts';
import { parseStatement } from '../partners/books.ts';

const M = 1_000_000;
const DAY = 86_400_000;
const WEEK = { fromMs: Date.parse('2026-11-09T00:00:00Z'), toMs: Date.parse('2026-11-16T00:00:00Z') };
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);
const DRAFT = { id: 'basis-sniper', name: 'Basis Sniper', pitch: 'Shorts the perp when it runs rich to spot.', strategy: 'Every 15 minutes read get_spot_basis for BTC; short the perp above 20 bps with a stop 1.5% away.', markets: ['BTC', 'ETH'], maxLeverage: 3, lossUsd: 50, days: 7 };
const LISTING = { ...DRAFT, n: 100, creator: C, at: WEEK.fromMs - 7 * DAY };
const RUN = { agent: 'basis-sniper', account: A, lossUsd: 100, from: WEEK.fromMs - DAY, until: WEEK.toMs };
const at = (iso) => Date.parse(iso);
/** The Guard's and a plain TP/SL's ids, as `lib/trading/tools/guard.ts` and `exits.ts` write them (their tests hold the shape). */
const guardId = () => `0x72786e6775617264${'5a'.repeat(7)}00`;
const exitId = () => `0x72786e6578697473${'11'.repeat(7)}00`;

/** A fill as the weekly job keeps it: in micro-USDC, with what Hyperliquid writes for the passport. */
const fill = (iso, { user = A, cloid = null, side = 'B', sz = 1, px = 100, start = 0, pnl = 0, fee = 0.05, builder = 0, oid = 1, crossed = true, liquidation, coin = 'BTC' } = {}) => ({
  user,
  at: at(iso),
  coin,
  px,
  sz,
  cloid,
  notionalMicro: Math.round(px * sz * M),
  feeMicro: Math.round(fee * M),
  builderFeeMicro: Math.round(builder * M),
  closedPnlMicro: Math.round(pnl * M),
  oid,
  side,
  startPosition: start,
  crossed,
  ...(liquidation === undefined ? {} : { liquidation }),
});
const week = (fills, extra = {}) => agentLines({ week: WEEK, listings: [LISTING], runs: [RUN], fills, inFile: () => true, ...extra }).find((l) => l.agent === 'basis-sniper');

describe('the passport’s week: every fill of its runs, its share of the closes, its funding', () => {
  const tag = agentOperationId(100);

  it('a position the agent opened, half closed by hand beside the person’s own: the agent takes its share of the close', () => {
    const line = week(
      [
        fill('2026-11-09T10:00:00Z', { cloid: tag, side: 'B', sz: 1, start: 0, fee: 0.05, oid: 1 }), // the agent opens 1
        fill('2026-11-09T11:00:00Z', { side: 'B', sz: 1, start: 1, fee: 0.05, oid: 2 }), // the person adds 1 by hand
        fill('2026-11-09T12:00:00Z', { side: 'A', sz: 1, start: 2, pnl: 4, fee: 0.06, oid: 3 }), // 1 of 2 closed, untagged
      ],
      { funding: [{ user: A, at: at('2026-11-09T13:00:00Z'), coin: 'BTC', usdcMicro: -0.3 * M, szi: 1 }] },
    );
    const p = line.passport;
    assert.deepEqual([p.fills, p.closes], [2, 1]);
    // Its half of the position: half the close's PnL ($2), half the fee of the part that closed it ($0.03), then funding
    // on the half of the position left that is its (0.5 of 1).
    assert.equal(p.fundingMicro, -0.15 * M);
    assert.equal(p.netMicro, -0.05 * M + 2 * M - 0.03 * M - 0.15 * M);
    assert.equal(p.feesMicro, 0.08 * M);
    // The money is the tagged fills' alone, as before the passport.
    assert.deepEqual([line.trades, line.pnlMicro], [1, -0.05 * M]);
  });

  it('what adds to the account’s position by hand is the person’s own; a flip by hand closes all of the agent’s', () => {
    const p = week([
      fill('2026-11-09T10:00:00Z', { cloid: tag, side: 'B', sz: 2, start: 0, oid: 1 }),
      fill('2026-11-09T11:00:00Z', { side: 'B', sz: 2, start: 2, pnl: 99, oid: 2 }),
      fill('2026-11-09T12:00:00Z', { side: 'A', sz: 6, start: 4, pnl: 8, fee: 0.6, oid: 3 }), // closes all 4, opens 2 short
      fill('2026-11-09T13:00:00Z', { side: 'B', sz: 2, start: -2, pnl: -5, oid: 4 }), // the person’s own short closed
    ]).passport;
    // Half the position was the agent’s: half the PnL of the close, and the fee of the 2 of 6 that closed its part.
    assert.equal(p.netMicro, -0.05 * M + 4 * M - 0.2 * M);
    assert.deepEqual([p.fills, p.closes], [2, 1]);
  });

  it('stops: a protective leg at a loss, the Guard; never the bracket’s own order or a take-profit — liquidations apart', () => {
    const bracket = agentExitId(100);
    const leg = (n) => `${bracket.slice(0, 32)}${n}`;
    assert.equal(protectiveOf(bracket), null, 'leg 00 of an agent’s bracket is the order that opened');
    assert.equal(protectiveOf(leg('02')), 'exit');
    assert.equal(protectiveOf(guardId()), 'guard');
    assert.equal(protectiveOf(exitId()), 'exit');
    assert.equal(protectiveOf(agentOperationId(100)), null);
    const p = week([
      fill('2026-11-09T10:00:00Z', { cloid: bracket, side: 'B', sz: 3, start: 0, oid: 1 }),
      fill('2026-11-09T11:00:00Z', { cloid: leg('01'), side: 'A', sz: 1, start: 3, pnl: 2, oid: 2 }), // its TP
      fill('2026-11-09T12:00:00Z', { cloid: leg('02'), side: 'A', sz: 1, start: 2, pnl: -1, oid: 3 }), // its SL
      fill('2026-11-09T12:00:01Z', { cloid: leg('02'), side: 'A', sz: 0.5, start: 1, pnl: -0.5, oid: 3 }), // the same SL, its second fill
      fill('2026-11-10T09:00:00Z', { cloid: guardId(), side: 'A', sz: 0.25, start: 0.5, pnl: -0.4, oid: 4 }), // the Guard, untagged
      fill('2026-11-10T10:00:00Z', { side: 'A', sz: 0.25, start: 0.25, pnl: -0.3, oid: 5, liquidation: true }), // the venue liquidates
    ]).passport;
    assert.deepEqual([p.stops, p.liquidations], [2, 1], 'one SL order however many fills, the Guard; the liquidation counted as one');
    assert.deepEqual([p.fills, p.closes], [6, 2]);
  });

  it('its deepest fall, fill by fill, from the week’s start; the top and the bottom with it', () => {
    const p = week([
      fill('2026-11-09T10:00:00Z', { cloid: tag, side: 'B', sz: 1, start: 0, fee: 0, oid: 1 }),
      fill('2026-11-09T11:00:00Z', { cloid: tag, side: 'A', sz: 1, start: 1, pnl: 10, fee: 0, oid: 2 }),
      fill('2026-11-09T12:00:00Z', { cloid: tag, side: 'B', sz: 1, start: 0, fee: 0, oid: 3 }),
      fill('2026-11-09T13:00:00Z', { cloid: tag, side: 'A', sz: 1, start: 1, pnl: -25, fee: 0, oid: 4 }),
      fill('2026-11-09T14:00:00Z', { cloid: tag, side: 'B', sz: 1, start: 0, fee: 0, oid: 5 }),
      fill('2026-11-09T15:00:00Z', { cloid: tag, side: 'A', sz: 1, start: 1, pnl: 5, fee: 0, oid: 6 }),
    ]).passport;
    assert.deepEqual([p.highMicro, p.lowMicro, p.drawdownMicro, p.netMicro], [10 * M, -15 * M, 25 * M, -10 * M]);
  });

  it('slippage: how far a taker order’s average walked past its best fill; a maker fill and an order without its id say none', () => {
    const p = week([
      fill('2026-11-09T10:00:00Z', { cloid: tag, side: 'B', sz: 1, px: 100, start: 0, oid: 7 }),
      fill('2026-11-09T10:00:00Z', { cloid: tag, side: 'B', sz: 1, px: 100.1, start: 1, oid: 7 }), // 5 bps on the average
      fill('2026-11-09T11:00:00Z', { cloid: tag, side: 'A', sz: 2, px: 101, start: 2, oid: 8 }), // one level: 0
      fill('2026-11-09T12:00:00Z', { cloid: tag, side: 'B', sz: 1, px: 99, start: 0, oid: 9, crossed: false }), // maker
      fill('2026-11-09T12:30:00Z', { cloid: tag, side: 'A', sz: 1, px: 99, start: 1, oid: null }),
    ]).passport;
    assert.deepEqual(p.slip, [[0, 1], [50, 1]]);
    assert.equal(medianOf(p.slip), 25, 'two orders: the mean of the middle two, in tenths of a bp');
    assert.equal(medianOf([[0, 3], [40, 1], [90, 1]]), 0);
    assert.equal(medianOf([]), null);
  });

  it('only inside a run of that agent, in the week: a position the agent opened before it is known, and what came after its run counts for nobody', () => {
    const p = week([
      fill('2026-11-08T10:00:00Z', { cloid: tag, side: 'B', sz: 1, start: 0, oid: 1 }), // in the run, before the week: placed, not counted
      fill('2026-11-10T10:00:00Z', { side: 'A', sz: 1, start: 1, pnl: 3, fee: 0.1, oid: 2 }), // its close, in the week
      fill('2026-11-16T10:00:00Z', { cloid: tag, side: 'B', sz: 1, start: 0, oid: 3 }), // after the week
    ]).passport;
    assert.deepEqual([p.fills, p.closes, p.netMicro], [1, 1, 2.9 * M]);
    const ended = agentLines({ week: WEEK, listings: [LISTING], runs: [{ ...RUN, until: at('2026-11-10T00:00:00Z') }], fills: [fill('2026-11-09T10:00:00Z', { cloid: tag, start: 0, oid: 1 }), fill('2026-11-11T10:00:00Z', { side: 'A', start: 1, pnl: 50, oid: 2 })], inFile: () => true })[0].passport;
    assert.deepEqual([ended.fills, ended.closes], [1, 0], 'its close after the run ended is not its');
  });

  it('the accounts at work, and the ones not read; nothing found is a week of zeros, said', () => {
    const lines = agentLines({ week: WEEK, listings: [LISTING], runs: [RUN, { ...RUN, account: B }], fills: [], inFile: () => true, unread: [B.toUpperCase().replace('0X', '0x')] });
    assert.deepEqual(lines[0].passport, { fills: 0, closes: 0, netMicro: 0, feesMicro: 0, fundingMicro: 0, highMicro: 0, lowMicro: 0, drawdownMicro: 0, stops: 0, liquidations: 0, slip: [], accounts: 2, unread: 1, firstAt: null, lastAt: null });
  });

  it('a fill read before the passport — no side, no position — counts as before: its own, whole', () => {
    const old = { user: A, at: at('2026-11-09T10:00:00Z'), coin: 'BTC', px: 100, sz: 1, cloid: tag, notionalMicro: 100 * M, feeMicro: 0.1 * M, builderFeeMicro: 0.02 * M, closedPnlMicro: 3 * M };
    const line = week([old, { ...old, at: at('2026-11-09T11:00:00Z'), cloid: null }]);
    assert.deepEqual([line.passport.fills, line.passport.netMicro, line.pnlMicro, line.feesMicro], [1, 2.9 * M, 2.9 * M, 0.02 * M]);
  });

  it('every week the job makes is one the site reads back; a passport that does not add up is not', () => {
    const line = week([fill('2026-11-09T10:00:00Z', { cloid: tag, start: 0, builder: 0.02 }), fill('2026-11-09T11:00:00Z', { side: 'A', start: 1, pnl: -2 })]);
    const statement = (agents) => ({ v: 1, kind: 'rxn.partners-statement', week: { label: '2026-W46', start: '2026-11-09', end: '2026-11-15' }, readAt: WEEK.toMs + 2 * DAY, complete: true, rules: { shareBps: 2500, months: 12, payoutMinMicro: 10 * M }, lines: [], standings: [], due: [], dueMicro: 0, voided: [], voidedBy: { self: 0, before: 0, linked: 0, ring: 0, unchecked: 0 }, bindings: 0, totals: [], stray: [], notes: [], agents });
    assert.ok(parseStatement(statement([line])));
    assert.equal(parseStatement(statement([{ ...line, passport: { ...line.passport, drawdownMicro: 0 } }])), null, 'a fall smaller than its top less its end');
    assert.equal(parseStatement(statement([{ ...line, passport: { ...line.passport, unread: 9 } }])), null);
    assert.equal(parseStatement(statement([{ ...line, passport: { ...line.passport, slip: [[5, 1], [5, 1]] } }])), null);
    // The made-up weeks of this machine are weeks the site would take.
    for (const w of fixtureWeeksOf({ RXN_AGENT_MARKET: 'fixtures' })) assert.ok(parseStatement({ ...statement(w.lines), week: { label: statement().week.label, start: '2026-11-09', end: '2026-11-15' } }), w.end);
  });
});

/** A statement's agent line, as `spanOf` reads it. */
const line = (agent, p, over = {}) => ({ agent, creator: C, shareBps: 3000, runs: 2, runners: 2, trades: p ? p.fills - p.closes : 0, volumeMicro: 0, feesMicro: 0, earnedMicro: 0, uncreditedMicro: 0, pnlMicro: 0, budgetMicro: 100 * M, ...(p ? { passport: p } : {}), ...over });
const pass = (over) => ({ fills: 6, closes: 2, netMicro: 0, feesMicro: M, fundingMicro: 0, highMicro: 0, lowMicro: 0, drawdownMicro: 0, stops: 0, liquidations: 0, slip: [], accounts: 2, unread: 0, firstAt: null, lastAt: null, ...over });

describe('the passport over the weeks: two spans, each with its days', () => {
  const weeks = [
    { start: '2026-10-05', end: '2026-10-11', lines: [line('x', pass({ netMicro: 5 * M, highMicro: 10 * M, lowMicro: -5 * M, drawdownMicro: 15 * M, stops: 1, slip: [[0, 2], [30, 1]] }))] },
    { start: '2026-10-12', end: '2026-10-18', lines: [line('x', pass({ netMicro: -18 * M, highMicro: 2 * M, lowMicro: -20 * M, drawdownMicro: 22 * M, liquidations: 1, fundingMicro: -M, slip: [[10, 1]], unread: 1 }))] },
  ];

  it('the deepest fall runs across weeks: from the first week’s top to the second’s bottom', () => {
    const s = spanOf(weeks, 'x', '2026-10-01');
    assert.equal(s.drawdownMicro, 25 * M, 'up to +10, then down to 5 - 20 = -15');
    assert.deepEqual([s.netMicro, s.fills, s.closes, s.stops, s.liquidations, s.fundingMicro, s.unread, s.accounts], [-13 * M, 12, 4, 1, 1, -M, 1, 4]);
    assert.equal(s.returnBps, -1_300, '-$13 on $100 at work: in its own days, never a year');
    assert.equal(s.drawdownBps, 2_500);
    assert.deepEqual([s.slipBps, s.slipOrders], [0.5, 4]);
    assert.deepEqual([s.from, s.through, s.weeks], ['2026-10-05', '2026-10-18', 2]);
  });

  it('from its publishing day at the earliest; no statement yet — no days; a week before the passport counts its own fills as one step', () => {
    assert.equal(spanOf(weeks, 'x', '2026-10-08').from, '2026-10-08');
    const none = spanOf(weeks, 'x', '2026-10-20');
    assert.deepEqual([none.from, none.through, none.weeks, none.slipBps, none.returnBps], [null, null, 0, null, null]);
    const older = spanOf([{ start: '2026-10-05', end: '2026-10-11', lines: [line('x', null, { trades: 4, pnlMicro: -7 * M })] }, ...weeks.slice(0, 1)], 'x', '2026-10-01');
    assert.deepEqual([older.older, older.olderThrough, older.fills, older.netMicro], [1, '2026-10-11', 10, -2 * M]);
    assert.equal(older.drawdownMicro, 15 * M, 'down 7, then up 17 and back 15');
  });

  it('how it was checked, plainly: nothing read — its creator’s words; read in part; read', () => {
    assert.equal(proofOf('trade', spanOf([], 'x', '2026-10-01')).level, 'stated');
    assert.equal(proofOf('research', spanOf(weeks, 'x', '2026-10-01')).level, 'stated', 'it places no orders: nothing to read');
    assert.equal(proofOf('trade', spanOf(weeks, 'x', '2026-10-01')).level, 'partial');
    assert.deepEqual(proofOf('trade', spanOf(weeks.slice(0, 1), 'x', '2026-10-01')), { level: 'read', accounts: 2, unread: 0, unreadWeeks: 0 });
    assert.equal(proofOf('trade', spanOf(weeks, 'x', '2026-10-01')).unreadWeeks, 1);
  });

  it('the page’s passport: the ranking’s span and all of it, runs in each, age, «New» until the floor, the tag to find its orders', () => {
    const many = Array.from({ length: 6 }, (_, i) => {
      const start = new Date(Date.parse('2026-09-07T00:00:00Z') + i * 7 * DAY).toISOString().slice(0, 10);
      const end = new Date(Date.parse(start) + 6 * DAY).toISOString().slice(0, 10);
      return { start, end, lines: i < 2 ? [line('basis-sniper', pass({ fills: 6, netMicro: -4 * M, lowMicro: -4 * M, drawdownMicro: 4 * M }))] : [] };
    });
    const listing = { ...LISTING, at: Date.parse('2026-09-08T09:00:00Z') };
    const runs = [
      { ...RUN, from: Date.parse('2026-09-08T10:00:00Z'), until: Date.parse('2026-09-15T10:00:00Z') },
      { ...RUN, from: Date.parse('2026-10-10T10:00:00Z'), until: Date.parse('2026-10-20T10:00:00Z') },
      { ...RUN, agent: 'other' },
    ];
    const p = passportOf({ listing, weeks: many, runs, now: Date.parse('2026-10-19T12:00:00Z') });
    assert.deepEqual([p.recent.from, p.recent.through, p.recent.fills], ['2026-09-21', '2026-10-18', 0], 'stopped of late: nothing in the ranking’s span');
    assert.deepEqual([p.all.from, p.all.through, p.all.fills, p.all.netMicro], ['2026-09-08', '2026-10-18', 12, -8 * M], 'its losses stay on the record');
    assert.deepEqual(p.runs, { recent: 1, all: 2, now: 1 });
    assert.equal(p.ageDays, 41);
    assert.equal(p.fresh, false, 'twelve fills once: never «New» again');
    assert.equal(p.tag, agentTagOf(100));
    assert.equal(agentTagOf(100), '0x72786e6100000064');
    assert.ok(agentOperationId(100).startsWith(p.tag));
    const research = passportOf({ listing: { ...listing, mode: 'research' }, weeks: [], runs: [], now: listing.at });
    assert.deepEqual([research.mode, research.proof.level, research.tag, research.fresh, research.recent.from], ['research', 'stated', null, true, null]);
  });
});

describe('nothing leaves the record; the ranking never shows only winners', () => {
  const l = (agent, trades, pnl) => ({ agent, creator: C, shareBps: 3000, runs: 1, runners: 1, trades, volumeMicro: 0, feesMicro: 0, earnedMicro: 0, uncreditedMicro: 0, pnlMicro: pnl * M, budgetMicro: 100 * M });
  const ends = ['2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25'];
  const weeks = ends.map((end, i) => ({ end, lines: [...(i < 2 ? [l('stopped', 8, -9)] : []), ...(i >= 2 ? [l('winner', 5, 4), l('loser', 5, -6)] : []), ...(i === 5 ? [l('fresh', 3, 30)] : [])] }));
  const records = recordsOf(weeks);

  it('a stopped agent keeps its record over every week kept, and is not «New» again', () => {
    const r = records.get('stopped');
    assert.deepEqual([r.ranked, r.trades, r.proven, r.allTrades, r.allPnlMicro, r.allReturnBps], [false, 0, true, 16, -18 * M, -1_800]);
  });

  it('losers rank beside winners, below them; then the record of the stopped; then the new by runs', () => {
    const order = rankOf(['fresh', 'stopped', 'loser', 'winner', 'house'].map((id, i) => ({ id, at: i })), records, new Map([['house', 3]])).map((x) => x.id);
    assert.deepEqual(order, ['winner', 'loser', 'stopped', 'house', 'fresh']);
    assert.equal(records.get('loser').returnBps, -2_400);
    assert.equal(records.get('fresh').ranked, false, `${AGENT.rankMinTrades} fills to rank, as before`);
  });

  it('the card’s number is the passport’s: after every fee and funding, the closes of its positions with it', () => {
    const r = recordsOf([{ end: '2026-10-11', lines: [{ ...l('x', 4, 1), passport: pass({ fills: 11, netMicro: -3 * M, lowMicro: -3 * M, drawdownMicro: 3 * M }) }] }]).get('x');
    assert.deepEqual([r.trades, r.pnlMicro, r.ranked], [11, -3 * M, true]);
  });
});

describe('modes and withdrawals', () => {
  it('a mode is the creator’s word; none — it trades, and its words sign the same digest as before modes', () => {
    assert.equal(draftOf(DRAFT).draft.mode, undefined);
    assert.equal(canonicalOf(draftOf(DRAFT).draft), JSON.stringify([DRAFT.id, DRAFT.name, DRAFT.pitch, DRAFT.strategy, DRAFT.markets, DRAFT.maxLeverage, DRAFT.lossUsd, DRAFT.days]));
    assert.equal(draftOf({ ...DRAFT, mode: 'trade' }).draft.mode, undefined);
    assert.equal(draftOf({ ...DRAFT, mode: 'research' }).draft.mode, 'research');
    assert.notEqual(digestOf(draftOf({ ...DRAFT, mode: 'practice' }).draft), digestOf(DRAFT));
    assert.deepEqual(draftOf({ ...DRAFT, mode: 'yolo' }).problem, { code: 'mode' });
    assert.equal(listingOf({ ...LISTING, withdrawnAt: LISTING.at + DAY }).withdrawnAt, LISTING.at + DAY);
    assert.equal(listingOf({ ...LISTING, withdrawnAt: 'soon' }).withdrawnAt, undefined);
  });

});

describe('the passport’s figures in every language', () => {
  it('PnL with its sign in front of the dollars, a day that does not break', async () => {
    const { getFormat } = await import('../../i18n/server.ts');
    const en = getFormat('en');
    assert.deepEqual([pnlOf(178.6 * M, en), pnlOf(-73.5 * M, en), pnlOf(0, en), pnlOf(4 * 1e3, en), pnlOf(1_284.4 * M, en)], ['+$178.60', '-$73.50', '$0', '$0', '+$1,284']);
    for (const lang of ['uk', 'ru', 'es', 'pt', 'tr', 'zh', 'ko', 'ja', 'vi', 'id', 'fr']) {
      const f = getFormat(lang);
      assert.match(pnlOf(178.6 * M, f), /^\+\$/, lang);
      assert.match(pnlOf(-73.5 * M, f), /^[-−]\$/, lang);
      const day = dayOf('2026-09-25', f);
      assert.doesNotMatch(day, / /, lang);
      // No place to break inside it: a space is a non-breaking one, and a script without spaces is joined.
      assert.ok(day.includes('\u00a0') || [...day].every((ch, i, all) => i % 2 === 1 ? ch === '\u2060' : ch !== '\u2060') || day.length === 1, `${lang}: ${JSON.stringify(day)}`);
    }
  });
});
