import { parseSpotMarkets, type SpotMarket, type SpotRead } from '../../engine/spot.ts';
import { isSpotCoin } from '../market/hyperliquid.ts';

/**
 * A perp's spot beside it: for a market of Hyperliquid's own perps, its pair on Hyperliquid's spot —
 * BTC → UBTC/USDC, ETH → UETH/USDC, SOL → USOL/USDC (Unit's tokens, hyperunit.xyz), HYPE → HYPE/USDC — found in the
 * venue's own list (`spotMetaAndAssetCtxs`, parsed by the engine's `spot.ts`), never in a table of pairs in the code:
 *
 * - **the quote** is the token the perp is margined in — its dex's `collateralToken` (USDC, token 0, for Hyperliquid's
 *   own perps): a basis against another dollar would count that dollar's own drift;
 * - **the base** is a token named as the perp is (HYPE, PURR) or as Unit names what it brings over — the perp's name
 *   after a «U» (UBTC, UETH, USOL, UZEC…), so an asset Unit adds tomorrow pairs without a release;
 * - **the price agrees**: a token of the same name that trades at another price is another thing (a memecoin under a
 *   big name, a thousandfold unit), so a pair whose price is more than `tolerance` away from the perp's is not its spot;
 * - **it trades**: a pair with less than `minVolumeUsd` in a day gives no basis worth reading;
 * - of several that pass, the one that trades most — and the pair shown stays until another trades `switchAt` times as
 *   much, so two of a size never take turns on screen.
 *
 * A HIP-3 market (`xyz:TSLA`) has no spot on Hyperliquid, nor has a perp none of whose candidates pass: then nothing is
 * shown — no empty box, no dash. Read only. Pure: tested by `pairs.test.mjs`.
 */

export { isSpotCoin, parseSpotMarkets, type SpotMarket, type SpotRead };

export const PAIRING = {
  /** How far a spot pair's price may stand from its perp's and still be its spot: 10 % (a dislocation stays paired). */
  tolerance: 0.1,
  /** A day's dollars a spot pair needs to be shown beside its perp. */
  minVolumeUsd: 100_000,
  /** Another pair takes the place of the one shown only when it trades this many times as much. */
  switchAt: 2,
  /** Unit names the assets it brings to Hyperliquid by this letter before their own name (docs.hyperunit.xyz). */
  unitPrefix: 'U',
} as const;

export type PairingRules = Readonly<{ tolerance: number; minVolumeUsd: number; switchAt: number; unitPrefix: string }>;

/** A perp's spot pair, as the page shows it and reads its book, trades and candles. */
export type SpotPair = Readonly<{
  /** The perp it stands beside: «BTC». */
  perp: string;
  /** What its book, trades and candles are asked by: «@142» (or «PURR/USDC», the first pair). */
  coin: string;
  /** The tokens' own names: «UBTC/USDC». */
  pair: string;
  base: string;
  quote: string;
  /** The id a spot order names, 10000 + the pair's index — for the spot ticket, a later step; nothing here orders. */
  asset: number;
  /** The base token's lot: a spot size is written with this many decimals at most. */
  szDecimals: number;
  /**
   * The size decimals a perp would carry for the same price rule. Hyperliquid writes a spot price with at most
   * 8 − szDecimals decimals and a perp's with 6 − szDecimals (trading/tick-and-lot-size); every price helper of the page
   * counts 6 − szDecimals, so a spot price is written and stepped with szDecimals − 2 — below zero for a coarse lot.
   */
  pxSz: number;
  /** The pair's middle and mark at the last read of the list; the live middle comes with the socket's `allMids`. */
  mid: number | null;
  /** The price a day ago, from the venue's own day (`prevDayPx`); null when it does not say. */
  prevDay: number | null;
  volume24h: number | null;
}>;

/** A perp as the pairing reads it: its coin and its price now (the mark), null until known. */
export type PerpPrice = Readonly<{ coin: string; price: number | null }>;

/** A spot price's decimals as a perp's would be counted: two more decimals than a perp's at the same lot. */
export const spotPxSz = (szDecimals: number): number => szDecimals - 2;

/** The price a day ago from the engine's reading of the day: the mark and its change over the day. */
function prevDayOf(market: SpotMarket): number | null {
  if (market.mark === null || market.change24h === null) return null;
  const prev = market.mark / (1 + market.change24h / 100);
  return Number.isFinite(prev) && prev > 0 ? prev : null;
}

/** A spot market of the list as the page reads it beside a perp. */
export function spotPairOf(market: SpotMarket, perp: string): SpotPair {
  return {
    perp,
    coin: market.coin,
    pair: market.pair,
    base: market.base,
    quote: market.quote,
    asset: market.asset,
    szDecimals: market.szDecimals,
    pxSz: spotPxSz(market.szDecimals),
    mid: market.mid !== null && market.mid > 0 ? market.mid : null,
    prevDay: prevDayOf(market),
    volume24h: market.volume24h,
  };
}

/** The names a perp's spot base may carry: its own, and Unit's for it. A HIP-3 market's coin has none. */
export function baseNamesOf(perp: string, rules: PairingRules = PAIRING): readonly string[] {
  if (!perp || perp.includes(':') || !/^[A-Za-z0-9]{1,16}$/.test(perp)) return [];
  return [perp, `${rules.unitPrefix}${perp}`];
}

/**
 * Every perp's spot pair that the list holds: by the perp's coin. A perp whose price is not known yet waits for the next
 * pairing rather than being paired on the name alone. `prev` — the pairs shown now: one that still passes stays unless
 * another trades `switchAt` times as much.
 */
export function pairsOf(input: Readonly<{ perps: readonly PerpPrice[]; spot: SpotRead; quoteToken: number; rules?: PairingRules; prev?: ReadonlyMap<string, SpotPair> }>): ReadonlyMap<string, SpotPair> {
  const rules = input.rules ?? PAIRING;
  const byBase = new Map<string, SpotMarket[]>();
  for (const market of input.spot.markets) {
    if (market.quoteToken !== input.quoteToken) continue;
    const list = byBase.get(market.base);
    if (list) list.push(market);
    else byBase.set(market.base, [market]);
  }
  const out = new Map<string, SpotPair>();
  for (const perp of input.perps) {
    const price = perp.price;
    if (price === null || !(price > 0) || out.has(perp.coin)) continue;
    let best: SpotMarket | null = null;
    let shown: SpotMarket | null = null;
    const was = input.prev?.get(perp.coin)?.coin;
    for (const name of baseNamesOf(perp.coin, rules)) {
      for (const market of byBase.get(name) ?? []) {
        const px = market.mid ?? market.mark;
        const volume = market.volume24h ?? 0;
        if (px === null || !(px > 0) || volume < rules.minVolumeUsd) continue;
        if (Math.abs(px / price - 1) > rules.tolerance) continue;
        if (market.coin === was) shown = market;
        if (!best || volume > (best.volume24h ?? 0)) best = market;
      }
    }
    const kept = shown && best && (best.volume24h ?? 0) < rules.switchAt * (shown.volume24h ?? 0) ? shown : best;
    if (kept) out.set(perp.coin, spotPairOf(kept, perp.coin));
  }
  return out;
}
