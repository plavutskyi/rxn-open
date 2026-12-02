/**
 * The premium grid: the ready grids of rxn.gg/bots/new/grid and the figures the screen says before the start.
 *
 * - **A ready grid** stands around the price now — the price in its middle — as wide as the price itself moved over its
 *   period: the deviation of its log returns from close to close, times the root of the period's candles, `sigmas` of it
 *   either way (`horizonMove`), never narrower or wider than its bounds. A month's swing is wider than a week's, three
 *   months' wider still. Its lines are the most equal-$ lines the range fits whose step is at least `minStep` and pays the
 *   round trip's maker fees `feeTimes` over. A period the history does not cover (a young market) has no ready grid.
 * - **Which side** a ready grid takes is the one that did better over its period against its worst drop (`gridTestScore`:
 *   a gain by its result over its deepest fall, a Calmar-like ratio; a loss under every gain, by what it lost and how
 *   deep it fell). The test itself is the engine's `backtest.ts` with the grid's own arithmetic; this module only ranks it.
 * - **Profit per grid** (`gridStepRange`): what one closed pair makes after both maker fees, as a share of its buy — the
 *   lowest and the highest of the grid's steps (equal-$ lines: the top step is the thinnest; equal-% lines: all alike).
 * - **Thin** (`gridThin`): a grid whose thinnest step keeps, after its fees, less than twice those fees.
 * - **The minimum** (`gridMinInvestment`): the least investment at a leverage whose every opening order is worth
 *   Hyperliquid's $10 — as `gridOrderUsd` (`bot-board.ts`) lays an investment out into dollars an order: the margin of
 *   every opening order filled at once.
 *
 * Pure and deterministic: the same candles and price give the same grids. Relative imports only: `node --test` imports
 * this module directly.
 */

import { MIN_ORDER_USD } from "./market.ts";

const DAY = 86_400_000;

/** How a ready grid's range and lines are read from how far the price moved. */
export type PresetRules = Readonly<{
  /** The period, in days: the candles its move is read from, and the span it is said over. */
  days: number;
  /** The range reaches this many of the period's moves either side of the price. */
  sigmas: number;
  /** The range is never narrower than this share of the price, and never wider. */
  minWidth: number;
  maxWidth: number;
  /** A step is at least this share, and at least this many round trips of the maker's fee. */
  minStep: number;
  feeTimes: number;
  linesMin: number;
  linesMax: number;
}>;

export const GRID_PRESET_IDS = ["week", "month", "quarter"] as const;
export type GridPresetId = (typeof GRID_PRESET_IDS)[number];

/** The three ready grids: a week of a market that went sideways, a month of its swings, three months wide. */
export const GRID_PRESETS: Readonly<Record<GridPresetId, PresetRules>> = {
  week: { days: 7, sigmas: 1, minWidth: 0.04, maxWidth: 0.3, minStep: 0.004, feeTimes: 5, linesMin: 3, linesMax: 41 },
  month: { days: 30, sigmas: 1, minWidth: 0.08, maxWidth: 0.6, minStep: 0.01, feeTimes: 8, linesMin: 3, linesMax: 41 },
  quarter: { days: 90, sigmas: 1, minWidth: 0.15, maxWidth: 0.9, minStep: 0.02, feeTimes: 12, linesMin: 3, linesMax: 41 },
};

/** The share of a period's candles the history must hold for its ready grid. */
export const PRESET_COVER = 0.9;

/** A grid's profit per step is thin under this many times the fees one closed pair pays. */
export const GRID_THIN_TIMES = 2;

/** The deepest fall a test's score is divided by at least: a test that barely fell is not ranked as if it never could. */
export const SCORE_FLOOR = 0.01;

/**
 * How far the price moves over `steps` candles, as a share: the sample deviation of its log returns from close to close,
 * times the root of `steps`. Null with fewer than three closes above zero.
 */
export function horizonMove(closes: readonly number[], steps: number): number | null {
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i += 1) {
    const a = closes[i - 1]!;
    const b = closes[i]!;
    if (a > 0 && b > 0 && Number.isFinite(a) && Number.isFinite(b)) returns.push(Math.log(b / a));
  }
  if (returns.length < 2 || !(steps > 0)) return null;
  const mean = returns.reduce((x, y) => x + y, 0) / returns.length;
  const variance = returns.reduce((x, y) => x + (y - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance) * Math.sqrt(steps);
}

/**
 * A ready grid's range: the price in its middle, `sigmas` of the period's move either way within the bounds, and the
 * most equal-$ lines it fits by `rules`. `steps` — the candles of the period; `makerRate` — one side's fee as a fraction.
 * Null without a price or a move. The ends are raw: the app puts them on the tick.
 */
export function presetRange(input: Readonly<{ closes: readonly number[]; price: number; makerRate: number; rules: PresetRules; steps: number }>): Readonly<{ lower: number; upper: number; lines: number }> | null {
  const { price, rules } = input;
  if (!(price > 0)) return null;
  const move = horizonMove(input.closes, input.steps);
  if (move === null) return null;
  const width = Math.min(rules.maxWidth, Math.max(rules.minWidth, 2 * rules.sigmas * move));
  const lower = price * (1 - width / 2);
  const upper = price * (1 + width / 2);
  const step = Math.max(rules.minStep, 2 * Math.max(0, input.makerRate) * rules.feeTimes);
  const fit = Math.floor((upper - lower) / (lower * step)) + 1;
  const lines = Math.min(rules.linesMax, Math.max(rules.linesMin, fit));
  return { lower, upper, lines };
}

export type GridPreset = Readonly<{
  id: GridPresetId;
  days: number;
  /** The period it was read from and is tested over: its first candle's time and the end of its last. */
  from: number;
  to: number;
  /** Raw ends; the app puts them on the tick. */
  lower: number;
  upper: number;
  lines: number;
}>;

/**
 * The ready grids from a market's candles (oldest first, `step` ms each) and the price now: each read from the closes of
 * its own period up to the last candle's end — or null where the candles cover less than `PRESET_COVER` of that period.
 */
export function gridPresets(input: Readonly<{ bars: readonly Readonly<{ t: number; c: number }>[]; step: number; price: number; makerRate: number }>): Readonly<Record<GridPresetId, GridPreset | null>> {
  const bars = [...input.bars].filter((b) => Number.isFinite(b.t)).sort((a, b) => a.t - b.t);
  const none = { week: null, month: null, quarter: null };
  if (bars.length === 0 || !(input.step > 0)) return none;
  const to = bars[bars.length - 1]!.t + input.step;
  const out: Record<GridPresetId, GridPreset | null> = { ...none };
  for (const id of GRID_PRESET_IDS) {
    const rules = GRID_PRESETS[id];
    const from = to - rules.days * DAY;
    const steps = (rules.days * DAY) / input.step;
    const closes = bars.filter((b) => b.t >= from).map((b) => b.c);
    if (closes.length < steps * PRESET_COVER) continue;
    const range = presetRange({ closes, price: input.price, makerRate: input.makerRate, rules, steps });
    out[id] = range ? { id, days: rules.days, from, to, ...range } : null;
  }
  return out;
}

/**
 * A test on history ranked (both figures shares of the money in it). A gain ranks by what it made for the fall it took —
 * its result over its deepest fall, the fall at least `SCORE_FLOOR` (a Calmar-like ratio); a loss ranks under every gain,
 * by what it lost and how deep it fell together. Higher is better.
 */
export function gridTestScore(test: Readonly<{ result: number; drop: number }>): number {
  const fall = Math.abs(test.drop);
  return test.result > 0 ? test.result / Math.max(SCORE_FLOOR, fall) : test.result - fall;
}

/**
 * What one closed pair makes after both maker fees, as a share of its buy: the lowest and the highest of the grid's
 * steps — a step `l → h` makes `h − l` and pays `makerRate × (l + h)`. Null with fewer than two lines or a line not above 0.
 */
export function gridStepRange(lines: readonly number[], makerRate: number): Readonly<{ min: number; max: number }> | null {
  if (lines.length < 2) return null;
  const rate = Math.max(0, makerRate);
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i + 1 < lines.length; i += 1) {
    const low = lines[i]!;
    const high = lines[i + 1]!;
    if (!(low > 0)) return null;
    const net = (high - low - rate * (low + high)) / low;
    min = Math.min(min, net);
    max = Math.max(max, net);
  }
  return { min, max };
}

/** The thinnest step keeps, after its fees, less than `GRID_THIN_TIMES` the fees of its round trip (both sides). */
export function gridThin(lines: readonly number[], makerRate: number): boolean {
  const range = gridStepRange(lines, makerRate);
  return range !== null && range.min < GRID_THIN_TIMES * 2 * Math.max(0, makerRate);
}

/**
 * The least investment at `leverage` whose every opening order is worth at least `minOrderUsd` at the grid's lowest
 * line — one size for every order, as the grid lays it out — to the cent above: a long grid opens on each step's lower
 * line, a short one on its upper. Null with fewer than two lines.
 */
export function gridMinInvestment(input: Readonly<{ side: "long" | "short"; lines: readonly number[]; leverage: number; szDecimals: number; minOrderUsd?: number }>): number | null {
  const { lines } = input;
  if (lines.length < 2 || !(lines[0]! > 0) || !(input.leverage > 0)) return null;
  const opening = input.side === "long" ? lines.slice(0, -1) : lines.slice(1);
  const sum = opening.reduce((a, b) => a + b, 0);
  const lot = 10 ** Math.max(0, Math.floor(input.szDecimals));
  const lots = Math.max(1, Math.ceil(((input.minOrderUsd ?? MIN_ORDER_USD) / lines[0]!) * lot - 1e-9));
  return Math.ceil(((lots / lot) * sum * 100) / input.leverage - 1e-6) / 100;
}
