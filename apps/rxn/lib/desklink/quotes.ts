import type { Quote } from '../../engine/screen.ts';
import type { SpotRead } from '../../engine/spot.ts';
import type { ScreenRow } from '../screener/screen.ts';
import type { SpotPair } from '../spot/pairs.ts';
import { listOf, type ListedPair } from '../spot/list.ts';

/**
 * Every market of the venue as one list for the desk: Hyperliquid's own perps and the HIP-3 dexes' (the
 * screener's rows, with their hour, open interest, leverage and listing), and the spot pairs as the spot market lists
 * them (`../spot/list.ts`): quoted in USDC, trading at least its floor a day or beside a perp, by the name a person knows
 * — Unit's UBTC/USDC is BTC — the tokens' own pair name kept beside it. The desk and the spot page name a pair alike.
 *
 * Pure: tested by `quotes.test.mjs`.
 */

/** A perp's row as a quote. */
export function perpQuote(r: ScreenRow): Quote {
  return {
    coin: r.coin,
    kind: 'perp',
    dex: r.dex,
    base: r.symbol,
    quote: 'USD',
    name: r.name,
    pxSz: r.szDecimals,
    price: r.price,
    change1h: r.change1h,
    change24h: r.change,
    volume: r.volume,
    funding: r.funding,
    openInterest: r.openInterest,
    maxLeverage: r.maxLeverage,
    listedAt: r.listed?.t ?? null,
  };
}

export type SpotInputs = Readonly<{
  read: SpotRead | null;
  /** Each perp's spot pair, by the perp's coin. */
  pairs: ReadonlyMap<string, SpotPair>;
  /** Live middles of spot pairs, by the pair's coin (`@142`). */
  mids: Readonly<Record<string, number>>;
  /** Each pair's move over the last hour, by coin, where the desk has watched it that long. */
  hour?: Readonly<Record<string, number | null>>;
}>;

/** A listed pair as a quote: its live middle over the list's, its day's change counted to that price. */
export function spotQuote(pair: ListedPair, live: number | undefined, hour: number | null): Quote {
  const price = live !== undefined && live > 0 ? live : pair.mid;
  const change24h = price !== null && pair.prevDay !== null ? ((price - pair.prevDay) / pair.prevDay) * 100 : pair.change;
  return {
    coin: pair.coin,
    kind: 'spot',
    dex: '',
    base: pair.name,
    quote: pair.quote,
    name: `${pair.base}/${pair.quote}`,
    pxSz: pair.pxSz,
    price,
    change1h: hour,
    change24h,
    volume: pair.volume24h ?? 0,
    funding: null,
    openInterest: null,
    maxLeverage: null,
    listedAt: null,
  };
}

/** Every listed spot pair as a quote. */
export function spotQuotes(input: SpotInputs): Quote[] {
  if (!input.read) return [];
  return listOf(input.read, input.pairs).map((pair) => spotQuote(pair, input.mids[pair.coin], input.hour?.[pair.coin] ?? null));
}

/**
 * Every market of the venue: the perps first, as the screener holds them, then the spot pairs — each market once, by its
 * coin (a list read twice under two names is still one market: a row a list draws twice is a row it cannot tell apart).
 */
export function quotesFrom(perps: readonly ScreenRow[], spot: SpotInputs): Quote[] {
  const seen = new Set<string>();
  const out: Quote[] = [];
  for (const q of [...perps.map(perpQuote), ...spotQuotes(spot)]) {
    if (seen.has(q.coin)) continue;
    seen.add(q.coin);
    out.push(q);
  }
  return out;
}
