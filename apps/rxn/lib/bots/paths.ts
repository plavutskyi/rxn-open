/**
 * The bots page's own addresses. The terminal's Bots (`BOTS_PATH` in `lib/places.ts`) stays where the menu
 * points while the page is behind its switch (`RXN_BOTS_PAGE`, `switch.ts`).
 *
 * Pure, no imports.
 */

export const BOTS_PAGE_PATH = '/bots';
export const NEW_GRID_PATH = '/bots/new/grid';
/** The new DCA on one screen: its ready DCAs tested on 30 days, 24/7 on RXN's server where it takes starts. */
export const NEW_DCA_PATH = '/bots/new/dca';

/** Hyperliquid's own page on sub-accounts: a second position on one coin lives in one. */
export const SUB_ACCOUNTS_URL = 'https://hyperliquid.gitbook.io/hyperliquid-docs/trading/sub-accounts';
/** The new market maker on one screen: it runs only on RXN's server, behind its own switch (`switch.ts` `mmPageOn`). */
export const NEW_MM_PATH = '/bots/new/mm';
