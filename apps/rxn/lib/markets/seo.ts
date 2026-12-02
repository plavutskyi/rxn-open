/**
 * Which market pages a search is asked to keep. Every market with a real day has a page in every language
 * served, for people; a search gets fewer of them.
 *
 * - **English only.** A market's page is its numbers under a few labels. In twelve languages only the labels change, so
 *   348 markets would make 4 176 pages of the same figures. That is the mass of near-alike pages Google's spam policy
 *   names, translation included (developers.google.com/search/docs/essentials/spam-policies). The English page is the
 *   one in search; the others say `noindex, follow` and name no alternates (an alternate that is out of search is an
 *   error to Search Console). The list, rxn.gg/markets, stays in every language: the one page each reader needs.
 * - **A market people trade.** Below $100 000 traded in a day and $100 000 open, a market's page shows near-empty
 *   figures and nobody searches for it: out of search until it grows, still one click from the list.
 *
 * The sitemap (`marketEntries`) and the page (`marketPage`) ask the same question here, so a page out of search is in no
 * sitemap. Pure: tested by `markets.test.mjs`. Relative imports only.
 */

import { DEFAULT_LOCALE, type Locale } from '../../i18n/config.ts';
import { openInterestUsd } from '../market/hyperliquid.ts';
import type { Market } from './data.ts';

/** Traded in a day or open, in USD: below both, a market's page stays out of search. */
export const INDEX_FLOOR_USD = 100_000;

/** Whether a market is busy enough for its page to be worth a search's place. */
export const busyEnough = (m: Pick<Market, 'ctx'>): boolean => m.ctx.dayNtlVlm >= INDEX_FLOOR_USD || openInterestUsd(m.ctx) >= INDEX_FLOOR_USD;

/** Whether a market's page in `locale` asks to be in search. */
export const marketInSearch = (m: Pick<Market, 'ctx'>, locale: Locale): boolean => locale === DEFAULT_LOCALE && busyEnough(m);
