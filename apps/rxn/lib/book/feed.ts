import type { ChartSocket } from '../chart/socket.ts';
import { DOM_DEPTH_READS_A_MINUTE } from '../../engine/dom.ts';
import { ageOf, BOOK_DEPTH, fitsGrouping, GONE_AFTER_MS, groupingWire, groupStep, isShort, ladderOf, markOld, OLD_AFTER_MS, parseBbo, parseBook, passedWith, shownBook, topAgrees, withBbo, type Bbo, type Book, type BookAge, type GroupingId, type Ladder, type Passed } from './book.ts';

/**
 * A market's live book from the page's one socket: the whole book at a grouping (`l2Book`) and the best bid and ask of
 * every block (`bbo`) laid over it. Asked only once the venue has named the market — Hyperliquid closes the whole
 * socket on the book of a coin it does not list. Held and let go like the chart's asks; a book let go stays heard a few
 * seconds, so a tab switched and back finds it at once. Read only.
 *
 * A book message does not say its grouping, and a coarse book's prices fall on every finer step too. So a new grouping
 * of a market, once asked, lets the market's idle groupings go at once, and while a coarser grouping is asked and for
 * a few seconds after, a finer one takes no message that fits the coarser step — the coarse one's, or still on its way.
 */

/**
 * A market's book as a block reads it: the whole book with the newer top laid over it (`book` — what is known, the book an
 * order is priced on: `withBbo`), the same as a ladder draws it (`shown` — every level the tops have not passed kept:
 * `shownBook`), and of the whole book as the venue sent it — its own time (`depthAt`) and whether a side of it reached
 * the venue's twenty levels (`cut`: the book goes on past them; the top laid over it may have taken a level or two off a
 * side since). `age` — how long the levels `shown` keeps past a moved top have stood without a newer whole book
 * (`ageOf`), and `down` — whether the socket went down since the whole book: then nothing of it is known now, the top
 * neither. `heardAt` — when the venue last spoke of this book: the socket's whole book (sent every few seconds even when
 * nothing in it changed), the market's top (sent whenever it moves), or a read's answer while the socket is up. A
 * ticket judges whether it may count from the book by it (`lib/spot/fresh.ts`), not by `age`, which is about how a
 * ladder draws the levels kept past a moved top and turns old whenever the page's reads fall behind.
 */
export type BookView = Readonly<{
  coin: string;
  grouping: GroupingId;
  szDecimals: number;
  book: Book;
  shown: Book;
  top: Bbo | null;
  depthAt: number;
  cut: boolean;
  age: BookAge;
  down: boolean;
  /** Where the whole book came from: the socket (at once) or a read over the info API (already seconds old). */
  depthBy?: 'socket' | 'read';
  /** Whether the top the stream sent last still stands: it is newer than the whole book, or the newer book has its best prices (`topAgrees`). */
  topStands?: boolean;
  /** When the socket last heard anything at all, on the page's clock; null — nothing yet. */
  heardAt: number | null;
}>;

export type BookDeps = Readonly<{
  socket: ChartSocket;
  /** The market a coin names, or null when the venue does not list it. */
  market: (coin: string) => Promise<Readonly<{ szDecimals: number }> | null>;
  /**
   * The whole book read once over the info API (`l2Book`), as the socket sends it — the socket's whole book comes only
   * every few seconds. A book on screen in a ladder (`shown`) is read once its top has moved off the whole book
   * (`Book.partial`); a book held only by a ticket or a bot, once a side is short for an order (`isShort`).
   */
  snapshot?: (coin: string, grouping: GroupingId) => Promise<unknown>;
  /** Whether a market's book at a grouping is drawn in a ladder now; `bookShown` without it (`showBook`). */
  shown?: (coin: string, grouping: GroupingId) => boolean;
  /**
   * Whether a market's book may be read over the info API at all; every market's without it. The page keeps those reads
   * for the market every block follows: a market pinned to the Scalp desk only to look at follows the socket.
   */
  reads?: (coin: string) => boolean;
  /**
   * Whether a market's book at a grouping follows the socket alone: never read over the info API, not at a desk's pace
   * either; none does without it. A grouping held only for the big orders on a chart — while nothing else holds
   * it and no ladder draws it — takes none of the weight a ticket, a ladder or a bot reads its book with.
   */
  socketOnly?: (coin: string, grouping: GroupingId) => boolean;
  /**
   * How often a market's book drawn on the desk of trading ladders is read over the info API, ms, whatever its top — the
   * socket brings a whole book only every twelve seconds or so, and between them the depth would stand still; null — not
   * paced. Paced reads keep a ceiling of their own (`PACED_READS_A_MINUTE`), stop while the tab is hidden, and are read
   * for a market otherwise held quiet (`reads`).
   */
  pace?: (coin: string) => number | null;
  /**
   * Whether the page is out of sight (`document.hidden`), and a hook for its coming back: a hidden tab reads no whole book
   * at all — the socket's own, every few seconds, is all it takes — and a tab come back reads every ladder's book at once,
   * then at its usual pace. The document's own without them; never hidden where there is no document.
   */
  hidden?: () => boolean;
  onVisible?: (run: () => void) => () => void;
  /**
   * Draws a ladder of a market's book again with nothing new in it: its kept levels turned old or gone, or the socket went
   * down. The ladders that draw it (`showBook`) without it. A holder's listener hears only what is new — a ticket takes
   * the moment a view comes for the moment its top was heard.
   */
  redraw?: (coin: string, grouping: GroupingId) => void;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}>;

type Listener = (view: BookView) => void;

type Entry = {
  key: string;
  coin: string;
  grouping: GroupingId;
  szDecimals: number | null;
  book: Book | null;
  /** Where the whole book held came from. */
  bookBy: 'socket' | 'read';
  top: Bbo | null;
  listeners: Set<Listener>;
  releases: (() => void)[];
  asking: boolean;
  linger: unknown;
  /** When the last read of the whole book over the info API ended, whether a read is still on its way, and how many failed in a row. */
  readAt: number;
  reading: boolean;
  failures: number;
  /** The read tried again once its wait is over, with no message to start it (a thin market's top stands still), and when. */
  retry: unknown;
  retryAt: number;
  /** How far the tops have taken each side since the whole book (`shownBook`). */
  passed: Passed | null;
  /** Since when the levels drawn stand unconfirmed — a top moved off the whole book, or the socket went down — or null. */
  since: number | null;
  down: boolean;
  /** When the venue last spoke of this book (`BookView` `heardAt`), or null before it has. */
  heardAt: number | null;
  /** The moments the levels kept turn old and gone: the ladder is drawn again then, with no message. */
  ageTimers: unknown[];
};

/** A market the venue's list did not answer for is asked again after this long. */
const MARKET_RETRY_MS = 5_000;
/** A book stays heard this long after the last holder lets go: its messages may come so long, and `IN_FLIGHT_MS` more. */
export const LINGER_MS = 8_000;
/**
 * A book's whole book is read over the info API again no sooner than this after the last read ended. Counted from the
 * answer, not from the ask: the page's reader keeps a book's answer a second (`FRESH_MS`, `lib/market/info.ts`), so a
 * read a second after the last ask would be given that same answer back, and the book would be read only every other
 * second. A read that failed (a timeout, the venue's pause after too many reads) doubles the wait, up to
 * `READ_BACKOFF_MOST_MS`, till one answers.
 */
export const READ_EVERY_MS = 1_000;
export const READ_BACKOFF_MOST_MS = 16_000;

/**
 * `l2Book` weighs 2 of the venue's 1,200 a minute an address; the page's reader lets a book's read go up to its ceiling
 * (`CEILING`, 1,150, `lib/market/info.ts`) — shared with the account, the candles and the lists of every tab. So the
 * whole page's book reads stay under one ceiling of their own, however many books are held: a ladder on screen reads at
 * its own pace (a second from the last answer: 60 a minute), and every book held behind it — a ticket's, a grid's, a
 * chase's, the autopilot's, Practice's — together no more than `BEHIND_READS_A_MINUTE`, inside the page's
 * `PAGE_READS_A_MINUTE` (weight 160 at the most).
 */
export const READ_WEIGHT = 2;
export const PAGE_READS_A_MINUTE = 80;
export const BEHIND_READS_A_MINUTE = 20;
const MINUTE_MS = 60_000;
/**
 * The paced books' own ceiling (`BookDeps.pace`): the desk of ladders' depth together, the one under the pointer once a
 * second and the rest sharing the minute (`domDepthPaces`, `engine/dom.ts`) — weight 240 at the most, with the page's
 * other book reads under their own 160.
 */
export const PACED_READS_A_MINUTE = DOM_DEPTH_READS_A_MINUTE;
/**
 * The books behind the ladder read one at a time, this far apart, in turn — the first to wait is read first: so the
 * minute's reads behind spread over the minute, and six short books do not take them all in a few seconds.
 */
export const BEHIND_EVERY_MS = MINUTE_MS / BEHIND_READS_A_MINUTE;

/** Books drawn in a ladder now, and how many ladders draw each (`showBook`). */
const onScreen = new Map<string, number>();
/** How each ladder on screen — and each ticket behind one (`hearBook`) — is drawn again with nothing new. */
const redraws = new Map<string, Set<() => void>>();

/** Adds a way to draw a book again with nothing new; returns its removal. */
function addRedraw(key: string, redraw: () => void): () => void {
  let set = redraws.get(key);
  if (!set) redraws.set(key, (set = new Set()));
  set.add(redraw);
  return () => {
    const now = redraws.get(key);
    now?.delete(redraw);
    if (now && !now.size) redraws.delete(key);
  };
}

/**
 * A market's book at a grouping drawn in a ladder now: while held, the page reads it as soon as its top moves off the
 * whole book, so the ladder's both sides stay full and true; `redraw`, when given, is how the ladder is drawn again when
 * its kept levels turn old or the socket goes down — moments no holder's listener hears. Returns the release.
 */
export function showBook(coin: string, grouping: GroupingId, redraw?: () => void): () => void {
  const key = `${coin}|${grouping}`;
  onScreen.set(key, (onScreen.get(key) ?? 0) + 1);
  const unheard = redraw ? addRedraw(key, redraw) : null;
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    const left = (onScreen.get(key) ?? 1) - 1;
    if (left > 0) onScreen.set(key, left);
    else onScreen.delete(key);
    unheard?.();
  };
}

/**
 * A book a ticket counts from, told the moments a ladder is drawn again with nothing new — the socket went down, its
 * kept levels turned old — without counting as a ladder on screen: it is read over the info API only as a book behind
 * one (a side short for an order), so a ticket beside a ladder at another step never doubles the page's reads.
 * Returns the release.
 */
export function hearBook(coin: string, grouping: GroupingId, redraw: () => void): () => void {
  const unheard = addRedraw(`${coin}|${grouping}`, redraw);
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    unheard();
  };
}

/** Draws again every ladder on screen of a market's book at a grouping (`showBook`'s `redraw`), and every ticket that hears it. */
export function redrawShown(coin: string, grouping: GroupingId): void {
  for (const redraw of [...(redraws.get(`${coin}|${grouping}`) ?? [])]) redraw();
}

const documentHidden = (): boolean => typeof document !== 'undefined' && document.hidden === true;
function onDocumentVisible(run: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const on = () => {
    if (!document.hidden) run();
  };
  document.addEventListener('visibilitychange', on);
  return () => document.removeEventListener('visibilitychange', on);
}

/** Whether a market's book at a grouping is drawn in a ladder now. */
export const bookShown = (coin: string, grouping: GroupingId): boolean => (onScreen.get(`${coin}|${grouping}`) ?? 0) > 0;
/** How long a grouping let go may still have messages on their way. */
export const IN_FLIGHT_MS = 3_000;

export class BookFeed {
  private readonly deps: BookDeps;
  private readonly entries = new Map<string, Entry>();
  /** Each market's groupings that are asked now (`Infinity`) or were let go, till when their messages may still come. */
  private readonly asked = new Map<string, Map<GroupingId, number>>();
  /** Each market's newest top: the socket sends it only when it moves, and every grouping of the market shares it. */
  private readonly tops = new Map<string, Bbo>();
  /** The page's reads of whole books this last minute: when each was asked, and whether for a ladder on screen. */
  private readonly reads: { at: number; shown: boolean; paced?: boolean }[] = [];
  /** The books behind the ladder waiting for their turn to read, first come first read, and the moment the next turn opens. */
  private readonly queue: Entry[] = [];
  private queueTimer: unknown = null;
  private readonly shown: (coin: string, grouping: GroupingId) => boolean;
  private readonly hidden: () => boolean;
  private readonly redraw: (coin: string, grouping: GroupingId) => void;
  private readonly now: () => number;
  private readonly set: (run: () => void, ms: number) => unknown;
  private readonly clear: (timer: unknown) => void;

  constructor(deps: BookDeps) {
    this.deps = deps;
    this.now = deps.now ?? Date.now;
    this.set = deps.setTimer ?? ((run, ms) => setTimeout(run, ms));
    this.clear = deps.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
    this.shown = deps.shown ?? bookShown;
    this.hidden = deps.hidden ?? documentHidden;
    this.redraw = deps.redraw ?? redrawShown;
    // The socket down: nothing held is known now, the top neither — every book's levels age from this moment. Nothing new
    // came, so no holder hears of it: only the ladders are drawn again.
    deps.socket.onState((state) => {
      if (state !== 'down') return;
      for (const entry of [...this.entries.values()]) {
        if (!entry.book || entry.down) continue;
        entry.down = true;
        this.keep(entry, this.now());
        this.redraw(entry.coin, entry.grouping);
      }
    });
    // The tab back in sight: every ladder's book is read at once — the tab read nothing while hidden — then as usual.
    (deps.onVisible ?? onDocumentVisible)(() => {
      for (const entry of [...this.entries.values()]) this.tryRead(entry, true);
      this.armQueue();
    });
  }

  /** How many whole books the page asked over the info API this last minute: on screen, and behind. */
  readsThisMinute(): Readonly<{ shown: number; behind: number; paced: number }> {
    this.trimReads();
    const paced = this.reads.filter((r) => r.paced).length;
    const shown = this.reads.filter((r) => r.shown && !r.paced).length;
    return { shown, behind: this.reads.length - shown - paced, paced };
  }

  /** A market's pace changed (`BookDeps.pace`): its books are tried at once against the new one. */
  repace(coin: string): void {
    for (const entry of [...this.entries.values()]) if (entry.coin === coin) this.tryRead(entry);
  }

  /** The pace of a book on the desk of ladders while the tab is in sight; null — none. */
  private pacedNow(entry: Entry): number | null {
    const pace = this.deps.pace?.(entry.coin) ?? null;
    return pace !== null && pace > 0 && !this.hidden() ? pace : null;
  }

  private trimReads(): void {
    const since = this.now() - MINUTE_MS;
    while (this.reads.length && this.reads[0]!.at <= since) this.reads.shift();
  }

  /**
   * A market's book at a grouping as the page holds it now (held, or lingering after its last holder), or null — asking
   * for nothing: no subscription starts for a look (an order a click on the book sends).
   */
  peek(coin: string, grouping: GroupingId): BookView | null {
    const entry = this.entries.get(`${coin}|${grouping}`);
    return entry ? this.viewOf(entry) : null;
  }

  /** Hears a market's book at a grouping: the last one at once when there is one, then every change. */
  hold(coin: string, grouping: GroupingId, listener: Listener): () => void {
    const key = `${coin}|${grouping}`;
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { key, coin, grouping, szDecimals: null, book: null, bookBy: 'socket', top: this.tops.get(coin) ?? null, listeners: new Set(), releases: [], asking: false, linger: null, readAt: -Infinity, reading: false, failures: 0, retry: null, retryAt: 0, passed: null, since: null, down: false, heardAt: null, ageTimers: [] };
      this.entries.set(key, entry);
    }
    if (entry.linger !== null) {
      this.clear(entry.linger);
      entry.linger = null;
    }
    if (!entry.releases.length && !entry.asking) this.ask(entry);
    else if (entry.releases.length) this.dropOthers(entry);
    entry.listeners.add(listener);
    const view = this.viewOf(entry);
    if (view) listener(view);
    const held = entry;
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      held.listeners.delete(listener);
      if (held.listeners.size) return;
      held.linger = this.set(() => {
        held.linger = null;
        if (!held.listeners.size && this.entries.get(held.key) === held) this.drop(held);
      }, LINGER_MS);
    };
  }

  /**
   * Lets a market's grouping no one holds any more go at once, its linger cut short: its asks are released now, and its
   * messages may still come `IN_FLIGHT_MS`. A grouping someone holds, or none held, is left as it is. For a coarser
   * grouping that would otherwise keep a finer one's messages from it while it lingers.
   */
  dropIdle(coin: string, grouping: GroupingId): void {
    const entry = this.entries.get(`${coin}|${grouping}`);
    if (entry && !entry.listeners.size) this.drop(entry);
  }

  /**
   * The market's other groupings no one holds any more go at once, once this one is asked — one grouping of a market is
   * asked at a time, and the market's top, shared by them, is never let go between the two.
   */
  private dropOthers(entry: Entry): void {
    for (const other of [...this.entries.values()]) if (other.coin === entry.coin && other.key !== entry.key && !other.listeners.size) this.drop(other);
  }

  /** Lets a grouping go: its asks are released, and its messages may still come for a moment. */
  private drop(entry: Entry): void {
    if (entry.linger !== null) this.clear(entry.linger);
    entry.linger = null;
    this.unkeep(entry);
    this.unretry(entry);
    const queued = this.queue.indexOf(entry);
    if (queued >= 0) this.queue.splice(queued, 1);
    if (entry.releases.length) this.asked.get(entry.coin)?.set(entry.grouping, this.now() + IN_FLIGHT_MS);
    for (const release of entry.releases.splice(0)) release();
    this.entries.delete(entry.key);
    // The top is the market's while any grouping of it is heard; with none, it is old news. Markers past their moment go.
    if (![...this.entries.values()].some((other) => other.coin === entry.coin)) this.tops.delete(entry.coin);
    const groupings = this.asked.get(entry.coin);
    for (const [grouping, until] of groupings ?? []) if (until <= this.now()) groupings?.delete(grouping);
    if (groupings && !groupings.size) this.asked.delete(entry.coin);
  }

  /** Whether a book that fits this entry's grouping is in fact a coarser grouping's of the same market, asked now or a moment ago. */
  private coarser(entry: Entry, book: Book): boolean {
    const sz = entry.szDecimals;
    const price = book.bids[0]?.price ?? book.asks[0]?.price;
    if (sz === null || price === undefined) return false;
    const own = groupStep(price, entry.grouping, sz);
    for (const [grouping, until] of this.asked.get(entry.coin) ?? []) {
      if (grouping === entry.grouping || until <= this.now()) continue;
      if (groupStep(price, grouping, sz) > own * (1 + 1e-9) && fitsGrouping(book, grouping, sz)) return true;
    }
    return false;
  }

  private ask(entry: Entry): void {
    entry.asking = true;
    this.deps
      .market(entry.coin)
      .then((m) => {
        entry.asking = false;
        if (this.entries.get(entry.key) !== entry || !m || entry.releases.length) return;
        entry.szDecimals = m.szDecimals;
        const { nSigFigs, mantissa } = groupingWire(entry.grouping);
        let groupings = this.asked.get(entry.coin);
        if (!groupings) this.asked.set(entry.coin, (groupings = new Map()));
        groupings.set(entry.grouping, Infinity);
        entry.releases.push(
          this.deps.socket.hold({ type: 'l2Book', coin: entry.coin, nSigFigs, mantissa }, (data) => {
            const book = parseBook(data);
            if (!book || book.coin !== entry.coin || entry.szDecimals === null) return;
            // A message of another grouping of the same market is not this one's.
            if (!fitsGrouping(book, entry.grouping, entry.szDecimals) || this.coarser(entry, book)) return;
            // A whole book older than the one held (a read over the info API came first) changes no level — but the
            // socket spoke of the book: it is heard, and its holders hear when.
            if (entry.book && book.time < entry.book.time) {
              entry.heardAt = this.now();
              if (!entry.down) this.emit(entry);
              return;
            }
            this.take(entry, book, true);
          }),
          this.deps.socket.hold({ type: 'bbo', coin: entry.coin }, (data) => {
            const top = parseBbo(data);
            if (!top || top.coin !== entry.coin) return;
            entry.top = top;
            this.tops.set(entry.coin, top);
            entry.heardAt = this.now();
            if (entry.book && top.time >= entry.book.time) entry.passed = passedWith(entry.passed, top);
            if (entry.book) this.emit(entry);
          }),
        );
        this.dropOthers(entry);
      })
      // The venue's list did not answer: asked again a little later, while someone still listens.
      .catch(() => {
        this.set(() => {
          entry.asking = false;
          if (this.entries.get(entry.key) === entry && entry.listeners.size && !entry.releases.length) this.ask(entry);
        }, MARKET_RETRY_MS);
      });
  }

  /**
   * A whole book taken: what the tops passed is forgotten, and nothing drawn is old. The socket's own says the socket is
   * up; a read's answer while it is down (asked before it went down) is the book of now, but no top follows it: it is
   * drawn from the answer, then ages from it — the socket still down.
   */
  private take(entry: Entry, book: Book, fromSocket: boolean): void {
    entry.book = book;
    entry.bookBy = fromSocket ? 'socket' : 'read';
    entry.passed = null;
    this.unkeep(entry);
    if (fromSocket) entry.down = false;
    if (fromSocket || !entry.down) entry.heardAt = this.now();
    else if (entry.down) this.keep(entry, this.now());
    this.emit(entry);
  }

  /** The levels drawn stand unconfirmed from `at`, unless from earlier: the ladder is drawn again as they turn old and gone. */
  private keep(entry: Entry, at: number): void {
    if (entry.since !== null && entry.since <= at) return;
    this.unkeep(entry);
    entry.since = at;
    const since = at;
    for (const after of [OLD_AFTER_MS, GONE_AFTER_MS])
      entry.ageTimers.push(
        this.set(() => {
          if (this.entries.get(entry.key) === entry && entry.since === since) this.redraw(entry.coin, entry.grouping);
        }, Math.max(0, since + after - this.now())),
      );
  }

  private unkeep(entry: Entry): void {
    for (const timer of entry.ageTimers.splice(0)) this.clear(timer);
    entry.since = null;
  }

  private viewOf(entry: Entry): BookView | null {
    if (!entry.book || entry.szDecimals === null) return null;
    const sz = entry.szDecimals;
    const step = (price: number) => groupStep(price, entry.grouping, sz);
    const grouped = entry.grouping !== 'full';
    const book = withBbo(entry.book, entry.top, step, grouped);
    const shown = shownBook(entry.book, entry.top, step, grouped, entry.passed);
    const depth = entry.book;
    return {
      coin: entry.coin,
      grouping: entry.grouping,
      szDecimals: sz,
      book,
      shown,
      top: entry.top,
      depthAt: depth.time,
      cut: depth.bids.length >= BOOK_DEPTH || depth.asks.length >= BOOK_DEPTH,
      age: ageOf(entry.since, this.now()),
      down: entry.down,
      depthBy: entry.bookBy,
      topStands: topAgrees(depth, entry.top, step, grouped),
      heardAt: entry.heardAt,
    };
  }

  private emit(entry: Entry): void {
    const view = this.viewOf(entry);
    if (!view) return;
    // A top that has moved off the whole book leaves the ladder's kept levels unconfirmed from now.
    if (view.book.partial && entry.since === null) this.keep(entry, this.now());
    for (const listener of entry.listeners) listener(view);
    this.tryRead(entry);
  }

  private isShown(entry: Entry): boolean {
    return this.shown(entry.coin, entry.grouping);
  }

  /**
   * Whether a book's ladder is on screen and the tab in sight. In a hidden tab no ladder is looked at: its book is read
   * as a book behind — only when a side is too short to price an order on, as it always was — so a bot that works in
   * the background keeps the depth it signs by.
   */
  private inSight(entry: Entry): boolean {
    return this.isShown(entry) && !this.hidden();
  }

  /**
   * Whether a book's whole book is to be read: someone holds it, the socket is up and the book may be
   * read; and — a ladder on screen, in a tab in sight — its top has moved off the whole book (taken a level, or stands past its best: a fresh
   * whole book is what keeps both its sides full and true), or — a book held only behind it (a ticket, a bot) — a side is
   * too short to price an order on. `now`: a ladder's book read whatever its top (the tab come back).
   */
  private wants(entry: Entry, now = false): boolean {
    if (!this.deps.snapshot || !entry.listeners.size || entry.reading || entry.down) return false;
    if (this.entries.get(entry.key) !== entry || !entry.releases.length) return false;
    // Before the desk's pace: a market's pace is the market's, and a grouping that follows the socket alone keeps out of it.
    if (this.deps.socketOnly?.(entry.coin, entry.grouping)) return false;
    if (this.pacedNow(entry) !== null) return this.viewOf(entry) !== null;
    if (this.deps.reads && !this.deps.reads(entry.coin)) return false;
    const view = this.viewOf(entry);
    if (!view) return false;
    if (this.inSight(entry)) return now || view.book.partial !== undefined;
    return isShort(view.book);
  }

  /** How long after the last answer a book is read again: a second, or twice as long for each read in a row that failed. */
  private waitOf(entry: Entry): number {
    const base = Math.max(READ_EVERY_MS, this.pacedNow(entry) ?? 0);
    return Math.min(base * 2 ** entry.failures, Math.max(READ_BACKOFF_MOST_MS, base));
  }

  /** When the paced books' minute has room for one more read: now, or when its oldest paced read leaves it. */
  private pacedOpensAt(): number {
    this.trimReads();
    const paced = this.reads.filter((r) => r.paced);
    return paced.length < PACED_READS_A_MINUTE ? this.now() : paced[paced.length - PACED_READS_A_MINUTE]!.at + MINUTE_MS;
  }

  /** When the page's minute has room for one more read: now, or when its oldest read there leaves it. */
  private pageOpensAt(): number {
    this.trimReads();
    const page = this.reads.filter((r) => !r.paced);
    return page.length < PAGE_READS_A_MINUTE ? this.now() : page[page.length - PAGE_READS_A_MINUTE]!.at + MINUTE_MS;
  }

  /** When a book behind may be read next: inside the page's minute and the minute's reads behind, `BEHIND_EVERY_MS` after the last. */
  private behindOpensAt(): number {
    const behind = this.reads.filter((r) => !r.shown);
    let at = this.pageOpensAt();
    if (behind.length >= BEHIND_READS_A_MINUTE) at = Math.max(at, behind[behind.length - BEHIND_READS_A_MINUTE]!.at + MINUTE_MS);
    const last = behind.at(-1);
    if (last) at = Math.max(at, last.at + BEHIND_EVERY_MS);
    return at;
  }

  /**
   * Reads a book's whole book when it is wanted and the page may: a ladder's at its own pace, inside the page's minute;
   * a book behind it in its turn. What only time holds back is tried again when that time comes — not only at the next
   * message, which on a thin market may be long in coming.
   */
  private tryRead(entry: Entry, now = false): void {
    if (!this.wants(entry, now)) return;
    const at = this.now();
    const own = entry.readAt + this.waitOf(entry);
    if (own > at) return this.retryAt(entry, own, now);
    if (this.pacedNow(entry) !== null) {
      const opens = this.pacedOpensAt();
      if (opens > at) return this.retryAt(entry, opens, now);
      this.read(entry, true, true);
      return;
    }
    if (this.inSight(entry)) {
      const page = this.pageOpensAt();
      if (page > at) return this.retryAt(entry, page, now);
      this.read(entry, true);
      return;
    }
    // A book behind reads in its turn: none waits before it, or it is the first to wait.
    if ((!this.queue.length || this.queue[0] === entry) && this.behindOpensAt() <= at) {
      if (this.queue[0] === entry) this.queue.shift();
      this.read(entry, false);
      return;
    }
    if (!this.queue.includes(entry)) this.queue.push(entry);
    this.armQueue();
  }

  private retryAt(entry: Entry, at: number, now: boolean): void {
    if (entry.retry !== null && entry.retryAt === at) return;
    this.unretry(entry);
    entry.retryAt = at;
    entry.retry = this.set(() => {
      entry.retry = null;
      this.tryRead(entry, now);
    }, Math.max(0, at - this.now()));
  }

  private unretry(entry: Entry): void {
    if (entry.retry !== null) this.clear(entry.retry);
    entry.retry = null;
  }

  /** The next turn of the books behind, timed for when it opens. A hidden tab's queue waits for the tab to come back. */
  private armQueue(): void {
    if (this.queueTimer !== null || !this.queue.length || this.hidden()) return;
    this.queueTimer = this.set(() => {
      this.queueTimer = null;
      this.serveQueue();
    }, Math.max(0, this.behindOpensAt() - this.now()));
  }

  /** The first book in the queue that still wants a read is read; one no longer short, or let go, leaves the queue. */
  private serveQueue(): void {
    if (this.behindOpensAt() > this.now()) return this.armQueue();
    while (this.queue.length) {
      const head = this.queue.shift()!;
      if (!this.wants(head)) continue;
      const own = head.readAt + this.waitOf(head);
      if (own > this.now()) {
        this.retryAt(head, own, false);
        continue;
      }
      if (this.inSight(head) || this.pacedNow(head) !== null) {
        this.tryRead(head);
        continue;
      }
      this.read(head, false);
      break;
    }
    this.armQueue();
  }

  /** The whole book over the info API: taken in place of the socket's last when it is newer. Whether to read is `tryRead`'s. */
  private read(entry: Entry, shown: boolean, paced = false): void {
    const snapshot = this.deps.snapshot;
    if (!snapshot) return;
    this.unretry(entry);
    this.reads.push({ at: this.now(), shown, ...(paced ? { paced } : {}) });
    entry.reading = true;
    const done = (ok: boolean) => {
      entry.reading = false;
      entry.readAt = this.now();
      entry.failures = ok ? 0 : entry.failures + 1;
    };
    snapshot(entry.coin, entry.grouping).then(
      (data) => {
        done(true);
        if (this.entries.get(entry.key) !== entry || !entry.releases.length || entry.szDecimals === null) return;
        const book = parseBook(data);
        const fresh = !!book && book.coin === entry.coin && fitsGrouping(book, entry.grouping, entry.szDecimals) && !(entry.book && book.time <= entry.book.time);
        if (fresh) this.take(entry, book!, false);
        // An answer no newer than the book held changes nothing: the book is tried again in its time, with no message.
        else this.tryRead(entry);
      },
      () => {
        done(false);
        if (this.entries.get(entry.key) === entry) this.tryRead(entry);
      },
    );
  }
}

/** What a ladder of a book draws: its rows, the rows a side waits for, and whether the book is busy (not all known). */
export type Drawn = Readonly<{ ladder: Ladder | null; waitAsks: number; waitBids: number; busy: boolean }>;

/** A grouped book's step at a price; none at the venue's own step. */
export const stepsOf = (view: BookView): ((price: number) => number) | null => (view.grouping === 'full' ? null : (price: number) => groupStep(price, view.grouping, view.szDecimals));

/**
 * How a ladder of `rows` a side draws a book: fresh — every level the tops have not passed (`shown`); kept a
 * few seconds past a moved top (`old`) — the same, the levels not known now marked old and the book busy; kept too long
 * (`gone`) — what is known (`book`, as it always was), the rest of a side waiting; with the socket down and gone, every
 * row waiting.
 */
export function drawnLadder(view: BookView, rows: number): Drawn {
  const steps = stepsOf(view);
  if (view.age === 'gone') {
    if (view.down) return { ladder: null, waitAsks: rows, waitBids: rows, busy: true };
    const ladder = ladderOf(view.book, rows, view.top, steps);
    return { ladder, waitAsks: ladder.waitAsks, waitBids: ladder.waitBids, busy: true };
  }
  const ladder = ladderOf(view.shown, rows, view.top, steps);
  if (view.age === 'old') return { ladder: markOld(ladder, view.down ? null : view.book), waitAsks: 0, waitBids: 0, busy: true };
  return { ladder, waitAsks: 0, waitBids: 0, busy: false };
}
