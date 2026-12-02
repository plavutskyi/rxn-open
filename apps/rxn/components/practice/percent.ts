import { formatPct } from '../../lib/market/hyperliquid.ts';

/**
 * A part of a whole in percent, as it is: two decimals, and more where two would make a loss or a gain read «0.00%» —
 * −$0.18 of $10,000 is «−0.0018%». Empty without a whole. Pure: `tests/practice-switch.test.mjs`.
 */
export function pctOf(part: number, whole: number): string {
  if (!(whole > 0) || !Number.isFinite(part)) return '';
  const pct = (part / whole) * 100;
  if (pct === 0 || Math.abs(pct) >= 0.005) return formatPct(pct);
  return formatPct(pct, Math.min(8, 1 - Math.floor(Math.log10(Math.abs(pct)))));
}
