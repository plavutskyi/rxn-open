/**
 * The quick sums under a prediction ticket's amount: the figures are the engine's (`engine/outcome-sums.ts`);
 * here only how a sum is written into the field.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export { SUM_LADDER, SUMS_SHOWN, quickSums, spendableUsd, type QuickSum } from '../../engine/outcome-sums.ts';

/** A sum as the field takes it: whole dollars without decimals, else to the cent. */
export function sumText(usd: number): string {
  const c = Math.round(usd * 100);
  return c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2);
}
