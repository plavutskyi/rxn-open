import type { ListedPair } from './list.ts';

/**
 * The spot list's tabs: All · Favourites · Crypto · Memes · Stocks · New. Hyperliquid's spot metadata carries no
 * category, so the three kinds are our own reading, kept here and tested by `categories.test.mjs`:
 *
 * - Stocks — a token whose issuer names it a tokenized share («Wrapped NVIDIA xStock», «EQX Tokenized NVDA»), or one
 *   listed below by name (a private company's shares, «SPCXD»).
 * - Memes and Crypto — the tokens listed below by their own spot names (UPUMP, not PUMP).
 * - A token none of them names — a newcomer, a wrapped currency, a gold token — stands in All only, never guessed.
 *
 * New is not a reading: it is the pairs Hyperliquid listed last, by the pair's own index on the venue (a later pair
 * has a higher one), the newest `NEW_COUNT` of the list.
 */

export type PairKind = 'crypto' | 'memes' | 'stocks';
export type ListTab = 'all' | 'favs' | PairKind | 'new';

export const LIST_TABS: readonly ListTab[] = ['all', 'favs', 'crypto', 'memes', 'stocks', 'new'];

/** How many of the latest listed pairs New holds. */
export const NEW_COUNT = 10;

/** Issuers' own words for a tokenized share in a token's full name. */
const STOCK_WORDS = /\bxStock\b|\bTokenized\b/i;

/** Shares named so by their token's spot name, where the full name does not say it. */
const STOCKS: ReadonlySet<string> = new Set(['SPCXD']);

const MEMES: ReadonlySet<string> = new Set(['PURR', 'HFUN', 'JEFF', 'PIP', 'CATBAL', 'ATEHUN', 'UPUMP', 'UFART', 'HPENGU']);

const CRYPTO: ReadonlySet<string> = new Set([
  'HYPE',
  'KHYPE',
  'UBTC',
  'UETH',
  'USOL',
  'UZEC',
  'UENA',
  'UXPL',
  'UMON',
  'ONEAR',
  'HTAO',
  'HXMR',
  'XMR2',
  'XMRN',
  'KNTQ',
  'DRV',
  'ZAMA',
  'ANON',
  'USDT0',
  'USDE',
  'USDH',
  'FEUSD',
]);

/** A pair's kind by its base token, or null when nothing here names it. */
export function kindOf(pair: Pick<ListedPair, 'base' | 'fullName'>): PairKind | null {
  const base = pair.base.toUpperCase();
  if (STOCKS.has(base) || (pair.fullName !== null && STOCK_WORDS.test(pair.fullName))) return 'stocks';
  if (MEMES.has(base)) return 'memes';
  if (CRYPTO.has(base)) return 'crypto';
  return null;
}

/** The coins of the pairs Hyperliquid listed last: the highest pair indices of the list. */
export function newestCoins(list: readonly Pick<ListedPair, 'coin' | 'asset'>[], count = NEW_COUNT): ReadonlySet<string> {
  return new Set([...list].sort((a, b) => b.asset - a.asset).slice(0, count).map((p) => p.coin));
}

/** The pairs a tab holds, in the list's own order. */
export function pairsIn<T extends Pick<ListedPair, 'coin' | 'asset' | 'base' | 'fullName'>>(list: readonly T[], tab: ListTab, favs: ReadonlySet<string>): readonly T[] {
  if (tab === 'all') return list;
  if (tab === 'favs') return list.filter((p) => favs.has(p.coin));
  if (tab === 'new') {
    const newest = newestCoins(list);
    return list.filter((p) => newest.has(p.coin));
  }
  return list.filter((p) => kindOf(p) === tab);
}
