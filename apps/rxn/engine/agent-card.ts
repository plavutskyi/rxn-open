/**
 * What an agent's card says in a few figures: its result over the last `CARD.days`, the deepest fall inside
 * the same days, its trades in them, and its risk in one word.
 *
 * - **The window** (`windowOf`): a curve of net dollars from zero — a Demo replay's marks, or a live record's statements
 *   summed week by week — read over its last `days`. The result is the net at its end less the net at the window's start;
 *   the deepest fall is the most the net went down from any top inside the window, the start counted as a top. Both are
 *   said over the budget. A record shorter than the window is read whole and says so (`full: false`): the card then names
 *   the day it starts instead of «30 days».
 * - **Trades in the window** (`windowTrades`): the whole record's count when the window covers it; else the closing lines
 *   kept inside the window — only when what was kept reaches back past its start. Otherwise unknown (null): never a
 *   count of only the newest few.
 * - **The risk word** (`riskOf`): the higher of two bands — the most leverage the agent may take, and the deepest fall of
 *   its record over its budget. Low, medium or high: a description of what it may do and did, never a promise.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const CARD = {
  /** The span a card's result covers. */
  days: 30,
  /** Leverage bands: up to the first — low; up to the second — medium; above — high. */
  leverage: [2, 5],
  /** Deepest-fall bands over the budget, in basis points: under the first — low; under the second — medium; else high. */
  drawdownBps: [500, 1_500],
} as const;

const DAY_MS = 86_400_000;

export type Point = readonly [number, number];

export type CardWindow = Readonly<{
  /** The moment the window is read from: its start, or the record's first mark when the record is shorter. */
  from: number;
  through: number;
  /** Whole days between `from` and `through`. */
  days: number;
  /** Whether the record covers the whole window. */
  full: boolean;
  netUsd: number;
  returnBps: number;
  drawdownUsd: number;
  drawdownBps: number;
  /** The window's marks from its starting one, less the net there: a curve of the window from zero. */
  points: readonly Point[];
}>;

const bpsOf = (usd: number, budgetUsd: number) => Math.round((usd / budgetUsd) * 10_000);

/** The last `days` of a curve of net dollars over a budget; null with fewer than two marks or no budget. */
export function windowOf(curve: readonly Point[], budgetUsd: number, days: number = CARD.days): CardWindow | null {
  if (curve.length < 2 || !(budgetUsd > 0) || !(days > 0)) return null;
  const through = curve[curve.length - 1]![0];
  const start = through - days * DAY_MS;
  // The last mark at or before the window's start: the net the window is counted from.
  let base = -1;
  for (let i = 0; i < curve.length; i += 1) if (curve[i]![0] <= start) base = i;
  const full = base >= 0;
  const first = full ? base : 0;
  const from = full ? start : curve[0]![0];
  const startNet = curve[first]![1];
  let top = startNet;
  let deepest = 0;
  for (let i = first + 1; i < curve.length; i += 1) {
    const v = curve[i]![1];
    top = Math.max(top, v);
    deepest = Math.max(deepest, top - v);
  }
  const netUsd = curve[curve.length - 1]![1] - startNet;
  const points = curve.slice(first).map(([t, v]): Point => [t, v - startNet]);
  return { from, through, days: Math.max(0, Math.floor((through - from) / DAY_MS)), full, netUsd, returnBps: bpsOf(netUsd, budgetUsd), drawdownUsd: deepest, drawdownBps: bpsOf(deepest, budgetUsd), points };
}

/** Another curve over the same window (just holding, beside the agent): its marks from the last one at or before `from`, from zero. */
export function sinceOf(curve: readonly Point[], from: number): readonly Point[] {
  let first = 0;
  for (let i = 0; i < curve.length; i += 1) if (curve[i]![0] <= from) first = i;
  const base = curve[first]?.[1] ?? 0;
  return curve.slice(first).map(([t, v]): Point => [t, v - base]);
}

/**
 * The trades inside a window: `total` — the record's whole count — when the window is the whole record; else the closing
 * lines among `closes` (their times) at or after `from`, but only when `complete` — every line was kept — or the oldest
 * kept line is before `from`. Otherwise null: the kept lines do not reach the window's start.
 */
export function windowTrades(win: Pick<CardWindow, 'from' | 'full'>, total: number, closes: readonly number[], complete: boolean): number | null {
  if (!win.full) return total;
  const oldest = closes.length ? Math.min(...closes) : Number.POSITIVE_INFINITY;
  if (!complete && !(oldest < win.from)) return null;
  return closes.filter((at) => at >= win.from).length;
}

export type RiskWord = 'low' | 'medium' | 'high';

const RISKS: readonly RiskWord[] = ['low', 'medium', 'high'];

/** The risk in one word: the higher of the leverage band and the deepest-fall band (none known — the leverage alone). */
export function riskOf(input: Readonly<{ maxLeverage: number; drawdownBps: number | null }>): RiskWord {
  const [lowLev, midLev] = CARD.leverage;
  const lev = input.maxLeverage <= lowLev ? 0 : input.maxLeverage <= midLev ? 1 : 2;
  const [lowFall, midFall] = CARD.drawdownBps;
  const dd = input.drawdownBps;
  const fall = dd === null || !Number.isFinite(dd) ? 0 : dd < lowFall ? 0 : dd < midFall ? 1 : 2;
  return RISKS[Math.max(lev, fall)]!;
}

/**
 * A live record's curve from its statements: zero at the first week's start, then the net summed at each week's end —
 * weeks given oldest first as [start, end, net dollars]. Fewer than one week — no curve.
 */
export function weeklyCurve(weeks: readonly (readonly [number, number, number])[]): readonly Point[] {
  if (!weeks.length) return [];
  const out: Point[] = [[weeks[0]![0], 0]];
  let net = 0;
  for (const [, end, usd] of weeks) {
    net += usd;
    out.push([end, net]);
  }
  return out;
}
