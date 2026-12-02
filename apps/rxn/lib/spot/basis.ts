/**
 * The basis — the perp's price minus its spot's — as a scalper reads it: in basis points and in percent of the
 * spot, now from the two books' middles, and over the last day from the two markets' candles; and the signal that the
 * basis has run away from where it usually stands. Pure: tested by `basis.test.mjs`.
 *
 * - **Now**: the perp's middle (`allMids`) against its spot's middle — the two prices one can deal at — so the basis on
 *   screen is the one a person could take; the mark (and for spot the list's middle) until the first middle comes.
 * - **History**: the closes of the same candles of both markets — the venue's own, at one interval, on one grid — matched
 *   by their open; a candle only one market has is left out, never filled.
 * - **The signal**: the basis now against its own median over that history. A basis that stands at +6 bps all day is
 *   that market's usual; one that leaves its median by `SIGNAL.bps` and stays out for `holdMs` is news. It clears once
 *   back within `clearBps`, so a basis on the edge does not blink. Without a day to know the usual by (too few candles,
 *   or the day not read) there is nothing to leave: no signal.
 */

/** One config for the basis and its signal. */
export const SIGNAL = {
  /** The signal fires when the basis stands this many bps from its day's median… */
  bps: 15,
  /** …for this long… */
  holdMs: 3_000,
  /** …and clears once back within this many bps. */
  clearBps: 10,
  /** The history: candles of this interval… */
  interval: '5m',
  /** …this many back (a day of five-minute candles). */
  bars: 288,
  /** A median needs at least this many matched candles; with fewer, there is no usual and no signal. */
  minBars: 24,
  /** The history is read again this often while its market is on screen. */
  refreshMs: 5 * 60_000,
} as const;

export type SignalRules = Readonly<{ bps: number; holdMs: number; clearBps: number; minBars: number }>;

export type Basis = Readonly<{
  /** Perp minus spot, in the quote's dollars. */
  usd: number;
  /** In basis points of the spot: +4.3 — the perp stands 0.043 % over its spot. */
  bps: number;
  /** In percent of the spot. */
  pct: number;
}>;

/** The basis of two prices; null unless both are prices. */
export function basisOf(perp: number | null | undefined, spot: number | null | undefined): Basis | null {
  if (typeof perp !== 'number' || typeof spot !== 'number' || !(perp > 0) || !(spot > 0) || !Number.isFinite(perp) || !Number.isFinite(spot)) return null;
  const usd = perp - spot;
  const bps = (usd / spot) * 10_000;
  return { usd, bps, pct: bps / 100 };
}

const MINUS = '−';

/** Basis points as the screen writes them: «+4.3 bps», «−12 bps», «0.0 bps». */
export function formatBps(bps: number): string {
  if (!Number.isFinite(bps)) return '—';
  const digits = Math.abs(bps) >= 100 ? 0 : 1;
  const fixed = Math.abs(bps).toFixed(digits);
  if (Number(fixed) === 0) return `${(0).toFixed(digits)} bps`;
  return `${bps < 0 ? MINUS : '+'}${fixed} bps`;
}

/** A basis in percent: «+0.043%», «−1.20%». Three decimals under a tenth of a percent, two above. */
export function formatBasisPct(pct: number): string {
  if (!Number.isFinite(pct)) return '—';
  const digits = Math.abs(pct) < 0.1 ? 3 : 2;
  const fixed = Math.abs(pct).toFixed(digits);
  if (Number(fixed) === 0) return `${(0).toFixed(digits)}%`;
  return `${pct < 0 ? MINUS : '+'}${fixed}%`;
}

/** A candle's open and close, as the history matches them. */
export type CloseAt = Readonly<{ t: number; c: number }>;

export type BasisPoint = Readonly<{ t: number; bps: number }>;

/** The basis on each candle both markets have, by its open, oldest first. */
export function basisHistory(perp: readonly CloseAt[], spot: readonly CloseAt[]): BasisPoint[] {
  const spotAt = new Map<number, number>();
  for (const bar of spot) if (bar.c > 0 && Number.isFinite(bar.t)) spotAt.set(bar.t, bar.c);
  const out: BasisPoint[] = [];
  const seen = new Set<number>();
  for (const bar of perp) {
    const s = spotAt.get(bar.t);
    const b = s === undefined || seen.has(bar.t) ? null : basisOf(bar.c, s);
    if (!b) continue;
    seen.add(bar.t);
    out.push({ t: bar.t, bps: b.bps });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** A day of points with newer ones laid over it: the same candle replaced, the oldest past `bars` let go. */
export function mergeDay(kept: readonly BasisPoint[], fresh: readonly BasisPoint[], bars: number = SIGNAL.bars): BasisPoint[] {
  const byT = new Map<number, BasisPoint>();
  for (const p of kept) byT.set(p.t, p);
  for (const p of fresh) byT.set(p.t, p);
  return [...byT.values()].sort((a, b) => a.t - b.t).slice(-bars);
}

/** The median of some numbers; null for none. */
export function median(values: readonly number[]): number | null {
  const list = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid]! : (list[mid - 1]! + list[mid]!) / 2;
}

/** Where the basis usually stands: its median over the history; null with too little of it. */
export function referenceOf(history: readonly BasisPoint[], rules: Pick<SignalRules, 'minBars'> = SIGNAL): number | null {
  if (history.length < rules.minBars) return null;
  return median(history.map((p) => p.bps));
}

/** The low and high of the history, of the band around its median (when there is one), of zero and of now — what a strip is scaled to. */
export function rangeOf(history: readonly BasisPoint[], reference: number | null, now: number | null, band: number): Readonly<{ low: number; high: number }> {
  const values = [...history.map((p) => p.bps), ...(reference === null ? [] : [reference - band, reference + band]), 0, ...(now === null ? [] : [now])];
  return { low: Math.min(...values), high: Math.max(...values) };
}

/** The signal's state: whether it is on, and since when the basis has stood out (null while it stands within). */
export type SignalState = Readonly<{ on: boolean; outSince: number | null }>;

export const SIGNAL_OFF: SignalState = { on: false, outSince: null };

/**
 * The signal after a new reading of the basis's distance from its median (`delta`, bps; null — no basis now): on once
 * it has stood `bps` or more away for `holdMs`; off once back within `clearBps`, or when there is no basis.
 */
export function nextSignal(prev: SignalState, delta: number | null, now: number, rules: SignalRules = SIGNAL): SignalState {
  if (delta === null || !Number.isFinite(delta)) return SIGNAL_OFF;
  const away = Math.abs(delta);
  if (prev.on) return away < rules.clearBps ? SIGNAL_OFF : prev;
  if (away < rules.bps) return SIGNAL_OFF;
  const since = prev.outSince ?? now;
  return now - since >= rules.holdMs ? { on: true, outSince: since } : { on: false, outSince: since };
}
