/**
 * Which HIP-3 venues' pages a search is asked to keep (by the rule for the markets' pages,
 * `../markets/seo.ts`). A venue with no market that trades has no page at all (404); the others have one in every
 * language served, for people, and a search gets fewer of them:
 *
 * - **English only.** In twelve languages only the labels around the same figures change: the mass of near-alike pages
 *   Google's spam policy names. The others say `noindex, follow` and name no alternates.
 * - **A venue people trade.** The markets' own floor, all its markets added up: in search from $100 000 traded in a day
 *   or $100 000 open; below both, its page shows near-empty figures and stays out of search until it grows.
 *
 * The page (`pages.ts`) asks `dexInSearch`; the sitemap (`serve.ts` `dexEntries`) names English addresses only and asks
 * `dexBusyEnough` — the same question, so a page out of search is in no sitemap. Pure: tested by `dex.test.mjs`.
 * Relative imports only.
 */

import { DEFAULT_LOCALE, type Locale } from '../../i18n/config.ts';
import { INDEX_FLOOR_USD } from '../markets/seo.ts';
import type { DexView } from './data.ts';

/** Whether a venue is busy enough for its page to be worth a search's place. */
export const dexBusyEnough = (view: Pick<DexView, 'totals'>): boolean => view.totals.volumeUsd >= INDEX_FLOOR_USD || view.totals.openInterestUsd >= INDEX_FLOOR_USD;

/** Whether a venue's page in `locale` asks to be in search. */
export const dexInSearch = (view: Pick<DexView, 'totals'>, locale: Locale): boolean => locale === DEFAULT_LOCALE && dexBusyEnough(view);
