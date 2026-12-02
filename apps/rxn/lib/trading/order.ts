/**
 * RXN's builder on an order: whether it rides. Orders themselves go through the trade tools (`tools/`), on the engine's
 * own actions and rates (unchanged): 0.02 % on an order that may take liquidity, 0 on post-only.
 *
 * The builder rides on an order only when the server says the builder is paid (≥ 100 USDC, standard mode) and the person
 * approved a ceiling that covers it — otherwise the order goes without it, never refused for it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { ryntraTenthsFor } from '../../engine/ticket.ts';

/** RXN's rate on a market order, in tenths of a bp — the engine's: 20 (0.02 %). */
export const MARKET_TENTHS = ryntraTenthsFor('market', 'Ioc');

/** The builder an order may carry: the server's builder, once it is paid and the person's approved ceiling covers the rate. */
export function orderBuilder(builder: string | null, approvedTenths: number | null): string | null {
  return builder && approvedTenths !== null && approvedTenths >= MARKET_TENTHS ? builder : null;
}
