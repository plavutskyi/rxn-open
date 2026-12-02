/**
 * The spot ticket's line for dollars typed at or over Hyperliquid's $10 minimum that still fall under it — without it
 * «Orders start at $10» reads against the $10 or $11 in the field. It names what cut the amount and the least that goes
 * through (`engine/spot-minimum.ts`): the lot, when it took more than a market order's room, with what the lot leaves at
 * the expected price — cut down to the cent, so a $9.997 never reads as $10.00 next to a refusal; a single lot worth more
 * than the dollars typed; else the room past the book. Null when the amount is in coins, under $10, or no amount in reach
 * clears the minimum: the ticket's plain problem then says it.
 */

import { MIN_ORDER_USD } from '../../../engine/market.ts';
import { spotLeastUsd, spotShortBy } from '../../../engine/spot-minimum.ts';
import type { SpotQuote, SpotQuoteInput } from '../../../engine/spot-order.ts';

export type SpotMinimumLine = Readonly<{ key: 'belowLot' | 'belowRoom' | 'belowOneLot'; slots: Readonly<Record<string, string>> }>;

/** Dollars cut down to the cent: what is left never reads as more than it is. */
export const centDown = (usd: number) => Math.floor(usd * 100 + 1e-9) / 100;

export function spotMinimumLine(
  input: SpotQuoteInput,
  quote: SpotQuote,
  format: Readonly<{ name: string; usd: (v: number) => string; coins: (v: number) => string }>,
): SpotMinimumLine | null {
  const amount = input.request.amount;
  if (quote.problem !== 'BELOW_MINIMUM' || !('usd' in amount) || !(amount.usd >= MIN_ORDER_USD)) return null;
  const least = spotLeastUsd(input);
  if (least === null) return null;
  const name = format.name;
  const by = spotShortBy(quote);
  if (by === 'oneLot') return { key: 'belowOneLot', slots: { name, size: format.coins(10 ** -Math.max(0, input.pair.szDecimals)), usd: format.usd(least) } };
  if (by === 'room') return { key: 'belowRoom', slots: { usd: format.usd(least) } };
  return { key: 'belowLot', slots: { size: format.coins(quote.sizeNumber), name, value: format.usd(centDown(quote.notional)), usd: format.usd(least) } };
}
