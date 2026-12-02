/**
 * Hyperliquid's rules that set a spot order apart from a perp's, by the order's asset id alone — the price grid an
 * order is checked on before it is signed, and the cut on the fee of a pair between two dollars.
 *
 * How Hyperliquid numbers and prices its markets (its docs — for-developers/api/asset-ids, trading/tick-and-lot-size,
 * trading/fees):
 * - **Asset ids.** A perp of the first dex is its index (0, 1, …); a spot pair is `10000 + index`; a perp of a builder's
 *   dex (HIP-3) is `100000 + dex × 10000 + index`. So a spot pair is an id from 10 000 up to, not including, 100 000.
 * - **Price decimals.** Five significant figures (a whole number always) and at most `MAX_DECIMALS − szDecimals`
 *   decimals, where `MAX_DECIMALS` is 6 on a perp and 8 on spot. A cheap token with a lot of 0 is priced to the
 *   hundred-millionth: 0.00057612 on spot, where the perps' rule would allow 0.000576.
 * - **Pairs between two quote assets** (USDT0/USDC and the like) pay a fifth of the spot fee: «spot pairs between two
 *   spot quote assets have 80% lower taker fees, maker rebates, and user volume contribution». A quote asset is a token
 *   some spot pair is quoted in.
 *
 * Pure, no imports: `intent.ts` reads it while it checks every order, and `node --test` imports it directly.
 */

/** The first spot asset id: a spot pair's id is this plus its index. */
export const SPOT_ASSET_FIRST = 10_000;
/** The first id of a builder's dex (HIP-3): from here on every id is a perp again. */
export const BUILDER_DEX_ASSET_FIRST = 100_000;

/** A perp's price takes at most `6 − szDecimals` decimals. */
export const PERP_PRICE_DECIMALS = 6;
/** A spot price takes at most `8 − szDecimals` decimals. */
export const SPOT_PRICE_DECIMALS = 8;

/** The share of the spot fee a pair between two quote assets pays: a fifth. */
export const STABLE_PAIR_FEE_SHARE = 0.2;

/** Whether an asset id names a spot pair. */
export function isSpotAsset(asset: number): boolean {
  return Number.isInteger(asset) && asset >= SPOT_ASSET_FIRST && asset < BUILDER_DEX_ASSET_FIRST;
}

/** The most decimals a price on this asset may carry before its lot is taken off: 8 on spot, 6 on a perp. */
export function priceDecimalsFor(asset: number): number {
  return isSpotAsset(asset) ? SPOT_PRICE_DECIMALS : PERP_PRICE_DECIMALS;
}

/** Whether a pair trades between two quote assets: its base token is itself the quote of some spot pair. */
export function isStablePair(baseToken: number, quoteTokens: ReadonlySet<number>): boolean {
  return quoteTokens.has(baseToken);
}

/** A spot rate as a pair pays it: a fifth on a pair between two quote assets, the whole rate on any other. */
export function pairRate(rate: number, stable: boolean): number {
  return stable ? rate * STABLE_PAIR_FEE_SHARE : rate;
}
