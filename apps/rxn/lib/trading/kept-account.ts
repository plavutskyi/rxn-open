import type { PerpAccount, PerpOrder } from '../../engine/info.ts';
import type { Profile } from './account.ts';
import type { DexAccount, SpotState } from './unified.ts';

/**
 * The account as the page before this one last read it, kept for the tab so the next page of the terminal goes on from
 * it. Perpetuals · Spot, a reload, a window of its own for the other — each is a new page, and a new page read the
 * account from nothing: the server's word, then three rounds of Hyperliquid's, one after another, with «Reading your
 * account…» where the ticket stands until the last of them came. That first read asks for everything — the account's
 * role, fees, approvals, fills and TWAPs — and weighs a third of what Hyperliquid lets one address ask in a minute: two
 * or three switches in a row, and the next page waited tens of seconds for room in that minute. A page opened a moment
 * after another showed the same account draws its ticket at once from what that page read, and goes on as that page
 * would have: the balance and the orders again at once (a light read), the rest at the clock's own pace (`store.ts`
 * `showKept`).
 *
 * What is kept is what a page shows, never what an order stands on: an order is weighed on a read of its own, asked as
 * it is sent (`store.ts` `tradeAccount`). It is kept only for the tab (`sessionStorage` — gone with it, and copied to a
 * window the tab opens), only for the wallet it was read for, and only `KEPT_ACCOUNT_FOR_MS`: an older one was left by
 * a page long closed, and is no account to show.
 * One whose any part is not what a page writes is not taken at all: the page reads as it did.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const KEPT_ACCOUNT_KEY = 'rxn.ticket.account.v1';
/**
 * The venue's list of markets as the ticket reads it — ids and lots, every dex traded — kept beside the account: a
 * ticket draws no form without it, and on a minute already spent the list waits for room as the account did.
 */
export const KEPT_MARKETS_KEY = 'rxn.ticket.markets.v1';

/**
 * How long a kept account may open a page: two minutes. A page reads its account every five seconds, so one kept is
 * seconds old as a rule; but on a minute already spent (`lib/market/info.ts` `BUDGET`) no page can read it again until
 * the minute turns — the page that kept it shows it as last read all that while, and so does the page after it. Past
 * that, it was left by a page long closed, or by a tab the browser brought back, and is no account to show.
 */
export const KEPT_ACCOUNT_FOR_MS = 120_000;
/** How long a kept list of markets may open a page: as long as a page keeps its own (`store.ts` `MARKETS_EVERY_MS`). */
export const KEPT_MARKETS_FOR_MS = 5 * 60_000;

/** The server's word as the store keeps it (`store.ts` `Config`). */
type KeptConfig = Readonly<{ open: boolean; builder: string | null; builderState: string; at: number }>;

export type KeptAccount = Readonly<{
  owner: string;
  /** When the account's positions and orders were read, on this machine's clock. */
  at: number;
  config: KeptConfig;
  profile: Profile;
  accounts: Readonly<Record<string, DexAccount>>;
  account: PerpAccount;
  spot: SpotState | null;
  orders: readonly PerpOrder[];
  /** The running TWAPs as the store lists them; null where they were not read. */
  twaps: readonly unknown[] | null;
}>;

/** What a page has to have read for its account to be kept: all of it, or nothing is written. */
export type Keepable = Readonly<{
  owner: string | null;
  accountsAt: number | null;
  config: KeptConfig | null;
  profile: Profile | null;
  accounts: Readonly<Record<string, DexAccount>> | null;
  account: PerpAccount | null;
  spot: SpotState | null;
  orders: readonly PerpOrder[] | null;
  twaps: readonly unknown[] | null;
}>;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const MAP = '#map';

/** A `Map` written as its entries under one name: the spot balances are kept by token. */
const write = (_key: string, value: unknown): unknown => (value instanceof Map ? { [MAP]: [...value.entries()] } : value);
const read = (_key: string, value: unknown): unknown => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const entries = (value as Record<string, unknown>)[MAP];
  return Array.isArray(entries) && Object.keys(value).length === 1 && entries.every((e) => Array.isArray(e) && e.length === 2) ? new Map(entries as [unknown, unknown][]) : value;
};

const record = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Map) ? (v as Record<string, unknown>) : null);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The account as it is written: null while the page has not read all of it. */
export function keptAccountText(state: Keepable): string | null {
  if (!state.owner || !finite(state.accountsAt) || !state.config || !state.profile || !state.accounts || !state.account || !state.orders) return null;
  const kept: KeptAccount = { owner: state.owner.toLowerCase(), at: state.accountsAt, config: state.config, profile: state.profile, accounts: state.accounts, account: state.account, spot: state.spot, orders: state.orders, twaps: state.twaps };
  return JSON.stringify({ v: 1, ...kept }, write);
}

/**
 * The account kept in `raw`, as a page of `owner` may show it at `now`: null when there is none, it is another wallet's,
 * older than a page keeps one, from a clock ahead of this one, or not what a page writes in any part.
 */
export function keptAccountOf(raw: string | null | undefined, owner: string, now: number): KeptAccount | null {
  if (!raw || !owner) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw, read);
  } catch {
    return null;
  }
  const kept = record(parsed);
  if (!kept || kept.v !== 1 || kept.owner !== owner.toLowerCase() || !finite(kept.at)) return null;
  const age = now - kept.at;
  if (age < -5_000 || age > KEPT_ACCOUNT_FOR_MS) return null;
  const config = record(kept.config);
  if (!config || typeof config.open !== 'boolean' || (config.builder !== null && typeof config.builder !== 'string') || typeof config.builderState !== 'string' || !finite(config.at)) return null;
  const profile = record(kept.profile);
  if (!profile || typeof profile.exists !== 'boolean' || !Array.isArray(profile.agents) || (profile.builderApproved !== null && !finite(profile.builderApproved))) return null;
  const account = record(kept.account);
  if (!account || !finite(account.accountValue) || !finite(account.withdrawable) || !Array.isArray(account.positions)) return null;
  const accounts = record(kept.accounts);
  if (!accounts) return null;
  for (const one of Object.values(accounts)) {
    const dex = record(one);
    if (!dex || !finite(dex.accountValue) || !finite(dex.withdrawable) || !Array.isArray(dex.positions)) return null;
  }
  const spot = kept.spot === null ? null : record(kept.spot);
  if (kept.spot !== null && (!spot || !(spot.balances instanceof Map) || !(spot.available instanceof Map) || (spot.outcomes !== undefined && !(spot.outcomes instanceof Map)))) return null;
  if (!Array.isArray(kept.orders) || (kept.twaps !== null && !Array.isArray(kept.twaps))) return null;
  return {
    owner: kept.owner as string,
    at: kept.at,
    config: config as unknown as KeptConfig,
    profile: profile as unknown as Profile,
    accounts: accounts as unknown as Readonly<Record<string, DexAccount>>,
    account: account as unknown as PerpAccount,
    spot: spot as unknown as SpotState | null,
    orders: kept.orders as readonly PerpOrder[],
    twaps: kept.twaps as readonly unknown[] | null,
  };
}

const storeHere = (): Store | null => {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

/** The account this tab kept for `owner`, as a page may show it now; null where it kept none it may use. */
export function readKeptAccount(owner: string, now: number = Date.now(), store: Store | null = storeHere()): KeptAccount | null {
  try {
    return store ? keptAccountOf(store.getItem(KEPT_ACCOUNT_KEY), owner, now) : null;
  } catch {
    return null;
  }
}

/** Keeps the account the page just read, for the tab's next page. A page that has not read all of it writes nothing. */
export function keepAccount(state: Keepable, store: Store | null = storeHere()): void {
  if (!store) return;
  try {
    const text = keptAccountText(state);
    if (text !== null) store.setItem(KEPT_ACCOUNT_KEY, text);
  } catch {
    /* Site data blocked or full: nothing kept, the next page reads the account as it did. */
  }
}

/** The wallet was disconnected: its account is not kept for whoever connects next in this tab. */
export function forgetKeptAccount(store: Store | null = storeHere()): void {
  try {
    store?.removeItem(KEPT_ACCOUNT_KEY);
  } catch {
    /* Nothing kept to forget. */
  }
}

/** The list of markets as a page read it: when, for which dexes (`store.ts` `dexKey`), and each dex's collateral token. */
export type KeptMarkets<M = unknown> = Readonly<{ at: number; for: string; list: readonly M[]; collateral: readonly (readonly [string, number])[] }>;

/** The list as it is written; null for a list that is none. */
export function keptMarketsText(markets: KeptMarkets): string | null {
  if (!finite(markets.at) || markets.list.length === 0) return null;
  return JSON.stringify({ v: 1, at: markets.at, for: markets.for, list: markets.list, collateral: markets.collateral });
}

/**
 * The list kept in `raw`, as a page that trades the dexes `key` may draw its ticket on at `now`: null when there is
 * none, it was read for other dexes, it is older than a page keeps its own, or any market of it is not one.
 */
export function keptMarketsOf(raw: string | null | undefined, key: string, now: number): KeptMarkets | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const kept = record(parsed);
  if (!kept || kept.v !== 1 || kept.for !== key || !finite(kept.at)) return null;
  const age = now - kept.at;
  if (age < -5_000 || age > KEPT_MARKETS_FOR_MS) return null;
  if (!Array.isArray(kept.list) || kept.list.length === 0 || !Array.isArray(kept.collateral)) return null;
  for (const one of kept.list) {
    const market = record(one);
    if (!market || typeof market.coin !== 'string' || market.coin.length === 0 || !finite(market.asset) || !finite(market.szDecimals)) return null;
  }
  for (const entry of kept.collateral) if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || !finite(entry[1])) return null;
  return { at: kept.at, for: kept.for as string, list: kept.list as readonly unknown[], collateral: kept.collateral as readonly (readonly [string, number])[] };
}

/** The list of markets this tab kept for the dexes `key`, as a page may draw on it now. */
export function readKeptMarkets(key: string, now: number = Date.now(), store: Store | null = storeHere()): KeptMarkets | null {
  try {
    return store ? keptMarketsOf(store.getItem(KEPT_MARKETS_KEY), key, now) : null;
  } catch {
    return null;
  }
}

/** Keeps the list of markets the page just read, for the tab's next page. */
export function keepMarkets(markets: KeptMarkets, store: Store | null = storeHere()): void {
  if (!store) return;
  try {
    const text = keptMarketsText(markets);
    if (text !== null) store.setItem(KEPT_MARKETS_KEY, text);
  } catch {
    /* Site data blocked or full: nothing kept, the next page reads the list as it did. */
  }
}
