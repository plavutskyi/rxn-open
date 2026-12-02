/**
 * What to trade now: rxn.gg/screener, a grid of live charts of every market, behind its own server switch
 * `RXN_SCREENER`, off by default — `on` serves the page and the link to it over rxn.gg/markets; anything else, the site's
 * 404 and no link. The page reads only Hyperliquid's public data — from the visitor's browser, and a market's day of
 * candles from RXN's server too (`day.ts`, `/api/movers/day`, off with the page): no store, no key.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const SCREENER_FLAG = 'RXN_SCREENER';
export const SCREENER_PATH = '/screener';

export const screenerOn = (env: Env = process.env): boolean => env[SCREENER_FLAG]?.trim().toLowerCase() === 'on';
