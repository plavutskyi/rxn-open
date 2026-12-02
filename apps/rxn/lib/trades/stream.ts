import { TradeRing, type ClusterTrade } from '../../engine/cluster.ts';
import type { Trade } from '../chart/hyperliquid.ts';

/**
 * A market's trades for every desk window on the page: one subscription to the venue's `trades` of the coin, however
 * many tapes and footprints read it, and one buffer they all read with their own cursor (`TradeRing`, bounded memory).
 *
 * The stream opens with the venue's last few trades (`recentTrades`) — all a public answer gives of the past — and grows
 * with every trade the socket brings. What happened while the socket was down, or while no window listened, is said as a
 * gap: the trades the venue repeats on its return may cover part of it, never surely all.
 *
 * The first window to listen starts the subscription; the last to leave lets it go a minute later (a window moved or
 * reopened keeps its stream), and the buffer is forgotten a few minutes after that. No DOM, no socket of its own: the
 * page's feed comes in from outside (`hub.ts`), so the same code runs under `node --test`.
 */

export type StreamSource = Readonly<{
  /** The coin's trades as the page's one socket hears them, each once; returns the release. */
  hold(coin: string, listener: (trades: readonly Trade[]) => void): () => void;
  /** The venue's last trades of the coin, read once. */
  recent(coin: string): Promise<readonly Trade[]>;
  /** Hears the socket drop and return; returns the stop. */
  onState?(listener: (state: 'open' | 'down') => void): () => void;
  now(): number;
  setTimer(run: () => void, ms: number): unknown;
  clearTimer(timer: unknown): void;
}>;

/** `waiting` — nothing heard yet; `live` — the socket brings the trades; `down` — the socket dropped and comes back by itself. */
export type StreamState = 'waiting' | 'live' | 'down';

/** A stretch the stream may miss trades of: the socket was down, or no window listened. */
export type Gap = Readonly<{ from: number; to: number }>;

/** How long the subscription outlives the last window. */
export const LINGER_MS = 60_000;
/** How long the buffer outlives the subscription, for a window opened again on the same market. */
export const FORGET_MS = 5 * 60_000;
/** Gaps remembered: the oldest go. */
export const GAPS_KEPT = 64;

export const toCluster = (t: Trade): ClusterTrade => ({ id: t.id, time: t.t, price: t.price, size: t.size, side: t.side, order: t.hash });

export class TradeStream {
  readonly coin: string;
  readonly ring: TradeRing;
  state: StreamState = 'waiting';
  /** The moment the stream is whole from: the oldest trade heard when it started; null before any. */
  wholeFrom: number | null = null;
  readonly gaps: Gap[] = [];
  /** Grows whenever anything a window draws changes. */
  version = 0;
  /** Called once the buffer is forgotten — the page drops the stream. */
  onForget: (() => void) | null = null;
  private readonly source: StreamSource;
  private readonly listeners = new Set<() => void>();
  private release: (() => void) | null = null;
  private stopState: (() => void) | null = null;
  private lingerTimer: unknown = null;
  private forgetTimer: unknown = null;
  private downAt: number | null = null;
  private releasedAt: number | null = null;
  private started = false;

  constructor(coin: string, source: StreamSource, capacity?: number) {
    this.coin = coin;
    this.source = source;
    this.ring = new TradeRing(capacity);
  }

  /** Whether the subscription is held now. */
  get holding(): boolean {
    return this.release !== null;
  }

  get listening(): number {
    return this.listeners.size;
  }

  /** A window listens: it hears every change until the returned stop. The first one starts the subscription. */
  listen(listener: () => void): () => void {
    this.listeners.add(listener);
    this.cancelTimers();
    if (!this.release) this.start();
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      this.listeners.delete(listener);
      if (!this.listeners.size) this.lingerTimer = this.source.setTimer(() => this.letGo(), LINGER_MS);
    };
  }

  /** Takes trades in: from the socket, or the venue's last trades. Returns how many were new. */
  take(trades: readonly Trade[]): number {
    let added = 0;
    for (const t of trades) if (t.coin === this.coin && this.ring.push(toCluster(t))) added += 1;
    if (added) {
      /* The venue's last trades, read after the socket's first, reach further back: still one unbroken stretch. */
      if (this.wholeFrom === null || !this.gaps.length) this.wholeFrom = this.ring.firstTime;
      if (this.state === 'waiting') this.state = 'live';
      this.bump();
    }
    return added;
  }

  private start(): void {
    const now = this.source.now();
    if (this.releasedAt !== null && this.ring.size) this.gap(this.releasedAt, now);
    this.releasedAt = null;
    this.release = this.source.hold(this.coin, (trades) => this.take(trades));
    this.stopState =
      this.source.onState?.((state) => {
        if (state === 'down') {
          if (this.downAt === null) this.downAt = this.source.now();
          if (this.state !== 'down') {
            this.state = 'down';
            this.bump();
          }
          return;
        }
        if (this.downAt !== null) this.gap(this.downAt, this.source.now());
        this.downAt = null;
        if (this.state === 'down') {
          this.state = this.ring.size ? 'live' : 'waiting';
          this.bump();
        }
      }) ?? null;
    if (!this.started) {
      this.started = true;
      this.source.recent(this.coin).then(
        (trades) => this.take(trades),
        () => undefined,
      );
    }
  }

  private letGo(): void {
    this.lingerTimer = null;
    if (this.listeners.size) return;
    this.release?.();
    this.release = null;
    this.stopState?.();
    this.stopState = null;
    if (this.downAt !== null) this.gap(this.downAt, this.source.now());
    this.downAt = null;
    this.releasedAt = this.source.now();
    this.forgetTimer = this.source.setTimer(() => {
      this.forgetTimer = null;
      if (!this.listeners.size) this.onForget?.();
    }, FORGET_MS);
  }

  private gap(from: number, to: number): void {
    if (!(to > from)) return;
    this.gaps.push({ from, to });
    if (this.gaps.length > GAPS_KEPT) this.gaps.shift();
    this.bump();
  }

  private cancelTimers(): void {
    if (this.lingerTimer !== null) this.source.clearTimer(this.lingerTimer);
    if (this.forgetTimer !== null) this.source.clearTimer(this.forgetTimer);
    this.lingerTimer = null;
    this.forgetTimer = null;
  }

  private bump(): void {
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }
}
