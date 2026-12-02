/**
 * The best venue in the ticket: each venue of the market the ticket is on, as the engine's comparison takes it
 * (`engine/best-venue.ts`) — its book, Hyperliquid's rates there and RXN's, the middle its market order is bounded from,
 * Balanced's worst price, this hour's funding, its oracle and the token its margin is held in. The ticket's own venue is
 * counted from exactly what the ticket counts its row from (`Ticket.tsx`: `exchangeRates`, `smartWays`), so its market
 * order reads the same; another venue from what the page's market data already holds of it — its growth mode, its
 * deployer's share and its dex's margin token from the venue's list (`lib/market/hyperliquid.ts`, `lib/market/store.ts`),
 * its day from the market data, its book from the page's one book feed. Nothing here counts a price: the engine does.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { BEST_VENUE_MAX, bestVenue, type VenueInput, type VenueVerdict } from '../../engine/best-venue.ts';
import type { PersonRates } from '../../engine/person-rates.ts';
import type { FillWay, SmartBook } from '../../engine/smart-order.ts';
import { defaultCap } from './algo/chase.ts';
import { smartRxnRates } from './fill-way.ts';
import { exchangeRates } from './full-price.ts';

/** One venue as the comparison needs it: the market's terms, its day, its margin token, its book now. */
export type VenueSide = Readonly<{
  coin: string;
  szDecimals: number;
  growth: boolean;
  /** The deployer's share of Hyperliquid's fee; null — not said, counted as 1 (the dearer reading). */
  feeScale: number | null;
  /** The market's middle and mark as the market data has them — the ticket's own `market.mid` and `market.mark` on its venue. */
  mid: number | null;
  mark: number | null;
  /** Hyperliquid's oracle price: funding is paid on it, and the ticket's venue's is the price all are counted from. */
  oracle: number | null;
  /** This hour's funding rate, a fraction: positive — longs pay. */
  funding: number | null;
  /** The spot token the dex holds margin in (0 — USDC); null — not said. */
  collateral: number | null;
  /** Its book now, live; null — not read yet, or no longer live (`stale`). */
  book: SmartBook | null;
  stale?: boolean;
}>;

/**
 * A venue as the engine takes it: Hyperliquid's rates there (`exchangeRates` — the person's own, its share, growth mode),
 * RXN's rates by its growth mode and whether RXN's builder is counted, the market order's middle, Balanced's worst price
 * from the best price of the order's side, funding and the oracle, the margin token.
 */
export function venueInput(venue: VenueSide, side: 'long' | 'short', rates: PersonRates, counted: boolean): VenueInput {
  const own = side === 'long' ? venue.book?.bids[0]?.price : venue.book?.asks[0]?.price;
  return {
    coin: venue.coin,
    book: venue.book,
    stale: venue.stale === true,
    szDecimals: venue.szDecimals,
    growth: venue.growth,
    rates: { ...exchangeRates(rates, venue), ...smartRxnRates(venue.growth, counted) },
    orderMid: venue.mid ?? venue.mark,
    marketMid: venue.mid,
    cap: own ? defaultCap(side, own, venue.szDecimals) : null,
    funding: venue.funding,
    oracle: venue.oracle,
    collateral: venue.collateral,
  };
}

/**
 * The other venues whose books are read: the busiest by the day's volume, at most `BEST_VENUE_MAX` with the ticket's own —
 * each one is a book more held.
 */
export function venuesToRead(coin: string, venues: readonly string[], volume: (coin: string) => number): readonly string[] {
  return venues
    .filter((c) => c !== coin)
    .map((c, i) => ({ c, i, v: volume(c) }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .slice(0, BEST_VENUE_MAX - 1)
    .map((x) => x.c);
}

/** The comparison for this order: the ticket's own venue first, then the others in the order given. */
export function compareVenues(order: Readonly<{ side: 'long' | 'short'; coins: number; way: FillWay }>, here: VenueSide, others: readonly VenueSide[], rates: PersonRates, counted: boolean): VenueVerdict {
  return bestVenue(order, [here, ...others].map((v) => venueInput(v, order.side, rates, counted)));
}
