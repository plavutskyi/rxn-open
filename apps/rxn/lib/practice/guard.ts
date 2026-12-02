import { venuePrice } from './drafts.ts';

/**
 * The Guard in practice: where the Guard would stand ahead of a practice position's liquidation, drawn on
 * the chart and said in the position's row; when the price reaches it, the practice position closes at the market, as
 * the Guard's stop-market would on Hyperliquid. On by default, off per market by one tap, as live.
 *
 * The same rule as the live Guard's `guardPlace` (`lib/trading/tools/guard.ts`) — `way` of the way from the entry to
 * the liquidation, at least `minRoom` of its price before it — kept here because practice reaches no trading code; a
 * test there holds the two to the same place.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** The Guard settings, as practice uses them: the same numbers. */
export const PRACTICE_GUARD = { way: 0.8, minRoom: 0.005 } as const;

/** Where the Guard of a practice position stands, on the venue's grid; null with nothing to guard. */
export function practiceGuardAt(input: Readonly<{ side: 'long' | 'short'; entry: number | null; liquidation: number | null; szDecimals: number }>): number | null {
  const { side, entry, liquidation } = input;
  if (liquidation === null || !(liquidation > 0) || entry === null || !(entry > 0)) return null;
  const long = side === 'long';
  const distance = long ? entry - liquidation : liquidation - entry;
  const room = Math.max((1 - PRACTICE_GUARD.way) * Math.max(distance, 0), PRACTICE_GUARD.minRoom * liquidation);
  const raw = long ? liquidation + room : liquidation - room;
  return raw > 0 ? Number(venuePrice(raw, input.szDecimals)) : null;
}

/** Whether a price has reached the Guard: at or under it for a long, at or over it for a short. */
export function guardReached(side: 'long' | 'short', guard: number, price: number | null): boolean {
  if (price === null || !(price > 0)) return false;
  return side === 'long' ? price <= guard : price >= guard;
}
