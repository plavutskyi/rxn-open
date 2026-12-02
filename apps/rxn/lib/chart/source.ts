import { BOOK_DEPTH, groupingsAt, groupStep, stepDecimals, type GroupingId } from '../book/book.ts';
import type { BookView } from '../book/feed.ts';
import { INFO_URL, oracleOf, type Ctx } from '../market/hyperliquid.ts';
import {
  CHART_CONTRACT,
  type Bar,
  type ChartSource,
  type DataStatus,
  type DomBook,
  type HistoryPage,
  type HistoryRequest,
  type Instrument,
  type LiveEvent,
  type LiveRequest,
  type MarksPage,
  type PerpContext,
  type Resolution,
  type SeriesPage,
  type SeriesPoint,
  type SeriesRequest,
  type SeriesSpec,
  type MarketTrade,
  type TradesUpdate,
} from './contract.ts';
import { decimal } from './perps-layers.ts';
import { decimalOf, historyWindow, hasOlder, instrumentOf, intervalOf, parseCandle, parseCandles, parseTrades, periodMs, secondSpanOf, SOURCE, statusOf, stepAt, type Trade } from './hyperliquid.ts';
import { SecondBars } from './seconds.ts';
import type { ChartSocket, SocketState } from './socket.ts';
import { hlFetch, hlFetchTick } from '../market/info.ts';
import { domLag, domSkew, type DomFeedTimes } from '../../engine/dom.ts';

/**
 * Hyperliquid as the core chart's source (contract `ryntra.chart/2.6`), read straight from the venue: a page of history
 * from the info API's `candleSnapshot`, the live candle from the socket's `candle` channel, seconds from the socket's
 * trades. The same trades feed the tick chart and the big trades on the candles (`holdTrades`). Read only, no keys.
 *
 * The perp now (2.4, the core's perps layers): its mark, oracle and middle, its funding this hour and its open interest
 * from the market data's `activeAssetCtx` (`perpCtx`, `watchCtx`); the funding paid as a series from `fundingHistory`;
 * the open interest as a series of its changes heard since the page opened — Hyperliquid keeps no history of it to read.
 *
 * The scalper's desk (contract 2.6): the trades as they come (`subscribeTrades`, from the same ask of the socket's `trades`) and
 * the book on a step (`subscribeBook`, from the page's book feed — `l2Book` at one of the venue's groupings with `bbo`
 * laid over it), with the steps the venue gives at the price and its cut of twenty levels a side.
 *
 * The chart's contract asks for the bar being built at most once a second for one open, the bar's last state always
 * sent before the next opens, and never an earlier open: `BarPacer` keeps it. While the socket is up the chart hears
 * that the data is live every few seconds, a quiet market included; when the socket drops it hears that the data is
 * stale, and once it is back it reloads what it may have missed.
 */

/** A market the venue lists, as the source needs it. */
export type Market = Readonly<{ coin: string; szDecimals: number; symbol: string; price: number | null }>;

export type SourceDeps = Readonly<{
  socket: ChartSocket;
  /** The market a coin names, or null when the venue does not list it. */
  market: (coin: string) => Promise<Market | null>;
  /** The perp's day as the market data holds it now, and each change of it; absent — no perp context. */
  perpCtx?: (coin: string) => Ctx | null;
  watchCtx?: (coin: string, listener: (ctx: Ctx) => void) => () => void;
  /** A market's book at one of the venue's groupings, as the page's book feed holds it (`lib/book/feed.ts`); absent — no book. */
  holdBook?: (coin: string, grouping: GroupingId, listener: (view: BookView) => void) => () => void;
  /**
   * Whether the venue has delisted a market (the market data's list, read again every minute); absent — none is. A
   * delisted market's numbers are its last ones: never said to be live (`delistedStatus`).
   */
  delisted?: (coin: string) => boolean;
  fetchImpl?: typeof fetch;
  /**
   * A market's first page of candles as RXN's server read it (`lib/market/first.ts`, `?p=candles`): what a chart takes
   * when the venue fails it, answers it empty, or keeps it waiting past `SERVER_AFTER_MS` — the venue counts reads by
   * address, and a browser whose address something else spent (another terminal, many tabs) waits out pauses of up to
   * half a minute. Absent — the venue alone.
   */
  serverPage?: (coin: string, resolution: Resolution) => Promise<readonly Bar[]>;
  /** Whether the venue is pausing this browser now (a 429): a chart then asks the server at once, not after `SERVER_AFTER_MS`. */
  venuePaused?: () => boolean;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}>;

/** The live bar of one open goes out at most this often; the closing state of a bar is exempt. */
export const BAR_EVERY_MS = 1_000;
/** While the socket is up, the chart hears that the data is live this often. */
export const ALIVE_EVERY_MS = 5_000;
/** How long a page of seconds waits for the socket's first trades. */
const SECONDS_WAIT_MS = 4_000;
/**
 * A first page of candles the venue failed to give, or gave empty for a market it lists, is read again after these
 * pauses — as the venue's word now, never an answer kept: one read of the moment that went wrong never leaves a chart
 * without its candles.
 */
export const CANDLES_AGAIN_MS: readonly number[] = [600, 1_500, 4_000];
/** How long a chart's first page waits for the venue before it also asks RXN's server for it (`serverPage`). */
export const SERVER_AFTER_MS = 1_500;
/** While the venue stays silent and the server had no page, the server is asked again after these pauses. */
export const SERVER_AGAIN_MS: readonly number[] = [3_000, 6_000, 12_000];
/** A market the venue's list did not answer for is asked again after this long. */
const MARKET_RETRY_MS = 5_000;
/** A market's trades stay heard this long after the last holder lets go: a chart switching interval keeps its seconds. */
const TRADES_LINGER_MS = 20_000;
/** Hyperliquid pays funding every hour, on the hour; the rate is per hour. */
export const HOUR_MS = 3_600_000;
/** `fundingHistory` answers at most this many payments a read. */
const FUNDING_PAGE = 500;
/** The open interest heard per market, at most. */
const OI_KEPT = 5_000;
/** While the trades are heard, the desk hears the stream's state at least this often, trades or not (the contract: five seconds). */
export const TRADES_ALIVE_MS = 4_000;
/**
 * The venue sends its whole book every five seconds or so, changed or not (measured 1.11.2026 on both networks), and
 * its best bid and ask on every change. While the socket is up and the whole book keeps coming, the book is the venue's
 * as of now: it is sent again this often with a newer time — the contract's renewal of a stream that sends on a change.
 */
export const BOOK_RENEW_MS = 500;
/** No whole book for this long and the book is stale: the venue's every-five-seconds book has stopped. */
export const BOOK_ALIVE_MS = 8_000;
/**
 * A book of `subscribeBook` with when its parts came (`fresh`): the venue's best prices, the whole book and how old the
 * whole book already was on its way — so the desk of ladders says the age of each as it is (`domFreshness`,
 * `engine/dom.ts`). The contract's book, and a field the core does not read.
 */
export type FreshBook = DomBook & Readonly<{ fresh?: DomFeedTimes; heard?: () => number | null }>;

/**
 * A ladder's book times as of now: the socket's last word read at the moment asked (`heard`), not when the book was sent
 * — a quiet market sends nothing new, and its best prices stay as current as the socket. Null — a book that does not say.
 */
export function freshTimesOf(book: FreshBook | null | undefined): DomFeedTimes | null {
  if (!book?.fresh) return null;
  return book.heard ? { ...book.fresh, heardAt: book.heard() } : book.fresh;
}
/** The best prices' stamps the clocks' difference is taken over (`domSkew`). */
const SKEW_SAMPLES = 40;

/** How long a snapshot of the book (`book`) waits for the first one. */
const BOOK_WAIT_MS = 4_000;

/** The first whole hour after `now` — Hyperliquid's published rule for the next payment (the context says `derived`). */
export function nextFundingAt(now: number): number {
  return Math.floor(now / HOUR_MS) * HOUR_MS + HOUR_MS;
}

/**
 * A perp now, as the contract writes it, from Hyperliquid's `activeAssetCtx`. HIP-3's reference source the venue does not
 * say: null. No oracle from the venue — no oracle line: the mark the day keeps in its place is no oracle price.
 */
export function perpContextOf(coin: string, ctx: Ctx, now: number, delisted = false): PerpContext {
  const prices: Record<string, string> = { mark: decimal(ctx.markPx) };
  const oracle = oracleOf(ctx);
  if (oracle !== null) prices.oracle = decimal(oracle);
  if (ctx.midPx !== null) prices.mid = decimal(ctx.midPx);
  return {
    instrument: coin,
    prices,
    reference: coin.includes(':') ? null : 'external',
    funding: { rate: decimal(ctx.funding), per_ms: HOUR_MS, interval_ms: HOUR_MS, next_at: nextFundingAt(now) },
    open_interest: decimal(ctx.openInterest, 8),
    status: { ...(delisted ? delistedStatus(now) : statusOf('live', now)), derived: true },
  };
}

export const fundingSeriesId = (coin: string) => `${coin}|funding`;
export const interestSeriesId = (coin: string) => `${coin}|open_interest`;

export function seriesSpecsOf(coin: string): readonly SeriesSpec[] {
  return [
    { id: fundingSeriesId(coin), instrument: coin, kind: 'funding', label: 'Funding', unit: { kind: 'fraction', asset: null, per_ms: HOUR_MS }, step_ms: HOUR_MS },
    { id: interestSeriesId(coin), instrument: coin, kind: 'open_interest', label: 'Open interest', unit: { kind: 'asset', asset: coin, per_ms: null }, step_ms: null },
  ];
}

/** `fundingHistory`: each payment's time and the rate paid, oldest first. */
export function parseFunding(body: unknown, coin: string): SeriesPoint[] {
  if (!Array.isArray(body)) return [];
  const points: SeriesPoint[] = [];
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const t = Number(r?.time);
    const rate = Number(r?.fundingRate);
    if (!r || r.coin !== coin || !Number.isFinite(t) || !Number.isFinite(rate)) continue;
    points.push({ t, v: decimal(rate) });
  }
  return points.sort((a, b) => a.t - b.t);
}

/** A trade as the contract passes it: the venue's own price and size, the taker's side, its place in the stream (`seq`). */
export function marketTradeOf(trade: Trade, seq: number): MarketTrade {
  return { instrument: trade.coin, id: String(trade.id), price: trade.px, size: trade.sz, side: trade.side, at: trade.t, order: [trade.t, seq], confirmation: 'final', flags: [] };
}

/** The trades' state: `at` — when the newest trade passed came (the page's clock, as every status of this source), `gateway_at` — now. */
export function tradesStatus(state: 'live' | 'stale' | 'gap', newestAt: number | null, now: number): DataStatus {
  const at = newestAt ?? now;
  return { state, market: 'open', source: SOURCE, at, gateway_at: Math.max(now, at), age_ms: Math.max(0, now - at), delay_ms: null, derived: false };
}

/**
 * The book's state: live — the venue's as of now (the renewal of a stream that sends on a change); stale — as old as
 * its last whole book, which the reader ages further.
 */
export function bookStatus(live: boolean, depthHeard: number, now: number): DataStatus {
  if (live || !Number.isFinite(depthHeard)) return statusOf(live ? 'live' : 'stale', now);
  const at = Math.min(depthHeard, now);
  return { ...statusOf('stale', now), at, age_ms: now - at };
}

/**
 * The state of a delisted market's numbers: its last ones, no stream behind them (`stale`), and a market that no longer
 * trades (`halted`) — the chart's badge never says «Live» over a frozen price.
 */
export function delistedStatus(now: number): DataStatus {
  return { ...statusOf('stale', now), market: 'halted' };
}

/** How many books in a row must ask for another grouping before the book follows it: a price on a power of ten does not flap. */
export const FOLLOW_AFTER = 3;

/** The middle of a book: of the venue's best bid and ask where both are known, else of the book's best levels; null without a price. */
export function bookMiddle(view: Pick<BookView, 'book' | 'top'>): number | null {
  const top = view.top && view.top.coin === view.book.coin ? view.top : null;
  const bid = top?.bid?.price ?? view.book.bids[0]?.price ?? null;
  const ask = top?.ask?.price ?? view.book.asks[0]?.price ?? null;
  if (bid !== null && ask !== null) return bid < ask ? (bid + ask) / 2 : null;
  return bid ?? ask;
}

const sameStep = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 1e-9;

/**
 * The venue's grouping that gives a step at a price: the one whose step it is, else the nearest finer (the reader sums
 * it onto the step it asked), else the finest — the venue's own levels.
 */
export function groupingFor(step: number, price: number | null, szDecimals: number): GroupingId {
  const all = groupingsAt(price, szDecimals);
  const same = all.find((g) => sameStep(g.step, step));
  if (same) return same.id;
  return all.filter((g) => g.step < step).at(-1)?.id ?? all[0]?.id ?? 'full';
}

/**
 * A book of the page's feed as the contract's `DomBook`: its levels as decimals, the steps the venue gives at its middle
 * (finest first), its own step — the finest its levels lie on (by a power of ten the venue's step changes) — and the
 * venue's cut. A side that reached twenty levels goes on past them; the top laid over the book may have taken a level
 * off such a side, so the cut is then named as long as the longest side, never longer than a side shows. Null without
 * a price to count the steps from.
 */
export function domBookOf(view: BookView, seq: number, status: DataStatus, fallbackPrice: number | null = null): DomBook | null {
  const sz = view.szDecimals;
  const price = bookMiddle(view) ?? fallbackPrice;
  if (price === null || !(price > 0)) return null;
  const levels = [...view.book.bids, ...view.book.asks];
  const own = levels.length ? Math.min(...levels.map((l) => groupStep(l.price, view.grouping, sz))) : groupStep(price, view.grouping, sz);
  if (!(own > 0)) return null;
  const values = groupingsAt(price, sz).map((g) => g.step).filter((v) => v > 0);
  if (!values.some((v) => sameStep(v, own))) values.push(own);
  values.sort((a, b) => a - b);
  const places = stepDecimals(values[0] ?? own);
  const level = (l: { price: number; size: number }) => [decimalOf(l.price, places), decimalOf(l.size, 8)] as const;
  const longest = Math.max(view.book.bids.length, view.book.asks.length);
  return {
    instrument: view.coin,
    step: decimalOf(own, stepDecimals(own)),
    bids: view.book.bids.map(level),
    asks: view.book.asks.map(level),
    seq,
    status,
    steps: values.map((v) => decimalOf(v, stepDecimals(v))),
    max_levels: view.cut && longest > 0 ? Math.min(BOOK_DEPTH, longest) : BOOK_DEPTH,
  };
}

/** A shared read as one caller waits for it: its own signal ends its wait, never the read. */
function abortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error('aborted'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new Error('aborted'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

type Timers = Readonly<{ set: (run: () => void, ms: number) => unknown; clear: (timer: unknown) => void; now: () => number }>;

/**
 * The bar being built, paced to the contract: a new open goes out at once, after the last state of the bar before it;
 * a change to the same open at most once a second, the newest one last; an older open never.
 */
export class BarPacer {
  private shown: Bar | null = null;
  private pending: Bar | null = null;
  private sentAt = -Infinity;
  private timer: unknown = null;
  private readonly emit: (bar: Bar) => void;
  private readonly timers: Timers;

  constructor(emit: (bar: Bar) => void, timers: Timers) {
    this.emit = emit;
    this.timers = timers;
  }

  /** The open of the newest bar sent; null before the first. */
  get openShown(): number | null {
    return this.shown?.t ?? null;
  }

  push(bar: Bar): void {
    if (this.shown && bar.t < this.shown.t) return;
    if (!this.shown || bar.t > this.shown.t) {
      if (this.pending && this.shown && this.pending.t === this.shown.t) this.send(this.pending);
      this.send(bar);
      return;
    }
    this.pending = bar;
    const wait = this.sentAt + BAR_EVERY_MS - this.timers.now();
    if (wait <= 0) this.send(bar);
    else this.timer ??= this.timers.set(() => {
      this.timer = null;
      if (this.pending) this.send(this.pending);
    }, wait);
  }

  private send(bar: Bar): void {
    if (this.timer !== null) {
      this.timers.clear(this.timer);
      this.timer = null;
    }
    this.pending = null;
    this.shown = bar;
    this.sentAt = this.timers.now();
    this.emit(bar);
  }

  stop(): void {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
    this.pending = null;
  }
}

type TradeListener = (trades: readonly Trade[]) => void;

/** One market's trades as the socket hears them: its second bars, its newest trades for a late listener, its listeners. */
type TradesEntry = {
  coin: string;
  seconds: SecondBars;
  recent: Trade[];
  /** Each trade's place in the stream, as it was heard (the contract's order is the time, then this). */
  seqs: Map<number, number>;
  next: number;
  /** The newest trades are whole from this time: the oldest trade of the first message after the socket last came up. */
  wholeFrom: number;
  /** The socket dropped since the last message: the next one starts the whole stretch again. */
  broken: boolean;
  listeners: Set<TradeListener>;
  heard: boolean;
  waiters: (() => void)[];
  release: (() => void) | null;
  /** A read of the market is on its way (or waits to be tried again). */
  asking: boolean;
  linger: unknown;
};

/** The newest trades kept for a listener that comes late: five minutes, at most this many. */
const RECENT_MS = 5 * 60_000;
const RECENT_MOST = 4_000;

/** How long a first page of candles is offered again, at most, and how many are kept (the oldest goes first). */
export const FIRST_PAGE_MS = 60_000;
const FIRST_PAGES_KEPT = 24;

/**
 * Whether a first page read at `at` may open the chart again now: within `FIRST_PAGE_MS`, and only while its last candle
 * is still the one forming — the socket's live candle carries on from it. A page whose last candle closed since would show
 * that candle as it was mid-way: it is read again.
 */
export function keptPageFits(page: Readonly<{ at: number; bars: readonly Bar[] }>, period: number, now: number): boolean {
  const last = page.bars.at(-1);
  return now - page.at < FIRST_PAGE_MS && last !== undefined && now < last.t + period;
}

export class HyperliquidChartSource implements ChartSource {
  readonly contract = CHART_CONTRACT;
  private readonly deps: SourceDeps;
  private readonly timers: Timers;
  private readonly trades = new Map<string, TradesEntry>();
  private readonly markets = new Map<string, Promise<Market | null>>();
  /** Each market's open interest as heard, oldest first. */
  private readonly interest = new Map<string, SeriesPoint[]>();
  /** Whether the socket's drops are followed for the trades (once, with the first ask). */
  private watching = false;
  /** The newest first page of candles of each market and interval, while its last candle is still the one forming. */
  private readonly firstPages = new Map<string, Readonly<{ at: number; bars: Bar[]; forward: boolean }>>();

  constructor(deps: SourceDeps) {
    this.deps = deps;
    this.timers = {
      set: deps.setTimer ?? ((run, ms) => setTimeout(run, ms)),
      clear: deps.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>)),
      now: deps.now ?? Date.now,
    };
  }

  private now(): number {
    return this.timers.now();
  }

  /** The state of a market's numbers now: the socket's word, unless the venue has delisted the market (`delistedStatus`). */
  private statusFor(coin: string, state: 'live' | 'stale'): DataStatus {
    return this.deps.delisted?.(coin) ? delistedStatus(this.now()) : statusOf(state, this.now());
  }

  /**
   * The market a coin names, read once and shared by every chart and listener: no caller's signal reaches the shared
   * read — one chart leaving never fails it for the others; a failed or empty read is dropped, so the next ask reads
   * again.
   */
  private market(coin: string): Promise<Market | null> {
    let found = this.markets.get(coin);
    if (!found) {
      found = this.deps.market(coin).then((m) => {
        if (!m) this.markets.delete(coin);
        return m;
      });
      found.catch(() => this.markets.delete(coin));
      this.markets.set(coin, found);
    }
    return found;
  }

  async instrument(id: string, options?: { signal?: AbortSignal }): Promise<Instrument> {
    const m = await abortable(this.market(id), options?.signal);
    if (!m) throw new Error(`Hyperliquid lists no market ${JSON.stringify(id)}`);
    // The step at the price now: a market read once keeps its first price, and by a power of ten the venue's step moves.
    return instrumentOf(m, this.deps.perpCtx?.(id)?.markPx ?? m.price);
  }

  async history(request: HistoryRequest, options?: { signal?: AbortSignal }): Promise<HistoryPage> {
    const m = await abortable(this.market(request.instrument), options?.signal);
    if (!m) throw new Error(`Hyperliquid lists no market ${JSON.stringify(request.instrument)}`);
    const span = secondSpanOf(request.resolution);
    // Seconds have no history before the chart opened: no older page, ever.
    const { bars, forward } = span !== null ? { bars: await this.secondsPage(m, span, request), forward: false } : await this.candlePage(m, request, options?.signal);
    const close = Number(bars.at(-1)?.c ?? m.price ?? 0);
    return { bars, more: { forward, backward: false }, gaps: [], display_step: stepAt(close, m.szDecimals), multiplier_version: null, status: this.statusFor(m.coin, 'live') };
  }

  private async candlePage(m: Market, request: HistoryRequest, signal?: AbortSignal): Promise<{ bars: Bar[]; forward: boolean }> {
    const interval = intervalOf(request.resolution);
    const period = periodMs(request.resolution);
    if (!interval || !period) throw new Error('Hyperliquid serves no such interval');
    const now = this.now();
    const span = historyWindow(request, period, now);
    if (!span) return { bars: [], forward: false };
    // A market brought back onto the chart within its forming candle (the pinned markets on Scalp) opens on the
    // page read moments ago: the socket's live candle goes on with the same last candle, so nothing on it is stale.
    const first = request.load === 'init' || request.timestamp === null;
    const key = `${m.coin}|${interval}|${Math.floor(request.limit)}`;
    const kept = first ? this.firstPages.get(key) : undefined;
    if (kept && keptPageFits(kept, period, now)) return { bars: kept.bars.slice(), forward: kept.forward };
    const limit = Math.max(1, Math.floor(request.limit));
    const read = async (again: boolean): Promise<Bar[]> => {
      const res = await (this.deps.fetchImpl ?? (again ? hlFetchTick : hlFetch))(INFO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'candleSnapshot', req: { coin: m.coin, interval, startTime: span.start, endTime: span.end } }),
        cache: 'no-store',
        signal,
      });
      if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
      return parseCandles(await res.json())
        .filter((b) => b.t >= span.start && b.t <= span.end)
        .slice(-limit);
    };
    /* A page up to now — the first, or the newer bars a chart reads after it — the server's first page holds too. */
    const toNow = first || request.load === 'backward';
    const server = toNow && this.deps.serverPage ? () => this.deps.serverPage!(m.coin, request.resolution).then((got) => got.filter((b) => b.t >= span.start && b.t <= span.end).slice(-limit)) : null;
    let bars: Bar[] = [];
    for (let attempt = 0; ; attempt += 1) {
      const pause = CANDLES_AGAIN_MS[attempt];
      try {
        bars = await this.eitherPage(read(attempt > 0), server);
        // An older page may truly hold nothing; a market's first page holds its candles, or the market is minutes old.
        if (bars.length || !first || pause === undefined) break;
      } catch (error) {
        if (signal?.aborted || pause === undefined) throw error;
      }
      await abortable(new Promise<void>((resolve) => this.timers.set(resolve, pause)), signal);
    }
    const forward = hasOlder(bars, span.start, period, now);
    if (first) {
      this.firstPages.delete(key);
      this.firstPages.set(key, { at: now, bars: bars.slice(), forward });
      for (const old of this.firstPages.keys()) if (this.firstPages.size > FIRST_PAGES_KEPT) this.firstPages.delete(old);
    }
    return { bars, forward };
  }

  /**
   * The venue's page — or, when the venue fails, answers nothing, or is still silent after `SERVER_AFTER_MS`, the one
   * RXN's server read: whichever brings candles first. With no server, the venue's alone.
   */
  private async eitherPage(venue: Promise<Bar[]>, server: (() => Promise<Bar[]>) | null): Promise<Bar[]> {
    if (!server) return venue;
    type Outcome = Readonly<{ bars: Bar[] }> | Readonly<{ error: unknown }>;
    const fromVenue: Promise<Outcome> = venue.then(
      (bars) => ({ bars }),
      (error: unknown) => ({ error }),
    );
    const late = new Promise<null>((resolve) => this.timers.set(() => resolve(null), this.deps.venuePaused?.() ? 0 : SERVER_AFTER_MS));
    const early = await Promise.race([fromVenue, late]);
    if (early && 'bars' in early && early.bars.length) return early.bars;
    let asked: Promise<Bar[]> | null = null;
    const fromServer = () => (asked ??= server().catch(() => []));
    /* An outcome of the venue's that has no candles: the server's, if it has them; else the venue's own answer. */
    const settle = async (outcome: Outcome): Promise<Bar[]> => {
      if ('bars' in outcome && outcome.bars.length) return outcome.bars;
      const got = await fromServer();
      if (got.length) return got;
      if ('error' in outcome) throw outcome.error;
      return outcome.bars;
    };
    if (early) return settle(early);
    // The venue is late: the server is asked beside it — again after a pause while it has none and the venue stays
    // silent — and the first with candles stands.
    let venueDone = false;
    void fromVenue.then(() => (venueDone = true));
    const both = (async (): Promise<Bar[]> => {
      for (const pause of [0, ...SERVER_AGAIN_MS]) {
        if (pause) await new Promise<void>((resolve) => this.timers.set(resolve, pause));
        if (venueDone) return [];
        const got = await server().catch(() => [] as Bar[]);
        if (got.length) return got;
      }
      return [];
    })();
    asked = both;
    return new Promise<Bar[]>((resolve, reject) => {
      let open = 2;
      const miss = () => {
        open -= 1;
        if (open === 0) void fromVenue.then(settle).then(resolve, reject);
      };
      void both.then((got) => (got.length ? resolve(got) : miss()));
      void fromVenue.then((outcome) => ('bars' in outcome && outcome.bars.length ? resolve(outcome.bars) : miss()));
    });
  }

  private async secondsPage(m: Market, span: number, request: HistoryRequest): Promise<Bar[]> {
    const release = this.holdTrades(m.coin, () => {});
    try {
      await this.heard(m.coin);
      const all = this.trades.get(m.coin)?.seconds.bars(span) ?? [];
      const limit = Math.max(1, Math.floor(request.limit));
      if (request.load === 'init' || request.timestamp === null) return all.slice(-limit);
      const at = request.timestamp;
      return request.load === 'forward' ? all.filter((b) => b.t < at).slice(-limit) : all.filter((b) => b.t > at).slice(0, limit);
    } finally {
      release();
    }
  }

  /** Waits for a market's first trades (the socket repeats the newest ones when asked), or a few seconds. */
  private heard(coin: string): Promise<void> {
    const entry = this.trades.get(coin);
    if (!entry || entry.heard) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = this.timers.set(resolve, SECONDS_WAIT_MS);
      entry.waiters.push(() => {
        this.timers.clear(timer);
        resolve();
      });
    });
  }

  subscribe(request: LiveRequest, listener: (event: LiveEvent) => void): () => void {
    let stopped = false;
    let dropped = false;
    const emit = (event: LiveEvent) => {
      if (!stopped) listener(event);
    };
    const coin = request.instrument;
    const pacer = new BarPacer((bar) => emit({ type: 'bar', bar, status: this.statusFor(coin, 'live') }), this.timers);
    const socket = this.deps.socket;
    const span = secondSpanOf(request.resolution);
    const interval = intervalOf(request.resolution);
    let release: () => void = () => {};

    if (span !== null) {
      release = this.holdTrades(coin, () => {
        const bars = this.trades.get(coin)?.seconds.bars(span) ?? [];
        // One message may cross a bar's end: the bar before goes out in its last state first, then the new one.
        const before = bars.at(-2);
        const shown = pacer.openShown;
        if (before && shown !== null && before.t >= shown) pacer.push(before);
        const bar = bars.at(-1);
        if (bar) pacer.push(bar);
      });
    } else if (interval) {
      // The socket's candle for a market is asked only once the venue has named it.
      const ask = (): void => {
        this.market(coin)
          .then((m) => {
            if (stopped || !m) return;
            release = socket.hold({ type: 'candle', coin, interval }, (data) => {
              const bar = parseCandle(data);
              if (bar) pacer.push(bar);
            });
          })
          // The venue's list did not answer: the data is stale until it does; asked again a little later.
          .catch(() => {
            emit({ type: 'status', status: this.statusFor(coin, 'stale') });
            this.timers.set(() => {
              if (!stopped) ask();
            }, MARKET_RETRY_MS);
          });
      };
      ask();
    }

    const offState = socket.onState((state: SocketState) => {
      if (state === 'down') {
        dropped = true;
        emit({ type: 'status', status: this.statusFor(coin, 'stale') });
        return;
      }
      if (!dropped) return;
      dropped = false;
      const from = pacer.openShown;
      // Back after a drop: the bars it may have missed are read again.
      // `to` is exclusive and on a whole second, as the contract writes it.
      if (from !== null) emit({ type: 'corrected', correction: { instrument: coin, from, to: Math.ceil(this.now() / 1000) * 1000, reason: 'backfill', at: this.now() } });
      else emit({ type: 'status', status: this.statusFor(coin, 'live') });
    });

    const alive = () => {
      if (stopped) return;
      emit({ type: 'status', status: this.statusFor(coin, socket.up ? 'live' : 'stale') });
      timer = this.timers.set(alive, ALIVE_EVERY_MS);
    };
    let timer = this.timers.set(alive, ALIVE_EVERY_MS);

    return () => {
      stopped = true;
      pacer.stop();
      offState();
      this.timers.clear(timer);
      release();
    };
  }

  /**
   * Hears a market's trades: the newest ones it already holds at once, then each message of the socket. The tick chart,
   * the big trades and the second bars all read them here, from one ask of the socket.
   */
  holdTrades(coin: string, listener: TradeListener): () => void {
    let entry = this.trades.get(coin);
    if (!entry) {
      entry = { coin, seconds: new SecondBars(6), recent: [], seqs: new Map(), next: 0, wholeFrom: -Infinity, broken: false, listeners: new Set(), heard: false, waiters: [], release: null, asking: false, linger: null };
      this.trades.set(coin, entry);
    }
    // The socket's trades are asked once the venue has named the market; a listener that comes back to an entry whose
    // read failed and stopped asks again.
    if (!entry.release && !entry.asking) this.askTrades(entry);
    if (entry.linger !== null) {
      this.timers.clear(entry.linger);
      entry.linger = null;
    }
    entry.listeners.add(listener);
    if (entry.recent.length) listener(entry.recent);
    const held = entry;
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      held.listeners.delete(listener);
      if (held.listeners.size) return;
      held.linger = this.timers.set(() => {
        if (held.listeners.size || this.trades.get(coin) !== held) return;
        held.release?.();
        this.trades.delete(coin);
      }, TRADES_LINGER_MS);
    };
  }

  private askTrades(held: TradesEntry): void {
    const coin = held.coin;
    held.asking = true;
    if (!this.watching) {
      this.watching = true;
      // A drop loses the trades made while the socket was down: what comes after it is whole again from its first message.
      this.deps.socket.onState((state) => {
        if (state === 'down') for (const entry of this.trades.values()) entry.broken = true;
      });
    }
    this.market(coin)
      .then((m) => {
        held.asking = false;
        if (this.trades.get(coin) !== held || !m || held.release) return;
        held.seconds = new SecondBars(m.szDecimals);
        held.release = this.deps.socket.hold({ type: 'trades', coin }, (data) => this.tradesIn(held, parseTrades(data)));
      })
      // The venue's list did not answer: ask again a little later, while someone still listens.
      .catch(() => {
        this.timers.set(() => {
          held.asking = false;
          if (this.trades.get(coin) === held && held.listeners.size && !held.release) this.askTrades(held);
        }, MARKET_RETRY_MS);
      });
  }

  private tradesIn(entry: TradesEntry, trades: readonly Trade[]): void {
    const own = trades.filter((t) => t.coin === entry.coin);
    // The first message after the socket came up (or ever) is the venue's newest stretch: whole from its oldest trade.
    if (own.length && (entry.broken || entry.wholeFrom === -Infinity)) {
      entry.broken = false;
      entry.wholeFrom = own[0]!.t;
    }
    // A trade heard twice — repeated by the socket on a return, or twice in one message — is passed once.
    const known = new Set(entry.recent.map((t) => t.id));
    const fresh = own.filter((t) => {
      if (known.has(t.id)) return false;
      known.add(t.id);
      return true;
    });
    entry.seconds.add(fresh);
    if (fresh.length) {
      for (const t of fresh) entry.seqs.set(t.id, entry.next++);
      const from = this.now() - RECENT_MS;
      const all = [...entry.recent, ...fresh].sort((a, b) => a.t - b.t || a.id - b.id);
      entry.recent = all.filter((t) => t.t >= from).slice(-RECENT_MOST);
      // What went (older than five minutes, or past the most kept) is the front of the sorted list.
      for (const gone of all.slice(0, all.length - entry.recent.length)) entry.seqs.delete(gone.id);
    }
    if (!entry.heard) {
      entry.heard = true;
      for (const wake of entry.waiters.splice(0)) wake();
    }
    if (fresh.length) for (const listener of entry.listeners) listener(fresh);
  }

  /** A perp now: the market data's context; null while it has none for the market. */
  async perp(instrument: string, options?: { signal?: AbortSignal }): Promise<PerpContext | null> {
    if (!this.deps.perpCtx) return null;
    const m = await abortable(this.market(instrument), options?.signal).catch(() => null);
    const ctx = m ? this.deps.perpCtx(instrument) : null;
    if (!ctx) return null;
    this.heardInterest(instrument, ctx);
    return perpContextOf(instrument, ctx, this.now(), this.deps.delisted?.(instrument) === true);
  }

  /** The perp's context each time it changes, at most once a second, the newest last; its time never runs back. */
  subscribePerp(instrument: string, listener: (context: PerpContext) => void): () => void {
    const watch = this.deps.watchCtx;
    if (!watch) return () => {};
    let stopped = false;
    let last = -Infinity;
    let sentAt = -Infinity;
    let pending: Ctx | null = null;
    let timer: unknown = null;
    const send = (ctx: Ctx) => {
      pending = null;
      last = Math.max(this.now(), last);
      sentAt = this.now();
      listener(perpContextOf(instrument, ctx, last, this.deps.delisted?.(instrument) === true));
    };
    const release = watch(instrument, (ctx) => {
      if (stopped) return;
      this.heardInterest(instrument, ctx);
      pending = ctx;
      const wait = sentAt + BAR_EVERY_MS - this.now();
      if (wait <= 0) send(ctx);
      else
        timer ??= this.timers.set(() => {
          timer = null;
          if (!stopped && pending) send(pending);
        }, wait);
    });
    return () => {
      stopped = true;
      if (timer !== null) this.timers.clear(timer);
      release();
    };
  }

  /** The open interest as heard: a new point only when it changed; the point, or null. */
  private heardInterest(coin: string, ctx: Ctx): SeriesPoint | null {
    const list = this.interest.get(coin) ?? [];
    const v = decimal(ctx.openInterest, 8);
    if (list.at(-1)?.v === v) return null;
    const point = { t: Math.max(this.now(), list.at(-1)?.t ?? 0), v };
    list.push(point);
    if (list.length > OI_KEPT) list.splice(0, list.length - OI_KEPT);
    this.interest.set(coin, list);
    return point;
  }

  /** Funding paid and open interest, for a market the market data has a perp context for. */
  async series(instrument: string): Promise<readonly SeriesSpec[]> {
    return this.deps.perpCtx ? seriesSpecsOf(instrument) : [];
  }

  async seriesHistory(request: SeriesRequest, options?: { signal?: AbortSignal }): Promise<SeriesPage> {
    const [coin, kind] = request.series.split('|') as [string, string | undefined];
    const spec = seriesSpecsOf(coin).find((one) => one.id === request.series);
    if (!spec || !kind) throw new Error(`No series ${JSON.stringify(request.series)}`);
    const limit = Math.max(1, Math.min(FUNDING_PAGE, Math.floor(request.limit)));
    const at = request.load === 'init' || request.timestamp === null ? null : request.timestamp;
    const done = (points: readonly SeriesPoint[], forward = false): SeriesPage => ({ spec, points, more: { forward, backward: false }, gaps: [], status: statusOf('live', this.now()) });
    if (kind === 'open_interest') {
      const all = this.interest.get(coin) ?? [];
      return done(at === null ? all.slice(-limit) : request.load === 'forward' ? all.filter((p) => p.t < at).slice(-limit) : all.filter((p) => p.t > at).slice(0, limit));
    }
    /* Payments newer than the newest shown come with the next page read from now: no page forward in time. */
    if (request.load === 'backward') return done([]);
    const end = at === null ? this.now() : at - 1;
    const start = end - limit * HOUR_MS;
    const res = await (this.deps.fetchImpl ?? hlFetch)(INFO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'fundingHistory', coin, startTime: start, endTime: end }),
      cache: 'no-store',
      signal: options?.signal,
    });
    if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
    const points = parseFunding(await res.json(), coin).filter((p) => p.t >= start && p.t <= end);
    /* A page of payments as long as asked may have older ones before it; a shorter one is where the market's history begins. */
    return done(points, points.length >= limit - 1);
  }

  /** The open interest as it changes; funding comes once an hour, read with its page. */
  subscribeSeries(series: string, listener: (point: SeriesPoint, status: ReturnType<typeof statusOf>) => void): () => void {
    const [coin, kind] = series.split('|') as [string, string | undefined];
    const watch = this.deps.watchCtx;
    if (kind !== 'open_interest' || !watch) return () => {};
    let stopped = false;
    const release = watch(coin, (ctx) => {
      if (stopped) return;
      const point = this.heardInterest(coin, ctx);
      if (point) listener(point, statusOf('live', this.now()));
    });
    return () => {
      stopped = true;
      release();
    };
  }

  /** The big trades go to the chart as marks through its props (`ghosts.ts`), not through the source. */
  async marks(): Promise<MarksPage> {
    return { marks: [], status: statusOf('live', this.now()) };
  }

  /**
   * The market's trades as the contract passes them (contract 2.6), from the same ask of the socket as the tick chart's: first
   * the newest stretch the source already holds, whole since the socket last came up (`recent`) — waiting a few seconds
   * for the socket's first message, which repeats the venue's newest trades; then each new trade once, in the stream's
   * order, a late one never. A drop of the socket is a `gap` — the trades made while it was down are lost — and the
   * state comes at least every four seconds, trades or not.
   */
  subscribeTrades(instrument: string, listener: (update: TradesUpdate) => void): () => void {
    const coin = instrument;
    let stopped = false;
    let started = false;
    /** The newest trade passed, its place in the stream; and when it came, on the page's clock. */
    let last: { t: number; seq: number } | null = null;
    let newestAt: number | null = null;
    const socket = this.deps.socket;
    const emit = (update: TradesUpdate) => {
      if (!stopped) listener(update);
    };
    const pass = (trades: readonly Trade[]): MarketTrade[] => {
      const seqs = this.trades.get(coin)?.seqs;
      const out: MarketTrade[] = [];
      for (const trade of trades) {
        const seq = seqs?.get(trade.id);
        if (seq === undefined) continue;
        // Passed already, or late — it would stand before one already passed: never again.
        if (last && (trade.t < last.t || (trade.t === last.t && seq <= last.seq))) continue;
        out.push(marketTradeOf(trade, seq));
        last = { t: trade.t, seq };
      }
      if (out.length) newestAt = this.now();
      return out;
    };
    const state = (): 'live' | 'stale' => (socket.up ? 'live' : 'stale');
    const release = this.holdTrades(coin, (fresh) => {
      if (stopped || !started) return;
      const trades = pass(fresh);
      if (trades.length) emit({ instrument: coin, trades, status: tradesStatus(state(), newestAt, this.now()), recent: false });
    });
    void this.heard(coin).then(() => {
      if (stopped) return;
      const entry = this.trades.get(coin);
      // After a drop the held stretch ends where the socket went down: what comes next is not whole with it, so no past.
      const seqs = entry?.seqs;
      const past = entry && !entry.broken ? entry.recent.filter((t) => t.t >= entry.wholeFrom).sort((a, b) => a.t - b.t || (seqs?.get(a.id) ?? 0) - (seqs?.get(b.id) ?? 0)) : [];
      const trades = pass(past);
      started = true;
      emit({ instrument: coin, trades, status: tradesStatus(state(), newestAt, this.now()), recent: trades.length > 0 });
    });
    const offState = socket.onState((next) => {
      if (stopped || !started || next !== 'down') return;
      emit({ instrument: coin, trades: [], status: tradesStatus('gap', newestAt, this.now()), recent: false });
    });
    const alive = () => {
      if (stopped) return;
      if (started) emit({ instrument: coin, trades: [], status: tradesStatus(state(), newestAt, this.now()), recent: false });
      timer = this.timers.set(alive, TRADES_ALIVE_MS);
    };
    let timer = this.timers.set(alive, TRADES_ALIVE_MS);
    return () => {
      stopped = true;
      offState();
      this.timers.clear(timer);
      release();
    };
  }

  /**
   * The live book on a step (contract 2.6): the venue's grouping that gives the step at the price (or the nearest finer, named
   * in `step`), followed to another when the price crosses a power of ten and the step moves to another grouping; each
   * book with the steps the venue gives at its middle and its cut. The venue's book is renewed while it is live
   * (`BOOK_RENEW_MS`); a drop of the socket, or no whole book for `BOOK_ALIVE_MS`, makes it stale.
   */
  subscribeBook(instrument: string, step: string, listener: (book: DomBook) => void): () => void {
    const hold = this.deps.holdBook;
    const asked = Number(step);
    if (!hold || !(asked > 0)) return () => {};
    const socket = this.deps.socket;
    let stopped = false;
    let release: () => void = () => {};
    let grouping: GroupingId | null = null;
    let following = false;
    let seq = 0;
    let shown: DomBook | null = null;
    let depthAt: number | null = null;
    /** When the newest whole book came (the page's clock), and whether one came since the socket last went down. */
    let depthHeard = -Infinity;
    let depthSinceDrop = false;
    /** Another grouping the books ask for, and how many in a row have. */
    let wants: { id: GroupingId; count: number } | null = null;
    /** When the best prices last came and the newest whole book came (this source's clock), and how old that was on its way. */
    let topStamp: number | null = null;
    let topAt: number | null = null;
    let depthLagMs = 0;
    const skews: number[] = [];
    /*
     * Whether the venue spoke of this market's top on the socket since it last came up — a `bbo`, or a whole book from the
     * socket — and the newest whole book does not disagree with it: then every change of the top comes at once, and a
     * quiet top is as current as the socket's last word.
     */
    let topSinceDrop = false;
    let topStands = true;
    const heard = () => socket.heardAt;
    const freshNow = (): DomFeedTimes => ({ up: socket.up && depthSinceDrop, topAt, depthAt: Number.isFinite(depthHeard) ? depthHeard : null, depthLagMs, followed: socket.up && topSinceDrop && topStands, heardAt: socket.heardAt });
    const live = () => socket.up && depthSinceDrop && this.now() - depthHeard <= BOOK_ALIVE_MS;
    const status = (now: number) => bookStatus(live(), depthHeard, now);
    const send = (plain: DomBook) => {
      const book: FreshBook = { ...plain, fresh: freshNow(), heard };
      shown = book;
      if (!stopped) listener(book);
    };
    const markPrice = () => {
      const ctx = this.deps.perpCtx?.(instrument);
      return ctx ? (ctx.midPx ?? ctx.markPx) : null;
    };
    const onView = (view: BookView): void => {
      if (stopped || view.grouping !== grouping) return;
      const now = this.now();
      const top = view.top && view.top.coin === view.coin ? view.top : null;
      if (top && top.time !== topStamp) {
        topStamp = top.time;
        topAt = now;
        topSinceDrop = socket.up;
        skews.push(now - top.time);
        if (skews.length > SKEW_SAMPLES) skews.shift();
      }
      if (view.depthAt !== depthAt) {
        depthAt = view.depthAt;
        depthHeard = now;
        depthSinceDrop = true;
        depthLagMs = domLag(now, view.depthAt, domSkew(skews));
        if (view.depthBy === 'socket' && socket.up) topSinceDrop = true;
      }
      topStands = view.topStands !== false;
      const middle = bookMiddle(view);
      // The step asked is another grouping's at this price (the price crossed a power of ten): follow it once a few books
      // in a row ask for it — never while following; meanwhile this grouping's book comes, its own step named.
      const wanted = middle !== null ? groupingFor(asked, middle, view.szDecimals) : view.grouping;
      if (wanted === view.grouping) wants = null;
      else if (!following) {
        wants = wants?.id === wanted ? { id: wanted, count: wants.count + 1 } : { id: wanted, count: 1 };
        if (wants.count >= FOLLOW_AFTER) {
          wants = null;
          return follow(wanted);
        }
      }
      const book = domBookOf(view, seq + 1, status(now), markPrice());
      if (!book) return;
      seq += 1;
      send(book);
    };
    const follow = (next: GroupingId): void => {
      following = true;
      release();
      grouping = next;
      release = hold(instrument, next, onView);
      following = false;
    };
    this.market(instrument)
      .then((m) => {
        if (stopped || !m) return;
        follow(groupingFor(asked, markPrice() ?? m.price, m.szDecimals));
      })
      .catch(() => {});
    const offState = socket.onState((next) => {
      if (next !== 'down') return;
      // The book from before the drop is not live again until a whole book comes after it; its top, until the venue
      // speaks of it again.
      depthSinceDrop = false;
      topSinceDrop = false;
      if (shown) send({ ...shown, status: status(this.now()) });
    });
    const renew = () => {
      if (stopped) return;
      // The same book, the venue's as of now while it is live; once it is not, stale — said once, then left to age.
      if (shown && (live() || shown.status.state === 'live')) send({ ...shown, status: status(this.now()) });
      timer = this.timers.set(renew, BOOK_RENEW_MS);
    };
    let timer = this.timers.set(renew, BOOK_RENEW_MS);
    return () => {
      stopped = true;
      offState();
      this.timers.clear(timer);
      release();
    };
  }

  /** One book on a step: the first the live book brings, within a few seconds. */
  async book(instrument: string, step: string, options?: { signal?: AbortSignal }): Promise<DomBook | null> {
    if (!this.deps.holdBook) return null;
    return abortable(
      new Promise<DomBook>((resolve, reject) => {
        let done = false;
        let stop: (() => void) | null = null;
        const finish = (run: () => void) => {
          if (done) return;
          done = true;
          this.timers.clear(timer);
          stop?.();
          run();
        };
        const timer = this.timers.set(() => finish(() => reject(new Error('Hyperliquid sent no book in time'))), BOOK_WAIT_MS);
        stop = this.subscribeBook(instrument, step, (book) => finish(() => resolve(book)));
        if (done) stop();
      }),
      options?.signal,
    );
  }
}
