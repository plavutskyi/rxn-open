/**
 * The market-data layer of futures: one socket to
 * Hyperliquid for a tab, one subscription per stream for every block that
 * reads it, a snapshot and then deltas, the age of every stream in
 * milliseconds, and a socket that comes back by itself.
 *
 * This module is the hub alone — no DOM, no Worker: the socket, the clock and
 * the timers come in from outside, so the same code runs in the tab's Web
 * Worker (`app/arc/workspace/futures/feed.worker.ts`), on the page's own
 * thread where a worker cannot start, and under `node --test`.
 *
 * What Hyperliquid's socket does, as documented (for-developers/api/websocket)
 * and as it answered on 2026-10-10:
 * - a second subscription to the same stream is refused («Already
 *   subscribed»), so every stream is subscribed once and counted;
 * - it closes a connection it has sent nothing to for 60 s — a ping keeps it;
 * - `l2Book`, `bbo`, `allMids`, `activeAssetCtx`, `clearinghouseState` and
 *   `spotState` push the whole state each time («state» streams: the last one
 *   is the truth); `trades`, `candle`, `orderUpdates`, `userEvents` (channel
 *   `user`) and `userFills` push what changed («delta» streams), `userFills`
 *   with a first message marked `isSnapshot`;
 * - `orderUpdates` and `userEvents` do not name the user they are about, so a
 *   tab follows one address on them at a time;
 * - one address of the internet: 10 sockets, 30 new ones a minute, 10 users
 *   across user streams.
 *
 * After a break (the socket dropped, or the tab was put to rest) every stream
 * is subscribed again and its listeners hear «reset» first: what happened in
 * between is not in the deltas, so a listener that keeps a history takes a
 * fresh snapshot. State streams need nothing — their next message is one.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const HL_FEED_URL = "wss://api.hyperliquid.xyz/ws";

export const CANDLE_INTERVALS = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "8h", "12h", "1d", "3d", "1w", "1M"] as const;
export type CandleInterval = (typeof CANDLE_INTERVALS)[number];

export type FeedSub =
  | Readonly<{ type: "allMids" }>
  | Readonly<{ type: "l2Book"; coin: string; nSigFigs?: number | null; mantissa?: number | null }>
  | Readonly<{ type: "trades"; coin: string }>
  /** The best bid and ask with their sizes, every block — the book's top between its full messages. */
  | Readonly<{ type: "bbo"; coin: string }>
  | Readonly<{ type: "candle"; coin: string; interval: CandleInterval }>
  | Readonly<{ type: "activeAssetCtx"; coin: string }>
  | Readonly<{ type: "orderUpdates"; user: string }>
  | Readonly<{ type: "userEvents"; user: string }>
  | Readonly<{ type: "userFills"; user: string }>
  /**
   * An account's margin and positions on one perp dex: Hyperliquid's own markets without `dex` (or with `""`), a HIP-3
   * dex by its name («xyz»).
   */
  | Readonly<{ type: "clearinghouseState"; user: string; dex?: string }>
  | Readonly<{ type: "spotState"; user: string }>;

export type FeedType = FeedSub["type"];

const STATE_TYPES: ReadonlySet<FeedType> = new Set(["allMids", "l2Book", "bbo", "activeAssetCtx", "clearinghouseState", "spotState"]);
/** Streams whose messages do not say whose they are: one address at a time on each. */
const UNNAMED_USER_TYPES: ReadonlySet<FeedType> = new Set(["orderUpdates", "userEvents"]);

/** Whether each message of the stream is the whole state («state») or what changed («delta»). */
export function feedKind(type: FeedType): "state" | "delta" {
  return STATE_TYPES.has(type) ? "state" : "delta";
}

const ADDRESS = /^0x[0-9a-f]{40}$/;
/* Hyperliquid's coin names: «BTC», «kPEPE», «@107», «xyz:NVDA». */
const COIN = /^[A-Za-z0-9@:._-]{1,40}$/;
/* A HIP-3 dex's name, as `perpDexs` lists it: «xyz», «flx». */
const DEX = /^[a-z0-9]{1,16}$/;

export class FeedError extends Error {
  readonly code: "INVALID" | "CONFLICT" | "ONE_USER";
  constructor(code: "INVALID" | "CONFLICT" | "ONE_USER", message: string) {
    super(message);
    this.code = code;
  }
}

/** The stream's name in this layer: one per stream, whatever asks for it. */
export function feedKey(sub: FeedSub): string {
  switch (sub.type) {
    case "allMids":
      return "allMids";
    case "l2Book":
    case "bbo":
    case "trades":
    case "activeAssetCtx":
      return `${sub.type}:${sub.coin}`;
    case "candle":
      return `candle:${sub.coin}:${sub.interval}`;
    case "clearinghouseState":
      /* Hyperliquid's own dex keeps the key it always had; a HIP-3 dex is a stream of its own. */
      return sub.dex ? `clearinghouseState:${sub.user.toLowerCase()}:${sub.dex}` : `clearinghouseState:${sub.user.toLowerCase()}`;
    default:
      return `${sub.type}:${sub.user.toLowerCase()}`;
  }
}

/** The subscription exactly as it goes to Hyperliquid; throws `FeedError("INVALID")` on anything malformed. */
export function wireSubscription(sub: FeedSub): Record<string, unknown> {
  switch (sub.type) {
    case "allMids":
      return { type: "allMids" };
    case "l2Book": {
      if (!COIN.test(sub.coin)) throw new FeedError("INVALID", "coin");
      const wire: Record<string, unknown> = { type: "l2Book", coin: sub.coin };
      if (sub.nSigFigs !== undefined && sub.nSigFigs !== null) {
        if (![2, 3, 4, 5].includes(sub.nSigFigs)) throw new FeedError("INVALID", "nSigFigs");
        wire.nSigFigs = sub.nSigFigs;
      }
      if (sub.mantissa !== undefined && sub.mantissa !== null) {
        if (![2, 5].includes(sub.mantissa) || wire.nSigFigs !== 5) throw new FeedError("INVALID", "mantissa");
        wire.mantissa = sub.mantissa;
      }
      return wire;
    }
    case "trades":
    case "bbo":
    case "activeAssetCtx":
      if (!COIN.test(sub.coin)) throw new FeedError("INVALID", "coin");
      return { type: sub.type, coin: sub.coin };
    case "candle":
      if (!COIN.test(sub.coin)) throw new FeedError("INVALID", "coin");
      if (!(CANDLE_INTERVALS as readonly string[]).includes(sub.interval)) throw new FeedError("INVALID", "interval");
      return { type: "candle", coin: sub.coin, interval: sub.interval };
    case "clearinghouseState": {
      const user = sub.user.toLowerCase();
      if (!ADDRESS.test(user)) throw new FeedError("INVALID", "user");
      const dex = sub.dex ?? "";
      if (dex !== "" && !DEX.test(dex)) throw new FeedError("INVALID", "dex");
      return { type: "clearinghouseState", user, dex };
    }
    default: {
      const user = sub.user.toLowerCase();
      if (!ADDRESS.test(user)) throw new FeedError("INVALID", "user");
      return { type: sub.type, user };
    }
  }
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

/**
 * Which stream a message of the socket belongs to, by what the message itself
 * says: `null` for the socket's own messages (acks, pongs, errors) and for
 * anything this layer did not ask for. `unnamed` names the one stream of a
 * kind whose messages carry no address.
 */
export function routeMessage(channel: string, data: unknown, unnamed: Readonly<Partial<Record<FeedType, string>>> = {}): string | null {
  const item = record(data);
  switch (channel) {
    case "allMids":
      return item && record(item.mids) ? "allMids" : null;
    case "l2Book":
    case "bbo":
    case "activeAssetCtx": {
      const coin = text(item?.coin);
      return coin ? `${channel}:${coin}` : null;
    }
    case "trades": {
      const coin = Array.isArray(data) ? text(record(data[0])?.coin) : null;
      return coin ? `trades:${coin}` : null;
    }
    case "candle": {
      const first = Array.isArray(data) ? record(data[0]) : item;
      const coin = text(first?.s);
      const interval = text(first?.i);
      return coin && interval ? `candle:${coin}:${interval}` : null;
    }
    case "userFills":
    case "spotState": {
      const user = text(item?.user)?.toLowerCase();
      return user ? `${channel}:${user}` : null;
    }
    case "clearinghouseState": {
      const user = text(item?.user)?.toLowerCase();
      if (!user) return null;
      /* Each dex is a stream of its own: Hyperliquid's own under the key it always had, a HIP-3 dex under its name. */
      const dex = item?.dex === undefined ? "" : text(item?.dex);
      if (dex === null) return null;
      return dex === "" ? `clearinghouseState:${user}` : DEX.test(dex) ? `clearinghouseState:${user}:${dex}` : null;
    }
    case "orderUpdates":
      return Array.isArray(data) ? (unnamed.orderUpdates ?? null) : null;
    case "user":
      return item ? (unnamed.userEvents ?? null) : null;
    default:
      return null;
  }
}

/* ------------------------------------------------------------- events -- */

export type FeedData = Readonly<{ kind: "data"; key: string; data: unknown; at: number; snapshot: boolean }>;
export type FeedReset = Readonly<{ kind: "reset"; key: string }>;
export type FeedEvent = FeedData | FeedReset;

export type FeedState = "idle" | "connecting" | "open" | "retrying" | "paused";

export type FeedStatus = Readonly<{
  state: FeedState;
  /** When the socket in use opened; null without one. */
  openedAt: number | null;
  /** When the last message of any kind arrived. */
  lastMessageAt: number | null;
  /** Failed tries since the socket last held; the wait before the next grows with it. */
  retries: number;
  nextRetryAt: number | null;
}>;

/**
 * A batch of events as it leaves the worker for the page: a state stream's
 * older messages give way to its newest, deltas keep every message in order,
 * and a reset keeps its place before what follows it.
 */
export function coalesceEvents(events: readonly FeedEvent[]): FeedEvent[] {
  const out: (FeedEvent | null)[] = [];
  const lastState = new Map<string, number>();
  for (const event of events) {
    if (event.kind === "reset") {
      lastState.delete(event.key);
      out.push(event);
      continue;
    }
    const type = event.key.split(":", 1)[0] as FeedType;
    if (feedKind(type) === "state") {
      const seen = lastState.get(event.key);
      if (seen !== undefined) out[seen] = null;
      lastState.set(event.key, out.length);
    }
    out.push(event);
  }
  return out.filter((event): event is FeedEvent => event !== null);
}

/* ---------------------------------------------------------------- hub -- */

export type SocketLike = {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
};

export type HubClock = Readonly<{
  now(): number;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  random(): number;
}>;

export type HubOptions = Readonly<{
  open(url: string): SocketLike;
  clock: HubClock;
  emit(event: FeedEvent): void;
  status?(status: FeedStatus): void;
  url?: string;
}>;

/** A ping when nothing went out for this long: the venue drops a socket it has sent nothing to for 60 s. */
export const PING_EVERY_MS = 30_000;
/** Nothing at all for this long — not even a pong — and the socket is dead, whatever it says. */
export const SILENT_DEAD_MS = 50_000;
/** How often the hub looks at its socket. */
export const WATCH_MS = 5_000;
/** A socket that held this long was a good one: the next failure starts the waits from the beginning. */
export const STABLE_MS = 20_000;
/** With no stream wanted for this long, the socket closes — a market switched is not a reason to reconnect. */
export const LINGER_MS = 5_000;
export const RETRY_FIRST_MS = 1_000;
export const RETRY_MAX_MS = 30_000;

/** The wait before try number `retries + 1`: doubling to 30 s, each a random 50–100 % of it, so tabs never return in step. */
export function retryDelay(retries: number, random: () => number): number {
  const ceiling = Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** Math.max(0, retries));
  return Math.round(ceiling * (0.5 + random() * 0.5));
}

const OPEN = 1;

type Stream = { sub: FeedSub; wire: Record<string, unknown>; count: number; subscribed: boolean; broken: boolean; lastAt: number | null; latest: unknown };

export class FeedHub {
  private readonly streams = new Map<string, Stream>();
  private socket: SocketLike | null = null;
  private state: FeedState = "idle";
  private active = true;
  private openedAt: number | null = null;
  private lastMessageAt: number | null = null;
  private lastSentAt = 0;
  private retries = 0;
  private nextRetryAt: number | null = null;
  private retryTimer: unknown = null;
  private watchTimer: unknown = null;
  private lingerTimer: unknown = null;
  private disposed = false;
  private readonly options: HubOptions;

  constructor(options: HubOptions) {
    this.options = options;
  }

  /** Count one more reader of a stream; the first one subscribes it. Throws `FeedError` on a malformed or conflicting stream. */
  add(sub: FeedSub): string {
    const key = feedKey(sub);
    const wire = wireSubscription(sub);
    const seen = this.streams.get(key);
    if (seen) {
      /* One book per coin: Hyperliquid's book messages do not say at which grouping they were asked. */
      if (JSON.stringify(seen.wire) !== JSON.stringify(wire)) throw new FeedError("CONFLICT", key);
      seen.count += 1;
      return key;
    }
    if (UNNAMED_USER_TYPES.has(sub.type)) {
      for (const stream of this.streams.values()) if (stream.sub.type === sub.type) throw new FeedError("ONE_USER", sub.type);
    }
    const stream: Stream = { sub, wire, count: 1, subscribed: false, broken: false, lastAt: null, latest: undefined };
    this.streams.set(key, stream);
    this.clearLinger();
    if (this.socket && this.socket.readyState === OPEN) this.subscribe(key, stream);
    else this.sync();
    return key;
  }

  /** One reader fewer; the last one unsubscribes the stream. */
  remove(key: string): void {
    const stream = this.streams.get(key);
    if (!stream) return;
    stream.count -= 1;
    if (stream.count > 0) return;
    this.streams.delete(key);
    if (stream.subscribed && this.socket && this.socket.readyState === OPEN) this.send({ method: "unsubscribe", subscription: stream.wire });
    if (this.streams.size === 0) this.startLinger();
  }

  /** Rest (a tab hidden for long, the device offline): the socket closes and nothing retries until active again. */
  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (!active) {
      this.stopRetry();
      this.drop("paused");
      return;
    }
    this.retries = 0;
    this.sync();
  }

  /** Try now instead of waiting out the backoff — the device came back online. */
  retryNow(): void {
    if (this.state !== "retrying") return;
    this.stopRetry();
    this.connect();
  }

  /** Milliseconds since the stream's last message; null before its first. */
  ageOf(key: string): number | null {
    const at = this.streams.get(key)?.lastAt ?? null;
    return at === null ? null : this.options.clock.now() - at;
  }

  /** The newest message of a state stream, with when it came; null when there is none yet. */
  latest(key: string): Readonly<{ data: unknown; at: number }> | null {
    const stream = this.streams.get(key);
    return stream && stream.lastAt !== null && stream.latest !== undefined ? { data: stream.latest, at: stream.lastAt } : null;
  }

  status(): FeedStatus {
    return { state: this.state, openedAt: this.openedAt, lastMessageAt: this.lastMessageAt, retries: this.retries, nextRetryAt: this.nextRetryAt };
  }

  /** Close everything for good. */
  dispose(): void {
    this.disposed = true;
    this.streams.clear();
    this.stopRetry();
    this.clearLinger();
    this.drop("idle");
  }

  /* ----------------------------------------------------------- inside -- */

  private get clock(): HubClock {
    return this.options.clock;
  }

  private setState(state: FeedState): void {
    this.state = state;
    this.options.status?.(this.status());
  }

  private wanted(): boolean {
    return this.active && this.streams.size > 0;
  }

  private sync(): void {
    if (this.wanted() && !this.socket && this.retryTimer === null) this.connect();
  }

  private connect(): void {
    if (this.disposed) return;
    this.nextRetryAt = null;
    let socket: SocketLike;
    try {
      socket = this.options.open(this.options.url ?? HL_FEED_URL);
    } catch {
      if (!this.disposed) this.failed();
      return;
    }
    this.socket = socket;
    this.setState("connecting");
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.openedAt = this.clock.now();
      this.lastMessageAt = this.openedAt;
      this.setState("open");
      for (const [key, stream] of this.streams) this.subscribe(key, stream);
      this.watch();
    };
    socket.onmessage = (event) => {
      if (this.socket === socket) this.receive(event.data);
    };
    socket.onclose = () => {
      if (this.socket === socket) this.lost();
    };
    socket.onerror = () => {
      if (this.socket === socket) socket.close();
    };
  }

  private subscribe(key: string, stream: Stream): void {
    this.send({ method: "subscribe", subscription: stream.wire });
    stream.subscribed = true;
    if (stream.broken) {
      stream.broken = false;
      /* The deltas in between are gone: a listener that keeps a history takes a fresh snapshot now that the stream is back. */
      stream.latest = undefined;
      this.options.emit({ kind: "reset", key });
    }
  }

  private send(message: unknown): void {
    try {
      this.socket?.send(JSON.stringify(message));
      this.lastSentAt = this.clock.now();
    } catch {
      /* A socket that cannot send is a socket about to close. */
    }
  }

  private receive(raw: unknown): void {
    const at = this.clock.now();
    this.lastMessageAt = at;
    let message: { channel?: unknown; data?: unknown };
    try {
      message = JSON.parse(String(raw)) as { channel?: unknown; data?: unknown };
    } catch {
      return;
    }
    if (typeof message?.channel !== "string") return;
    const unnamed: Partial<Record<FeedType, string>> = {};
    for (const [key, stream] of this.streams) if (UNNAMED_USER_TYPES.has(stream.sub.type)) unnamed[stream.sub.type] = key;
    const key = routeMessage(message.channel, message.data, unnamed);
    const stream = key ? this.streams.get(key) : undefined;
    if (!key || !stream) return;
    stream.lastAt = at;
    if (feedKind(stream.sub.type) === "state") stream.latest = message.data;
    const snapshot = feedKind(stream.sub.type) === "state" || record(message.data)?.isSnapshot === true;
    this.options.emit({ kind: "data", key, data: message.data, at, snapshot });
  }

  private watch(): void {
    if (this.watchTimer !== null) this.clock.clearTimeout(this.watchTimer);
    this.watchTimer = this.clock.setTimeout(() => {
      this.watchTimer = null;
      const socket = this.socket;
      if (!socket || this.state !== "open") return;
      const now = this.clock.now();
      if (now - (this.lastMessageAt ?? now) > SILENT_DEAD_MS) {
        /* Open on paper, silent in fact: closed here, and the retry takes over. */
        this.lost();
        try {
          socket.close();
        } catch {
          /* Already gone. */
        }
        return;
      }
      if (now - this.lastSentAt >= PING_EVERY_MS) this.send({ method: "ping" });
      this.watch();
    }, WATCH_MS);
  }

  /** The socket is gone: every stream is broken until it is subscribed again. */
  private lost(): void {
    const held = this.openedAt !== null && this.clock.now() - this.openedAt >= STABLE_MS;
    this.detach();
    if (held) this.retries = 0;
    if (this.wanted()) this.failed();
    else this.setState(this.active ? "idle" : "paused");
  }

  private failed(): void {
    this.socket = null;
    const wait = retryDelay(this.retries, this.clock.random);
    this.retries += 1;
    this.nextRetryAt = this.clock.now() + wait;
    this.retryTimer = this.clock.setTimeout(() => {
      this.retryTimer = null;
      if (this.wanted()) this.connect();
      else this.setState(this.active ? "idle" : "paused");
    }, wait);
    this.setState("retrying");
  }

  private detach(): void {
    const socket = this.socket;
    this.socket = null;
    this.openedAt = null;
    if (this.watchTimer !== null) this.clock.clearTimeout(this.watchTimer);
    this.watchTimer = null;
    for (const stream of this.streams.values()) {
      if (stream.subscribed) stream.broken = true;
      stream.subscribed = false;
    }
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    }
  }

  private drop(state: FeedState): void {
    const socket = this.socket;
    this.detach();
    try {
      socket?.close(1000);
    } catch {
      /* Already gone. */
    }
    this.setState(state);
  }

  private stopRetry(): void {
    if (this.retryTimer !== null) this.clock.clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.nextRetryAt = null;
  }

  private startLinger(): void {
    this.clearLinger();
    this.lingerTimer = this.clock.setTimeout(() => {
      this.lingerTimer = null;
      if (this.streams.size > 0) return;
      this.stopRetry();
      this.drop(this.active ? "idle" : "paused");
    }, LINGER_MS);
  }

  private clearLinger(): void {
    if (this.lingerTimer !== null) this.clock.clearTimeout(this.lingerTimer);
    this.lingerTimer = null;
  }
}

/* ------------------------------------------------------- what it says -- */

/** The middle of the book from an `activeAssetCtx` message: its `midPx`, else the mark. */
export function midOfContext(data: unknown): number | null {
  const ctx = record(record(data)?.ctx);
  for (const value of [ctx?.midPx, ctx?.markPx]) {
    const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

/**
 * Hyperliquid's budget of actions for an address (`userRateLimit`): one
 * action per dollar traded since the address began, 10 000 to start with;
 * past it, one action every 10 s. Reads cost nothing from it.
 */
export type ActionBudget = Readonly<{ used: number; cap: number; left: number; tradedUsd: number }>;

export function parseActionBudget(body: unknown): ActionBudget | null {
  const item = record(body);
  const n = (value: unknown) => {
    const v = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
    return Number.isFinite(v) && v >= 0 ? v : null;
  };
  const used = n(item?.nRequestsUsed);
  const cap = n(item?.nRequestsCap);
  const surplus = n(item?.nRequestsSurplus) ?? 0;
  const traded = n(item?.cumVlm);
  if (used === null || cap === null || traded === null) return null;
  return { used, cap, left: Math.max(0, Math.floor(cap + surplus - used)), tradedUsd: traded };
}

/* ----------------------------------------------- the worker's boundary -- */

/** What the page asks of the layer. */
export type ToFeed =
  | Readonly<{ op: "add"; sub: FeedSub }>
  | Readonly<{ op: "remove"; key: string }>
  | Readonly<{ op: "active"; value: boolean }>
  | Readonly<{ op: "retryNow" }>;

/** What the layer tells the page: that it listens, events in batches, a stream it refused, or that its socket cannot exist here. */
export type FromFeed =
  | Readonly<{ kind: "ready" }>
  | Readonly<{ kind: "batch"; events: readonly FeedEvent[]; status: FeedStatus | null }>
  | Readonly<{ kind: "refused"; key: string; code: FeedError["code"] }>
  | Readonly<{ kind: "fatal"; reason: "socket" }>;

/** Events leave at most once a frame: a busy book redraws per frame, not per message. */
export const FEED_FLUSH_MS = 16;
/** A socket a policy forbids fails at once; one that took longer than this to fail met the network, not the policy. */
export const REFUSED_AT_ONCE_MS = 1_000;

/**
 * The hub behind a message boundary — the body of the Web Worker, and of the
 * page's own thread where no worker starts. A socket this context may not
 * open at all (a policy that forbids it) is reported once as fatal, and the
 * page moves the layer to where it may.
 */
export function feedEndpoint(options: Readonly<{ open(url: string): SocketLike; clock: HubClock; post(message: FromFeed): void; flushMs?: number; giveUpAfter?: number }>) {
  const queue: FeedEvent[] = [];
  /* A context whose socket never opened once, `giveUpAfter` tries in a row, each refused at once while the device is online:
     its policy forbids it in a way the browser did not say (Chrome fails a forbidden socket quietly) — the page moves the
     layer. A network that is slow or away fails later or offline and is waited out; the page's own thread never gives up. */
  let everOpened = false;
  let unopened = 0;
  let previous: FeedState = "idle";
  let triedAt = 0;
  const online = () => (globalThis as { navigator?: { onLine?: boolean } }).navigator?.onLine !== false;
  let status: FeedStatus | null = null;
  let timer: unknown = null;
  let fatal = false;
  const flush = () => {
    timer = null;
    /* After a fatal word nothing more leaves: the page has moved the layer elsewhere. */
    if (fatal || (queue.length === 0 && status === null)) return;
    options.post({ kind: "batch", events: coalesceEvents(queue.splice(0)), status });
    status = null;
  };
  const later = () => {
    if (timer === null) timer = options.clock.setTimeout(flush, options.flushMs ?? FEED_FLUSH_MS);
  };
  const fail = () => {
    if (fatal) return;
    fatal = true;
    hub.dispose();
    options.post({ kind: "fatal", reason: "socket" });
  };
  const hub = new FeedHub({
    clock: options.clock,
    open: (url) => {
      try {
        return options.open(url);
      } catch (error) {
        if (error && typeof error === "object" && (error as { name?: unknown }).name === "SecurityError") fail();
        throw error;
      }
    },
    emit: (event) => {
      queue.push(event);
      later();
    },
    status: (next) => {
      if (next.state === "open") everOpened = true;
      if (next.state === "connecting") triedAt = options.clock.now();
      if (next.state === "retrying" && previous === "connecting" && !everOpened) {
        unopened = options.clock.now() - triedAt < REFUSED_AT_ONCE_MS && online() ? unopened + 1 : 0;
      }
      previous = next.state;
      status = next;
      later();
      if (options.giveUpAfter && unopened >= options.giveUpAfter) fail();
    },
  });
  return {
    hub,
    /** A message from the page. */
    receive(message: ToFeed): void {
      if (fatal || !message || typeof message !== "object") return;
      switch (message.op) {
        case "add":
          try {
            hub.add(message.sub);
          } catch (error) {
            let key = "";
            try {
              key = feedKey(message.sub);
            } catch {
              key = "";
            }
            options.post({ kind: "refused", key, code: error instanceof FeedError ? error.code : "INVALID" });
          }
          return;
        case "remove":
          hub.remove(message.key);
          return;
        case "active":
          hub.setActive(Boolean(message.value));
          return;
        case "retryNow":
          hub.retryNow();
          return;
      }
    },
    /** The context's own policy refused the socket: no point retrying here. */
    fail,
  };
}
