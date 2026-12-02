/**
 * What moves a Demo run of the ladder while the page is open: a look at the book every five seconds (`stepLadder`), the
 * result once the market has closed (`settleLadder`). It holds what it needs only while it needs it:
 *
 * - **Running** — each side's book is held, and the run is written to this browser when something happened to it, or
 *   every half a minute so the time of the last look is never far behind.
 * - **Stopped by the person** — nothing rests, so no book is held and nothing is written until the close.
 * - **Closed** — the books are let go; the underlying's price at the close is asked for, and with the result the loop
 *   ends: its timer, its books and the browser's lock all go.
 *
 * - **A book's age, at every look** — a book older than `LADDER_BOOK_AGE_MS` is not the market now: a socket that went
 *   quiet while the timers ran, a machine that slept a minute or two, a page frozen in the background (a book comes
 *   about every 8 s on outcome markets, changed or not — measured live, `LADDER_BOOK_AGE_MS`). Its age is the
 *   venue's time read through this page's own lag to the venue (the least of the last books' «came minus stamped»), so a
 *   clock minutes off does not make a fresh book old; a book with no time of its own is as old as the moment it came.
 *   A stale book is no look: the run waits, and the next fresh book says what the orders bought meanwhile.
 * - **Waking up** — two looks further apart than `LADDER_AWAY_MS`: the books are let go and held again, for a fresh
 *   snapshot. A book given back on holding again — kept from before the sleep — is told by its order of coming, not by
 *   the clock: a book with no time of its own counts only if it came after that.
 *
 * One tab moves the run (a Web Lock where the browser has one); another tab of this browser shows what that one writes.
 *
 * Everything it touches is handed in, so it runs under `node --test` with a clock, a book and a lock of the test's own.
 * Relative imports only.
 */

import { LADDER, type LadderBook } from '../../engine/bots/ladder.ts';
import { LADDER_AWAY_MS, LADDER_BOOK_AGE_MS, settleLadder, stepLadder, type LadderRecord } from './ladder.ts';

/** How many of the last books' lags say this page's lag to the venue: about a minute of books, two sides. */
const LAGS = 24;
/**
 * The clock jumped forward: this many books in a row came later than the least lag by over `JUMP_MS`, all within
 * `JUMP_SPREAD_MS` of each other. A socket that froze and caught up brings old books a book's time apart (≈ 5.4 s), not
 * together; a clock set forward brings every new book later by the same jump. Then the lag is the new one, at once — not
 * a minute of fresh books taken for old.
 */
const JUMP_RUN = 4;
const JUMP_MS = 5_000;
const JUMP_SPREAD_MS = 1_500;

/** A run nothing happened to is still written this often: the last look kept in this browser is never older. */
export const LADDER_KEEP_MS = 30_000;
export const LADDER_LOCK = 'rxn-predictions-ladder';

export type LadderLocks = Readonly<{ request(name: string, hold: () => Promise<void> | undefined): Promise<unknown> }>;

export type LadderLoopDeps = Readonly<{
  get(): LadderRecord;
  /** The record as the page holds it; `keep` — written to this browser too. */
  put(record: LadderRecord, keep: boolean): void;
  /** One side's book for as long as it is held: the listener gets each book read, with the venue's time of it where it has one; the answer lets it go. */
  holdBook(coin: string, listener: (book: LadderBook & Readonly<{ time?: number }>) => void): () => void;
  /** The underlying's price at the close, or null where it could not be read. */
  closePrice(coin: string, closesAt: number): Promise<number | null>;
  now(): number;
  /** A timer: `fn` every `ms`; the answer clears it. */
  every(ms: number, fn: () => void): () => void;
  /** The browser's locks, where it has them. */
  locks(): LadderLocks | undefined;
}>;

/** One run's loop: started at once, ended by the answer or by itself once the run has its result — `onEnd` either way, once. */
function run(deps: LadderLoopDeps, onEnd: () => void): () => void {
  /* Each side's last book: the venue's time of it (null where it gives none), the moment it came, and its place in the order of coming. */
  type Seen = Readonly<{ book: LadderBook; time: number | null; came: number; order: number }>;
  const books: { yes: Seen | null; no: Seen | null } = { yes: null, no: null };
  let order = 0;
  /* Books that came up to this place — given back on holding again after a wake — are from before it. */
  let wokeOrder = 0;
  let rehold = false;
  const lags: number[] = [];
  const seen = (book: LadderBook & Readonly<{ time?: number }>): Seen => {
    const came = deps.now();
    const time = typeof book.time === 'number' && Number.isFinite(book.time) && book.time > 0 ? book.time : null;
    if (time !== null) {
      lags.push(came - time);
      if (lags.length > LAGS) lags.shift();
      if (lags.length > JUMP_RUN) {
        const recent = lags.slice(-JUMP_RUN);
        const least = Math.min(...recent);
        if (least > Math.min(...lags.slice(0, -JUMP_RUN)) + JUMP_MS && Math.max(...recent) - least <= JUMP_SPREAD_MS) lags.splice(0, lags.length - JUMP_RUN);
      }
    }
    order += 1;
    return { book, time, came, order };
  };
  let lastTick: number | null = null;
  const fresh = (side: 'yes' | 'no', now: number): LadderBook | null => {
    const b = books[side];
    if (!b) return null;
    if (b.time !== null) return now - b.time - Math.min(...lags) <= LADDER_BOOK_AGE_MS ? b.book : null;
    return b.order > wokeOrder && now - b.came <= LADDER_BOOK_AGE_MS ? b.book : null;
  };
  let held: (() => void)[] = [];
  let over = false;
  let asking = false;
  let keptAt = Number.NEGATIVE_INFINITY;
  let clear: () => void = () => undefined;
  const letGo = () => {
    for (const release of held) release();
    held = [];
    books.yes = null;
    books.no = null;
  };
  const end = () => {
    if (over) return;
    over = true;
    clear();
    letGo();
    onEnd();
  };
  const tick = async () => {
    if (over) return;
    const record = deps.get();
    const now = deps.now();
    const active = record.run;
    if (!active || active.ended) return end();
    /* Woken: the books held through the sleep are let go and held again, for a fresh snapshot. */
    if (lastTick !== null && now - lastTick > LADDER_AWAY_MS) {
      letGo();
      rehold = true;
    }
    lastTick = now;
    if (now < active.closesAt) {
      /* Stopped: nothing rests — no book is read and nothing is written until the close. */
      if (active.stopped) return letGo();
      if (held.length === 0) {
        held = [deps.holdBook(active.yes.coin, (book) => (books.yes = seen(book))), deps.holdBook(active.no.coin, (book) => (books.no = seen(book)))];
        /* What came while holding again was kept from before the wake. */
        if (rehold) wokeOrder = order;
        rehold = false;
      }
      const next = stepLadder(active, { yes: fresh('yes', now), no: fresh('no', now) }, now);
      /* No book read: the look did not happen. */
      if (next === active) return;
      const moved = next.placed !== active.placed || next.cancelled !== active.cancelled || next.fills.length !== active.fills.length || next.away !== active.away || next.oneSided !== active.oneSided;
      const keep = moved || now - keptAt >= LADDER_KEEP_MS;
      if (keep) keptAt = now;
      return deps.put({ ...record, run: next }, keep);
    }
    /* Closed: the result is read off the underlying's minute at the close — asked a few times, then left unsaid. */
    letGo();
    if (asking) return;
    asking = true;
    const price = await deps.closePrice(active.underlying, active.closesAt);
    asking = false;
    const latest = deps.get();
    if (over || !latest.run || latest.run.ended) return end();
    const settled = settleLadder(latest.run, price, deps.now());
    deps.put({ ...latest, run: settled }, true);
    if (settled.ended) end();
  };
  clear = deps.every(LADDER.requoteMs, () => void tick());
  void tick();
  return end;
}

/**
 * The page's loop for the run on: `ensure` starts it where a run is on and none moves it yet — under the browser's lock
 * where it has one, so two tabs never move one run; `stop` ends it and lets the lock go.
 */
export function ladderLoop(deps: LadderLoopDeps): Readonly<{ ensure(): void; stop(): void }> {
  let loop: { stop: () => void } | null = null;
  function ensure(): void {
    const active = deps.get().run;
    if (loop || !active || active.ended) return;
    const locks = deps.locks();
    let end: (() => void) | null = null;
    let over = false;
    const mine = {
      stop: () => {
        over = true;
        end?.();
      },
    };
    loop = mine;
    if (!locks) {
      end = run(deps, () => {
        if (loop === mine) loop = null;
      });
      return;
    }
    void locks
      .request(LADDER_LOCK, () => {
        if (over) return undefined;
        /* The lock is held for as long as the loop runs: ended by the page or by itself, it frees the lock with it. */
        return new Promise<void>((free) => {
          end = run(deps, free);
        });
      })
      .then(() => {
        if (loop === mine) loop = null;
        /* Ended by itself, and a new run was started while it was letting go. Ended by the page, it stays ended. */
        if (!over) ensure();
      })
      .catch(() => {
        if (loop === mine) loop = null;
      });
  }
  return {
    ensure,
    stop: () => {
      const mine = loop;
      loop = null;
      mine?.stop();
    },
  };
}
