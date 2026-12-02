import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STRATEGIES } from './strategies.ts';
import {
  buildDeviceFocusSnapshot,
  buildTraderMemory,
  carryPendingIntentNote,
  localHourBlockOf,
  matchPendingIntent,
  parseDeviceFocusSnapshot,
  sanitizeJournalChatRequest,
  sanitizeMemoryAiRequest,
  sanitizePendingIntents,
  validateJournalChatResponse,
  validateMemoryAiResponse,
} from './trader-memory.ts';

const mkTrade = (id, coin, net, hourUtc, extra = {}) => {
  const openedAt = Date.UTC(2026, 10, 20, hourUtc, 15, 0);
  return {
    id,
    coin,
    side: 'long',
    openedAt,
    closedAt: openedAt + 1_200_000,
    net,
    price: net + 2,
    fees: 2,
    funding: 0,
    peak: 2000,
    entry: 100,
    exit: net > 0 ? 102 : 98,
    plan: { size: 10, lot: 10, riskUsd: 50 },
    levels: [],
    fills: [],
    tags: ['breakout'],
    playbookId: null,
    processRating: 4,
    ...extra,
  };
};

test('buildTraderMemory gates buckets by >= 3 trades and separates strong vs weak sessions, coins, strategies, and mistakes', () => {
  const trades = [
    // Strong coin BTC in 08-12 UTC
    mkTrade('t1', 'BTC', 140, 9, { tags: ['breakout'] }),
    mkTrade('t2', 'BTC', 120, 10, { tags: ['breakout'] }),
    mkTrade('t3', 'BTC', 95, 11, { tags: ['breakout'] }),
    // Weak coin DOGE in 20-24 UTC, off-strategy, no plan, fear exit
    mkTrade('t4', 'DOGE', -110, 21, { plan: null, tags: ['fear'] }),
    mkTrade('t5', 'DOGE', -85, 22, { plan: null, tags: ['fear'] }),
    mkTrade('t6', 'DOGE', -60, 23, { plan: null, tags: ['range'] }),
    // Tiny bucket SOL (only 2 trades -> excluded from best/weak coin claims)
    mkTrade('t7', 'SOL', 300, 13, { tags: ['trend'] }),
    mkTrade('t8', 'SOL', 250, 14, { tags: ['trend'] }),
  ];

  const strategyTags = {
    t1: { strategyId: 'strat-scalp-breakout', version: 'v1.1', adherence: 'on' },
    t2: { strategyId: 'strat-scalp-breakout', version: 'v1.1', adherence: 'on' },
    t3: { strategyId: 'strat-scalp-breakout', version: 'v1.0', adherence: 'on' },
    t4: { strategyId: 'strat-scalp-breakout', version: 'v1.1', adherence: 'off' },
    t5: { strategyId: 'strat-scalp-breakout', version: 'v1.1', adherence: 'off' },
  };
  const broke = new Map([
    ['t4', ['addedLoser']],
    ['t5', ['dayLoss']],
  ]);

  const nowInWeakHour = Date.UTC(2026, 10, 29, 22, 0, 0);
  const report = buildTraderMemory({
    trades,
    strategies: DEFAULT_STRATEGIES,
    strategyTags,
    broke,
    tzOffsetMin: 0,
    nowMs: nowInWeakHour,
  });

  assert.equal(report.totalTrades, 8);
  assert.equal(report.sufficient, false);
  assert.equal(report.currentBlock, '20-24');
  assert.equal(report.currentBlockTone, 'weak');
  assert.equal(report.bestCoins[0]?.coin, 'BTC');
  assert.equal(report.bestCoins.some((c) => c.coin === 'SOL'), false);
  assert.equal(report.weakCoins[0]?.coin, 'DOGE');
  assert.equal(report.bestHour?.block, '08-12');
  assert.equal(report.weakHour?.block, '20-24');
  assert.equal(report.bestTag?.tag, 'breakout');
  assert.equal(report.strategyEdge.onCount, 3);
  assert.equal(report.strategyEdge.onNetUsd, 355);
  assert.equal(report.strategyEdge.offCount, 2);
  assert.equal(report.strategyEdge.offNetUsd, -195);
  assert.equal(report.strategyEdge.topStrategy?.strategyId, 'strat-scalp-breakout');
  assert.equal(report.strategyEdge.topStrategy?.version, 'v1.1');
  assert.ok(report.mistakes.some((m) => m.kind === 'weak_coin' && m.subject === 'DOGE' && m.examples[0]?.id === 't4'));
  assert.ok(report.mistakes.some((m) => m.kind === 'off_strategy' && m.netUsd === -195));

  // Snapshot round-trip
  const snap = buildDeviceFocusSnapshot(report, 'live', nowInWeakHour);
  assert.ok(snap);
  const parsed = parseDeviceFocusSnapshot(JSON.parse(JSON.stringify(snap)));
  assert.deepEqual(parsed, snap);
});

test('localHourBlockOf respects timezone offset and pending intents expire or match cleanly', () => {
  // 01:00 UTC in UTC+2 (tzOffsetMin = -120) -> 03:00 local -> 00-04
  assert.equal(localHourBlockOf(Date.UTC(2026, 10, 29, 1, 0, 0), -120), '00-04');
  // 02:30 UTC in UTC+2 -> 04:30 local -> 04-08
  assert.equal(localHourBlockOf(Date.UTC(2026, 10, 29, 2, 30, 0), -120), '04-08');

  const now = 1_795_900_000_000;
  const intents = sanitizePendingIntents(
    {
      btc: { coin: 'BTC', strategyId: 'strat-scalp-breakout', version: 'v1.0', adherence: 'on', enterTag: 'breakout', note: 'Break 60k', updatedAt: now - 300_000 },
      old: { coin: 'OLD', strategyId: 'strat-scalp-breakout', version: 'v1.0', adherence: 'on', enterTag: null, note: '', updatedAt: now - 30 * 3_600_000 },
    },
    now,
  );
  assert.ok(intents.BTC);
  assert.equal(intents.OLD, undefined);
  assert.equal(matchPendingIntent(intents, 'btc', now)?.strategyId, 'strat-scalp-breakout');
  assert.equal(matchPendingIntent(intents, 'btc', now + 5 * 3_600_000), null);

  // Pre-trade note & enterTag auto-carry even without strategyId, without overwriting existing notes:
  const noteOnly = {
    coin: 'SOL',
    strategyId: null,
    version: 'v1.0',
    adherence: 'on',
    enterTag: 'level',
    note: 'Retest of 185 support with wall',
    updatedAt: now,
  };
  const carried = carryPendingIntentNote({ why: null, enter: [] }, noteOnly);
  assert.equal(carried.changed, true);
  assert.equal(carried.why, 'Retest of 185 support with wall');
  assert.deepEqual(carried.enter, ['level']);

  const preserved = carryPendingIntentNote({ why: 'Existing manual note', enter: ['level', 'breakout'] }, noteOnly);
  assert.equal(preserved.changed, false);
  assert.equal(preserved.why, 'Existing manual note');
  assert.deepEqual(preserved.enter, ['level', 'breakout']);
});

test('sanitizeMemoryAiRequest and validateMemoryAiResponse enforce strict bounds', () => {
  const bad = sanitizeMemoryAiRequest({ totalTrades: 1, netUsd: 10, winRatePct: 100 });
  assert.equal(bad, null);

  const ok = sanitizeMemoryAiRequest({
    locale: 'uk',
    totalTrades: 18,
    sufficient: true,
    netUsd: 420.5,
    winRatePct: 61,
    currentBlock: '08-12',
    bestCoin: { coin: 'BTC', trades: 6, winRatePct: 83, netUsd: 340 },
    weakCoin: { coin: 'DOGE', trades: 4, winRatePct: 25, netUsd: -140 },
    bestHour: { block: '08-12', trades: 7, netUsd: 380 },
    weakHour: { block: '20-24', trades: 4, netUsd: -160 },
    bestTag: { tag: 'breakout', trades: 8, netUsd: 410 },
    onStrategy: { trades: 12, netUsd: 580, winRatePct: 75 },
    offStrategy: { trades: 6, netUsd: -160, winRatePct: 33 },
    topStrategyName: 'Scalp Breakout',
    mistakes: [{ kind: 'off_strategy', subject: null, count: 6, netUsd: -160 }],
  });
  assert.ok(ok);
  assert.equal(ok.locale, 'uk');
  assert.equal(ok.mistakes.length, 1);

  assert.equal(validateMemoryAiResponse({ headline: 'short' }), null);
  const valid = validateMemoryAiResponse({
    headline: 'Discipline on BTC breakouts carried the month.',
    strength: 'On-strategy entries produced +$580 across 12 trades, led by 08-12 sessions.',
    leak: 'Off-strategy trades cost -$160 across 6 trades, mostly during 20-24.',
    todayFocus: 'Focus on 08-12 breakout setups and skip late-night off-plan entries.',
  });
  assert.ok(valid);
});

test('sanitizeJournalChatRequest and validateJournalChatResponse enforce strict bounds', () => {
  const memory = {
    locale: 'en',
    totalTrades: 18,
    sufficient: true,
    netUsd: 420.5,
    winRatePct: 61,
    currentBlock: '08-12',
    bestCoin: { coin: 'BTC', trades: 6, winRatePct: 83, netUsd: 340 },
    weakCoin: { coin: 'DOGE', trades: 4, winRatePct: 25, netUsd: -140 },
    bestHour: { block: '08-12', trades: 7, netUsd: 380 },
    weakHour: { block: '20-24', trades: 4, netUsd: -160 },
    bestTag: { tag: 'breakout', trades: 8, netUsd: 410 },
    onStrategy: { trades: 12, netUsd: 580, winRatePct: 75 },
    offStrategy: { trades: 6, netUsd: -160, winRatePct: 33 },
    topStrategyName: 'Scalp Breakout',
    mistakes: [{ kind: 'off_strategy', subject: null, count: 6, netUsd: -160 }],
  };
  assert.equal(sanitizeJournalChatRequest({ summary: memory, question: '?' }), null);
  const req = sanitizeJournalChatRequest({
    locale: 'uk',
    summary: memory,
    question: 'Why do I lose late at night?',
    history: [
      { role: 'user', text: 'What is my edge?' },
      { role: 'assistant', text: 'On-strategy BTC trades added +$580.' },
    ],
    coins: [{ coin: 'BTC', trades: 6, winRatePct: 83, netUsd: 340 }],
    hours: [{ block: '20-24', trades: 4, winRatePct: 25, netUsd: -160 }],
    strategies: [{ name: 'Scalp Breakout', version: 'v1.1', onTrades: 12, onNetUsd: 580, offTrades: 6, offNetUsd: -160 }],
  });
  assert.ok(req);
  assert.equal(req.locale, 'uk');
  assert.equal(req.history.length, 2);
  assert.equal(req.coins.length, 1);
  assert.equal(req.hours.length, 1);
  assert.equal(req.strategies.length, 1);

  assert.equal(validateJournalChatResponse({ answer: 'short' }), null);
  const res = validateJournalChatResponse({
    answer: 'Your 20-24 local window cost -$160 across 4 trades, mostly from off-strategy entries.',
    takeaway: 'Pause new setups after 20:00 until your evening win rate improves.',
    citedMetric: '20-24: -$160 (4 trades)',
  });
  assert.ok(res);
  assert.equal(res.citedMetric, '20-24: -$160 (4 trades)');
});
