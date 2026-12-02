/**
 * Reads of the venue every instance shares through the league's store (`c:<name>` in `store.ts`): the live
 * list of markets, and the markets' chances a forecast is stamped with. Each is kept once with the moment it was read,
 * so the whole site asks Hyperliquid for it once in its time, however many instances are warm — never once an instance.
 *
 * - **Fresh**: a kept read younger than `freshMs` is used as it is.
 * - **Older**: the one caller that takes the read's turn (`once`) asks the venue again and keeps the answer; the others
 *   meanwhile use the kept read while it is younger than `keepMs`, or — with none that young — wait `waitMs` at most for
 *   that caller's answer.
 * - **A failing venue**: the kept read while younger than `keepMs`; with none, a throw. The store failing: this caller
 *   asks the venue itself (every ask still goes through the weight's budget).
 *
 * **The list** (`liveListOf`) is fresh for a minute and may stand in up to ten while the venue fails: it says which
 * markets are live, their titles, sides and when each is due — and the chance the page shows. **The chance a forecast
 * is stamped with** (`freshChanceOf`) is never that: it is `allMids` read again at most `CHANCE_FRESH_MS` before, shared
 * only for those seconds and never kept longer; a side missing from it is asked of its own book (`l2Book`). Without such
 * a read the forecast is not taken.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import type { Read } from '../source.ts';
import { bookMidOf, outcomeMidsOf, parseLiveList, seenMarkets, sideCoinOf, type LiveMarket } from './markets.ts';
import type { LeagueStore, Shared } from './store.ts';

export type SharedOpts = Readonly<{
  /** Younger than this, a kept read is used as it is. */
  freshMs: number;
  /** Younger than this, it stands in while another caller reads, or the venue fails. */
  keepMs: number;
  /** How long the caller that reads holds the turn: another takes it once this passes. */
  lockMs: number;
  /** How long a caller with nothing to use waits for the one that reads. */
  waitMs: number;
}>;

export const LIST_SHARE: SharedOpts = { freshMs: 60_000, keepMs: 10 * 60_000, lockMs: 15_000, waitMs: 2_000 };
/** A forecast's chance is read at most this long before it is stamped. */
export const CHANCE_FRESH_MS = 3_000;
export const CHANCE_SHARE: SharedOpts = { freshMs: CHANCE_FRESH_MS, keepMs: CHANCE_FRESH_MS, lockMs: CHANCE_FRESH_MS, waitMs: 1_500 };

const STEP_MS = 150;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** A read of the venue shared by every instance; see the module's note. `sleep` — for the tests. */
export async function sharedRead<T>(
  store: LeagueStore,
  name: string,
  opts: SharedOpts,
  read: () => Promise<T>,
  parse: (raw: unknown) => T | null,
  now: number,
  sleep: (ms: number) => Promise<void> = pause,
): Promise<Shared<T>> {
  const kept = await store.cached(name, parse).catch(() => null);
  if (kept && now - kept.at < opts.freshMs) return kept;
  const usable = kept && now - kept.at < opts.keepMs ? kept : null;
  // One caller a turn of `lockMs` reads (a caller that dies holding it frees the next turn); the store failing, this caller reads for itself.
  const mine = await store.once(`c:${name}:${Math.floor(now / opts.lockMs)}`, opts.lockMs).catch(() => true);
  if (mine) {
    try {
      const value = await read();
      const fresh = { value, at: now };
      await store.putCached(name, fresh, Math.max(opts.keepMs, 60_000)).catch(() => undefined);
      return fresh;
    } catch (error) {
      if (usable) return usable;
      throw error;
    }
  }
  if (usable) return usable;
  // Another caller is reading it this moment: its answer, once kept.
  for (let waited = 0; waited < opts.waitMs; waited += STEP_MS) {
    await sleep(STEP_MS);
    const next = await store.cached(name, parse).catch(() => null);
    if (next && next.at > (kept?.at ?? Number.NEGATIVE_INFINITY) && now - next.at < opts.keepMs) return next;
  }
  throw new Error(`${name}: no read to share`);
}

/** Every live market of one outcome of two sides with a time it is due, the soonest first — as every instance shares it. */
export async function liveListOf(store: LeagueStore, read: Read, now: number, sleep?: (ms: number) => Promise<void>): Promise<Shared<readonly LiveMarket[]>> {
  return sharedRead(store, 'list', LIST_SHARE, () => seenMarkets(read), parseLiveList, now, sleep);
}

const parseMids = (raw: unknown): Readonly<Record<string, number>> | null => (raw && typeof raw === 'object' && !Array.isArray(raw) ? outcomeMidsOf(raw) : null);

/**
 * A market's first side's chance as the venue reads it now: from `allMids` read at most `CHANCE_FRESH_MS` ago (shared
 * those seconds by every instance), else that side's own book read now. Null when neither answers a chance — the
 * forecast is then refused, never stamped with an older one.
 */
export async function freshChanceOf(store: LeagueStore, read: Read, market: number, now: number, sleep?: (ms: number) => Promise<void>): Promise<number | null> {
  const coin = sideCoinOf(market, 0);
  try {
    const mids = await sharedRead(store, 'mids', CHANCE_SHARE, async () => outcomeMidsOf(await read({ type: 'allMids' })), parseMids, now, sleep);
    const mid = mids.value[coin];
    if (typeof mid === 'number' && now - mids.at < CHANCE_FRESH_MS) return mid;
  } catch {
    /* No shared read of the mids: the side's own book, below. */
  }
  try {
    return bookMidOf(await read({ type: 'l2Book', coin }));
  } catch {
    return null;
  }
}

/** The live markets' due times are kept by one caller in this long. */
export const SEEN_EVERY_MS = 10 * 60_000;

/** Every live market seen, kept once by one caller in ten minutes: the money league holds a wallet's buys to its due time. */
export async function keepSeen(store: LeagueStore, seen: readonly LiveMarket[], now: number): Promise<boolean> {
  if (!seen.length || !(await store.once(`seen:${Math.floor(now / SEEN_EVERY_MS)}`, SEEN_EVERY_MS).catch(() => false))) return false;
  await store.keepMarkets(seen.map((m) => ({ market: m.market, title: m.title, sides: m.sides, due: m.due })));
  return true;
}
