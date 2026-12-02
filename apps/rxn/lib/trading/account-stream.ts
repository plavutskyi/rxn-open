/**
 * The connected account on the market's socket, as the trading code takes it: what the socket last said of its
 * margin and positions on every dex — for the page's own tick, in place of a read of each dex — and of its running TWAPs.
 *
 * **Only the page's tick reads from the socket.** What a trade stands on is still the venue's own answer to a read made
 * for it: an order, a close, «Flip», the Guard and «Panic» read `/info` as before (`venue.ts`), and so does the read
 * after every action. The socket's word answers the tick only while all of this holds:
 *
 * - the socket follows this account now (`accountStreamUp`) and the word is no older than `STREAM_FRESH_MS` — the stream
 *   comes every five seconds while the account holds anything, as the tick does; an account that holds nothing is sent
 *   once, and is read over `/info` as before;
 * - no action of this page left or was answered since the word came (`actionsSent`, which moves twice for each action):
 *   as with the page's reader, neither a word from before an order nor one that came while it was out stands for a read
 *   after its answer;
 * - the word is no older, on Hyperliquid's own clock, than the last answer `/info` gave the page for that account on that
 *   dex (`noteVenueRead`): a word formed before an order filled may come after the order's answer and after the read
 *   that followed it — the count of actions does not move again then, and only the venue's clock tells the two apart. A
 *   word without its time stands for nothing;
 * - the word has that dex, in the shape of `/info`'s own answer (`parseAccount`). Anything else — the read is made.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseAccount, type PerpAccount } from '../../engine/info.ts';
import { dexOfCoin } from '../../engine/dexes.ts';
import { accountStreamUp, followAccount, onAccounts, streamedAccounts, streamedTwaps, type StreamedAccounts } from '../market/account-stream.ts';
import type { TwapView } from './tools/types.ts';

/** How old the socket's word on the account may be for the page's tick to take it. */
export const STREAM_FRESH_MS = 7_000;
/** How old the socket's word on a dex's running TWAPs may be for the page not to read their history on the clock. */
export const TWAPS_FRESH_MS = 15_000;

/** The socket's last word on the account, and how many actions the page had sent when it came. */
let held: Readonly<{ said: StreamedAccounts; actions: number }> | null = null;
let unwatch: (() => void) | null = null;
/** Hyperliquid's clock in the newest answer `/info` gave of each account's dex, `user|dex`. */
const venueReads = new Map<string, number>();
const readKey = (user: string, dex: string) => `${user.toLowerCase()}|${dex}`;

/** `/info` answered for this account's dex with Hyperliquid's clock at `time`: no word of the socket older than it stands for a read. */
export function noteVenueRead(user: string, dex: string, time: number | null): void {
  if (time === null || !Number.isFinite(time)) return;
  const key = readKey(user, dex);
  if (time > (venueReads.get(key) ?? -Infinity)) venueReads.set(key, time);
}

/** Starts keeping the socket's word with the page's count of actions at its coming; once. */
export function watchAccountStream(actions: () => number): void {
  unwatch ??= onAccounts((said) => {
    held = { said, actions: actions() };
  });
}

/** Forgets the word kept — a test's clean start. */
export function resetAccountWatch(): void {
  unwatch?.();
  unwatch = null;
  held = null;
  venueReads.clear();
}

/**
 * A dex's account as the socket last said it, for the page's tick — or null when its word may not stand for a read (the
 * rules above). `time` is Hyperliquid's clock now as that word tells it: its own time plus how long ago it came.
 */
export function streamedAccountAt(user: string, dex: string, actions: number, now: number = Date.now()): Readonly<{ account: PerpAccount; time: number | null }> | null {
  /* The word kept must be the socket's word still: a socket that dropped, or another account followed, took it away. */
  if (!held || !accountStreamUp() || held.said !== streamedAccounts() || held.said.user !== user.toLowerCase() || held.actions !== actions) return null;
  const age = now - held.said.at;
  if (!(age >= 0 && age <= STREAM_FRESH_MS)) return null;
  const state = held.said.states.get(dex);
  const account = state === undefined ? null : parseAccount(state);
  if (!account) return null;
  const time = Number((state as { time?: unknown }).time);
  if (!(Number.isFinite(time) && time > 0)) return null;
  /* Older than what `/info` last said of this dex: it may not show an order that has filled since. */
  if (time < (venueReads.get(readKey(user, dex)) ?? -Infinity)) return null;
  return { account, time: time + age };
}

/** The dexes whose running TWAPs the socket is asked for: those where the page knows of one that has not ended. */
export function twapDexes(twaps: readonly TwapView[] | null): readonly string[] {
  return [...new Set((twaps ?? []).filter((t) => t.live).map((t) => dexOfCoin(t.coin)))].sort();
}

/** Follows the trading store's account on the socket: its owner, and the dexes of its live TWAPs, as they change. */
export function followTrading<S extends Readonly<{ owner: string | null; twaps: readonly TwapView[] | null }>>(store: Readonly<{ getState(): S; subscribe(listener: (now: S, before: S) => void): () => void }>): () => void {
  const follow = (state: S) => followAccount(state.owner, twapDexes(state.twaps));
  follow(store.getState());
  return store.subscribe((now, before) => {
    if (now.owner !== before.owner || now.twaps !== before.twaps) follow(now);
  });
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === 'string' || typeof value === 'number' ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** A running TWAP as `twapStates` gives it (docs, «Subscriptions», `TwapState`): `[twapId, state]`. */
type Running = Readonly<{ twapId: number; coin: string; side: TwapView['side']; size: number; executed: number; executedUsd: number; minutes: number; startedAt: number }>;

function runningOf(states: readonly unknown[]): readonly Running[] {
  const out: Running[] = [];
  for (const entry of states) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const twapId = num(entry[0]);
    const state = record(entry[1]);
    if (twapId === null || !Number.isSafeInteger(twapId) || !state || typeof state.coin !== 'string') continue;
    const size = num(state.sz);
    const executed = num(state.executedSz);
    if (size === null || executed === null) continue;
    out.push({ twapId, coin: state.coin, side: state.side === 'B' ? 'long' : 'short', size, executed, executedUsd: num(state.executedNtl) ?? 0, minutes: num(state.minutes) ?? 0, startedAt: num(state.timestamp) ?? 0 });
  }
  return out;
}

/**
 * The page's TWAPs with what the socket says of the running ones on a dex: how much each has executed, and its id where
 * the page did not know it. `changed` — the socket and the page disagree on which TWAPs run there (one began elsewhere,
 * one ended): the history must be read. The list is the same one while nothing in it moved.
 */
export function withStreamedTwaps(twaps: readonly TwapView[], dex: string, states: readonly unknown[]): Readonly<{ twaps: readonly TwapView[]; changed: boolean }> {
  const running = runningOf(states);
  const taken = new Set<Running>();
  let changed = false;
  let moved = false;
  const next = twaps.map((view) => {
    if (!view.running || dexOfCoin(view.coin) !== dex) return view;
    const said = running.find((r) => !taken.has(r) && (view.twapId !== null ? r.twapId === view.twapId : r.coin === view.coin && r.side === view.side && r.size === view.size && r.minutes === view.minutes && r.startedAt === view.startedAt));
    if (!said) {
      changed = true;
      return view;
    }
    taken.add(said);
    /* A TWAP only executes more: a word older than the history's own never takes anything back. */
    if (said.executed <= view.executed && view.twapId !== null) return view;
    moved = true;
    return { ...view, twapId: view.twapId ?? said.twapId, executed: Math.max(view.executed, said.executed), executedUsd: said.executed > view.executed ? said.executedUsd : view.executedUsd };
  });
  if (running.some((r) => !taken.has(r))) changed = true;
  return { twaps: moved ? next : twaps, changed };
}

/** Whether the socket tells of every running TWAP's dex, freshly: then their history is not read on the clock. */
export function twapsOnStream(twaps: readonly TwapView[] | null, now: number = Date.now()): boolean {
  if (!accountStreamUp()) return false;
  const dexes = [...new Set((twaps ?? []).filter((t) => t.running).map((t) => dexOfCoin(t.coin)))];
  return dexes.length > 0 && dexes.every((dex) => {
    const said = streamedTwaps(dex);
    return said !== null && now - said.at <= TWAPS_FRESH_MS;
  });
}
