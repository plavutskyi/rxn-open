import type { Bus, Locks } from './bus.ts';

/**
 * One socket to Hyperliquid for every window of the desk — the desk's page, its windows out on other monitors,
 * any other page of the site open beside them. Each page hands its feeds a socket of the hub (`HubSocket`) in place of
 * a WebSocket; it behaves as one. Behind them, one page — the leader, the holder of a lock — keeps the one real socket:
 *
 * - an ask (`subscribe`) any socket of any page sends is sent on the real socket once, however many hold it, and taken
 *   back (`unsubscribe`) when the last one lets go — three books of BTC on three monitors are one ask;
 * - what the real socket hears goes to every socket that asked for it: on the leader's page at once, to the other pages
 *   once over the channel, where each page hands it to its own sockets;
 * - a socket that late-joins an ask hears the last message of a market's context, mids, best prices and candle at once;
 * - the leader pings the venue to keep the line alive; a socket's own ping is the venue's to answer — it goes out on the
 *   real socket (one in flight for every socket that asked) and each asker hears the venue's own «pong» when it comes,
 *   never one the hub made up: a feed that judges its socket alive by a «pong» judges it by the venue's word alone;
 * - an ask that names an account (`user`) is never shared: the socket that sends one takes a real socket of its own, so
 *   no page ever hears another account's orders;
 * - the leader's page closing hands the lock on: the next page becomes the leader, every socket of the hub closes and its
 *   feed comes back through the new one, as after any drop. A leader that falls silent, or a browser with no channel or
 *   no locks, and each socket goes straight to the venue as before.
 *
 * Nothing but the feeds' own asks, their pings and the leader's pings is ever sent. Tested by `hub.test.mjs` with two pages.
 */

export type SocketLike = {
  readyState: number;
  send(text: string): void;
  close(): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
};

export type HubDeps = Readonly<{
  bus: Bus | null;
  locks: Locks | null;
  /** A real socket to the venue. */
  open: (url: string) => SocketLike;
  /** This page's id among the pages on the channel. */
  me: string;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
  now?: () => number;
}>;

const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 3;

/** The lock the leader holds and the channel the hub speaks on. */
export const HUB_LOCK = 'rxn.desk.hub.v1';
export const HUB_CHANNEL = 'rxn.desk.hub.v1';

export const BEAT_MS = 2_000;
/** A leader not heard from this long is gone: the sockets go straight to the venue. */
export const SILENT_MS = 8_000;
const PING_MS = 50_000;
const IDLE_MS = 15_000;
const RETRY_MS = 1_000;
const OPEN_AGAIN_MS = 1_000;
/** A frame longer than this is no market data of a page's: never read. */
const FRAME_LIMIT = 4_000_000;

/** An ask as one key, its fields in one order: the same ask from two pages is one. */
export function subKey(sub: Readonly<Record<string, unknown>>): string {
  return JSON.stringify(Object.keys(sub).sort().map((k) => [k, sub[k]]));
}

/** The key the venue's messages of an ask carry, so they reach the sockets that asked; `*` — a kind the hub does not know. */
export function routeOfSub(sub: Readonly<Record<string, unknown>>): string {
  const coin = typeof sub.coin === 'string' ? sub.coin : '';
  switch (sub.type) {
    case 'trades':
    case 'l2Book':
    case 'bbo':
      return `${sub.type}:${coin}`;
    case 'candle':
      return `candle:${coin}:${String(sub.interval ?? '')}`;
    case 'activeAssetCtx':
      return `ctx:${coin}`;
    case 'allMids':
      return 'allMids';
    default:
      return `#${String(sub.type ?? '')}`;
  }
}

/** The key of a message the venue sent, or null for one that is no data (`pong`, an answer to an ask). */
export function routeOfMessage(message: unknown): string | null {
  if (!message || typeof message !== 'object') return null;
  const { channel, data } = message as { channel?: unknown; data?: unknown };
  if (typeof channel !== 'string' || channel === 'pong' || channel === 'subscriptionResponse') return null;
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  switch (channel) {
    case 'trades': {
      const first = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
      return typeof first?.coin === 'string' ? `trades:${first.coin}` : null;
    }
    case 'l2Book':
    case 'bbo':
      return typeof d.coin === 'string' ? `${channel}:${d.coin}` : null;
    case 'candle':
      return typeof d.s === 'string' && typeof d.i === 'string' ? `candle:${d.s}:${d.i}` : null;
    case 'activeAssetCtx':
    case 'activeSpotAssetCtx':
      return typeof d.coin === 'string' ? `ctx:${d.coin}` : null;
    case 'allMids':
      return 'allMids';
    default:
      return `#${channel}`;
  }
}

/** Kinds whose last message a late socket hears at once: each is the whole state of its market, not a piece of a stream. */
const KEPT = /^(ctx|bbo|candle):|^allMids$/;

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** An ask that names an account: never shared between pages. */
const namesAccount = (sub: Readonly<Record<string, unknown>>): boolean => 'user' in sub;

type Wire =
  | { h: 'leader'; from: string; epoch: string }
  | { h: 'hello'; from: string }
  | { h: 'beat'; from: string; epoch: string }
  | { h: 'peer'; from: string }
  | { h: 'bye'; from: string }
  | { h: 'open'; from: string; sid: string; url: string }
  | { h: 'send'; from: string; sid: string; text: string }
  | { h: 'close'; from: string; sid: string }
  | { h: 'opened'; to: string; sid: string; epoch: string }
  | { h: 'shut'; to: string; sid: string; epoch: string }
  | { h: 'down'; url: string; epoch: string }
  | { h: 'to'; to: string; sid: string; text: string }
  | { h: 'data'; url: string; route: string; text: string };

/** One socket's place at the leader: which page, which asks, which messages reach it. */
type Seat = { sid: string; page: string; url: string; subs: Set<string>; routes: Set<string>; local: HubSocket | null };

/** The one real socket for an address, at the leader. */
type Line = {
  url: string;
  ws: SocketLike | null;
  up: boolean;
  asks: Map<string, { sub: Record<string, unknown>; holders: Set<string> }>;
  kept: Map<string, string>;
  ping: unknown;
  idle: unknown;
  retry: unknown;
  /** Asks sent before the socket was up, by `post` id: whose answer each is. */
  posts: Map<number, string>;
  /** The sockets waiting for the venue's «pong» to their ping, and whether a ping of theirs is out on the real socket. */
  pingers: Set<string>;
  pingOut: boolean;
};

export class Hub {
  private readonly deps: Required<HubDeps>;
  private leader = false;
  private epoch = '';
  /** The epoch of the leader this page follows, and when it was last heard. */
  private following = '';
  private heard = 0;
  private readonly sockets = new Map<string, HubSocket>();
  private readonly seats = new Map<string, Seat>();
  private readonly lines = new Map<string, Line>();
  private readonly pagesHeard = new Map<string, number>();
  private stopLock: (() => void) | null = null;
  private offBus: (() => void) | null = null;
  private beat: unknown = null;
  private seq = 0;
  private disposed = false;

  constructor(deps: HubDeps) {
    this.deps = {
      setTimer: (run, ms) => setTimeout(run, ms),
      clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
      now: () => Date.now(),
      ...deps,
    } as Required<HubDeps>;
    const { bus, locks } = this.deps;
    if (!bus || !locks) return;
    this.offBus = bus.listen((m) => this.hear(m as Wire));
    this.stopLock = locks.hold(HUB_LOCK, () => this.lead());
    this.heard = this.now();
    bus.post({ h: 'hello', from: this.deps.me });
    this.tick();
  }

  /** Whether this page keeps the real socket. */
  get isLeader(): boolean {
    return this.leader;
  }

  /** Whether sockets go through the hub at all: a channel, a lock, and a leader heard (or this page). */
  get shared(): boolean {
    return Boolean(this.deps.bus && this.deps.locks) && !this.disposed && (this.leader || (this.following !== '' && this.now() - this.heard < SILENT_MS));
  }

  /** How many real sockets this page keeps for the hub now. */
  get realSockets(): number {
    let n = 0;
    for (const line of this.lines.values()) if (line.ws) n += 1;
    return n;
  }

  /** A socket for a feed, in place of `new WebSocket(url)`. */
  open(url: string): SocketLike {
    const sid = `${this.deps.me}.${(this.seq += 1)}`;
    const socket = new HubSocket(this, sid, url);
    this.sockets.set(sid, socket);
    if (!this.deps.bus || !this.deps.locks || this.disposed) socket.goDirect();
    else this.connect(socket);
    return socket;
  }

  /** The page is going: the lock is given up, the channel told, every socket closed. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.deps.bus?.post({ h: 'bye', from: this.deps.me });
    if (this.beat !== null) this.deps.clearTimer(this.beat);
    for (const line of this.lines.values()) this.closeLine(line);
    this.lines.clear();
    for (const socket of [...this.sockets.values()]) socket.drop();
    this.stopLock?.();
    this.offBus?.();
  }

  // ---------- A socket's way in ----------

  /** @internal A socket asks to be connected: at once on the leader's page, over the channel elsewhere. */
  connect(socket: HubSocket): void {
    if (this.leader) {
      socket.waiting(null);
      this.seat({ sid: socket.sid, page: this.deps.me, url: socket.url, subs: new Set(), routes: new Set(), local: socket });
      return;
    }
    this.deps.bus!.post({ h: 'open', from: this.deps.me, sid: socket.sid, url: socket.url });
    socket.waiting(this.deps.setTimer(() => this.openAgain(socket), OPEN_AGAIN_MS));
  }

  private openAgain(socket: HubSocket): void {
    if (socket.readyState !== CONNECTING || this.sockets.get(socket.sid) !== socket || socket.direct) return;
    // No leader answers: the socket goes straight to the venue.
    if (!this.shared) return socket.goDirect();
    this.connect(socket);
  }

  /** @internal A frame a socket of this page sends. */
  sendFrom(socket: HubSocket, text: string): void {
    if (this.leader) this.frame(socket.sid, text);
    else this.deps.bus!.post({ h: 'send', from: this.deps.me, sid: socket.sid, text });
  }

  /** @internal A socket of this page closed by its feed. */
  closeFrom(socket: HubSocket): void {
    this.sockets.delete(socket.sid);
    if (socket.direct) return;
    if (this.leader) this.unseat(socket.sid);
    else this.deps.bus?.post({ h: 'close', from: this.deps.me, sid: socket.sid });
  }

  /** @internal A socket that has gone straight to the venue no longer needs its place at the leader. */
  leftHub(socket: HubSocket): void {
    if (this.leader) this.unseat(socket.sid);
    else this.deps.bus?.post({ h: 'close', from: this.deps.me, sid: socket.sid });
  }

  /** @internal */
  openReal(url: string): SocketLike {
    return this.deps.open(url);
  }

  /** @internal */
  timer(run: () => void, ms: number): unknown {
    return this.deps.setTimer(run, ms);
  }

  /** @internal */
  untimer(timer: unknown): void {
    this.deps.clearTimer(timer);
  }

  private now(): number {
    return this.deps.now();
  }

  // ---------- Leading ----------

  private lead(): void {
    if (this.disposed) return;
    this.leader = true;
    this.epoch = `${this.deps.me}:${this.now().toString(36)}`;
    // Every socket of this page that went through the old leader comes back through this page; one still waiting is
    // seated here at once.
    for (const socket of [...this.sockets.values()]) {
      if (socket.direct) continue;
      if (socket.readyState === CONNECTING) this.connect(socket);
      else socket.drop();
    }
    this.deps.bus!.post({ h: 'leader', from: this.deps.me, epoch: this.epoch });
  }

  private tick(): void {
    if (this.disposed) return;
    const bus = this.deps.bus!;
    if (this.leader) {
      bus.post({ h: 'beat', from: this.deps.me, epoch: this.epoch });
      // Pages not heard from: their sockets let go.
      for (const [page, at] of this.pagesHeard) {
        if (this.now() - at <= SILENT_MS) continue;
        this.pagesHeard.delete(page);
        for (const seat of [...this.seats.values()]) if (seat.page === page) this.unseat(seat.sid);
      }
    } else {
      bus.post({ h: 'peer', from: this.deps.me });
      // The leader fell silent: every socket through it goes straight to the venue.
      if (this.following && this.now() - this.heard > SILENT_MS) {
        this.following = '';
        for (const socket of [...this.sockets.values()]) if (!socket.direct) socket.drop();
      }
    }
    this.beat = this.deps.setTimer(() => this.tick(), BEAT_MS);
  }

  private hear(m: Wire): void {
    if (!m || typeof m !== 'object' || this.disposed) return;
    if ('from' in m && m.from === this.deps.me) return;
    switch (m.h) {
      case 'hello':
        if (this.leader) this.deps.bus!.post({ h: 'leader', from: this.deps.me, epoch: this.epoch });
        return;
      case 'leader':
        if (this.leader || m.epoch === this.following) return;
        // A new leader: every socket through the old one closes, and its feed opens again through this one.
        this.following = m.epoch;
        this.heard = this.now();
        for (const socket of [...this.sockets.values()]) if (!socket.direct && socket.readyState !== CONNECTING) socket.drop();
        for (const socket of this.sockets.values()) if (!socket.direct && socket.readyState === CONNECTING) this.connect(socket);
        return;
      case 'beat':
        if (this.leader) return;
        if (m.epoch !== this.following) return this.hear({ h: 'leader', from: m.from, epoch: m.epoch });
        this.heard = this.now();
        return;
      case 'peer':
        if (this.leader) this.pagesHeard.set(m.from, this.now());
        return;
      case 'bye':
        if (!this.leader) return;
        this.pagesHeard.delete(m.from);
        for (const seat of [...this.seats.values()]) if (seat.page === m.from) this.unseat(seat.sid);
        return;
      case 'open':
        if (!this.leader || typeof m.sid !== 'string' || typeof m.url !== 'string') return;
        this.pagesHeard.set(m.from, this.now());
        if (!this.seats.has(m.sid)) this.seat({ sid: m.sid, page: m.from, url: m.url, subs: new Set(), routes: new Set(), local: null });
        else if (this.lines.get(m.url)?.up) this.deps.bus!.post({ h: 'opened', to: m.from, sid: m.sid, epoch: this.epoch });
        return;
      case 'send':
        if (this.leader && this.seats.get(m.sid)?.page === m.from && typeof m.text === 'string') this.frame(m.sid, m.text);
        return;
      case 'close':
        if (this.leader && this.seats.get(m.sid)?.page === m.from) this.unseat(m.sid);
        return;
      case 'opened':
        if (m.to === this.deps.me && m.epoch === this.following) this.sockets.get(m.sid)?.opened();
        return;
      case 'shut':
        if (m.to === this.deps.me && m.epoch === this.following) this.sockets.get(m.sid)?.drop();
        return;
      case 'down':
        if (this.leader || m.epoch !== this.following) return;
        for (const socket of [...this.sockets.values()]) if (!socket.direct && socket.url === m.url) socket.drop();
        return;
      case 'to': {
        if (m.to !== this.deps.me) return;
        this.sockets.get(m.sid)?.deliver(m.text);
        return;
      }
      case 'data': {
        if (this.leader || typeof m.text !== 'string') return;
        for (const socket of this.sockets.values()) if (!socket.direct && socket.url === m.url && socket.hears(m.route)) socket.deliver(m.text);
        return;
      }
    }
  }

  // ---------- The leader's seats and lines ----------

  private line(url: string): Line {
    let line = this.lines.get(url);
    if (!line) {
      line = { url, ws: null, up: false, asks: new Map(), kept: new Map(), ping: null, idle: null, retry: null, posts: new Map(), pingers: new Set(), pingOut: false };
      this.lines.set(url, line);
    }
    return line;
  }

  private seat(seat: Seat): void {
    this.seats.set(seat.sid, seat);
    const line = this.line(seat.url);
    if (line.idle !== null) {
      this.deps.clearTimer(line.idle);
      line.idle = null;
    }
    if (line.up) this.tellOpened(seat);
    else if (!line.ws && line.retry === null) this.openLine(line);
  }

  private tellOpened(seat: Seat): void {
    if (seat.local) seat.local.opened();
    else this.deps.bus!.post({ h: 'opened', to: seat.page, sid: seat.sid, epoch: this.epoch });
  }

  private unseat(sid: string): void {
    const seat = this.seats.get(sid);
    if (!seat) return;
    this.seats.delete(sid);
    const line = this.lines.get(seat.url);
    if (!line) return;
    line.pingers.delete(sid);
    for (const key of seat.subs) this.release(line, key, sid);
    if (![...this.seats.values()].some((s) => s.url === seat.url) && line.idle === null) {
      line.idle = this.deps.setTimer(() => {
        line.idle = null;
        if ([...this.seats.values()].some((s) => s.url === seat.url)) return;
        this.closeLine(line);
        this.lines.delete(line.url);
      }, IDLE_MS);
    }
  }

  private release(line: Line, key: string, sid: string): void {
    const ask = line.asks.get(key);
    if (!ask) return;
    ask.holders.delete(sid);
    if (ask.holders.size) return;
    line.asks.delete(key);
    if (line.up) line.ws!.send(JSON.stringify({ method: 'unsubscribe', subscription: ask.sub }));
  }

  /** A frame from a socket, at the leader. */
  private frame(sid: string, text: string): void {
    const seat = this.seats.get(sid);
    if (!seat || text.length > FRAME_LIMIT) return;
    const line = this.line(seat.url);
    const m = parse(text) as { method?: unknown; subscription?: unknown; id?: unknown } | null;
    if (!m || typeof m !== 'object') return;
    if (m.method === 'ping') {
      /* The venue answers a ping, never the hub: the asker waits for the real «pong» (none while the line is down). */
      line.pingers.add(sid);
      if (line.up && !line.pingOut) {
        line.pingOut = true;
        line.ws!.send(JSON.stringify({ method: 'ping' }));
      }
      return;
    }
    if ((m.method === 'subscribe' || m.method === 'unsubscribe') && m.subscription && typeof m.subscription === 'object') {
      const sub = m.subscription as Record<string, unknown>;
      const key = subKey(sub);
      if (m.method === 'unsubscribe') {
        seat.subs.delete(key);
        this.recountRoutes(seat, line);
        return this.release(line, key, sid);
      }
      seat.subs.add(key);
      seat.routes.add(routeOfSub(sub));
      let ask = line.asks.get(key);
      if (!ask) {
        ask = { sub, holders: new Set() };
        line.asks.set(key, ask);
        if (line.up) line.ws!.send(JSON.stringify({ method: 'subscribe', subscription: sub }));
      }
      const late = ask.holders.size > 0;
      ask.holders.add(sid);
      this.to(seat, JSON.stringify({ channel: 'subscriptionResponse', data: { method: 'subscribe', subscription: sub } }));
      const kept = late ? line.kept.get(routeOfSub(sub)) : undefined;
      if (kept) this.to(seat, kept);
      return;
    }
    // Anything else (a `post` read): sent as it is; its answer goes back to this socket alone.
    if (typeof m.id === 'number') line.posts.set(m.id, sid);
    if (line.up) line.ws!.send(text);
  }

  private recountRoutes(seat: Seat, line: Line): void {
    seat.routes.clear();
    for (const key of seat.subs) {
      const ask = line.asks.get(key);
      if (ask) seat.routes.add(routeOfSub(ask.sub));
    }
  }

  private to(seat: Seat, text: string): void {
    if (seat.local) seat.local.deliver(text);
    else this.deps.bus!.post({ h: 'to', to: seat.page, sid: seat.sid, text });
  }

  private openLine(line: Line): void {
    const ws = this.deps.open(line.url);
    line.ws = ws;
    ws.onopen = () => {
      if (line.ws !== ws) return;
      line.up = true;
      for (const { sub } of line.asks.values()) ws.send(JSON.stringify({ method: 'subscribe', subscription: sub }));
      /* Pings asked while the line was coming up go out now: their answer is the venue's. */
      if (line.pingers.size && !line.pingOut) {
        line.pingOut = true;
        ws.send(JSON.stringify({ method: 'ping' }));
      }
      const ping = () => {
        line.ping = this.deps.setTimer(() => {
          if (line.ws !== ws || ws.readyState !== OPEN) return;
          ws.send(JSON.stringify({ method: 'ping' }));
          line.pingOut = true;
          ping();
        }, PING_MS);
      };
      ping();
      for (const seat of this.seats.values()) if (seat.url === line.url) this.tellOpened(seat);
    };
    ws.onmessage = (event) => {
      if (line.ws !== ws || typeof event.data !== 'string' || event.data.length > FRAME_LIMIT) return;
      this.heardReal(line, event.data);
    };
    ws.onclose = () => {
      if (line.ws !== ws) return;
      this.lineDown(line);
    };
    ws.onerror = () => {};
  }

  private heardReal(line: Line, text: string): void {
    const message = parse(text) as { channel?: unknown; data?: unknown } | null;
    if (!message) return;
    if (message.channel === 'post') {
      const id = Number((message.data as { id?: unknown } | null)?.id);
      const sid = line.posts.get(id);
      line.posts.delete(id);
      const seat = sid ? this.seats.get(sid) : undefined;
      if (seat) this.to(seat, text);
      return;
    }
    if (message.channel === 'error') {
      for (const seat of this.seats.values()) if (seat.url === line.url) this.to(seat, text);
      return;
    }
    if (message.channel === 'pong') {
      /* The venue's own answer: every socket that pinged hears it, each once. */
      line.pingOut = false;
      for (const sid of line.pingers) {
        const seat = this.seats.get(sid);
        if (seat) this.to(seat, text);
      }
      line.pingers.clear();
      return;
    }
    const route = routeOfMessage(message);
    if (!route) return;
    if (KEPT.test(route)) line.kept.set(route, text);
    let remote = false;
    for (const seat of this.seats.values()) {
      if (seat.url !== line.url || !hears(seat.routes, route)) continue;
      if (seat.local) seat.local.deliver(text);
      else remote = true;
    }
    if (remote) this.deps.bus!.post({ h: 'data', url: line.url, route, text });
  }

  private lineDown(line: Line): void {
    this.closeLine(line);
    line.asks.clear();
    line.kept.clear();
    line.posts.clear();
    line.pingers.clear();
    line.pingOut = false;
    // Every socket on it closes; its feed opens again, and the line with it — a little later.
    this.deps.bus!.post({ h: 'down', url: line.url, epoch: this.epoch });
    for (const seat of [...this.seats.values()]) {
      if (seat.url !== line.url) continue;
      this.seats.delete(seat.sid);
      seat.local?.drop();
    }
    line.retry = this.deps.setTimer(() => {
      line.retry = null;
      if ([...this.seats.values()].some((s) => s.url === line.url) && !line.ws) this.openLine(line);
    }, RETRY_MS);
  }

  private closeLine(line: Line): void {
    const ws = line.ws;
    line.ws = null;
    line.up = false;
    if (line.ping !== null) this.deps.clearTimer(line.ping);
    if (line.idle !== null) this.deps.clearTimer(line.idle);
    if (line.retry !== null) this.deps.clearTimer(line.retry);
    line.ping = line.idle = line.retry = null;
    try {
      ws?.close();
    } catch {
      // Closing already.
    }
  }
}

/** Whether a socket that asked for these routes hears a message of `route`: `*` kinds reach every socket with one. */
function hears(routes: ReadonlySet<string>, route: string): boolean {
  if (routes.has(route)) return true;
  if (!route.startsWith('#')) return false;
  for (const r of routes) if (r.startsWith('#')) return true;
  return false;
}

/**
 * A socket of the hub, as a feed sees it: a WebSocket's state, `send`, `close` and its four handlers. Through the hub
 * while it can be; straight to the venue (`direct`) when the hub cannot carry it — no channel, no leader, an account's ask.
 */
export class HubSocket implements SocketLike {
  readyState = CONNECTING;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  /** The real socket this one went straight to, when it did. */
  direct: SocketLike | null = null;
  private readonly sent = new Map<string, string>();
  private readonly routes = new Set<string>();
  private wait: unknown = null;
  private queued: string[] = [];
  private opening = false;
  private readonly hub: Hub;
  readonly sid: string;
  readonly url: string;

  constructor(hub: Hub, sid: string, url: string) {
    this.hub = hub;
    this.sid = sid;
    this.url = url;
  }

  /** @internal */
  hears(route: string): boolean {
    return hears(this.routes, route);
  }

  /** @internal */
  waiting(timer: unknown): void {
    if (this.wait !== null) this.hub.untimer(this.wait);
    this.wait = timer ?? null;
  }

  send(text: string): void {
    if (this.readyState !== OPEN) return;
    const m = parse(text) as { method?: unknown; subscription?: unknown } | null;
    const sub = m && typeof m.subscription === 'object' && m.subscription ? (m.subscription as Record<string, unknown>) : null;
    if (sub && (m!.method === 'subscribe' || m!.method === 'unsubscribe')) {
      const key = subKey(sub);
      if (m!.method === 'subscribe') {
        this.sent.set(key, text);
        this.routes.add(routeOfSub(sub));
      } else {
        this.sent.delete(key);
        this.routes.clear();
        for (const kept of this.sent.values()) {
          const s = (parse(kept) as { subscription?: Record<string, unknown> } | null)?.subscription;
          if (s) this.routes.add(routeOfSub(s));
        }
      }
      // An account's ask is never shared: this socket goes straight to the venue, its asks with it.
      if (m!.method === 'subscribe' && namesAccount(sub) && !this.direct) return this.goDirect(true);
    }
    if (this.direct) {
      if (this.direct.readyState === OPEN) this.direct.send(text);
      else this.queued.push(text);
      return;
    }
    this.hub.sendFrom(this, text);
  }

  close(): void {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED;
    if (this.wait !== null) this.hub.untimer(this.wait);
    this.hub.closeFrom(this);
    const real = this.direct;
    if (real) {
      real.onclose = null;
      try {
        real.close();
      } catch {
        // Closing already.
      }
    }
  }

  /**
   * @internal The hub's line is up for this socket. As a WebSocket does, it opens after the turn that made it: a feed
   * sets its handlers right after it opens a socket, and an open said at once would reach none of them.
   */
  opened(): void {
    if (this.readyState !== CONNECTING || this.direct || this.opening) return;
    if (this.wait !== null) this.hub.untimer(this.wait);
    this.wait = null;
    this.opening = true;
    queueMicrotask(() => {
      this.opening = false;
      if (this.readyState !== CONNECTING || this.direct) return;
      this.readyState = OPEN;
      this.onopen?.({});
    });
  }

  /** @internal A message for this socket. */
  deliver(text: string): void {
    if (this.readyState !== OPEN) return;
    this.onmessage?.({ data: text });
  }

  /** @internal The hub can no longer carry this socket: it closes, and its feed opens a new one. */
  drop(): void {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED;
    if (this.wait !== null) this.hub.untimer(this.wait);
    this.hub.closeFrom(this);
    this.onclose?.({});
  }

  /**
   * @internal Straight to the venue: a real socket of its own. Open already (an account's ask), it stays open to its feed and
   * sends every ask it has sent once the real one is up; still connecting, it opens with the real one.
   */
  goDirect(open = false): void {
    if (this.direct || this.readyState === CLOSED) return;
    if (this.wait !== null) this.hub.untimer(this.wait);
    if (open) this.hub.leftHub(this);
    const real = this.hub.openReal(this.url);
    this.direct = real;
    this.queued = open ? [...this.sent.values()] : [];
    real.onopen = () => {
      if (this.readyState === CLOSED) return;
      for (const text of this.queued) real.send(text);
      this.queued = [];
      if (this.readyState === CONNECTING) {
        this.readyState = OPEN;
        this.onopen?.({});
      }
    };
    real.onmessage = (event) => this.readyState === OPEN && this.onmessage?.(event);
    real.onclose = () => {
      if (this.readyState === CLOSED) return;
      this.readyState = CLOSED;
      this.hub.closeFrom(this);
      this.onclose?.({});
    };
    real.onerror = () => this.onerror?.({});
  }
}
