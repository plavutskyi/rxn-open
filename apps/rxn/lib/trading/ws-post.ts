/**
 * Dedicated Hyperliquid Write WebSocket (`method: "post"`, `type: "action"`):
 * Keeps a warm, persistent TLS WebSocket solely for signed `/exchange` actions so rapid scalper DOM clicks skip
 * HTTP connection setup and head-of-line queuing behind public orderbook traffic.
 *
 * Safety invariants (matching `venue.ts`):
 * - Never sends unless the socket is ALREADY open; when cold/reconnecting returns `{ sent: false }` immediately so
 *   `venue.ts` falls back to HTTP `POST /exchange` with zero added delay while warming the socket for the next click.
 * - Once `socket.send()` is called, the action is in-flight: any close, error, timeout, or unreadable reply rejects
 *   with `{ sent: true, silent: true }` so `venue.ts` throws `VenueSilentError` and NEVER double-sends the order.
 *
 * Pure relative/stdlib TypeScript so `node --test` tests it directly with injected mock sockets.
 */

export interface WriteSocketLike {
  readonly readyState: number;
  readonly tunneled?: boolean;
  send(data: string): void;
  close(): void;
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener?(type: string, listener: (event: unknown) => void): void;
}

export type WritePostResult =
  | Readonly<{ sent: false }>
  | Readonly<{ sent: true; ok: true; payload: unknown }>
  | Readonly<{ sent: true; ok: false; silent: boolean; error?: string }>;

type Pending = {
  resolve: (r: WritePostResult) => void;
  timer: ReturnType<typeof setTimeout>;
};

const WS_OPEN = 1;
const HEARTBEAT_MS = 25_000;
const RECONNECT_MIN_MS = 1_500;
const RECONNECT_MAX_MS = 15_000;
const DEFAULT_TIMEOUT_MS = 18_000;

export interface WriteSocketClient {
  /** Ensures a persistent Write-WS connection is opening or open. Safe to call repeatedly. */
  warm(): void;
  /** Whether the underlying socket is currently OPEN and ready for zero-handshake dispatch. */
  ready(): boolean;
  /** Whether the open Write-WS is currently routed through RXN Desktop's native Rust proxy tunnel. */
  tunneled(): boolean;
  /**
   * Attempts to dispatch a signed Hyperliquid exchange payload over the warm Write-WS.
   * Returns `{ sent: false }` immediately if the socket is not currently OPEN (never blocks or queues before send).
   */
  post(payload: unknown, signal?: AbortSignal, timeoutMs?: number): Promise<WritePostResult>;
  /** Closes the socket and clears timers. */
  close(): void;
}

export function createWriteSocket(opts: Readonly<{
  url: string;
  createSocket?: (url: string) => WriteSocketLike;
  heartbeatMs?: number;
}>): WriteSocketClient {
  const make = opts.createSocket ?? ((url: string) => new WebSocket(url) as unknown as WriteSocketLike);
  const heartbeatMs = opts.heartbeatMs ?? HEARTBEAT_MS;

  let ws: WriteSocketLike | null = null;
  let closedByUser = false;
  let nextId = 1;
  let backoff = RECONNECT_MIN_MS;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  const pending = new Map<number, Pending>();

  const clearTimers = () => {
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const failAllSilent = () => {
    for (const [id, p] of pending.entries()) {
      clearTimeout(p.timer);
      pending.delete(id);
      p.resolve({ sent: true, ok: false, silent: true });
    }
  };

  const scheduleReconnect = () => {
    if (closedByUser || reconnectTimer !== null) return;
    const wait = backoff;
    backoff = Math.min(RECONNECT_MAX_MS, Math.round(backoff * 1.8));
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, wait);
    (reconnectTimer as unknown as { unref?: () => void }).unref?.();
  };

  const handleMessage = (raw: unknown) => {
    const data = typeof raw === 'string' ? raw : typeof (raw as { data?: unknown })?.data === 'string' ? (raw as { data: string }).data : null;
    if (!data) return;
    let msg: { channel?: unknown; data?: { id?: unknown; response?: { type?: unknown; payload?: unknown } } };
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (msg.channel !== 'post' || !msg.data || typeof msg.data.id !== 'number') return;
    const entry = pending.get(msg.data.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(msg.data.id);

    const res = msg.data.response;
    if (!res || typeof res !== 'object') {
      entry.resolve({ sent: true, ok: false, silent: true });
      return;
    }
    if (res.type === 'action' && res.payload && typeof res.payload === 'object' && !Array.isArray(res.payload)) {
      entry.resolve({ sent: true, ok: true, payload: res.payload });
      return;
    }
    if (res.type === 'error' && typeof res.payload === 'string' && res.payload.trim()) {
      entry.resolve({ sent: true, ok: false, silent: false, error: res.payload.slice(0, 200) });
      return;
    }
    entry.resolve({ sent: true, ok: false, silent: true });
  };

  const connect = () => {
    if (closedByUser || ws !== null) return;
    try {
      const sock = make(opts.url);
      ws = sock;
      sock.addEventListener('open', () => {
        if (ws !== sock) return;
        backoff = RECONNECT_MIN_MS;
        if (pingTimer !== null) clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws === sock && sock.readyState === WS_OPEN) {
            try {
              sock.send('{"method":"ping"}');
            } catch {
              /* Ignore ping error; close event will handle reconnect. */
            }
          }
        }, heartbeatMs);
        (pingTimer as unknown as { unref?: () => void }).unref?.();
      });
      sock.addEventListener('message', handleMessage);
      const onDrop = () => {
        if (ws !== sock) return;
        ws = null;
        if (pingTimer !== null) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        failAllSilent();
        scheduleReconnect();
      };
      sock.addEventListener('close', onDrop);
      sock.addEventListener('error', onDrop);
    } catch {
      ws = null;
      scheduleReconnect();
    }
  };

  return {
    warm() {
      closedByUser = false;
      connect();
    },
    ready() {
      return ws !== null && ws.readyState === WS_OPEN;
    },
    tunneled() {
      return ws !== null && ws.readyState === WS_OPEN && ws.tunneled === true;
    },
    post(payload: unknown, signal?: AbortSignal, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<WritePostResult> {
      if (signal?.aborted) return Promise.resolve({ sent: false });
      const sock = ws;
      if (!sock || sock.readyState !== WS_OPEN) {
        if (!closedByUser) connect();
        return Promise.resolve({ sent: false });
      }
      const id = nextId++;
      const wire = JSON.stringify({ method: 'post', id, request: { type: 'action', payload } });
      return new Promise<WritePostResult>((resolve) => {
        const cleanup = () => {
          signal?.removeEventListener('abort', onAbort);
        };
        const finish = (r: WritePostResult) => {
          cleanup();
          resolve(r);
        };
        const onAbort = () => {
          const entry = pending.get(id);
          if (!entry) return;
          clearTimeout(entry.timer);
          pending.delete(id);
          finish({ sent: true, ok: false, silent: true });
        };
        const timer = setTimeout(() => {
          if (!pending.delete(id)) return;
          finish({ sent: true, ok: false, silent: true });
        }, timeoutMs);
        pending.set(id, { resolve: finish, timer });
        signal?.addEventListener('abort', onAbort, { once: true });
        try {
          sock.send(wire);
        } catch {
          clearTimeout(timer);
          pending.delete(id);
          /* send() threw synchronously before bytes left the socket: safe to report not sent? Conservatively treat as silent if unsure, or unsent if socket already closed. */
          finish(sock.readyState !== WS_OPEN ? { sent: false } : { sent: true, ok: false, silent: true });
        }
      });
    },
    close() {
      closedByUser = true;
      clearTimers();
      failAllSilent();
      const sock = ws;
      ws = null;
      try {
        sock?.close();
      } catch {
        /* Ignore. */
      }
    },
  };
}
