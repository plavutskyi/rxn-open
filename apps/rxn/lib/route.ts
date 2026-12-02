/**
 * Which page an address opens. rxn.gg's `/` is the landing and `/trade` the terminal. A link written before
 * the landing — `/?market=xyz:TSLA`, `/?tab=markets` — still opens the terminal on what it names. Everyone else, a trader
 * too, gets the landing (the site «doesn't open» when it jumps to the terminal). The trader's mark
 * (`rememberTrader`) stays for the referral count (`lib/ref.ts`), never for the door. `/?home` still shows the landing.
 * Pure: tested by `route.test.mjs`.
 */
import { COMPANY_PAGES } from './company/pages.ts';
import { LEGAL_PAGES } from './legal/pages.ts';
import { LOCALE_COOKIE, isLiveLocale, isLocalizedPath, localePath, PREFIXED_LOCALES } from '../i18n/config.ts';
import { API_DOCS_PATH } from './docs/api/catalog.ts';
import { DOC_PATHS } from './docs/sections.ts';

export const TERMINAL_PATH = '/trade';

/**
 * The pages built once and kept on the CDN: what they say is the same for everyone and for every request. Their policy
 * comes with the build (`staticCsp`), never from the middleware, which sees them only for the front door. A new one also
 * goes into the middleware's matcher. The docs are a chapter an address (`lib/docs/sections.ts`), and the API
 * reference beside them (`lib/docs/api/catalog.ts`). A page drawn per request — the terminal with its wallet, a block on another
 * monitor — is simply not on this list.
 */
const STATIC_ENGLISH = ['/', ...DOC_PATHS, API_DOCS_PATH, '/points', '/leaderboard', '/apps', ...COMPANY_PAGES, ...LEGAL_PAGES];

/** …in every language served: `/uk`, `/uk/docs`. The middleware's matcher names their prefixes too. */
export const STATIC_PAGES: readonly string[] = [...STATIC_ENGLISH, ...PREFIXED_LOCALES.flatMap((locale) => STATIC_ENGLISH.map((page) => localePath(locale, page)))];

/** The mark of someone who has traded here: a cookie the referral count reads (`lib/ref.ts`). */
export const TRADER_COOKIE = 'rxn_trader';

/** A year: the mark outlives a visit, never the person's own choice to clear the browser. */
const YEAR_S = 365 * 24 * 60 * 60;

/** The terminal's own words in a link: the market and the section. */
const TERMINAL_PARAMS = ['market', 'tab'] as const;

/**
 * Where a request for `pathname` with `search` goes instead, or null to open it as it is. Only `/` moves, and only for a
 * link that names the terminal's market or section — never with `?home`. The terminal's words travel with it; `home`
 * itself never does.
 */
export function doorOf(pathname: string, search: URLSearchParams): string | null {
  if (pathname !== '/') return null;
  if (search.has('home')) return null;
  if (!TERMINAL_PARAMS.some((param) => search.has(param))) return null;
  const query = search.toString();
  return query ? `${TERMINAL_PATH}?${query}` : TERMINAL_PATH;
}

/**
 * Where an address without a language goes for someone who chose one (`i18n/choice.ts`): the same page in their
 * language, or null. Only a page that exists in every language moves, and only by the person's own choice in the cookie
 * — never by the browser's language, so a crawler reads each language at its own address.
 */
export function languageDoorOf(target: string, chosen: string | undefined | null): string | null {
  if (!isLiveLocale(chosen) || chosen === 'en') return null;
  const pathname = target.split(/[?#]/, 1)[0];
  if (!isLocalizedPath(pathname)) return null;
  return localePath(chosen, target);
}

export { LOCALE_COOKIE };

/** Whether a Cookie header value carries the trader's mark. */
export function hasTraderMark(value: string | undefined | null): boolean {
  return value === '1';
}

/** Whether this browser carries the mark — read on the page. */
export function hasTraderMarkHere(): boolean {
  return typeof document !== 'undefined' && document.cookie.split('; ').includes(`${TRADER_COOKIE}=1`);
}

/** The cookie that marks this browser as a trader's: the whole site, a year, never sent to another site. */
export function traderCookie(secure: boolean): string {
  return `${TRADER_COOKIE}=1; Path=/; Max-Age=${YEAR_S}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/**
 * Marks this browser as a trader's, from the terminal's own page only — never from the landing's live screen, which
 * draws the same terminal.
 */
export function rememberTrader(): void {
  if (typeof document === 'undefined' || !location.pathname.startsWith(TERMINAL_PATH)) return;
  if (hasTraderMarkHere()) return;
  document.cookie = traderCookie(location.protocol === 'https:');
}
