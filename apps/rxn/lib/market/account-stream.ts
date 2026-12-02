/**
 * The account the page follows on the market's socket: whose it is, and what the socket last said of it — its
 * margin and positions on every dex in one message (`allDexsClearinghouseState`), and its running TWAPs on the dexes that
 * have one (`twapStates`). The socket is the market feed's (`one-feed.ts`); the one who follows is the trading code,
 * which may not be reached from here (`components/trading/door.tsx`) — so both meet in this module, which knows neither.
 *
 * What stands here is the socket's last word and when it came: whether that word is fresh enough to show is its
 * reader's to say (`lib/trading/account-stream.ts`). A socket that drops takes its word with it: after a break nothing
 * here says anything of the account until the socket speaks again.
 *
 * Hyperliquid allows ten accounts across the account streams of one address of the internet; the page follows one.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { AccountWant } from './one-feed.ts';

/** The socket's last word on the account: every dex's state as `/info`'s `clearinghouseState` gives it, and when it came. */
export type StreamedAccounts = Readonly<{ user: string; at: number; states: ReadonlyMap<string, unknown> }>;
/** The socket's last word on the account's running TWAPs on one dex: `[twapId, state]` each. */
export type StreamedTwaps = Readonly<{ user: string; dex: string; at: number; states: readonly unknown[] }>;

let want: AccountWant | null = null;
let up = false;
let accounts: StreamedAccounts | null = null;
const twaps = new Map<string, StreamedTwaps>();
const wantListeners = new Set<() => void>();
const accountListeners = new Set<(accounts: StreamedAccounts) => void>();
const twapListeners = new Set<(twaps: StreamedTwaps) => void>();
const upListeners = new Set<(up: boolean) => void>();

const sameDexes = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((dex, i) => dex === b[i]);

/** Follows this account on the socket, with its running TWAPs on these dexes; null — nobody's. */
export function followAccount(user: string | null, twapDexes: readonly string[] = []): void {
  const next: AccountWant | null = user ? { user: user.toLowerCase(), twapDexes: [...new Set(twapDexes)].sort() } : null;
  if (next === null ? want === null : want !== null && want.user === next.user && sameDexes(want.twapDexes, next.twapDexes)) return;
  if (next?.user !== want?.user) {
    accounts = null;
    twaps.clear();
  }
  want = next;
  for (const listener of [...wantListeners]) listener();
}

export const accountWant = (): AccountWant | null => want;

export function onAccountWant(listener: () => void): () => void {
  wantListeners.add(listener);
  return () => void wantListeners.delete(listener);
}

/** The socket says it follows the account now, or that it does not (it dropped, the venue refused, the path ended). */
export function setAccountStream(on: boolean): void {
  if (!on) {
    accounts = null;
    twaps.clear();
  }
  if (on === up) return;
  up = on;
  for (const listener of [...upListeners]) listener(on);
}

export const accountStreamUp = (): boolean => up;

export function onAccountStream(listener: (up: boolean) => void): () => void {
  upListeners.add(listener);
  return () => void upListeners.delete(listener);
}

/** The socket's word on the account: kept only when it is the followed account's. */
export function accountsIn(user: string, states: readonly Readonly<{ dex: string; state: unknown }>[], at: number): void {
  if (!want || want.user !== user.toLowerCase()) return;
  accounts = { user: want.user, at, states: new Map(states.map((entry) => [entry.dex, entry.state])) };
  for (const listener of [...accountListeners]) listener(accounts);
}

export const streamedAccounts = (): StreamedAccounts | null => accounts;

export function onAccounts(listener: (accounts: StreamedAccounts) => void): () => void {
  accountListeners.add(listener);
  return () => void accountListeners.delete(listener);
}

/** The socket's word on the account's running TWAPs on one dex. */
export function twapsIn(user: string, dex: string, states: readonly unknown[], at: number): void {
  if (!want || want.user !== user.toLowerCase()) return;
  const said: StreamedTwaps = { user: want.user, dex, at, states };
  twaps.set(dex, said);
  for (const listener of [...twapListeners]) listener(said);
}

export const streamedTwaps = (dex: string): StreamedTwaps | null => twaps.get(dex) ?? null;

export function onTwaps(listener: (twaps: StreamedTwaps) => void): () => void {
  twapListeners.add(listener);
  return () => void twapListeners.delete(listener);
}

/** Forgets everything — a test's clean start. */
export function resetAccountStream(): void {
  want = null;
  up = false;
  accounts = null;
  twaps.clear();
  wantListeners.clear();
  accountListeners.clear();
  twapListeners.clear();
  upListeners.clear();
}
