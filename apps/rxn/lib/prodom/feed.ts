import { FRESH_LIMIT_MS, fineKey, freshness, type Fresh, type Level, type ProKind, type Traded } from '../../engine/prodom.ts';
import { BOOK_DEPTH, deepBook, isDeepMessage, type DeepGrouping } from '../../engine/book-depth.ts';
import { projectCandleProfile, type BackfillCandle } from '../../engine/prodom-flow.ts';
import type { ClusterTrade } from '../../engine/cluster.ts';
import { IN_FLIGHT_MS, LINGER_MS, showBook, type BookView } from '../book/feed.ts';
import { chartSocket, type ChartSocket } from '../chart/socket.ts';
import { deskBus } from '../desklink/bus.ts';
import { wallChanges } from '../desklink/walls.ts';
import { tradeStream } from '../trades/hub.ts';
import type { TradeStream } from '../trades/stream.ts';

/**
 * A market's live book and prints for the pro desk's order books: the whole book at the finest grouping, and
 * the prints from the desk's one pipeline of trades (`lib/trades/hub.ts` `tradeStream`) — the same buffer the tape and
 * the clusters windows read, each with its own cursor. However many windows show the market, the venue is asked once for
 * each. Kept outside React: a window's canvas reads `read()` on its own frame clock and redraws only when `version`
 * moved or the clock says the book aged.
 *
 * The book comes from the page's one book feed (`pageBook`, `lib/book/feed.ts`): the socket's whole book — the venue
 * sends one only every twelve seconds or so — with the best bid and ask of every block laid over it (`bbo`), and the
 * whole book read again over the info API every two seconds while a window shows the market (`OWN_READ_MS`). So the
 * ladder's best prices move with the prints, and its depth is two or three seconds old, never twelve. A feed made without
 * that source (a test's) hears the socket's whole book alone.
 *
 * Freshness is the book's alone: the socket's life and the time the venue last spoke of the book — its whole book, its
 * top, a read's answer (`engine/prodom.ts` `freshness`) — never a print, never how long the best bid and ask stood
 * still: Hyperliquid re-sends a quiet market's whole book every few seconds. The socket's life is the venue's own word:
 * open, and heard from (data or the venue's «pong») within the limit — the feed holds the socket's pulse while a window
 * shows a market, so a quiet connection is asked for a word rather than taken for dead.
 *
 * A book that changed in the desk's bars of dollars says so on the desk's bus (`density`: a wall come or gone, at most
 * every two seconds a market, `lib/desklink/walls.ts`) — the alerts hear it, however many books show the market.
 *
 * A deeper book: a window that shows more than the book's own twenty levels holds one coarser grouping beside
 * it (`holdDeep`, `engine/book-depth.ts`) — through the page's one book feed (`chartFeed().holdBook`), so every other
 * book of the page knows that grouping is asked and takes none of its messages for its own; this feed's own book takes
 * none either (`isDeepMessage`). `read` lays the coarse levels past where the own book ends. One coarse book a grouping a
 * market, however many windows ask for it; none while no window does. A grouping let go is still heard for a while — the
 * page's book feed keeps it `LINGER_MS` for a holder that may come back, and its messages may come `IN_FLIGHT_MS` after —
 * and this feed's own book keeps refusing its messages so long (`DEEP_GONE_MS`): a coarse level is never the own book's.
 *
 * The prints add up by the market's finest price unit, three ways: the session's (since the first window opened the
 * market, or the last reset), each delta span a window asked for (the last `clusterMs`), and each cluster frame's candles
 * (the book's cluster columns: the last few candles of a frame, each a row's bought and sold coins). The newest prints
 * stand for the book's tape of circles.
 */

/** A print as the tape keeps it. */
export type Print = Readonly<{ price: number; size: number; side: 'buy' | 'sell'; time: number }>;

/** One candle of a cluster frame: its start and what was bought and sold at each fine price. */
export type ClusterCandle = Readonly<{ start: number; rows: ReadonlyMap<number, Traded>; estimated?: boolean }>;

export type FeedView = Readonly<{
  coin: string;
  bids: readonly Level[];
  asks: readonly Level[];
  /** Whether each side reached the venue's 20-level limit before a newer `bbo` trimmed crossed top levels. */
  cutBids: boolean;
  cutAsks: boolean;
  /** The venue's time of the book, ms. */
  bookTime: number | null;
  /** The page's clock when the venue last spoke of the book; null before the first word. Prints never move it. */
  lastAt: number | null;
  socketUp: boolean;
  /** The finest price unit the prints are kept in: 10^−decimals. */
  decimals: number;
  session: ReadonlyMap<number, Traded>;
  cluster: ReadonlyMap<number, Traded>;
  /** The newest print, and the newest few for the price column's flash. */
  last: Print | null;
  /** The prints of the last minutes, oldest first: the book's tape of circles. */
  recent: readonly Print[];
  /** Grows with every message: a window redraws when it moved. */
  version: number;
  /** When the session's prints were last reset (or began). */
  sessionFrom: number;
  /** The coarse book's levels laid past the own book's, at the grouping asked in `read`; empty without one. */
  deepBids: readonly Level[];
  deepAsks: readonly Level[];
}>;

/** The cluster's span by default, ms: five minutes. */
export const CLUSTER_MS = 5 * 60_000;
/** The most prints the cluster keeps in its window, however busy the market: the oldest fall out first. */
const CLUSTER_MOST = 60_000;
/** The prints the book's tape keeps: the last few minutes, at most this many. */
export const RECENT_MS = 5 * 60_000;
const RECENT_MOST = 4_000;
/** The candles a cluster frame keeps: more than any book shows side by side. */
const CANDLES_KEPT = 12;
/** How often a market's book is weighed for walls come or gone, ms. */
const WALLS_EVERY_MS = 2_000;
/** How long a coarse grouping let go may still speak on the socket: the page's book feed keeps it heard, then its last messages come. */
export const DEEP_GONE_MS = LINGER_MS + IN_FLIGHT_MS;

type Counts = Map<number, { buy: number; sell: number }>;

type Entry = {
  coin: string;
  decimals: number;
  holders: number;
  bids: Level[];
  asks: Level[];
  cutBids: boolean;
  cutAsks: boolean;
  bookTime: number | null;
  lastAt: number | null;
  session: Counts;
  /** Each span a window asked for: its own count and where it stands in the queue of prints. */
  clusters: Map<number, { map: Counts; head: number; holders: number }>;
  /** Each frame a window asked for: its live tick candles + optional OHLCV backfill profiles by start. */
  frames: Map<number, { candles: Map<number, Counts>; backfill: Map<number, ReadonlyMap<number, Traded>>; holders: number; backfilled: boolean }>;
  queue: { key: number; side: 'buy' | 'sell'; size: number; time: number }[];
  recent: Print[];
  last: Print | null;
  version: number;
  sessionFrom: number;
  stream: TradeStream;
  cursor: number;
  /** The book as last weighed for walls, and when. */
  walls: { bids: readonly Level[]; asks: readonly Level[]; at: number } | null;
  /** Each coarse grouping a window holds beside the own book: its last levels, when they came, and how many hold it. */
  deep: Map<DeepGrouping, { bids: readonly Level[]; asks: readonly Level[]; at: number | null; holders: number; release: () => void }>;
  /** Each coarse grouping let go: till when its messages may still come, and are still not the own book's. */
  deepGone: Map<DeepGrouping, number>;
  /** The market's kind and lot, as the first window that asked for a deeper book named them. */
  meta: { kind: ProKind; szDecimals: number } | null;
  release: (() => void)[];
};

const EMPTY: ReadonlyMap<number, Traded> = new Map();
const NO_LEVELS: readonly Level[] = [];

const num = (value: unknown): number => (typeof value === 'string' || typeof value === 'number' ? Number(value) : Number.NaN);

/** A book message's side: its levels as numbers, the empty and the broken left out. */
export function levelsOf(side: unknown): Level[] {
  if (!Array.isArray(side)) return [];
  const out: Level[] = [];
  for (const raw of side) {
    if (!raw || typeof raw !== 'object') continue;
    const price = num((raw as Record<string, unknown>).px);
    const size = num((raw as Record<string, unknown>).sz);
    if (Number.isFinite(price) && price > 0 && Number.isFinite(size) && size > 0) out.push({ price, size });
  }
  return out;
}

function add(map: Counts, key: number, side: 'buy' | 'sell', size: number): void {
  const seen = map.get(key) ?? { buy: 0, sell: 0 };
  seen[side] += size;
  map.set(key, seen);
}

function take(map: Counts, key: number, side: 'buy' | 'sell', size: number): void {
  const seen = map.get(key);
  if (!seen) return;
  seen[side] = Math.max(0, seen[side] - size);
  if (seen.buy <= 1e-12 && seen.sell <= 1e-12) map.delete(key);
}

/** Where the prints come from: the desk's one trade stream of a coin. A test hands in its own. */
export type PrintSource = (coin: string) => TradeStream;

/** A coarse book of a market at a grouping, heard until the returned release: each whole book's two sides. */
export type DeepSource = (coin: string, grouping: DeepGrouping, listener: (book: Readonly<{ bids: readonly Level[]; asks: readonly Level[] }>) => void) => () => void;

/**
 * The page's one book feed's coarse book (`chartFeed().holdBook`), loaded with the first window that asks: it registers
 * the grouping as asked, so every finer book of the page lets its messages go.
 */
const pageDeep: DeepSource = (coin, grouping, listener) => {
  let on = true;
  let release: (() => void) | null = null;
  void import('../chart/feed.ts')
    .then(({ chartFeed }) => {
      if (!on) return;
      release = chartFeed().holdBook(coin, grouping, (view) => listener({ bids: view.book.bids, asks: view.book.asks }));
    })
    .catch(() => undefined);
  return () => {
    on = false;
    release?.();
    release = null;
  };
};

/** A coarse book older than this is not laid under the own book: its levels may have moved, ms. */
export const DEEP_OLD_MS = 30_000;

/** The own book as a source hands it: both sides best first, per-side 20-level cut flags, the venue's time, and heardAt. */
export type OwnBook = Readonly<{ bids: readonly Level[]; asks: readonly Level[]; cutBids?: boolean; cutAsks?: boolean; time: number | null; heardAt: number | null }>;

/** A market's own book — the finest grouping — heard until the returned release. */
export type BookSource = (coin: string, listener: (book: OwnBook) => void) => () => void;

/** Historical OHLCV candles for instant cluster backfill before live trades fill past candles. */
export type CandleBackfillSource = (coin: string, frameMs: number, count: number) => Promise<readonly BackfillCandle[]>;

const BACKFILL_INTERVAL: Readonly<Record<number, string>> = {
  60_000: '1m',
  300_000: '5m',
  900_000: '15m',
  3_600_000: '1h',
};

const backfillCache = new Map<string, { at: number; read: Promise<readonly BackfillCandle[]> }>();
const BACKFILL_FRESH_MS = 30_000;

/** Reads the last `count` candles from Hyperliquid `candleSnapshot` once per (coin, frameMs) for instant cluster backfill. */
const pageCandles: CandleBackfillSource = (coin, frameMs, count) => {
  const interval = BACKFILL_INTERVAL[frameMs];
  if (!interval) return Promise.resolve([]);
  const cacheKey = `${coin}|${frameMs}`;
  const kept = backfillCache.get(cacheKey);
  if (kept && Date.now() - kept.at < BACKFILL_FRESH_MS) return kept.read;
  const read = (async (): Promise<readonly BackfillCandle[]> => {
    const [{ hlFetch }, { INFO_URL }] = await Promise.all([import('../market/info.ts'), import('../market/hyperliquid.ts')]);
    const endTime = Date.now();
    const startTime = endTime - Math.max(2, count + 1) * frameMs;
    const res = await hlFetch(INFO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval, startTime, endTime } }),
      cache: 'no-store',
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return [];
    const raw = await res.json();
    if (!Array.isArray(raw)) return [];
    const out: BackfillCandle[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const start = num(r.t);
      const open = num(r.o);
      const high = num(r.h);
      const low = num(r.l);
      const close = num(r.c);
      const volume = num(r.v);
      if ([start, open, high, low, close, volume].every((n) => Number.isFinite(n)) && volume > 0 && high >= low && low > 0) {
        out.push({ start, open, high, low, close, volume });
      }
    }
    return out;
  })().catch(() => []);
  backfillCache.set(cacheKey, { at: Date.now(), read });
  return read;
};

/**
 * How often the page reads a market's whole book over the info API while a window shows it, ms, whatever its top
 * (`paceBook`, inside the paced reads' own ceiling): the socket brings a whole book only every twelve seconds or so, and
 * a wall set or pulled between two of them would stand unseen so long. Two seconds, not one: the pace is the market's,
 * so the coarser book a window holds beside its own is read at it too — a second apart the two cost some 94 reads a
 * minute a market (weight 188 of the venue's 1,200 an address), and a desk beside other tabs met the venue's 429. The
 * best prices need no read: they come with every block.
 */
export const OWN_READ_MS = 2_000;

/**
 * The page's book as the ladder draws it: the newest top over the last whole book, every level the tops since have not
 * passed kept in its place (`shown`) — and once those kept levels stood unconfirmed too long (`gone`: reads failing),
 * only what is known (`book`). The venue's last word of the book is the page's (`heardAt`).
 */
export function ownBook(view: BookView): OwnBook {
  const drawn = view.age === 'gone' ? view.book : view.shown;
  const side = (levels: readonly Level[]): Level[] => levels.map((l) => ({ price: l.price, size: l.size }));
  const rawBids = view.book.depth?.bids ?? view.book.bids.length;
  const rawAsks = view.book.depth?.asks ?? view.book.asks.length;
  const cutBids = rawBids >= BOOK_DEPTH;
  const cutAsks = rawAsks >= BOOK_DEPTH;
  return {
    bids: side(drawn.bids),
    asks: side(drawn.asks),
    ...(cutBids ? { cutBids: true } : {}),
    ...(cutAsks ? { cutAsks: true } : {}),
    time: drawn.time > 0 ? drawn.time : null,
    heardAt: view.heardAt,
  };
}

/**
 * The page's one book feed's book at the venue's own step (`chartFeed().holdBook`), drawn in a ladder (`showBook`: said
 * again the moments its kept levels turn old, with nothing new) and read at the order book's pace (`paceBook`).
 */
export const pageBook: BookSource = (coin, listener) => {
  let on = true;
  let release: (() => void) | null = null;
  void import('../chart/feed.ts')
    .then(({ chartFeed, paceBook }) => {
      if (!on) return;
      const feed = chartFeed();
      const say = (view: BookView) => listener(ownBook(view));
      const unshow = showBook(coin, 'full', () => {
        const now = feed.peekBook?.(coin, 'full');
        if (now) say(now);
      });
      const paced = paceBook(coin, OWN_READ_MS);
      const unhold = feed.holdBook(coin, 'full', say);
      release = () => {
        unhold();
        paced.release();
        unshow();
      };
    })
    .catch(() => undefined);
  return () => {
    on = false;
    release?.();
    release = null;
  };
};

export type FeedDeps = Readonly<{ socket?: ChartSocket; now?: () => number; prints?: PrintSource; deep?: DeepSource; book?: BookSource; candles?: CandleBackfillSource }>;

/**
 * The feeds of the page, one a market: held by each window that shows it, let go by the last. A market's prints are
 * counted at its finest price unit, which its first holder names (`decimals`: the market's most).
 */
export class ProFeeds {
  private readonly entries = new Map<string, Entry>();
  private readonly listeners = new Map<string, Set<(prints: readonly Print[]) => void>>();
  private readonly socket: ChartSocket;
  private readonly now: () => number;
  private readonly prints: PrintSource;
  private readonly deepSource: DeepSource;
  /** Where the own book comes from; none — the socket's whole book alone. */
  private readonly bookSource: BookSource | null;
  /** Historical OHLCV candle backfill source for instant clusters on open. */
  private readonly candleSource: CandleBackfillSource | null;
  private socketUp: boolean;

  constructor(deps: FeedDeps = {}) {
    this.socket = deps.socket ?? chartSocket();
    this.now = deps.now ?? (() => Date.now());
    this.prints = deps.prints ?? tradeStream;
    this.deepSource = deps.deep ?? pageDeep;
    this.bookSource = deps.book ?? null;
    this.candleSource = deps.candles ?? null;
    this.socketUp = this.socket.up;
    this.socket.onState((state) => {
      this.socketUp = state === 'open';
      for (const entry of this.entries.values()) entry.version += 1;
    });
  }

  /** Holds a market with a delta span and a cluster frame: its book and prints come until the returned release. */
  hold(coin: string, decimals: number, clusterMs: number = CLUSTER_MS, frameMs: number = clusterMs): () => void {
    let entry = this.entries.get(coin);
    if (!entry) {
      const stream = this.prints(coin);
      const fresh: Entry = { coin, decimals, holders: 0, bids: [], asks: [], cutBids: false, cutAsks: false, bookTime: null, lastAt: null, session: new Map(), clusters: new Map(), frames: new Map(), queue: [], recent: [], last: null, version: 0, sessionFrom: this.now(), stream, cursor: 0, walls: null, deep: new Map(), deepGone: new Map(), meta: null, release: [] };
      fresh.release.push(this.socket.pulse());
      /* The book: the page's one book feed's — its top the newest, its depth read every two seconds; without one, the socket's whole book. */
      if (this.bookSource) fresh.release.push(this.bookSource(coin, (book) => this.own(fresh, book)));
      else fresh.release.push(this.socket.hold({ type: 'l2Book', coin, nSigFigs: null, mantissa: null }, (data) => this.book(fresh, data)));
      /* The prints: the shared stream's buffer from its oldest trade, then each new one as it comes. */
      fresh.release.push(stream.listen(() => this.pull(fresh)));
      this.entries.set(coin, fresh);
      entry = fresh;
      this.pull(fresh);
    }
    entry.holders += 1;
    const held = entry;
    const span = clusterMs > 0 ? clusterMs : CLUSTER_MS;
    const frame = frameMs > 0 ? frameMs : span;
    this.spanIn(held, span);
    this.frameIn(held, frame);
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      held.holders -= 1;
      const cluster = held.clusters.get(span);
      if (cluster && --cluster.holders <= 0) held.clusters.delete(span);
      const candles = held.frames.get(frame);
      if (candles && --candles.holders <= 0) held.frames.delete(frame);
      if (held.holders > 0) return;
      for (const stop of held.release) stop();
      for (const deep of held.deep.values()) deep.release();
      held.deep.clear();
      if (this.entries.get(coin) === held) this.entries.delete(coin);
    };
  }

  /**
   * Holds a coarser grouping of a market the feed holds, beside its own book, until the returned release: one coarse
   * book a grouping however many windows ask. Nothing for a market no window holds.
   */
  holdDeep(coin: string, grouping: DeepGrouping, kind: ProKind, szDecimals: number): () => void {
    const entry = this.entries.get(coin);
    if (!entry) return () => undefined;
    entry.meta ??= { kind, szDecimals };
    entry.deepGone.delete(grouping);
    let deep = entry.deep.get(grouping);
    if (!deep) {
      const made: { bids: readonly Level[]; asks: readonly Level[]; at: number | null; holders: number; release: () => void } = { bids: [], asks: [], at: null, holders: 0, release: () => undefined };
      made.release = this.deepSource(coin, grouping, (book) => {
        if (entry.deep.get(grouping) !== made) return;
        made.bids = book.bids.filter((l) => l.price > 0 && l.size > 0).map((l) => ({ price: l.price, size: l.size }));
        made.asks = book.asks.filter((l) => l.price > 0 && l.size > 0).map((l) => ({ price: l.price, size: l.size }));
        made.at = this.now();
        entry.version += 1;
      });
      entry.deep.set(grouping, made);
      deep = made;
    }
    deep.holders += 1;
    const held = deep;
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      held.holders -= 1;
      if (held.holders > 0 || entry.deep.get(grouping) !== held) return;
      entry.deep.delete(grouping);
      /* Let go, but still heard a while: its messages stay out of the own book till then. */
      entry.deepGone.set(grouping, this.now() + DEEP_GONE_MS);
      held.release();
      entry.version += 1;
    };
  }

  /** A cluster span joined: counted from the prints still queued (a longer span gains nothing older than the queue holds). */
  private spanIn(entry: Entry, span: number): void {
    const seen = entry.clusters.get(span);
    if (seen) {
      seen.holders += 1;
      return;
    }
    const map: Counts = new Map();
    const from = this.now() - span;
    let head = entry.queue.length;
    for (let i = 0; i < entry.queue.length; i += 1) {
      const p = entry.queue[i]!;
      if (p.time < from) continue;
      head = Math.min(head, i);
      add(map, p.key, p.side, p.size);
    }
    entry.clusters.set(span, { map, head, holders: 1 });
    entry.version += 1;
  }

  /** A cluster frame joined: its candles counted from every print the stream's buffer still holds, plus optional OHLCV backfill. */
  private frameIn(entry: Entry, frameMs: number): void {
    const seen = entry.frames.get(frameMs);
    if (seen) {
      seen.holders += 1;
      return;
    }
    const candles = new Map<number, Counts>();
    const backfill = new Map<number, ReadonlyMap<number, Traded>>();
    entry.stream.ring.forEachSince(0, (t) => this.candle(entry, candles, frameMs, t));
    this.trimCandles(candles);
    const frameState = { candles, backfill, holders: 1, backfilled: false };
    entry.frames.set(frameMs, frameState);
    entry.version += 1;
    if (this.candleSource) {
      frameState.backfilled = true;
      void this.candleSource(entry.coin, frameMs, CANDLES_KEPT).then((list) => {
        if (entry.frames.get(frameMs) !== frameState || list.length === 0) return;
        for (const bar of list) {
          const start = Math.floor(bar.start / frameMs) * frameMs;
          const profile = projectCandleProfile(bar, entry.decimals);
          if (profile.size > 0) frameState.backfill.set(start, profile);
        }
        entry.version += 1;
      });
    }
  }

  private candle(entry: Entry, candles: Map<number, Counts>, frameMs: number, t: Readonly<{ time: number; price: number; size: number; side: 'buy' | 'sell' }>): void {
    const start = Math.floor(t.time / frameMs) * frameMs;
    let rows = candles.get(start);
    if (!rows) {
      rows = new Map();
      candles.set(start, rows);
    }
    add(rows, fineKey(t.price, entry.decimals), t.side, t.size);
  }

  private trimCandles(candles: Map<number, Counts>): void {
    if (candles.size <= CANDLES_KEPT) return;
    const starts = [...candles.keys()].sort((a, b) => a - b);
    for (const start of starts.slice(0, starts.length - CANDLES_KEPT)) candles.delete(start);
  }

  /** Hears a market's new prints (each once) until the returned stop: Demo's spot account fills its limits by them. */
  onPrints(coin: string, listener: (prints: readonly Print[]) => void): () => void {
    const set = this.listeners.get(coin) ?? new Set();
    set.add(listener);
    this.listeners.set(coin, set);
    return () => {
      set.delete(listener);
      if (set.size === 0 && this.listeners.get(coin) === set) this.listeners.delete(coin);
    };
  }

  /** Starts the session's prints again from now. */
  resetSession(coin: string): void {
    const entry = this.entries.get(coin);
    if (!entry) return;
    entry.session.clear();
    entry.sessionFrom = this.now();
    entry.version += 1;
  }

  /**
   * The market's book and prints as they stand, with the delta of a span — and, with a coarse grouping held, its levels
   * laid past the own book's; null for a market no window holds.
   */
  read(coin: string, clusterMs: number = CLUSTER_MS, deep: DeepGrouping | null = null): FeedView | null {
    const entry = this.entries.get(coin);
    if (!entry) return null;
    this.expire(entry);
    const cluster = entry.clusters.get(clusterMs)?.map ?? EMPTY;
    const coarse = deep ? entry.deep.get(deep) : undefined;
    const laid =
      coarse && entry.meta && coarse.at !== null && this.now() - coarse.at <= DEEP_OLD_MS
        ? deepBook({ bids: entry.bids, asks: entry.asks }, coarse, deep!, entry.meta.kind, entry.meta.szDecimals, { bids: entry.cutBids, asks: entry.cutAsks })
        : null;
    return {
      coin,
      bids: entry.bids,
      asks: entry.asks,
      cutBids: entry.cutBids,
      cutAsks: entry.cutAsks,
      bookTime: entry.bookTime,
      lastAt: entry.lastAt,
      socketUp: this.socketUp,
      decimals: entry.decimals,
      session: entry.session,
      cluster,
      last: entry.last,
      recent: entry.recent,
      version: entry.version,
      sessionFrom: entry.sessionFrom,
      deepBids: laid?.bids ?? NO_LEVELS,
      deepAsks: laid?.asks ?? NO_LEVELS,
    };
  }

  /** The last `count` candles of a frame, oldest first, each to its start; falls back to OHLCV backfill where tick history isn't yet present. */
  candles(coin: string, frameMs: number, count: number): readonly ClusterCandle[] {
    const entry = this.entries.get(coin);
    const frame = entry?.frames.get(frameMs);
    const n = Math.max(0, Math.min(CANDLES_KEPT, Math.floor(count)));
    if (!entry || !frame || n === 0) return [];
    const now = Math.floor(this.now() / frameMs) * frameMs;
    const out: ClusterCandle[] = [];
    for (let i = n - 1; i >= 0; i -= 1) {
      const start = now - i * frameMs;
      const live = frame.candles.get(start);
      if (live && live.size > 0) {
        out.push({ start, rows: live, estimated: false });
      } else {
        const est = frame.backfill.get(start);
        out.push(est ? { start, rows: est, estimated: true } : { start, rows: EMPTY });
      }
    }
    return out;
  }

  /** The market's freshness now: the socket open and heard from, and the book's own last word. */
  fresh(coin: string, limitMs?: number): Fresh {
    const entry = this.entries.get(coin);
    const now = this.now();
    const heard = this.socket.heardAt;
    const alive = this.socketUp && this.socket.up && !(heard !== null && now - heard > (limitMs ?? FRESH_LIMIT_MS));
    return freshness({ socketUp: alive, lastAt: entry?.lastAt ?? null, now, ...(limitMs ? { limitMs } : {}) });
  }

  private book(entry: Entry, data: unknown): void {
    if (!data || typeof data !== 'object') return;
    const { levels, time } = data as Record<string, unknown>;
    if (!Array.isArray(levels) || levels.length !== 2) return;
    const bids = levelsOf(levels[0]);
    const asks = levelsOf(levels[1]);
    /* A message of the coarse book a window holds beside this one (the socket names a book by its market alone): not the
       own book — it neither replaces its levels nor says the own book spoke. */
    if (entry.meta && this.deepMessage(entry, bids, asks)) return;
    entry.bids = bids;
    entry.asks = asks;
    entry.cutBids = bids.length >= BOOK_DEPTH;
    entry.cutAsks = asks.length >= BOOK_DEPTH;
    entry.bookTime = Number.isFinite(num(time)) ? num(time) : null;
    /* The book's freshness: only its own subscription speaking moves it. */
    entry.lastAt = this.now();
    entry.version += 1;
    this.weighWalls(entry);
  }

  /**
   * The own book from the page's book feed: its own grouping's alone already (that feed lets a coarser grouping's
   * messages go), the venue's last word of it the page's.
   */
  private own(entry: Entry, book: OwnBook): void {
    entry.bids = [...book.bids];
    entry.asks = [...book.asks];
    entry.cutBids = book.cutBids ?? book.bids.length >= BOOK_DEPTH;
    entry.cutAsks = book.cutAsks ?? book.asks.length >= BOOK_DEPTH;
    entry.bookTime = book.time;
    entry.lastAt = book.heardAt ?? this.now();
    entry.version += 1;
    this.weighWalls(entry);
  }

  /** Whether a book message is a coarse grouping's — one held now, or one let go whose messages may still come. */
  private deepMessage(entry: Entry, bids: readonly Level[], asks: readonly Level[]): boolean {
    const meta = entry.meta;
    if (!meta) return false;
    const now = this.now();
    for (const [grouping, until] of entry.deepGone) if (until <= now) entry.deepGone.delete(grouping);
    for (const grouping of [...entry.deep.keys(), ...entry.deepGone.keys()]) if (isDeepMessage({ bids, asks }, grouping, meta.kind, meta.szDecimals)) return true;
    return false;
  }

  /** Walls come or gone since the book was last weighed, said on the desk's bus for the alerts. */
  private weighWalls(entry: Entry): void {
    const now = this.now();
    const was = entry.walls;
    if (was && now - was.at < WALLS_EVERY_MS) return;
    entry.walls = { bids: entry.bids, asks: entry.asks, at: now };
    if (!was) return;
    /* A spot pair's book is named «@142» or «PURR/USDC»; a perp's never is. */
    const kind = entry.coin.startsWith('@') || entry.coin.includes('/') ? 'spot' : 'perp';
    for (const change of wallChanges(was, entry.walls, entry.coin, kind, now)) deskBus.emit({ type: 'density', ...change });
  }

  /** What the stream's buffer took since this feed last read it: each print counted once, in the order the buffer holds. */
  private pull(entry: Entry): void {
    const fresh: Print[] = [];
    const older: Print[] = [];
    entry.cursor = entry.stream.ring.forEachSince(entry.cursor, (t: ClusterTrade) => {
      const print: Print = { price: t.price, size: t.size, side: t.side, time: t.time };
      if (t.time < entry.sessionFrom - 60_000) {
        /* Older than the session: still a candle of a cluster frame and a circle of the tape, never the session's volume. */
        for (const [frameMs, frame] of entry.frames) this.candle(entry, frame.candles, frameMs, t);
        older.push(print);
        return;
      }
      fresh.push(print);
      const key = fineKey(t.price, entry.decimals);
      add(entry.session, key, t.side, t.size);
      for (const cluster of entry.clusters.values()) add(cluster.map, key, t.side, t.size);
      for (const [frameMs, frame] of entry.frames) this.candle(entry, frame.candles, frameMs, t);
      entry.queue.push({ key, side: t.side, size: t.size, time: t.time });
      if (!entry.last || t.time >= entry.last.time) entry.last = print;
    });
    if (fresh.length === 0 && older.length === 0) return;
    for (const frame of entry.frames.values()) this.trimCandles(frame.candles);
    /* The tape's circles: the last minutes, oldest first, whatever order the buffer brought them in. */
    const from = this.now() - RECENT_MS;
    const recent = [...entry.recent, ...older, ...fresh].filter((p) => p.time >= from).sort((a, b) => a.time - b.time);
    entry.recent = recent.length > RECENT_MOST ? recent.slice(recent.length - RECENT_MOST) : recent;
    this.expire(entry);
    entry.version += 1;
    if (fresh.length) for (const listener of this.listeners.get(entry.coin) ?? []) listener(fresh);
  }

  /** The prints that left each cluster's span (or past its most) taken out of it; the queue keeps what a span still needs. */
  private expire(entry: Entry): void {
    const now = this.now();
    let least = entry.queue.length;
    for (const [span, cluster] of entry.clusters) {
      const from = now - span;
      while (cluster.head < entry.queue.length && (entry.queue[cluster.head]!.time < from || entry.queue.length - cluster.head > CLUSTER_MOST)) {
        const p = entry.queue[cluster.head]!;
        take(cluster.map, p.key, p.side, p.size);
        cluster.head += 1;
      }
      least = Math.min(least, cluster.head);
    }
    if (least > 4_096 && least * 2 > entry.queue.length) {
      entry.queue = entry.queue.slice(least);
      for (const cluster of entry.clusters.values()) cluster.head -= least;
    }
  }
}

/**
 * A hold changed in place (a book's cluster frame switched): the new hold is taken before the old one is let go, so the
 * market never stands without a holder in between — its `l2Book` stays subscribed, and its session's volume and delta
 * stay counted. Returns the new release.
 */
export function holdOver(was: (() => void) | null, take: () => () => void): () => void {
  const next = take();
  was?.();
  return next;
}

let shared: ProFeeds | null = null;

/** The page's feeds for the pro desk's books. */
export function proFeeds(): ProFeeds {
  shared ??= new ProFeeds({ book: pageBook, candles: pageCandles });
  return shared;
}
