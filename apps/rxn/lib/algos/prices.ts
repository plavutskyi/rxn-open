/**
 * Which prices a run of RXN's own may trade by: only ones the page hears live. A child's limit counted from a book the
 * socket stopped feeding, or a trailing stop weighed by the mark of a market the page no longer follows, would trade a
 * price that is gone — so those are no price, and the run waits, then stops and says so.
 *
 * - **The middle of the book**: the held book's (the run holds its market's book while it runs), only while it was heard
 *   in the last `TOP_QUIET_MS` and since the socket last came back — a held book not heard so is no price, never the
 *   market data's in its place (those come over the same socket and are as old). Not held (a start, before its hold):
 *   the market data's. Neither while the page's socket is down.
 * - **The mark**: the market data's, only for the market the page follows now (its day comes live for it alone) and only
 *   while the socket is up; for another market the held book's middle stands for the price.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { TOP_QUIET_MS } from './top-book.ts';

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** `heardAt` — when the held book was last heard (null — not since its hold or the socket's drop); `now` — this tab's clock. */
export type MidInput = Readonly<{ socketUp: boolean; bid: number | null; ask: number | null; held: boolean; heardAt: number | null; now: number; dataMid: number | null }>;

/** The middle a child's limit is counted from, or null: no live price. */
export function liveMid(x: MidInput): number | null {
  if (!x.socketUp) return null;
  if (x.held) {
    const live = x.heardAt !== null && x.now >= x.heardAt && x.now - x.heardAt <= TOP_QUIET_MS;
    return live && positive(x.bid) && positive(x.ask) && x.ask > x.bid ? (x.bid + x.ask) / 2 : null;
  }
  return positive(x.dataMid) ? x.dataMid : null;
}

export type MarkInput = Readonly<{ socketUp: boolean; coin: string; followed: string; dataMark: number | null }>;

/** The mark a trigger fires on, while the page hears it live; null — not heard live here. */
export function liveMark(x: MarkInput): number | null {
  if (!x.socketUp || x.coin !== x.followed) return null;
  return positive(x.dataMark) ? x.dataMark : null;
}
