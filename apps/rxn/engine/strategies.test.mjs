import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildPresetAlert,
  bumpStrategyVersion,
  DEFAULT_STRATEGIES,
  evaluateScreenerAlerts,
  evaluateStrategy,
  nextVersionOf,
  sanitizeScreenerAlerts,
  sanitizeStrategies,
  strategyJournalStatsOf,
} from './strategies.ts';

function row(over = {}) {
  return {
    coin: 'SOL',
    symbol: 'SOL',
    cls: 'crypto',
    price: 180,
    szDecimals: 2,
    change24h: 4.5,
    change1h: 1.2,
    change5m: 0.4,
    volume: 42_000_000,
    openInterest: 28_000_000,
    funding: 0.0001,
    natr: 0.65,
    burst: 2.6,
    vol5mUsd: 1_800_000,
    avgVol5mUsd: 700_000,
    corrBtc: 0.72,
    rsVsBtc: 2.8,
    dayHigh: 184,
    dayLow: 170,
    rangePos: 0.71,
    refMove: null,
    nearLevel: { price: 181, low: 180.6, high: 181.4, touches: 3, side: 'above', pct: 0.55 },
    squeeze: null,
    inPlay: 78,
    spark: [172, 175, 178, 180],
    listedAt: null,
    favourite: false,
    pinned: false,
    ...over,
  };
}

function regime(kind = 'trend_up') {
  return {
    kind,
    efficiency: kind === 'trend_up' ? 0.55 : kind === 'range_grid' ? 0.14 : 0.12,
    channelLow: 170,
    channelHigh: 184,
    channelPct: 7.9,
    edgeTouches: 4,
    fit: kind === 'range_grid' ? 'grid_bot' : kind === 'chop_skip' ? 'wait_skip' : 'trend_setup',
  };
}

function formation(kind = 'sweep_low') {
  return {
    kind,
    frame: '5m',
    side: kind.endsWith('down') || kind === 'sweep_high' ? 'down' : kind === 'grid_channel' ? 'neutral' : 'up',
    zoneLow: 178,
    zoneHigh: 179.5,
    invalidationPx: 177.2,
    barIndex: 42,
    strength: 75,
  };
}

test('default strategies sanitize cleanly and bump versions monotonically', () => {
  assert.equal(DEFAULT_STRATEGIES.length, 4);
  const clean = sanitizeStrategies([{ id: 'bad id!', name: 'nope' }, DEFAULT_STRATEGIES[0]]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].id, 'strat-scalp-breakout');

  assert.equal(nextVersionOf('v1.0'), 'v1.1');
  assert.equal(nextVersionOf('v1.9'), 'v1.10');
  assert.equal(nextVersionOf('weird'), 'v1.1');

  const bumped = bumpStrategyVersion(
    DEFAULT_STRATEGIES[0],
    { entry: { ...DEFAULT_STRATEGIES[0].entry, minBurst: 2.2 } },
    'Raised min burst to 2.2x',
    1_700_000_000_000,
  );
  assert.equal(bumped.version, 'v1.1');
  assert.equal(bumped.history.length, 2);
  assert.equal(bumped.history[1].note, 'Raised min burst to 2.2x');
});

test('evaluateStrategy returns exact passed/total checklist and avoid guardrails without fabricated winrates', () => {
  const scalp = DEFAULT_STRATEGIES.find((s) => s.id === 'strat-scalp-breakout');
  assert.ok(scalp);

  const hit = evaluateStrategy(scalp, row(), regime('trend_up'), []);
  assert.equal(hit.passed, 5);
  assert.equal(hit.total, 5);
  assert.equal(hit.fullMatch, true);
  assert.equal(hit.blockedBy.length, 0);

  // Missing burst -> 4 of 5, nearMatch = true, fullMatch = false.
  const partial = evaluateStrategy(scalp, row({ burst: 1.1 }), regime('trend_up'), []);
  assert.equal(partial.passed, 4);
  assert.equal(partial.total, 5);
  assert.equal(partial.fullMatch, false);
  assert.equal(partial.nearMatch, true);

  // Chop guardrail trips -> blockedBy includes skipChop, fullMatch & nearMatch false.
  const chopped = evaluateStrategy(scalp, row(), regime('chop_skip'), []);
  assert.ok(chopped.blockedBy.includes('skipChop'));
  assert.equal(chopped.fullMatch, false);
  assert.equal(chopped.nearMatch, false);

  // SMC Sweep strategy requires a structural formation.
  const smc = DEFAULT_STRATEGIES.find((s) => s.id === 'strat-smc-sweep');
  assert.ok(smc);
  const smcHit = evaluateStrategy(smc, row(), regime('trend_up'), [formation('sweep_low')]);
  assert.equal(smcHit.fullMatch, true);
  const smcMiss = evaluateStrategy(smc, row(), regime('trend_up'), []);
  assert.equal(smcMiss.fullMatch, false);
});

test('strategyJournalStatsOf separates on-strategy vs off-strategy and per-version net PnL after fees', () => {
  const trades = [
    { id: 't1', coin: 'BTC', side: 'long', openedAt: 1, closedAt: 2, net: 120, price: 130, fees: 10, funding: 0, peak: 1000, entry: 60000, exit: 61000, plan: { size: 1, lot: 1, riskUsd: 60 }, levels: [], fills: [], tags: [] },
    { id: 't2', coin: 'SOL', side: 'long', openedAt: 3, closedAt: 4, net: -40, price: -35, fees: 5, funding: 0, peak: 1000, entry: 180, exit: 175, plan: { size: 1, lot: 1, riskUsd: 40 }, levels: [], fills: [], tags: [] },
    { id: 't3', coin: 'ETH', side: 'short', openedAt: 5, closedAt: 6, net: 180, price: 190, fees: 10, funding: 0, peak: 1000, entry: 3000, exit: 2900, plan: { size: 1, lot: 1, riskUsd: 60 }, levels: [], fills: [], tags: [] },
    { id: 't4', coin: 'DOGE', side: 'long', openedAt: 7, closedAt: 8, net: -90, price: -85, fees: 5, funding: 0, peak: 500, entry: 0.2, exit: 0.18, plan: null, levels: [], fills: [], tags: [] },
    { id: 't5', coin: 'AVAX', side: 'long', openedAt: 9, closedAt: 10, net: 15, price: 20, fees: 5, funding: 0, peak: 500, entry: 30, exit: 31, plan: null, levels: [], fills: [], tags: [] },
  ];
  const tags = {
    t1: { strategyId: 'strat-scalp-breakout', version: 'v1.0', adherence: 'on' },
    t2: { strategyId: 'strat-scalp-breakout', version: 'v1.0', adherence: 'on' },
    t3: { strategyId: 'strat-scalp-breakout', version: 'v1.1', adherence: 'on' },
    t4: { strategyId: 'strat-scalp-breakout', version: 'v1.1', adherence: 'off' },
  };
  const stats = strategyJournalStatsOf(trades, tags, DEFAULT_STRATEGIES);
  assert.equal(stats.onAll.count, 3);
  assert.equal(stats.onAll.net, 260);
  assert.equal(stats.offAll.count, 1);
  assert.equal(stats.offAll.net, -90);
  assert.equal(stats.untagged.count, 1);
  assert.equal(stats.untagged.net, 15);

  const scalpCard = stats.cards.find((c) => c.strategyId === 'strat-scalp-breakout');
  assert.ok(scalpCard);
  assert.equal(scalpCard.versions.length, 2);
  assert.equal(scalpCard.versions[0].version, 'v1.0');
  assert.equal(scalpCard.versions[0].on.net, 80);
  assert.equal(scalpCard.versions[1].version, 'v1.1');
  assert.equal(scalpCard.versions[1].on.net, 180);
  assert.equal(scalpCard.versions[1].off.net, -90);
});

test('evaluateScreenerAlerts fires presets, price cross one-shot, strategy match, and enforces cooldown', () => {
  const t0 = 1_700_000_000_000;
  const burstRule = buildPresetAlert('scalp_burst', null, 'al-burst', t0);
  const priceRule = {
    id: 'al-px',
    kind: 'price_cross',
    coin: 'SOL',
    label: 'SOL >= 179',
    price: 179,
    way: 'above',
    push: true,
    enabled: true,
    cooldownSec: 600,
    createdAt: t0,
    lastFired: {},
  };
  const stratRule = {
    id: 'al-strat',
    kind: 'strategy_match',
    coin: null,
    label: 'Scalp match',
    strategyId: 'strat-scalp-breakout',
    minVolumeUsd: 1_000_000,
    push: false,
    enabled: true,
    cooldownSec: 600,
    createdAt: t0,
    lastFired: {},
  };

  const sanitized = sanitizeScreenerAlerts([burstRule, priceRule, stratRule, { id: 'bad', kind: 'unknown' }]);
  assert.equal(sanitized.length, 3);

  const rows = [row()];
  const regimes = new Map([['SOL', regime('trend_up')]]);
  const formations = new Map([['SOL', [formation('sweep_low')]]]);

  const first = evaluateScreenerAlerts({
    rules: sanitized,
    rows,
    regimes,
    formations,
    strategies: DEFAULT_STRATEGIES,
    now: t0 + 10_000,
  });
  assert.equal(first.fired.length, 3);
  assert.equal(first.fired[0].kind, 'volume_burst');
  assert.equal(first.fired[1].kind, 'price_cross');
  assert.equal(first.fired[1].href, '/trade?market=SOL');
  assert.equal(first.fired[2].kind, 'strategy_match');
  assert.equal(first.fired[2].value, 5);
  assert.equal(first.fired[2].total, 5);

  // Price cross auto-disabled; burst & strategy in cooldown -> zero alerts 60s later.
  const second = evaluateScreenerAlerts({
    rules: first.nextRules,
    rows,
    regimes,
    formations,
    strategies: DEFAULT_STRATEGIES,
    now: t0 + 70_000,
  });
  assert.equal(second.fired.length, 0);
  assert.equal(first.nextRules.find((r) => r.id === 'al-px').enabled, false);

  // After cooldown passes, burst & strategy can fire again, while price_cross stays disabled.
  const third = evaluateScreenerAlerts({
    rules: second.nextRules,
    rows,
    regimes,
    formations,
    strategies: DEFAULT_STRATEGIES,
    now: t0 + 700_000,
  });
  assert.equal(third.fired.length, 2);
});
