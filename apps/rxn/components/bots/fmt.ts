import type { useFormat } from '@/i18n/client';

/**
 * How the bots page writes its figures: tabular, the sign always said — a loss as loud as a gain — and a price
 * as a rule says it. Green and red belong to the figures alone (`toneOf`).
 */

export type Fmt = ReturnType<typeof useFormat>;

/** Dollars with their sign: «+$42.10», «−$4.20»; nothing as «$0.00». */
export function signedUsd(f: Fmt, v: number): string {
  const abs = f.usd(Math.abs(v), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return Math.abs(v) < 0.005 ? f.usd(0, { minimumFractionDigits: 2 }) : `${v > 0 ? '+' : '−'}${abs}`;
}

/** A share with its sign: «+4.12%», «−0.8%». */
export function signedShare(f: Fmt, v: number, digits = 2): string {
  const abs = f.percent(Math.abs(v), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return Math.abs(v) < 0.5 * 10 ** -(digits + 2) ? f.percent(0, { minimumFractionDigits: digits }) : `${v > 0 ? '+' : '−'}${abs}`;
}

/** Up, down or flat: the colour of a figure, never of its words. */
export const toneOf = (v: number, eps = 0.005): 'up' | 'down' | 'flat' => (Math.abs(v) < eps ? 'flat' : v > 0 ? 'up' : 'down');

/** A price as a rule says it: whole above ten thousand, one decimal above a thousand, finer below. */
export const priceOf = (f: Fmt, v: number) => f.number(v, { maximumFractionDigits: v >= 10_000 ? 0 : v >= 1_000 ? 1 : v >= 1 ? 4 : 6 });
