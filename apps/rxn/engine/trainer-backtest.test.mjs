import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STRATEGIES } from './strategies.ts';
import {
  backtestUserStrategy,
  closeTrainerPosition,
  initTrainerSession,
  openTrainerPosition,
  sanitizeTrainerTrades,
  stepTrainer,
  trainerLevelsAt,
  trainerSummaryOf,
} from './trainer-backtest.ts';

function synthCandles(count, startPx = 100, stepMs = 300_000) {
  const t0 = Date.UTC(2026, 10, 15, 0, 0, 0);
  const out = [];
  let px = startPx;
  for (let i = 0; i < count; i += 1) {
    // Oscillate then trend up cleanly to trigger levels & breakouts
    const drift = i < 70 ? Math.sin(i / 4) * 0.6 : i < 120 ? 0.35 + Math.sin(i / 3) * 0.25 : -0.25 + Math.cos(i / 4) * 0.3;
    const o = px;
    const c = Math.max(10, o + drift);
    const h = Math.max(o, c) + 0.35;
    const l = Math.min(o, c) - 0.35;
    const vol = i % 15 === 0 ? 500_000 : 120_000;
    out.push([t0 + i * stepMs, o, h, l, c, vol, 80]);
    px = c;
  }
  return out;
}

test('Trainer session steps bar-by-bar, charges real Hyperliquid + RXN fees & slippage, and triggers TP/SL conservatively', () => {
  const candles = synthCandles(90, 100);
  // Make bar 52 hit both SL (98) and TP (105) -> SL must win conservatively!
  candles[52] = [candles[52][0], 100, 106, 97, 104, 200_000, 100];
  let st = initTrainerSession({ coin: 'BTC', candles, startCursor: 50, startEquityUsd: 10_000 });
  assert.equal(st.cursor, 50);
  assert.equal(st.cashUsd, 10_000);

  // Open long with SL 98, TP 105
  st = openTrainerPosition(st, {
    side: 'long',
    marginUsd: 1_000,
    leverage: 5,
    stopPx: 98,
    targetPx: 105,
    strategyId: 'strat-scalp-breakout',
    strategyVersion: 'v1.0',
    note: 'Breakout test',
  });
  assert.ok(st.position);
  assert.ok(st.position.entryFeeUsd > 0);
  assert.ok(st.cashUsd < 9_000);

  // Step 2 bars -> bar 52 hits both SL & TP, conservative rule closes at SL
  st = stepTrainer(st, 2);
  assert.equal(st.position, null);
  assert.equal(st.trades.length, 1);
  assert.equal(st.trades[0].reason, 'sl');
  assert.ok(st.trades[0].netUsd < 0);
  assert.ok(st.trades[0].feesUsd > 0);

  // Open short and close manually after 3 bars
  st = openTrainerPosition(st, { side: 'short', marginUsd: 500, leverage: 3 });
  st = stepTrainer(st, 3);
  st = closeTrainerPosition(st, 'manual');
  assert.equal(st.trades.length, 2);

  const sum = trainerSummaryOf(st.trades, 10_000);
  assert.equal(sum.trades, 2);
  assert.ok(sum.feesUsd > 0);
  assert.ok(sum.slippageUsd > 0);

  // Round-trip sanitize
  const cleaned = sanitizeTrainerTrades(JSON.parse(JSON.stringify(st.trades)));
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].strategyId, 'strat-scalp-breakout');

  // Past-only auto-levels never throw and ignore future bars
  const lvls = trainerLevelsAt(candles, 60, '1h');
  assert.ok(Array.isArray(lvls));
});

test('backtestUserStrategy simulates custom strategies with zero lookahead, fees, and honest simulated flag', () => {
  const candles = synthCandles(260, 100, 300_000);
  const strat = {
    ...DEFAULT_STRATEGIES[0],
    entry: {
      ...DEFAULT_STRATEGIES[0].entry,
      minVolumeUsd: 1_000_000,
      minBurst: null,
      nearLevelMaxPct: null,
      allowedRegimes: ['trend_up', 'trend_down'],
      requiredFormations: [],
    },
    avoid: {
      ...DEFAULT_STRATEGIES[0].avoid,
      skipChop: true,
    },
  };
  const report = backtestUserStrategy({
    strategy: strat,
    coin: 'BTC',
    interval: '5m',
    candles,
    volume24hUsd: 80_000_000,
    riskUsd: 100,
    rrTarget: 2,
    maxHoldBars: 30,
  });

  assert.equal(report.simulated, true);
  assert.equal(report.coin, 'BTC');
  assert.ok(report.barsTested > 150);
  assert.ok(report.trades.length >= 1, 'Expected at least 1 simulated trade on trending candles');
  assert.ok(report.feesUsd > 0);
  assert.ok(report.slippageUsd > 0);
  assert.equal(report.equityCurve.length, report.trades.length + 1);

  // Zero-lookahead proof: altering future bars after bar 130 must never alter past levels or earlier trade entries
  const mutated = candles.map((c, idx) => (idx > 130 ? [c[0], c[1] * 2, c[2] * 2, c[3] * 2, c[4] * 2, c[5], c[6]] : c));
  assert.deepEqual(trainerLevelsAt(candles, 130, '1h'), trainerLevelsAt(mutated, 130, '1h'));
  const reportMut = backtestUserStrategy({
    strategy: strat,
    coin: 'BTC',
    interval: '5m',
    candles: mutated,
    volume24hUsd: 80_000_000,
    riskUsd: 100,
    rrTarget: 2,
    maxHoldBars: 30,
  });
  const cutoffT = candles[130][0];
  const earlyA = report.trades.filter((t) => t.closedAt <= cutoffT);
  const earlyB = reportMut.trades.filter((t) => t.closedAt <= cutoffT);
  assert.deepEqual(earlyA, earlyB);
});
