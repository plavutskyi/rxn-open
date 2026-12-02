/**
 * RXN's rate on what its algorithms send : 0.01 % on every post-only
 * order a chase or a scale rests — `f` = 10 in Hyperliquid's tenths of a basis point. Never above the market's own rate
 * on an order that takes: on a HIP-3 market in growth mode that is 0.005 %, so the algorithm pays that.
 * What an algorithm sends that takes liquidity («take the rest» of a chase) pays the rate of an order that takes.
 *
 * A post-only order placed by hand stays at 0 (`RYNTRA_FEE_TENTHS.maker` in the engine, unchanged): the rate rides on
 * the request (`OrderRequest.algo`), not on the order's kind.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { ryntraTenthsFor } from '../../../engine/ticket.ts';

/** 1 bp, in Hyperliquid's tenths of a basis point. */
export const ALGO_PASSIVE_TENTHS = 10;

/** RXN's rate on an algorithm's post-only order on this market: 1 bp, or the market's own taker rate when that is lower. */
export function algoPassiveTenths(growth: boolean): number {
  return Math.min(ALGO_PASSIVE_TENTHS, ryntraTenthsFor('market', 'Ioc', growth));
}
