/**
 * RXN's one bar, as markup: on a desk one row — the mark, Trade · Predictions · Markets · Portfolio · Bots · Learn ·
 * Points · Leaderboard (once the season is open; until then neither) · Referrals · More, then the Live / Demo switch on the terminal, Connect, the globe and the gear; on a
 * phone a slim row — the mark, the switch on the terminal, Connect, the globe, the gear, whose panels open as sheets from the
 * bottom edge — and five tabs at the foot: Trade · Markets · Predict · Bots · Me, the last one
 * the sheet of the account and everything else. Where
 * the row is too narrow for all of it (a 320 px phone, a long word for Connect), Connect steps down — its short word, then
 * the wallet's glyph — measured by `components/bar/room.ts`; the mark and the gear always stay. The same
 * string on every page: the pages the server writes whole put it in as it is, the Next pages through
 * `components/bar/Bar.tsx`, which fills its slots (the wallet, the Live / Demo switch, the person's figures) with live parts.
 * Menus are `<details>`, so they open with no script; `./script.ts` adds the rest (one open at a time, Escape, the
 * switches). The words are the page's language's (`chrome`). Pure: tested by `bar.test.mjs`. Relative imports
 * only.
 */

import { DEFAULT_LOCALE, isLocalizedPath, LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '../../i18n/config.ts';
import type { T } from '../../i18n/t.ts';
import { mark } from './mark.ts';
import enPhone from '../../i18n/messages/en/phone.ts';
import { ACCOUNT, BOTS_HOLDS, COMPANY_PLACES, FOLDS, FOLDS_LAST, FOLDS_NARROW, mainOf, moreHolds, moreOf, placeLink, placeOf, rowsOf, sheetOf, tabsOf, toolsOf, TRADE_PLACES, type CompanyPlace, type Link, type Place, type Routes, type Tab, ROUTES } from './nav.ts';
import { GROUPS, NUMBER_FORMATS } from './settings.ts';
import { DEMO_START_USD, DEPOSIT_HREF, FOLD_ORDER, foldOf, holdsOf, keyOf, moreLitOfGroups, rowOf, sheetGroupsOf, sheetHoldsOf, walletRowsOf, WITHDRAW_HREF, type AccountMenu, type Entry, type Group, type Item, type ItemId, type WalletRowId } from './groups.ts';
import { ELYSIUM_PATH } from '../places.ts';
import { KEYS_ATTR, TYPING_FIELD } from './keys.ts';

/** The bar's words: the `chrome` namespace in the page's language. */
export type BarT = T<'chrome'>;

/**
 * The phone's own words in the bar (`phone.tabs`), in the page's language: the three tabs the desk's row has no word for,
 * and the line under the account's name at the top of Me.
 */
export type TabWords = Readonly<{ predict: string; bots: string; me: string; account: string }>;

/** English's, for a caller that names none: a page in another language always hands its own. */
export const TAB_WORDS: TabWords = enPhone.tabs;

export type BarOptions = Readonly<{
  /** The place the page stands under (`placeOf`); null lights none. */
  here: Place | null;
  /** The words, in the page's language. */
  t: BarT;
  /** The phone's own words for its tabs (`phone.tabs`), in the page's language. Unsaid, English's. */
  tabs?: TabWords;
  /** The language of the page: its links stay in it where the page exists in it. */
  locale?: Locale;
  /** Where Connect leads on a page with no wallet of its own: the terminal, which opens the wallet's window. */
  connect?: string;
  /**
   * The words on Connect: the bar's own (`chrome.connect`), or, in a build that trades, the wallet's own button
   * (`wallet.button.connect`) — the same words as every page's wallet button (`components/ConnectWallet.tsx`).
   */
  connectWord?: string;
  /** Connect's short word, where the bar is too narrow for the whole of it (`chrome.connect`, the default). */
  connectShort?: string;
  routes?: Routes;
  /**
   * The page this one stands under, for a phone's «Back» before the mark: an agent's page goes back to the
   * agents. A page at the top of its place has none.
   */
  back?: string;
  /**
   * The notifications screen (`RXN_NOTIFY`): the gear's «Notifications» row opens it, in place of its «Fill
   * notifications» switch — fills are one row of the screen. Only where the page has the screen (`Bar.tsx`).
   */
  notify?: boolean;
}>;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Connect on a page with no wallet: the terminal opens its wallet window from this link. */
export const CONNECT_HREF = '/trade?connect=1';

/** A way into the terminal carries the tag of the post a person came from on (`data-ref`, components/RefMark.tsx). */
const toTerminal = (href: string) => (href === '/trade' || href.startsWith('/trade?') ? ' data-ref' : '');

/** An address of the English site in the page's language, where the page exists in it (`isLocalizedPath`). */
export function inLocale(href: string, locale: Locale): string {
  if (locale === DEFAULT_LOCALE || !href.startsWith('/')) return href;
  const path = href.split(/[?#]/)[0]!;
  return isLocalizedPath(path) ? localePath(locale, href) : href;
}

const ICON = {
  chevron: '<svg class="rb-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5L8 10l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  globe:
    '<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="10" cy="10" r="7.25"/><path d="M2.75 10h14.5M10 2.75c2 2.1 3 4.5 3 7.25s-1 5.15-3 7.25c-2-2.1-3-4.5-3-7.25s1-5.15 3-7.25z"/></g></svg>',
  gear: '<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M8.6 2.75h2.8l.45 2.05 1.4.8 2-.65 1.4 2.43-1.55 1.42v1.6l1.55 1.42-1.4 2.43-2-.65-1.4.8-.45 2.05H8.6l-.45-2.05-1.4-.8-2 .65-1.4-2.43L4.9 10.8V9.2L3.35 7.78l1.4-2.43 2 .65 1.4-.8z"/><circle cx="10" cy="10" r="2.4"/></g></svg>',
  check: '<svg class="rb-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // The wallet: Connect's face where the bar has room for no word (`data-room`, `components/bar/room.ts`).
  wallet:
    '<svg class="rb-ci" viewBox="0 0 20 20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="2.75" y="5.25" width="14.5" height="11" rx="2.25"/><path d="M13 9.25h4.25v3.5H13a1.75 1.75 0 0 1 0-3.5z"/><path d="M5 5.25l7.15-2.35a1.25 1.25 0 0 1 1.6 1.2v1.15"/></g></svg>',
  back: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  out: '<svg class="rb-out" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4h6v6M12 4l-7.5 7.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  // «Goes on»: at the end of the account's row in a phone's Me.
  go: '<svg class="rb-go" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

/** The tabs' and the sheet's glyphs, one per place: thin strokes on the 24 grid, like the terminal's. */
const GLYPH: Partial<Record<Place | 'more' | 'me', string>> = {
  trade: '<path d="M3.5 17l5.5-5.5 4 4 7.5-8.5"/><path d="M15 7h5.5v5.5"/>',
  predictions: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12V3.5M12 12l6 6"/>',
  markets: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  screener: '<rect x="3.5" y="4" width="7.5" height="7" rx="1.5"/><rect x="13" y="4" width="7.5" height="7" rx="1.5"/><rect x="3.5" y="13" width="7.5" height="7" rx="1.5"/><path d="M13 18.5l2.5-3 2 1.8 3-4.3"/>',
  portfolio: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M16 12.5h2M3 10h18"/>',
  journal: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 3.5v17M12 8.5h4M12 12h4"/>',
  // Today: the sun over the horizon — where the day starts.
  today: '<path d="M3.5 18.5h17M7 18.5a5 5 0 0 1 10 0M12 5v2.5M5.2 9.2l1.8 1.8M18.8 9.2L17 11M2.5 14.5H5M19 14.5h2.5"/>',
  more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  points: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  leaderboard: '<path d="M4 20V12h4.5v8M9.75 20V6h4.5v14M15.5 20v-5H20v5"/>',
  season: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 5.5H5v1.5a3 3 0 0 0 3 3M16 5.5h3v1.5a3 3 0 0 1-3 3M12 13v3.5M8.5 20h7M9.5 16.5h5l.5 3.5h-6z"/>',
  referrals: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5M17.5 8v6M14.5 11h6"/>',
  agents: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4.5M9.5 13h.01M14.5 13h.01"/>',
  // A phone's Bots and Me: a bot's head with its two ears, a person.
  bots: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4.5M9.5 13h.01M14.5 13h.01M9.5 16.5h5M2.5 12.5v3M21.5 12.5v3"/>',
  me: '<circle cx="12" cy="8.5" r="3.75"/><path d="M4.5 20c.8-3.9 3.7-6 7.5-6s6.7 2.1 7.5 6"/>',
  bridge: '<path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5"/>',
  apps: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  docs: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12.5h6M9 16h6"/>',
  blog: '<path d="M4.5 5h15v14h-15z"/><path d="M8 9h8M8 12.5h8M8 16h5"/>',
  // Learn: an open book.
  learn: '<path d="M12 6.5c-2-1.5-4.8-2-8-1.5v13c3.2-.5 6 0 8 1.5 2-1.5 4.8-2 8-1.5V5c-3.2-.5-6 0-8 1.5z"/><path d="M12 6.5V20"/>',
  practice: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>',
  builder: '<path d="M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13"/>',
  x: '<path d="M5 4.5l14 15M19 4.5l-14 15"/>',
  telegram: '<path d="M20.5 4.5L3.5 11l5.5 2 2 6 3-4 4.5 3.5z"/><path d="M9 13l11.5-8.5"/>',
  // The sections' own pages.
  spot: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  earn: '<path d="M12 3.5l8.5 4.5L12 12.5 3.5 8z"/><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5"/>',
  elysium: '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><path d="M12 8.2l3.3 1.9v3.8L12 15.8l-3.3-1.9v-3.8z"/>',
  rewards: '<path d="M4 9h16v4H4zM5.5 13v7h13v-7M12 9v11M12 9c-1.5-3-5-4-5-1.5S9.5 9 12 9zm0 0c1.5-3 5-4 5-1.5S14.5 9 12 9z"/>',
  // The web footer's places, on a phone in More.
  about: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5h.01"/>',
  roadmap: '<path d="M6 20.5V4"/><path d="M6 4.5h11l-2.5 4 2.5 4H6"/>',
  support: '<path d="M4.5 12a7.5 7.5 0 1 1 3.4 6.3L4 19.5l1.2-3.6A7.5 7.5 0 0 1 4.5 12z"/><path d="M9.5 10a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1v.5M12 16.5h.01"/>',
  status: '<path d="M3.5 12h4l2-5 4 10 2-5h5"/>',
  security: '<path d="M12 3.5l7 2.5v5.5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"/><path d="M9 12l2 2 4-4.5"/>',
  legal: '<path d="M12 4v16M7.5 20h9M5 7.5h14"/><path d="M5 7.5L2.5 13h5zM19 7.5L16.5 13h5z"/>',
};

/** The globe's and the gear's own marks on the 24 grid, for their rows in a phone's More. */
const PREF_GLYPH = {
  'rb-globe': '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.3 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.3-3.5-8.5s1.2-6.1 3.5-8.5z"/>',
  'rb-gear': '<circle cx="12" cy="12" r="2.8"/><path d="M10.3 3.5h3.4l.5 2.4 1.7 1 2.3-.8 1.7 2.9-1.8 1.7v1.9l1.8 1.7-1.7 2.9-2.3-.8-1.7 1-.5 2.4h-3.4l-.5-2.4-1.7-1-2.3.8-1.7-2.9 1.8-1.7v-1.9L4.1 9l1.7-2.9 2.3.8 1.7-1z"/>',
} as const;

const glyph = (id: Place | 'more' | 'me') => `<svg class="rb-glyph" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${GLYPH[id] ?? ''}</g></svg>`;

const linkAttrs = (link: Link, here: Place | null, locale: Locale) =>
  `href="${esc(inLocale(link.href, locale))}" data-place="${link.id}"${toTerminal(link.href)}${link.id === here ? ' aria-current="page"' : ''}${link.external ? ' target="_blank" rel="noopener noreferrer"' : ''}`;

type Ctx = Readonly<{ here: Place | null; t: BarT; tabs: TabWords; locale: Locale; routes: Routes; notify?: boolean }>;

const isCompany = (id: Place): id is CompanyPlace => (COMPANY_PLACES as readonly Place[]).includes(id);

/**
 * A place's name: the bar's own word (`chrome.nav`); a company page's and the legal hub's, the footer's (`chrome.company`,
 * `chrome.legal`); Bots — the one word a desk's row and a phone's tab share (`phone.tabs.bots`).
 */
const nameOf = (link: Link, c: Ctx) => esc(isCompany(link.id) ? (link.id === 'legal' ? c.t('legal.title') : c.t(`company.${link.id}`)) : link.id === 'bots' ? c.tabs.bots : c.t(`nav.${link.id}`));

const anchor = (link: Link, c: Ctx, cls: string, inner = nameOf(link, c), more = '') => `<a class="${cls}" ${linkAttrs(link, c.here, c.locale)}${more}>${inner}${link.external ? ICON.out : ''}</a>`;

/** How far a desk link of the row narrows before it folds into More: 0 never; 1, 2, 3 at each narrower width (CSS). */
const tierOf = (id: Place) => (FOLDS.includes(id) ? 1 : FOLDS_NARROW.includes(id) ? 2 : FOLDS_LAST.includes(id) ? 3 : 0);

/** More's light classes, every one it may carry: `moreLitOf` gives one of them, or none. */
export const MORE_LIT = ['rb-lit', 'rb-lit1', 'rb-lit2', 'rb-lit3'] as const;

/**
 * More's light for a place: `rb-lit` for a page it holds — one of its own, always, but not one Bots holds in
 * the row (the agents' page is in More by its name, and lit under Bots); `rb-lit<tier>` for a link of the row that folds
 * into it, lit only where that link has folded (CSS); null — dark. The markup says it for the place it is written for,
 * and the terminal says it again when its section changes in place (`components/bar/Bar.tsx`), so More never keeps the
 * light of the place before.
 */
export function moreLitOf(here: Place | null, routes: Routes = ROUTES): (typeof MORE_LIT)[number] | null {
  if (here === null) return null;
  if (!BOTS_HOLDS.includes(here) && moreOf(routes).some((link) => link.id === here)) return 'rb-lit';
  const folded = mainOf(routes).find((link) => link.id === here && tierOf(link.id) > 0);
  return folded ? (`rb-lit${tierOf(folded.id)}` as (typeof MORE_LIT)[number]) : null;
}

/** The desk's links, and More with whatever folds into it as the desk narrows. */
function linksHtml(c: Ctx): string {
  const main = mainOf(c.routes);
  const tier = (link: Link) => tierOf(link.id);
  const folded = main.filter((link) => tier(link) > 0);
  const lit = moreLitOf(c.here, c.routes);
  // Bots — RXN's face — carries its glyph in the row, and stays lit on every place it holds: an agent's page stands under it.
  const held = c.here !== null && c.here !== 'bots' && BOTS_HOLDS.includes(c.here);
  const items = main
    .map((link) => {
      const cls = tier(link) === 0 ? 'rb-link' : `rb-link rb-folds${tier(link) === 1 ? '' : tier(link)}`;
      return link.id === 'bots' ? anchor(link, c, `${cls}${held ? ' rb-lit' : ''}`, `${glyph('bots')}${nameOf(link, c)}`, ` data-holds="${BOTS_HOLDS.join(' ')}"`) : anchor(link, c, cls);
    })
    .join('');
  const menu =
    folded.map((link) => anchor(link, c, `rb-item rb-fold${tier(link) === 1 ? '' : tier(link)}`)).join('') +
    '<hr class="rb-sep rb-foldsep">' +
    moreOf(c.routes)
      // On the terminal its own pill is the way into practice: no second one in More.
      .filter((link) => link.id !== 'practice' || c.here === null || !TRADE_PLACES.includes(c.here))
      .map((link) => anchor(link, c, 'rb-item'))
      .join('');
  return `<nav class="rb-links" aria-label="${esc(c.t('main'))}">${items}<details class="rb-pop rb-more" data-pop><summary class="rb-link${lit ? ` ${lit}` : ''}">${esc(c.t('nav.more'))}${ICON.chevron}</summary><div class="rb-panel rb-menu">${menu}</div></details></nav>`;
}

/**
 * The glyphs of the sections' items and the wallet's rows: thin strokes on the 24 grid, as the bar's own.
 */
const ITEM_GLYPH: Readonly<Record<ItemId | WalletRowId, string>> = {
  perps: '<path d="M7 4v16M17 4v16"/><rect x="5" y="8" width="4" height="7" rx="1"/><rect x="15" y="6" width="4" height="9" rx="1"/>',
  spot: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  scalp: '<path d="M9 4h10M9 9h10M9 14h10M9 19h10"/><path d="M5 4v15"/>',
  demo: '<path d="M8 5.5l11 6.5-11 6.5z"/>',
  myBots: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  grid: '<path d="M3 6h18M3 10h18M3 14h18M3 18h18" stroke-dasharray="1.5 2.5"/><path d="M3 15l4-6 4 4 4-6 6 7"/>',
  dca: '<path d="M3 19h4v-4h4v-4h4V7h6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>',
  sentence: '<path d="M4 5.5h16v10.5H10l-5 4v-4H4z"/>',
  myAgents: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4.5M9.5 13h.01M14.5 13h.01"/>',
  topAgents: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
  createAgent: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  versus: '<path d="M5 4l9 9M14 17l3-3M16 20l1-1M19 4l-9 9M10 17l-3-3M8 20l-1-1"/><path d="M4 18l2 2M20 18l-2 2"/>',
  connectAi: '<path d="M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4"/>',
  hlp: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="12" cy="12" r="3.2"/><path d="M12 8.8V7.5M12 16.5v-1.3M15.2 12h1.3M7.5 12h1.3"/>',
  stakeHype: '<path d="M12 3.5l8.5 4.5L12 12.5 3.5 8z"/><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5"/>',
  traderVaults: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.5a6 6 0 0 1 3 5.5"/>',
  elysiumHome: '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><path d="M12 8.2l3.3 1.9v3.8L12 15.8l-3.3-1.9v-3.8z"/>',
  discover: '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
  swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
  elysiumLeaders: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
  cashback: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5c-.4-.9-1.4-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1.1 0-2.1-.6-2.5-1.5M12 6.5V8M12 16v1.5"/>',
  rewardsHome: '<path d="M4 9h16v4H4zM5.5 13v7h13v-7M12 9v11M12 9c-1.5-3-5-4-5-1.5S9.5 9 12 9zm0 0c1.5-3 5-4 5-1.5S14.5 9 12 9z"/>',
  // Missions: a target hit. Daily Call: a day of the calendar with an arrow up. The trader score: a shield with a tick.
  missions: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12l6-6M15.5 4.5L18 6l1.5 2.5"/>',
  daily: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9.5h16M8.5 3v4M15.5 3v4M12 18v-5.5M9.5 15l2.5-2.5 2.5 2.5"/>',
  score: '<path d="M12 3.5l7 2.5v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>',
  // The leagues: three chevrons — the tiers a week moves through, as on the Rewards page.
  league: '<path d="M6 19l6-4 6 4"/><path d="M6 13.5l6-4 6 4"/><path d="M6 8l6-4 6 4"/>',
  // The giveaway: a gift box. The creator programme: a play button in a frame.
  giveaway: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-1.5-3-5-4-5-1.5S9.5 9 12 9zm0 0c1.5-3 5-4 5-1.5S14.5 9 12 9z"/>',
  creators: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M10 9.2v5.6l4.8-2.8z"/>',
  referrals: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.5a6 6 0 0 1 3 5.5"/>',
  partners: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  points: '<path d="M6.5 4h11l3.5 5-9 11L3 9z"/><path d="M3 9h18M9.5 4L8 9l4 11 4-11-1.5-5"/>',
  leaderboard: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
  learn: '<path d="M12 6.5c-2-1.5-4.8-2-8-1.5v13c3.2-.5 6 0 8 1.5 2-1.5 4.8-2 8-1.5V5c-3.2-.5-6 0-8 1.5z"/><path d="M12 6.5V20"/>',
  docs: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12.5h6M9 16h6"/>',
  api: '<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5"/>',
  apps: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  blog: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2"/><path d="M7.5 8.5h6M7.5 12h6M7.5 15.5h4"/>',
  about: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5h.01"/>',
  status: '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
  support: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.8c0 1.7-2.4 2-2.4 3.6M12 17h.01"/>',
  x: '<path d="M5 4.5l14 15M19 4.5l-14 15"/>',
  telegram: '<path d="M20.5 4.5L3.5 11l5.5 2 2 6 3-4 4.5 3.5z"/><path d="M9 13l8-5.5"/>',
  portfolio: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  deposit: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  withdraw: '<path d="M12 20V9M7 13.5l5-5 5 5M5 4h14"/>',
  moveElysium: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
  history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  alerts: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  disconnect: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',
};

/** An item's or a wallet row's strokes alone, for a page that draws the glyph itself (a phone's Agents). */
export const itemPaths = (id: ItemId | WalletRowId): string => ITEM_GLYPH[id];

/** An item's or a wallet row's glyph. */
export const itemGlyph = (id: ItemId | WalletRowId): string =>
  `<svg class="rb-glyph" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ITEM_GLYPH[id]}</g></svg>`;

/** Demo's play money as the menu says it: RXN's own way of writing dollars. */
const DEMO_AMOUNT = `$${DEMO_START_USD.toLocaleString('en-US')}`;

/** Items that carry a place's own name, the same word everywhere it is linked (`chrome.nav`, `chrome.company`). */
const SHARED_NAME = {
  learn: 'nav.learn',
  docs: 'nav.docs',
  apps: 'nav.apps',
  blog: 'nav.blog',
  about: 'company.about',
  status: 'company.status',
  support: 'company.support',
  x: 'nav.x',
  telegram: 'nav.telegram',
  referrals: 'nav.referrals',
  leaderboard: 'nav.leaderboard',
} as const satisfies Partial<Record<ItemId, string>>;

type SharedName = keyof typeof SHARED_NAME;

/** More's own items: their names say it all, so they carry no line. */
type MoreItem = 'learn' | 'docs' | 'api' | 'apps' | 'blog' | 'about' | 'status' | 'support' | 'x' | 'telegram';

const MORE_ITEMS: ReadonlySet<ItemId> = new Set<MoreItem>(['learn', 'docs', 'api', 'apps', 'blog', 'about', 'status', 'support', 'x', 'telegram']);

const isShared = (id: ItemId): id is SharedName => Object.hasOwn(SHARED_NAME, id);

/** An item's name: a place's own word where it has one; Demo says its play money. */
const itemName = (id: ItemId, c: Ctx) => esc(isShared(id) ? c.t(SHARED_NAME[id]) : c.t(`menu.items.${id}.name`, id === 'demo' ? { amount: DEMO_AMOUNT } : undefined));

/** An item's one line (none for More's own). */
const itemLine = (id: Exclude<ItemId, MoreItem>, c: Ctx) => esc(c.t(`menu.items.${id}.line`));

/** A section's name in the row: the bar's own word for the place (`chrome.nav`); Bots the one word a desk and a phone share. */
const groupName = (group: Group, c: Ctx) => esc(group.id === 'bots' ? c.tabs.bots : c.t(`nav.${group.id}`));

/** An item's mark: New, or the count of the Demo bots running — empty and hidden until the page counts, in Demo (`Bar.tsx`). */
function badgeHtml(item: Item, c: Ctx): string {
  if (item.badge === 'new') return `<span class="rb-badge rb-new">${esc(c.t('menu.new'))}</span>`;
  if (item.badge === 'count') return `<span class="rb-badge rb-n" data-count="${item.place ?? ''}" title="${esc(c.t('menu.running'))}" hidden></span>`;
  return '';
}

/**
 * One item of a section's menu: its glyph, its name, one line (none in More, whose names say it all), its mark. Every
 * item leads to a page this build serves (`groups.ts`). An item that is its page's own is that page's «you are here»; a
 * bot's start names the start it opens in the terminal (`data-start`).
 */
function itemHtml(item: Item, c: Ctx, line: boolean): string {
  const lined = line && !MORE_ITEMS.has(item.id);
  const words = `<span class="rb-di-w"><b>${itemName(item.id, c)}</b>${lined ? `<small>${itemLine(item.id as Exclude<ItemId, MoreItem>, c)}</small>` : ''}</span>`;
  const inner = `<span class="rb-di-ic">${itemGlyph(item.id)}</span>${words}${badgeHtml(item, c)}${item.external ? ICON.out : ''}`;
  const own = item.place !== null && item.place === c.here && !item.start;
  const attrs = `href="${esc(inLocale(item.href, c.locale))}"${item.place ? ` data-place="${item.place}"` : ''}${item.start ? ` data-start="${item.start}"` : ''}${toTerminal(item.href)}${own ? ' aria-current="page"' : ''}${item.external ? ' target="_blank" rel="noopener noreferrer"' : ''}`;
  return `<a class="rb-di" ${attrs}>${inner}</a>`;
}

/** A section of the row: its name, lit on every place it holds, and its menu — one line of what it is for, then its items. */
function groupHtml(group: Group, c: Ctx, tier: number): string {
  const lit = c.here !== null && group.holds.includes(c.here);
  const mark = group.id === 'elysium' ? '<i class="rb-edot" aria-hidden="true"></i>' : '';
  const items = group.items.map((item) => itemHtml(item, c, true)).join('');
  return `<details class="rb-pop rb-grp${tier ? ` rb-f${tier}` : ''}" data-pop data-menu="${group.id}"><summary class="rb-link${lit ? ' rb-lit' : ''}" data-holds="${group.holds.join(' ')}">${mark}${groupName(group, c)}${ICON.chevron}</summary><div class="rb-panel rb-dd"><p class="rb-dd-tag">${esc(c.t(`menu.tags.${group.id as Exclude<Group['id'], 'more'>}`))}</p><div class="rb-dd-list">${items}</div></div></details>`;
}

/**
 * An entry of the row folded into More (`rb-fi<tier>`, shown only where it has folded): a section under its name, its
 * items by name; a plain link as one item.
 */
function foldedHtml(entry: Entry, c: Ctx, tier: number): string {
  if (entry.kind === 'link') {
    const link: Link = { id: entry.link.id, href: entry.link.href };
    return `<div class="rb-fsec rb-fi${tier}"><a class="rb-di" ${linkAttrs(link, c.here, c.locale)}><span class="rb-di-ic">${glyph(link.id)}</span><span class="rb-di-w"><b>${nameOf(link, c)}</b></span></a></div>`;
  }
  const items = entry.group.items.map((item) => itemHtml(item, c, false)).join('');
  return `<div class="rb-fsec rb-fi${tier}"><p class="rb-h">${groupName(entry.group, c)}</p><div class="rb-dd-grid">${items}</div></div>`;
}

/**
 * The row by sections: Trade ▾ · Markets · Predictions · Bridge · Bots ▾ · Agents ▾ · Earn ▾ · Elysium ▾ ·
 * Rewards ▾ · More ▾. As the desk narrows, entries fold into the top of More in `FOLD_ORDER` (CSS: `rb-f<tier>` leaves the
 * row, `rb-fi<tier>` comes into More); More lights for a place of its own or of an entry folded into it.
 */
function groupsHtml(c: Ctx): string {
  const row = rowOf(c.routes);
  const lit = moreLitOfGroups(c.here, c.routes);
  const entries = row
    .map((entry) => {
      const tier = foldOf(keyOf(entry));
      if (entry.kind === 'link') return anchor({ id: entry.link.id, href: entry.link.href }, c, `rb-link${tier ? ` rb-f${tier}` : ''}`);
      if (entry.group.id !== 'more') return groupHtml(entry.group, c, tier);
      const folded = row
        .filter((e) => foldOf(keyOf(e)) > 0)
        .map((e) => foldedHtml(e, c, foldOf(keyOf(e))))
        .join('');
      const own = entry.group.items.map((item) => itemHtml(item, c, false)).join('');
      return `<details class="rb-pop rb-grp rb-more" data-pop data-menu="more"><summary class="rb-link${lit ? ` ${lit}` : ''}" data-holds="${holdsOf(entry).join(' ')}">${esc(c.t('nav.more'))}${ICON.chevron}</summary><div class="rb-panel rb-dd rb-dd-more">${folded}<div class="rb-dd-grid">${own}</div></div></details>`;
    })
    .join('');
  return `<nav class="rb-links rb-groups" aria-label="${esc(c.t('main'))}">${entries}</nav>`;
}

/**
 * Deposit: the bar's one orange action, on a desk, in a build that trades. It opens the terminal's own window —
 * in place on the terminal, from any other page through its address (`components/bar/terminal.ts`), asking for the
 * wallet first where none is connected.
 */
function depositHtml(c: Ctx): string {
  if (!c.routes.groups || !c.routes.trading) return '';
  return `<a class="rb-dep" href="${esc(inLocale(DEPOSIT_HREF, c.locale))}" data-sheet-money="deposit" data-ref>${itemGlyph('deposit')}<span>${esc(c.t('menu.deposit'))}</span></a>`;
}

/** Where each of the account's rows leads: a page of the site, or a window of the terminal (`components/bar/terminal.ts`). */
const ROW_HREF: Readonly<Partial<Record<WalletRowId, string>>> = {
  portfolio: ACCOUNT.href,
  deposit: DEPOSIT_HREF,
  withdraw: WITHDRAW_HREF,
  moveElysium: ELYSIUM_PATH,
  // The account's history stands on its page, one tab from its first.
  history: ACCOUNT.href,
};

/** A row's name and its one line: Portfolio and Deposit by the bar's own words for them; Disconnect has no line. */
function rowWords(id: WalletRowId, c: Ctx): readonly [name: string, line: string] {
  if (id === 'portfolio') return [c.t('nav.portfolio'), c.t('menu.wallet.portfolio.line')];
  if (id === 'deposit') return [c.t('menu.deposit'), c.t('menu.wallet.deposit.line')];
  if (id === 'disconnect') return [c.t('menu.wallet.disconnect'), ''];
  return [c.t(`menu.wallet.${id}.name`), c.t(`menu.wallet.${id}.line`)];
}

/**
 * The account's rows, as one menu or the other has them (`groups.ts` `walletRowsOf`): Portfolio — the account
 * in place on the terminal, as the row's Portfolio was; Deposit and Withdraw — the terminal's windows, in place there and
 * by the address from anywhere else; Alerts — the notifications screen where the page has it, else the gear's alerts;
 * Disconnect — a button the bar's own wallet answers (`components/bar/WalletMenu.tsx`).
 */
export function accountRowsHtml(c: Ctx, menu: AccountMenu): string {
  return walletRowsOf(c.routes, menu)
    .map((id) => {
      const [name, line] = rowWords(id, c);
      const face = `<span class="rb-di-ic">${itemGlyph(id)}</span><span class="rb-di-w"><b>${esc(name)}</b>${line ? `<small>${esc(line)}</small>` : ''}</span>`;
      if (id === 'disconnect') return `<button type="button" class="rb-di rb-di-out" data-wallet-out>${face}</button>`;
      if (id === 'alerts') return `<button type="button" class="rb-di" ${c.notify ? 'data-notify-open aria-haspopup="dialog"' : 'data-pop-open="rb-gear"'}>${face}</button>`;
      const href = ROW_HREF[id]!;
      const place = id === 'portfolio' ? ` data-place="portfolio"${c.here === 'portfolio' ? ' aria-current="page"' : ''}` : '';
      const money = id === 'deposit' || id === 'withdraw' ? ` data-sheet-money="${id}"` : '';
      return `<a class="rb-di" href="${esc(inLocale(href, c.locale))}"${toTerminal(href)}${place}${money}>${face}</a>`;
    })
    .join('');
}

/**
 * The account's menu beside a wallet that is not the bar's own: the terminal's, the portfolio's, the bridge's
 * and the bots' pages carry their own wallet, whose window knows nothing of the site — so Portfolio, Withdraw, Move to
 * Elysium, History and Alerts stand here, its button the portfolio's glyph and its name (the glyph alone where the bar has
 * no room). Beside the bar's Connect too, before a wallet connects, on every page the server writes, and in a build that
 * does not trade (Portfolio, History, Alerts): the account is never out of reach on a desk. A phone has it in Me.
 */
export function accountMenuHtml(c: Ctx): string {
  const name = esc(c.t('nav.portfolio'));
  return `<details class="rb-pop rb-wm rb-acm" data-pop><summary class="rb-chip" title="${name}"><span class="rb-acg">${itemGlyph('portfolio')}</span><span class="rb-acw">${name}</span>${ICON.chevron}</summary><div class="rb-panel rb-panel-end rb-dd" role="group" aria-label="${esc(c.t('menu.wallet.account'))}">${accountRowsHtml(c, 'account')}</div></details>`;
}

/** The globe: the languages served — only those — and the number format. */
function globeHtml(c: Ctx): string {
  const langs = LIVE_LOCALES.map(
    (l) => `<a class="rb-opt" href="${l === DEFAULT_LOCALE ? '/' : `/${l}`}" data-locale="${l}" lang="${LOCALE_INFO[l].tag}"${l === c.locale ? ' aria-current="true"' : ''}><span>${esc(LOCALE_INFO[l].name)}</span>${ICON.check}</a>`,
  ).join('');
  const formats = NUMBER_FORMATS.map((f) => `<button type="button" class="rb-segbtn" role="radio" aria-checked="false" data-numbers="${f}">${f.replace(' ', '&nbsp;')}</button>`).join('');
  const label = esc(c.t('languageAndNumbers'));
  return `<details class="rb-pop rb-globe" data-pop><summary class="rb-icon" aria-label="${label}" title="${label}">${ICON.globe}</summary><div class="rb-panel rb-panel-end rb-lang"><p class="rb-h">${esc(c.t('language'))}</p><div class="rb-opts">${langs}</div><p class="rb-h">${esc(c.t('numbers'))}</p><div class="rb-seg" role="radiogroup" aria-label="${esc(c.t('numbers'))}">${formats}</div></div></details>`;
}

/** The gear: every switch something on the page reads, by group; the layout's reset on the terminal. */
function gearHtml(c: Ctx, terminal: boolean): string {
  // The notifications screen: one row that opens it heads the alerts, and fills are the screen's.
  const screen = c.notify ? `<button type="button" class="rb-sw" data-notify-open aria-haspopup="dialog"><span>${esc(c.t('set.notifications'))}</span>${ICON.go}</button>` : '';
  const groups = GROUPS.map(
    ([group, keys]) =>
      `<p class="rb-h">${esc(c.t(`groups.${group}`))}</p>${group === 'alerts' ? screen : ''}${keys
        .filter((key) => !(c.notify && key === 'fillNotify'))
        .map((key) => `<button type="button" class="rb-sw" role="switch" aria-checked="false" data-set="${key}"><span>${esc(c.t(`set.${key}`))}</span><i aria-hidden="true"></i></button>`)
        .join('')}`,
  ).join('');
  const layout = terminal ? `<div class="rb-row"><span>${esc(c.t('groups.layout'))}</span><button type="button" class="rb-btn" data-layout-reset>${esc(c.t('reset'))}</button></div>` : '';
  const label = esc(c.t('settings'));
  return `<details class="rb-pop rb-gear" data-pop><summary class="rb-icon" aria-label="${label}" title="${label}">${ICON.gear}</summary><div class="rb-panel rb-panel-end rb-set">${groups}${layout}</div></details>`;
}

/**
 * The phone's tabs at the foot — Markets · Trade · Screener · Predict, then More — and More's sheet over
 * them, short as it opens: the account's own row, its tools in one row (Journal, Bots, Bridge, Rewards), four rows —
 * the lessons, the language and the settings (the globe and the gear: a phone's slim row has no room to spare for
 * them), support — the person's figures, and everything else folded under one row («Everything else»): the sections'
 * other items, the company's pages, X and Telegram. Then the footer's one note. Predict carries the phone's own short
 * word (`phone.tabs.predict`); the others the bar's. A tab stays lit on every place it holds (`data-holds`): Trade on
 * the spot's page, More on the portfolio and on an agent's page.
 */
function footParts(c: Ctx): Readonly<{ tabs: string; head: string; rows: string }> {
  const lit = (holds: readonly Place[], own?: Place) => (c.here !== null && c.here !== own && holds.includes(c.here) ? ' rb-lit' : '');
  const feet = tabsOf(c.routes);
  const tabs = feet
    .map(
      (tab) =>
        `<a class="rb-tab${lit(tab.holds, tab.place)}" href="${esc(inLocale(tab.href, c.locale))}" data-place="${tab.place}" data-tab="${tab.id}" data-holds="${tab.holds.join(' ')}"${toTerminal(tab.href)}${tab.place === c.here ? ' aria-current="page"' : ''}>${glyph(tab.id)}<span>${esc(tab.id === 'predictions' ? c.tabs.predict : c.t(`nav.${tab.id}`))}</span></a>`,
    )
    .join('');
  const tools = toolsOf(c.routes);
  const listed = rowsOf(c.routes);
  // What stands in sight is not said again under «Everything else».
  const shown = new Set<Place>([ACCOUNT, ...tools, ...listed].map((link) => link.id));
  const groups = (c.routes.groups ? sheetByGroups(c.routes) : sheetOf(c.routes)).map(([group, links]) => [group, links.filter((link) => !shown.has(link.id))] as const).filter(([, links]) => links.length > 0);
  // A section's own page is its tool above (Rewards): the section keeps its other items.
  const sections = (c.routes.groups ? sheetGroupsOf(c.routes) : []).map(([group, items]) => [group, items.filter((item) => !(item.id === 'rewardsHome' && shown.has('rewards')))] as const).filter(([, items]) => items.length > 0);
  // More stands lit on each place it holds — its tools' (the agents' pages under Bots), its rows', each section's
  // (Earn's page, the Rewards page, the season's) — and never on a tab's own.
  const taken = new Set(feet.flatMap((tab) => tab.holds));
  const shelf = c.routes.groups ? [...sheetHoldsOf(c.routes), ...sections.flatMap(([, items]) => items.flatMap((item) => (item.place ? [item.place] : []))), ...groups.flatMap(([, links]) => links.map((link) => link.id))] : [];
  const holds: readonly Place[] = [...new Set<Place>([...moreHolds(c.routes), ...shelf])].filter((place) => !taken.has(place));
  const tile = (link: Link, cls = 'rb-srow') => anchor(link, c, cls, `${glyph(link.id)}<span class="rb-sname">${nameOf(link, c)}</span>`);
  // A section's item as a tile of More: its glyph and its name; only items that lead somewhere stand here.
  const itemTile = (item: Item) =>
    `<a class="rb-srow" href="${esc(inLocale(item.href, c.locale))}"${item.place ? ` data-place="${item.place}"` : ''}${item.start ? ` data-start="${item.start}"` : ''}${toTerminal(item.href)}${item.place !== null && item.place === c.here ? ' aria-current="page"' : ''}${item.external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${itemGlyph(item.id)}<span class="rb-sname">${itemName(item.id, c)}</span></a>`;
  // A row of More: one whole line a thumb cannot miss — a place, or the globe's and the gear's own panels.
  const stroke = (paths: string) => `<svg class="rb-glyph" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
  const line = (link: Link) => anchor(link, c, 'rb-lrow', `${glyph(link.id)}<span class="rb-lname">${nameOf(link, c)}</span>${ICON.go}`);
  const pref = (pop: keyof typeof PREF_GLYPH, word: string) => `<button type="button" class="rb-lrow" data-pop-open="${pop}">${stroke(PREF_GLYPH[pop])}<span class="rb-lname">${esc(word)}</span>${ICON.go}</button>`;
  // The account, first: one whole row a thumb cannot miss — the portfolio's page, or the terminal's Account.
  const account = `<a class="rb-acct" ${linkAttrs(ACCOUNT, c.here, c.locale)}>${glyph('portfolio')}<span class="rb-acct-w"><b>${nameOf(ACCOUNT, c)}</b><small>${esc(c.tabs.account)}</small></span>${ICON.go}</a>`;
  // Today (where served) and the lessons over Language and Settings, the way to ask for help under them.
  const before = listed.filter((link) => link.id !== 'support');
  const after = listed.filter((link) => link.id === 'support');
  const list = `<div class="rb-list">${before.map(line).join('')}${pref('rb-globe', c.t('language'))}${pref('rb-gear', c.t('settings'))}${after.map(line).join('')}</div>`;
  const rest = [
    // Earn, Elysium and Rewards by section, each under its name.
    ...sections.map(([group, items]) => `<div class="rb-sgroup" data-sheet-group="${group}"><p class="rb-h">${esc(c.t(`nav.${group}`))}</p><div class="rb-rows">${items.map(itemTile).join('')}</div></div>`),
    // The season's tiles under its name, once it is open (hidden while the person's own figures stand above: `rb-season`).
    ...groups.map(([group, links]) => {
      const rows = `<div class="rb-rows">${links.map((link) => tile(link)).join('')}</div>`;
      return group === 'season' ? `<div class="rb-season"><p class="rb-h">${esc(c.t('season'))}</p>${rows}</div>` : rows;
    }),
  ].join('<hr class="rb-sep">');
  const all = rest ? `<details class="rb-all"><summary class="rb-lrow rb-all-s">${glyph('more')}<span class="rb-lname">${esc(c.t('rest'))}</span>${ICON.go}</summary><div class="rb-all-in">${rest}</div></details>` : '';
  return {
    tabs: `<nav class="rb-tabs" aria-label="${esc(c.t('places'))}">${tabs}<button type="button" class="rb-tab${lit(holds)}" data-sheet data-tab="more" data-holds="${holds.join(' ')}" aria-expanded="false" aria-controls="rb-sheet">${glyph('more')}<span>${esc(c.t('nav.more'))}</span></button></nav><div class="rb-scrim" aria-hidden="true"></div>`,
    head: `${account}<div class="rb-tools">${tools.map((link) => tile(link, 'rb-srow rb-tool')).join('')}</div>${list}`,
    rows: `${all}<p class="rb-note">${esc(c.t('foot.note'))}</p>`,
  };
}

/**
 * More's places after its sections, under «Everything else»: Spot where its page is built, Apps,
 * Docs, Blog — then the footer's places, then X and Telegram. Bridge and Learn stand in sight above them.
 */
function sheetByGroups(routes: Routes): readonly (readonly [group: 'more' | 'company' | 'social', links: readonly Link[]])[] {
  const all = sheetOf(routes);
  const keep = (group: string) => all.find(([g]) => g === group)?.[1] ?? [];
  const more = [routes.spot === true && 'spot', 'apps', 'docs', 'blog'].filter((id): id is Place => id !== false);
  return [
    ['more', more.map(placeLink)],
    ['company', keep('company')],
    ['social', keep('social')],
  ];
}

/** Me's sheet around its rows: `me` is the person's figures (`Bar.tsx` draws them; a page the server writes has none). */
export const sheetHtml = (head: string, rows: string, me = '') => `<div class="rb-sheet" id="rb-sheet" data-sheet-panel hidden><div class="rb-sheet-in">${head}<div class="rb-me">${me}</div>${rows}</div></div>`;

/** The wallet's glyph, for the wallet's own button once connected (`WalletButton.tsx`, `WalletChip.tsx`). */
export const WALLET_GLYPH = ICON.wallet;

/**
 * What Connect says, in the three steps the bar's room allows (`data-room`, `components/bar/room.ts`): its whole words; the
 * short word; the wallet's glyph, the whole words kept for a screen reader. CSS draws one, and the button's name is the
 * words drawn — a word not drawn (`display: none`) is no part of it. The bar's own and the wallet's button
 * (`WalletButton.tsx`) carry the same.
 */
export const connectFace = (word: string, short: string) => `<span class="rb-cw">${esc(word)}</span><span class="rb-cs">${esc(short)}</span>${ICON.wallet}`;

/** The parts of the bar, apart, for `Bar.tsx`: what stands before the slots, and what after. */
export function barParts({ here, t, tabs = TAB_WORDS, locale = DEFAULT_LOCALE, connect = CONNECT_HREF, connectWord, connectShort, routes = ROUTES, back, notify = false }: BarOptions) {
  const c: Ctx = { here, t, tabs, locale, routes, notify };
  const terminal = here !== null && TRADE_PLACES.includes(here);
  // A nested page's «Back», on a phone only (CSS): to the page it stands under, in the page's language.
  const backLink = back ? `<a class="rb-back" href="${esc(inLocale(back, locale))}" aria-label="${esc(t('back'))}">${ICON.back}</a>` : '';
  return {
    start: `${backLink}<a class="rb-brand" href="${inLocale('/', locale)}" aria-label="${esc(t('home'))}">${mark(28)}<span class="rb-word">RXN</span></a>${routes.groups ? groupsHtml(c) : linksHtml(c)}`,
    deposit: depositHtml(c),
    // The account's menu beside whichever wallet the page has, and the bar's own wallet's rows.
    account: routes.groups ? accountMenuHtml(c) : '',
    walletRows: routes.groups && routes.trading ? accountRowsHtml(c, 'wallet') : '',
    // The bar's language, which its fold widths are read by until the page measures its own row.
    lang: routes.groups ? locale : null,
    // Into the terminal in the page's language: a Ukrainian page's Connect opens /uk/trade.
    connect: `<a class="rb-connect" href="${esc(inLocale(connect, locale))}"${toTerminal(connect)}>${connectFace(connectWord ?? t('connect'), connectShort ?? t('connect'))}</a>`,
    end: `${globeHtml(c)}${gearHtml(c, terminal)}`,
    ...footParts(c),
    terminal,
  };
}

/** The whole bar for a page the server writes: the header, the phone's tabs and sheet, no live parts. */
export function barHtml(options: BarOptions): string {
  const p = barParts(options);
  return `<header class="rb" data-rb${p.lang ? ` data-lang="${p.lang}"` : ''}><div class="rb-in">${p.start}<div class="rb-end">${p.deposit}<span class="rb-slot" data-slot="wallet">${p.connect}</span>${p.account}${p.end}</div></div></header>${p.tabs}${sheetHtml(p.head, p.rows)}`;
}

/** The bar of a page at `pathname`. */
export const barFor = (pathname: string, search: string, options: Omit<BarOptions, 'here'>): string => barHtml({ ...options, here: placeOf(pathname, search) });

/**
 * The widths at which the row by sections gives way, one a fold tier (`groups.ts` `FOLD_ORDER`): at the first
 * width and under it Rewards stands in More, at the second Elysium, and so on — Agents last. A page measures its own row
 * (`components/bar/room.ts`: `data-fold`, the first fold at which everything fits in its language, with its wallet and
 * its switch); these widths stand only where nothing measures — before the measure, and on the pages the server writes
 * whole. Each language's own, with every section on, on a page without the terminal's switch: Deposit, Connect and the
 * account's menu at the row's end.
 */
export const FOLD_WIDTHS: Readonly<Record<Locale, readonly number[]>> = {
  en: [1396, 1306, 1206, 1141, 1051, 991],
  uk: [1518, 1404, 1305, 1204, 1124, 1076],
  es: [1564, 1437, 1337, 1220, 1120, 1056],
  tr: [1370, 1288, 1189, 1113, 1031, 974],
  ru: [1523, 1431, 1331, 1226, 1144, 1092],
  zh: [1199, 1137, 1037, 975, 930, 0],
  ko: [1228, 1166, 1066, 1004, 959, 901],
  pt: [1526, 1398, 1299, 1185, 1105, 1050],
  vi: [1403, 1284, 1185, 1103, 1030, 971],
  ja: [1310, 1248, 1148, 1086, 1014, 952],
  id: [1420, 1338, 1238, 1147, 1078, 1018],
  fr: [1538, 1411, 1312, 1202, 1111, 1051],
};

/** What the journal's link takes in the row with its gap, the widest language's: a measured row needs no guess. */
export const JOURNAL_ROW_PX = 96;
/** What Today's link takes in the row with its gap, the widest language's («Aujourd’hui»). */
export const TODAY_ROW_PX = 112;

/**
 * Where even the last fold leaves too little room on a desk that measures nothing: at and under the first width
 * the account's menu keeps its glyph alone, at and under the second Connect says its short word — the steps a measured
 * bar takes with its room (`components/bar/room.ts`). Measured as `FOLD_WIDTHS` are; 0 — that language never needs it.
 */
export const ROOM_WIDTHS: Readonly<Record<Locale, readonly [word: number, short: number]>> = {
  en: [911, 0],
  uk: [996, 921],
  es: [969, 0],
  tr: [0, 0],
  ru: [1010, 935],
  zh: [0, 0],
  ko: [0, 0],
  pt: [962, 0],
  vi: [0, 0],
  ja: [0, 0],
  id: [950, 0],
  fr: [971, 0],
};

/**
 * A language's fold widths, scoped to a bar in that language (`.rb[data-lang]`): a tier folds at and under
 * its width while the row is not measured yet (`.rb-in` without `data-fold`); a width of 0 — that language never needs
 * it on a desk. Every language's stand in the bar's one style (`GROUPS_CSS`), so a page the server writes, whose policy
 * names its styles by their hashes, carries them with no style of their own.
 */
export function foldStyle(locale: Locale): string {
  const scope = `.rb[data-lang=${locale}] .rb-in:not([data-fold])`;
  const [word, short] = ROOM_WIDTHS[locale];
  // The room's steps on a desk only: a phone's row measures its own.
  const desk = (w: number, rules: string) => (w > 0 ? `@media (min-width:900px) and (max-width:${w}px){${rules}}` : '');
  // The journal's link and Today's never fold: with them in the row, every tier folds that much wider.
  const extra = (ROUTES.journal === true ? JOURNAL_ROW_PX : 0) + (ROUTES.today === true ? TODAY_ROW_PX : 0);
  return (
    FOLD_WIDTHS[locale].map((w, i) => (w > 0 ? `@media (max-width:${w + extra}px){${foldRules(scope, i + 1, false)}}` : '')).join('') +
    desk(word, `${scope} .rb-acw{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}`) +
    desk(short, `${scope} .rb-connect .rb-cw{display:none}${scope} .rb-connect .rb-cs{display:inline}${scope} .rb-connect{padding:0 12px}`)
  );
}

/**
 * One fold tier folded, under `scope`: its entries leave the row, their copies come into More, and More lights for them.
 */
const foldRules = (scope: string, tier: number, light = true) =>
  `${scope} .rb-groups .rb-f${tier}{display:none}${scope} .rb-fi${tier}{display:block}${light ? `${scope} .rb-more>.rb-link.rb-gl${tier}{color:var(--rb-text)}${scope} .rb-more>.rb-link.rb-gl${tier}::after{content:'';position:absolute;left:9px;right:9px;bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:var(--rb-action)}` : ''}`;

/**
 * The row by sections, its menus, Deposit, the wallet's menu, and what folds into More at each width (`FOLD_WIDTHS`):
 * written into the bar's style only where the build draws the row by sections (`RXN_NAV_GROUPS`).
 */
export const GROUPS_CSS = `
.rb-groups{gap:0}
.rb-in:has(>.rb-groups){gap:18px}
.rb-groups>.rb-link,.rb-groups>details>.rb-link{gap:3px;padding:0 9px;font-size:13.5px}
.rb-groups .rb-link[aria-current]::after,.rb-groups .rb-link.rb-lit::after{left:9px;right:9px}
.rb-grp>.rb-panel{top:calc(100% - 6px)}
.rb-grp[open]>.rb-link,.rb .rb-grp[open]>.rb-link{color:var(--rb-text)}
.rb-grp[open] .rb-chev{transform:rotate(180deg)}
.rb-edot{display:inline-block;flex:none;width:8px;height:8px;margin-right:3px;border-radius:3px;background:linear-gradient(135deg,#ff681c,#9945ff);box-shadow:0 0 10px rgba(255,104,28,.6)}
.rb-dd{width:376px;max-width:calc(100vw - 16px);padding:8px;border-radius:16px;border-color:rgba(153,69,255,.46);background:linear-gradient(165deg,#1b1531,#0b0914)}
.rb-dd-tag{margin:0 0 6px;padding:7px 10px 10px;border-bottom:1px solid var(--rb-line);color:#c9a2ff;font-size:12.5px;line-height:1.35}
.rb-di{display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:12px;min-height:44px;padding:8px 10px;border-radius:11px;color:var(--rb-text);transition:background-color 120ms}
.rb a.rb-di{color:var(--rb-text)}
.rb a.rb-di:hover,.rb a.rb-di:focus-visible,.rb .rb-di[aria-current]{background:rgba(153,69,255,.13)}
.rb-di-ic{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:#2a1640;color:#c9a2ff}
.rb-di-ic .rb-glyph{width:18px;height:18px}
.rb-di[aria-current] .rb-di-ic{background:rgba(255,104,28,.16);color:var(--rb-action)}
.rb-di-w{display:flex;flex-direction:column;min-width:0}
.rb-di-w b{font-size:13.5px;font-weight:600;line-height:18px;overflow-wrap:break-word;hyphens:auto}
.rb-di-w small{margin-top:1px;color:var(--rb-dim);font-size:12px;line-height:1.35}
.rb-di .rb-out{width:13px;height:13px;opacity:.6}
.rb-badge{padding:3px 8px;border-radius:999px;font-size:11px;font-weight:600;line-height:14px;white-space:nowrap}
.rb-new{color:#14f195;background:rgba(20,241,149,.12)}
.rb-n{min-width:22px;text-align:center;color:var(--rb-text);background:rgba(153,69,255,.32);font-variant-numeric:tabular-nums}
.rb-n[hidden]{display:none}
.rb-dd-more{width:360px}
.rb-dd-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px}
.rb-dd-grid .rb-di{grid-template-columns:28px minmax(0,1fr) auto;gap:8px;min-height:40px;padding:6px 8px}
.rb-dd-grid .rb-di-ic{width:28px;height:28px;border-radius:8px}
.rb-dd-grid .rb-di-ic .rb-glyph{width:15px;height:15px}
.rb-dd-grid .rb-di-w b{font-weight:500}
.rb-dd-grid .rb-badge{padding:2px 6px;font-size:10.5px}
.rb-fsec{display:none;margin:0 0 6px;padding:0 0 6px;border-bottom:1px solid var(--rb-line)}
.rb-fsec>.rb-di{margin:0}
.rb-fsec .rb-h:first-child{margin-top:4px}
.rb-dep{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 14px;border-radius:8px;background:linear-gradient(180deg,#ff8a47,#ff681c);color:#170800!important;font-size:14px;font-weight:600;line-height:1;white-space:nowrap;box-shadow:0 10px 26px -12px #ff681c;transition:filter 140ms}
.rb-dep .rb-glyph{flex:none;width:16px;height:16px}
.rb-dep:hover{filter:brightness(1.07)}
.rb-wm{position:relative}
.rb-wm>summary{list-style:none}
.rb-wm>summary::-webkit-details-marker{display:none}
.rb-wm .rb-chip{cursor:pointer}
.rb-wm[open] .rb-chip{border-color:var(--rb-edge-hi)}
.rb-wm .rb-chev{margin-left:-2px}
.rb-wm[open] .rb-chev{transform:rotate(180deg)}
.rb-wm>.rb-panel{width:320px}
.rb-wm-head{display:flex;flex-direction:column;gap:2px;margin:0 0 6px;padding:8px 10px 12px;border-bottom:1px solid var(--rb-line)}
.rb-wm-head small{color:var(--rb-dim);font-size:12px}
.rb-wm-head b{font-family:var(--rb-display);font-weight:800;font-variation-settings:'wdth' 112;font-stretch:112%;font-size:20px;font-variant-numeric:tabular-nums}
.rb-wm-head span{color:var(--rb-faint);font-size:12px;font-variant-numeric:tabular-nums}
.rb-wm .rb-di{width:100%;border:0;background:transparent;font:inherit;text-align:left;cursor:pointer}
.rb-wm .rb-di:hover,.rb-wm .rb-di:focus-visible{background:rgba(153,69,255,.13)}
.rb-wm .rb-di-out{margin-top:6px;border-top:1px solid var(--rb-line);border-radius:0 0 11px 11px}
.rb-acm .rb-chip{gap:7px;padding:0 10px 0 11px;color:var(--rb-dim)}
.rb-acm .rb-chip:hover,.rb-acm[open] .rb-chip{color:var(--rb-text)}
.rb-acg{display:contents}
.rb-acg .rb-glyph{flex:none;width:17px;height:17px}
.rb-in[data-room] .rb-acw{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.rb-in:is([data-room=icon],[data-room=tight]) .rb-wm .rb-chev{display:none}
${FOLD_ORDER.map((_, i) => Array.from({ length: i + 1 }, (_, j) => foldRules(`.rb-in[data-fold="${i + 1}"]`, j + 1)).join('')).join('\n')}
${(Object.keys(FOLD_WIDTHS) as Locale[]).map(foldStyle).join('\n')}
.rb-in:is([data-room=icon],[data-room=tight]) .rb-dep{width:36px;padding:0;justify-content:center}
.rb-in:is([data-room=icon],[data-room=tight]) .rb-dep span{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (max-width:899px){.rb-dep,.rb-acm{display:none}.rb-wm>.rb-panel{width:auto;max-width:none;padding:6px max(12px,env(safe-area-inset-right,0px)) calc(14px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px));border-radius:20px 20px 0 0}}
`;

/**
 * A page while a field in it takes typing — the field the keyboard is up for (`./keys.ts`, `TYPING_FIELD`): text of any
 * kind, never a box, a switch, a button that only looks like a field or a field only read — and not once the keyboard was
 * put away while the field kept its focus (Android's Back, «Done»: `KEYS_ATTR`, marked by the bar's script).
 */
export const TYPING = `html:not([${KEYS_ATTR}=away]):has(${TYPING_FIELD}:focus)`;

/**
 * The bar's style: its own names (`rb-`) and measures, so it reads the same beside any page's style. The faces are the
 * page's (`--font-display`, `--font-ui`) where it has them. On a desk it is one row of 56 px across the whole screen
 * with the same 24 px gutters everywhere; below 1024 px the slim row and the tabs at the foot. On a phone the globe and the
 * gear leave the row for More — wherever they stand in `.rb-end`: the trade page's bar (`Bar.tsx`) holds them in
 * a wrapper of its own, and a hidden one still in the row would take a gap of it. While a field takes typing on a touch
 * phone (`TYPING`), the tabs at the foot step aside and `--rb-foot` — the room a page keeps over them, read by the phone's
 * column, its sheets, its layers (Predictions, Bots) and Me's own sheet — falls to nothing: the keyboard has risen, and the
 * tabs over it would cover the list being searched or the ticket's button. What stood on the tabs grows down
 * into their room and keeps its top: nothing under a thumb moves, and nothing of the page under it shows in their place.
 */
export const BAR_CSS = `
.rb,.rb-tabs,.rb-sheet{--rb-ui:var(--font-ui,'Mona Sans'),system-ui,sans-serif;--rb-display:var(--font-display,'Hubot Sans'),system-ui,sans-serif;--rb-text:#eef1ff;--rb-dim:rgba(238,241,255,.6);--rb-faint:rgba(238,241,255,.36);--rb-edge:rgba(153,69,255,.22);--rb-edge-hi:rgba(153,69,255,.42);--rb-line:rgba(238,241,255,.06);--rb-glass:linear-gradient(165deg,#161228,#09080f);--rb-action:#ff681c;font-family:var(--rb-ui);color:var(--rb-text);font-variant-numeric:normal;letter-spacing:normal;text-transform:none;-webkit-font-smoothing:antialiased}
.rb *,.rb-tabs *,.rb-sheet *{box-sizing:border-box}
.rb-tabs,.rb-sheet{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
:where(.rb,.rb-tabs,.rb-sheet) a{color:inherit;text-decoration:none}
:where(.rb,.rb-tabs,.rb-sheet) button{font:inherit;color:inherit}
.rb{position:sticky;top:0;z-index:60;padding-top:env(safe-area-inset-top,0px);border-bottom:1px solid var(--rb-edge)}
.rb::before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(22,18,40,.9),rgba(9,8,15,.84));-webkit-backdrop-filter:blur(16px) saturate(140%);backdrop-filter:blur(16px) saturate(140%)}
.rb-in{height:56px;padding:0 max(24px,env(safe-area-inset-right,0px)) 0 max(24px,env(safe-area-inset-left,0px));display:flex;align-items:center;gap:28px;white-space:nowrap}
.rb-brand{flex:none;display:flex;align-items:center;gap:10px;border-radius:6px}
.rb-word{font-family:var(--rb-display);font-weight:900;font-variation-settings:'wdth' 125;font-stretch:125%;font-size:18px;letter-spacing:.06em;line-height:1}
.rb-links{display:flex;align-items:center;height:100%;gap:2px;min-width:0}
.rb-link{position:relative;display:inline-flex;align-items:center;gap:4px;height:56px;padding:0 11px;color:var(--rb-dim);font-size:14px;font-weight:500;line-height:20px;cursor:pointer;transition:color 140ms;list-style:none}
.rb-link::-webkit-details-marker{display:none}
.rb-link:hover,.rb-more[open]>.rb-link{color:var(--rb-text)}
.rb-link[aria-current],.rb-link.rb-lit{color:var(--rb-text)}
.rb-link[aria-current]::after,.rb-link.rb-lit::after{content:'';position:absolute;left:11px;right:11px;bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:var(--rb-action)}
.rb-chev{width:14px;height:14px;opacity:.7;transition:transform 160ms}
.rb-more[open] .rb-chev{transform:rotate(180deg)}
.rb-pop{position:relative}
.rb-pop>summary{list-style:none}
.rb-pop>summary::-webkit-details-marker{display:none}
.rb-end{margin-left:auto;flex:none;display:flex;align-items:center;gap:8px}
.rb-slot{display:contents}
.rb-cf{display:contents}
.rb-cs,.rb-ci{display:none}
.rb-ci{flex:none;width:18px;height:18px}
.rb-in[data-room=short] .rb-connect .rb-cw{display:none}
.rb-in[data-room=short] .rb-connect .rb-cs{display:inline}
.rb-in[data-room=icon] .rb-cw,.rb-in[data-room=tight] .rb-cw{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.rb-in[data-room=icon] .rb-ci,.rb-in[data-room=tight] .rb-ci{display:block}
.rb-in[data-room=icon] :is(.rb-connect,.rb-chip),.rb-in[data-room=tight] :is(.rb-connect,.rb-chip){position:relative;width:36px;padding:0;justify-content:center}
.rb-in[data-room=icon] .rb-chip .rb-dot,.rb-in[data-room=tight] .rb-chip .rb-dot{position:absolute;top:6px;right:6px}
.rb-in[data-room=tight]{gap:8px}
.rb-in[data-room=tight] .rb-end{gap:6px}

.rb-connect{display:inline-flex;align-items:center;justify-content:center;height:36px;padding:0 18px;border:0;border-radius:8px;background:linear-gradient(180deg,rgba(153,69,255,.32),rgba(153,69,255,.18));color:#eef1ff!important;font-family:var(--rb-ui);font-size:14px;font-weight:600;line-height:1;white-space:nowrap;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(201,162,255,.5),0 8px 24px -14px rgba(153,69,255,.9);transition:box-shadow 180ms,background-color 180ms}
.rb-connect:hover{box-shadow:inset 0 0 0 1px rgba(201,162,255,.8),0 10px 30px -12px rgba(153,69,255,1)}
.rb-chip{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px;border-radius:8px;border:1px solid var(--rb-edge);background:rgba(22,18,40,.55);font-size:14px;font-weight:500;font-variant-numeric:tabular-nums;transition:border-color 140ms}
.rb-chip:hover{border-color:var(--rb-edge-hi)}
.rb-dot{width:7px;height:7px;border-radius:50%;background:#14f195;box-shadow:0 0 8px rgba(20,241,149,.6)}
.rb-icon{display:grid;place-items:center;width:36px;height:36px;border-radius:8px;border:1px solid var(--rb-edge);background:rgba(22,18,40,.55);color:var(--rb-dim);cursor:pointer;transition:color 140ms,border-color 140ms,background-color 140ms}
.rb-icon svg{width:18px;height:18px}
.rb-icon:hover,.rb-pop[open]>.rb-icon{color:var(--rb-text);border-color:var(--rb-edge-hi);background:rgba(42,22,64,.55)}
.rb-panel{position:absolute;top:calc(100% + 10px);left:0;z-index:70;min-width:232px;max-height:calc(100dvh - 88px);overflow-y:auto;overscroll-behavior:contain;padding:8px;border-radius:12px;border:1px solid var(--rb-edge);background:var(--rb-glass);box-shadow:0 1px 0 rgba(201,162,255,.08) inset,0 24px 60px -18px rgba(0,0,0,.85),0 0 0 1px rgba(0,0,0,.4);white-space:normal;animation:rb-in 140ms ease-out}
.rb-more>.rb-panel{top:calc(100% - 6px)}
.rb-panel-end{left:auto;right:0}
@keyframes rb-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.rb-item{display:flex;align-items:center;justify-content:space-between;gap:12px;height:38px;padding:0 10px;border-radius:7px;color:var(--rb-dim);font-size:14px;font-weight:500;transition:color 120ms,background-color 120ms}
.rb-item:hover,.rb-item[aria-current]{color:var(--rb-text);background:rgba(153,69,255,.1)}
.rb-out{width:15px;height:15px;opacity:.85}
.rb-fold,.rb-fold2,.rb-fold3,.rb-foldsep{display:none}
.rb-panel .rb-h,.rb-sheet .rb-h{margin:12px 10px 6px;padding:0;color:rgba(238,241,255,.62);font-size:12px;font-weight:600;line-height:16px;letter-spacing:.01em}
.rb-panel .rb-h:first-child,.rb-sheet .rb-h:first-child{margin-top:4px}
.rb-lang{width:260px}
.rb-opts{display:flex;flex-direction:column}
.rb-opt{display:flex;align-items:center;justify-content:space-between;height:38px;padding:0 10px;border-radius:7px;font-size:14px;color:var(--rb-dim)}
a.rb-opt:hover{color:var(--rb-text);background:rgba(153,69,255,.1)}
.rb-opt[aria-current]{color:var(--rb-text)}
.rb-check{width:16px;height:16px;color:var(--rb-action);visibility:hidden}
.rb-opt[aria-current] .rb-check{visibility:visible}
.rb-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:0 6px 6px;padding:3px;border-radius:9px;background:rgba(6,5,12,.6);border:1px solid var(--rb-line)}
.rb-segbtn{height:32px;border:0;border-radius:7px;background:transparent;color:var(--rb-dim);font-size:13px;font-variant-numeric:tabular-nums;cursor:pointer;transition:color 120ms,background-color 120ms}
.rb-segbtn:hover{color:var(--rb-text)}
.rb-segbtn[aria-checked=true]{color:var(--rb-text);background:rgba(153,69,255,.22);box-shadow:inset 0 0 0 1px var(--rb-edge-hi)}
.rb-set{width:320px}
.rb-sw,.rb-row{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;min-height:40px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--rb-text);font-size:14px;text-align:left;cursor:pointer;transition:background-color 120ms}
.rb-sw:hover,.rb-row:hover{background:rgba(153,69,255,.1)}
.rb-sw i{position:relative;flex:none;width:34px;height:20px;border-radius:999px;background:rgba(238,241,255,.12);box-shadow:inset 0 0 0 1px rgba(238,241,255,.08);transition:background-color 160ms}
.rb-sw i::after{content:'';position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#eef1ff;box-shadow:0 1px 3px rgba(0,0,0,.5);transition:transform 160ms}
.rb-sw[aria-checked=true] i{background:#9945ff;box-shadow:0 0 12px -2px rgba(153,69,255,.7)}
.rb-sw[aria-checked=true] i::after{transform:translateX(14px)}
.rb-sw .rb-go{flex:none;width:16px;height:16px;color:var(--rb-dim)}
.rb-row{margin-top:6px;border-top:1px solid var(--rb-line);border-radius:0 0 7px 7px;cursor:default;color:var(--rb-dim)}
.rb-row:hover{background:transparent}
.rb-btn{height:28px;padding:0 12px;border:0;border-radius:7px;background:rgba(238,241,255,.06);box-shadow:inset 0 0 0 1px rgba(238,241,255,.14);color:var(--rb-text);font-size:13px;font-weight:600;cursor:pointer;transition:background-color 120ms}
.rb-btn:hover{background:rgba(153,69,255,.2)}
.rb-scrim{display:none}
.rb-tabs,.rb-sheet{display:none}
.rb-me{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:4px 4px 6px}
.rb-me:empty{display:none}
.rb-sheet:has(.rb-me:not(:empty)) .rb-season{display:none}
.rb-sep{height:1px;margin:8px 10px;border:0;background:var(--rb-line)}
.rb-tabs .rb-tab[data-place=bots]:not([aria-current]):not(.rb-lit) .rb-glyph{color:#c9a2ff}
.rb-tabs .rb-tab[data-tab=screener]:not([aria-current]):not(.rb-lit) .rb-glyph{color:#c9a2ff;background:rgba(153,69,255,.16)}
.rb-tabs .rb-tab[data-tab=screener]:not([aria-current]):not(.rb-lit){color:var(--rb-text)}
.rb .rb-link[data-place=bots]{gap:6px;color:#c9a2ff}
.rb .rb-link[data-place=bots] .rb-glyph{width:17px;height:17px}
.rb .rb-link[data-place=bots]:hover,.rb .rb-link[data-place=bots][aria-current],.rb .rb-link[data-place=bots].rb-lit{color:var(--rb-text)}
button.rb-fig b{font-family:var(--rb-ui);font-size:15px;font-weight:600;white-space:nowrap}
.rb-figref{position:relative;justify-content:space-between}
.rb-figlink{display:flex;flex-direction:column;gap:4px}
.rb-figref b{font-family:var(--rb-ui);font-size:15px;font-weight:600;white-space:nowrap}
.rb-copy{align-self:flex-start;margin-top:6px;height:26px;padding:0 10px;border:0;border-radius:7px;background:rgba(153,69,255,.22);box-shadow:inset 0 0 0 1px var(--rb-edge-hi);color:var(--rb-text);font:600 12px var(--rb-ui);cursor:pointer}
.rb-fig{display:flex;flex-direction:column;gap:4px;padding:12px;border-radius:12px;background:rgba(42,22,64,.45);box-shadow:inset 0 0 0 1px var(--rb-edge)}
.rb-fig small{color:var(--rb-dim);font-size:12px;font-weight:500}
.rb-fig b{font-family:var(--rb-display);font-weight:800;font-variation-settings:'wdth' 112;font-stretch:112%;font-size:18px;font-variant-numeric:tabular-nums;color:var(--rb-text)}
button.rb-fig{border:0;font:inherit;text-align:left;cursor:pointer}
.rb-fig[aria-current]{background:rgba(153,69,255,.24);box-shadow:inset 0 0 0 1px var(--rb-edge-hi)}
.rb a:focus-visible,.rb summary:focus-visible,.rb button:focus-visible,.rb-tabs :focus-visible,.rb-sheet a:focus-visible,.rb-sheet button:focus-visible{outline:2px solid rgba(255,104,28,.7);outline-offset:2px}
.rb .rb-brand,.rb .rb-chip{color:var(--rb-text)}
.rb .rb-link{color:var(--rb-dim)}
.rb .rb-item,.rb .rb-opt{color:rgba(238,241,255,.82)}
.rb .rb-link:hover,.rb .rb-more[open]>.rb-link,.rb .rb-link[aria-current],.rb .rb-link.rb-lit,.rb .rb-item:hover,.rb .rb-item[aria-current],.rb a.rb-opt:hover,.rb .rb-opt[aria-current]{color:var(--rb-text)}
.rb-sheet .rb-srow{color:var(--rb-text)}
@media (max-width:1359px){.rb-folds{display:none}.rb-fold{display:flex}.rb-foldsep{display:block}.rb-in{gap:20px}.rb-link.rb-lit1{color:var(--rb-text)}.rb-link.rb-lit1::after{content:'';position:absolute;left:11px;right:11px;bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:var(--rb-action)}}
@media (max-width:1023px){.rb-folds3{display:none}.rb-fold3{display:flex}.rb-link.rb-lit3{color:var(--rb-text)}.rb-link.rb-lit3::after{content:'';position:absolute;left:9px;right:9px;bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:var(--rb-action)}}
@media (max-width:1099px){.rb-folds2{display:none}.rb-fold2{display:flex}.rb-link{padding:0 9px}.rb-link[aria-current]::after,.rb-link.rb-lit::after,.rb-link.rb-lit1::after{left:9px;right:9px}.rb-link.rb-lit2{color:var(--rb-text)}.rb-link.rb-lit2::after{content:'';position:absolute;left:9px;right:9px;bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:var(--rb-action)}}
@media (max-width:899px){
.rb-in{height:52px;gap:12px;padding:0 max(16px,env(safe-area-inset-right,0px)) 0 max(16px,env(safe-area-inset-left,0px))}
.rb-end{gap:10px}
.rb-links{display:none}
.rb-word{font-size:17px}
.rb-connect{height:34px;padding:0 14px}
.rb-icon{width:34px;height:34px}
.rb-brand,.rb-connect,.rb-chip,.rb-icon{position:relative}
.rb-brand::after,.rb-connect::after,.rb-chip::after,.rb-icon::after{content:'';position:absolute;inset:-5px -3px}
.rb-brand::after{inset:-8px}
.rb-icon::after{inset:-6px}
.rb-in[data-room=short] .rb-connect{padding:0 12px}
.rb-in[data-room=icon] :is(.rb-connect,.rb-chip),.rb-in[data-room=tight] :is(.rb-connect,.rb-chip){width:34px}
.rb-in[data-room=icon] .rb-connect::after,.rb-in[data-room=tight] .rb-connect::after{inset:-5px}
.rb-in[data-room=tight]{padding:0 max(12px,env(safe-area-inset-right,0px)) 0 max(12px,env(safe-area-inset-left,0px))}
.rb-panel{position:fixed;top:auto;left:0;right:0;bottom:0;width:auto;min-width:0;max-width:none;max-height:calc(100dvh - env(safe-area-inset-top,0px) - 72px);padding:6px max(12px,env(safe-area-inset-right,0px)) calc(14px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px));border-radius:20px 20px 0 0;border-bottom:0;animation:rb-up 200ms ease-out}
.rb-panel::before{content:'';display:block;width:40px;height:4px;margin:4px auto 10px;border-radius:2px;background:rgba(238,241,255,.2)}
.rb-lang,.rb-set{width:auto}
.rb-opt{height:48px;font-size:15px}
.rb-sw,.rb-row{min-height:50px;font-size:15px}
.rb-segbtn{height:40px;font-size:14px}
.rb-tabs{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;position:fixed;left:0;right:0;bottom:0;z-index:58;height:calc(60px + env(safe-area-inset-bottom,0px));padding:0 max(4px,env(safe-area-inset-right,0px)) env(safe-area-inset-bottom,0px) max(4px,env(safe-area-inset-left,0px));background:linear-gradient(180deg,rgba(14,11,26,.98),rgba(6,5,12,.99));-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);border-top:1px solid var(--rb-edge)}
.rb-tabs .rb-tab{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:0;padding:0 1px;border:0;background:transparent;color:var(--rb-dim);font-size:11px;font-weight:500;line-height:14px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.rb-tab>span{max-width:100%;overflow:hidden;white-space:nowrap}
.rb-tab .rb-glyph{width:52px;height:30px;padding:4px 14px;border-radius:15px;transition:background-color 160ms,color 160ms}
.rb-tab[aria-current],.rb-tab.rb-lit,.rb-tab[aria-expanded=true]{color:var(--rb-text);font-weight:600}
.rb-tab[aria-current] .rb-glyph,.rb-tab.rb-lit .rb-glyph,.rb-tab[aria-expanded=true] .rb-glyph{color:var(--rb-action);background:rgba(255,104,28,.15)}
.rb-tabs:has([data-sheet][aria-expanded=true]) .rb-tab:not([data-sheet]){color:var(--rb-dim);font-weight:500}
.rb-tabs:has([data-sheet][aria-expanded=true]) .rb-tab:not([data-sheet]) .rb-glyph{color:inherit;background:transparent}
body:has(.rb-pop[open]) .rb-scrim,body:has(.rb-sheet:not([hidden])) .rb-scrim{display:block;position:fixed;inset:0;z-index:56;background:rgba(6,5,12,.62);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);animation:rb-fade 160ms ease-out}
@keyframes rb-fade{from{opacity:0}to{opacity:1}}
.rb-sheet:not([hidden]){--rb-tabs-h:calc(60px + env(safe-area-inset-bottom,0px));--rb-grow:calc(var(--rb-tabs-h) - var(--rb-foot,var(--rb-tabs-h)));display:block;position:fixed;left:0;right:0;bottom:var(--rb-foot,var(--rb-tabs-h));z-index:57;max-height:calc(100dvh - 200px + var(--rb-grow));overflow-y:auto;overscroll-behavior:contain;padding:6px max(12px,env(safe-area-inset-right,0px)) calc(12px + var(--rb-grow)) max(12px,env(safe-area-inset-left,0px));border-radius:18px 18px 0 0;border:1px solid var(--rb-edge);border-bottom:0;background:var(--rb-glass);box-shadow:0 -30px 60px -20px rgba(0,0,0,.85);animation:rb-up 180ms ease-out}
.rb-sheet::before{content:'';display:block;width:36px;height:4px;margin:4px auto 6px;border-radius:2px;background:rgba(238,241,255,.18)}
@keyframes rb-up{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
.rb-acct{align-items:center;gap:12px;min-height:64px;margin:2px 4px 8px;padding:10px 12px;border-radius:14px;background:rgba(42,22,64,.45);box-shadow:inset 0 0 0 1px var(--rb-edge);color:var(--rb-text)}
.rb-acct:active,.rb-acct[aria-current]{background:rgba(153,69,255,.24);box-shadow:inset 0 0 0 1px var(--rb-edge-hi)}
.rb-acct .rb-glyph{flex:none;width:44px;height:44px;padding:10px;border-radius:13px;background:rgba(255,104,28,.16);color:var(--rb-action)}
.rb-acct.rb-acct-j{min-height:56px;margin-top:-2px;background:rgba(22,18,40,.6)}
.rb-acct.rb-acct-j .rb-glyph{width:38px;height:38px;padding:8px;background:rgba(153,69,255,.16);color:#c9a2ff}
.rb-acct-w{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.rb-acct-w b{font-family:var(--rb-display);font-weight:800;font-variation-settings:'wdth' 112;font-stretch:112%;font-size:17px;line-height:1.15}
.rb-acct-w small{color:var(--rb-dim);font-size:12.5px;line-height:1.3}
.rb-go{flex:none;width:18px;height:18px;color:var(--rb-dim)}
.rb-tools{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;margin:4px 4px 10px}
.rb-tools .rb-tool{min-height:88px;padding:10px 2px;border-radius:14px;background:rgba(42,22,64,.45);box-shadow:inset 0 0 0 1px var(--rb-edge)}
.rb-tools .rb-tool:active,.rb-tools .rb-tool[aria-current]{background:rgba(153,69,255,.24);box-shadow:inset 0 0 0 1px var(--rb-edge-hi)}
.rb-tools .rb-tool .rb-glyph{background:rgba(255,104,28,.16);color:var(--rb-action)}
.rb-tool>span{font-weight:600}
.rb-list{display:flex;flex-direction:column;margin:0 4px 8px;border-radius:14px;background:rgba(22,18,40,.6);box-shadow:inset 0 0 0 1px var(--rb-edge);overflow:hidden}
.rb-lrow{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:0 12px;border:0;background:transparent;color:var(--rb-text);font-size:15px;font-weight:500;line-height:1.2;text-align:left;cursor:pointer;list-style:none}
.rb-lrow+.rb-lrow{box-shadow:inset 0 1px 0 var(--rb-line)}
.rb-lrow:active,.rb-lrow[aria-current]{background:rgba(153,69,255,.12)}
.rb-lrow .rb-glyph{flex:none;width:22px;height:22px;color:#c9a2ff}
.rb-lname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rb-lrow .rb-go{flex:none;width:16px;height:16px;color:var(--rb-dim);transition:transform 160ms}
.rb-all{margin:0 4px}
.rb-all>summary{border-radius:14px;background:rgba(22,18,40,.6);box-shadow:inset 0 0 0 1px var(--rb-edge)}
.rb-all>summary::-webkit-details-marker{display:none}
.rb-all[open]>summary .rb-go{transform:rotate(90deg)}
.rb-all-in{padding:10px 0 0}
.rb-rows{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px 0}
.rb-srow{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:6px;min-width:0;min-height:84px;padding:8px 0;border:0;border-radius:12px;background:transparent;color:var(--rb-text);font-size:12px;font-weight:500;line-height:1.2;text-align:center;cursor:pointer}
.rb-srow:active,.rb-srow[aria-current]{background:rgba(153,69,255,.12)}
.rb-srow .rb-glyph{flex:none;width:46px;height:46px;padding:11px;border-radius:14px;background:rgba(153,69,255,.14);color:#c9a2ff}
.rb-srow[aria-current] .rb-glyph{background:rgba(255,104,28,.16);color:var(--rb-action)}
.rb-sname{max-width:100%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;font-size:min(11px,calc((100vw - 26px) / 33));-webkit-hyphens:auto;hyphens:auto;overflow-wrap:anywhere}
.rb-srow .rb-out{position:absolute;top:8px;right:8px;width:12px;height:12px;opacity:.6}
.rb-val{color:var(--rb-dim);font-size:14px;font-variant-numeric:tabular-nums}
.rb-val:empty{display:none}
.rb-figref:only-child{grid-column:1/-1}
.rb-sheet:has(.rb-me:not(:empty)) .rb-srow[data-place=referrals]{display:none}
.rb-note{margin:10px 10px 2px;color:var(--rb-faint);font-size:11px;line-height:1.45}
.rb-tabs .rb-tab .rb-glyph{transition:background-color 160ms,color 160ms,transform 100ms ease}
.rb-tabs .rb-tab:active .rb-glyph{transform:scale(.92)}
.rb-tools .rb-tool,.rb-acct,.rb-srow{transition:background-color 120ms,transform 100ms ease}
.rb-tools .rb-tool:active,.rb-acct:active,.rb-srow:active{transform:scale(.97)}
}
.rb-back,.rb-note,.rb-acct{display:none}
@media (max-width:480px){
.rb-end .rb-globe,.rb-end .rb-gear{position:absolute;width:0;height:0}
.rb-globe>summary,.rb-gear>summary{display:none}
.rb-back{display:grid;flex:none;place-items:center;width:44px;height:44px;margin:0 -10px 0 -12px;border-radius:8px;color:var(--rb-text)}
.rb-back svg{width:20px;height:20px}
.rb-note{display:block}
}
@media (max-width:899px){.rb-acct{display:flex}}
@media (max-width:420px){.rb-word{display:none}}
@media (hover:none){a.rb-opt:hover,.rb-sw:hover,.rb-item:hover{background:transparent}}
@media (max-width:899px) and (pointer:coarse){${TYPING}{--rb-foot:0px}${TYPING} .rb-tabs{display:none}}
@media (prefers-reduced-motion:reduce){.rb *,.rb-tabs *,.rb-sheet,.rb-sheet *{transition:none!important;animation:none!important}}
${ROUTES.groups ? GROUPS_CSS : ''}`
  .trim()
  .replace(/\n/g, '');
