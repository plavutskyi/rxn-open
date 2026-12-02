import type { BubbleSize } from './settings.ts';

/**
 * The drawing rules the tape and the footprint share: a circle's radius from its dollars, the market's own «big trade»
 * when the person set none, the ticks of the time and price axes, and the short ways a canvas writes sums, sizes, prices
 * and times. Pure: tested by `bubbles.test.mjs`.
 */

/** The radius of the smallest and of the largest circle, px. */
export const BUBBLE_RADIUS: Readonly<Record<BubbleSize, readonly [number, number]>> = { s: [2, 14], m: [2.5, 22], l: [3, 32] };

/**
 * A circle's radius: its area grows with its dollars — a trade four times larger is twice as wide — and reaches the
 * largest at four times the big trade, so a big trade is always at least half way.
 */
export function radiusOf(usd: number, bigUsd: number, size: BubbleSize = 'm'): number {
  const [lo, hi] = BUBBLE_RADIUS[size];
  if (!(usd > 0)) return lo;
  const full = Math.max(1, bigUsd) * 4;
  return lo + (hi - lo) * Math.min(1, Math.sqrt(usd / full));
}

/** The nearest of 1, 2 and 5 times a power of ten at or under `value`. */
/* A power of ten written exactly: 1e-5, not 0.000009999999999999999. */
const tenTo = (exp: number): number => Number(`1e${exp}`);

export function niceFloor(value: number): number {
  if (!(value > 0) || !Number.isFinite(value)) return 0;
  const power = tenTo(Math.floor(Math.log10(value)));
  const lead = value / power;
  return Number(((lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * power).toPrecision(12));
}

/** The nearest of 1, 2 and 5 times a power of ten at or over `value`. */
export function niceCeil(value: number): number {
  if (!(value > 0) || !Number.isFinite(value)) return 1;
  const power = tenTo(Math.floor(Math.log10(value)));
  const lead = value / power;
  return Number(((lead <= 1 + 1e-9 ? 1 : lead <= 2 + 1e-9 ? 2 : lead <= 5 + 1e-9 ? 5 : 10) * power).toPrecision(12));
}

/** At least this many trades before the market's own big trade is read from them. */
export const AUTO_BIG_MIN_TRADES = 30;
/** Below this, no trade is called big, however quiet the market. */
export const AUTO_BIG_FLOOR = 1_000;

/**
 * The market's own big trade: the sum only the largest 3 % of its recent trades reach, rounded down to 1, 2 or 5 times
 * a power of ten — $100K on BTC, $2K on a quiet market — never under $1 000. Null with too few trades to tell.
 */
export function autoBig(usds: readonly number[]): number | null {
  const list = usds.filter((u) => u > 0 && Number.isFinite(u)).sort((a, b) => a - b);
  if (list.length < AUTO_BIG_MIN_TRADES) return null;
  const at = list[Math.min(list.length - 1, Math.floor(list.length * 0.97))]!;
  return Math.max(AUTO_BIG_FLOOR, niceFloor(at));
}

const TIME_STEPS = [1_000, 2_000, 5_000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 900_000, 1_800_000, 3_600_000, 7_200_000, 14_400_000];

/** Moments for a time axis from `from` to `to`, at a round step that leaves at most `most` of them. */
export function timeTicks(from: number, to: number, most: number): number[] {
  if (!(to > from) || most < 1) return [];
  const want = (to - from) / most;
  const step = TIME_STEPS.find((s) => s >= want) ?? TIME_STEPS[TIME_STEPS.length - 1]!;
  const out: number[] = [];
  for (let t = Math.ceil(from / step) * step; t <= to && out.length < 1_000; t += step) out.push(t);
  return out;
}

/** Prices for a price axis from `lo` to `hi`, at a round step that leaves at most `most` of them. */
export function priceTicks(lo: number, hi: number, most: number): Readonly<{ step: number; ticks: number[] }> {
  if (!(hi > lo) || most < 1) return { step: 0, ticks: [] };
  const step = niceCeil((hi - lo) / most);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  const ticks: number[] = [];
  for (let p = Math.ceil(lo / step - 1e-9) * step; p <= hi + step * 1e-9 && ticks.length < 1_000; p += step) ticks.push(Number(p.toFixed(Math.min(12, decimals))));
  return { step, ticks };
}

const trim = (text: string): string => (text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text);

/** A sum short enough for a circle: `$950`, `$12.4K`, `$1.25M`, `$3.1B`. */
export function compactUsd(usd: number): string {
  if (!Number.isFinite(usd)) return '$0';
  const sign = usd < 0 ? '-' : '';
  const n = Math.abs(usd);
  if (n < 1_000) return `${sign}$${Math.round(n)}`;
  const [value, unit] = n < 1e6 ? [n / 1e3, 'K'] : n < 1e9 ? [n / 1e6, 'M'] : [n / 1e9, 'B'];
  return `${sign}$${trim(value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2))}${unit}`;
}

/** A size in coins short enough for a cell: `0.0123`, `1.25`, `125`, `12.5K`, `1.2M`. */
export function compactSize(size: number): string {
  if (!Number.isFinite(size) || size === 0) return '0';
  const sign = size < 0 ? '-' : '';
  const n = Math.abs(size);
  if (n >= 1e6) return `${sign}${trim((n / 1e6).toFixed(n >= 1e8 ? 0 : 1))}M`;
  if (n >= 1e4) return `${sign}${trim((n / 1e3).toFixed(n >= 1e5 ? 0 : 1))}K`;
  if (n >= 100) return `${sign}${Math.round(n)}`;
  if (n >= 1) return `${sign}${trim(n.toFixed(2))}`;
  /* Under one coin: three figures that matter. */
  const decimals = Math.min(8, Math.max(2, 2 - Math.floor(Math.log10(n))));
  return `${sign}${trim(n.toFixed(decimals))}`;
}

/** A price on its step's decimals. */
export const priceText = (price: number, decimals: number): string => price.toFixed(Math.max(0, Math.min(12, decimals)));

const pad = (n: number): string => String(n).padStart(2, '0');

/** A moment on the device's clock: `14:05:09`, or `14:05` when the seconds say nothing. */
export function clockText(ms: number, seconds = true): string {
  const d = new Date(ms);
  return seconds ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
