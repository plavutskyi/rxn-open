/**
 * The autopilot's «Stop all and close» on a market whose close Hyperliquid refused at the market for its oracle
 * (`engine/book-close.ts`): the same close again as a reduce-only limit on its own side of the book, under the
 * close-on-book id — the one the terminal's Close and «Panic» know too, so whichever comes second replaces it.
 *
 * - **One move at a time on a market** in this page (`withBookLock`): a Close pressed meanwhile waits for it, and reads
 *   what it left.
 * - **The one left before comes off first**, and only Hyperliquid's word that it is off lets the new one go
 *   (`bookCleared`); the new one is the larger of the two, never larger than the position (`bookClosePlan`).
 * - **Read again right before it goes**: a close-on-book another tab or window left there meanwhile — none goes beside
 *   it, and the market says a close waits on the book (`bookAlready`). That read failed — the new one goes all the same:
 *   the one left before is already off, and the position never keeps less of a way out than it had.
 * - **Says why** when no limit rests: the book's best price further than the band from the mark (`BAND`), the book or
 *   the mark not read (`BOOK_UNREAD`), the old one not taken off (`BOOK_STUCK`); nothing left on that side to close
 *   (`held`) — the position is closed, not «still open».
 *
 * The reads and the sends come in from the page: this module holds no fetch of its own. Relative imports only.
 */

import { bookAlready, bookCleared, bookCloseId, bookClosePlan, type BookResting, type BookTop } from '../../engine/book-close.ts';
import type { Cloid } from '../../engine/actions.ts';
import type { IntentOrder, IntentSpec } from '../../engine/intent.ts';
import type { CloseRefusal } from '../../engine/pilot.ts';
import { withBookLock } from '../trading/book-lock.ts';

/** Hyperliquid's answer to a way out, as the autopilot reads it: null — no answer. */
export type WayOutSaid = Readonly<{ state: string; legs: readonly Readonly<{ kind: string; size?: number }>[] }> | null;

export type BookStopIo = Readonly<{
  /** The book's best bid and ask now; null — not read. */
  top: (coin: string) => Promise<BookTop | null>;
  /** The orders resting on the market now; null — not read. */
  orders: (coin: string) => Promise<readonly BookResting[] | null>;
  /** A way out sent through the autopilot's own signer, under `id` when given. */
  send: (spec: IntentSpec, id?: Cloid) => Promise<WayOutSaid>;
  /** A new close-on-book id; by default a random one. */
  id?: () => Cloid;
}>;

/**
 * What became of a close refused for the oracle, once its fallback was tried: null — closed (all of it filled on the
 * book at once, or nothing was left on that side to close); else why it is still open — `ON_BOOK` while a limit waits.
 */
export async function bookStop(input: Readonly<{ refused: IntentOrder; held: number; mark: number | null; lot: number; builder: Extract<IntentSpec, { kind: 'place' }>['builder'] }>, io: BookStopIo): Promise<CloseRefusal | null> {
  const { refused } = input;
  return withBookLock([refused.coin], async () => {
    const [top, listed] = await Promise.all([io.top(refused.coin).catch(() => null), io.orders(refused.coin).catch(() => null)]);
    const plan = bookClosePlan({ refused, top: listed ? top : null, mark: input.mark, held: input.held, resting: listed ?? [] });
    if (plan.kind === 'none') return plan.why === 'held' ? null : plan.why === 'band' ? 'BAND' : 'BOOK_UNREAD';
    /* The one left before comes off first; not taken off — nothing new goes beside it. */
    if (plan.replaces.length > 0) {
      const off = await io.send({ kind: 'cancel', by: 'cloid', cancels: plan.replaces.filter((r) => r.cloid !== null).map((r) => ({ asset: refused.asset, coin: refused.coin, cloid: r.cloid!.toLowerCase() as Cloid })) });
      if (plan.replaces.some((r) => r.cloid === null) || !bookCleared(off)) return 'BOOK_STUCK';
    }
    /*
     * Read once more right before it goes: another tab or window may have left its own there since. That read failed —
     * it goes all the same: the one left before is off by now, and a position is never left with less of a way out than
     * it had. Reduce-only, it never closes more than is held, even beside another tab's.
     */
    const now = await io.orders(refused.coin).catch(() => null);
    if (now !== null && bookAlready({ isBuy: plan.order.isBuy, resting: now, gone: plan.replaces.map((r) => r.oid) })) return 'ON_BOOK';
    const rested = await io.send({ kind: 'place', orders: [plan.order], grouping: 'na', builder: input.builder }, (io.id ?? bookCloseId)());
    const leg = rested?.state === 'confirmed' ? rested.legs[0] : undefined;
    if (leg?.kind === 'filled' && (leg.size ?? 0) >= Number(plan.order.size) - input.lot / 2) return null;
    if (leg?.kind === 'resting' || leg?.kind === 'filled') return 'ON_BOOK';
    return 'ORACLE';
  });
}
