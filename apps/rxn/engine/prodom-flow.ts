/**
 * Pro scalper order-flow math (RXN Pro DOM v2): pure, deterministic calculations for Pull & Stack liquidity deltas,
 * wall lifetime & eating progress, diagonal footprint imbalances (ATAS/Flowsurface style), historical candle-to-cluster
 * backfill profiles, and rolling DOM liquidity heatmap slices.
 *
 * Pure: relative imports only, so `node --test` imports this module directly with zero browser or React dependencies.
 */

import type { DomSide } from "./dom.ts";
import { fineKey, rowPrice, type Step, type Traded } from "./prodom.ts";

const positive = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/* ---------------------------------------------------------------- Pull & Stack (Jigsaw / Quantower) -- */

export type PullStackEntry = Readonly<{ delta: number; side: DomSide; at: number }>;
export type PullStackState = Readonly<{
  prevBids: ReadonlyMap<number, number>;
  prevAsks: ReadonlyMap<number, number>;
  events: ReadonlyMap<number, PullStackEntry>;
}>;

export const PULL_STACK_DECAY_MS = 2_800;
export const EMPTY_PULL_STACK: PullStackState = { prevBids: new Map(), prevAsks: new Map(), events: new Map() };

/**
 * Tracks resting liquidity additions (Stack: delta > 0) and removals (Pull: delta < 0) per price row between book
 * updates, keeping recent flashes alive for `decayMs` while accumulating rapid successive changes on the same row.
 */
export function trackPullStack(
  state: PullStackState,
  bids: ReadonlyMap<number, number>,
  asks: ReadonlyMap<number, number>,
  now: number,
  decayMs: number = PULL_STACK_DECAY_MS,
): PullStackState {
  const events = new Map<number, PullStackEntry>();
  for (const [k, ev] of state.events) {
    if (now - ev.at < decayMs) events.set(k, ev);
  }
  const hasPrev = state.prevBids.size > 0 || state.prevAsks.size > 0;
  if (hasPrev) {
    const diffSide = (prev: ReadonlyMap<number, number>, curr: ReadonlyMap<number, number>, side: DomSide) => {
      const keys = new Set<number>([...prev.keys(), ...curr.keys()]);
      for (const k of keys) {
        const before = prev.get(k) ?? 0;
        const after = curr.get(k) ?? 0;
        const delta = after - before;
        if (Math.abs(delta) <= 1e-12) continue;
        /* Ignore tiny sub-1% noise fluctuations when level already existed. */
        if (before > 0 && Math.abs(delta) / before < 0.02) continue;
        const existing = events.get(k);
        const combined = existing && existing.side === side && now - existing.at < decayMs ? existing.delta + delta : delta;
        if (Math.abs(combined) > 1e-12) events.set(k, { delta: combined, side, at: now });
      }
    };
    diffSide(state.prevBids, bids, "buy");
    diffSide(state.prevAsks, asks, "sell");
  }
  return { prevBids: new Map(bids), prevAsks: new Map(asks), events };
}

/* ---------------------------------------------------------------- Wall lifetime & eating progress -- */

export type WallInfo = Readonly<{
  key: number;
  side: DomSide;
  firstSeenAt: number;
  peakSize: number;
  currentSize: number;
  /** How much of the wall's peak resting size has been eaten/pulled so far, 0..100. */
  eatenPct: number;
  /** How long this wall has stood continuously, ms. */
  ageMs: number;
}>;

export type WallTracker = ReadonlyMap<number, Readonly<{ side: DomSide; firstSeenAt: number; peakSize: number; lastSeenAt: number }>>;
export const EMPTY_WALLS: WallTracker = new Map();
/** Grace window before forgetting a wall that momentarily flickered under threshold, ms. */
export const WALL_FORGET_MS = 1_500;

/**
 * Updates live density walls: tracks when each wall first appeared, its peak resting size, and how much of it has
 * been eaten (0..100%). Distinguishes persistent real walls (minutes old) from transient spoof flashes (< 2 s).
 */
export function updateWallTracker(
  prev: WallTracker,
  bids: ReadonlyMap<number, number>,
  asks: ReadonlyMap<number, number>,
  step: Step,
  thresholdUsd: number | null,
  now: number,
): Readonly<{ tracker: WallTracker; info: ReadonlyMap<number, WallInfo> }> {
  const tracker = new Map<number, Readonly<{ side: DomSide; firstSeenAt: number; peakSize: number; lastSeenAt: number }>>();
  const info = new Map<number, WallInfo>();
  if (thresholdUsd === null || !(thresholdUsd > 0)) return { tracker, info };

  const scan = (rows: ReadonlyMap<number, number>, side: DomSide) => {
    for (const [k, size] of rows) {
      if (!positive(size)) continue;
      const usd = size * rowPrice(k, step);
      const old = prev.get(k);
      const isWall = usd >= thresholdUsd;
      /* Keep tracking a wall being actively eaten down to 20% of threshold so scalpers see the break-through! */
      const eating = !isWall && old !== undefined && old.side === side && usd >= thresholdUsd * 0.2;
      if (!isWall && !eating) continue;
      const firstSeenAt = old && old.side === side ? old.firstSeenAt : now;
      const peakSize = old && old.side === side ? Math.max(old.peakSize, size) : size;
      tracker.set(k, { side, firstSeenAt, peakSize, lastSeenAt: now });
      const eatenPct = peakSize > 0 ? Math.max(0, Math.min(100, Math.round((1 - size / peakSize) * 100))) : 0;
      info.set(k, { key: k, side, firstSeenAt, peakSize, currentSize: size, eatenPct, ageMs: Math.max(0, now - firstSeenAt) });
    }
  };
  scan(bids, "buy");
  scan(asks, "sell");

  /* Brief memory for flickering walls so age does not reset on a 200 ms dip. */
  for (const [k, old] of prev) {
    if (!tracker.has(k) && now - old.lastSeenAt < WALL_FORGET_MS) tracker.set(k, old);
  }
  return { tracker, info };
}

/** Formats wall lifetime compactly for the ladder badge: «8s», «3m», «1h». */
export function formatWallAge(ageMs: number): string {
  const sec = Math.max(0, Math.floor(ageMs / 1_000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  return `${Math.floor(min / 60)}h`;
}

/* ---------------------------------------------------------------- Footprint Diagonal Imbalance (ATAS) -- */

export type ImbalanceSide = "buy" | "sell";

/**
 * Diagonal bid×ask imbalance detection (standard ATAS / Quantower / Flowsurface formula):
 * - Buying imbalance at row `k`: aggressive `buy` at `k` >= `ratio` × aggressive `sell` at `k - 1`
 * - Selling imbalance at row `k`: aggressive `sell` at `k` >= `ratio` × aggressive `buy` at `k + 1`
 * Only rows whose dominant side reaches `minSideVolume` (in coins) qualify, filtering out micro-prints.
 */
export function detectImbalances(
  rows: ReadonlyMap<number, Traded>,
  ratio: number = 3,
  minSideVolume: number = 0,
): Map<number, ImbalanceSide> {
  const out = new Map<number, ImbalanceSide>();
  if (!(ratio > 1) || rows.size === 0) return out;
  for (const [k, cell] of rows) {
    const below = rows.get(k - 1);
    const above = rows.get(k + 1);
    const sellBelow = below?.sell ?? 0;
    const buyAbove = above?.buy ?? 0;
    const buyImb = cell.buy > minSideVolume && (sellBelow === 0 ? cell.buy > minSideVolume * 2 : cell.buy >= sellBelow * ratio);
    const sellImb = cell.sell > minSideVolume && (buyAbove === 0 ? cell.sell > minSideVolume * 2 : cell.sell >= buyAbove * ratio);
    if (buyImb && !sellImb) out.set(k, "buy");
    else if (sellImb && !buyImb) out.set(k, "sell");
    else if (buyImb && sellImb) out.set(k, cell.buy >= cell.sell ? "buy" : "sell");
  }
  return out;
}

/* ---------------------------------------------------------------- Historical Candle → Cluster Backfill -- */

export type BackfillCandle = Readonly<{
  start: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}>;

/**
 * Projects a historical OHLCV candle onto fine price keys (`decimals`) so cluster columns open populated immediately
 * instead of an empty black void while live trades accumulate. Strictly conserves total candle volume:
 * `sum(buy + sell) === candle.volume`. Body rows `[open, close]` carry heavier weight than wicks, and buy/sell split
 * follows the candle's close position in its range `(close - low) / (high - low)`.
 */
export function projectCandleProfile(
  candle: BackfillCandle,
  decimals: number,
  maxBuckets: number = 36,
): Map<number, Traded> {
  const out = new Map<number, Traded>();
  if (!positive(candle.volume) || !positive(candle.high) || !positive(candle.low) || candle.high < candle.low) return out;
  const scale = 10 ** Math.max(0, Math.min(10, Math.floor(decimals)));
  const range = candle.high - candle.low;
  const buyShare = range > 1e-12 ? Math.max(0.18, Math.min(0.82, 0.2 + 0.6 * ((candle.close - candle.low) / range))) : candle.close >= candle.open ? 0.55 : 0.45;
  if (range <= 1e-12) {
    const key = fineKey(candle.close, decimals);
    out.set(key, { buy: candle.volume * buyShare, sell: candle.volume * (1 - buyShare) });
    return out;
  }
  const lowKey = fineKey(candle.low, decimals);
  const highKey = fineKey(candle.high, decimals);
  const totalFine = Math.max(1, highKey - lowKey + 1);
  const count = Math.min(Math.max(3, maxBuckets), totalFine);
  const bodyLo = Math.min(candle.open, candle.close);
  const bodyHi = Math.max(candle.open, candle.close);
  const center = (bodyLo + bodyHi) / 2;
  const weights: number[] = [];
  const prices: number[] = [];
  let sumW = 0;
  for (let i = 0; i < count; i += 1) {
    const frac = count === 1 ? 0.5 : i / (count - 1);
    const price = candle.low + frac * range;
    const inBody = price >= bodyLo - range * 0.02 && price <= bodyHi + range * 0.02;
    const dist = Math.abs(price - center) / Math.max(range, 1e-12);
    const w = (inBody ? 2.2 : 0.75) * Math.max(0.25, 1.15 - dist);
    weights.push(w);
    prices.push(price);
    sumW += w;
  }
  for (let i = 0; i < count; i += 1) {
    const vol = (candle.volume * weights[i]!) / sumW;
    const key = Math.round(prices[i]! * scale);
    const prev = out.get(key) ?? { buy: 0, sell: 0 };
    /* Upper part of bar carries slightly more buying aggression, lower more selling — realistic micro-profile. */
    const localBuy = Math.max(0.12, Math.min(0.88, buyShare + ((i / Math.max(1, count - 1)) - 0.5) * 0.16));
    out.set(key, { buy: prev.buy + vol * localBuy, sell: prev.sell + vol * (1 - localBuy) });
  }
  return out;
}

/* ---------------------------------------------------------------- Rolling DOM Heatmap History -- */

export type HeatmapSlice = Readonly<{
  at: number;
  bids: ReadonlyMap<number, number>;
  asks: ReadonlyMap<number, number>;
}>;

export const HEATMAP_MAX_SLICES = 90;
export const HEATMAP_SAMPLE_MS = 1_000;

/** Appends a bounded liquidity slice at most once every `sampleMs` for smooth rolling DOM Surface rendering. */
export function pushHeatmapSlice(
  history: readonly HeatmapSlice[],
  bids: ReadonlyMap<number, number>,
  asks: ReadonlyMap<number, number>,
  now: number,
  sampleMs: number = HEATMAP_SAMPLE_MS,
  maxSlices: number = HEATMAP_MAX_SLICES,
): readonly HeatmapSlice[] {
  const last = history[history.length - 1];
  if (last && now - last.at < sampleMs) return history;
  if (bids.size === 0 && asks.size === 0) return history;
  const next: HeatmapSlice = { at: now, bids: new Map(bids), asks: new Map(asks) };
  const merged = [...history, next];
  return merged.length > maxSlices ? merged.slice(merged.length - maxSlices) : merged;
}
