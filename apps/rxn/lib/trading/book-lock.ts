/**
 * One close-on-book at a time on a market, within this page. A close refused at the market for its oracle goes
 * again as a reduce-only limit on the book, replacing the one left there before: it reads the book and the orders, takes
 * the old one off and sends the new one. Two such moves on one market at once — Close pressed twice, Close beside the
 * autopilot's «Stop all and close», Close beside «Panic» — would both read the same old limit and both send a new one.
 * This lock makes them take turns: the second reads what the first left.
 *
 * It holds within this page only. Another tab or window has its own: there each move reads the account's orders again
 * right before its limit goes (`engine/book-close.ts`, `bookAlready`), which narrows that window but cannot close it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

const tails = new Map<string, Promise<void>>();

/**
 * How long a move holds its markets at most: a close is a way out, and a read or a signature inside it that never ends
 * must not hold the next Close on the market forever. Its reads give up after 10 s and its sends after 20 s
 * (`lib/trading/venue.ts`), so a move that lives is done well before; past this the next one goes, and still reads the
 * orders right before its limit goes (`bookAlready`) — as one from another tab would.
 */
export const BOOK_LOCK_MS = 30_000;

/**
 * Runs `move` once every earlier move holding any of these markets is done — or has held them `holdMs` — holding them all
 * until it ends, or for `holdMs` from its start at most. All markets are taken in one synchronous step, so two moves never wait on each
 * other.
 */
export async function withBookLock<T>(markets: readonly string[], move: () => Promise<T>, holdMs: number = BOOK_LOCK_MS): Promise<T> {
  const keys = [...new Set(markets)];
  const before = keys.map((key) => tails.get(key) ?? Promise.resolve());
  let release: () => void = () => {};
  const mine = new Promise<void>((resolve) => {
    release = resolve;
  });
  for (const key of keys) tails.set(key, mine);
  const off = () => {
    release();
    for (const key of keys) if (tails.get(key) === mine) tails.delete(key);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    /* Each move before it holds no longer than `holdMs` from its own start: this wait ends too. */
    await Promise.all(before);
    /* Held no longer than `holdMs` from its start, whether the move ends or not: the lock lets go of a move that hangs. */
    timer = setTimeout(off, holdMs);
    return await move();
  } finally {
    clearTimeout(timer);
    off();
  }
}

/** Whether a move holds this market now — for tests. */
export function bookLocked(market: string): boolean {
  return tails.has(market);
}
