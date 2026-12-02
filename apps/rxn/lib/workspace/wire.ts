import { maxDecimals } from '../../engine/prodom.ts';
import type { SpotRead } from '../../engine/spot.ts';
import type { SpotPair } from '../spot/pairs.ts';
import type { Instrument, InstrumentKind } from './contract.ts';

/**
 * A desk window's market as the venue names it — one rule for every window type (a book, a chart, a tape, clusters,
 * the quotes, the ticket). A window holds a market as the desk does (`contract.ts`): the asset's own name, its kind and,
 * for a HIP-3 perp, its dex — «BTC» perp, «TSLA» perp on «xyz», «BTC» spot. The venue asks its books, trades and candles
 * by another name: the perp's coin («BTC», «xyz:TSLA») or the spot pair's («@142»). This module turns one into the other
 * both ways, and it is the only place that does:
 *
 * - **a perp** is the venue's own market of that name, or the dex's («xyz:TSLA»), once a list has named it;
 * - **a spot** coin is the pair the site's spot page lists under that name: the pair beside the perp of the same name
 *   (BTC → UBTC/USDC, `lib/spot/pairs.ts`), else the coin's own token against USDC that trades the most (UBTC counts as
 *   BTC: Unit's tokens go by the coin they bring over); a coin with none has no spot;
 * - **back**: a pair's coin («@142») is named as the spot page names it — by the perp it stands beside, else its token.
 *
 * Pure: tested by `wire.test.mjs`. The React hook that reads the stores is `market.ts` `useWire`.
 */

export type Venue = Readonly<{
  kind: InstrumentKind;
  /** What the book, trades, candles and orders are asked by: «BTC», «xyz:TSLA», «@142»; null — the venue has no such market (yet). */
  coin: string | null;
  /** The market as a window's head writes it: «BTC-USD», «TSLA-USD», «UBTC/USDC». */
  name: string;
  /** The tokens or the asset and its dollar: «UBTC» and «USDC»; «BTC» and «USD» on a perp. */
  base: string;
  quote: string;
  /** The market's lot: a size is cut to this many decimals. */
  szDecimals: number | null;
  /** The price rule counted as a perp's size decimals: a perp's own lot, a spot pair's lot less two (`pairs.ts` `spotPxSz`). */
  pxSz: number | null;
  /** The most decimals a price may carry: six less the lot on a perp, eight less on spot. */
  decimals: number | null;
  /** A spot order's asset id (10000 + the pair's index); null on a perp, whose id the trading code knows by its coin. */
  asset: number | null;
  /** The perp a spot pair stands beside (the spot ticket's name for it); the coin itself on a perp. */
  perp: string;
  /** A HIP-3 perp's dex; null on Hyperliquid's own list and on spot. */
  dex: string | null;
  /** The venue's list is still being read: a window waits instead of saying the market does not exist. */
  reading: boolean;
}>;

export type WireInputs = Readonly<{
  /** Every perp the page's lists named, by the venue's coin («BTC», «xyz:TSLA»): its lot. */
  known: Readonly<Record<string, Readonly<{ szDecimals: number }>>>;
  /** Hyperliquid's own list has been read. */
  listed: boolean;
  /** The HIP-3 dexes whose lists have been read (or failed to be). */
  dexes?: readonly string[];
  /** The spot list, null until read. */
  read: SpotRead | null;
  /** Each perp's spot pair, by the perp's coin. */
  pairs: ReadonlyMap<string, SpotPair>;
}>;

/** The perp's venue coin of an instrument: «xyz:TSLA» for a HIP-3 market. */
export const perpCoin = (i: Readonly<{ coin: string; dex?: string }>): string => (i.dex ? `${i.dex}:${i.coin}` : i.coin);

/** Unit names what it brings over by a «U» before the coin: UBTC is BTC's spot token. */
const unitOf = (base: string): string | null => (/^U[A-Z0-9]{2,}$/.test(base) ? base.slice(1) : null);

/** The spot market a spot coin names: the pair beside the perp of that name, else the coin's own token in USDC that trades most. */
export function spotMarketOf(coin: string, read: SpotRead, pairs: ReadonlyMap<string, SpotPair>): SpotRead['markets'][number] | null {
  const beside = pairs.get(coin);
  if (beside) {
    const found = read.markets.find((m) => m.coin === beside.coin);
    if (found) return found;
  }
  const upper = coin.toUpperCase();
  const own = read.markets.filter((m) => m.quote === 'USDC' && (m.base.toUpperCase() === upper || unitOf(m.base.toUpperCase()) === upper));
  return own.sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0))[0] ?? null;
}

/** The venue's market of a window's instrument. */
export function venueOf(instrument: Instrument, input: WireInputs): Venue {
  if (instrument.kind === 'perp') {
    const coin = perpCoin(instrument);
    const asset = input.known[coin];
    const name = `${instrument.coin}-USD`;
    const dex = instrument.dex ?? null;
    if (!asset) return { kind: 'perp', coin: null, name, base: instrument.coin, quote: 'USD', szDecimals: null, pxSz: null, decimals: null, asset: null, perp: coin, dex, reading: dex ? !(input.dexes ?? []).includes(dex) : !input.listed };
    return { kind: 'perp', coin, name, base: instrument.coin, quote: 'USD', szDecimals: asset.szDecimals, pxSz: asset.szDecimals, decimals: maxDecimals('perp', asset.szDecimals), asset: null, perp: coin, dex, reading: false };
  }
  const market = input.read ? spotMarketOf(instrument.coin, input.read, input.pairs) : null;
  if (!market) return { kind: 'spot', coin: null, name: `${instrument.coin}/USDC`, base: instrument.coin, quote: 'USDC', szDecimals: null, pxSz: null, decimals: null, asset: null, perp: instrument.coin, dex: null, reading: input.read === null };
  const perp = [...input.pairs.values()].find((p) => p.coin === market.coin)?.perp ?? instrument.coin;
  return { kind: 'spot', coin: market.coin, name: market.pair, base: market.base, quote: market.quote, szDecimals: market.szDecimals, pxSz: market.szDecimals - 2, decimals: maxDecimals('spot', market.szDecimals), asset: market.asset, perp, dex: null, reading: false };
}

/** A spot pair's coin («@142») as the desk names it: the perp it stands beside, else its token — Unit's by the coin it brings. */
export function spotNameOf(coin: string, read: SpotRead | null, pairs: ReadonlyMap<string, SpotPair>): string | null {
  for (const pair of pairs.values()) if (pair.coin === coin) return pair.perp;
  const market = read?.markets.find((m) => m.coin === coin);
  if (!market) return null;
  return unitOf(market.base) ?? market.base;
}

/**
 * A market as the venue names it, as a window holds it: «BTC» → BTC perp, «xyz:TSLA» → TSLA perp on xyz, «@142» (or a
 * pair's name, «PURR/USDC») → the coin's spot. Null for a spot pair the list does not hold, or a name a window cannot hold.
 */
export function instrumentOfVenue(coin: string, kind: InstrumentKind, read: SpotRead | null, pairs: ReadonlyMap<string, SpotPair>): Instrument | null {
  if (kind === 'spot') {
    const name = spotNameOf(coin, read, pairs);
    return name && /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/.test(name) ? { coin: name, kind: 'spot' } : null;
  }
  const colon = coin.indexOf(':');
  if (colon > 0) {
    const dex = coin.slice(0, colon);
    const own = coin.slice(colon + 1);
    return /^[a-z0-9]{1,16}$/.test(dex) && /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/.test(own) ? { coin: own, kind: 'perp', dex } : null;
  }
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/.test(coin) ? { coin, kind: 'perp' } : null;
}

/** Whether a coin has a spot pair the desk can open. */
export const hasSpot = (coin: string, input: Pick<WireInputs, 'read' | 'pairs'>): boolean => Boolean(input.read && spotMarketOf(coin, input.read, input.pairs));
