/**
 * What arrived through Unit and sits on the account's spot: each Unit token it holds (known by its token id, never a
 * name — `unit.ts`), what of it is free, its USDC pair and that pair's middle — the rows «Sell for USDC» stands on.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseSpotMarkets, type SpotRead } from '../../engine/spot.ts';
import { unitDust, unitsFrom } from '../../engine/unit-money.ts';
import type { Network } from '../network.ts';
import type { SpotState } from '../trading/account.ts';
import { info } from '../trading/venue.ts';
import type { SpotPair } from './sell.ts';
import { unitAssets, type UnitAsset } from './unit.ts';

export type Holding = Readonly<{
  asset: UnitAsset;
  /** The spot token's name on this network: «UBTC» (testnet's BTC is «UNIT»). */
  coin: string;
  total: number;
  free: number;
  /** Its pair against USDC, or null when Hyperliquid lists none. */
  pair: SpotPair | null;
  mid: number | null;
}>;

/** USDC's index among spot tokens. */
const USDC = 0;

/** An asset's spot token against USDC — of several pairs, the one that trades the most — and its middle; null when none is listed. */
export function unitPair(network: Network, meta: SpotRead | null, asset: UnitAsset): Readonly<{ pair: SpotPair; mid: number | null }> | null {
  const token = meta?.tokens.find((t) => t.tokenId?.toLowerCase() === asset.tokenId[network]);
  if (!meta || !token) return null;
  const market = meta.markets.filter((m) => m.baseToken === token.index && m.quoteToken === USDC).sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0))[0];
  if (!market) return null;
  return { pair: { asset: market.asset, coin: market.coin, base: token.name, szDecimals: market.szDecimals }, mid: market.mid ?? null };
}

/** The middle of an asset's spot token against USDC; null when none is listed or it has no middle now. */
export function unitMid(network: Network, meta: SpotRead | null, asset: UnitAsset): number | null {
  return unitPair(network, meta, asset)?.mid ?? null;
}

/**
 * The Unit tokens the account holds, the largest first by worth: from its spot balances and the spot meta (with each
 * pair's middle). A token with nothing in it is left out, and so is one with only dust (`engine/unit-money.ts`
 * `unitDust`): less than a lot of its pair and less than Unit's minimum — what «Sell for USDC» left, which neither a sale
 * nor the way back can take, never a row with «Sell» beside it.
 */
export function unitHoldings(network: Network, spot: SpotState, meta: SpotRead): readonly Holding[] {
  const out: Holding[] = [];
  for (const asset of unitAssets(network)) {
    const token = meta.tokens.find((t) => t.tokenId?.toLowerCase() === asset.tokenId[network]);
    if (!token) continue;
    const balance = spot.balances.get(token.index);
    if (!balance || !(balance.total > 0)) continue;
    /* The pair against USDC; of several, the one that trades the most. */
    const market = meta.markets.filter((m) => m.baseToken === token.index && m.quoteToken === USDC).sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0))[0];
    const decimals = token.weiDecimals;
    const total = unitsFrom(balance.total, decimals);
    const min = unitsFrom(asset.min, decimals);
    if (total !== null && min !== null && unitDust({ free: total, min, decimals, szDecimals: market?.szDecimals ?? null })) continue;
    out.push({
      asset,
      coin: token.name,
      total: balance.total,
      free: Math.max(0, balance.total - balance.hold),
      pair: market ? { asset: market.asset, coin: market.coin, base: token.name, szDecimals: market.szDecimals } : null,
      mid: market?.mid ?? null,
    });
  }
  return out.sort((a, b) => b.total * (b.mid ?? 0) - a.total * (a.mid ?? 0));
}

/** Spot pairs, tokens and each pair's middle (weight 20). */
export async function readSpotMeta(signal?: AbortSignal): Promise<SpotRead> {
  const read = parseSpotMarkets(await info({ type: 'spotMetaAndAssetCtxs' }, signal));
  if (!read) throw new Error('spot meta');
  return read;
}
