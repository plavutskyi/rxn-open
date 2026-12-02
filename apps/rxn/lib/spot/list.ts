import type { SpotMarket, SpotRead } from '../../engine/spot.ts';
import { isStablePair } from '../../engine/spot-rules.ts';
import { spotPxSz, type SpotPair } from './pairs.ts';

/**
 * The spot market's list of pairs: every pair of Hyperliquid's spot quoted in the perps' dollar (USDC) that
 * trades at least `LIST.minVolumeUsd` a day, by the name a person knows it by — BTC, not UBTC: the pair a perp is paired
 * with (`pairs.ts`: its name and price agree) goes by the perp's name, as Hyperliquid's own app shows it; any other by its
 * token's. Search finds a pair by that name, by its token's name and by its full name, so «btc» finds UBTC/USDC; the
 * person's favourites first when asked; sorted by the day's volume, change, price or name. Pure: tested by
 * `list.test.mjs`.
 */

export const LIST = {
  /** A day's dollars a pair needs to stand in the list: under it a pair is a name with no market. */
  minVolumeUsd: 10_000,
  /** The perps' dollar: token 0 on Hyperliquid. */
  quoteToken: 0,
} as const;

/** A pair as the spot page lists, charts, books and trades it. */
export type ListedPair = Readonly<{
  /** What its book, trades and candles are asked by: «@142», «PURR/USDC». */
  coin: string;
  /** The id an order names: 10000 + the pair's index. */
  asset: number;
  /** The name a person knows it by: «BTC». */
  name: string;
  /** The tokens' own names: «UBTC», «USDC». */
  base: string;
  quote: string;
  /** The base token's full name where the venue gives one: «Unit Bitcoin». */
  fullName: string | null;
  /** The perp beside it, when it has one: its basis and «Trade with leverage» go there. */
  perp: string | null;
  /** Unit brings the base over from its own chain (UBTC for BTC): said once, behind the pair's «i». */
  unit: boolean;
  szDecimals: number;
  /** A pair between two quote assets (USDT0/USDC): Hyperliquid takes a fifth of its spot fee (`engine/spot-rules.ts`). */
  stable: boolean;
  /** The price rule counted as a perp's size decimals (`pairs.ts` `spotPxSz`). */
  pxSz: number;
  /** The middle at the list's last read; the live one comes with the socket. */
  mid: number | null;
  prevDay: number | null;
  /** The day's move in percent at the list's read. */
  change: number | null;
  volume24h: number | null;
}>;

/** The price a day ago from the venue's own day. */
function prevDayOf(market: SpotMarket): number | null {
  if (market.mark === null || market.change24h === null) return null;
  const prev = market.mark / (1 + market.change24h / 100);
  return Number.isFinite(prev) && prev > 0 ? prev : null;
}

/**
 * Every listed pair: quoted in USDC, trading at least the floor a day — and every pair beside a perp, whatever it trades
 * (`paired`, by the perp's coin: those go by the perp's name). Most traded first.
 */
export function listOf(read: SpotRead, paired: ReadonlyMap<string, SpotPair>, rules: Readonly<{ minVolumeUsd: number; quoteToken: number }> = LIST): readonly ListedPair[] {
  const byCoin = new Map<string, SpotPair>();
  for (const pair of paired.values()) byCoin.set(pair.coin, pair);
  const full = new Map(read.tokens.map((token) => [token.index, token.fullName]));
  /* A token named as a perp whose own spot is another (a memecoin «SOL» beside Unit's USOL) never stands under that
     name: the person would read it as the real thing. */
  const taken = new Set([...paired.values()].map((pair) => pair.perp.toUpperCase()));
  /* The tokens some pair is quoted in: a pair whose base is one of them trades between two quote assets. */
  const quotes = new Set(read.markets.map((market) => market.quoteToken));
  const out: ListedPair[] = [];
  for (const market of read.markets) {
    if (market.quoteToken !== rules.quoteToken) continue;
    const beside = byCoin.get(market.coin) ?? null;
    if (!beside && ((market.volume24h ?? 0) < rules.minVolumeUsd || taken.has(market.base.toUpperCase()))) continue;
    const name = beside ? beside.perp : market.base;
    out.push({
      coin: market.coin,
      asset: market.asset,
      name,
      base: market.base,
      quote: market.quote,
      fullName: full.get(market.baseToken) ?? null,
      perp: beside ? beside.perp : null,
      unit: beside !== null && market.base !== name && market.base.toUpperCase() === `U${name.toUpperCase()}`,
      szDecimals: market.szDecimals,
      stable: isStablePair(market.baseToken, quotes),
      pxSz: spotPxSz(market.szDecimals),
      mid: market.mid !== null && market.mid > 0 ? market.mid : null,
      prevDay: prevDayOf(market),
      change: market.change24h,
      volume24h: market.volume24h,
    });
  }
  return out.sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0) || a.name.localeCompare(b.name));
}

/** A pair's label: «BTC/USDC». */
export const labelOf = (pair: Pick<ListedPair, 'name' | 'quote'>): string => `${pair.name}/${pair.quote}`;

/** Folds a typed search the way the names are folded: upper case, no spaces, no slash or dash between base and quote. */
const fold = (text: string): string => text.toUpperCase().replace(/[\s/\-_]+/g, '');

/**
 * The pairs a search finds: by the name a person knows (BTC), the token's own (UBTC), the full name (Unit Bitcoin) or
 * the pair written out (BTC/USDC, btc-usdc). A pair whose name starts with the search comes before one that only holds
 * it; otherwise the list's own order stands. An empty search finds every pair.
 */
export function searchPairs<T extends Pick<ListedPair, 'name' | 'base' | 'quote' | 'fullName'>>(list: readonly T[], query: string): readonly T[] {
  const q = fold(query);
  if (!q) return list;
  const starts: T[] = [];
  const holds: T[] = [];
  for (const pair of list) {
    const names = [pair.name, pair.base, `${pair.name}${pair.quote}`, `${pair.base}${pair.quote}`].map(fold);
    const full = pair.fullName ? fold(pair.fullName) : '';
    if (names.some((n) => n.startsWith(q))) starts.push(pair);
    else if (names.some((n) => n.includes(q)) || full.includes(q)) holds.push(pair);
  }
  return [...starts, ...holds];
}

export type SortKey = 'volume' | 'change' | 'price' | 'name';
export type SortDir = 'down' | 'up';

/** The list in the order asked: a figure not known goes last either way; `favs` first when given. */
export function sortPairs<T extends Pick<ListedPair, 'coin' | 'name' | 'volume24h'>>(list: readonly T[], key: SortKey, dir: SortDir, figures: Readonly<{ price: (pair: T) => number | null; change: (pair: T) => number | null }>, favs?: ReadonlySet<string>): readonly T[] {
  const value = (pair: T): number | null => (key === 'volume' ? pair.volume24h : key === 'change' ? figures.change(pair) : key === 'price' ? figures.price(pair) : null);
  const sign = dir === 'down' ? -1 : 1;
  const sorted = [...list].sort((a, b) => {
    if (key === 'name') return sign * a.name.localeCompare(b.name);
    const va = value(a);
    const vb = value(b);
    if (va === null && vb === null) return a.name.localeCompare(b.name);
    if (va === null) return 1;
    if (vb === null) return -1;
    return sign * (va - vb) || a.name.localeCompare(b.name);
  });
  if (!favs || favs.size === 0) return sorted;
  return [...sorted.filter((p) => favs.has(p.coin)), ...sorted.filter((p) => !favs.has(p.coin))];
}

/**
 * The pair an address names (`/spot/BTC`, `/spot/UBTC`, `/spot/@142`, `/spot/HYPE-USDC`): by the name a person knows, by
 * the token's own, or by its coin; null when the list holds none of them.
 */
export function pairNamed<T extends Pick<ListedPair, 'coin' | 'name' | 'base'>>(list: readonly T[], wanted: string | null): T | null {
  if (!wanted) return null;
  const w = wanted.trim().toUpperCase();
  if (!w) return null;
  return list.find((p) => p.name.toUpperCase() === w) ?? list.find((p) => p.base.toUpperCase() === w) ?? list.find((p) => p.coin.toUpperCase() === w) ?? null;
}

/** The candles' highs and lows over the last day, with the price now: the day's range; null without a figure. */
export function dayRangeOf(candles: readonly Readonly<{ t: number; h: number; l: number }>[], now: number, price: number | null): Readonly<{ high: number; low: number }> | null {
  const from = now - 86_400_000;
  let high = -Infinity;
  let low = Infinity;
  for (const c of candles) {
    if (c.t < from - 3_600_000 || !Number.isFinite(c.h) || !Number.isFinite(c.l) || c.h <= 0 || c.l <= 0) continue;
    high = Math.max(high, c.h);
    low = Math.min(low, c.l);
  }
  if (price !== null && price > 0) {
    high = Math.max(high, price);
    low = Math.min(low, price);
  }
  return Number.isFinite(high) && Number.isFinite(low) ? { high, low } : null;
}
