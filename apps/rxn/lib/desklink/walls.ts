import { WALL_TIERS, tierOf, type DensityChange } from '../../engine/screen.ts';

/**
 * Walls in a book: how two books apart differ in the desk's bars of dollars (`WALL_TIERS`) — what a book says
 * on the desk's bus as `density` (`bus.ts`). A level whose dollars crossed a bar up is `appear` (with what it held
 * before, `was`, 0 for a level new); one that crossed down, or is gone, is `vanish` (`usd` 0 for a level gone). A level
 * that moved inside one bar says nothing. Only a price both books span counts: a level that came into sight or went out
 * of it as the book moved neither came nor went.
 *
 * Pure: tested by `walls.test.mjs`.
 */

export type Level = Readonly<{ price: number; size: number }>;
export type Side = Readonly<{ bids: readonly Level[]; asks: readonly Level[] }>;

/** The span of prices a side of a book covers: from its best to its furthest level. */
function spanOf(levels: readonly Level[]): readonly [number, number] | null {
  if (!levels.length) return null;
  let lo = Infinity;
  let hi = -Infinity;
  for (const l of levels) {
    lo = Math.min(lo, l.price);
    hi = Math.max(hi, l.price);
  }
  return [lo, hi];
}

const within = (span: readonly [number, number] | null, price: number): boolean => span !== null && price >= span[0] && price <= span[1];

const dollarsBy = (levels: readonly Level[]): Map<number, Level> => new Map(levels.filter((l) => l.price > 0 && l.size >= 0).map((l) => [l.price, l]));

/** What changed between two books in the bars of dollars, bids then asks. */
export function wallChanges(before: Side, after: Side, coin: string, market: 'perp' | 'spot', at: number, tiers: readonly number[] = WALL_TIERS): DensityChange[] {
  const out: DensityChange[] = [];
  for (const side of ['bid', 'ask'] as const) {
    const was = side === 'bid' ? before.bids : before.asks;
    const now = side === 'bid' ? after.bids : after.asks;
    const wasSpan = spanOf(was);
    const nowSpan = spanOf(now);
    const wasBy = dollarsBy(was);
    const nowBy = dollarsBy(now);
    for (const price of new Set([...wasBy.keys(), ...nowBy.keys()])) {
      // Both books must see the price: a level that only scrolled into sight or out of it is no news.
      if (!within(wasSpan, price) || !within(nowSpan, price)) continue;
      const a = wasBy.get(price);
      const b = nowBy.get(price);
      const usdWas = a ? a.price * a.size : 0;
      const usdNow = b ? b.price * b.size : 0;
      if (tierOf(usdWas, tiers) === tierOf(usdNow, tiers)) continue;
      out.push({ coin, market, side, price, size: b?.size ?? 0, usd: usdNow, was: usdWas, state: usdNow > usdWas ? 'appear' : 'vanish', at });
    }
  }
  return out;
}
