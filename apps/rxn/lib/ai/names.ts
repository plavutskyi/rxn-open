/**
 * Markets as a person reads them in RXN Assistant: the symbol the site's lists show — `CBRS`, not `xyz:CBRS`.
 * The Assistant's tools and the model keep Hyperliquid's ids (a ticket and a read need the dex), and the conversation sent
 * back to the server keeps them too; only what is drawn on screen goes through here: the answer's words, the screener's
 * table, a ticket card's title, the status line and the quick buttons. The venue itself is said where it matters — on the
 * card's venue line.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { titleOf } from '../market/names.ts';

/** A market's id as the site's lists show it: the ticker, the dex's prefix left out (`xyz:CBRS` → `CBRS`, `BTC` → `BTC`). */
export const shownMarket = (coin: string): string => titleOf(coin, null).ticker;

/**
 * A HIP-3 id inside words: a dex's short name, a colon, a symbol in capitals (`xyz:CBRS`, `km:US500`) — also as a list's
 * label, a colon after it and then a space or the line's end (`xyz:CBRS: up 15.8%`). Not inside a link or a query
 * (`?market=xyz:TSLA`), not a time (`12:30`), not a word followed by a colon (`Note: BTC`), not a longer id (`a:B:c`).
 */
const HIP3_ID = /(?<![\p{L}\p{N}_:/.@=?&#-])([a-z][a-z0-9]{0,7}):([A-Z][A-Z0-9]{0,11})(?![\p{L}\p{N}_]|:[^\s])/gu;

/** Words with every HIP-3 id in them as the site shows it: «xyz:CBRS fell 4%» → «CBRS fell 4%». */
export const shownMarkets = (text: string): string => text.replace(HIP3_ID, (_whole, dex: string, symbol: string) => shownMarket(`${dex}:${symbol}`));
