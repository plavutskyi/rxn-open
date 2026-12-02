import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ARENA, ARENA_FIRST, seasonAt } from '../../engine/arena.ts';
import { readFileSync } from 'node:fs';
import { arenaBoard, emptyAccount, foldAccount, matchedFarm, mergeMatched, thinParts } from './arena.ts';
import { ARENA_PATH } from './arena-path.ts';
import { accountSpans, ARENA_READ, arenaSnapshot, farmCandidates, farmDay, marksOf, memoryArenaCache, readAccount, readTo, refreshArena } from './arena-read.ts';
import { arenaBand, arenaFirstOf, arenaSeasonOf, rxnWalletsOf } from './view.ts';
import { arenaPageOf } from './arena-page.ts';
import { SEASON as SEASON_POINTS } from '../points/view.ts';
import en from '../../i18n/messages/en/index.ts';
import { HOUSE, HOUSE_BOARD, housePlanned, houseOf, OFF_PLAN } from './house.ts';
import { houseShelf } from './http.ts';
import { draftOf, listingOf, SITE_PAGES_UNDER_AGENTS } from './listing.ts';
import { AGENT } from './rules.ts';
import { memoryAgentStore } from './store.ts';
import { browserMessages } from '../../i18n/messages/index.ts';
import { agentExitId, agentOperationId } from './tag.ts';

const M = 1_000_000;
const DAY = 86_400_000;
const at = (iso) => Date.parse(iso);
const NOW = at('2026-11-07T12:00:00Z');
const SEASON = seasonAt(NOW);
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);
const D = '0x' + 'd'.repeat(40);

const creator = (id, n, over = {}) => ({ id, n, name: id, pitch: 'An agent that trades a little.', strategy: 'Every hour read the market and trade it with a stop on the exchange.', markets: ['BTC'], maxLeverage: 3, lossUsd: 50, days: 7, creator: C, at: at('2026-10-01T00:00:00Z'), ...over });
const SNIPER = creator('basis-sniper', 100);
const PAPER = creator('range-grid', 101, { mode: 'practice' });
const SCOUT = creator('vol-scout', 102, { mode: 'research' });
const LISTINGS = [...HOUSE, SNIPER, PAPER, SCOUT];
const TRADING = LISTINGS.filter((l) => !l.mode);
const tag = agentOperationId(100);
const stopLeg = `${agentExitId(100).slice(0, 32)}01`;

/** A fill as the ledger reads it, in dollars. */
const fill = (user, iso, cloid, { side = 'B', sz = 0.001, px = 100_000, start = 0, fee = 0.05, pnl = 0, oid = 1, coin = 'BTC' } = {}) => ({
  user,
  at: at(iso),
  coin,
  px,
  sz,
  cloid,
  notionalMicro: Math.round(px * sz * M),
  feeMicro: Math.round(fee * M),
  builderFeeMicro: 0,
  closedPnlMicro: Math.round(pnl * M),
  oid,
  side,
  startPosition: start,
  crossed: true,
});
const run = (agent, account, from, until, lossUsd = 50) => ({ agent, account, lossUsd, from: at(from), until: at(until) });

/** Folds each account's fills (and funding) as the reader does, and makes the board. */
function board({ runs, fills, funding = [], unread = [], marks = {}, flagged, linked, listings = LISTINGS, paper, rxnWallets, thin }) {
  const accounts = [...new Set(runs.map((r) => r.account))];
  const states = accounts.map((a) =>
    foldAccount(emptyAccount(a, SEASON.n, SEASON.from - 30 * DAY), {
      season: SEASON,
      listings: listings.filter((l) => !l.mode),
      runs,
      fills: fills.filter((f) => f.user === a).sort((x, y) => x.at - y.at),
      funding: funding.filter((f) => f.user === a),
    }),
  );
  return { states, ...arenaBoard({ season: SEASON, listings, runs, states, unread, marks, flagged, linked, paper, rxnWallets, thin }) };
}
const row = (b, agent) => b.live.find((r) => r.agent === agent);

describe('the arena’s board', () => {
  it('a shared account: the person’s 1 BTC from $50 000 is never the agent’s profit — its 0.1 from $100 000 is', () => {
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const fills = [
      fill(A, '2026-10-20T10:00:00Z', null, { sz: 1, px: 50_000, start: 0, fee: 0, oid: 1 }), // the person's own
      fill(A, '2026-11-04T10:00:00Z', tag, { sz: 0.1, px: 100_000, start: 1, fee: 4.5, oid: 2 }),
      fill(A, '2026-11-05T10:00:00Z', tag, { side: 'A', sz: 1.1, px: 101_000, start: 1.1, fee: 50, pnl: 51_100, oid: 3 }),
    ];
    const r = row(board({ runs, fills }), 'basis-sniper');
    // Its 0.1 gained $100; it paid its two orders' fees whole ($54.50): never Hyperliquid's $51 100.
    assert.equal(r.netMicro, Math.round((100 - 4.5 - 50) * M));
    assert.equal(r.orders, 2);
  });

  it('what it still holds counts at the price now; with no price it is «partial»; the close after its run counts', () => {
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-05T00:00:00Z')];
    const open = [fill(A, '2026-11-04T10:00:00Z', tag, { sz: 0.01, px: 100_000, start: 0, fee: 0, oid: 1 })];
    const marked = row(board({ runs, fills: open, marks: { BTC: 90_000 } }), 'basis-sniper');
    assert.deepEqual([marked.openMicro, marked.netMicro], [-100 * M, -100 * M], 'an open loss of $100 is in the table');
    const blind = row(board({ runs, fills: open }), 'basis-sniper');
    assert.deepEqual([blind.unvalued, blind.proof], [1, 'partial']);
    // The run ended on the 5th; the stop on the 6th closes what the run opened: it counts, and nothing is open.
    const closed = row(board({ runs, fills: [...open, fill(A, '2026-11-06T10:00:00Z', null, { side: 'A', sz: 0.01, px: 95_000, start: 0.01, fee: 0.4, oid: 2 })], marks: { BTC: 90_000 } }), 'basis-sniper');
    assert.deepEqual([closed.openMicro, closed.netMicro, closed.closes], [0, Math.round((-50 - 0.4) * M), 1]);
  });

  it('what is open on a market the thin rule flagged for the account is never valued — «partial», whatever its mark', () => {
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const open = [fill(A, '2026-11-04T10:00:00Z', tag, { coin: 'xyz:TINY', sz: 100, px: 1, start: 0, fee: 0, oid: 1 }), fill(A, '2026-11-05T10:00:00Z', tag, { sz: 0.01, px: 100_000, start: 0, fee: 0, oid: 2 })];
    const valued = row(board({ runs, fills: open, marks: { 'xyz:TINY': 3, BTC: 100_000 } }), 'basis-sniper');
    assert.deepEqual([valued.openMicro, valued.unvalued], [200 * M, 0], 'a thin book’s own price: +$200');
    const kept = row(board({ runs, fills: open, marks: { 'xyz:TINY': 3, BTC: 100_000 }, thin: new Set([`2026-11-04|${A}|xyz:TINY`]) }), 'basis-sniper');
    assert.deepEqual([kept.openMicro, kept.unvalued, kept.proof], [0, 1, 'partial'], 'flagged thin: not a figure, «partial»; BTC still valued');
  });

  it('a thin hour taken back takes its top and bottom with it: the rest’s drawdown, neither hidden nor made of the thin gain', () => {
    // At 11:00 a BTC long opens; at 12:01–12:05 a thin market gains $60; at 12:10 the BTC long closes $50 down.
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const btc = [fill(A, '2026-11-04T11:00:00Z', tag, { sz: 0.01, px: 100_000, fee: 0, oid: 1 }), fill(A, '2026-11-04T12:10:00Z', tag, { side: 'A', sz: 0.01, px: 95_000, start: 0.01, fee: 0, oid: 3 })];
    const tiny = [fill(A, '2026-11-04T12:01:00Z', tag, { coin: 'xyz:TINY', sz: 60, px: 1, fee: 0, oid: 2 }), fill(A, '2026-11-04T12:05:00Z', tag, { coin: 'xyz:TINY', side: 'A', sz: 60, px: 2, start: 60, fee: 0, oid: 4 })];
    const fills = [...btc, ...tiny].sort((x, y) => x.at - y.at);
    const alone = row(board({ runs, fills: btc }), 'basis-sniper');
    assert.deepEqual([alone.netMicro, alone.drawdownMicro], [-50 * M, 50 * M]);
    const taken = row(board({ runs, fills, thin: new Set([`2026-11-04|${A}|xyz:TINY`]) }), 'basis-sniper');
    assert.deepEqual([taken.netMicro, taken.drawdownMicro], [alone.netMicro, alone.drawdownMicro], 'as if the thin fills never were');
    // An hour kept before markets had their tops and bottoms keeps its own: never a drawdown made smaller.
    const b = board({ runs, fills });
    const old = { ...b.states[0], byCoin: Object.fromEntries(Object.entries(b.states[0].byCoin).map(([agent, m]) => [agent, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.slice(0, 5)]))])) };
    const kept = arenaBoard({ season: SEASON, listings: LISTINGS, runs, states: [old], unread: [], thin: new Set([`2026-11-04|${A}|xyz:TINY`]) });
    assert.ok(row(kept, 'basis-sniper').drawdownMicro >= alone.drawdownMicro);
  });

  it('a thin day’s funding on the market goes back with its fills', () => {
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const fills = [fill(A, '2026-11-04T10:30:00Z', tag, { coin: 'xyz:TINY', sz: 10, px: 1, fee: 0, oid: 1 }), fill(A, '2026-11-04T14:30:00Z', tag, { coin: 'xyz:TINY', side: 'A', sz: 10, px: 1, start: 10, fee: 0, oid: 2 })];
    const funding = [11, 12, 13, 14].map((h) => ({ user: A, at: at(`2026-11-04T${h}:00:00Z`), coin: 'xyz:TINY', usdcMicro: 2 * M, szi: 10 }));
    const paid = row(board({ runs, fills, funding }), 'basis-sniper');
    assert.equal(paid.fundingMicro, 8 * M);
    const taken = row(board({ runs, fills, funding, thin: new Set([`2026-11-04|${A}|xyz:TINY`]) }), 'basis-sniper');
    assert.deepEqual([taken.netMicro, taken.fundingMicro, taken.orders], [0, 0, 0]);
  });

  it('the creator’s own accounts, the ones the rules against farming flag, and the ones linked to the creator are left out', () => {
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('basis-sniper', B, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('basis-sniper', C, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('basis-sniper', D, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const win = (u, oid) => [fill(u, '2026-11-04T10:00:00Z', tag, { oid, fee: 0 }), fill(u, '2026-11-04T11:00:00Z', tag, { side: 'A', start: 0.001, px: 110_000, fee: 0, oid: oid + 1 })];
    const fills = [...win(A, 1), ...win(B, 10), ...win(C, 20), ...win(D, 30)];
    const r = row(board({ runs, fills, flagged: new Set([B]), linked: new Map([[D, C], [C, C]]) }), 'basis-sniper');
    assert.deepEqual([r.accounts, r.left, r.runners], [1, 3, 1], 'C is its creator, B was flagged, D is linked to C');
    assert.equal(r.netMicro, 10 * M);
  });

  it('ranked only from enough orders — not fills — by enough accounts on a budget worth the name, and never over its exposure', () => {
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('basis-sniper', B, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    // One order in twelve fills on each account.
    const chunks = (u) => [...Array(12)].map((_, i) => fill(u, `2026-11-04T10:00:${String(i).padStart(2, '0')}Z`, tag, { sz: 0.0001, start: i * 0.0001, fee: 0, oid: 7 }));
    const few = row(board({ runs, fills: [...chunks(A), ...chunks(B)] }), 'basis-sniper');
    assert.deepEqual([few.fills, few.orders, few.standing, few.why], [24, 2, 'new', 'orders']);
    // Ten orders a side, on one account only.
    const many = (u, base) => [...Array(10)].flatMap((_, i) => [fill(u, `2026-11-04T1${i}:00:00Z`, tag, { oid: base + 2 * i, fee: 0 }), fill(u, `2026-11-04T1${i}:30:00Z`, tag, { side: 'A', start: 0.001, fee: 0, oid: base + 2 * i + 1 })]);
    const alone = row(board({ runs: runs.slice(0, 1), fills: many(A, 100) }), 'basis-sniper');
    assert.deepEqual([alone.orders, alone.why], [20, 'runners']);
    const two = row(board({ runs, fills: [...many(A, 100), ...many(B, 300)] }), 'basis-sniper');
    assert.deepEqual([two.standing, two.why], ['ranked', null]);
    const tiny = row(board({ runs: runs.map((r) => ({ ...r, lossUsd: 10 })), fills: [...many(A, 100), ...many(B, 300)] }), 'basis-sniper');
    assert.equal(tiny.why, 'budget');
    // A run of $50 that held $1 000 of BTC — 20× its budget — is shown, not ranked.
    const big = row(board({ runs, fills: [...many(A, 100), ...many(B, 300), fill(A, '2026-11-06T10:00:00Z', tag, { sz: 0.01, oid: 900, fee: 0 })], marks: { BTC: 100_000 } }), 'basis-sniper');
    assert.deepEqual([big.standing, big.why, Math.round(big.exposure)], ['over', 'exposure', 20]);
  });

  it('Live keeps agents that trade, withdrawn ones only while they ran; Practice the ones that practise, with no result without RXN’s paper', () => {
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('range-grid', B, '2026-11-04T00:00:00Z', '2026-11-10T00:00:00Z')];
    const b = board({ runs, fills: [fill(B, '2026-11-05T12:00:00Z', agentOperationId(101), { oid: 22 })], listings: [...housePlanned(at('2026-11-07T00:00:00Z')), SNIPER, PAPER, SCOUT] });
    const ids = b.live.map((r) => r.agent);
    assert.ok(ids.includes('basis-sniper') && ids.includes('trend-rider'));
    for (const id of OFF_PLAN) assert.ok(!ids.includes(id), `${id}: withdrawn and idle`);
    assert.ok(!ids.includes('range-grid') && !ids.includes('vol-scout'));
    // The Demo league's own agents practise too — their record is the league's replay, never a paper one here.
    assert.deepEqual(b.practice.map((r) => [r.agent, r.proof, r.fills]).sort(), [['breakout-scout', 'none', 0], ['range-grid', 'none', 0], ['range-keeper', 'none', 0], ['steady-stack', 'none', 0]]);
    const paper = new Map([['range-grid', [{ day: '2026-11-05', fills: 30, closes: 10, orders: 30, netMicro: 900 * M, feesMicro: 0, fundingMicro: 0, highMicro: 900 * M, lowMicro: 0, drawdownMicro: 0, budgetMicro: 100 * M, stops: 0, liquidations: 0 }]]]);
    const withPaper = board({ runs, fills: [], paper });
    assert.equal(withPaper.practice[0].place, 1);
    assert.deepEqual(withPaper.live, board({ runs, fills: [] }).live, 'a paper record changes nothing in Live');
  });

  it('an account not read whole is «partial»: unread, or a first fill standing on a position no read fill explains while a run began earlier', () => {
    const runs = [run('basis-sniper', A, '2026-09-20T00:00:00Z', '2026-11-10T00:00:00Z')];
    const r = row(board({ runs, fills: [fill(A, '2026-11-04T10:00:00Z', tag, { start: 0.5, oid: 1 })], marks: { BTC: 100_000 } }), 'basis-sniper');
    assert.equal(r.proof, 'partial');
    const read = row(board({ runs: [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')], fills: [fill(A, '2026-11-04T10:00:00Z', tag, { start: 0.5, oid: 1 })], marks: { BTC: 100_000 } }), 'basis-sniper');
    assert.equal(read.proof, 'read', 'a position from before any run is the person’s own');
    assert.equal(row(board({ runs: [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')], fills: [], unread: [A] }), 'basis-sniper').proof, 'partial');
  });

  it('an agent’s order that closes more than its part where the account was never seen flat is «partial» — past the 10 000 fills served, the part it closes may be its own', () => {
    // The run began after the read did (no older run), yet the first fill on BTC stands on 0.5 nobody saw opened: the
    // agent's sell of 0.5 closes it. Its own earlier buys may be the ones Hyperliquid no longer serves.
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const unknown = [fill(A, '2026-11-04T10:00:00Z', tag, { side: 'A', sz: 0.5, start: 0.5, pnl: -2_000, oid: 1 })];
    const b = board({ runs, fills: unknown });
    assert.equal(b.states[0].cut, true);
    assert.equal(row(b, 'basis-sniper').proof, 'partial');
    // The same order where the read saw the account from flat — the person's own buy, read but not the agent's — is read whole.
    const person = fill(A, '2026-11-03T09:00:00Z', null, { sz: 0.5, start: 0, oid: 2, coin: 'BTC' });
    const seen = foldAccount(emptyAccount(A, SEASON.n, SEASON.from - 30 * DAY), { season: SEASON, listings: TRADING, runs, fills: unknown, funding: [], all: [person, ...unknown] });
    assert.equal(seen.cut, false, 'the person’s part, seen opened from zero');
    // And an agent's order adding to an unexplained position, or closing within its own part, cuts nothing.
    const adds = board({ runs, fills: [fill(A, '2026-11-04T10:00:00Z', tag, { sz: 0.1, start: 0.5, oid: 3 })] });
    assert.equal(adds.states[0].cut, false);
  });

  it('RXN’s own wallets are in no table: the house agents’ runs on them, and a creator’s agent RXN ran, are left out — with the wallets linked to them', () => {
    const rxn = rxnWalletsOf('0x4480dcf81d177a4295b4ff32393ebeda35bb02e2', { RXN_OWN_WALLETS: ` ${B.toUpperCase().replace('0X', '0x')}, not-an-address ` });
    assert.deepEqual([...rxn].sort(), ['0x4480dcf81d177a4295b4ff32393ebeda35bb02e2', B].sort());
    const house = HOUSE.find((l) => !l.mode).id;
    const houseTag = agentOperationId(HOUSE.find((l) => l.id === house).n);
    const runs = [run(house, A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run(house, B, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run(house, D, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('basis-sniper', B, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const win = (u, cloid, oid) => [fill(u, '2026-11-04T10:00:00Z', cloid, { oid, fee: 0 }), fill(u, '2026-11-04T11:00:00Z', cloid, { side: 'A', start: 0.001, px: 110_000, fee: 0, oid: oid + 1 })];
    const fills = [...win(A, houseTag, 1), ...win(B, houseTag, 10), ...win(D, houseTag, 30)];
    const without = board({ runs, fills });
    assert.equal(row(without, house).accounts, 3, 'without RXN’s wallets named, as before');
    const b = board({ runs, fills, rxnWallets: rxn, linked: new Map([[D, B], [B, B]]) });
    assert.deepEqual([row(b, house).accounts, row(b, house).left], [1, 2], 'B is RXN’s, D is linked to it');
    assert.deepEqual([row(b, 'basis-sniper').accounts, row(b, 'basis-sniper').left], [0, 1], 'RXN judges no creator’s agent by its own runs');
  });

  it('the feed: each order, the stop as a stop, the hand close as a close — no account named; the folded state keeps no fill', () => {
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const fills = [
      fill(A, '2026-11-03T10:00:00Z', tag, { oid: 10 }),
      fill(A, '2026-11-04T10:00:00Z', stopLeg, { side: 'A', start: 0.001, px: 97_000, oid: 11 }),
      fill(A, '2026-11-05T10:00:00Z', tag, { side: 'A', start: 0, oid: 12 }),
      fill(A, '2026-11-05T11:00:00Z', null, { side: 'B', start: -0.001, px: 98_000, oid: 13 }),
    ];
    const b = board({ runs, fills });
    assert.deepEqual(b.feed.map((e) => [e.action, e.long]), [['close', false], ['open', false], ['stop', true], ['open', true]]);
    assert.ok(!JSON.stringify(b.feed).includes(A.slice(2, 12)));
    assert.equal(row(b, 'basis-sniper').stops, 1);
    const kept = JSON.stringify(b.states[0]);
    assert.ok(!('fills' in b.states[0]), 'totals, never the fills');
    assert.ok(kept.length < 6_000, `a small state: ${kept.length} bytes`);
  });

  it('the arena’s floor of orders is the market’s number', () => {
    assert.equal(ARENA.minOrders, AGENT.rankMinTrades);
  });
});

describe('the house agents to the house plan — only with the arena', () => {
  it('without the arena the shelf and the front page are as they were; with it, Trend Rider at 3× and the three off the plan withdrawn from the moment kept', async () => {
    assert.equal(houseOf(false, 1), HOUSE);
    assert.equal(HOUSE.find((l) => l.id === 'trend-rider').maxLeverage, 5, 'main’s shelf, untouched');
    assert.ok(HOUSE.every((l) => l.withdrawnAt === undefined));
    assert.deepEqual(HOUSE_BOARD.map((a) => a.id), HOUSE.map((l) => l.id), 'this test’s build has no arena: the front page as it was');
    const planned = housePlanned(at('2026-11-20T08:00:00Z'));
    const trend = planned.find((l) => l.id === 'trend-rider');
    assert.deepEqual([trend.maxLeverage, trend.plan, trend.withdrawnAt], [3, true, undefined]);
    for (const id of OFF_PLAN) assert.equal(planned.find((l) => l.id === id).withdrawnAt, at('2026-11-20T08:00:00Z'));
    const store = memoryAgentStore();
    assert.equal(await houseShelf(store, false), HOUSE);
    const first = (await houseShelf(store, true, 1_000)).find((l) => l.id === 'weekend-index').withdrawnAt;
    const again = (await houseShelf(store, true, 9_000_000_000_000)).find((l) => l.id === 'weekend-index').withdrawnAt;
    assert.equal(first, again, 'the moment is kept once, the first time');
  });
});

describe('the arena’s words', () => {
  it('stay on the server: the page is written whole there, nothing of them rides to the browser', () => {
    for (const trading of [true, false]) assert.deepEqual(Object.keys(browserMessages('uk', trading).arena), []);
  });
});

describe('the arena’s address', () => {
  it('is never published, and an agent published there before stays readable', () => {
    assert.equal(ARENA_PATH, '/agents/arena');
    assert.ok(SITE_PAGES_UNDER_AGENTS.has(ARENA_PATH.split('/').pop()));
    assert.deepEqual(draftOf({ ...creator('arena', 1), n: undefined }).problem, { code: 'address' });
    assert.equal(listingOf({ ...creator('arena', 140), creator: C })?.id, 'arena', 'its record stays');
  });
});

describe('reading the arena', () => {
  /** Hyperliquid's info for the test: every account has `perHour` fills an hour of agent 100; each call written down. */
  const venue = (calls, perHour = 1) => async (body) => {
    calls.push(body);
    if (body.type === 'metaAndAssetCtxs') return [{ universe: [{ name: 'BTC' }] }, [{ markPx: '100000' }]];
    if (body.type === 'userFunding') {
      const out = [];
      for (let t = Math.ceil(body.startTime / 3_600_000) * 3_600_000; t <= body.endTime && out.length < 500; t += 3_600_000) out.push({ time: t, delta: { type: 'funding', coin: 'BTC', usdc: '-0.01', szi: '0.001' } });
      body.answered = out.length;
      return out;
    }
    if (body.type !== 'userFillsByTime') return [];
    const out = [];
    const step = 3_600_000 / perHour;
    let i = Math.ceil(body.startTime / step);
    for (let t = i * step; t <= body.endTime && out.length < 2_000; t += step, i += 1) {
      const opening = i % 2 === 0;
      out.push({ coin: 'BTC', px: '100000', sz: '0.001', time: t, fee: '0.05', closedPnl: '0', oid: t, tid: t, side: opening ? 'B' : 'A', startPosition: opening ? '0' : '0.001', crossed: true, cloid: agentOperationId(100) });
    }
    body.answered = out.length;
    return out;
  };
  const RUN = run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z');
  const fold = { season: SEASON, listings: TRADING, runs: [RUN] };
  const free = async () => true;

  it('one account, read on from where it stopped: nothing twice, folded at once', async () => {
    const calls = [];
    const from = at('2026-11-03T00:00:00Z');
    const first = await readAccount(venue(calls), emptyAccount(A, 1, from), at('2026-11-05T00:00:00Z'), free, Infinity, () => NOW, fold);
    assert.equal(first.readAt, NOW);
    const hours = (s) => s.hours['basis-sniper'].reduce((n, h) => n + h.fills, 0);
    assert.equal(hours(first), 48);
    const next = await readAccount(venue(calls), first, at('2026-11-06T00:00:00Z'), free, Infinity, () => NOW + 1, fold);
    assert.equal(hours(next), 72, 'the next day only');
    assert.equal(calls.at(-2).startTime, at('2026-11-05T00:00:00Z'), 'from where it stopped');
    const none = await readAccount(venue([]), next, at('2026-11-07T00:00:00Z'), async () => false, Infinity, () => NOW + 2, fold);
    assert.deepEqual([hours(none), none.readAt], [72, NOW + 1], 'the minute spent: nothing read, the account as it was');
  });

  it('pages of 2 000 within one read: the fill on a page’s edge once, the last moment read again next time', async () => {
    const calls = [];
    const from = at('2026-11-03T00:00:00Z');
    const read = await readAccount(venue(calls, 120), emptyAccount(A, 1, from), at('2026-11-04T00:00:00Z'), free, Infinity, () => NOW, fold);
    assert.equal(read.hours['basis-sniper'].reduce((n, h) => n + h.fills, 0), 2_880);
    assert.equal(calls.filter((c) => c.type === 'userFillsByTime').length, 2);
  });

  it('one weight a minute for every read: a refresh stops where the minute is spent, the next goes on with the accounts read longest ago', async () => {
    const cache = memoryArenaCache(() => NOW);
    const calls = [];
    const runs = [...Array(30)].map((_, i) => run('basis-sniper', `0x${(i + 1).toString(16).padStart(40, '0')}`, '2026-11-06T00:00:00Z', '2026-11-13T00:00:00Z'));
    const deps = { cache, info: venue(calls), now: () => NOW, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => runs };
    const one = await refreshArena(deps, SEASON, 60_000);
    const weight = calls.reduce((s, c) => s + 20 + Math.floor((c.answered ?? 0) / 20), 0);
    assert.ok(weight <= ARENA_READ.perMinute + 120, `about one minute’s weight: ${weight}`);
    assert.ok(one.unread > 0 && one.unread < 30);
    assert.equal(await cache.spend(ARENA_READ.markShare + 20, ARENA_READ.perMinute, NOW), false, 'this minute is spent for every other read too, but for what is kept for the marks');
    // A minute later the next refresh reads the ones not read.
    const deps2 = { ...deps, now: () => NOW + 61_000 };
    const kept = await cache.getMany(runs.map((r) => `s1@2026-11-02:acct:${r.account}`));
    const done = new Set(kept.filter((k) => k?.readAt).map((k) => k.account));
    calls.length = 0;
    const two = await refreshArena(deps2, SEASON, 60_000);
    assert.ok(calls.filter((c) => c.user).every((c) => !done.has(c.user)), 'the ones not read first');
    assert.ok(two.unread < one.unread);
  });

  it('only the lock’s holder reads and writes; a failed read of the runs or the cache leaves the board kept as it was', async () => {
    let now = NOW;
    const cache = memoryArenaCache(() => now);
    const calls = [];
    const deps = { cache, info: venue(calls), now: () => now, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => [RUN] };
    const first = await arenaSnapshot(deps, () => {});
    assert.equal(first.snapshot.unread, 0);
    // Another refresh holds the lock: nothing read, nothing written.
    now += ARENA_READ.everyMs + 1;
    const token = await cache.lock(ARENA_READ.lockMs);
    calls.length = 0;
    const blocked = await refreshArena(deps, SEASON, 60_000);
    assert.equal(calls.length, 0);
    assert.equal((await cache.getMany(['s1@2026-11-02:board']))[0].at, first.snapshot.at, 'the board was not written');
    void blocked;
    await cache.unlock(token);
    // The store's runs do not answer: the refresh fails, the kept board stays and is what the page shows.
    const broken = { ...deps, runs: async () => Promise.reject(new Error('store down')) };
    await assert.rejects(refreshArena(broken, SEASON, 60_000));
    const tasks = [];
    const shown = await arenaSnapshot(broken, (t) => tasks.push(t));
    assert.equal(shown.snapshot.at, first.snapshot.at);
    await tasks[0]();
    assert.equal((await cache.getMany(['s1@2026-11-02:board']))[0].at, first.snapshot.at, 'still as it was');
    // The cache does not answer: no board is made from nothing, none written.
    const deaf = { ...deps, cache: { ...cache, getMany: async () => Promise.reject(new Error('redis down')) } };
    await assert.rejects(refreshArena(deaf, SEASON, 60_000));
    assert.equal((await arenaSnapshot(deaf, () => {})).snapshot, null);
  });

  it('a day of the rules against farming: a run account that traded back and forth with a narrow wallet is flagged, and the two linked — a wallet it met once is never read', async () => {
    const day = '2026-11-04';
    const E = '0x' + 'e'.repeat(40);
    const rows = ['time,user,coin,side,px,sz,counterparty,builder_fee'];
    for (let i = 0; i < 4; i += 1) rows.push(`2026-11-04T10:0${i}:00,${A},SOL,${i % 2 ? 'Ask' : 'Bid'},150,1,${D},0.03`);
    rows.push(`2026-11-04T11:00:00,${B},BTC,Bid,100000,0.001,${E},0.02`);
    const calls = [];
    const info = async (body) => {
      calls.push(body);
      if (body.type === 'userFillsByTime') return [...Array(body.user === D ? 6 : 900)].map(() => ({}));
      return [];
    };
    const result = await farmDay(day, rows.join('\n'), info, async () => true, new Map(), new Set([A, B]));
    assert.deepEqual(result.day.flagged, [A]);
    assert.deepEqual(result.day.links, [[A, D]]);
    assert.ok(result.day.seen[A] > 0);
    assert.deepEqual(calls.map((c) => c.user), [D], 'the market maker B met once decides nothing: not read');
    assert.deepEqual(result.day.volumes, { [`${day}|${A}|SOL`]: 600 * M, [`${day}|${B}|BTC`]: 100 * M }, 'what the file saw of the run accounts, for the thin rule');
    const spent = await farmDay(day, rows.join('\n'), info, async () => false, new Map(), new Set([A]));
    assert.deepEqual([spent.day, spent.counts], [null, {}], 'the minute spent: the day is read again later');
  });

  it('the farm check never stops the arena: accounts first, only the candidates read, each count kept — the day goes on where the minute stopped it', async () => {
    let now = at('2026-11-05T12:00:00Z');
    const cache = memoryArenaCache(() => now);
    const day = '2026-11-04';
    // Five wallets RXN saw trade at nine, each met by A at ten: candidates of the ring rule, each with 2 000 fills a day
    // (120 weight a read). A market maker A met as well, never seen through RXN: not a candidate.
    const ringers = [...Array(5)].map((_, i) => `0x${(i + 1).toString(16).repeat(40).slice(0, 40)}`);
    const MAKER = '0x' + '9'.repeat(40);
    const rows = ['time,user,coin,side,px,sz,counterparty,builder_fee'];
    for (const w of ringers) rows.push(`2026-11-04T09:00:00,${w},BTC,Bid,100000,0.001,${'0x' + '0'.repeat(40)},0.02`);
    for (const w of ringers) rows.push(`2026-11-04T10:00:00,${A},BTC,Bid,100000,0.001,${w},0.02`);
    rows.push(`2026-11-04T10:30:00,${A},BTC,Ask,100000,0.001,${MAKER},0.02`);
    const calls = [];
    const info = async (body) => {
      calls.push(body);
      if (body.type === 'metaAndAssetCtxs') return [{ universe: [{ name: 'BTC' }] }, [{ markPx: '100000' }]];
      if (body.type === 'userFillsByTime' && body.user !== A) {
        body.answered = 2_000;
        return [...Array(2_000)].map(() => ({}));
      }
      body.answered = 0;
      return [];
    };
    const deps = { cache, info, now: () => now, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')], file: async (d) => (d === day ? rows.join('\n') : null), firstDay: day };
    await refreshArena(deps, SEASON, 60_000);
    const first = calls.map((c) => c.user ?? c.type);
    assert.equal(first.find((u) => u !== 'metaAndAssetCtxs'), A, 'the accounts first');
    assert.ok(first.lastIndexOf(A) < first.findIndex((u) => ringers.includes(u)), 'the farm check after every account');
    assert.ok(!first.includes(MAKER), 'a wallet met once is never read');
    const kept = (await cache.getMany([`farm:${day}:counts`]))[0];
    assert.ok(kept && Object.keys(kept).length >= 1 && Object.keys(kept).length < 5, `the minute stopped the day; what it read is kept: ${JSON.stringify(kept && Object.keys(kept).length)}`);
    // A minute later, the day goes on: none read twice, and it is done.
    now += 61_000;
    calls.length = 0;
    await refreshArena(deps, SEASON, 60_000);
    const second = calls.map((c) => c.user).filter((u) => ringers.includes(u));
    assert.ok(second.every((u) => !(u in kept)), 'none read twice');
    for (let i = 0; i < 3 && !(await cache.getMany([`farm:${day}`]))[0]; i += 1) {
      now += 61_000;
      await refreshArena(deps, SEASON, 60_000);
    }
    const done = (await cache.getMany([`farm:${day}`]))[0];
    assert.ok(done, 'the day is done');
    assert.deepEqual(done.flagged, [], 'each RXN wallet A met has 2 000 fills that day: broad, no ring');
  });

  it('accounts that would spend every minute still leave the farm check its share: the day and the candles go on', async () => {
    const cache = memoryArenaCache(() => NOW);
    const calls = [];
    const W = '0x' + 'f'.repeat(40);
    const runs = [...Array(30)].map((_, i) => run('basis-sniper', `0x${(i + 1).toString(16).padStart(40, '0')}`, '2026-11-05T00:00:00Z', '2026-11-13T00:00:00Z'));
    const day = '2026-11-05';
    const rows = ['time,user,coin,side,px,sz,counterparty,builder_fee', `2026-11-05T09:00:00,${W},BTC,Bid,100000,0.001,${'0x' + '0'.repeat(40)},0.02`, `2026-11-05T10:00:00,${runs[0].account},BTC,Bid,100000,0.001,${W},0.02`];
    const deps = { cache, info: venue(calls), now: () => NOW, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => runs, file: async (d) => (d === day ? rows.join('\n') : null), firstDay: day };
    const one = await refreshArena(deps, SEASON, 60_000);
    assert.ok(one.unread > 0, 'the minute ran out on the accounts');
    assert.ok(calls.some((c) => c.user === W), 'yet the farm check read its candidate');
    const done = (await cache.getMany([`farm:${day}`]))[0];
    assert.deepEqual(done.flagged, [runs[0].account], 'a narrow RXN wallet met: the ring rule');
    assert.deepEqual(calls.filter((c) => c.type === 'candleSnapshot').map((c) => c.req.coin), ['BTC'], 'and the candles of the markets they traded');
    // Once a day: a refresh later, none again.
    calls.length = 0;
    await refreshArena({ ...deps, now: () => NOW + 61_000 }, SEASON, 60_000);
    assert.ok(!calls.some((c) => c.type === 'candleSnapshot'));
  });

  it('flags of an earlier season stay there: a wallet starts the season clean, when RXN first saw it still counts', async () => {
    const cache = memoryArenaCache(() => NOW);
    await cache.set('farm:2026-10-25', { day: '2026-10-25', flagged: [A], links: [[A, D]], seen: { [A]: at('2026-10-25T10:00:00Z') } }, DAY);
    await cache.set('farm:2026-11-04', { day: '2026-11-04', flagged: [B], links: [], seen: {} }, DAY);
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('basis-sniper', B, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const deps = { cache, info: async () => [], now: () => NOW, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => runs, file: async () => null, firstDay: '2026-10-20' };
    const snap = await refreshArena(deps, SEASON, 60_000);
    const r = snap.board.live.find((x) => x.agent === 'basis-sniper');
    assert.deepEqual([r.accounts, r.left], [1, 1], 'A flagged in October counts this season; B flagged on the 4th does not');
    assert.equal(snap.checkedThrough, '2026-11-04', 'checked: the season’s days');
  });
  it('10 000 fills served: counted read after read until the account is first read through — then it is not read whole', async () => {
    const from = at('2026-11-03T00:00:00Z');
    // 120 fills an hour: 11 520 in four days, more than the 10 000 one read of five pages can take.
    const one = await readAccount(venue([], 120), emptyAccount(A, 1, from), at('2026-11-07T00:00:00Z'), free, Infinity, () => NOW, fold);
    assert.deepEqual([one.caught, one.full], [false, false]);
    assert.ok(one.served > 9_000 && one.served < 10_000, `${one.served} so far`);
    const two = await readAccount(venue([], 120), one, at('2026-11-07T00:00:00Z'), free, Infinity, () => NOW, fold);
    assert.deepEqual([two.caught, two.full], [true, true], 'past 10 000 before it was first read through: the oldest were not served');
    // An account read through with fewer: what follows is read in minutes, never counted again.
    const small = await readAccount(venue([], 1), emptyAccount(A, 1, from), at('2026-11-05T00:00:00Z'), free, Infinity, () => NOW, fold);
    assert.deepEqual([small.caught, small.full, small.served], [true, false, 48]);
    const on = await readAccount(venue([], 120), small, at('2026-11-07T00:00:00Z'), free, Infinity, () => NOW, fold);
    assert.deepEqual([on.full, on.served], [false, 48]);
  });

  it('a day with no builder file is waited for 48 hours, then kept as a day without RXN’s fills — the days after it are read', async () => {
    let now = at('2026-11-05T12:00:00Z');
    const cache = memoryArenaCache(() => now);
    const asked = [];
    const W = '0x' + 'f'.repeat(40);
    const rows = ['time,user,coin,side,px,sz,counterparty,builder_fee', `2026-11-04T09:00:00,${W},BTC,Bid,100000,0.001,${'0x' + '0'.repeat(40)},0.02`, `2026-11-04T10:00:00,${A},BTC,Bid,100000,0.001,${W},0.02`];
    const deps = { cache, info: venue([]), now: () => now, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => [RUN], file: async (d) => (asked.push(d), d === '2026-11-04' ? rows.join('\n') : null), firstDay: '2026-11-03' };
    await refreshArena(deps, SEASON, 60_000);
    assert.deepEqual([asked, (await cache.getMany(['farm:2026-11-03']))[0]], [['2026-11-03'], null], 'a day after: waited for');
    // A failed read is not «no file»: tried again, never kept empty.
    now = at('2026-11-06T00:00:00Z') + 1;
    await refreshArena({ ...deps, file: async () => Promise.reject(new Error('down')) }, SEASON, 60_000);
    assert.equal((await cache.getMany(['farm:2026-11-03']))[0], null);
    asked.length = 0;
    await refreshArena(deps, SEASON, 60_000);
    assert.deepEqual((await cache.getMany(['farm:2026-11-03']))[0], { day: '2026-11-03', flagged: [], links: [], seen: {}, volumes: {}, none: true }, '48 hours after the day: a day without RXN’s fills');
    now += 61_000;
    await refreshArena(deps, SEASON, 60_000);
    assert.deepEqual((await cache.getMany(['farm:2026-11-04']))[0].flagged, [A], 'and the day after it is read');
  });

  it('flags the matching found before stay on the board, though the accounts no longer hold the trades', async () => {
    const cache = memoryArenaCache(() => NOW);
    await cache.set('s1@2026-11-02:matched', { '2026-11-04': { flagged: [A], links: [] }, '2026-10-20': { flagged: [B], links: [] } }, DAY);
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('basis-sniper', B, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const deps = { cache, info: async () => [], now: () => NOW, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => runs };
    const snap = await refreshArena(deps, SEASON, 60_000);
    const r = snap.board.live.find((x) => x.agent === 'basis-sniper');
    assert.deepEqual([r.accounts, r.left], [1, 1], 'A found on the 4th stays out; B, found before the season, is in');
  });

  it('accounts that spend the minute leave the mark prices of what they opened their share: no open part unvalued', async () => {
    const cache = memoryArenaCache(() => NOW);
    const calls = [];
    const runs = [...Array(30)].map((_, i) => run('basis-sniper', `0x${(i + 1).toString(16).padStart(40, '0')}`, '2026-11-06T00:00:00Z', '2026-11-13T00:00:00Z'));
    // Each account's agent bought once and holds: a read of fills and one of funding, 40 weight an account.
    const info = async (body) => {
      calls.push(body.type);
      if (body.type === 'metaAndAssetCtxs') return [{ universe: [{ name: 'BTC' }] }, [{ markPx: '101000' }]];
      if (body.type === 'userFillsByTime') return [{ coin: 'BTC', px: '100000', sz: '0.001', time: at('2026-11-06T10:00:00Z'), fee: '0', closedPnl: '0', oid: 1, tid: Number.parseInt(body.user.slice(-4), 16), side: 'B', startPosition: '0', crossed: true, cloid: agentOperationId(100) }];
      return [];
    };
    const deps = { cache, info, now: () => NOW, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => runs };
    const one = await refreshArena(deps, SEASON, 60_000);
    assert.ok(one.unread > 0, 'the minute ran out on the accounts');
    assert.ok(calls.includes('metaAndAssetCtxs'), 'yet the marks were read');
    const r = one.board.live.find((x) => x.agent === 'basis-sniper');
    assert.deepEqual([r.unvalued, r.openMicro], [0, Math.round(1 * M * (one.accounts - one.unread))], 'each open part at its mark: +$1 an account read');
  });

  it('what is open is valued at Hyperliquid’s mark, never the middle of a book: a resting order that moves the mid moves nothing', async () => {
    // A holds 0.01 BTC from $100 000; someone rests a bid that lifts the middle of the book to $200 000 — no fill. The
    // mark (oracle and other books) stays at $100 000: the open part is worth what it cost, not +$1 000.
    const cache = memoryArenaCache(() => NOW);
    const calls = [];
    const info = async (body) => {
      calls.push(body.type);
      if (body.type === 'allMids') return { BTC: '200000' };
      if (body.type === 'metaAndAssetCtxs') return [{ universe: [{ name: 'ETH' }, { name: 'BTC' }] }, [{ markPx: '3000', midPx: '3000' }, { markPx: '100000', midPx: '200000' }]];
      if (body.type === 'userFillsByTime') return body.user === A ? [{ coin: 'BTC', px: '100000', sz: '0.01', time: at('2026-11-04T10:00:00Z'), fee: '0', closedPnl: '0', oid: 1, tid: 1, side: 'B', startPosition: '0', crossed: true, cloid: agentOperationId(100) }] : [];
      return [];
    };
    const deps = { cache, info, now: () => NOW, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => [RUN] };
    const snap = await refreshArena(deps, SEASON, 60_000);
    const r = snap.board.live.find((x) => x.agent === 'basis-sniper');
    assert.deepEqual([r.openMicro, r.unvalued], [0, 0]);
    assert.ok(!calls.includes('allMids'), 'the middle of the book is never asked');
    assert.deepEqual(marksOf([{ universe: [{ name: 'XYZ100' }, { name: 'xyz:TSLA' }] }, [{ markPx: '25000.5' }, { markPx: '0' }]], 'xyz'), { 'xyz:XYZ100': 25000.5 }, 'a builder dex’s markets by their full name; no mark, no price');
    assert.deepEqual(marksOf(null, ''), {});
  });

  it('spans and how far: each account from its earliest run, read past its runs while a part they opened is open', () => {
    const spans = accountSpans([RUN, run('trend-rider', B, '2026-09-01T00:00:00Z', '2026-11-05T00:00:00Z')], SEASON);
    assert.equal(spans.get(B).from, SEASON.from - AGENT.maxDays * DAY);
    const closed = emptyAccount(B, 1, spans.get(B).from);
    assert.equal(readTo(closed, spans.get(B), SEASON, NOW), at('2026-11-05T00:00:00Z'));
    const open = { ...closed, book: [['BTC', [['trend-rider', { q: 1, entry: 1, counted: true }]]]] };
    assert.equal(readTo(open, spans.get(B), SEASON, NOW), NOW);
  });
});

describe('the rules against farming on the run accounts’ own reads (after the builder’s file stops)', () => {
  const RUNS = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z'), run('basis-sniper', B, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
  /** A's agent and B's agent trade four times back and forth at 15:00 UTC — after the file's noon. */
  const trades = (tidOffset = 0) => {
    const out = [];
    for (let i = 0; i < 4; i += 1) {
      const t = `2026-11-04T15:0${i}:00Z`;
      const aBuys = i % 2 === 0;
      out.push({ ...fill(A, t, tag, { side: aBuys ? 'B' : 'A', start: aBuys ? 0 : 0.001, oid: 100 + i }), tid: 9_000 + i + tidOffset });
      out.push({ ...fill(B, t, tag, { side: aBuys ? 'A' : 'B', start: aBuys ? 0 : -0.001, oid: 200 + i }), tid: 9_000 + i });
    }
    return out;
  };
  const statesOf = (fills) => [A, B].map((a) => foldAccount(emptyAccount(a, SEASON.n, SEASON.from - 30 * DAY), { season: SEASON, listings: TRADING, runs: RUNS, fills: fills.filter((f) => f.user === a), funding: [] }));

  it('a trade both accounts carry is one between them: back and forth with a narrow account flags both, and links them', () => {
    const got = matchedFarm(statesOf(trades()), SEASON);
    assert.deepEqual(got.flagged, [A, B].sort());
    assert.ok(got.links.some(([x, y]) => (x === A && y === B) || (x === B && y === A)));
    const r = row(board({ runs: RUNS, fills: trades(), flagged: new Set(got.flagged) }), 'basis-sniper');
    assert.deepEqual([r.accounts, r.left], [0, 2]);
  });

  it('no shared trade id, no counterparty: nothing flagged; a broad counterparty is no ring', () => {
    assert.deepEqual(matchedFarm(statesOf(trades(1_000)), SEASON).flagged, []);
    const broad = statesOf(trades()).map((s) => ({ ...s, dayFills: { '2026-11-04': 900 } }));
    assert.deepEqual(matchedFarm(broad, SEASON).flagged, [], 'each side has 900 fills that day: broad');
  });

  it('the state keeps the trade, never the fill: id, time, market, side and size — no price, fee or result', () => {
    const [a] = statesOf(trades());
    assert.deepEqual(a.trades[0], [9_000, at('2026-11-04T15:00:00Z'), 'BTC', 'B', 0.001]);
    assert.equal(a.dayFills['2026-11-04'], 4);
    assert.equal(a.firstAt, at('2026-11-04T15:00:00Z'));
  });

  it('a thin market on the account’s own fills the whole day, against the day’s candle; a day without one, or not over, is not judged', () => {
    const fills = [fill(A, '2026-11-04T20:00:00Z', tag, { sz: 1, px: 1, coin: 'TINY', oid: 1 }), fill(B, '2026-11-04T20:00:00Z', tag, { sz: 1, px: 100_000, oid: 2 })];
    const states = statesOf(fills);
    const candles = { TINY: { '2026-11-04': { h: '1', l: '1', c: '1', v: '10' } }, BTC: { '2026-11-04': { h: '100000', l: '100000', c: '100000', v: '50000' } } };
    assert.deepEqual(thinParts(states, SEASON, NOW, candles), [`2026-11-04|${A}|TINY`], 'A’s $1 of a $10 day; B’s $100 000 of $5 billion');
    assert.deepEqual(thinParts(states, SEASON, NOW, {}), [], 'no candle read: not judged');
    assert.deepEqual(thinParts(states, SEASON, at('2026-11-04T23:00:00Z'), candles), [], 'the day not over');
    assert.deepEqual(thinParts(statesOf([]), SEASON, NOW, candles, { [`2026-11-04|${B}|TINY`]: 1 * M }), [`2026-11-04|${B}|TINY`], 'what the file saw counts too');
  });

  it('the thin rule takes back those fills only, as the points do — never the account, and never its other markets', () => {
    // A's agent: a win on BTC, then a win on a thin HIP-3 market the same day. Only the thin one is taken back.
    const runs = [run('basis-sniper', A, '2026-11-03T00:00:00Z', '2026-11-10T00:00:00Z')];
    const fills = [
      fill(A, '2026-11-04T10:00:00Z', tag, { oid: 1, fee: 0 }),
      fill(A, '2026-11-04T11:00:00Z', tag, { side: 'A', start: 0.001, px: 110_000, fee: 0, oid: 2 }),
      fill(A, '2026-11-04T12:00:00Z', tag, { coin: 'xyz:TINY', sz: 10, px: 1, fee: 0.01, oid: 3 }),
      fill(A, '2026-11-04T13:00:00Z', tag, { coin: 'xyz:TINY', side: 'A', start: 10, sz: 10, px: 2, fee: 0.01, oid: 4 }),
    ];
    const whole = row(board({ runs, fills }), 'basis-sniper');
    assert.equal(whole.netMicro, Math.round((10 + 10 - 0.02) * M));
    const taken = row(board({ runs, fills, thin: new Set([`2026-11-04|${A}|xyz:TINY`]) }), 'basis-sniper');
    assert.deepEqual([taken.accounts, taken.left, taken.netMicro, taken.orders, whole.orders], [1, 0, 10 * M, 2, 4], 'the account stays; its BTC counts, its thin fills do not');
    const onlyThin = row(board({ runs, fills: fills.slice(2), thin: new Set([`2026-11-04|${A}|xyz:TINY`]) }), 'basis-sniper');
    assert.deepEqual([onlyThin.netMicro, onlyThin.runners], [0, 0], 'an account that traded only the thin market runs nothing that counts');
  });

  it('what the matching found stays found, a day at a time: a day’s flags only grow', () => {
    const found = matchedFarm(statesOf(trades()), SEASON).days;
    assert.deepEqual(Object.keys(found), ['2026-11-04']);
    const { days, grew } = mergeMatched({}, found);
    assert.equal(grew, true);
    // Later the two accounts no longer hold those trades (the last 2 000 only): nothing found, nothing lost.
    const later = mergeMatched(days, matchedFarm(statesOf([]), SEASON).days);
    assert.deepEqual([later.grew, later.days['2026-11-04'].flagged], [false, [A, B].sort()]);
  });

  it('the candidates of a day: the ring’s and the ping-pong’s, never a wallet met once', () => {
    const E = '0x' + 'e'.repeat(40);
    const f = (user, cp, side, minute) => ({ at: at(`2026-11-04T10:${minute}:00Z`), user, coin: 'BTC', side, px: 1, sz: 1, notionalMicro: M, feeMicro: 0, counterparty: cp });
    const ours = [f(A, D, 'B', '00'), f(A, D, 'A', '01'), f(A, D, 'B', '02'), f(A, D, 'A', '03'), f(A, E, 'B', '04'), f(A, C, 'B', '05')];
    assert.deepEqual(farmCandidates(ours, new Map([[C, 0]])), [C, D].sort());
  });
});

describe('the arena’s season is RXN’s', () => {
  const RXN_DAY = '2026-12-07';
  const OPENS = at(`${RXN_DAY}T00:00:00Z`);
  const WEEKS = SEASON_POINTS.weeks;
  const row = (agent, over = {}) => ({ agent, league: 'live', place: null, standing: 'new', why: 'orders', proof: 'read', fills: 0, closes: 0, orders: 0, daysAtWork: 0, daysTraded: 0, netMicro: 0, feesMicro: 0, fundingMicro: 0, budgetMicro: 0, returnBps: null, drawdownMicro: 0, drawdownBps: null, fillsPerDay: null, feeShareBps: null, sortino: null, stops: 0, liquidations: 0, accounts: 0, unread: 0, openMicro: 0, unvalued: 0, exposure: null, runners: 0, left: 0, ...over });
  const agentOf = (listing) => ({ listing, standing: 'open' });
  const AGENTS = { 'trend-rider': agentOf({ id: 'trend-rider', name: 'Trend Rider' }), 'basis-sniper': agentOf(SNIPER) };
  const viewOf = (open, live, over = {}) => ({ season: open ? arenaSeasonOf(OPENS + 3 * DAY, OPENS).season : arenaSeasonOf(NOW, null).season, open, snapshot: { at: NOW, season: open ? 1 : 0, readThrough: NOW, accounts: 0, unread: 0, checkedThrough: null, board: { live, practice: [], feed: [] } }, agents: AGENTS, ...over });

  it('without RXN_SEASON_START: one stretch from the market’s first week, never reset — 30.11 resets nothing — and no season said anywhere', () => {
    assert.equal(arenaFirstOf(null), null);
    for (const now of [NOW, at('2026-11-30T00:00:01Z'), at('2027-03-01T00:00:00Z')]) {
      const { season, open } = arenaSeasonOf(now, null);
      assert.equal(open, false);
      assert.deepEqual({ n: season.n, from: season.from, ended: season.ended }, { n: 0, from: ARENA_FIRST, ended: false }, new Date(now).toISOString());
      assert.equal(season.through, now);
    }
    assert.deepEqual(arenaBand(NOW, true, null), { season: null }, 'the line on /agents: «Arena», no season, no day');
    assert.equal(arenaBand(NOW, false, null), null, 'no arena in the build: no line');
    // The words said before it opens carry no season, no date and no day.
    for (const text of [en.arena.band.plain, en.arena.row.idlePlain, en.arena.feed.emptyPlain, en.arena.title, en.arena.rules.floor, en.arena.metaDescription]) {
      assert.doesNotMatch(text, /\bseason\b|\{(?:n|day|days|from|to)\}/i, text);
    }
    // The rule before it names RXN's season only as what it waits for: no number, no date.
    assert.doesNotMatch(en.arena.rules.before, /Season \d|\{|\d/, en.arena.rules.before);
  });

  it('with RXN_SEASON_START: the arena’s season is RXN’s — the same first day, the same 12 weeks, no new season on day 29', () => {
    assert.equal(arenaFirstOf(RXN_DAY), OPENS);
    const at4 = arenaSeasonOf(OPENS + 3 * DAY, OPENS);
    assert.equal(at4.open, true);
    assert.deepEqual({ n: at4.season.n, from: at4.season.from, day: at4.season.day, days: at4.season.days }, { n: SEASON_POINTS.n, from: OPENS, day: 4, days: WEEKS * 7 });
    const day29 = arenaSeasonOf(OPENS + 28 * DAY, OPENS).season;
    assert.deepEqual({ n: day29.n, day: day29.day }, { n: 1, day: 29 }, 'still Season 1, as /points says');
    const over = arenaSeasonOf(OPENS + WEEKS * 7 * DAY + DAY, OPENS).season;
    assert.deepEqual({ n: over.n, ended: over.ended, through: over.through }, { n: 1, ended: true, through: OPENS + WEEKS * 7 * DAY }, 'it stands at its end, as RXN’s does');
    assert.deepEqual(arenaBand(OPENS + 3 * DAY, true, OPENS), { season: { n: 1, day: 4, days: WEEKS * 7 } });
    // Inside a season, the counting is the arena’s own as ever: the default weeks are untouched.
    assert.equal(seasonAt(NOW).from, ARENA_FIRST);
    assert.deepEqual(seasonAt(NOW), seasonAt(NOW, ARENA_FIRST, ARENA.seasonWeeks));
  });

  it('a day named but still ahead does not put the arena out: the stretch, its table, no season said', () => {
    const { season, open } = arenaSeasonOf(OPENS - DAY, OPENS);
    assert.equal(open, false);
    assert.deepEqual({ n: season.n, from: season.from }, { n: 0, from: ARENA_FIRST });
    assert.deepEqual(arenaBand(OPENS - DAY, true, OPENS), { season: null });
    const page = arenaPageOf(viewOf(false, [row('trend-rider', { accounts: 2, fills: 12, orders: 12, daysAtWork: 3, returnBps: 120 })]));
    assert.equal(page.live, 'table', 'the table, never «No agent is in the arena yet»');
  });

  it('each stretch keeps its reads apart: RXN’s season under its first day, the stretch before it under s0 — never a board counted over another window', async () => {
    for (const [now, first, key, other] of [
      [OPENS + 2 * DAY, OPENS, `s1@${RXN_DAY}:board`, 's1:board'],
      [NOW, null, 's0:board', 's1:board'],
      // RXN's season on the arena's own first day: still its day in the key, never the old four-week season's bare `s1`.
      [ARENA_FIRST + 2 * DAY, ARENA_FIRST, 's1@2026-11-02:board', 's1:board'],
    ]) {
      const cache = memoryArenaCache(() => now);
      const deps = { cache, info: async () => [], now: () => now, listings: async () => [...HOUSE, SNIPER], removed: async () => new Set(), runs: async () => [], season: (t) => arenaSeasonOf(t, first).season };
      await arenaSnapshot(deps, () => {});
      assert.ok((await cache.getMany([key]))[0], key);
      assert.ok(!(await cache.getMany([other]))[0], `${key}: never ${other}`);
    }
  });

  it('what the page draws with open=false: no season facts, the words with no «this season», the rule before the season, the read line under the rules', () => {
    const page = arenaPageOf(viewOf(false, [row('trend-rider', { accounts: 2, fills: 12, orders: 12, daysAtWork: 3, returnBps: 120 })]));
    assert.equal(page.head, null, 'no «Season 1», no dates, no day');
    assert.deepEqual([page.idle, page.feedEmpty, page.rule], ['row.idlePlain', 'feed.emptyPlain', 'rules.before']);
    assert.ok(page.read, 'the read line exists, under «How the arena counts»');
    const opened = arenaPageOf(viewOf(true, [row('trend-rider', { accounts: 2, fills: 12, orders: 12, daysAtWork: 3 })]));
    assert.deepEqual({ n: opened.head.n, day: opened.head.day, days: opened.head.days }, { n: 1, day: 4, days: WEEKS * 7 });
    assert.deepEqual([opened.idle, opened.feedEmpty, opened.rule], ['row.idle', 'feed.empty', 'rules.season']);
    // The page draws only this model: it never reads the season itself, and the read line stands in the rules.
    const source = readFileSync(new URL('../../components/agents/Arena.tsx', import.meta.url), 'utf8');
    assert.match(source, /const say = arenaPageOf\(view\);/);
    assert.doesNotMatch(source, /view\??\.season/, 'no season read past the model');
    assert.ok(source.indexOf('say.read ?') > source.indexOf("t('rules.title')"), 'the read line under «How the arena counts»');
  });

  it('an untouched board is one action — the first agent to run — and «All agents» quietly beside it, never a button per agent', () => {
    const one = arenaPageOf(viewOf(false, [row('trend-rider')]));
    assert.equal(one.live, 'first');
    assert.deepEqual(one.first, { agent: 'trend-rider', others: false });
    assert.equal(one.read, null, 'no read line over an untouched board');
    const two = arenaPageOf(viewOf(false, [row('trend-rider'), row('basis-sniper')]));
    assert.deepEqual(two.first, { agent: 'trend-rider', others: true });
    const source = readFileSync(new URL('../../components/agents/Arena.tsx', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /runnable\.map\(/, 'one action, not one a agent');
    // Demo with nothing counted: one line, no table of dashes.
    assert.equal(arenaPageOf(viewOf(false, [row('trend-rider')], { snapshot: { at: NOW, season: 0, readThrough: NOW, accounts: 0, unread: 0, checkedThrough: null, board: { live: [row('trend-rider')], practice: [row('range-grid', { league: 'practice', proof: 'none' })], feed: [] } } })).practice, 'none');
  });
});

describe('the arena not read just now', () => {
  it('Demo and the feed say it was not read — never «No agent practises here yet» or «Nothing has filled yet»', () => {
    const view = { season: arenaSeasonOf(NOW, null).season, open: false, snapshot: null, agents: {} };
    const page = arenaPageOf(view);
    assert.deepEqual([page.live, page.practice, page.feedEmpty], ['unavailable', 'unread', 'unread']);
    assert.equal(en.arena.unread, 'Not read just now.');
    const source = readFileSync(new URL('../../components/agents/Arena.tsx', import.meta.url), 'utf8');
    // The paper table gave way to the Demo league; a league not read says so, never «nobody traded».
    const demo = readFileSync(new URL('../../components/agents/Demo.tsx', import.meta.url), 'utf8');
    assert.match(demo, /\{!league \? \(\s*<p className=\{a\.notice\}>\{t\('demo\.unavailable'\)\}<\/p>/);
    assert.match(source, /\{snap\?\.board\.feed\.length \? \(/, 'Live\'s feed only once something filled: never «Nothing has filled yet» under a live league');
    assert.match(source, /if \(!feed\.length\) return <p className=\{s\.lead\}>\{t\(empty\)\}<\/p>;/);
    // Read, with nothing in it: the honest empty words, as before.
    const read = arenaPageOf({ ...view, snapshot: { at: NOW, season: 0, readThrough: NOW, accounts: 0, unread: 0, checkedThrough: null, board: { live: [], practice: [], feed: [] } } });
    assert.deepEqual([read.live, read.practice, read.feedEmpty], ['empty', 'empty', 'feed.emptyPlain']);
  });
});
