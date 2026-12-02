/**
 * The probability river's model (C1): up to four outcomes, each a line of chances over time with the market's bid and
 * ask around it, and the reading the legend shows — a chance, or «Thin market» when the spread is so wide that any
 * single percent would be a guess. The chart never estimates: no quote and no trade reads as nothing.
 */

export const MAX_OUTCOMES = 4;

/** A spread wider than this (in chance, 0–1) is a thin market: 10 points between bid and ask. */
export const THIN_SPREAD = 0.1;

export type RiverPoint = Readonly<{ t: number; /** Chance, 0–1. */ p: number; bid?: number | null; ask?: number | null }>;

export type Outcome = Readonly<{
  id: string;
  label: string;
  points: readonly RiverPoint[];
  /** The book now, 0–1; without it the last point's chance is the reading. */
  bid?: number | null;
  ask?: number | null;
}>;

export type Reading = Readonly<{ kind: 'chance'; p: number }> | Readonly<{ kind: 'thin'; spread: number }> | Readonly<{ kind: 'none' }>;

const chance = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

/** The points that can be drawn: chances in 0–1, in time order, one per moment. */
export function cleanPoints(points: readonly RiverPoint[]): RiverPoint[] {
  const byTime = new Map<number, RiverPoint>();
  for (const pt of points) {
    if (!pt || !Number.isFinite(pt.t) || !chance(pt.p)) continue;
    byTime.set(pt.t, pt);
  }
  return [...byTime.values()].sort((a, b) => a.t - b.t);
}

/**
 * What the legend says for an outcome. With a book: the middle of bid and ask, or «thin» when they are more than
 * `threshold` apart. Without one: the last traded chance. With neither: nothing.
 */
export function readingOf(outcome: Outcome, threshold: number = THIN_SPREAD): Reading {
  const { bid, ask } = outcome;
  if (chance(bid) && chance(ask) && ask >= bid) {
    const spread = ask - bid;
    // A hair of floating point is not a wider market: 0.55 − 0.45 is the threshold, not past it.
    if (spread > threshold + 1e-9) return { kind: 'thin', spread };
    return { kind: 'chance', p: (bid + ask) / 2 };
  }
  // One side of the book only is as thin as a market gets.
  if (chance(bid) !== chance(ask)) return { kind: 'thin', spread: 1 };
  const last = cleanPoints(outcome.points).at(-1);
  return last ? { kind: 'chance', p: last.p } : { kind: 'none' };
}

/** The band around a point: its bid and ask, or the point itself where the book was not read. */
export function bandOf(pt: RiverPoint): { lo: number; hi: number } {
  const lo = chance(pt.bid) ? Math.min(pt.bid, pt.p) : pt.p;
  const hi = chance(pt.ask) ? Math.max(pt.ask, pt.p) : pt.p;
  return { lo, hi };
}

/** The time the river spans: from the earliest point of any outcome to the latest; none with fewer than two moments. */
export function spanOf(outcomes: readonly Outcome[]): { t0: number; t1: number } | null {
  let t0 = Infinity;
  let t1 = -Infinity;
  for (const o of outcomes.slice(0, MAX_OUTCOMES)) {
    for (const pt of cleanPoints(o.points)) {
      if (pt.t < t0) t0 = pt.t;
      if (pt.t > t1) t1 = pt.t;
    }
  }
  return Number.isFinite(t0) && t1 > t0 ? { t0, t1 } : null;
}

/**
 * The chances an event's page frames: every point drawn and the book now, five points of air on each side,
 * rounded out to tens — never less than 20 points tall, never past 0–100 %. Four outcomes between 12 % and 22 % read as
 * four lines, not one.
 */
export function chanceFrame(outcomes: readonly Outcome[]): Readonly<{ lo: number; hi: number }> {
  let lo = Infinity;
  let hi = -Infinity;
  for (const o of outcomes.slice(0, MAX_OUTCOMES)) {
    const seen = [...cleanPoints(o.points).map((pt) => pt.p), ...[o.bid, o.ask].filter(chance)];
    for (const p of seen) {
      if (p < lo) lo = p;
      if (p > hi) hi = p;
    }
  }
  if (!Number.isFinite(lo)) return { lo: 0, hi: 1 };
  let a = Math.max(0, Math.floor((lo - 0.05) * 10) / 10);
  let b = Math.min(1, Math.ceil((hi + 0.05) * 10) / 10);
  if (b - a < 0.2) {
    const mid = (a + b) / 2;
    a = Math.max(0, Math.min(0.8, Math.round((mid - 0.1) * 10) / 10));
    b = Math.round((a + 0.2) * 10) / 10;
  }
  return { lo: a, hi: Math.min(1, b) };
}

/**
 * Where the readings at the lines' ends stand: each at its line's height, at least `gap` apart, all within `lo`–`hi`.
 * Pushed down from the top, then up from the foot — so a crowd at the bottom never lifts the top one out of the frame.
 * Where the frame cannot hold them `gap` apart, they share it evenly. `ys` sorted from the top; the result in its order.
 */
export function placeEnds(ys: readonly number[], lo: number, hi: number, gap: number): number[] {
  if (!ys.length) return [];
  const step = ys.length > 1 ? Math.min(gap, Math.max(0, hi - lo) / (ys.length - 1)) : gap;
  const out = ys.map((y) => Math.min(Math.max(y, lo), hi));
  for (let i = 1; i < out.length; i += 1) out[i] = Math.max(out[i]!, out[i - 1]! + step);
  out[out.length - 1] = Math.min(out.at(-1)!, hi);
  for (let i = out.length - 2; i >= 0; i -= 1) out[i] = Math.min(out[i]!, out[i + 1]! - step);
  return out;
}
