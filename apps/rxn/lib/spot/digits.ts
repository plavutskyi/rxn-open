/**
 * How a coin amount on spot is written: never more than is there. A balance is cut, not rounded — 999.6 WARS on a lot of
 * one reads 999, what 100 % sells, not 1,000 — and one under a single lot (what a fee or a transfer left) reads with
 * enough digits to show it, not as a bare 0.
 */

/** Digits for a coin amount on a pair of this lot (`szDecimals`). */
export function coinDigits(amount: number, lot: number): Intl.NumberFormatOptions {
  const step = 10 ** -Math.max(0, lot);
  if (amount > 0 && amount < step) return { maximumSignificantDigits: 3, roundingMode: 'trunc' };
  return { maximumFractionDigits: Math.max(0, lot), roundingMode: 'trunc' };
}
