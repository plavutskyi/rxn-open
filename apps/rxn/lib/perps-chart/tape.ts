import type { MarketFill } from './fill.ts';

/**
 * The big trades of a market: the fills at or over the market's own threshold, newest first — the tape beside
 * the chart and the rings on it. Pure.
 */

export const TAPE_ROWS = 6;

export function bigTrades<T extends MarketFill>(fills: readonly T[], thresholdUsd: number, rows = TAPE_ROWS): T[] {
  const out: T[] = [];
  for (let i = fills.length - 1; i >= 0 && out.length < rows; i -= 1) if (fills[i]!.usd >= thresholdUsd) out.push(fills[i]!);
  return out;
}

/** Dollars for a glance: $940, $12.4K, $1.25M. */
export function compactUsd(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `$${trim(abs / 1_000_000, abs >= 10_000_000 ? 1 : 2)}M`;
  if (abs >= 1_000) return `$${trim(abs / 1_000, abs >= 100_000 ? 0 : 1)}K`;
  return `$${Math.round(abs)}`;
}

const trim = (value: number, digits: number): string => String(Number(value.toFixed(digits)));

/** How long ago, as a count and its unit: seconds under a minute, minutes under an hour, then hours. */
export function agoParts(ms: number): Readonly<{ n: number; unit: 'seconds' | 'minutes' | 'hours' }> {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return { n: s, unit: 'seconds' };
  if (s < 3_600) return { n: Math.floor(s / 60), unit: 'minutes' };
  return { n: Math.floor(s / 3_600), unit: 'hours' };
}

/** How long ago, in the fewest characters: 4s, 2m, 1h (the page writes it in its own words: `chart.bigTrades`). */
export function ago(ms: number): string {
  const { n, unit } = agoParts(ms);
  return `${n}${unit[0]}`;
}
