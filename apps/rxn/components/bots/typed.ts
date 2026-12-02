/**
 * A typed share or a small figure — a percent, a multiplier, a number of ATRs — where a comma is the decimal mark, as
 * many languages write it: «0,1» is 0.1, never 1. Dollars keep `typedNumber` (`components/grid/picture.ts`), where a
 * comma groups thousands. Null while it is not one number: «0,1.5» or «1,2,3» is refused, never guessed.
 *
 * Pure. No imports: `node --test` imports this module directly.
 */
export function typedShare(value: string): number | null {
  const plain = value.replace(/\s/g, '');
  if (plain === '' || (plain.match(/[.,]/g) ?? []).length > 1) return null;
  const n = Number(plain.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
