/**
 * The account's chart on rxn.gg/portfolio: its shape, drawn from Hyperliquid's own points — the scale, the grid,
 * the line as steps (`engine/account-history.ts` `stepsOf`: between two of Hyperliquid's moments nothing is known, so the
 * value is held, never sloped), and on a PnL chart the part above zero and the part below it apart, the same weight and
 * size: a loss is drawn as a gain is, in its own colour.
 *
 * Pure: tested by `chart.test.mjs`. Relative imports only.
 */

import { stepsOf, type Series } from '../../engine/account-history.ts';

/** Round numbers a scale may stand on: 1, 2, 2.5 and 5 of each power of ten. */
const NICE = [1, 2, 2.5, 5, 10];

/**
 * A scale over `[lo, hi]` of about `count` round steps: its ticks, the first at or under `lo`, the last at or over `hi`.
 * A flat line gets a scale around it; zero is a tick whenever the scale crosses it.
 */
export function ticksOf(lo: number, hi: number, count = 4): readonly number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0];
  if (hi < lo) [lo, hi] = [hi, lo];
  if (hi === lo) {
    const pad = Math.abs(lo) > 0 ? Math.abs(lo) * 0.01 : 1;
    lo -= pad;
    hi += pad;
  }
  const raw = (hi - lo) / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = NICE.map((n) => n * power).find((s) => s >= raw - 1e-12) ?? 10 * power;
  const first = Math.floor(lo / step + 1e-9) * step;
  const out: number[] = [];
  for (let v = first; v < hi + step - 1e-9; v += step) out.push(Number(v.toFixed(10)) === 0 ? 0 : Number(v.toFixed(10)));
  return out;
}

export type Box = Readonly<{ width: number; height: number; top: number; bottom: number; left: number; right: number }>;

export type Shape = Readonly<{
  /** Each of Hyperliquid's points where it is drawn: what a pointer reads. */
  points: readonly (readonly [x: number, y: number])[];
  /** The line as steps, and the area under it down to its base (zero on a PnL chart, the scale's floor on a value chart). */
  line: string;
  area: string;
  /** The scale: each tick's value and its height. */
  ticks: readonly Readonly<{ value: number; y: number }>[];
  /** Where zero is drawn: a PnL chart's line between gain and loss; null on a value chart. */
  zero: number | null;
  /** The span drawn, ms. */
  from: number;
  to: number;
}>;

/**
 * The chart's shape in a box: the scale's round ticks cover the line, each point at its time across and its value up, the
 * line as steps. Null with fewer than two points: one point is no line.
 */
export function shapeOf(series: Series, kind: 'value' | 'pnl', box: Box): Shape | null {
  if (series.length < 2) return null;
  const from = series[0]![0];
  const to = series.at(-1)![0];
  const values = series.map(([, v]) => v);
  const ticks = ticksOf(Math.min(...values, kind === 'pnl' ? 0 : Number.POSITIVE_INFINITY), Math.max(...values, kind === 'pnl' ? 0 : Number.NEGATIVE_INFINITY));
  const lo = ticks[0]!;
  const hi = ticks.at(-1)!;
  const x = (t: number) => box.left + ((t - from) / Math.max(1, to - from)) * (box.width - box.left - box.right);
  const y = (v: number) => box.top + (1 - (v - lo) / Math.max(1e-12, hi - lo)) * (box.height - box.top - box.bottom);
  const steps = stepsOf(series).map(([t, v]) => [x(t), y(v)] as const);
  const line = steps.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join('');
  const base = kind === 'pnl' ? y(0) : box.height - box.bottom;
  const area = `${line}L${steps.at(-1)![0].toFixed(1)} ${base.toFixed(1)}L${steps[0]![0].toFixed(1)} ${base.toFixed(1)}Z`;
  return {
    points: series.map(([t, v]) => [x(t), y(v)] as const),
    line,
    area,
    ticks: ticks.map((value) => ({ value, y: y(value) })),
    zero: kind === 'pnl' ? y(0) : null,
    from,
    to,
  };
}

const MINUS = '−';

/** The fewest decimals (up to six) that write every tick of the scale exactly in `unit`: two ticks never read the same. */
function decimalsOf(ticks: readonly number[], unit: number): number {
  let most = 0;
  for (const tick of ticks) {
    const v = Math.abs(tick) / unit;
    let d = 0;
    while (d < 6 && Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) > 1e-6 * Math.max(1, v * 10 ** d)) d += 1;
    most = Math.max(most, d);
  }
  return most;
}

/**
 * A tick of the scale as it is written: thousands as «$12.5K» from ten thousand, millions as «$1.2M», each with exactly
 * the decimals its scale needs, so no two ticks read the same and none is rounded off its line; zero is «$0»; a PnL
 * scale's ticks keep their sign.
 */
export function tickWord(value: number, ticks: readonly number[], sign = false): string {
  const abs = Math.abs(value);
  if (abs < 1e-9) return '$0';
  const lead = value < 0 ? MINUS : sign ? '+' : '';
  const top = Math.max(...ticks.map(Math.abs));
  const unit = top >= 1e6 ? 1e6 : top >= 1e4 ? 1e3 : 1;
  const digits = decimalsOf(ticks, unit);
  const figure = (abs / unit).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${lead}$${figure}${unit === 1e6 ? 'M' : unit === 1e3 ? 'K' : ''}`;
}

/** The point a pointer at `x` reads: the last of Hyperliquid's points at or before it — the value held there — or the first. */
export function pointAt(shape: Pick<Shape, 'points'>, x: number): number {
  let at = 0;
  for (let i = 0; i < shape.points.length; i += 1) if (shape.points[i]![0] <= x + 0.5) at = i;
  return at;
}
