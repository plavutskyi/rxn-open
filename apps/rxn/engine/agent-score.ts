/**
 * How RXN's own agents are judged: never a bare result from a date, always beside what the market did.
 *
 * - **Just holding** (`holdOf`): the same budget put into the same coins at the same start, in equal parts, after one
 *   taker fee on the buy — marked at every close the agent's own curve is marked at. An agent at −2 % while holding lost
 *   15 % did its job; an agent at +3 % while holding made 20 % did not.
 * - **The result for the risk** (`scoreOf`): the mean of its daily results on the budget over how far its losing days
 *   went (Sortino), the spread never under `SCORE.downsideFloor` of the budget a day — an agent with no losing day is
 *   not infinite. Below zero the spread multiplies instead of dividing (Israelsen's correction): plain Sortino would rank
 *   −2.5 % with a 10 % fall above −0.7 % with a 1 % fall, since a wider spread makes a negative mean look smaller. Under
 *   `SCORE.minDays` whole days there is no score yet: the table orders by result then. (`sortinoScore` — plain Sortino,
 *   the score the choice of rules was declared with, kept as it was declared.)
 * - **The drawdown ceiling** (`ceilingAt`): the first close at which the net has fallen its ceiling — a share of its
 *   budget — from its high. There the agent stops and withdraws itself: it is not an agent anyone should run.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Bar } from "./backtest.ts";

export const SCORE = {
  /** The least spread of the losing days Sortino divides by: 0.1 % of the budget a day. */
  downsideFloor: 0.001,
  /** Whole days of record before a score is said. */
  minDays: 7,
} as const;

const DAY_MS = 86_400_000;

/** Sortino of daily returns: their mean over the downside deviation (returns under 0, over all days), never under `floor`. */
export function sortinoWith(returns: readonly number[], floor: number = SCORE.downsideFloor): number | null {
  const kept = returns.filter((r) => Number.isFinite(r));
  if (!kept.length) return null;
  const mean = kept.reduce((s, r) => s + r, 0) / kept.length;
  const downside = Math.sqrt(kept.reduce((s, r) => s + Math.min(r, 0) ** 2, 0) / kept.length);
  return mean / Math.max(downside, floor);
}

/** A curve's daily results on a budget: the net at each UTC day's last mark, less the day before's (the first from zero). */
export function dailyReturns(curve: readonly (readonly [number, number])[], budgetUsd: number): number[] {
  if (!(budgetUsd > 0) || curve.length < 2) return [];
  // The first point is the start, net 0: the days are the marks after it, each ending at its last close.
  const ends = new Map<number, number>();
  for (const [t, v] of curve.slice(1)) ends.set(Math.floor((t - 1) / DAY_MS), v);
  const out: number[] = [];
  let prev = curve[0]![1];
  for (const [, v] of [...ends.entries()].sort((a, b) => a[0] - b[0])) {
    out.push((v - prev) / budgetUsd);
    prev = v;
  }
  return out;
}

/**
 * The result for the risk the table orders by: Sortino of the daily results while their mean is at or above zero; below
 * it, the mean times the spread over the floor — so of two losing records the one that lost less with smaller losing days
 * stands higher. Null under `SCORE.minDays` whole days.
 */
export function scoreOf(curve: readonly (readonly [number, number])[], budgetUsd: number): number | null {
  const days = dailyReturns(curve, budgetUsd);
  if (days.length < SCORE.minDays) return null;
  const mean = days.reduce((s, r) => s + r, 0) / days.length;
  const downside = Math.max(Math.sqrt(days.reduce((s, r) => s + Math.min(r, 0) ** 2, 0) / days.length), SCORE.downsideFloor);
  return mean >= 0 ? mean / downside : (mean * downside) / SCORE.downsideFloor;
}

/** Plain Sortino of the daily results, or null under `SCORE.minDays` whole days — the score the choice was declared with. */
export function sortinoScore(curve: readonly (readonly [number, number])[], budgetUsd: number): number | null {
  const days = dailyReturns(curve, budgetUsd);
  return days.length >= SCORE.minDays ? sortinoWith(days) : null;
}

/** The deepest fall of a curve from its high (the start, zero, counts as one), in its own units. */
export function drawdownOf(curve: readonly (readonly [number, number])[]): number {
  let peak = 0;
  let deepest = 0;
  for (const [, v] of curve) {
    peak = Math.max(peak, v);
    deepest = Math.max(deepest, peak - v);
  }
  return deepest;
}

/** The index of the first point at which the curve has fallen `ceilingUsd` from its high, or −1. */
export function ceilingAt(curve: readonly (readonly [number, number])[], ceilingUsd: number): number {
  if (!(ceilingUsd > 0)) return -1;
  let peak = 0;
  for (let i = 0; i < curve.length; i += 1) {
    const v = curve[i]![1];
    peak = Math.max(peak, v);
    if (peak - v >= ceilingUsd - 1e-9) return i;
  }
  return -1;
}

export type Hold = Readonly<{
  /** Net of holding, in dollars, at the end. */
  netUsd: number;
  /** Over the budget, in basis points. */
  returnBps: number;
  drawdownUsd: number;
  drawdownBps: number;
  /** Net of holding at each of the agent's marks: [time, dollars]. */
  curve: readonly (readonly [number, number])[];
}>;

/**
 * Just holding: `budgetUsd` split equally over the coins at the open of each one's first candle at or after `from`, after
 * one taker fee (`takerRate`), marked at each time of `marks` by each coin's last close by then. A coin with no candle
 * after `from` is left out; with none at all, null.
 */
export function holdOf(input: Readonly<{ bars: Readonly<Record<string, readonly Bar[]>>; frameMs: number; from: number; budgetUsd: number; takerRate: number; marks: readonly number[] }>): Hold | null {
  const coins = Object.entries(input.bars)
    .map(([coin, bars]) => {
      const sorted = [...bars].sort((a, b) => a.t - b.t);
      const first = sorted.find((b) => b.t >= input.from);
      return first ? { coin, first, sorted } : null;
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);
  if (!coins.length || !(input.budgetUsd > 0)) return null;
  const part = input.budgetUsd / coins.length;
  const units = coins.map((c) => (part * (1 - input.takerRate)) / c.first.o);
  const idx = coins.map(() => -1);
  const curve: (readonly [number, number])[] = [];
  for (const t of [...input.marks].sort((a, b) => a - b)) {
    let value = 0;
    coins.forEach((c, i) => {
      while (idx[i]! + 1 < c.sorted.length && c.sorted[idx[i]! + 1]!.t + input.frameMs <= t) idx[i] = idx[i]! + 1;
      const close = idx[i]! >= 0 && c.sorted[idx[i]!]!.t >= c.first.t ? c.sorted[idx[i]!]!.c : c.first.o;
      value += units[i]! * close;
    });
    curve.push([t, value - input.budgetUsd]);
  }
  const net = curve.at(-1)?.[1] ?? 0;
  const drawdown = drawdownOf(curve);
  const bps = (usd: number) => Math.round((usd / input.budgetUsd) * 10_000);
  return { netUsd: net, returnBps: bps(net), drawdownUsd: drawdown, drawdownBps: bps(drawdown), curve };
}

/** Whole days between two moments, rounded down. */
export const wholeDays = (from: number, to: number): number => Math.max(0, Math.floor((to - from) / DAY_MS));
