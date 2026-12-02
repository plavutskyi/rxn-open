/**
 * Which book a chart's big orders are read from. Hyperliquid gives twenty levels a side at any grouping
 * (`lib/book/book.ts`), so at its own step Bitcoin's book reaches a few hundredths of a percent from the price — a big
 * order a step further is not in it. A wider view is a coarser grouping: the same book summed onto a larger step.
 *
 * - **The fine book first.** The ticket holds the market's book at the venue's own step (`full`) anyway; where its twenty
 *   levels already reach `WIDE_REACH_PCT` each side — a thin market's book, sparse — it is the book: nothing more is held.
 * - **Else a wide grouping**: the finest of the venue's groupings whose twenty steps reach `WIDE_REACH_PCT`, held through
 *   the socket alone (`socketBook`, `lib/chart/feed.ts`): no read over the info API, no weight.
 * - **Never at the fine book's cost.** A book message does not say its grouping, and while a coarser grouping is held
 *   the fine one takes no message whose every price falls on the coarser step (`BookFeed`). So the wide grouping is held
 *   only where the fine book is dense — each side has two neighbouring levels closer than the wide step: then no message
 *   of the fine book can pass for the wide one, and the ticket's book is never held back for the levels.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { BOOK_DEPTH, groupingsAt, type Book, type GroupingId } from '../book/book.ts';

/** How far each side a book must reach for its big orders to be worth looking for, % of the price. */
export const WIDE_REACH_PCT = 1;

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** The middle of a book: between its best bid and best ask; null with a side empty. */
export function bookMid(book: Pick<Book, 'bids' | 'asks'>): number | null {
  const bid = book.bids[0]?.price;
  const ask = book.asks[0]?.price;
  return positive(bid) && positive(ask) && ask > bid ? (bid + ask) / 2 : null;
}

/**
 * How far the nearer-reaching side of a book goes from its middle, % of it. A side of fewer than the venue's twenty
 * levels is the whole side as published: it reaches as far as there is (`Infinity`). Null without a middle.
 */
export function reachPct(book: Pick<Book, 'bids' | 'asks'>): number | null {
  const mid = bookMid(book);
  if (mid === null) return null;
  const side = (levels: Book['bids']) => (levels.length < BOOK_DEPTH ? Infinity : (Math.abs(levels.at(-1)!.price - mid) / mid) * 100);
  return Math.min(side(book.bids), side(book.asks));
}

/** The finest of the venue's groupings at this price whose twenty steps reach `WIDE_REACH_PCT`; the coarsest if none does. */
export function wideGrouping(price: number, szDecimals: number): Readonly<{ id: GroupingId; step: number }> | null {
  if (!positive(price)) return null;
  const all = groupingsAt(price, szDecimals);
  const wide = all.find((g) => g.step * BOOK_DEPTH >= (price * WIDE_REACH_PCT) / 100) ?? all.at(-1);
  return wide && wide.id !== 'full' ? wide : null;
}

/** Whether each side of a book has two neighbouring levels closer than `step`: none of its messages can fall on that step whole. */
export function denserThan(book: Pick<Book, 'bids' | 'asks'>, step: number): boolean {
  const dense = (levels: Book['bids']) => {
    for (let i = 1; i < levels.length; i += 1) if (Math.abs(levels[i]!.price - levels[i - 1]!.price) < step * (1 - 1e-9)) return true;
    return false;
  };
  return dense(book.bids) && dense(book.asks);
}

/**
 * The grouping to read a market's big orders at, from its fine book: `full` where the fine book reaches far enough or
 * is too sparse to hold anything beside; the wide grouping where the fine book is dense and short. Null until the fine
 * book has a middle.
 */
export function bigOrderGrouping(full: Pick<Book, 'bids' | 'asks'> | null, szDecimals: number | null): GroupingId | null {
  if (!full || szDecimals === null) return null;
  const mid = bookMid(full);
  const reach = reachPct(full);
  if (mid === null || reach === null) return null;
  if (reach >= WIDE_REACH_PCT) return 'full';
  const wide = wideGrouping(mid, szDecimals);
  return wide && denserThan(full, wide.step) ? wide.id : 'full';
}
