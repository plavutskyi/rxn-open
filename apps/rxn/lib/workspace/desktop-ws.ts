/**
 * Transparent WebSocket adapter for RXN Desktop v0.2.0 native Rust proxy tunneling.
 *
 * - On Web (no `__RXN_DESKTOP__.network.wsOpen`): returns a plain `new WebSocket(url)` with zero overhead.
 * - Inside RXN Desktop: asks Rust `wsOpen(url)`.
 *   - Direct mode (`wsOpen` returns `null`): opens a standard `WebSocket(url)` and tracks it so switching
 *     from Direct → SOCKS5/HTTP/Custom RPC hot-reconnects every open window with zero app restart.
 *   - Proxy/RPC mode (`wsOpen` returns `{ id, route }`): tunnels all frames through Rust (`wsSend`/`wsClose`
 *     and `onWsEvent`) with `tunneled = true`, never falling back to direct IP on proxy errors.
 *
 * Relative imports only so `node --test` tests this module directly.
 */

import { desktopNet, type DesktopNetBridge, type DesktopWsEvent } from './network.ts';

export interface DesktopSocketLike {
  readonly url: string;
  readonly tunneled: boolean;
  readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string): void;
  close(): void;
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener(type: string, listener: (event: unknown) => void): void;
}

export type DesktopSocketDeps = Readonly<{
  bridge?: DesktopNetBridge | null;
  createNative?: (url: string) => DesktopSocketLike;
}>;

const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 3;
const NET_CHANNEL = 'rxn.desk.net.v1';

type Managed = {
  forceReconnect(): void;
  deliver(ev: DesktopWsEvent): void;
};

const active = new Set<Managed>();
const byId = new Map<number, Managed>();
let boundBridge: DesktopNetBridge | null = null;
let unbindBridge: (() => void) | null = null;
let netChannel: BroadcastChannel | null = null;

function ensureDemux(bridge: DesktopNetBridge): void {
  if (boundBridge === bridge) return;
  unbindBridge?.();
  boundBridge = bridge;
  unbindBridge =
    bridge.onWsEvent?.((ev) => {
      const target = byId.get(ev.id);
      target?.deliver(ev);
    }) ?? null;
}

function ensureChannel(): void {
  if (netChannel || typeof window === 'undefined' || typeof BroadcastChannel !== 'function') return;
  try {
    netChannel = new BroadcastChannel(NET_CHANNEL);
    (netChannel as unknown as { unref?: () => void }).unref?.();
    netChannel.onmessage = (ev) => {
      if ((ev.data as { kind?: unknown } | null)?.kind === 'reconnect') reconnectLocalSockets();
    };
  } catch {
    netChannel = null;
  }
}

function reconnectLocalSockets(): void {
  for (const sock of [...active]) sock.forceReconnect();
}

/** Closes every active Desktop socket in this window and every sibling window so feeds reconnect over the new route. */
export function reconnectDesktopSockets(): void {
  reconnectLocalSockets();
  try {
    ensureChannel();
    netChannel?.postMessage({ kind: 'reconnect' });
  } catch {
    /* Channel unavailable. */
  }
}

function nativeSocket(url: string): DesktopSocketLike {
  const ws = new WebSocket(url);
  return Object.assign(ws, { tunneled: false }) as unknown as DesktopSocketLike;
}

/** Opens a Hyperliquid WebSocket that automatically tunnels through RXN Desktop's native Rust proxy when enabled. */
export function openDesktopSocket(url: string, deps?: DesktopSocketDeps): DesktopSocketLike {
  const bridge = deps && 'bridge' in deps ? deps.bridge : desktopNet();
  const makeNative = deps?.createNative ?? nativeSocket;
  if (!bridge?.wsOpen || !bridge.wsSend || !bridge.wsClose) return makeNative(url);

  ensureDemux(bridge);
  ensureChannel();

  const listeners = new Map<string, Set<(event: unknown) => void>>();
  let readyState = CONNECTING;
  let tunneled = false;
  let tunnelId: number | null = null;
  let direct: DesktopSocketLike | null = null;
  let closed = false;

  const fire = (type: 'open' | 'message' | 'error' | 'close', event: unknown) => {
    if (type === 'open') wrapper.onopen?.(event);
    else if (type === 'message') wrapper.onmessage?.(event as { data: unknown });
    else if (type === 'error') wrapper.onerror?.(event);
    else if (type === 'close') wrapper.onclose?.(event);
    const set = listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(event);
      } catch {
        /* Listener error is isolated to the caller. */
      }
    }
  };

  const finishClose = (code = 1000, reason = '') => {
    if (readyState === CLOSED) return;
    readyState = CLOSED;
    active.delete(managed);
    if (tunnelId !== null) {
      byId.delete(tunnelId);
      tunnelId = null;
    }
    fire('close', { code, reason });
  };

  const managed: Managed = {
    forceReconnect() {
      if (readyState === CLOSED) return;
      closed = true;
      const d = direct;
      direct = null;
      if (d) {
        d.onopen = d.onmessage = d.onerror = d.onclose = null;
        try {
          d.close();
        } catch {
          /* Ignore. */
        }
      }
      const id = tunnelId;
      if (id !== null) {
        byId.delete(id);
        tunnelId = null;
        void bridge.wsClose?.(id).catch(() => undefined);
      }
      finishClose(1012, 'route changed');
    },
    deliver(ev) {
      if (closed || readyState === CLOSED) return;
      if (ev.kind === 'open') {
        if (readyState !== CONNECTING) return;
        readyState = OPEN;
        fire('open', {});
      } else if (ev.kind === 'message') {
        if (readyState !== OPEN) return;
        fire('message', { data: ev.data });
      } else if (ev.kind === 'error') {
        fire('error', { message: ev.message });
      } else if (ev.kind === 'close') {
        finishClose(ev.code, ev.reason);
      }
    },
  };

  const wrapper: DesktopSocketLike = {
    url,
    get tunneled() {
      return tunneled;
    },
    get readyState() {
      return readyState;
    },
    set readyState(v: number) {
      readyState = v;
    },
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
    send(data: string) {
      if (readyState !== OPEN || closed) return;
      if (direct) {
        direct.send(data);
        return;
      }
      if (tunnelId !== null) {
        void bridge.wsSend?.(tunnelId, data).catch(() => {
          finishClose(1006, 'send failed');
        });
      }
    },
    close() {
      if (closed) return;
      closed = true;
      active.delete(managed);
      const d = direct;
      direct = null;
      if (d) {
        d.onopen = d.onmessage = d.onerror = d.onclose = null;
        try {
          d.close();
        } catch {
          /* Ignore. */
        }
      }
      const id = tunnelId;
      if (id !== null) {
        byId.delete(id);
        tunnelId = null;
        void bridge.wsClose?.(id).catch(() => undefined);
      }
      readyState = CLOSED;
    },
    addEventListener(type: string, listener: (event: unknown) => void) {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(listener);
    },
    removeEventListener(type: string, listener: (event: unknown) => void) {
      listeners.get(type)?.delete(listener);
    },
  };

  active.add(managed);

  void bridge
    .wsOpen(url)
    .then((opened) => {
      if (closed) {
        if (opened) void bridge.wsClose?.(opened.id).catch(() => undefined);
        return;
      }
      if (opened === null) {
        /* Direct mode: open a standard WebSocket while staying tracked for instant hot-reconnect on route changes. */
        const sock = makeNative(url);
        direct = sock;
        sock.onopen = (ev) => {
          if (closed || direct !== sock) return;
          readyState = OPEN;
          fire('open', ev);
        };
        sock.onmessage = (ev) => {
          if (closed || direct !== sock) return;
          fire('message', ev);
        };
        sock.onerror = (ev) => {
          if (closed || direct !== sock) return;
          fire('error', ev);
        };
        sock.onclose = () => {
          if (direct !== sock) return;
          direct = null;
          finishClose(1000, '');
        };
        return;
      }
      tunneled = true;
      tunnelId = opened.id;
      byId.set(opened.id, managed);
    })
    .catch((err: unknown) => {
      /* Never silently fall back to direct IP when a proxy/custom route rejected or failed. */
      if (closed) return;
      const message = err instanceof Error ? err.message : 'proxy socket failed';
      fire('error', { message });
      finishClose(1006, message);
    });

  return wrapper;
}
