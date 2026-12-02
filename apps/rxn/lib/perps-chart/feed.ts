import { takers, type Trade } from '../chart/hyperliquid.ts';
import { appendStep, nextOffset, PLAYBACK_DELAY_MS, trimSteps, type Step } from './ease.ts';
import type { FeedState, MarketFill } from './fill.ts';

/**
 * The browser's side of the tick chart (on Hyperliquid’s socket): one feed per market however
 * many tick charts and tapes show it. The market's trades come from the chart feed's one ask of the socket
 * (`lib/chart/feed.ts`); each trade's price becomes a step of the line on the playback clock, and each taker order a
 * dot — big ones ringed and listed on the tape. RXN hears every block as Hyperliquid pushes it, and asks no server of
 * its own.
 */

/** The trades the feed takes: Hyperliquid's own, as `lib/chart/hyperliquid.ts` parses them. */
export type FeedTrade = Trade;

/** What a market's numbers say about it: its price step, its day's volume and the size of a big trade there. */
export type MarketFacts = Readonly<{ tickUsd: number | null; dayVolumeUsd: number | null; bigTradeUsd: number }>;

export type FeedSnapshot = Readonly<{
  symbol: string;
  state: FeedState;
  /** The line, on the playback clock (browser ms). */
  steps: readonly Step[];
  /** The newest price traded — the price tag's figure, never an eased one. */
  mark: number | null;
  /** Oldest first, on the playback clock; `at` is the venue's own time of the trade. */
  fills: readonly (MarketFill & { at: number })[];
  market: MarketFacts | null;
  /** Bumped on every change, for React's store hook. */
  version: number;
}>;

export type FeedDeps = Readonly<{
  /** Hears the market's trades until the returned release (`chartFeed().holdTrades`). */
  holdTrades: (coin: string, listener: (trades: readonly FeedTrade[]) => void) => () => void;
  /** Whether the socket is up now; while it is down the last trades stay and the state says stale. */
  up?: () => boolean;
  /** The market's facts as the page knows them now. */
  facts?: () => MarketFacts | null;
  /** The venue's last trades before the page heard any (`recentTrades`): a tick line opens on them, never on nothing. */
  recent?: (symbol: string) => Promise<readonly FeedTrade[]>;
  now?: () => number;
}>;

/** History kept, ms: five minutes. */
export const KEEP_MS = 5 * 60_000;
/** A trade older than this on arrival is a repeat of the past (the socket's first message): it never sets the clock. */
const STALE_TRADE_MS = 10_000;

export class TickFeed {
  readonly symbol: string;
  private snap: FeedSnapshot;
  private readonly listeners = new Set<() => void>();
  private offset: number | null = null;
  private readonly seen = new Set<number>();
  private release: (() => void) | null = null;
  private readonly deps: FeedDeps;

  constructor(symbol: string, deps: FeedDeps) {
    this.symbol = symbol;
    this.deps = deps;
    this.snap = { symbol, state: 'cold', steps: [], mark: null, fills: [], market: deps.facts?.() ?? null, version: 0 };
  }

  private now = (): number => (this.deps.now ?? Date.now)();

  get snapshot(): FeedSnapshot {
    return this.snap;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): FeedSnapshot => this.snap;

  /**
   * Trades folded in: the browser's clock against the venue's from the freshest trade (an old one repeated on a reconnect
   * never moves it), each new price a step on the playback clock, each trade a dot. A trade heard twice counts once.
   */
  ingest(trades: readonly FeedTrade[], clientNow = this.now()): void {
    const fresh = trades.filter((t) => !this.seen.has(t.id)).sort((a, b) => a.t - b.t || a.id - b.id);
    if (!fresh.length) return;
    for (const t of fresh) this.seen.add(t.id);
    if (this.seen.size > 20_000) for (const id of [...this.seen].slice(0, 10_000)) this.seen.delete(id);
    const newest = fresh[fresh.length - 1]!.t;
    if (clientNow - newest - (this.offset ?? 0) < STALE_TRADE_MS) this.offset = nextOffset(this.offset, clientNow, newest);
    const offset = this.offset ?? 0;
    let steps = this.snap.steps as Step[];
    let mark = this.snap.mark;
    for (const t of fresh) {
      steps = appendStep(steps, t.t + offset, t.price);
      mark = t.price;
    }
    const keepFrom = clientNow - PLAYBACK_DELAY_MS - KEEP_MS;
    steps = trimSteps(steps, keepFrom);
    const added = takers(fresh).map((t) => ({ id: String(t.id), at: t.t, t: t.t + offset, price: t.price, usd: t.price * t.size, side: t.side }));
    // Trades come in order: appended as they are; only one that lands before the newest kept is sorted in.
    const kept = this.snap.fills[0] && this.snap.fills[0].t < keepFrom ? this.snap.fills.filter((f) => f.t >= keepFrom) : this.snap.fills;
    const last = kept.at(-1);
    const fills = !last || added[0]!.t >= last.t ? [...kept, ...added] : [...kept, ...added].sort((a, b) => a.t - b.t);
    this.snap = { symbol: this.symbol, state: 'live', steps, mark, fills, market: this.deps.facts?.() ?? this.snap.market, version: this.snap.version + 1 };
    for (const listener of this.listeners) listener();
  }

  /** The venue's last trades laid before what the socket brought: only those older than its first trade, each heard once. */
  seed(trades: readonly FeedTrade[], clientNow = this.now()): void {
    if (this.snap.steps.length === 0) return this.ingest(trades, clientNow);
    const first = this.snap.fills[0]?.at ?? Infinity;
    const offset = this.offset ?? 0;
    const older = trades.filter((t) => !this.seen.has(t.id) && t.t < first && t.t + offset < this.snap.steps[0]!.t).sort((a, b) => a.t - b.t || a.id - b.id);
    if (!older.length) return;
    for (const t of older) this.seen.add(t.id);
    let lead: Step[] = [];
    for (const t of older) lead = appendStep(lead, t.t + offset, t.price);
    const head = this.snap.steps[0]!;
    const steps = [...lead, lead.at(-1)!.p === head.p ? head : { ...head, from: lead.at(-1)!.p }, ...this.snap.steps.slice(1)];
    const fills = [...takers(older).map((t) => ({ id: String(t.id), at: t.t, t: t.t + offset, price: t.price, usd: t.price * t.size, side: t.side })), ...this.snap.fills];
    this.snap = { ...this.snap, steps, fills, version: this.snap.version + 1 };
    for (const listener of this.listeners) listener();
  }

  /** The socket's state and the market's facts looked at again: a drop makes the last trades stale, a return live. */
  refresh(): void {
    const up = this.deps.up?.() ?? true;
    const state: FeedState = this.snap.mark === null ? 'cold' : up ? 'live' : 'stale';
    const market = this.deps.facts?.() ?? this.snap.market;
    if (state === this.snap.state && market?.bigTradeUsd === this.snap.market?.bigTradeUsd && market?.dayVolumeUsd === this.snap.market?.dayVolumeUsd) return;
    this.snap = { ...this.snap, state, market, version: this.snap.version + 1 };
    for (const listener of this.listeners) listener();
  }

  start(): void {
    if (this.release) return;
    this.release = this.deps.holdTrades(this.symbol, (trades) => this.ingest(trades));
    // The venue's last trades open the line: before the socket has spoken, as trades; after, only those older than its
    // first, laid before it — never an old price at the head.
    this.deps.recent?.(this.symbol).then(
      (trades) => this.release && trades.length && this.seed(trades),
      () => {},
    );
  }

  stop(): void {
    this.release?.();
    this.release = null;
  }
}

const feeds = new Map<string, { feed: TickFeed; users: number; timer: ReturnType<typeof setInterval> | null }>();

/** How often a held feed looks at the socket's state and the market's day. */
const REFRESH_MS = 2_000;

/** The market's one feed, started on first use; `release` stops it when its last chart or tape goes. */
export function holdFeed(symbol: string, deps: FeedDeps): Readonly<{ feed: TickFeed; release: () => void }> {
  let entry = feeds.get(symbol);
  if (!entry) {
    const feed = new TickFeed(symbol, deps);
    entry = { feed, users: 0, timer: typeof window === 'undefined' ? null : setInterval(() => feed.refresh(), REFRESH_MS) };
    feeds.set(symbol, entry);
  }
  entry.users += 1;
  entry.feed.start();
  const held = entry;
  let released = false;
  return {
    feed: held.feed,
    release: () => {
      if (released) return;
      released = true;
      held.users -= 1;
      if (held.users > 0) return;
      held.feed.stop();
      if (held.timer) clearInterval(held.timer);
      if (feeds.get(symbol) === held) feeds.delete(symbol);
    },
  };
}
