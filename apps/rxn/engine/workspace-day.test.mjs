import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CANDLE_MS } from './movers.ts';
import {
  buildDayBrief,
  coinRegimeOf,
  DEFAULT_WORKSPACE_PREFS,
  detectFormations,
  prefsForLens,
  rollHourly,
  sanitizeWorkspacePrefs,
} from './workspace-day.ts';

const T0 = Date.UTC(2026, 10, 29, 0, 0, 0);

function make5mFromHourly(hourlySpecs) {
  const out = [];
  for (let h = 0; h < hourlySpecs.length; h += 1) {
    const [o, hi, lo, c, vol = 100] = hourlySpecs[h];
    const baseT = T0 + h * 3_600_000;
    for (let k = 0; k < 12; k += 1) {
      const t = baseT + k * CANDLE_MS;
      const frac0 = k / 12;
      const frac1 = (k + 1) / 12;
      const bo = o + (c - o) * frac0;
      const bc = o + (c - o) * frac1;
      const bhi = k === 4 ? hi : Math.max(bo, bc);
      const blo = k === 7 ? lo : Math.min(bo, bc);
      out.push([t, bo, bhi, blo, bc, vol / 12, 10]);
    }
  }
  return out;
}

test('rollHourly aggregates 5m candles into exact UTC hourly bars', () => {
  const c5 = make5mFromHourly([
    [100, 105, 98, 104, 120],
    [104, 110, 103, 109, 240],
  ]);
  const h1 = rollHourly(c5);
  assert.equal(h1.length, 2);
  assert.equal(h1[0][1], 100);
  assert.equal(h1[0][2], 105);
  assert.equal(h1[0][3], 98);
  assert.equal(h1[0][4], 104);
  assert.ok(Math.abs(h1[0][5] - 120) < 1e-6);
});

test('coinRegimeOf distinguishes clean trend, clean grid range, and thin/chop skip', () => {
  // Clean upward trend: 100 -> 114 monotonically
  const trendBars = make5mFromHourly(Array.from({ length: 14 }, (_, i) => [100 + i, 101.2 + i, 99.6 + i, 101 + i]));
  const trend = coinRegimeOf(trendBars, 114, 0.5, 0.0001, 50_000_000, 1.4);
  assert.equal(trend.kind, 'trend_up');
  assert.equal(trend.fit, 'trend_setup');

  // Clean oscillating range around 100 (98..102 -> 4% channel width, many touches, flat net move)
  const rangeSpecs = Array.from({ length: 14 }, (_, i) =>
    i % 2 === 0 ? [98.6, 102.1, 98.0, 101.5] : [101.5, 102.0, 97.9, 98.7],
  );
  const rangeBars = make5mFromHourly(rangeSpecs);
  const range = coinRegimeOf(rangeBars, 99.2, 0.45, 0.00005, 25_000_000, 1.0);
  assert.equal(range.kind, 'range_grid');
  assert.equal(range.fit, 'grid_bot');
  assert.ok(range.channelLow !== null && range.channelHigh !== null && range.channelHigh > range.channelLow);

  // Thin market -> honest wait/skip
  const thin = coinRegimeOf(trendBars, 114, 0.5, 0.0001, 80_000, 1.0);
  assert.equal(thin.kind, 'chop_skip');
  assert.equal(thin.fit, 'wait_skip');
});

test('detectFormations finds Smart Money liquidity sweep, BOS, and FVG cleanly', () => {
  // Prior 10h low around 100, then latest bar sweeps down to 99.2 and closes back at 101.2
  const specs = [
    ...Array.from({ length: 10 }, () => [101, 103, 100.0, 101.5]),
    [101.5, 102.0, 100.2, 101.0],
    [101.0, 101.8, 99.2, 101.4],
  ];
  const c5 = make5mFromHourly(specs);
  const regime = coinRegimeOf(c5, 101.4, 0.4, 0.0001, 20_000_000, 1.2);
  const hits = detectFormations(c5, { price: 101.4, volume: 20_000_000, burst: 1.2, nearLevel: null, natr: 0.4 }, regime);
  assert.ok(hits.some((h) => h.kind === 'sweep_low' && h.side === 'up'), `expected sweep_low, got ${JSON.stringify(hits)}`);

  // Bullish FVG: bar i-2 high 100, bar i-1 surge 100->105, bar i low 102.5 -> gap 100..102.5
  const fvgSpecs = [
    ...Array.from({ length: 8 }, () => [99, 100.0, 98.5, 99.5]),
    [99.5, 105.5, 99.4, 105.0],
    [105.0, 105.2, 102.5, 103.0],
  ];
  const fvgC5 = make5mFromHourly(fvgSpecs);
  const fvgRegime = coinRegimeOf(fvgC5, 103.0, 0.6, 0.0001, 20_000_000, 2.5);
  const fvgHits = detectFormations(fvgC5, { price: 103.0, volume: 20_000_000, burst: 2.5, nearLevel: null, natr: 0.6 }, fvgRegime);
  assert.ok(fvgHits.some((h) => h.kind === 'fvg_up'), 'expected bullish FVG');
  assert.ok(fvgHits.some((h) => h.kind === 'bos_up'), 'expected bullish BOS');
  assert.ok(fvgHits.some((h) => h.kind === 'scalp_burst'), 'expected scalp_burst');
});

test('buildDayBrief prioritizes lens-matched markets and links RXN news headlines', () => {
  const mkRow = (coin, volume, inPlay, change24h) => ({
    coin,
    symbol: coin,
    name: coin,
    cls: 'crypto',
    price: 100,
    szDecimals: 2,
    maxLeverage: 20,
    change5m: 0.2,
    change1h: 1.1,
    change24h,
    refMove: null,
    volume,
    openInterest: volume * 0.4,
    oiChange: null,
    funding: 0.0001,
    fundingYear: 0.87,
    squeeze: null,
    natr: 0.5,
    burst: 1.2,
    trades: 2000,
    corrBtc: 0.3,
    rsVsBtc: 4,
    rangePos: 0.6,
    dayHigh: 105,
    dayLow: 95,
    avgVol5mUsd: 100_000,
    spark: [98, 99, 100],
    nearLevel: null,
    inPlay,
    listedAt: null,
    fresh: false,
    favourite: false,
    pinned: false,
  });

  const rows = [mkRow('SOL', 80_000_000, 72, 6), mkRow('ARB', 40_000_000, 52, 0.4)];
  const regimes = new Map([
    ['SOL', { kind: 'trend_up', efficiency: 0.6, channelLow: 95, channelHigh: 105, channelPct: 10, edgeTouches: 2, fit: 'trend_setup' }],
    ['ARB', { kind: 'range_grid', efficiency: 0.14, channelLow: 98, channelHigh: 102, channelPct: 4, edgeTouches: 7, fit: 'grid_bot' }],
  ]);
  const formations = new Map([
    ['SOL', [{ kind: 'bos_up', side: 'up', frame: '1h', levelPx: 99, zoneLow: 99, zoneHigh: 101, invalidationPx: 97, strength: 3 }]],
    ['ARB', [{ kind: 'grid_channel', side: 'range', frame: '1h', levelPx: 100, zoneLow: 98, zoneHigh: 102, invalidationPx: 98, strength: 3 }]],
  ]);
  const headlines = [{ id: 'sol-break', at: T0 + 10_000, market: 'SOL', title: 'SOL network upgrade goes live', href: '/news/sol-break' }];

  const botsBrief = buildDayBrief({ rows, regimes, formations, headlines, lens: 'bots', scannedAt: T0 + 20_000 });
  assert.equal(botsBrief.candidates[0].row.coin, 'ARB', 'bots lens ranks range_grid coin first');
  assert.equal(botsBrief.news.length, 1);
  assert.equal(botsBrief.news[0].row?.coin, 'SOL');

  const smBrief = buildDayBrief({ rows, regimes, formations, headlines, lens: 'smart_money', scannedAt: T0 + 20_000 });
  assert.equal(smBrief.candidates[0].row.coin, 'SOL', 'smart_money lens ranks BOS + news coin first');
  assert.equal(smBrief.candidates[0].headline?.id, 'sol-break');
});

test('sanitizeWorkspacePrefs falls back safely and applies lens defaults', () => {
  assert.deepEqual(sanitizeWorkspacePrefs(null), DEFAULT_WORKSPACE_PREFS);
  const custom = sanitizeWorkspacePrefs({ lens: 'scalper', autoScanMin: 5, blocks: { brief: true }, cols: { oi: false } });
  assert.equal(custom.lens, 'scalper');
  assert.equal(custom.autoScanMin, 5);
  assert.equal(custom.blocks.brief, true);
  assert.equal(custom.cols.oi, false);
  assert.equal(custom.cols.burst, true, 'keeps scalper lens default for unspecified cols');
  assert.equal(prefsForLens('bots', 30).autoScanMin, 30);
});
