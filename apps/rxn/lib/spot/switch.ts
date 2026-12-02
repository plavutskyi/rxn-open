/**
 * The switch of rxn.gg/spot, `RXN_SPOT_PAGE`: on — `1`, `true`, `yes` or `on` in any case — the spot has a
 * page of its own: a pair, its book and trades, and a ticket of its own — Buy or Sell, Market or Limit, the amount with
 * its quick shares, what you get and the fee. Off — unset, empty, `0`, `false`, `no`, `off`; anything else is neither
 * (null) and the page reads it as off. Off wherever a deployment does not name it.
 *
 * Read by the server on every request of the page (it is drawn per request), so a deployment turns it on or off without
 * a new build. The page needs spot's trading code, so it stands only in a build that has it (`RXN_SPOT_TRADE`); an
 * address of the page on a deployment where it is off goes to the terminal on the same market — an old link never meets
 * a 404 (`spotDoorOf`).
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export const SPOT_PAGE_SWITCH = 'RXN_SPOT_PAGE';

/** The page's own address; a pair after it (`/spot/HYPE`) or in `?market=` names the market. */
export const SPOT_PATH = '/spot';

const ON = new Set(['1', 'true', 'yes', 'on']);
const OFF = new Set(['', '0', 'false', 'no', 'off']);

/** The switch's word: true, false, or null — a word that is neither. */
export function spotPageSwitchOf(value: string | undefined): boolean | null {
  const word = (value ?? '').trim().toLowerCase();
  return ON.has(word) ? true : OFF.has(word) ? false : null;
}

/**
 * Whether a deployment serves the page: its word says on, and its build carries spot's trading code and words —
 * `spotTrade`, a build that trades and names `RXN_SPOT_TRADE` (`lib/network.ts` `SPOT_TRADE`).
 */
export const spotPageOn = (env: Readonly<Record<string, string | undefined>>, spotTrade: boolean): boolean => spotTrade && spotPageSwitchOf(env[SPOT_PAGE_SWITCH]) === true;

/**
 * The switch of the spot market's own page: the same address, drawn as an exchange draws a spot market — read
 * with `lib/network.ts` `spotProOf`, only where the page stands.
 */
export const SPOT_PRO_SWITCH = 'RXN_SPOT_PRO';

/**
 * The market an address of the page names: a perp's name as the terminal writes it (`HYPE`, `BTC`) or a pair's own
 * (`HYPE/USDC`, `UBTC-USDC`) — its base, upper-cased. Null for none, or one that is not
 * a name at all.
 */
export function spotMarketOf(segment: string | null | undefined, query: string | null | undefined): string | null {
  const raw = (segment ?? query ?? '').trim();
  if (!raw) return null;
  let word: string;
  try {
    word = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const base = word.split(/[/\-_]/, 1)[0]!.toUpperCase();
  return /^[A-Z0-9]{1,12}$/.test(base) ? base : null;
}

/**
 * Where an address of the page goes when the page is off on this deployment: the terminal (`terminal` — `/trade` in the
 * page's language, `/uk/trade`) on the same market. Never a 404.
 */
export function spotDoorOf(terminal: string, market: string | null): string {
  return `${terminal}${market ? `?market=${encodeURIComponent(market)}` : ''}`;
}

/**
 * Whether an ask of the page's address was answered by the page itself: the answer is good and came from an address of
 * the page — `/spot`, or the same page in a language (`/uk/spot`), where a visitor who chose one is sent. An answer
 * from anywhere else is the page being off on this deployment: its address went to the terminal (`spotDoorOf`).
 */
export function spotPageAnswered(ok: boolean, from: string): boolean {
  if (!ok) return false;
  let pathname: string;
  try {
    pathname = new URL(from, 'https://rxn.gg').pathname;
  } catch {
    return false;
  }
  return /^(?:\/[a-z]{2})?\/spot(?:\/[^/]*)?\/?$/.test(pathname);
}
