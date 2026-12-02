/**
 * The market's real price path across a trade, for the card's panel: Hyperliquid's own candles (`candleSnapshot`) from a
 * good while before the first fill to as long after the last (or to now, while open). Read from the page straight from the
 * venue's public API, as the chart reads them — nothing about the trade goes to RXN. A read that fails leaves the panel
 * without a path; nothing is drawn in its place.
 *
 * The candles are public, so a line of them is a ruler: a dot or a level on it reads off as a price, and its place along
 * the line as a time — and with those, in the venue's public trades, whose account it was. So until the person shows the
 * exact prices the path is the market by the day and the trade only a lit stretch of days (`fine: false`), which says
 * nothing the card's date does not; with the prices shown, the path is by the hour at the finest, and the trade's marks stand
 * on their candles (`coarseMarks`).
 *
 * `pathSpan` and `coarseMarks` are pure and tested by `path.test.mjs`; `readPath` reads.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { PathMarks, PathPoint } from './draw.ts';
import { hlFetch } from '../market/info.ts';

const MINUTE = 60_000;
export const PATH_INTERVALS = [
  ['1h', 60 * MINUTE],
  ['4h', 240 * MINUTE],
  ['1d', 1_440 * MINUTE],
] as const;

/** At most this many candles: enough for a smooth line, little weight on the venue. */
export const PATH_MOST = 240;
/** How far back the venue keeps an interval, in candles of it: a read further back answers nothing at all. */
export const PATH_KEPT = 5_000;

export type PathSpan = Readonly<{ interval: string; grain: number; start: number; end: number }>;
/** The candles read, and how long one of them is. */
export type PathRead = Readonly<{ points: readonly PathPoint[]; grain: number }>;

/**
 * Which candles to read: the trade with room on both sides — a quarter of it, a dozen candles at least — by the day, or
 * with `fine` at the finest of these intervals the venue still keeps for that day and that fits `PATH_MOST`.
 */
export function pathSpan(openedAt: number, at: number, now: number, open: boolean, fine = true): PathSpan {
  const span = Math.max(0, at - openedAt);
  for (const [interval, ms] of fine ? PATH_INTERVALS : PATH_INTERVALS.slice(-1)) {
    const pad = Math.max(span * 0.25, 12 * ms);
    const start = openedAt - pad;
    const end = open ? Math.min(now, at) : Math.min(now, at + pad);
    const kept = start >= now - PATH_KEPT * ms;
    if (((end - start) / ms <= PATH_MOST && kept) || interval === '1d') return { interval, grain: ms, start: Math.floor(start), end: Math.ceil(end) };
  }
  throw new Error('unreachable');
}

/** Where a trade's fills stand on the path: on the candle of each, not at their moment. */
export function coarseMarks(view: Readonly<{ openedAt: number | null; entry: number; at: number; exit: number; state: 'closed' | 'open' }>, grain: number, exact: boolean): PathMarks {
  const candle = (t: number) => Math.floor(t / grain) * grain;
  return { openedAt: view.openedAt === null ? null : candle(view.openedAt), entry: view.entry, at: candle(view.at), exit: view.exit, open: view.state === 'open', exact };
}

/** The closes of `candleSnapshot`'s answer, oldest first: anything that is not a candle is left out. */
export function pathOf(body: unknown): PathPoint[] {
  if (!Array.isArray(body)) return [];
  const out = new Map<number, number>();
  for (const raw of body) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const t = Number(r.t);
    const c = Number(r.c);
    if (Number.isFinite(t) && t > 0 && Number.isFinite(c) && c > 0) out.set(t, c);
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([t, p]) => ({ t, p }));
}

/** Reads the path from `info` (the build's own network); null when the venue does not answer in time. */
export async function readPath(info: string, coin: string, openedAt: number, at: number, open: boolean, fine: boolean, now = Date.now()): Promise<PathRead | null> {
  const span = pathSpan(openedAt, at, now, open, fine);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 5_000);
  try {
    const res = await hlFetch(info, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: span.interval, startTime: span.start, endTime: span.end } }), signal: abort.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const points = pathOf(await res.json());
    return points.length >= 2 ? { points, grain: span.grain } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
