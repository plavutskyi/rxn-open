import { groupingWire, type GroupingId } from '../book/book.ts';
import { BookFeed, bookShown, type BookView } from '../book/feed.ts';
import { readMeta } from '../market/feed.ts';
import { dexOf, INFO_URL, marketName } from '../market/hyperliquid.ts';
import { useMarket } from '../market/store.ts';
import { isSpotCoin } from '../spot/pairs.ts';
import { spotMarketOf } from '../spot/feed.ts';
import type { Bar, ChartSource, Resolution } from './contract.ts';
import { FIRST_FRESH_MS, FIRST_PATH } from '../market/early.ts';
import { parseCandles, parseTrades, type Trade } from './hyperliquid.ts';
import { chartSocket } from './socket.ts';
import { HyperliquidChartSource, type Market } from './source.ts';
import { hlFetch, hlPausedFor } from '../market/info.ts';

/**
 * Where the chart's candles, the trades and the book come from — one switch. Today: Hyperliquid itself, its info API and its socket,
 * read straight from the page. Later, perhaps: a market-data gateway, once one answers over TLS — a page on https
 * cannot read a gateway's plain http.
 *
 * Moving to a gateway is three things, all here and in the policy: a `gateway` feed built on the core's gateway
 * client (`@ryntra/core/chart/feed`), the gateway's host in `CONNECT_ORIGINS` (`lib/csp.ts`), and `CHART_FEED` set to it.
 * Nothing else in RXN knows where the numbers come from.
 */

export type ChartFeedKind = 'hyperliquid' | 'gateway';

/** The one switch. */
export const CHART_FEED: ChartFeedKind = 'hyperliquid';

/**
 * What every chart, tape and book of the page reads: the core chart's source, a market's trades for the ticks, the big
 * trades and the tape, and its book.
 */
export type ChartFeed = Readonly<{
  kind: ChartFeedKind;
  source: ChartSource;
  holdTrades: (coin: string, listener: (trades: readonly Trade[]) => void) => () => void;
  /** A market's last trades before the page heard any — what a tape opens with on a quiet market. */
  recentTrades: (coin: string) => Promise<readonly Trade[]>;
  holdBook: (coin: string, grouping: GroupingId, listener: (view: BookView) => void) => () => void;
  /** A market's book as the page holds it now, asking for nothing; null when none is held (`BookFeed.peek`). */
  peekBook?: (coin: string, grouping: GroupingId) => BookView | null;
  /** Lets a market's grouping no one holds any more go at once, its linger cut short (`BookFeed.dropIdle`). */
  dropBook?: (coin: string, grouping: GroupingId) => void;
  /** Whether the feed's socket is up now. */
  socketUp: () => boolean;
}>;

/**
 * A market as the page's market data knows it; one it has not read yet (a HIP-3 dex, or the first moments of the page)
 * comes from the same shared read of the venue's list the market data makes, and goes into it. A spot pair beside a
 * perp («@142») comes from the spot list: its book and trades are read through the same feed and socket.
 */
async function marketOf(coin: string): Promise<Market | null> {
  if (isSpotCoin(coin)) return spotMarketOf(coin);
  const known = (): Market | null => {
    const state = useMarket.getState();
    const asset = state.known[coin];
    if (!asset) return null;
    return { coin, szDecimals: asset.szDecimals, symbol: marketName(coin), price: state.ctx[coin]?.markPx ?? state.mids[coin] ?? null };
  };
  const found = known();
  if (found) return found;
  const dex = dexOf(coin);
  const snap = await readMeta(dex);
  if (!snap) return null;
  if (dex) useMarket.getState().dexSnapshot(dex, snap);
  else useMarket.getState().snapshot(snap);
  return known();
}

/** A chart interval as RXN's first-screen route names it (`15m`, `1h`, `1D`); null for one it does not serve. */
function frameKeyOf(r: Resolution): string | null {
  if (r.kind !== 'time') return null;
  const unit = ({ minute: 'm', hour: 'h', day: 'D' } as Partial<Record<string, string>>)[r.unit];
  return unit ? `${r.span}${unit}` : null;
}

/**
 * A market's first page of candles as RXN's server read it (`lib/market/first.ts`, kept a moment on the CDN for everyone):
 * what a chart takes when the venue does not answer this browser. None when the server has none.
 */
async function serverPage(coin: string, resolution: Resolution): Promise<readonly Bar[]> {
  const frame = frameKeyOf(resolution);
  if (!frame || typeof fetch !== 'function') return [];
  const res = await fetch(`${FIRST_PATH}?p=candles&c=${encodeURIComponent(coin)}&i=${frame}`, { credentials: 'same-origin', signal: AbortSignal.timeout(6_000) });
  if (!res.ok) return [];
  const answer = (await res.json()) as { reads?: readonly { body?: { type?: string }; text?: string; at?: number }[] } | null;
  /* A page the server (or the CDN in front of it) kept longer than the chart keeps its own is no page: the chart asks
     again rather than show old bars as the market of now. */
  const read = answer?.reads?.find((r) => r.body?.type === 'candleSnapshot' && typeof r.text === 'string' && typeof r.at === 'number' && Date.now() - r.at < FIRST_FRESH_MS);
  return read ? parseCandles(JSON.parse(read.text!)) : [];
}

/** A market's last trades read this recently are not read again: a tab switched back and forth asks once. */
const RECENT_FRESH_MS = 15_000;
const recentReads = new Map<string, { at: number; read: Promise<readonly Trade[]> }>();

/** The venue's last trades of a market (`recentTrades`), once it has named the market; none when it does not answer. */
function recentTradesOf(coin: string): Promise<readonly Trade[]> {
  const kept = recentReads.get(coin);
  if (kept && Date.now() - kept.at < RECENT_FRESH_MS) return kept.read;
  const read = (async () => {
    if (!(await marketOf(coin))) return [];
    const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'recentTrades', coin }), cache: 'no-store' });
    if (!res.ok) return [];
    return parseTrades(await res.json()).filter((t) => t.coin === coin);
  })();
  read.catch(() => recentReads.delete(coin));
  recentReads.set(coin, { at: Date.now(), read });
  return read;
}

/** A market's whole book read once over the info API, at a grouping — what a book a fast top has left short asks for. */
async function bookSnapshot(coin: string, grouping: GroupingId): Promise<unknown> {
  const { nSigFigs, mantissa } = groupingWire(grouping);
  const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'l2Book', coin, nSigFigs, mantissa }), cache: 'no-store', signal: AbortSignal.timeout(3_000) });
  if (!res.ok) throw new Error(`l2Book ${res.status}`);
  return res.json();
}

/** Markets whose books are on screen only to look at — pinned to the Scalp desk — and how many hold each. */
const quiet = new Map<string, number>();

/**
 * A market's book shown only to look at (a market pinned to the Scalp desk, not the one on its chart): while held, its
 * book follows the socket alone and is never read over the info API — those reads (weight 2 each, up to one a second a
 * book left short) stay the market every block follows. Returns the release.
 */
export function quietBook(coin: string): () => void {
  quiet.set(coin, (quiet.get(coin) ?? 0) + 1);
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    const left = (quiet.get(coin) ?? 1) - 1;
    if (left > 0) quiet.set(coin, left);
    else quiet.delete(coin);
  };
}

/** The paces asked for each market's depth by the desk of trading ladders, ms: the quickest of them stands. */
const paces = new Map<string, Set<{ ms: number }>>();
let repaceFeed: ((coin: string) => void) | null = null;

/** How often a market's depth is read for the desk of ladders now, ms; null — not on the desk. */
export function paceOf(coin: string): number | null {
  const set = paces.get(coin);
  if (!set?.size) return null;
  return Math.min(...[...set].map((p) => p.ms));
}

/**
 * A market's depth read over the info API every `ms` while the desk of trading ladders draws it, whatever its top: the
 * socket brings a whole book only every twelve seconds or so. The desk sets each ladder's pace (`domDepthPaces`,
 * `engine/dom.ts`) — quicker under the pointer — inside a ceiling of its own (`PACED_READS_A_MINUTE`). Returns the way to
 * change the pace and the release.
 */
export function paceBook(coin: string, ms: number): Readonly<{ set: (ms: number) => void; release: () => void }> {
  const mine = { ms };
  let set = paces.get(coin);
  if (!set) paces.set(coin, (set = new Set()));
  set.add(mine);
  repaceFeed?.(coin);
  let on = true;
  return {
    set: (next) => {
      if (!on || next === mine.ms) return;
      mine.ms = next;
      repaceFeed?.(coin);
    },
    release: () => {
      if (!on) return;
      on = false;
      const held = paces.get(coin);
      held?.delete(mine);
      if (held && !held.size) paces.delete(coin);
    },
  };
}

/**
 * The page's socket keeps a pulse while the desk of trading ladders stands (`ChartSocket.pulse`): the best prices come
 * only on a change, so a quiet socket is asked for a word, and its last one says how current a quiet top is. Returns the
 * release.
 */
export function pulseBook(): () => void {
  return chartSocket().pulse();
}

/** Whether a book may be read over the info API: any but a quiet one, and always the chosen market's. */
export const bookReads = (coin: string): boolean => !quiet.has(coin) || useMarket.getState().coin === coin;

/** Books held only for the big orders on a chart, by market and grouping, and how many hold each. */
const socketOnly = new Map<string, number>();
/** Every hold of a book through the page's feed, by market and grouping: the holds for the big orders among them. */
const holders = new Map<string, number>();

const bump = (map: Map<string, number>, key: string, by: number) => {
  const next = (map.get(key) ?? 0) + by;
  if (next > 0) map.set(key, next);
  else map.delete(key);
};

/**
 * A market's book at a grouping held only to find the big orders on a chart: marked before the hold, so the
 * first book held asks the info API for nothing. While every hold of that grouping is such a one and no ladder draws it,
 * it follows the socket alone (`bookSocketOnly`) — not even the chosen market's, nor at the desk's pace. Returns the release.
 */
export function socketBook(coin: string, grouping: GroupingId): () => void {
  const key = `${coin}|${grouping}`;
  bump(socketOnly, key, 1);
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    bump(socketOnly, key, -1);
  };
}

type HoldBook = (coin: string, grouping: GroupingId, listener: (view: BookView) => void) => () => void;

/** A hold of the page's book feed, counted by market and grouping until its release: what `bookSocketOnly` weighs. */
export function countedHold(hold: HoldBook): HoldBook {
  return (coin, grouping, listener) => {
    const key = `${coin}|${grouping}`;
    bump(holders, key, 1);
    const release = hold(coin, grouping, listener);
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      release();
      bump(holders, key, -1);
    };
  };
}

/**
 * Whether a market's book at a grouping follows the socket alone (`BookDeps.socketOnly`): it is held for a chart's big
 * orders, nothing else holds it — the desk's coarser book of a window, a ticket — and no ladder draws it.
 */
export function bookSocketOnly(coin: string, grouping: GroupingId): boolean {
  const key = `${coin}|${grouping}`;
  const only = socketOnly.get(key) ?? 0;
  return only > 0 && only >= (holders.get(key) ?? 0) && !bookShown(coin, grouping);
}

function hyperliquidFeed(): ChartFeed {
  const socket = chartSocket();
  // One book feed for the page: the book block and the scalper's desk (through the source, 2.6) hold the same asks.
  const book = new BookFeed({ socket, market: marketOf, snapshot: bookSnapshot, reads: bookReads, socketOnly: bookSocketOnly, pace: paceOf });
  repaceFeed = (coin) => book.repace(coin);
  const holdBook = countedHold((coin, grouping, listener) => book.hold(coin, grouping, listener));
  const source = new HyperliquidChartSource({
    socket,
    market: marketOf,
    serverPage,
    venuePaused: () => hlPausedFor() > 0,
    holdBook,
    // The perp now is the market data's own: `activeAssetCtx` of the chosen market, the venue's list for the rest.
    perpCtx: (coin) => useMarket.getState().ctx[coin] ?? null,
    // A market the venue delisted: its candles are its last ones, never «Live».
    delisted: (coin) => useMarket.getState().delisted[coin] === true,
    watchCtx: (coin, listener) =>
      useMarket.subscribe((state, prev) => {
        const ctx = state.ctx[coin];
        if (ctx && ctx !== prev.ctx[coin]) listener(ctx);
      }),
  });
  return {
    kind: 'hyperliquid',
    source,
    holdTrades: (coin, listener) => source.holdTrades(coin, listener),
    recentTrades: recentTradesOf,
    holdBook,
    peekBook: (coin, grouping) => book.peek(coin, grouping),
    dropBook: (coin, grouping) => book.dropIdle(coin, grouping),
    socketUp: () => socket.up,
  };
}

let feed: ChartFeed | null = null;

export function feedFor(kind: ChartFeedKind): ChartFeed {
  switch (kind) {
    case 'hyperliquid':
      return hyperliquidFeed();
    case 'gateway':
      throw new Error('The gateway feed comes once a gateway answers over TLS');
  }
}

/** The page's one feed: every chart, tick line, tape and book shares its source and its socket. */
export function chartFeed(): ChartFeed {
  feed ??= feedFor(CHART_FEED);
  return feed;
}
