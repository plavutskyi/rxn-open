import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { exitPlanOf, heldHoursOf, nowOf, resultOf, tradesOf, hireWayOf, whyOf, winRateOf } from './profile.ts';
import { hireLeverageOf, hireLossesOf, hireSetupOf, hireStartOf } from './hub.ts';
import { demoAgentOf } from './demo-agents.ts';

/**
 * An agent's own page with `RXN_AGENTS2`: one result said where it comes from, its trades from the replay's own
 * orders with why each opened and closed — from its rules, never made up — and «Use this agent» only where it can start.
 */

const H = 3_600_000;
const DAY = 24 * H;
const START = Date.UTC(2026, 10, 13);

const order = (over) => ({ at: START, coin: 'BTC', action: 'open', long: true, notionalUsd: 100, price: 100, pnlUsd: null, feeUsd: 0.05, ...over });

function replay(over = {}) {
  return {
    agent: 'breakout-scout',
    budgetUsd: 50,
    from: START,
    through: START + 4 * DAY,
    netUsd: 0.4,
    returnBps: 80,
    drawdownUsd: 0.55,
    drawdownBps: 110,
    feesUsd: 0.31,
    fundingUsd: 0,
    orders: 6,
    trades: 3,
    wins: 2,
    losses: 1,
    lastOrderAt: START + 3 * DAY,
    ended: null,
    endedAt: null,
    hold: { netUsd: -5.15, returnBps: -1030, drawdownUsd: 6, drawdownBps: 1200 },
    holdCurve: [[START, 0], [START + 2 * DAY, -3], [START + 4 * DAY, -5.15]],
    score: null,
    days: 4,
    open: [],
    curve: [[START, 0], [START + 2 * DAY, 0.2], [START + 4 * DAY, 0.4]],
    recent: [],
    ...over,
  };
}

const span = (over = {}) => ({ from: '2026-10-05', through: '2026-11-01', weeks: 4, fills: 73, closes: 25, netMicro: 178_600_000, feesMicro: 60_000_000, fundingMicro: 0, drawdownMicro: 30_000_000, returnBps: 4_200, drawdownBps: 700, stops: 8, liquidations: 0, slipBps: 4, slipOrders: 10, runners: 9, accounts: 9, unread: 0, unreadWeeks: 0, older: 0, olderThrough: null, ...over });

test('the one result: real fills past the floor first, else the whole Demo replay beside holding, else «New», else none', () => {
  const live = { recent: span(), all: span({ weeks: 5 }), weeks: [[START - 7 * DAY, START, 10]], recentWeeks: [[START - 7 * DAY, START, 10], [START, START + 7 * DAY, -4]] };
  const l = resultOf({ live, replay: replay() });
  assert.equal(l.kind, 'live');
  assert.equal(l.span, 'recent');
  assert.equal(l.returnBps, 4_200);
  assert.equal(l.netUsd, 178.6);
  assert.equal(l.feesUsd, 60);
  assert.deepEqual(l.curve, [[START - 7 * DAY, 0], [START, 10], [START + 7 * DAY, 6]], 'the curve of the same weeks');
  // Too few fills in its last weeks, enough in all: its whole record.
  const all = resultOf({ live: { ...live, recent: span({ fills: 4 }) }, replay: null });
  assert.equal(all.kind, 'live');
  assert.equal(all.span, 'all');
  const d = resultOf({ live: null, replay: replay() });
  assert.equal(d.kind, 'demo');
  assert.deepEqual([d.returnBps, d.netUsd, d.budgetUsd, d.holdBps, d.trades, d.wins], [80, 0.4, 50, -1030, 3, 2]);
  assert.equal(d.hold.length, 3, 'just holding beside it, over the same span');
  // Real fills under the floor: «New» and how many — never a percent; and a replay not started is no result.
  assert.deepEqual(resultOf({ live: { ...live, recent: span({ fills: 3 }), all: span({ fills: 3 }) }, replay: null }), { kind: 'new', fills: 3 });
  assert.deepEqual(resultOf({ live: null, replay: replay({ through: START }) }), { kind: 'none' });
  assert.equal(winRateOf(3, 2), 2 / 3);
  assert.equal(winRateOf(0, 0), null, 'no win rate before its first close');
});

test('what it does now: holding, watching since its last trade, ended for good, or its start ahead', () => {
  assert.deepEqual(nowOf(replay()), { kind: 'watching', lastAt: START + 3 * DAY });
  assert.deepEqual(nowOf(replay({ open: [{ coin: 'ETH', long: false, size: 0.01, entry: 3000, price: 2990, pnlUsd: 0.1 }] })), { kind: 'holding' });
  for (const ended of ['CEILING', 'LOSS_LIMIT', 'STOP_LINE']) assert.deepEqual(nowOf(replay({ ended })), { kind: 'ended' }, ended);
  assert.deepEqual(nowOf(replay({ through: START })), { kind: 'starts', at: START });
});

test('trades from the replay’s own orders: entry is the average of what was open, the result the league’s; a close before the kept orders has no entry', () => {
  const recent = [
    // newest first, as the league keeps them
    order({ at: START + 30 * H, coin: 'ETH', action: 'open', long: false, notionalUsd: 12, price: 3000 }),
    order({ at: START + 20 * H, action: 'stop', long: false, notionalUsd: 11, price: 110, pnlUsd: -0.52 }),
    order({ at: START + 10 * H, action: 'add', long: false, notionalUsd: 120, price: 120 }),
    order({ at: START + 2 * H, action: 'open', long: false, notionalUsd: 100, price: 100 }),
    order({ at: START + H, coin: 'SOL', action: 'close', long: true, notionalUsd: 20, price: 140, pnlUsd: 0.11 }),
  ];
  const trades = tradesOf(recent);
  assert.equal(trades.length, 2, 'only lines that closed or cut');
  const [btc, sol] = trades;
  assert.deepEqual({ ...btc, entry: Math.round(btc.entry * 1e6) / 1e6 }, { coin: 'BTC', long: false, openedAt: START + 2 * H, closedAt: START + 20 * H, entry: Math.round((220 / 2) * 1e6) / 1e6, exit: 110, pnlUsd: -0.52, how: 'stop' });
  assert.equal(heldHoursOf(btc), 18);
  assert.deepEqual([sol.entry, sol.openedAt, sol.how, heldHoursOf(sol)], [null, null, 'signal', null], 'opened before the kept orders: no entry, never a guess');
  // A cut keeps the rest at the same average; a turn opens the other side at its price.
  const grid = tradesOf([
    order({ at: START + 4 * H, action: 'close', long: true, notionalUsd: 51, price: 102, pnlUsd: 0.9 }),
    order({ at: START + 3 * H, action: 'reduce', long: true, notionalUsd: 50.5, price: 101, pnlUsd: 0.4 }),
    order({ at: START + 2 * H, action: 'add', long: true, notionalUsd: 49, price: 98 }),
    order({ at: START + H, action: 'open', long: true, notionalUsd: 50, price: 100 }),
  ]);
  assert.deepEqual(grid.map((t) => [t.how, Math.round(t.entry * 100) / 100]), [['signal', 99], ['take', 99]]);
  assert.equal(tradesOf(recent, 1).length, 1, 'at most the kept number');
});

test('why, from its rules only: a breakout or a cross the regime’s way, a day’s buy, a grid line — and its stop, the signal back, the next line', () => {
  const scout = demoAgentOf('breakout-scout');
  const rider = demoAgentOf('trend-rider');
  const stack = demoAgentOf('steady-stack');
  const keeper = demoAgentOf('range-keeper');
  const t = (over) => ({ coin: 'BTC', long: true, openedAt: START, how: 'stop', ...over });
  assert.deepEqual(whyOf(scout, t()), { entry: { key: 'breakoutLong', values: { hours: 20 } }, exit: { key: 'trailStop', values: { atr: 2 } } });
  assert.deepEqual(whyOf(scout, t({ long: false, how: 'signal' })), { entry: { key: 'breakoutShort', values: { hours: 20 } }, exit: { key: 'breakoutBack', values: {} } });
  assert.deepEqual(whyOf(rider, t({ long: false, how: 'signal' })), { entry: { key: 'crossShort', values: { fast: 20, slow: 60, hours: 4 } }, exit: { key: 'crossBack', values: {} } });
  assert.deepEqual(whyOf(stack, t()), { entry: { key: 'dcaBuys', values: { coin: 'BTC' } }, exit: { key: 'dcaStop', values: { pct: 0.1 } } });
  assert.deepEqual(whyOf(keeper, t({ long: false, how: 'signal' })), { entry: { key: 'gridFill', values: { coin: 'BTC' } }, exit: { key: 'gridTakeShort', values: {} } });
  assert.deepEqual(whyOf(keeper, t({ how: 'stop' })).exit, { key: 'gridStop', values: {} });
  assert.equal(whyOf(scout, t({ openedAt: null })).entry, null, 'an opening not kept: no reason for it');
  assert.deepEqual(whyOf(null, t()), { entry: null, exit: null }, 'a creator’s agent: its words, never ours');
  assert.deepEqual(whyOf({ ...scout, bot: { ...scout.bot, kind: 'trend' } }, t()), { entry: null, exit: null }, 'rules without the regime say no «while the trend was up»');
  assert.deepEqual([exitPlanOf(scout), exitPlanOf(stack), exitPlanOf(keeper), exitPlanOf(null)], [{ kind: 'trend', atr: 2, mode: 'breakout' }, { kind: 'dca', pct: 0.1 }, { kind: 'grid' }, null]);
});

test('«Use this agent»: a run where one can start, else one’s own AI asking before each trade, Demo for a paper agent — never a way that is not open', () => {
  const way = (over) => hireWayOf({ runnable: true, mode: 'trade', canRun: false, ask: true, ...over });
  assert.equal(way({ canRun: true }), 'run');
  assert.equal(way({}), 'ask');
  assert.equal(way({ ask: false }), 'closed');
  assert.equal(way({ mode: 'practice', canRun: true }), 'demo');
  assert.equal(way({ mode: 'research' }), 'research');
  assert.equal(way({ runnable: false, canRun: true }), 'withdrawn');
  // Its limits start from its own, never past the leverage it may take.
  assert.deepEqual(hireLeverageOf(3), [1, 2, 3]);
  assert.deepEqual(hireLeverageOf(0.5), [1]);
  assert.deepEqual(hireStartOf({ lossUsd: 50, maxLeverage: 3, days: 30 }), { lossUsd: 50, leverage: 3, days: 30 });
  assert.deepEqual(hireStartOf({ lossUsd: 5, maxLeverage: 4, days: 10 }), { lossUsd: 50, leverage: 3, days: 7 });
  assert.deepEqual(hireLossesOf(200), [25, 50, 100, 200, 250], 'its own suggested loss among the page’s');
  assert.deepEqual(hireLossesOf(5), [25, 50, 100, 250], 'never one a mandate cannot hold');
});

test('the words for one’s AI: its strategy as written, the person’s limits, every order a link to check — no key, no secret', () => {
  const sentence = 'Set up RXN for me: read https://rxn.gg/agents.md';
  const text = hireSetupOf({ id: 'trend-rider', name: 'Trend Rider', strategy: ' Every hour, read get_candles.\n\n Risk 1% a trade. ', markets: ['BTC', 'ETH'] }, { lossUsd: 50, leverage: 3, days: 1 }, sentence);
  assert.deepEqual(text.split('\n'), [
    sentence,
    'Then trade for me by the Trend Rider strategy (rxn.gg/agents/trend-rider):',
    'Every hour, read get_candles.',
    'Risk 1% a trade.',
    'Lose at most $50. Leverage up to 3x. Markets: BTC, ETH. For 1 day.',
    'Ask me before each trade: send each order as a link to rxn.gg that I check and send myself. Never sign or send anything for me.',
  ]);
  assert.match(hireSetupOf({ id: 'x-1', name: 'X', strategy: 'Y', markets: '*' }, { lossUsd: 10, leverage: 1, days: 7 }, sentence), /Markets: only those its strategy names\. For 7 days\./);
  assert.doesNotMatch(text, /0x[0-9a-f]{64}|private key|seed/i);
});

test('the page: behind RXN_AGENTS2 read now, the old page as it was without it; no trading code', () => {
  const route = readFileSync(new URL('../../app/(site)/agents/[id]/page.tsx', import.meta.url), 'utf8');
  assert.match(route, /if \(agents2On\(\)\) \{\n\s+const \{ AgentProfile \} = await import\('@\/components\/agents\/AgentProfile'\);/);
  assert.match(route, /return <AgentPage locale="en" card=\{view\}/);
  const page = readFileSync(new URL('../../components/agents/AgentProfile.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /lib\/trading|from 'viem'|signTypedData|privateKey/);
  // One orange action: the use card's — the head carries none.
  assert.equal((page.match(/className=\{s\.go\}/g) ?? []).length, 1);
});
