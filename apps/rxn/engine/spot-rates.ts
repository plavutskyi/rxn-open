/**
 * Hyperliquid's base spot rates, when the account's own are not known yet: a spot order's fee, and an outcome's sale
 * (HIP-4 works its fee from these). One place, read by the spot ticket and the outcome positions alike.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */
export const HYPERLIQUID_SPOT_RATES = { taker: 0.0007, maker: 0.0004 } as const;
