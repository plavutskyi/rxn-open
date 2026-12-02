import type { Format } from '@/i18n/format';

/**
 * How the trader score writes its numbers: a gain and a loss each with its own sign, the same digits; a
 * price with the significant digits Hyperliquid keeps; a day in UTC, as the fills are timed. Pure.
 */

const MINUS = '−';

export function signedUsd(f: Format, n: number): string {
  const v = Math.abs(n) < 0.005 ? 0 : n;
  const body = f.usd(Math.abs(v), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v > 0 ? `+${body}` : v < 0 ? `${MINUS}${body}` : body;
}

export function signedPct(f: Format, n: number): string {
  const body = f.percent(Math.abs(n), { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  return n > 0.00005 ? `+${body}` : n < -0.00005 ? `${MINUS}${body}` : body;
}

export const pctOf = (f: Format, n: number): string => f.percent(n, { maximumFractionDigits: n < 0.1 ? 1 : 0 });

export const priceOf = (f: Format, px: number): string => f.number(px, { maximumSignificantDigits: 6 });

export const dayOf = (f: Format, t: number): string => f.date(t, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const momentOf = (f: Format, t: number): string => f.date(t, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' });

export const monthNameOf = (f: Format, from: number): string => f.date(from, { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** How long a trade was held: minutes, hours or days, in the language's own words. */
export function heldOf(f: Format, ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 120) return f.number(minutes, { style: 'unit', unit: 'minute', unitDisplay: 'short' });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return f.number(hours, { style: 'unit', unit: 'hour', unitDisplay: 'short' });
  return f.number(Math.round(hours / 24), { style: 'unit', unit: 'day', unitDisplay: 'short' });
}
