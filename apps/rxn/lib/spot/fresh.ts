/**
 * Whether the spot ticket may count and send from the pair's book now. The ticket prices a market order by walking the
 * book and opens a limit beside it; a book that is missing, or one the venue has stopped speaking of (the socket went
 * down, or said nothing of the book for longer than it ever stays quiet), is no ground for either — the ticket says why
 * and sends nothing until the book is live again. The engine checks the same once more before signing: the order
 * carries how long ago the book was last heard (`priceAgeMs`), and past `BOOK_QUIET_MS` it is stopped as STALE.
 *
 * Freshness is the socket's last word, not the page's reads. Hyperliquid's socket sends a market's whole book every few
 * seconds even when nothing in it changed (about every 8 s on a quiet market, up to about 12 s on spot) and its top
 * whenever it moves; so a book the socket keeps speaking of is the venue's book of now, whatever the page's reads over
 * the info API do. Those reads keep a ladder's kept levels drawn as they are (`BookView` `age`) and fall behind on a
 * busy page by design (one ceiling a minute for every book on it): a ticket that waited on them would go dark on live
 * data.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/**
 * How long the venue may say nothing of a book before the ticket stops counting from it: two of the socket's whole
 * books missed in a row at its slowest, with a second to spare.
 */
export const BOOK_QUIET_MS = 25_000;

/** The parts of a drawn book the check reads (`lib/book/feed.ts` `BookView`). */
export type BookSeen = Readonly<{
  book: Readonly<{ bids: readonly Readonly<{ price: number; size: number }>[]; asks: readonly Readonly<{ price: number; size: number }>[] }>;
  down: boolean;
  /** When the venue last spoke of the book; null — never yet. */
  heardAt?: number | null;
}>;

export type BookHeld = 'NO_BOOK' | 'STALE';

export type BookFresh = Readonly<{
  /** The levels the ticket counts from; null whenever it may not count from any. */
  book: BookSeen['book'] | null;
  /** The best prices of that book. */
  top: Readonly<{ bid: number | null; ask: number | null }>;
  /** Why nothing may be sent now; null — the book is live. */
  held: BookHeld | null;
  /** How long ago the venue last spoke of the book, for the engine's own check; null — there is no book. */
  ageMs: number | null;
  /** When the book turns stale with nothing more heard (the moment to look again); null — it is not live now. */
  staleAt: number | null;
}>;

const NONE = { bid: null, ask: null } as const;

/** The book as the ticket may use it at `now`: live, or held and why. */
export function bookFresh(view: BookSeen | null, now: number): BookFresh {
  if (!view) return { book: null, top: NONE, held: 'NO_BOOK', ageMs: null, staleAt: null };
  const heardAt = typeof view.heardAt === 'number' && Number.isFinite(view.heardAt) ? view.heardAt : null;
  const ageMs = heardAt === null ? BOOK_QUIET_MS + 1 : Math.max(0, now - heardAt);
  if (view.down || ageMs > BOOK_QUIET_MS) return { book: null, top: NONE, held: 'STALE', ageMs, staleAt: null };
  const bid = view.book.bids.find((l) => l.price > 0 && l.size > 0)?.price ?? null;
  const ask = view.book.asks.find((l) => l.price > 0 && l.size > 0)?.price ?? null;
  if (bid === null && ask === null) return { book: null, top: NONE, held: 'NO_BOOK', ageMs, staleAt: null };
  return { book: view.book, top: { bid, ask }, held: null, ageMs, staleAt: (heardAt as number) + BOOK_QUIET_MS + 1 };
}

/**
 * What an order takes with it at the moment it is sent — after a confirmation window too, the book of that moment, never
 * the one on screen when the button was pressed: the levels when live (none otherwise, and the order does not go) and
 * how long ago they were heard.
 */
export function bookAtSend(view: BookSeen | null, now: number): Readonly<{ book: BookFresh['book']; priceAgeMs: number | null; held: BookHeld | null }> {
  const fresh = bookFresh(view, now);
  return { book: fresh.book, priceAgeMs: fresh.ageMs, held: fresh.held };
}

/**
 * What a ticket that may leave the book to the trade tools (the terminal's spot tickets) sends with: the page's book
 * while the venue keeps speaking of it, or — none held, the socket down or quiet — no book at all, and the trade tools
 * read the venue's book of now at the press (`placeSpot`; a read that fails refuses the order as NO_BOOK). Never levels
 * the venue stopped confirming.
 */
export function bookOrRead(view: BookSeen | null, now: number): Readonly<{ book?: NonNullable<BookFresh['book']>; priceAgeMs: number | null }> {
  const fresh = bookFresh(view, now);
  return fresh.book ? { book: fresh.book, priceAgeMs: fresh.ageMs } : { priceAgeMs: null };
}
