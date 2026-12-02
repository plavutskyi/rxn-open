/**
 * Today: rxn.gg/today, the morning read of the market and the day's list, behind its own server switch
 * `RXN_TODAY`, off by default — `on` serves the page and its place in the bar; anything else, the site's 404 and no link.
 * The page reads only Hyperliquid's public data from the visitor's browser, and the screener's schedule of the day's
 * events and a market's day of candles from RXN's server (`/api/movers/news`, `/api/movers/day`): no store, no key.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const TODAY_FLAG = 'RXN_TODAY';
export const TODAY_PATH = '/today';

export const todayOn = (env: Env = process.env): boolean => env[TODAY_FLAG]?.trim().toLowerCase() === 'on';
