/**
 * The gap between two venues' funding after what it costs to hold both legs:
 * short where the rate is higher (that side receives), long where it is lower
 * (that side pays least), for a span of hours — less the taker fee of opening
 * and closing each leg, and Ryntra's fee on a Hyperliquid leg.
 *
 * It is a signal, not a promise. It assumes the rates stay as they are now,
 * and they change every hour; it leaves out the spread and slippage of each
 * fill, the price gap between the venues, the money each leg ties up, and the
 * risk that one leg is filled and the other is not. The page says so beside it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { FUNDING_VENUES, RYNTRA_TAKER_FEE, VENUE_FACTS, type FundingVenue } from "./history-venues.ts";

export type NetSpread = Readonly<{
  /** Where to be short (the higher rate) and long (the lower). */
  short: FundingVenue;
  long: FundingVenue;
  hours: number;
  /** Fractions of the notional of one leg, over `hours`: the funding gap, the fees of both legs in and out, and what is left. */
  gross: number;
  fees: number;
  net: number;
}>;

/** Fees of one leg opened and closed at the market, as a fraction of its notional. */
export function roundTripFee(venue: FundingVenue): number {
  return 2 * (VENUE_FACTS[venue].taker + (venue === "hyperliquid" ? RYNTRA_TAKER_FEE : 0));
}

/**
 * The best pair of venues for a span of hours, from each venue's rate per
 * hour (null — no data there, left out): the largest gap left after fees,
 * even when that is below zero — then the page says fees eat the gap. Null
 * with fewer than two venues.
 */
export function bestNetSpread(hourly: Readonly<Partial<Record<FundingVenue, number | null>>>, hours: number): NetSpread | null {
  if (!(hours > 0)) return null;
  const present = FUNDING_VENUES.filter((venue) => typeof hourly[venue] === "number" && Number.isFinite(hourly[venue] as number));
  let best: NetSpread | null = null;
  for (const a of present) {
    for (const b of present) {
      if (a === b) continue;
      const high = hourly[a] as number;
      const low = hourly[b] as number;
      if (high < low) continue;
      const gross = (high - low) * hours;
      const fees = roundTripFee(a) + roundTripFee(b);
      const net = gross - fees;
      if (!best || net > best.net) best = { short: a, long: b, hours, gross, fees, net };
    }
  }
  return best;
}
