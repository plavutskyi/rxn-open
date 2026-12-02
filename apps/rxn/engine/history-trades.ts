/**
 * The trade recorder: one socket to Hyperliquid for every market, every trade
 * kept with its time, id, price, size and the side that took liquidity — no
 * addresses — and each minute counted from them (open, high, low, close,
 * what buyers and sellers took).
 *
 * Trades can't be read back later: what the recorder did not hear is gone. So
 * it says exactly what it heard:
 * - a market is covered from the moment its subscription was confirmed;
 * - a lost connection is a gap from the moment it was lost to the moment the
 *   market is confirmed again — the trades Hyperliquid repeats on
 *   resubscribing are kept (once) but do not close the gap;
 * - a stop — a redeploy, a crash — is a gap from the last heartbeat to the
 *   next confirmation (heartbeats every 30 s, so a gap is never claimed short);
 * - a socket silent for a minute is taken as lost;
 * - trades heard but not written (the database away for long) are dropped
 *   past a bound, and the stretch they covered is a gap too;
 * - a heartbeat claims coverage only up to the last write that succeeded.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { CollectorLog } from "./history-collector.ts";
import { MINUTE_MS, type Checkpoint, type HistoryStore, type RecordedGap, type Trade } from "./history-store.ts";

/** What the recorder needs of a socket: the browser's and Node's `WebSocket` both fit. */
export type SocketLike = {
  send(data: string): void;
  close(): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
};

export type TradeRecorderOptions = Readonly<{
  store: HistoryStore;
  /** The markets to record now — read again on every reconnect and every `refresh()`. */
  coins: () => readonly string[];
  open?: () => SocketLike;
  now?: () => number;
  log?: CollectorLog;
  /** Trades older than this are removed — only when the owner of the database set it; null keeps every trade. */
  keepDays?: number | null;
  timers?: Readonly<{ every(ms: number, run: () => void): () => void; after(ms: number, run: () => void): () => void }>;
}>;

const HL_WS = "wss://api.hyperliquid.xyz/ws";
const FLUSH_MS = 1_000;
const HEARTBEAT_MS = 30_000;
const SILENT_MS = 60_000;
const MINUTES_MS = 60_000;
const PRUNE_MS = 60 * MINUTE_MS;
const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;
/** Trades kept in memory while the database is away — a few minutes of every market; older ones are dropped and said as a gap. */
const BUFFER_MAX = 200_000;
/** A subscription not confirmed is sent again no sooner than this. */
const RESUBSCRIBE_MS = 60_000;
/** After a long stop the minutes are counted again from where the trades end, but no further back than this. */
const MINUTES_BACK_MS = 24 * 60 * MINUTE_MS;
const MINUTES_SLICE_MS = 30 * MINUTE_MS;

const num = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** Hyperliquid's `trades` message: every well-formed trade, addresses dropped. */
export function parseTrades(data: unknown): readonly Trade[] {
  if (!Array.isArray(data)) return [];
  const out: Trade[] = [];
  for (const raw of data) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const time = num(row.time);
    const tid = num(row.tid);
    const px = num(row.px);
    const sz = num(row.sz);
    if (typeof row.coin !== "string" || time === null || tid === null || !Number.isSafeInteger(tid) || px === null || px <= 0 || sz === null || sz <= 0 || (row.side !== "B" && row.side !== "A") || typeof row.hash !== "string") continue;
    out.push({ coin: row.coin, time, tid, px, sz, side: row.side, hash: row.hash });
  }
  return out;
}

const defaultTimers = {
  every(ms: number, run: () => void) {
    const timer = setInterval(run, ms);
    return () => clearInterval(timer);
  },
  after(ms: number, run: () => void) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

export class TradeRecorder {
  private readonly store: HistoryStore;
  private readonly coins: () => readonly string[];
  private readonly open: () => SocketLike;
  private readonly now: () => number;
  private readonly log: CollectorLog;
  private readonly keepMs: number | null;
  private readonly timers: NonNullable<TradeRecorderOptions["timers"]>;

  private socket: SocketLike | null = null;
  private stopped = true;
  private attempt = 0;
  private heardAt = 0;
  private buffer: Trade[] = [];
  private flushing: Promise<void> = Promise.resolve();
  /** Every trade heard before this moment is written. */
  private flushedAt = 0;
  /** Gaps the database did not take yet: written again with the next flush. */
  private pendingGaps: RecordedGap[] = [];
  private readonly sentAt = new Map<string, number>();
  private retry: (() => void) | null = null;
  private readonly stops: (() => void)[] = [];
  /** Per market: covered since, the newest trade heard, when the connection was lost (null — connected). */
  private readonly state = new Map<string, { coveredFrom: number; last: number | null; lostAt: number | null; confirmed: boolean; stopped: boolean }>();
  private aggregatedTo = 0;

  constructor(options: TradeRecorderOptions) {
    this.store = options.store;
    this.coins = options.coins;
    this.open = options.open ?? (() => new WebSocket(HL_WS) as unknown as SocketLike);
    this.now = options.now ?? Date.now;
    this.log = options.log ?? (() => undefined);
    this.keepMs = options.keepDays && options.keepDays > 0 ? options.keepDays * 24 * 60 * MINUTE_MS : null;
    this.timers = options.timers ?? defaultTimers;
  }

  /** Starts listening: the checkpoints read first, so a stop before is a gap from its last heartbeat. */
  async start(): Promise<void> {
    if (!this.stopped) return;
    this.stopped = false;
    const now = this.now();
    for (const checkpoint of await this.store.listCheckpoints("trades")) {
      if (checkpoint.venue !== "hyperliquid" || checkpoint.coveredFrom === null) continue;
      /* Not connected yet: the stop runs on until the market is confirmed again. */
      this.state.set(checkpoint.coin, { coveredFrom: checkpoint.coveredFrom, last: checkpoint.lastTime, lostAt: Math.min(checkpoint.heartbeatAt, now), confirmed: false, stopped: true });
    }
    /* The minutes from where the kept trades end — a stop may have left the last of them uncounted. */
    const ends = [...this.state.values()].map((state) => state.last).filter((last): last is number => last !== null);
    const from = ends.length ? Math.max(Math.min(...ends), now - MINUTES_BACK_MS) : now - 5 * MINUTE_MS;
    this.aggregatedTo = Math.floor(Math.min(from, now - 5 * MINUTE_MS) / MINUTE_MS) * MINUTE_MS;
    this.stops.push(
      this.timers.every(FLUSH_MS, () => void this.flush()),
      this.timers.every(HEARTBEAT_MS, () => void this.heartbeat()),
      this.timers.every(MINUTES_MS, () => void this.minutes()),
      this.timers.every(HEARTBEAT_MS, () => this.watch()),
    );
    if (this.keepMs !== null) this.stops.push(this.timers.every(PRUNE_MS, () => void this.prune()));
    this.connect();
  }

  /** Every market of `coins()` not subscribed yet is subscribed now (a new listing). */
  refresh(): void {
    if (!this.socket || this.heardAt === 0) return;
    const now = this.now();
    for (const coin of this.coins()) if (!this.state.get(coin)?.confirmed && now - (this.sentAt.get(coin) ?? 0) >= RESUBSCRIBE_MS) this.subscribe(coin);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    for (const stop of this.stops.splice(0)) stop();
    this.retry?.();
    this.retry = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    await this.flush();
    await this.heartbeat();
  }

  private connect(): void {
    if (this.stopped) return;
    let socket: SocketLike;
    try {
      socket = this.open();
    } catch (error) {
      this.log("trades-open-failed", { error: String(error) });
      this.reconnectLater();
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      this.heardAt = this.now();
      this.attempt = 0;
      for (const coin of this.coins()) this.subscribe(coin);
      this.log("trades-connected", { markets: this.coins().length });
    };
    socket.onmessage = (event) => this.message(event.data);
    socket.onerror = () => undefined;
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.lost();
      this.reconnectLater();
    };
  }

  private subscribe(coin: string): void {
    this.sentAt.set(coin, this.now());
    try {
      this.socket?.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin } }));
    } catch {
      /* The socket is going: its close brings a reconnect. */
    }
  }

  private message(raw: unknown): void {
    const now = this.now();
    this.heardAt = now;
    let body: { channel?: unknown; data?: unknown };
    try {
      body = JSON.parse(typeof raw === "string" ? raw : String(raw));
    } catch {
      return;
    }
    if (body.channel === "subscriptionResponse") {
      const subscription = (body.data as { subscription?: { type?: unknown; coin?: unknown } } | undefined)?.subscription;
      if (subscription?.type === "trades" && typeof subscription.coin === "string") this.confirmed(subscription.coin, now);
      return;
    }
    if (body.channel !== "trades") return;
    for (const trade of parseTrades(body.data)) {
      this.buffer.push(trade);
      const state = this.state.get(trade.coin);
      if (state && (state.last === null || trade.time > state.last)) state.last = trade.time;
    }
  }

  /** A market heard again: a gap that was open closes here. */
  private confirmed(coin: string, now: number): void {
    const state = this.state.get(coin);
    if (!state) {
      this.state.set(coin, { coveredFrom: now, last: null, lostAt: null, confirmed: true, stopped: false });
      return;
    }
    if (state.lostAt !== null && now > state.lostAt) void this.saveGap({ stream: "trades", venue: "hyperliquid", coin, from: state.lostAt, to: now, reason: state.stopped ? "stopped" : "disconnected" });
    state.lostAt = null;
    state.confirmed = true;
    state.stopped = false;
  }

  private lost(): void {
    const now = this.now();
    for (const state of this.state.values()) {
      if (state.lostAt === null) state.lostAt = now;
      state.confirmed = false;
    }
    this.socket = null;
    this.heardAt = 0;
    this.log("trades-lost", { markets: this.state.size });
  }

  private reconnectLater(): void {
    if (this.stopped) return;
    const wait = BACKOFF_MS[Math.min(this.attempt, BACKOFF_MS.length - 1)];
    this.attempt += 1;
    this.retry?.();
    this.retry = this.timers.after(wait, () => {
      this.retry = null;
      this.connect();
    });
  }

  /** A gap kept; the database away — kept for the next flush, never lost. */
  private async saveGap(gap: RecordedGap): Promise<void> {
    try {
      await this.store.writeGap(gap);
    } catch (error) {
      this.pendingGaps.push(gap);
      this.log("trades-gap-failed", { coin: gap.coin, error: String(error) });
    }
  }

  /** Silent too long: the socket is taken as lost and opened again. A ping keeps a quiet one alive. */
  private watch(): void {
    if (!this.socket || this.heardAt === 0) return;
    if (this.now() - this.heardAt >= SILENT_MS) {
      const socket = this.socket;
      this.lost();
      socket.close();
      this.reconnectLater();
      return;
    }
    try {
      this.socket.send(JSON.stringify({ method: "ping" }));
    } catch {
      /* Its close brings a reconnect. */
    }
  }

  /** One write at a time: while one is on its way, the next caller waits for it rather than queueing another. */
  private flushPending = false;
  private flush(): Promise<void> {
    if (this.flushPending) return this.flushing;
    this.flushPending = true;
    this.flushing = this.flushing.then(async () => {
      this.flushPending = false;
      const at = this.now();
      if (this.pendingGaps.length) {
        const gaps = this.pendingGaps;
        this.pendingGaps = [];
        for (const gap of gaps) await this.saveGap(gap);
      }
      if (!this.buffer.length) {
        this.flushedAt = at;
        return;
      }
      const batch = this.buffer;
      this.buffer = [];
      try {
        await this.store.writeTrades(batch);
        this.flushedAt = at;
      } catch (error) {
        /* Kept for the next try, a few minutes' worth: past that the oldest are dropped, and the stretch they covered is a gap. */
        const kept = batch.concat(this.buffer);
        const cut = Math.max(0, kept.length - BUFFER_MAX);
        this.buffer = kept.slice(cut);
        if (cut) this.dropped(kept.slice(0, cut));
        this.log("trades-write-failed", { trades: batch.length, dropped: cut, error: String(error) });
      }
    });
    return this.flushing;
  }

  /** Trades dropped unwritten: per market, from the first to just after the last of them, a gap. */
  private dropped(trades: readonly Trade[]): void {
    const spans = new Map<string, [number, number]>();
    for (const trade of trades) {
      const span = spans.get(trade.coin);
      if (span) {
        span[0] = Math.min(span[0], trade.time);
        span[1] = Math.max(span[1], trade.time + 1);
      } else spans.set(trade.coin, [trade.time, trade.time + 1]);
    }
    for (const [coin, [from, to]] of spans) this.pendingGaps.push({ stream: "trades", venue: "hyperliquid", coin, from, to, reason: "unwritten" });
  }

  /** Coverage is claimed up to the last write that succeeded: after a crash, the stop's gap starts no later than that. */
  private async heartbeat(): Promise<void> {
    await this.flush();
    const at = this.flushedAt;
    if (!at) return;
    for (const [coin, state] of this.state) {
      if (!state.confirmed) continue;
      const checkpoint: Checkpoint = { stream: "trades", venue: "hyperliquid", coin, coveredFrom: state.coveredFrom, lastTime: state.last, heartbeatAt: at, status: "ok", error: null };
      try {
        await this.store.writeCheckpoint(checkpoint);
      } catch (error) {
        this.log("trades-heartbeat-failed", { error: String(error) });
        return;
      }
    }
  }

  /** The minutes that closed since the last count, and the two before them — a late batch lands in them too. */
  private async minutes(): Promise<void> {
    await this.flush();
    /* Only minutes whose trades are all written: none still waiting in memory. */
    const oldest = this.buffer.reduce((min, trade) => Math.min(min, trade.time), Infinity);
    const to = Math.floor(Math.min(this.now(), this.flushedAt || this.now(), oldest) / MINUTE_MS) * MINUTE_MS;
    let from = Math.min(this.aggregatedTo, to - 3 * MINUTE_MS);
    /* A long catch-up goes half an hour at a time, so no single count runs for long. */
    while (from < to) {
      const end = Math.min(to, from + MINUTES_SLICE_MS);
      try {
        await this.store.aggregateMinutes(from, end);
      } catch (error) {
        this.log("trades-minutes-failed", { error: String(error) });
        return;
      }
      this.aggregatedTo = Math.max(this.aggregatedTo, end);
      from = end;
    }
  }

  private async prune(): Promise<void> {
    if (this.keepMs === null) return;
    try {
      const removed = await this.store.pruneTrades(this.now() - this.keepMs);
      if (removed) this.log("trades-pruned", { removed });
    } catch (error) {
      this.log("trades-prune-failed", { error: String(error) });
    }
  }
}
