/**
 * The rates an order is counted at, one function for every place that counts a full price before the press —
 * the ticket's promise of a receipt (`lib/trading/promise.ts`) and an algorithm's plan in its journal
 * (`lib/trading/algo-plan.ts`): Hyperliquid's taker and maker rates for the person, read or the base ones while not read,
 * on the market as Hyperliquid scales them (a HIP-3 market's deployer share, growth mode — `onMarket`); RXN's rate on this
 * order and on one that takes, in tenths of a basis point, counted only while RXN's builder is paid.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { HYPERLIQUID_BASE_TAKER_RATE } from "./market.ts";
import { HYPERLIQUID_BASE_MAKER_RATE } from "./ticket.ts";

export type OrderRates = Readonly<{
  takerRate: number;
  makerRate: number;
  /** RXN's rate on this order; on an order that takes on this market (a chase's «take», the sizes compared). */
  rxnRate: number;
  rxnMarketRate: number;
}>;

export function orderRates(args: Readonly<{
  /** The person's rates on Hyperliquid; null while not read. A rebate (below zero) is a maker's own. */
  taker: number | null;
  maker: number | null;
  /** RXN's builder is paid now (the server names one): when not, no RXN rate is counted. */
  counted: boolean;
  /** RXN's rate on this order and on one that takes, tenths of a basis point. */
  rxnTenths: number;
  marketTenths: number;
  /** Hyperliquid's rate as this market has it (`hyperliquidRateOn`). */
  onMarket: (rate: number) => number;
}>): OrderRates {
  return {
    takerRate: args.onMarket(args.taker !== null && args.taker > 0 ? args.taker : HYPERLIQUID_BASE_TAKER_RATE),
    makerRate: args.onMarket(args.maker !== null && Number.isFinite(args.maker) ? args.maker : HYPERLIQUID_BASE_MAKER_RATE),
    rxnRate: args.counted ? args.rxnTenths / 100_000 : 0,
    rxnMarketRate: args.counted ? args.marketTenths / 100_000 : 0,
  };
}
