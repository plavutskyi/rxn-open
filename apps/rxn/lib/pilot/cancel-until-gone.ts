/**
 * The first step of «Stop all» (and of a run's «Stop»): Hyperliquid's own list of open orders read, what matches cancelled
 * by its cloid, and again — until a read shows none of it left twice in a row, a moment apart (an order on its way when
 * the list was read shows in the next). A read that fails is never «none left»: it waits longer and reads again.
 *
 * The reads, the cancels and the clock come in from the page: this module holds no fetch of its own, so a test drives it
 * on a made-up Hyperliquid. Relative imports only: `node --test` imports this module directly.
 */

import type { OpenOrderLite } from '../../engine/pilot.ts';

/** How many reads of the list «Stop all» makes at most, the pause after a round of cancels, and before the read that confirms none is left. */
export const STOP_ROUNDS = 6;
export const STOP_PAUSE_MS = 1_200;
export const STOP_CONFIRM_MS = 1_000;

export type CancelUntilGoneIo = Readonly<{
  /** The account's open orders now; null — not read. */
  read: () => Promise<readonly OpenOrderLite[] | null>;
  /** Cancel these by their cloid: how many Hyperliquid took off. */
  cancel: (orders: readonly OpenOrderLite[]) => Promise<number>;
  pause: (ms: number) => Promise<void>;
}>;

export type CancelUntilGone = Readonly<{ cancelled: number; rounds: number; left: number; read: boolean }>;

/**
 * Read Hyperliquid's list and cancel what `pick` names, again and again until nothing of it is left. `seen` — each list as
 * read, before its cancels.
 */
export async function cancelUntilGone(io: CancelUntilGoneIo, pick: (orders: readonly OpenOrderLite[]) => readonly OpenOrderLite[], seen?: (orders: readonly OpenOrderLite[]) => void): Promise<CancelUntilGone> {
  let cancelled = 0;
  let left = 0;
  let read = false;
  let empty = 0;
  for (let round = 1; round <= STOP_ROUNDS; round += 1) {
    const lite = await io.read().catch(() => null);
    if (!lite) {
      empty = 0;
      await io.pause(STOP_PAUSE_MS * round);
      continue;
    }
    read = true;
    seen?.(lite);
    const going = pick(lite);
    left = going.length;
    if (going.length === 0) {
      /* None left: read once more a moment later — an order on its way when the list was read shows in the next. */
      empty += 1;
      if (empty >= 2) return { cancelled, rounds: round, left: 0, read };
      await io.pause(STOP_CONFIRM_MS);
      continue;
    }
    empty = 0;
    cancelled += await io.cancel(going);
    await io.pause(STOP_PAUSE_MS);
  }
  return { cancelled, rounds: STOP_ROUNDS, left, read };
}
