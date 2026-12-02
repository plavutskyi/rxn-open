/**
 * The phone's position strip and its tab, what is pure of them: how many positions Demo's account holds, what
 * an account has open — Demo's or the live one's — for the tab to open raised, how long Demo's strip waits on
 * its paper close, and whether Demo turned that close away. Tested by `tests/phone-strip.test.mjs`. Relative imports
 * only.
 */

import type { LedgerEntry } from '../../lib/practice/ledger.ts';
import type { PaperState } from '../../lib/practice/types.ts';

/** How long Demo's Close waits on its paper fill before it can be tapped again: the fill comes in a moment (practice's latency). */
export const PAPER_CLOSE_MS = 3_000;

/** How long the words of Demo's close that went stay for a screen reader, as Live's do. */
export const PAPER_SAID_MS = 6_000;

/** Demo's account as practice keeps it: each market's paper book, and a replay's own account while one runs. */
export type PracticeBooks = Readonly<{ books: Readonly<Record<string, PaperState>>; replay: unknown; replayState: PaperState | null }>;

/** Demo's account as its own tabs count it: the replay's alone while one runs and is drawn, every market's book otherwise. */
const practiceStates = ({ books, replay, replayState }: PracticeBooks): readonly PaperState[] => (replay && replayState ? [replayState] : Object.values(books));

/**
 * How many positions Demo holds on every market — the replay's own account while a replay runs — as Demo's account counts
 * them on its Positions tab (`../practice/PracticeAccount.tsx`).
 */
export function practiceHeld({ books, replay, replayState }: PracticeBooks): number {
  return practiceStates({ books, replay, replayState }).filter((st) => st.position).length;
}

/**
 * Everything Demo has open on every market — its positions and its paper orders, as its account counts them on its
 * Positions and Orders tabs: what the phone's positions' tab weighs when it decides to open raised (`openCount`).
 */
export function practiceOpen(books: PracticeBooks): number {
  return practiceStates(books).reduce((n, st) => n + (st.position ? 1 : 0) + st.lines.length, 0);
}

/**
 * Everything the live account has open on every market, as the phone's positions' tab holds it: its positions,
 * its resting orders and its running TWAPs — the tab shows all three, so an account with orders or a TWAP and no position
 * has something to show raised, not one line under the chart. Null while nothing open is known and something is still
 * unread: the account itself, or its orders (a read of them that failed is tried again on the next tick). TWAPs not read
 * count as none: they are read only at the start and after a trade, and a missing read must not raise the panel for good.
 */
export function openCount({ positions, orders, twaps }: Readonly<{ positions: number | null; orders: number | null; twaps: number | null }>): number | null {
  if (positions === null) return null;
  const known = positions + (orders ?? 0) + (twaps ?? 0);
  return orders === null && known === 0 ? null : known;
}

/** The tab of the account's own tabs the phone's positions open on: positions, resting orders or running TWAPs. */
export type FirstTab = 'positions' | 'orders' | 'twap';

/**
 * The tab the live account's positions open on: its positions where it holds any; else its orders, else its
 * running TWAPs, where there are some — an account with an order and no position opens on the order, not on «No open
 * positions» with «Orders 1» beside it. Not known yet, or nothing open: its positions, as always.
 */
export function openFirst({ positions, orders, twaps }: Readonly<{ positions: number | null; orders: number | null; twaps: number | null }>): FirstTab {
  if (!positions && orders) return 'orders';
  if (!positions && twaps) return 'twap';
  return 'positions';
}

/** The tab Demo's account opens on: its positions where it holds any, else its paper orders where there are some. */
export function practiceFirst(books: PracticeBooks): Exclude<FirstTab, 'twap'> {
  const states = practiceStates(books);
  return !states.some((st) => st.position) && states.some((st) => st.lines.length > 0) ? 'orders' : 'positions';
}

/**
 * How many of Demo's orders on a market its account turned away at their price, as its journal keeps them: one more than
 * when its strip's close was sent — that close did not go, and the strip stops waiting on it.
 */
export function paperRejections(ledger: readonly Pick<LedgerEntry, 'coin' | 'what'>[], coin: string): number {
  let rejected = 0;
  for (const entry of ledger) if (entry.coin === coin && entry.what === 'rejected') rejected += 1;
  return rejected;
}
