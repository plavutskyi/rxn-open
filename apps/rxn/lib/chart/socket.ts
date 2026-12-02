/**
 * The page's one socket to Hyperliquid for market data: the trades, the live candle and the book of the markets the page
 * shows, however many charts, tapes and books ask for them. Each ask is held and let go; the socket subscribes once per ask, unsubscribes when the
 * last holder lets go, comes back by itself after a drop — a little later each time — and asks everything again, and
 * closes when nothing has been held for a while. Read only: nothing but the asks for data and the venue's ping is ever sent.
 *
 * When the socket last heard the venue is kept (`heardAt`): a stream that sends only on a change (the best prices) is as
 * current as the socket's last word. A page that trades from such a stream holds a pulse (`pulse`): while held, a socket
 * quiet for `PULSE_QUIET_MS` asks the venue for a word (`ping`, answered `pong`), so a live connection is never taken for
 * a dead one, and a dead one is known within a second.
 *
 * Hyperliquid closes the whole socket on `trades`, `l2Book` or `bbo` of a coin it does not list, so the sources ask for a
 * market's data only once the venue has named that market.
 *
 * When it last heard anything at all (`heardAt`) — a market's data, or Hyperliquid's «pong» to a ping, sent every
 * `PING_EVERY_MS` and by the pulse.
 */

import { HL } from '../network.ts';
import { openWebSocket } from '../market/early.ts';

/** The build's network: mainnet, or testnet for a testnet build. */
export const CHART_SOCKET_URL = HL.ws;

export type Subscription =
  | Readonly<{ type: 'trades'; coin: string }>
  | Readonly<{ type: 'candle'; coin: string; interval: string }>
  /** The book at a grouping: `nSigFigs` 2–5 rounds every price, `mantissa` 2 or 5 widens the step at five figures. */
  | Readonly<{ type: 'l2Book'; coin: string; nSigFigs: number | null; mantissa: number | null }>
  | Readonly<{ type: 'bbo'; coin: string }>;

/** `open` — the socket is up and every ask is sent; `down` — it dropped, and comes back by itself. */
export type SocketState = 'open' | 'down';

type Listener = (data: unknown) => void;

type SocketLike = {
  readyState: number;
  send(text: string): void;
  close(): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
};

export type SocketDeps = Readonly<{
  open?: (url: string) => SocketLike;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
  /** The page's clock for `heardAt`, ms. */
  now?: () => number;
}>;

const OPEN = 1;
const PING_EVERY_MS = 50_000;
const RETRY_FIRST_MS = 1_000;
const RETRY_MOST_MS = 30_000;
const IDLE_CLOSE_MS = 15_000;
/**
 * A pulse held, the socket quiet this long asks the venue for a word (a ping), at most this often: a live connection
 * answers within its round trip, so its last word is never much older than twice this. Hyperliquid takes up to 2,000
 * messages a minute from an address; the pulse sends at most 200, and none while the venue's data keeps coming.
 */
export const PULSE_QUIET_MS = 300;

export function keyOf(s: Subscription): string {
  switch (s.type) {
    case 'trades':
      return `trades:${s.coin}`;
    case 'candle':
      return `candle:${s.coin}:${s.interval}`;
    case 'l2Book':
      return `l2Book:${s.coin}:${s.nSigFigs ?? ''}:${s.mantissa ?? ''}`;
    case 'bbo':
      return `bbo:${s.coin}`;
  }
}

/** The key the messages of an ask carry: a book message does not say at which grouping it was asked, only its market. */
export const routeKeyOf = (s: Subscription): string => (s.type === 'l2Book' ? `l2Book:${s.coin}` : keyOf(s));

/** An ask as the venue reads it: a grouping not asked for is left out. */
export function wireOf(s: Subscription): Readonly<Record<string, unknown>> {
  if (s.type !== 'l2Book') return s;
  return { type: 'l2Book', coin: s.coin, ...(s.nSigFigs !== null ? { nSigFigs: s.nSigFigs } : {}), ...(s.mantissa !== null ? { mantissa: s.mantissa } : {}) };
}

/** The key a socket message belongs to; null for a message that is no market data (`pong`, an answer to an ask). */
export function routeOf(message: unknown): { key: string; data: unknown } | null {
  if (!message || typeof message !== 'object') return null;
  const { channel, data } = message as Record<string, unknown>;
  if (channel === 'trades' && Array.isArray(data)) {
    const coin = (data[0] as Record<string, unknown> | undefined)?.coin;
    return typeof coin === 'string' ? { key: `trades:${coin}`, data } : null;
  }
  if (!data || typeof data !== 'object') return null;
  if (channel === 'candle') {
    const { s, i } = data as Record<string, unknown>;
    return typeof s === 'string' && typeof i === 'string' ? { key: `candle:${s}:${i}`, data } : null;
  }
  if (channel === 'l2Book' || channel === 'bbo') {
    const { coin } = data as Record<string, unknown>;
    return typeof coin === 'string' ? { key: `${channel}:${coin}`, data } : null;
  }
  return null;
}

export class ChartSocket {
  private socket: SocketLike | null = null;
  private readonly asks = new Map<string, { sub: Subscription; route: string; listeners: Set<Listener> }>();
  private readonly states = new Set<(state: SocketState) => void>();
  private retry = RETRY_FIRST_MS;
  private retryTimer: unknown = null;
  private pingTimer: unknown = null;
  private idleTimer: unknown = null;
  private pulses = 0;
  private pulseTimer: unknown = null;
  private pingAt = -Infinity;
  private readonly deps: Required<SocketDeps>;
  /** The socket is up and has sent every ask. */
  up = false;
  /** When this connection last heard anything from Hyperliquid — data or a «pong»; null — nothing since it opened. */
  heardAt: number | null = null;

  constructor(deps: SocketDeps = {}) {
    this.deps = {
      // The socket the page's first script already opened, when it did (`early.ts`); else a new one.
      open: deps.open ?? ((url) => openWebSocket(url) as unknown as SocketLike),
      setTimer: deps.setTimer ?? ((run, ms) => setTimeout(run, ms)),
      clearTimer: deps.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>)),
      now: deps.now ?? (() => Date.now()),
    };
  }

  /**
   * Holds the pulse: while held, a socket that has heard nothing for `PULSE_QUIET_MS` pings the venue, so `heardAt` says
   * whether the connection lives even when no data moves. Returns the release.
   */
  pulse(): () => void {
    this.pulses += 1;
    this.beat();
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      this.pulses = Math.max(0, this.pulses - 1);
      if (this.pulses === 0 && this.pulseTimer !== null) {
        this.deps.clearTimer(this.pulseTimer);
        this.pulseTimer = null;
      }
    };
  }

  /** The pulse's next look: a ping when the socket has been quiet, then the next look. */
  private beat(): void {
    if (this.pulseTimer !== null || this.pulses === 0) return;
    this.pulseTimer = this.deps.setTimer(() => {
      this.pulseTimer = null;
      if (this.pulses === 0) return;
      const ws = this.socket;
      const now = this.deps.now();
      if (ws && ws.readyState === OPEN && this.up && (this.heardAt === null || now - this.heardAt >= PULSE_QUIET_MS) && now - this.pingAt >= PULSE_QUIET_MS) {
        this.pingAt = now;
        ws.send(JSON.stringify({ method: 'ping' }));
      }
      this.beat();
    }, PULSE_QUIET_MS);
  }

  /** Holds an ask: `listener` hears its data until the returned release. */
  hold(sub: Subscription, listener: Listener): () => void {
    const key = keyOf(sub);
    let ask = this.asks.get(key);
    if (!ask) {
      ask = { sub, route: routeKeyOf(sub), listeners: new Set() };
      this.asks.set(key, ask);
      this.send({ method: 'subscribe', subscription: wireOf(sub) });
    }
    ask.listeners.add(listener);
    this.wake();
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      const now = this.asks.get(key);
      if (!now) return;
      now.listeners.delete(listener);
      if (now.listeners.size) return;
      this.asks.delete(key);
      this.send({ method: 'unsubscribe', subscription: wireOf(sub) });
      if (!this.asks.size) this.sleepSoon();
    };
  }

  /** Hears the socket go down and come back; returns the stop. */
  onState(listener: (state: SocketState) => void): () => void {
    this.states.add(listener);
    return () => this.states.delete(listener);
  }

  private send(message: unknown): void {
    if (this.socket?.readyState === OPEN && this.up) this.socket.send(JSON.stringify(message));
  }

  private wake(): void {
    if (this.idleTimer !== null) {
      this.deps.clearTimer(this.idleTimer);
      this.idleTimer = null;
    }
    if (!this.socket && this.retryTimer === null) this.open();
  }

  private sleepSoon(): void {
    if (this.idleTimer !== null) this.deps.clearTimer(this.idleTimer);
    this.idleTimer = this.deps.setTimer(() => {
      this.idleTimer = null;
      if (!this.asks.size) this.close();
    }, IDLE_CLOSE_MS);
  }

  private open(): void {
    const ws = this.deps.open(CHART_SOCKET_URL);
    this.socket = ws;
    ws.onopen = () => {
      if (this.socket !== ws) return;
      this.retry = RETRY_FIRST_MS;
      this.up = true;
      this.heardAt = null;
      for (const { sub } of this.asks.values()) ws.send(JSON.stringify({ method: 'subscribe', subscription: wireOf(sub) }));
      this.pingTimer = this.ping(ws);
      for (const listener of this.states) listener('open');
    };
    ws.onmessage = (event) => {
      if (this.socket !== ws || typeof event.data !== 'string' || event.data.length > 4_000_000) return;
      let message: unknown;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      // Any word of the venue's says the connection lives: data, an answer to an ask, a pong.
      if (this.socket === ws) this.heardAt = this.deps.now();
      const route = routeOf(message);
      if (!route) return;
      // Most messages have one ask; a market's book may have two, at two groupings, and each listener tells its own.
      for (const ask of [...this.asks.values()]) if (ask.route === route.key) for (const listener of ask.listeners) listener(route.data);
    };
    ws.onclose = () => {
      if (this.socket !== ws) return;
      this.socket = null;
      this.up = false;
      this.heardAt = null;
      if (this.pingTimer !== null) this.deps.clearTimer(this.pingTimer);
      this.pingTimer = null;
      for (const listener of this.states) listener('down');
      if (!this.asks.size) return;
      this.retryTimer = this.deps.setTimer(() => {
        this.retryTimer = null;
        if (this.asks.size && !this.socket) this.open();
      }, this.retry);
      this.retry = Math.min(this.retry * 2, RETRY_MOST_MS);
    };
    // An error is followed by a close, which tries again.
    ws.onerror = () => {};
  }

  private ping(ws: SocketLike): unknown {
    return this.deps.setTimer(() => {
      if (this.socket !== ws || ws.readyState !== OPEN) return;
      ws.send(JSON.stringify({ method: 'ping' }));
      this.pingTimer = this.ping(ws);
    }, PING_EVERY_MS);
  }

  private close(): void {
    const ws = this.socket;
    this.socket = null;
    this.up = false;
    this.heardAt = null;
    if (this.pingTimer !== null) this.deps.clearTimer(this.pingTimer);
    this.pingTimer = null;
    ws?.close();
  }
}

let shared: ChartSocket | null = null;
let opener: SocketDeps['open'];

/**
 * A page whose windows share one socket among pages (the desk, `lib/workspace/hub.ts`) hands the chart socket
 * its way to open one, before the first ask; every other page opens a WebSocket.
 */
export function openChartSocketWith(open: NonNullable<SocketDeps['open']>): void {
  opener = open;
}

/** The page's one chart socket. */
export function chartSocket(): ChartSocket {
  shared ??= new ChartSocket(opener ? { open: opener } : {});
  return shared;
}
