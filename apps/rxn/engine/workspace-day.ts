/**
 * Trading Day Workspace analytics: deterministic market regime classification (trend vs clean range for grid bots vs
 * choppy skip), structural candle formations (liquidity sweep, break of structure, fair value gap, level retest,
 * volume burst, grid channel), customizable workspace lenses & visibility preferences, and the Morning / Auto-Scan
 * Day Brief combining live market state with RXN News headlines.
 *
 * Observable facts only: every number and zone is derived strictly from live candles, funding, levels and news.
 * Never fabricates winrates, never predicts direction, never advises buying or selling.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { CANDLE_MS, type Candle } from './movers.ts';
import type { ProRow } from './screener-pro.ts';

const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
const positive = (n: number | null | undefined): n is number => finite(n) && n > 0;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

// ---------- Trading Lenses & Workspace Customization ----------

export type TradingLens = 'plan' | 'scalper' | 'smart_money' | 'bots';
export const TRADING_LENSES: readonly TradingLens[] = ['plan', 'scalper', 'smart_money', 'bots'];

export type AutoScanMinutes = 0 | 5 | 15 | 30;
export const AUTO_SCAN_OPTIONS: readonly AutoScanMinutes[] = [0, 5, 15, 30];

export type BlockKey = 'pulse' | 'brief' | 'focus' | 'inspect';
export type ColKey = 'spark' | 'm5' | 'h1' | 'rsBtc' | 'burst' | 'natr' | 'oi' | 'funding' | 'level' | 'regime';

export type WorkspaceBlocks = Readonly<Record<BlockKey, boolean>>;
export type WorkspaceCols = Readonly<Record<ColKey, boolean>>;

export type WorkspacePrefs = Readonly<{
  lens: TradingLens;
  autoScanMin: AutoScanMinutes;
  /** When true, Day Brief collapses to a 1-line verdict & ticker strip so maximum table rows stay above the fold. */
  briefCompact: boolean;
  blocks: WorkspaceBlocks;
  cols: WorkspaceCols;
}>;

export const LENS_DEFAULTS: Readonly<Record<TradingLens, { blocks: WorkspaceBlocks; cols: WorkspaceCols }>> = {
  plan: {
    blocks: { pulse: true, brief: true, focus: true, inspect: true },
    cols: { spark: true, m5: false, h1: true, rsBtc: true, burst: false, natr: false, oi: false, funding: true, level: true, regime: true },
  },
  scalper: {
    blocks: { pulse: true, brief: false, focus: true, inspect: true },
    cols: { spark: true, m5: true, h1: true, rsBtc: true, burst: true, natr: true, oi: true, funding: true, level: true, regime: false },
  },
  smart_money: {
    blocks: { pulse: true, brief: true, focus: true, inspect: true },
    cols: { spark: true, m5: false, h1: true, rsBtc: true, burst: true, natr: false, oi: true, funding: true, level: true, regime: true },
  },
  bots: {
    blocks: { pulse: true, brief: true, focus: true, inspect: true },
    cols: { spark: true, m5: false, h1: true, rsBtc: false, burst: false, natr: true, oi: true, funding: true, level: true, regime: true },
  },
};

export const DEFAULT_WORKSPACE_PREFS: WorkspacePrefs = {
  lens: 'plan',
  autoScanMin: 15,
  briefCompact: false,
  blocks: LENS_DEFAULTS.plan.blocks,
  cols: LENS_DEFAULTS.plan.cols,
};

export function prefsForLens(lens: TradingLens, autoScanMin: AutoScanMinutes = 15, briefCompact = false): WorkspacePrefs {
  const d = LENS_DEFAULTS[lens];
  return { lens, autoScanMin, briefCompact, blocks: { ...d.blocks }, cols: { ...d.cols } };
}

export function sanitizeWorkspacePrefs(raw: unknown): WorkspacePrefs {
  if (!raw || typeof raw !== 'object') return DEFAULT_WORKSPACE_PREFS;
  const o = raw as Record<string, unknown>;
  const lens: TradingLens = TRADING_LENSES.includes(o.lens as TradingLens) ? (o.lens as TradingLens) : 'plan';
  const scanNum = Number(o.autoScanMin);
  const autoScanMin: AutoScanMinutes = AUTO_SCAN_OPTIONS.includes(scanNum as AutoScanMinutes) ? (scanNum as AutoScanMinutes) : 15;
  const briefCompact = typeof o.briefCompact === 'boolean' ? o.briefCompact : false;
  const def = LENS_DEFAULTS[lens];
  const rb = o.blocks && typeof o.blocks === 'object' ? (o.blocks as Record<string, unknown>) : {};
  const rc = o.cols && typeof o.cols === 'object' ? (o.cols as Record<string, unknown>) : {};
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  return {
    lens,
    autoScanMin,
    briefCompact,
    blocks: {
      pulse: bool(rb.pulse, def.blocks.pulse),
      brief: bool(rb.brief, def.blocks.brief),
      focus: bool(rb.focus, def.blocks.focus),
      inspect: bool(rb.inspect, def.blocks.inspect),
    },
    cols: {
      spark: bool(rc.spark, def.cols.spark),
      m5: bool(rc.m5, def.cols.m5),
      h1: bool(rc.h1, def.cols.h1),
      rsBtc: bool(rc.rsBtc, def.cols.rsBtc),
      burst: bool(rc.burst, def.cols.burst),
      natr: bool(rc.natr, def.cols.natr),
      oi: bool(rc.oi, def.cols.oi),
      funding: bool(rc.funding, def.cols.funding),
      level: bool(rc.level, def.cols.level),
      regime: bool(rc.regime, def.cols.regime),
    },
  };
}

// ---------- Candle Helpers ----------

/** Rolls 5-minute candles into 1-hour OHLCV candles (UTC hour aligned). */
export function rollHourly(candles5m: readonly Candle[]): Candle[] {
  const out: Candle[] = [];
  const H = 3_600_000;
  for (const c of candles5m) {
    const slot = Math.floor(c[0] / H) * H;
    const prev = out[out.length - 1];
    if (prev && prev[0] === slot) {
      out[out.length - 1] = [slot, prev[1], Math.max(prev[2], c[2]), Math.min(prev[3], c[3]), c[4], prev[5] + c[5], prev[6] + c[6]];
    } else {
      out.push([slot, c[1], c[2], c[3], c[4], c[5], c[6]]);
    }
  }
  return out;
}

// ---------- Coin Regime (Trend / Clean Grid Range / Chop Skip) ----------

export type CoinRegimeKind = 'trend_up' | 'trend_down' | 'range_grid' | 'chop_skip';
export type ToolFit = 'trend_setup' | 'grid_bot' | 'scalp_flow' | 'wait_skip';

export type CoinRegime = Readonly<{
  kind: CoinRegimeKind;
  /** Kaufman efficiency ratio over recent hourly bars (0 = pure chop/range, 1 = straight line). */
  efficiency: number;
  /** Suggested range bounds for range / grid evaluation (trimmed 10–90% envelope of recent bars). */
  channelLow: number | null;
  channelHigh: number | null;
  /** Full channel width as % of mid price. */
  channelPct: number | null;
  /** How many hourly bars touched either edge of the channel (within 18% of channel width). */
  edgeTouches: number;
  /** Observable workflow fit based strictly on regime & liquidity (never investment advice). */
  fit: ToolFit;
}>;

export function coinRegimeOf(
  candles5m: readonly Candle[] | null | undefined,
  price: number | null,
  natr: number | null,
  funding: number | null,
  volume: number,
  burst: number | null,
): CoinRegime {
  const empty: CoinRegime = { kind: 'chop_skip', efficiency: 0, channelLow: null, channelHigh: null, channelPct: null, edgeTouches: 0, fit: 'wait_skip' };
  if (!candles5m || candles5m.length < 36) return empty;
  const hourly = rollHourly(candles5m);
  if (hourly.length < 6) return empty;

  const win = hourly.slice(-16);
  const first = win[0]!;
  const last = win[win.length - 1]!;
  const live = positive(price) ? price : last[4];
  if (!positive(live) || !positive(first[1])) return empty;

  const netMove = live - first[1];
  const absNet = Math.abs(netMove);
  let path = 0;
  for (let i = 1; i < win.length; i += 1) {
    path += Math.abs(win[i]![4] - win[i - 1]![4]);
  }
  const efficiency = path > 0 ? clamp(absNet / path, 0, 1) : 0;
  const netPct = (netMove / first[1]) * 100;

  // Channel bounds over the window (exclude single extreme wick outlier if >= 10 bars)
  const highs = win.map((b) => b[2]).sort((a, b) => a - b);
  const lows = win.map((b) => b[3]).sort((a, b) => a - b);
  const trim = win.length >= 10 ? 1 : 0;
  const channelHigh = highs[highs.length - 1 - trim]!;
  const channelLow = lows[trim]!;
  const span = channelHigh - channelLow;
  const channelPct = live > 0 && span > 0 ? (span / live) * 100 : null;

  let edgeTouches = 0;
  if (span > 0) {
    const band = span * 0.18;
    for (const b of win) {
      if (b[2] >= channelHigh - band || b[3] <= channelLow + band) edgeTouches += 1;
    }
  }

  // Thin or completely dead markets -> wait/skip
  if (volume < 300_000 || (channelPct !== null && channelPct < 0.7)) {
    return { kind: 'chop_skip', efficiency, channelLow, channelHigh, channelPct, edgeTouches, fit: 'wait_skip' };
  }

  // Clean directional trend: high efficiency & meaningful net progress
  if (efficiency >= 0.38 && Math.abs(netPct) >= 2.2) {
    const kind: CoinRegimeKind = netMove > 0 ? 'trend_up' : 'trend_down';
    const fit: ToolFit = finite(burst) && burst >= 2.4 ? 'scalp_flow' : 'trend_setup';
    return { kind, efficiency, channelLow, channelHigh, channelPct, edgeTouches, fit };
  }

  // Clean range suitable for grid bots: low directional drift, healthy oscillation amplitude, calm funding, liquid
  const calmFunding = !finite(funding) || Math.abs(funding) <= 0.0002;
  const goodWidth = channelPct !== null && channelPct >= 1.5 && channelPct <= 11;
  const goodVol = !finite(natr) || (natr >= 0.16 && natr <= 1.8);
  if (efficiency <= 0.28 && Math.abs(netPct) <= 3.2 && goodWidth && edgeTouches >= 4 && calmFunding && goodVol && volume >= 1_000_000) {
    return { kind: 'range_grid', efficiency, channelLow, channelHigh, channelPct, edgeTouches, fit: 'grid_bot' };
  }

  // Fast burst inside noisy range -> scalp flow; otherwise honest wait/skip
  const fit: ToolFit = finite(burst) && burst >= 2.4 && volume >= 1_000_000 ? 'scalp_flow' : 'wait_skip';
  return { kind: 'chop_skip', efficiency, channelLow, channelHigh, channelPct, edgeTouches, fit };
}

// ---------- Structural Formations (Smart Money / Price Action / Scalp / Grid) ----------

export type FormationKind = 'sweep_low' | 'sweep_high' | 'bos_up' | 'bos_down' | 'fvg_up' | 'fvg_down' | 'level_retest' | 'scalp_burst' | 'grid_channel';

export type FormationHit = Readonly<{
  kind: FormationKind;
  side: 'up' | 'down' | 'range';
  frame: '5m' | '1h';
  /** Key reference price (swept level, broken swing, FVG mid, or channel mid). */
  levelPx: number;
  zoneLow: number;
  zoneHigh: number;
  /** Structural invalidation edge (observable geometric boundary, not financial advice). */
  invalidationPx: number;
  strength: 1 | 2 | 3;
}>;

/**
 * Detects observable structural formations from live 5m candles, near levels, and coin regime.
 * Returns formations ordered from strongest / most actionable first (deduplicated by kind).
 */
export function detectFormations(
  candles5m: readonly Candle[] | null | undefined,
  row: Pick<ProRow, 'price' | 'volume' | 'burst' | 'nearLevel' | 'natr'>,
  regime: CoinRegime,
): readonly FormationHit[] {
  const hits: FormationHit[] = [];
  const price = row.price;
  if (!positive(price) || !candles5m || candles5m.length < 24) return hits;

  const hourly = rollHourly(candles5m);
  // 1. Liquidity Sweep on latest 2 closed/running hourly bars against prior 12h swing high/low
  if (hourly.length >= 10) {
    const prior = hourly.slice(-14, -2);
    const recent = hourly.slice(-2);
    let swingHi = -Infinity;
    let swingLo = Infinity;
    for (const b of prior) {
      if (b[2] > swingHi) swingHi = b[2];
      if (b[3] < swingLo) swingLo = b[3];
    }
    const latest = recent[recent.length - 1]!;
    const prev = recent[0]!;
    const sweepCandleLow = prev[3] < swingLo && prev[4] > swingLo ? prev : latest[3] < swingLo && latest[4] > swingLo ? latest : null;
    if (sweepCandleLow && Number.isFinite(swingLo) && ((swingLo - sweepCandleLow[3]) / swingLo) * 100 >= 0.12) {
      hits.push({
        kind: 'sweep_low',
        side: 'up',
        frame: '1h',
        levelPx: swingLo,
        zoneLow: sweepCandleLow[3],
        zoneHigh: swingLo,
        invalidationPx: sweepCandleLow[3],
        strength: 3,
      });
    }
    const sweepCandleHigh = prev[2] > swingHi && prev[4] < swingHi ? prev : latest[2] > swingHi && latest[4] < swingHi ? latest : null;
    if (sweepCandleHigh && Number.isFinite(swingHi) && ((sweepCandleHigh[2] - swingHi) / swingHi) * 100 >= 0.12) {
      hits.push({
        kind: 'sweep_high',
        side: 'down',
        frame: '1h',
        levelPx: swingHi,
        zoneLow: swingHi,
        zoneHigh: sweepCandleHigh[2],
        invalidationPx: sweepCandleHigh[2],
        strength: 3,
      });
    }

    // 2. Break of Structure (BOS): decisive close past prior 12h swing high/low within 2.5% of breakout level
    if (Number.isFinite(swingHi) && latest[4] > swingHi * 1.0015 && ((latest[4] - swingHi) / swingHi) * 100 <= 3.5) {
      hits.push({
        kind: 'bos_up',
        side: 'up',
        frame: '1h',
        levelPx: swingHi,
        zoneLow: swingHi,
        zoneHigh: latest[4],
        invalidationPx: Math.min(prev[3], latest[3]),
        strength: row.burst !== null && row.burst >= 1.8 ? 3 : 2,
      });
    } else if (Number.isFinite(swingLo) && latest[4] < swingLo * 0.9985 && ((swingLo - latest[4]) / swingLo) * 100 <= 3.5) {
      hits.push({
        kind: 'bos_down',
        side: 'down',
        frame: '1h',
        levelPx: swingLo,
        zoneLow: latest[4],
        zoneHigh: swingLo,
        invalidationPx: Math.max(prev[2], latest[2]),
        strength: row.burst !== null && row.burst >= 1.8 ? 3 : 2,
      });
    }
  }

  // 3. Fair Value Gap (FVG) on recent 5m or 1h candles (unfilled 3-bar gap near price <= 2.2%)
  const fvgSource = hourly.length >= 6 ? hourly.slice(-8) : candles5m.slice(-14);
  const fvgFrame: '5m' | '1h' = hourly.length >= 6 ? '1h' : '5m';
  for (let i = fvgSource.length - 1; i >= 2; i -= 1) {
    const a = fvgSource[i - 2]!;
    const c = fvgSource[i]!;
    // Bullish FVG: gap between a.high and c.low, price still above/inside it
    if (c[3] > a[2] && ((c[3] - a[2]) / price) * 100 >= 0.25) {
      const mid = (a[2] + c[3]) / 2;
      const dist = (Math.abs(price - mid) / price) * 100;
      if (dist <= 2.4 && price >= a[2] * 0.998) {
        hits.push({
          kind: 'fvg_up',
          side: 'up',
          frame: fvgFrame,
          levelPx: mid,
          zoneLow: a[2],
          zoneHigh: c[3],
          invalidationPx: a[3],
          strength: dist <= 0.8 ? 3 : 2,
        });
        break;
      }
    }
    // Bearish FVG: gap between c.high and a.low, price still below/inside it
    if (a[3] > c[2] && ((a[3] - c[2]) / price) * 100 >= 0.25) {
      const mid = (c[2] + a[3]) / 2;
      const dist = (Math.abs(price - mid) / price) * 100;
      if (dist <= 2.4 && price <= a[3] * 1.002) {
        hits.push({
          kind: 'fvg_down',
          side: 'down',
          frame: fvgFrame,
          levelPx: mid,
          zoneLow: c[2],
          zoneHigh: a[3],
          invalidationPx: a[2],
          strength: dist <= 0.8 ? 3 : 2,
        });
        break;
      }
    }
  }

  // 4. Multi-touch level retest
  if (row.nearLevel && row.nearLevel.pct <= 1.5 && row.nearLevel.touches >= 2) {
    hits.push({
      kind: 'level_retest',
      side: row.nearLevel.side === 'below' ? 'up' : row.nearLevel.side === 'above' ? 'down' : 'range',
      frame: '1h',
      levelPx: row.nearLevel.price,
      zoneLow: row.nearLevel.low,
      zoneHigh: row.nearLevel.high,
      invalidationPx: row.nearLevel.side === 'below' ? row.nearLevel.low : row.nearLevel.high,
      strength: row.nearLevel.pct <= 0.45 ? 3 : 2,
    });
  }

  // 5. Volume burst scalp flow
  if (row.burst !== null && row.burst >= 2.2 && row.volume >= 1_000_000) {
    const last5 = candles5m[candles5m.length - 1]!;
    hits.push({
      kind: 'scalp_burst',
      side: last5[4] >= last5[1] ? 'up' : 'down',
      frame: '5m',
      levelPx: price,
      zoneLow: last5[3],
      zoneHigh: last5[2],
      invalidationPx: last5[4] >= last5[1] ? last5[3] : last5[2],
      strength: row.burst >= 3.5 ? 3 : 2,
    });
  }

  // 6. Clean range channel for Grid bots
  if (regime.kind === 'range_grid' && regime.channelLow !== null && regime.channelHigh !== null) {
    hits.push({
      kind: 'grid_channel',
      side: 'range',
      frame: '1h',
      levelPx: (regime.channelLow + regime.channelHigh) / 2,
      zoneLow: regime.channelLow,
      zoneHigh: regime.channelHigh,
      invalidationPx: regime.channelLow,
      strength: regime.edgeTouches >= 6 ? 3 : 2,
    });
  }

  return hits.sort((a, b) => b.strength - a.strength);
}

// ---------- News & Day Brief ----------

export type HeadlineKind = 'news' | 'macro' | 'earnings';

export type BriefHeadline = Readonly<{
  id: string;
  at: number;
  market: string | null;
  title: string;
  href: string;
  kind?: HeadlineKind;
  /**
   * How sure `at` is (a calendar line only): `exact` — a release at its published minute; `pre` / `post` — a company
   * reporting before the US open or after its close, at no published minute; `day` — the date alone. Only `exact` is a time.
   */
  timing?: 'exact' | 'pre' | 'post' | 'day';
}>;

export type MarketVerdict = 'trend_active' | 'range_bots' | 'chop_caution';

export type BriefCandidate = Readonly<{
  row: ProRow;
  regime: CoinRegime;
  formation: FormationHit | null;
  headline: BriefHeadline | null;
  score: number;
}>;

export type DayBrief = Readonly<{
  scannedAt: number;
  verdict: MarketVerdict;
  trendingCount: number;
  rangeGridCount: number;
  chopCount: number;
  formationCount: number;
  candidates: readonly BriefCandidate[];
  news: readonly (BriefHeadline & Readonly<{ row: ProRow | null }>)[] ;
}>;

const NEWS_MAX_AGE_MS = 14 * 86_400_000;

function matchHeadline(coin: string, symbol: string, headlines: readonly BriefHeadline[], now: number): BriefHeadline | null {
  const c = coin.toLowerCase();
  const s = symbol.toLowerCase();
  for (const h of headlines) {
    if (now - h.at > NEWS_MAX_AGE_MS) continue;
    if (h.market) {
      const m = h.market.toLowerCase();
      if (m === c || m === s || m.endsWith(`:${s}`)) return h;
    }
  }
  return null;
}

/**
 * Builds the deterministic Morning / Auto-Scan Day Brief tailored to the active trading lens.
 * Ranks 4 top candidates with observable regimes, formations, and matched news headlines.
 */
export function buildDayBrief(input: {
  rows: readonly ProRow[];
  regimes: ReadonlyMap<string, CoinRegime>;
  formations: ReadonlyMap<string, readonly FormationHit[]>;
  headlines: readonly BriefHeadline[];
  lens: TradingLens;
  scannedAt: number;
}): DayBrief {
  const { rows, regimes, formations, headlines, lens, scannedAt } = input;
  const liquid = rows.filter((r) => r.volume >= 1_000_000);
  let trendingCount = 0;
  let rangeGridCount = 0;
  let chopCount = 0;
  let formationCount = 0;

  const candidates: BriefCandidate[] = [];
  for (const row of liquid) {
    const regime = regimes.get(row.coin) ?? { kind: 'chop_skip' as const, efficiency: 0, channelLow: null, channelHigh: null, channelPct: null, edgeTouches: 0, fit: 'wait_skip' as const };
    const fList = formations.get(row.coin) ?? [];
    const topF = fList[0] ?? null;

    if (regime.kind === 'trend_up' || regime.kind === 'trend_down') trendingCount += 1;
    else if (regime.kind === 'range_grid') rangeGridCount += 1;
    else chopCount += 1;
    if (topF) formationCount += 1;

    const headline = matchHeadline(row.coin, row.symbol, headlines, scannedAt);

    // Score strictly according to active lens so each persona immediately sees what matters to them.
    let score = row.inPlay * 0.55;
    if (headline) score += 12;

    if (lens === 'bots') {
      if (regime.kind === 'range_grid') score += 45 + Math.min(18, regime.edgeTouches * 2.5);
      else score -= 35;
      if (topF?.kind === 'grid_channel') score += 12;
    } else if (lens === 'smart_money') {
      const smf = fList.find((x) => x.kind === 'sweep_low' || x.kind === 'sweep_high' || x.kind === 'bos_up' || x.kind === 'bos_down' || x.kind === 'fvg_up' || x.kind === 'fvg_down' || x.kind === 'level_retest');
      if (smf) score += 26 + smf.strength * 6;
      if (row.nearLevel && row.nearLevel.pct <= 1.2) score += 14;
      if (regime.kind === 'trend_up' || regime.kind === 'trend_down') score += 10;
    } else if (lens === 'scalper') {
      if (row.burst !== null && row.burst >= 2) score += 22 + Math.min(18, row.burst * 4);
      if (row.natr !== null) score += Math.min(14, row.natr * 10);
      if (row.nearLevel && row.nearLevel.pct <= 1) score += 12;
    } else {
      // 'plan' (Beginner / Day Plan): prefer clean trends or clean grid channels with clear levels, penalize chop!
      if (regime.kind === 'trend_up' || regime.kind === 'trend_down') score += 20;
      else if (regime.kind === 'range_grid') score += 14;
      else score -= 12;
      if (topF) score += 14 + topF.strength * 4;
      if (row.volume >= 10_000_000) score += 8;
    }

    const pickedFormation =
      lens === 'bots'
        ? fList.find((x) => x.kind === 'grid_channel') ?? topF
        : lens === 'smart_money'
          ? fList.find((x) => x.kind === 'sweep_low' || x.kind === 'sweep_high' || x.kind === 'bos_up' || x.kind === 'bos_down' || x.kind === 'fvg_up' || x.kind === 'fvg_down') ?? topF
          : topF;

    candidates.push({ row, regime, formation: pickedFormation, headline, score });
  }

  candidates.sort((a, b) => b.score - a.score || b.row.volume - a.row.volume);
  const topCandidates = candidates.slice(0, 4);

  const totalClassified = trendingCount + rangeGridCount + chopCount;
  let verdict: MarketVerdict = 'chop_caution';
  if (totalClassified > 0) {
    if (trendingCount >= Math.max(4, totalClassified * 0.28)) verdict = 'trend_active';
    else if (rangeGridCount >= Math.max(4, totalClassified * 0.25)) verdict = 'range_bots';
    else verdict = 'chop_caution';
  }

  // Pair recent headlines with live market rows for the News Pulse strip
  const byLower = new Map<string, ProRow>();
  for (const r of rows) {
    byLower.set(r.coin.toLowerCase(), r);
    if (!byLower.has(r.symbol.toLowerCase())) byLower.set(r.symbol.toLowerCase(), r);
  }
  const news = headlines
    .filter((h) => scannedAt - h.at <= NEWS_MAX_AGE_MS)
    .slice(0, 4)
    .map((h) => ({
      ...h,
      row: h.market ? (byLower.get(h.market.toLowerCase()) ?? null) : null,
    }));

  return {
    scannedAt,
    verdict,
    trendingCount,
    rangeGridCount,
    chopCount,
    formationCount,
    candidates: topCandidates,
    news,
  };
}

// ---------- Personal Journal Focus (Local, Deterministic, Zero Model) ----------

export type JournalTradeSample = Readonly<{
  coin: string;
  at: number;
  netUsd: number;
}>;

export type CoinJournalStat = Readonly<{
  coin: string;
  trades: number;
  wins: number;
  winRatePct: number;
  netUsd: number;
}>;

export type HourBlockKey = '00-04' | '04-08' | '08-12' | '12-16' | '16-20' | '20-24';

export type HourBlockStat = Readonly<{
  block: HourBlockKey;
  trades: number;
  netUsd: number;
}>;

export type JournalFocusSummary = Readonly<{
  totalTrades: number;
  winRatePct: number;
  netUsd: number;
  bestCoin: CoinJournalStat | null;
  weakCoin: CoinJournalStat | null;
  bestBlock: HourBlockStat | null;
  weakBlock: HourBlockStat | null;
  byCoin: Readonly<Record<string, CoinJournalStat>>;
}>;

const HOUR_BLOCKS: readonly HourBlockKey[] = ['00-04', '04-08', '08-12', '12-16', '16-20', '20-24'];

function hourBlockOf(ms: number, tzOffsetMin: number): HourBlockKey {
  const localMs = ms - tzOffsetMin * 60_000;
  const h = new Date(localMs).getUTCHours();
  return HOUR_BLOCKS[Math.min(5, Math.max(0, Math.floor(h / 4)))]!;
}

/**
 * Summarizes the trader's own closed trades (local Demo/Journal fills) into honest focus signals:
 * best/weakest market (>= 3 trades) and best/weakest 4-hour local window (>= 3 trades).
 * Runs 100% deterministically on device; never leaves the browser and never invents conclusions on tiny samples.
 */
export function journalFocusOf(
  trades: readonly JournalTradeSample[],
  tzOffsetMin = 0,
): JournalFocusSummary | null {
  const clean = trades.filter((t) => typeof t.coin === 'string' && t.coin.length > 0 && finite(t.at) && finite(t.netUsd));
  if (clean.length < 3) return null;

  let totalWins = 0;
  let totalNet = 0;
  const coinAcc = new Map<string, { trades: number; wins: number; net: number }>();
  const blockAcc = new Map<HourBlockKey, { trades: number; net: number }>();

  for (const t of clean) {
    const key = t.coin.toUpperCase();
    totalNet += t.netUsd;
    if (t.netUsd > 0) totalWins += 1;

    const c = coinAcc.get(key) ?? { trades: 0, wins: 0, net: 0 };
    c.trades += 1;
    if (t.netUsd > 0) c.wins += 1;
    c.net += t.netUsd;
    coinAcc.set(key, c);

    const bKey = hourBlockOf(t.at, tzOffsetMin);
    const b = blockAcc.get(bKey) ?? { trades: 0, net: 0 };
    b.trades += 1;
    b.net += t.netUsd;
    blockAcc.set(bKey, b);
  }

  const byCoin: Record<string, CoinJournalStat> = {};
  let bestCoin: CoinJournalStat | null = null;
  let weakCoin: CoinJournalStat | null = null;

  for (const [coin, a] of coinAcc) {
    const stat: CoinJournalStat = {
      coin,
      trades: a.trades,
      wins: a.wins,
      winRatePct: Math.round((a.wins / a.trades) * 100),
      netUsd: Math.round(a.net * 100) / 100,
    };
    if (a.trades >= 2) byCoin[coin] = stat;
    if (a.trades >= 3 && stat.netUsd > 0 && (!bestCoin || stat.netUsd > bestCoin.netUsd)) {
      bestCoin = stat;
    }
    if (a.trades >= 3 && stat.netUsd < 0 && (!weakCoin || stat.netUsd < weakCoin.netUsd)) {
      weakCoin = stat;
    }
  }

  let bestBlock: HourBlockStat | null = null;
  let weakBlock: HourBlockStat | null = null;
  for (const [block, b] of blockAcc) {
    const netUsd = Math.round(b.net * 100) / 100;
    if (b.trades >= 3 && netUsd > 0 && (!bestBlock || netUsd > bestBlock.netUsd)) {
      bestBlock = { block, trades: b.trades, netUsd };
    }
    if (b.trades >= 3 && netUsd < 0 && (!weakBlock || netUsd < weakBlock.netUsd)) {
      weakBlock = { block, trades: b.trades, netUsd };
    }
  }

  return {
    totalTrades: clean.length,
    winRatePct: Math.round((totalWins / clean.length) * 100),
    netUsd: Math.round(totalNet * 100) / 100,
    bestCoin,
    weakCoin,
    bestBlock,
    weakBlock,
    byCoin,
  };
}
