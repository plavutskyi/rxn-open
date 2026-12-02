/**
 * The screener's way to the desk: a tile's «Desk» opens rxn.gg/desk with its market in the address
 * (`/desk?market=BTC`, `/desk?market=xyz:TSLA`), and the desk moves the colour group of the first chart on its page — or,
 * with no chart there, of the first book — to that market, as a pick in that window's own search does. Nothing else of
 * the desk changes: no window opens, the layout stays; a market the venue does not list, or a value that is no market,
 * changes nothing at all.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const DESK_PATH = '/desk';
export const DESK_MARKET_PARAM = 'market';

/** A perp as the venue names it: `BTC`, `kPEPE`, a HIP-3 market `xyz:TSLA`. */
const PERP = /^(?:[a-z0-9]{1,12}:)?[A-Za-z0-9]{1,24}$/;

/** The desk on a market, as a tile links it. */
export const deskHrefOf = (coin: string): string => `${DESK_PATH}?${DESK_MARKET_PARAM}=${encodeURIComponent(coin).replace(/%3A/gi, ':')}`;

/** What `?market=` holds in an address's query: the value written, or null when the address names none. */
export function deskParamOf(search: string): string | null {
  const value = new URLSearchParams(search).get(DESK_MARKET_PARAM);
  return value === null ? null : value.trim();
}

/** Whether a value is written as a perp's name at all; one that is not is let go at once, never looked up. */
export const isPerpName = (value: string): boolean => PERP.test(value);

/**
 * Whether the venue's lists name the market: a key of the lists themselves, never one an object carries by birth
 * (`constructor`, `toString`, `__proto__`) — a name like that would move the desk to a market that does not exist.
 */
export const isListedIn = (known: Readonly<Record<string, unknown>>, coin: string): boolean =>
  isPerpName(coin) && Object.prototype.hasOwnProperty.call(known, coin) && known[coin] != null;

/** The desk's instrument for a perp's name: the coin and, for a HIP-3 market, its dex. */
export function deskInstrumentOf(coin: string): Readonly<{ coin: string; kind: 'perp'; dex?: string }> {
  const at = coin.indexOf(':');
  return at > 0 ? { coin: coin.slice(at + 1), kind: 'perp', dex: coin.slice(0, at) } : { coin, kind: 'perp' };
}

/** The window a market from the address goes to: the first chart of the page, else its first book; none — null. */
export function deskWindowOf(windows: readonly string[], typeOf: (id: string) => string | undefined): string | null {
  return windows.find((id) => typeOf(id) === 'chart') ?? windows.find((id) => typeOf(id) === 'dom') ?? null;
}
