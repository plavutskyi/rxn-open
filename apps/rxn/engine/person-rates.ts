/**
 * The person's own rates on Hyperliquid's perps, as every count of a full price takes them: their rates once read
 * (`userFees`), Hyperliquid's base rates until then — a taker's rate that is not above zero is not read yet; a maker's may
 * be a rebate, below zero, and stays as read. One rule for the professional ticket, the simple one and the best venue, so
 * the three never count the same order at different rates. A venue's own share and growth mode come on top of these
 * (`lib/trading/tools/quote.ts` `hyperliquidRateOn`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { HYPERLIQUID_BASE_TAKER_RATE } from "./market.ts";
import { HYPERLIQUID_BASE_MAKER_RATE } from "./ticket.ts";

export type PersonRates = Readonly<{ taker: number | null; maker: number | null }>;

export function personRates(rates: PersonRates): Readonly<{ taker: number; maker: number }> {
  return {
    taker: rates.taker !== null && Number.isFinite(rates.taker) && rates.taker > 0 ? rates.taker : HYPERLIQUID_BASE_TAKER_RATE,
    maker: rates.maker !== null && Number.isFinite(rates.maker) ? rates.maker : HYPERLIQUID_BASE_MAKER_RATE,
  };
}
