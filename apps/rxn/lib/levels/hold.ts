/**
 * The book a chart's big orders are read from, held while the chart looks and chosen again at every look.
 *
 * - **Judged by the fine book alone.** The grouping is the one `bigOrderGrouping` reads off the market's fine book as the
 *   page holds it for the ticket or the book (looked at, never held): `full` where its twenty levels reach far enough or
 *   lie sparse; a wide grouping, held through the socket alone (`socketBook`), only beside a dense fine book. With no fine
 *   book on the page there is nothing to judge by, and nothing is held: a wide grouping picked by the price alone would
 *   swallow every message of a sparse fine book — the book feed takes none that also fits a coarser grouping asked — and a
 *   ticket opened after it would stay without its book.
 * - **Again at every look.** A fine book grown sparse, or gone from the page, lets the wide grouping go at once.
 * - **Never at the fine book's cost.** A fine book that stands still while the wide one runs on — the wide book come
 *   with the fine one's time or later, and again since, `HELD_BACK_MS` past it — may be the one the wide grouping
 *   swallows: its whole depth on the wide step, each of its messages passes for the wide one's, and the book feed keeps it
 *   from the ticket while the market's top keeps the book heard. The wide grouping goes then, at once rather than after
 *   the feed's linger (`dropBook`), and is held again only once the fine book has moved. Come again since, so that two
 *   books sent out of step — the wide one a few seconds after the fine, both every few seconds — never let it go. The
 *   ticket's book stands still `HELD_BACK_MS` and a message of the socket, a look (`TICK_MS` of the chart) and
 *   `IN_FLIGHT_MS` at the most, before its next message comes through — out of step as in step: the fine book's first
 *   swallowed message comes to the wide grouping as its own, with the fine book's time, so the wide book has come again
 *   then, however late its own messages come.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { GroupingId } from '../book/book.ts';
import type { BookView } from '../book/feed.ts';
import { bigOrderGrouping } from './book.ts';

/** How far the wide book may run past a fine book that stands still before the wide grouping lets it come. */
export const HELD_BACK_MS = 5_000;

export type BigOrderDeps = Readonly<{
  /** The market's book at a grouping as the page holds it now, asking for nothing. */
  peekBook: (coin: string, grouping: GroupingId) => BookView | null;
  holdBook: (coin: string, grouping: GroupingId, listener: (view: BookView) => void) => () => void;
  /** Marks a grouping as followed through the socket alone while held; returns the release. */
  socketBook: (coin: string, grouping: GroupingId) => () => void;
  /** Lets a grouping no one holds any more go at once, its linger cut short (`BookFeed.dropIdle`); without it, it lingers. */
  dropBook?: (coin: string, grouping: GroupingId) => void;
}>;

export type BigOrderBook = Readonly<{
  /** The book to read the big orders from now — the fine one, or the wide one once it has come — or null: none on the page. */
  look: () => BookView | null;
  /** The wide grouping held now, or null: none. */
  held: () => GroupingId | null;
  /** Lets go of whatever is held. */
  release: () => void;
}>;

export function bigOrderBook(deps: BigOrderDeps, coin: string): BigOrderBook {
  let held: GroupingId | null = null;
  let wide: BookView | null = null;
  /** The wide book's own times, the last two that differ: how often it has come. */
  let wideTimes: number[] = [];
  const releases: (() => void)[] = [];
  /** The fine book's own time when the wide grouping was let go for holding it back; null — it was not. */
  let backAt: number | null = null;

  // The hold goes before its mark: never a moment held without it.
  const letGo = () => {
    for (const release of releases.splice(0).reverse()) release();
    held = null;
    wide = null;
    wideTimes = [];
  };

  /** Whether the wide book has come with the fine book's own time or later, and again since, `HELD_BACK_MS` past it. */
  const ranPast = (fineAt: number): boolean => wideTimes.length === 2 && wideTimes[0]! >= fineAt && wideTimes[1]! - fineAt > HELD_BACK_MS;

  const look = (): BookView | null => {
    const fine = deps.peekBook(coin, 'full');
    if (!fine) {
      letGo();
      return null;
    }
    if (backAt !== null && fine.depthAt !== backAt) backAt = null;
    let want: GroupingId | null = backAt === null ? bigOrderGrouping(fine.book, fine.szDecimals) : 'full';
    let back = false;
    // The fine book stood still while the wide one ran on: it may be the one the wide grouping swallows.
    if (want !== null && want === held && ranPast(fine.depthAt)) {
      backAt = fine.depthAt;
      want = 'full';
      back = true;
    }
    const target = want !== null && want !== 'full' ? want : null;
    if (target !== held) {
      const was = held;
      letGo();
      // Lingering, the wide grouping would keep the fine book from the ticket for the feed's linger more.
      if (back && was !== null) deps.dropBook?.(coin, was);
      if (target !== null) {
        // Socket only first, so the first book held asks the info API for nothing.
        releases.push(deps.socketBook(coin, target));
        releases.push(
          deps.holdBook(coin, target, (view) => {
            wide = view;
            if (wideTimes.at(-1) !== view.depthAt) wideTimes = [...wideTimes.slice(-1), view.depthAt];
          }),
        );
        held = target;
      }
    }
    return held !== null ? wide : fine;
  };

  return {
    look,
    held: () => held,
    release: () => {
      letGo();
      backAt = null;
    },
  };
}
