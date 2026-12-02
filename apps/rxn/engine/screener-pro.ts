/**
 * Screener analytics: pure, deterministic market intelligence for choosing what to
 * trade today on Hyperliquid — In-Play ranking, BTC correlation & relative strength, 24h range position, reference-time
 * bounce moves, funding squeeze pressure, live observable setups, order-book liquidity walls with eat-time, squarified
 * treemap layout, and Today's Focus Plan (1–5 coins).
 *
 * Observable facts only: every figure comes strictly from live venue prices, candles, funding, OI, levels and
 * order books. Never forecasts direction, never fabricates backfitted winrates.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { CANDLE_MS, type Candle } from './movers.ts';
import type { NearLevel } from './near-level.ts';

// ---------- Helpers ----------

const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
const positive = (n: number | null | undefined): n is number => finite(n) && n > 0;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** Classes considered traditional / 24-7 non-crypto markets (HIP-3). */
export const TRADFI_CLASSES: readonly string[] = ['stocks', 'indices', 'commodities', 'fx'];
export const isTradfiClass = (cls: string | null | undefined): boolean => typeof cls === 'string' && TRADFI_CLASSES.includes(cls);

// ---------- Candle-derived micro-metrics ----------

export type CandleSummary = Readonly<{
  /** Current 5m candle open→close move, %. */
  move5m: number | null;
  /** 1-hour move derived from the 5m candle ~60 minutes ago to current price, %. */
  move1h: number | null;
  /** Current 5m candle USD volume. */
  vol5mUsd: number | null;
  /** Average 5m candle USD volume over the preceding 2 hours (24 closed candles). */
  avgVol5mUsd: number | null;
  /** High and low across the kept 24h candles. */
  dayHigh: number | null;
  dayLow: number | null;
  /** Current price position inside the 24h range: 0 = at day low, 1 = at day high. */
  rangePos: number | null;
  /** Downsampled close points for an inline sparkline (at most 32 points). */
  spark: readonly number[];
}>;

/** Extracts 5m/1h move, 5m USD volume pace, 24h high/low range position, and sparkline points from 5m candles. */
export function candleSummaryOf(candles: readonly Candle[] | null | undefined, price: number | null): CandleSummary {
  if (!candles || candles.length === 0) {
    return { move5m: null, move1h: null, vol5mUsd: null, avgVol5mUsd: null, dayHigh: null, dayLow: null, rangePos: null, spark: [] };
  }
  const last = candles[candles.length - 1]!;
  const livePrice = positive(price) ? price : positive(last[4]) ? last[4] : null;
  const move5m = positive(last[1]) && livePrice !== null ? ((livePrice - last[1]) / last[1]) * 100 : null;
  let move1h: number | null = null;
  if (livePrice !== null && candles.length >= 2) {
    const targetT = last[0] - 60 * 60_000;
    let base: Candle | null = null;
    for (let i = candles.length - 2; i >= 0; i -= 1) {
      const c = candles[i]!;
      base = c;
      if (c[0] <= targetT) break;
    }
    if (base && last[0] - base[0] >= 45 * 60_000 && positive(base[1])) {
      move1h = ((livePrice - base[1]) / base[1]) * 100;
    }
  }
  const vol5mUsd = positive(last[4]) && finite(last[5]) && last[5] >= 0 ? last[5] * last[4] : null;

  // Average 5m USD volume over up to 24 closed candles before the running one.
  const closedEnd = candles.length - 1;
  const baseStart = Math.max(0, closedEnd - 24);
  let baseUsdSum = 0;
  let baseCount = 0;
  for (let i = baseStart; i < closedEnd; i += 1) {
    const c = candles[i]!;
    if (positive(c[4]) && finite(c[5]) && c[5] >= 0) {
      baseUsdSum += c[5] * c[4];
      baseCount += 1;
    }
  }
  const avgVol5mUsd = baseCount >= 4 && baseUsdSum > 0 ? baseUsdSum / baseCount : null;

  let hi = -Infinity;
  let lo = Infinity;
  for (const c of candles) {
    if (positive(c[2]) && c[2] > hi) hi = c[2];
    if (positive(c[3]) && c[3] < lo) lo = c[3];
  }
  const dayHigh = Number.isFinite(hi) ? hi : null;
  const dayLow = Number.isFinite(lo) ? lo : null;
  const rangePos =
    dayHigh !== null && dayLow !== null && livePrice !== null && dayHigh > dayLow ? clamp((livePrice - dayLow) / (dayHigh - dayLow), 0, 1) : null;

  // Downsample closes to at most 32 points for crisp inline SVG sparklines.
  const MAX_POINTS = 32;
  const spark: number[] = [];
  if (candles.length <= MAX_POINTS) {
    for (const c of candles) if (positive(c[4])) spark.push(c[4]);
  } else {
    const step = (candles.length - 1) / (MAX_POINTS - 1);
    for (let i = 0; i < MAX_POINTS; i += 1) {
      const idx = Math.round(i * step);
      const px = candles[idx]![4];
      if (positive(px)) spark.push(px);
    }
  }
  return { move5m, move1h, vol5mUsd, avgVol5mUsd, dayHigh, dayLow, rangePos, spark };
}

/**
 * Pearson correlation (`-1..+1`) of 5-minute log/pct returns between a market and BTC over the latest overlapping
 * candles (up to `window` candles, minimum 8). Null when insufficient overlap or flat variance.
 */
export function btcCorrelationOf(coinCandles: readonly Candle[] | null | undefined, btcCandles: readonly Candle[] | null | undefined, window = 24): number | null {
  if (!coinCandles || !btcCandles || coinCandles.length < 9 || btcCandles.length < 9) return null;
  const btcByT = new Map<number, number>();
  const btcStart = Math.max(0, btcCandles.length - window - 4);
  for (let i = btcStart; i < btcCandles.length; i += 1) {
    const c = btcCandles[i]!;
    if (positive(c[4])) btcByT.set(c[0], c[4]);
  }
  const pairs: Array<readonly [number, number]> = [];
  const start = Math.max(0, coinCandles.length - window - 2);
  for (let i = start; i < coinCandles.length; i += 1) {
    const c = coinCandles[i]!;
    const b = btcByT.get(c[0]);
    if (b !== undefined && positive(c[4])) pairs.push([c[4], b]);
  }
  if (pairs.length < 9) return null;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 1; i < pairs.length; i += 1) {
    const [c0, b0] = pairs[i - 1]!;
    const [c1, b1] = pairs[i]!;
    xs.push((c1 - c0) / c0);
    ys.push((b1 - b0) / b0);
  }
  const n = xs.length;
  if (n < 8) return null;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i += 1) {
    mx += xs[i]!;
    my += ys[i]!;
  }
  mx /= n;
  my /= n;
  let num = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i]! - mx;
    const dy = ys[i]! - my;
    num += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  const denom = Math.sqrt(vx * vy);
  if (!(denom > 1e-12)) return null;
  return clamp(num / denom, -1, 1);
}

/**
 * Reference-point move (VolumeScreener's dip-bounce anchor): percent change from the market's price at `refTimeMs`
 * (the candle covering `refTimeMs`, using its `low` when `anchor === 'low'` or `open` by default) to `currentPrice`.
 */
export function refMoveOf(candles: readonly Candle[] | null | undefined, currentPrice: number | null, refTimeMs: number | null, anchor: 'open' | 'low' = 'open'): number | null {
  if (!candles || candles.length === 0 || !positive(currentPrice) || !positive(refTimeMs)) return null;
  let hit: Candle | null = null;
  for (const c of candles) {
    if (c[0] <= refTimeMs && refTimeMs < c[0] + CANDLE_MS) {
      hit = c;
      break;
    }
    if (c[0] >= refTimeMs) {
      hit = c;
      break;
    }
  }
  if (!hit) return null;
  const base = anchor === 'low' ? hit[3] : hit[1];
  if (!positive(base)) return null;
  return ((currentPrice - base) / base) * 100;
}

// ---------- Funding & In-Play Score ----------

/** Hourly funding thresholds marking crowded positioning (0.02%/h ≈ 175% APR). */
export const SQUEEZE_SHORT_FUNDING = -0.00015;
export const SQUEEZE_LONG_FUNDING = 0.00025;

export type SqueezeSide = 'short' | 'long' | null;

export function squeezeSideOf(funding1h: number | null): SqueezeSide {
  if (!finite(funding1h)) return null;
  if (funding1h <= SQUEEZE_SHORT_FUNDING) return 'short';
  if (funding1h >= SQUEEZE_LONG_FUNDING) return 'long';
  return null;
}

export type InPlayInput = Readonly<{
  volume: number;
  openInterest: number;
  change24h: number | null;
  change1h: number | null;
  oiChange: number | null;
  funding1h: number | null;
  natr: number | null;
  burst: number | null;
  rsVsBtc: number | null;
  corrBtc: number | null;
  nearLevelPct: number | null;
}>;

/**
 * Deterministic 0–100 "In Play" activity score for ranking markets worth watching right now.
 * Combines liquidity, directional movement, volume burst, volatility, BTC decoupling, OI growth, funding extremity,
 * and level proximity. Pure activity metric — never a buy/sell signal.
 */
export function inPlayScoreOf(m: InPlayInput): number {
  if (!(m.volume > 0)) return 0;
  // 1. Liquidity baseline (0..22): $100k ≈ 4, $1M ≈ 9, $10M ≈ 15, $100M+ ≈ 22.
  const liq = clamp((Math.log10(Math.max(10_000, m.volume)) - 4) * 5.5, 0, 22);
  // Thin-market penalty so $50k coins don't top the board.
  const thinFactor = m.volume < 250_000 ? 0.35 : m.volume < 1_000_000 ? 0.72 : 1;

  // 2. Price movement (0..22): 24h move + 1h impulse.
  const move24 = finite(m.change24h) ? clamp(Math.abs(m.change24h) * 1.15, 0, 16) : 0;
  const move1h = finite(m.change1h) ? clamp(Math.abs(m.change1h) * 2.0, 0, 6) : 0;

  // 3. Volume burst (0..18): 1.5x starts scoring, 4x+ saturates.
  const burst = finite(m.burst) && m.burst > 1.2 ? clamp((m.burst - 1.2) * 6.5, 0, 18) : 0;

  // 4. Volatility NATR (0..10)
  const vol = finite(m.natr) ? clamp(m.natr * 9, 0, 10) : 0;

  // 5. Decoupling from BTC (0..12): strong relative move vs BTC, extra when low correlation.
  let decouple = finite(m.rsVsBtc) ? clamp((Math.abs(m.rsVsBtc) - 2) * 1.1, 0, 9) : 0;
  if (finite(m.corrBtc) && m.corrBtc < 0.45 && finite(m.rsVsBtc) && Math.abs(m.rsVsBtc) >= 3) decouple += 3;

  // 6. Funding squeeze & OI expansion (0..8)
  const funding = finite(m.funding1h) ? clamp((Math.abs(m.funding1h) - 0.00005) * 22_000, 0, 5) : 0;
  const oi = finite(m.oiChange) && m.oiChange > 1 ? clamp(m.oiChange * 0.6, 0, 3) : 0;

  // 7. Proximity to multi-touch level (0..8)
  const lvl = finite(m.nearLevelPct) && m.nearLevelPct <= 2 ? clamp((2 - m.nearLevelPct) * 4, 0, 8) : 0;

  return Math.round(clamp((liq + move24 + move1h + burst + vol + decouple + funding + oi + lvl) * thinFactor, 0, 100));
}

// ---------- Market Pulse Ribbon ----------

export type PulseMarket = Readonly<{
  coin: string;
  symbol: string;
  cls: string | null;
  price: number | null;
  change: number | null;
  volume: number;
  openInterest: number;
  funding: number | null;
}>;

export type MarketPulse = Readonly<{
  btcPrice: number | null;
  btcChange: number | null;
  ethPrice: number | null;
  ethChange: number | null;
  advancing: number;
  declining: number;
  flat: number;
  breadthPct: number | null;
  totalVolume: number;
  totalOi: number;
  cryptoCount: number;
  tradfiCount: number;
  hottestFunding: Readonly<{ coin: string; symbol: string; funding: number }> | null;
  topMover: Readonly<{ coin: string; symbol: string; change: number }> | null;
}>;

export function marketPulseOf(rows: readonly PulseMarket[]): MarketPulse {
  let btcPrice: number | null = null;
  let btcChange: number | null = null;
  let ethPrice: number | null = null;
  let ethChange: number | null = null;
  let advancing = 0;
  let declining = 0;
  let flat = 0;
  let totalVolume = 0;
  let totalOi = 0;
  let cryptoCount = 0;
  let tradfiCount = 0;
  let hottestFunding: { coin: string; symbol: string; funding: number } | null = null;
  let topMover: { coin: string; symbol: string; change: number } | null = null;

  for (const r of rows) {
    totalVolume += finite(r.volume) ? r.volume : 0;
    totalOi += finite(r.openInterest) ? r.openInterest : 0;
    if (isTradfiClass(r.cls)) tradfiCount += 1;
    else cryptoCount += 1;

    if (r.coin === 'BTC') {
      btcPrice = r.price;
      btcChange = r.change;
    } else if (r.coin === 'ETH') {
      ethPrice = r.price;
      ethChange = r.change;
    }

    if (finite(r.change)) {
      if (r.change > 0.15) advancing += 1;
      else if (r.change < -0.15) declining += 1;
      else flat += 1;
    }

    if (r.openInterest >= 1_000_000 && finite(r.funding)) {
      if (!hottestFunding || Math.abs(r.funding) > Math.abs(hottestFunding.funding)) {
        hottestFunding = { coin: r.coin, symbol: r.symbol, funding: r.funding };
      }
    }
    if (r.volume >= 1_000_000 && finite(r.change)) {
      if (!topMover || Math.abs(r.change) > Math.abs(topMover.change)) {
        topMover = { coin: r.coin, symbol: r.symbol, change: r.change };
      }
    }
  }
  const active = advancing + declining;
  const breadthPct = active > 0 ? Math.round((advancing / active) * 100) : null;
  return {
    btcPrice,
    btcChange,
    ethPrice,
    ethChange,
    advancing,
    declining,
    flat,
    breadthPct,
    totalVolume,
    totalOi,
    cryptoCount,
    tradfiCount,
    hottestFunding,
    topMover,
  };
}

// ---------- Pro Enriched Row, Presets & Sorting ----------

export type ProRow = Readonly<{
  coin: string;
  symbol: string;
  name: string;
  cls: string | null;
  price: number | null;
  szDecimals: number;
  maxLeverage: number;
  change5m: number | null;
  change1h: number | null;
  change24h: number | null;
  refMove: number | null;
  volume: number;
  openInterest: number;
  oiChange: number | null;
  funding: number | null;
  fundingYear: number | null;
  squeeze: SqueezeSide;
  natr: number | null;
  burst: number | null;
  trades: number | null;
  corrBtc: number | null;
  rsVsBtc: number | null;
  rangePos: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  avgVol5mUsd: number | null;
  spark: readonly number[];
  nearLevel: NearLevel | null;
  inPlay: number;
  listedAt: number | null;
  fresh: boolean;
  favourite: boolean;
  pinned: boolean;
}>;

export const PRO_PRESETS = ['in_play', 'gainers', 'losers', 'level', 'burst', 'squeeze', 'decouple', 'tradfi', 'plan'] as const;
export type ProPreset = (typeof PRO_PRESETS)[number];

export const PRO_SORT_KEYS = [
  'inPlay',
  'symbol',
  'price',
  'change5m',
  'change1h',
  'change24h',
  'refMove',
  'rsVsBtc',
  'corrBtc',
  'volume',
  'burst',
  'natr',
  'openInterest',
  'oiChange',
  'funding',
  'nearLevel',
] as const;
export type ProSortKey = (typeof PRO_SORT_KEYS)[number];
export type ProSortDir = 'desc' | 'asc' | 'abs_desc';
export type ProSort = Readonly<{ key: ProSortKey; dir: ProSortDir }>;

/** Columns where sorting by absolute magnitude `|↓|` makes immediate trading sense. */
const ABS_COLUMNS: ReadonlySet<ProSortKey> = new Set(['change5m', 'change1h', 'change24h', 'refMove', 'rsVsBtc', 'funding', 'oiChange']);

/** Default sort for each 1-click strategy preset. */
export const PRESET_SORT: Readonly<Record<ProPreset, ProSort>> = {
  in_play: { key: 'inPlay', dir: 'desc' },
  gainers: { key: 'change24h', dir: 'desc' },
  losers: { key: 'change24h', dir: 'asc' },
  level: { key: 'nearLevel', dir: 'asc' },
  burst: { key: 'burst', dir: 'desc' },
  squeeze: { key: 'funding', dir: 'abs_desc' },
  decouple: { key: 'rsVsBtc', dir: 'abs_desc' },
  tradfi: { key: 'volume', dir: 'desc' },
  plan: { key: 'inPlay', dir: 'desc' },
};

/** Cycles column sort: desc -> asc -> abs_desc (for signed columns) -> desc. */
export function nextProSort(current: ProSort, key: ProSortKey): ProSort {
  if (current.key !== key) {
    if (key === 'symbol' || key === 'nearLevel' || key === 'corrBtc') return { key, dir: 'asc' };
    return { key, dir: 'desc' };
  }
  if (current.dir === 'desc') return { key, dir: 'asc' };
  if (current.dir === 'asc' && ABS_COLUMNS.has(key)) return { key, dir: 'abs_desc' };
  return { key, dir: 'desc' };
}

export type AssetScope = 'all' | 'crypto' | 'tradfi';

export type ProFilter = Readonly<{
  preset: ProPreset;
  scope: AssetScope;
  query: string;
  minVolume: number;
  minMove: number;
  onlyFavourites: boolean;
}>;

export const DEFAULT_PRO_FILTER: ProFilter = {
  preset: 'in_play',
  scope: 'all',
  query: '',
  minVolume: 1_000_000,
  minMove: 0,
  onlyFavourites: false,
};

/** Filters enriched rows according to the active 1-click preset, asset scope, liquidity/move floors and search query. */
export function filterProRows(rows: readonly ProRow[], f: ProFilter): ProRow[] {
  const q = f.query.trim().toLowerCase();
  return rows.filter((r) => {
    if (f.preset === 'plan') {
      if (!r.pinned) return false;
      if (q && !r.symbol.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q) && !r.coin.toLowerCase().includes(q)) return false;
      return true;
    }
    if (f.onlyFavourites && !r.favourite) return false;
    if (f.scope === 'crypto' && isTradfiClass(r.cls)) return false;
    if (f.scope === 'tradfi' && !isTradfiClass(r.cls)) return false;
    if (f.preset === 'tradfi' && !isTradfiClass(r.cls)) return false;

    const volFloor = f.preset === 'tradfi' ? 0 : f.minVolume;
    if (r.volume < volFloor) return false;
    if (f.minMove > 0 && (!finite(r.change24h) || Math.abs(r.change24h) < f.minMove)) return false;

    if (q && !r.symbol.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q) && !r.coin.toLowerCase().includes(q)) return false;

    switch (f.preset) {
      case 'gainers':
        return finite(r.change24h) && r.change24h > 0;
      case 'losers':
        return finite(r.change24h) && r.change24h < 0;
      case 'level':
        return r.nearLevel !== null && r.nearLevel.pct <= 2;
      case 'burst':
        return finite(r.burst) && r.burst >= 1.8;
      case 'squeeze':
        return r.openInterest >= 500_000 && r.squeeze !== null;
      case 'decouple':
        return finite(r.rsVsBtc) && Math.abs(r.rsVsBtc) >= 4;
      default:
        return true;
    }
  });
}

function metricVal(r: ProRow, key: Exclude<ProSortKey, 'symbol'>): number | null {
  if (key === 'nearLevel') return r.nearLevel ? r.nearLevel.pct : null;
  return r[key];
}

/** Sorts rows cleanly with pinned-first option and deterministic volume tie-breaker. Null values always go last. */
export function sortProRows(rows: readonly ProRow[], sort: ProSort, pinTop = false): ProRow[] {
  return [...rows].sort((a, b) => {
    if (pinTop && a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (sort.key === 'symbol') {
      const cmp = a.symbol.localeCompare(b.symbol);
      return sort.dir === 'asc' ? cmp : -cmp;
    }
    const ax = metricVal(a, sort.key);
    const bx = metricVal(b, sort.key);
    if (ax === null || bx === null) return ax === bx ? b.volume - a.volume : ax === null ? 1 : -1;
    if (sort.dir === 'abs_desc') {
      const diff = Math.abs(bx) - Math.abs(ax);
      return diff !== 0 ? diff : b.volume - a.volume;
    }
    const diff = sort.dir === 'asc' ? ax - bx : bx - ax;
    return diff !== 0 ? diff : b.volume - a.volume;
  });
}

// ---------- Live Setups Detector (Honest Alternative to Digash Formations) ----------

export type SetupKind = 'near_level' | 'volume_burst' | 'range_break' | 'funding_squeeze' | 'btc_decouple';
export type SetupHorizon = 'scalp' | 'intraday';

export type LiveSetup = Readonly<{
  id: string;
  coin: string;
  symbol: string;
  cls: string | null;
  kind: SetupKind;
  horizon: SetupHorizon;
  direction: 'up' | 'down' | 'neutral';
  strength: number;
  price: number | null;
  szDecimals: number;
  change24h: number | null;
  volume: number;
  openInterest: number;
  funding: number | null;
  natr: number | null;
  burst: number | null;
  corrBtc: number | null;
  rsVsBtc: number | null;
  nearLevel: NearLevel | null;
  rangePos: number | null;
}>;

/**
 * Scans liquid markets for real-time observable setups. Picks at most ONE primary setup per coin (strongest first)
 * so the feed never spams duplicate cards for the same ticker.
 */
export function detectLiveSetups(rows: readonly ProRow[], minVolume = 1_000_000, limit = 24): LiveSetup[] {
  const out: LiveSetup[] = [];
  for (const r of rows) {
    if (r.volume < minVolume) continue;
    const candidates: Array<{ kind: SetupKind; horizon: SetupHorizon; direction: 'up' | 'down' | 'neutral'; strength: number }> = [];

    // 1. Approaching multi-touch level (< 1.5%)
    if (r.nearLevel && r.nearLevel.pct <= 1.5 && r.nearLevel.touches >= 2) {
      const s = clamp(65 + (1.5 - r.nearLevel.pct) * 18 + Math.min(r.nearLevel.touches, 5) * 3, 0, 100);
      const dir = r.nearLevel.side === 'above' ? 'up' : r.nearLevel.side === 'below' ? 'down' : 'neutral';
      candidates.push({ kind: 'near_level', horizon: 'scalp', direction: dir, strength: Math.round(s) });
    }

    // 2. Volume burst (>= 2.5x 2h baseline)
    if (finite(r.burst) && r.burst >= 2.5) {
      const s = clamp(58 + (r.burst - 2.5) * 12 + (finite(r.change5m) ? Math.min(Math.abs(r.change5m) * 4, 14) : 0), 0, 100);
      const dir = finite(r.change5m) && r.change5m > 0.1 ? 'up' : finite(r.change5m) && r.change5m < -0.1 ? 'down' : 'neutral';
      candidates.push({ kind: 'volume_burst', horizon: 'scalp', direction: dir, strength: Math.round(s) });
    }

    // 3. Pressing 24h range extreme with directional move
    if (finite(r.rangePos) && finite(r.change24h) && Math.abs(r.change24h) >= 4 && (r.rangePos >= 0.93 || r.rangePos <= 0.07)) {
      const dir = r.rangePos >= 0.93 ? 'up' : 'down';
      const s = clamp(54 + Math.min(Math.abs(r.change24h) * 2.2, 30) + (finite(r.burst) && r.burst > 1.5 ? 10 : 0), 0, 100);
      candidates.push({ kind: 'range_break', horizon: 'intraday', direction: dir, strength: Math.round(s) });
    }

    // 4. Crowded funding squeeze pressure
    if (r.squeeze !== null && r.openInterest >= 1_000_000 && finite(r.funding)) {
      const s = clamp(55 + Math.abs(r.funding) * 100_000 + (finite(r.oiChange) && r.oiChange > 0 ? Math.min(r.oiChange * 2, 12) : 0), 0, 100);
      // Negative funding = crowded shorts (upward squeeze pressure); positive = crowded longs.
      const dir = r.squeeze === 'short' ? 'up' : 'down';
      candidates.push({ kind: 'funding_squeeze', horizon: 'intraday', direction: dir, strength: Math.round(s) });
    }

    // 5. Decoupling strongly from BTC
    if (finite(r.rsVsBtc) && Math.abs(r.rsVsBtc) >= 6 && r.volume >= 2_000_000 && (r.corrBtc === null || r.corrBtc < 0.55)) {
      const s = clamp(50 + Math.min(Math.abs(r.rsVsBtc) * 2.5, 35) + (r.corrBtc !== null && r.corrBtc < 0.3 ? 10 : 0), 0, 100);
      const dir = r.rsVsBtc > 0 ? 'up' : 'down';
      candidates.push({ kind: 'btc_decouple', horizon: 'intraday', direction: dir, strength: Math.round(s) });
    }

    if (candidates.length === 0) continue;
    candidates.sort((a, b) => b.strength - a.strength);
    const best = candidates[0]!;
    out.push({
      id: `${r.coin}:${best.kind}`,
      coin: r.coin,
      symbol: r.symbol,
      cls: r.cls,
      kind: best.kind,
      horizon: best.horizon,
      direction: best.direction,
      strength: best.strength,
      price: r.price,
      szDecimals: r.szDecimals,
      change24h: r.change24h,
      volume: r.volume,
      openInterest: r.openInterest,
      funding: r.funding,
      natr: r.natr,
      burst: r.burst,
      corrBtc: r.corrBtc,
      rsVsBtc: r.rsVsBtc,
      nearLevel: r.nearLevel,
      rangePos: r.rangePos,
    });
  }
  return out.sort((a, b) => b.strength - a.strength || b.volume - a.volume).slice(0, limit);
}

// ---------- Order Book Walls & Eat Time (Single-Coin Inspect) ----------

export type WallBookLevel = Readonly<{ price: number; size: number }>;

export type BookWall = Readonly<{
  side: 'bid' | 'ask';
  price: number;
  usd: number;
  /** Signed distance from mid price in % (positive = above mid, negative = below mid). */
  distPct: number;
  /** Estimated minutes to eat this wall at the coin's recent volume pace; null if volume unknown. */
  eatMin: number | null;
  /** Wall prominence tier relative to median level size: 1 (notable), 2 (strong), 3 (major). */
  tier: 1 | 2 | 3;
}>;

export type BookAnalysis = Readonly<{
  mid: number;
  spreadBps: number;
  bidDepthUsd: number;
  askDepthUsd: number;
  /** Bid share of visible depth, 0..100%. */
  bidSharePct: number;
  topAsks: readonly BookWall[];
  topBids: readonly BookWall[];
}>;

/**
 * Analyzes one inspected market's live `l2Book` for order-book imbalance, spread, and top Bid/Ask liquidity walls
 * with estimated eat-time (`eatMin`, based on recent 5m USD volume pace or 24h volume / 288 fallback).
 */
export function analyzeBookWalls(
  bids: readonly WallBookLevel[],
  asks: readonly WallBookLevel[],
  avgVol5mUsd: number | null,
  dayVolumeUsd: number,
  topN = 4,
): BookAnalysis | null {
  if (bids.length === 0 || asks.length === 0) return null;
  const bestBid = bids[0]!.price;
  const bestAsk = asks[0]!.price;
  if (!positive(bestBid) || !positive(bestAsk) || bestAsk <= bestBid) return null;
  const mid = (bestBid + bestAsk) / 2;
  const spreadBps = ((bestAsk - bestBid) / mid) * 10_000;

  const usdOf = (l: WallBookLevel) => l.price * l.size;
  const allUsds = [...bids, ...asks].map(usdOf).filter((u) => positive(u)).sort((a, b) => a - b);
  const medianUsd = allUsds.length > 0 ? allUsds[Math.floor(allUsds.length / 2)]! : 1;

  const volPerMinUsd = positive(avgVol5mUsd) ? avgVol5mUsd / 5 : positive(dayVolumeUsd) ? dayVolumeUsd / 1_440 : null;

  let bidDepthUsd = 0;
  for (const b of bids) bidDepthUsd += usdOf(b);
  let askDepthUsd = 0;
  for (const a of asks) askDepthUsd += usdOf(a);
  const total = bidDepthUsd + askDepthUsd;
  const bidSharePct = total > 0 ? Math.round((bidDepthUsd / total) * 100) : 50;

  const toWalls = (levels: readonly WallBookLevel[], side: 'bid' | 'ask'): BookWall[] =>
    levels
      .map((l) => {
        const usd = usdOf(l);
        const distPct = ((l.price - mid) / mid) * 100;
        const ratio = medianUsd > 0 ? usd / medianUsd : 1;
        const tier: 1 | 2 | 3 = ratio >= 5 ? 3 : ratio >= 2.5 ? 2 : 1;
        const eatMin = volPerMinUsd !== null && volPerMinUsd > 0 ? usd / volPerMinUsd : null;
        return { side, price: l.price, usd, distPct, eatMin, tier };
      })
      .sort((a, b) => b.usd - a.usd)
      .slice(0, topN)
      .sort((a, b) => (side === 'ask' ? b.price - a.price : b.price - a.price));

  return {
    mid,
    spreadBps,
    bidDepthUsd,
    askDepthUsd,
    bidSharePct,
    topAsks: toWalls(asks, 'ask'),
    topBids: toWalls(bids, 'bid'),
  };
}

// ---------- Squarified Treemap Layout (Interactive Heatmap) ----------

export type TreemapItem = Readonly<{ id: string; weight: number }>;
export type TreemapRect = Readonly<{ id: string; x: number; y: number; w: number; h: number }>;

/**
 * Deterministic squarified treemap layout in percentage space (`0..100` width × `0..100` height).
 * Produces clean, readable aspect ratios with zero overlapping tiles.
 */
export function squarifyTreemap(items: readonly TreemapItem[], width = 100, height = 100): TreemapRect[] {
  const valid = items
    .filter((i) => positive(i.weight))
    .slice()
    .sort((a, b) => b.weight - a.weight);
  if (valid.length === 0 || !(width > 0) || !(height > 0)) return [];

  const totalWeight = valid.reduce((acc, i) => acc + i.weight, 0);
  const totalArea = width * height;
  const scaled = valid.map((i) => ({ id: i.id, area: (i.weight / totalWeight) * totalArea }));

  const out: TreemapRect[] = [];
  let rx = 0;
  let ry = 0;
  let rw = width;
  let rh = height;
  let idx = 0;

  const worst = (row: readonly { area: number }[], side: number): number => {
    if (row.length === 0 || !(side > 0)) return Infinity;
    let sum = 0;
    let min = Infinity;
    let max = 0;
    for (const r of row) {
      sum += r.area;
      if (r.area < min) min = r.area;
      if (r.area > max) max = r.area;
    }
    const s2 = sum * sum;
    const w2 = side * side;
    return Math.max((w2 * max) / s2, s2 / (w2 * min));
  };

  while (idx < scaled.length && rw > 0.01 && rh > 0.01) {
    const horizontal = rw >= rh;
    const side = horizontal ? rh : rw;
    const row: { id: string; area: number }[] = [scaled[idx]!];
    idx += 1;
    let bestWorst = worst(row, side);
    while (idx < scaled.length) {
      const candidate = scaled[idx]!;
      const nextWorst = worst([...row, candidate], side);
      if (nextWorst <= bestWorst) {
        row.push(candidate);
        bestWorst = nextWorst;
        idx += 1;
      } else {
        break;
      }
    }
    const rowSum = row.reduce((acc, r) => acc + r.area, 0);
    const thick = side > 0 ? rowSum / side : 0;
    let cursor = 0;
    for (const r of row) {
      const len = thick > 0 ? r.area / thick : 0;
      if (horizontal) {
        out.push({ id: r.id, x: rx, y: ry + cursor, w: thick, h: len });
      } else {
        out.push({ id: r.id, x: rx + cursor, y: ry, w: len, h: thick });
      }
      cursor += len;
    }
    if (horizontal) {
      rx += thick;
      rw = Math.max(0, rw - thick);
    } else {
      ry += thick;
      rh = Math.max(0, rh - thick);
    }
  }
  return out;
}

// ---------- Today's Focus Plan (1–5 Pinned Coins) ----------

export const MAX_FOCUS = 5;
export const FOCUS_BIASES = ['long', 'short', 'watch'] as const;
export type FocusBias = (typeof FOCUS_BIASES)[number];

export const FOCUS_SETUPS = ['breakout', 'retest', 'burst', 'squeeze', 'trend', 'other'] as const;
export type FocusSetup = (typeof FOCUS_SETUPS)[number];

export type FocusItem = Readonly<{
  coin: string;
  bias: FocusBias;
  setup: FocusSetup;
  note: string;
  addedAt: number;
  refPrice: number | null;
}>;

const isBias = (v: unknown): v is FocusBias => typeof v === 'string' && (FOCUS_BIASES as readonly string[]).includes(v);
const isSetup = (v: unknown): v is FocusSetup => typeof v === 'string' && (FOCUS_SETUPS as readonly string[]).includes(v);
const isCoinName = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9:_-]{1,24}$/.test(v);

/** Sanitizes a saved Focus Plan list from device storage: at most `MAX_FOCUS` unique coins. */
export function parseFocusPlan(raw: unknown): FocusItem[] {
  if (!Array.isArray(raw)) return [];
  const out: FocusItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    if (!isCoinName(e.coin) || seen.has(e.coin)) continue;
    seen.add(e.coin);
    out.push({
      coin: e.coin,
      bias: isBias(e.bias) ? e.bias : 'watch',
      setup: isSetup(e.setup) ? e.setup : 'breakout',
      note: typeof e.note === 'string' ? e.note.trim().slice(0, 140) : '',
      addedAt: typeof e.addedAt === 'number' && Number.isFinite(e.addedAt) ? e.addedAt : 0,
      refPrice: typeof e.refPrice === 'number' && Number.isFinite(e.refPrice) && e.refPrice > 0 ? e.refPrice : null,
    });
    if (out.length >= MAX_FOCUS) break;
  }
  return out;
}

/** Inserts or updates a coin in Today's Focus Plan (capped at `MAX_FOCUS`). Returns `{ items, full }`. */
export function upsertFocusItem(
  items: readonly FocusItem[],
  next: FocusItem,
): Readonly<{ items: FocusItem[]; full: boolean }> {
  const clean: FocusItem = {
    ...next,
    note: next.note.trim().slice(0, 140),
  };
  const existing = items.findIndex((i) => i.coin === clean.coin);
  if (existing >= 0) {
    const copy = items.slice();
    copy[existing] = clean;
    return { items: copy, full: false };
  }
  if (items.length >= MAX_FOCUS) return { items: items.slice(), full: true };
  return { items: [clean, ...items], full: false };
}

/** Removes a coin from Today's Focus Plan. */
export const removeFocusItem = (items: readonly FocusItem[], coin: string): FocusItem[] => items.filter((i) => i.coin !== coin);
