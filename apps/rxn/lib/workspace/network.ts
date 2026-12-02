/**
 * Desk network routing, proxy parser, live ping monitor, and config export/import (RXN Pro Desk v2).
 *
 * - Inside `RXN Desktop` (Tauri 2 + Rust), drives the native Rust proxy router (`__RXN_DESKTOP__.network`):
 *   Direct, HTTP/HTTPS Proxy, SOCKS5 Proxy (`ip:port` or `ip:port:user:pass`), and custom Hyperliquid RPC/WS endpoints
 *   (Tokyo AWS, Fast Ping, Dwellir, Hydromancer) with real TCP/TLS RTT measurement.
 * - On Web, measures live Hyperliquid API/WS RTT and lets traders export/import their full desk profile.
 *
 * Pure helpers (`parseProxyLine`, `sanitizeNetConfig`) have zero browser dependencies (`node --test` imports directly).
 */

export type NetMode = 'direct' | 'http' | 'socks5' | 'custom';

export type NetConfig = Readonly<{
  mode: NetMode;
  host: string;
  port: number | null;
  username: string;
  password: string;
  customInfoUrl: string;
  customWsUrl: string;
  customExchangeUrl: string;
}>;

export const DEFAULT_NET_CONFIG: NetConfig = {
  mode: 'direct',
  host: '',
  port: null,
  username: '',
  password: '',
  customInfoUrl: '',
  customWsUrl: '',
  customExchangeUrl: '',
};

export type PingResult = Readonly<{
  ok: boolean;
  ms: number | null;
  route: string;
  error?: string;
}>;

/**
 * Parses common scalper proxy shorthand formats (CScalp / Tiger.Trade / Vataga / Fast Ping):
 * - `1.2.3.4:1080`
 * - `1.2.3.4:1080:user:pass`
 * - `socks5://user:pass@1.2.3.4:1080`
 * - `http://1.2.3.4:8080`
 */
export function parseProxyLine(raw: string): Partial<NetConfig> | null {
  const line = raw.trim();
  if (!line) return null;

  /* URL format: socks5://user:pass@host:port or http(s)://host:port */
  const urlMatch = /^(socks5h?|https?):\/\/(?:([^:@\s]+):([^@\s]*)@)?([a-zA-Z0-9.-]+):(\d{1,5})\/?$/i.exec(line);
  if (urlMatch) {
    const scheme = urlMatch[1]!.toLowerCase();
    const port = Number(urlMatch[5]);
    if (!(port >= 1 && port <= 65535)) return null;
    return {
      mode: scheme.startsWith('socks5') ? 'socks5' : 'http',
      host: urlMatch[4]!,
      port,
      username: urlMatch[2] ?? '',
      password: urlMatch[3] ?? '',
    };
  }

  /* Colon format: host:port or host:port:user:pass */
  const parts = line.split(':');
  if (parts.length === 2 || parts.length === 4) {
    const host = parts[0]!.trim();
    const port = Number(parts[1]!.trim());
    if (!host || !/^[a-zA-Z0-9.-]+$/.test(host) || !(Number.isInteger(port) && port >= 1 && port <= 65535)) return null;
    return {
      host,
      port,
      username: parts[2] ?? '',
      password: parts[3] ?? '',
    };
  }
  return null;
}

export function sanitizeNetConfig(raw: unknown): NetConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_NET_CONFIG;
  const r = raw as Record<string, unknown>;
  const mode: NetMode = r.mode === 'http' || r.mode === 'socks5' || r.mode === 'custom' ? r.mode : 'direct';
  const host = typeof r.host === 'string' ? r.host.trim().slice(0, 255) : '';
  const port = typeof r.port === 'number' && Number.isInteger(r.port) && r.port >= 1 && r.port <= 65535 ? r.port : null;
  const username = typeof r.username === 'string' ? r.username.slice(0, 128) : '';
  const password = typeof r.password === 'string' ? r.password.slice(0, 128) : '';
  const httpsOrEmpty = (v: unknown) => (typeof v === 'string' && /^https:\/\/[^\s]+$/i.test(v.trim()) ? v.trim().slice(0, 512) : '');
  const wssOrEmpty = (v: unknown) => (typeof v === 'string' && /^wss:\/\/[^\s]+$/i.test(v.trim()) ? v.trim().slice(0, 512) : '');
  return {
    mode,
    host,
    port,
    username,
    password,
    customInfoUrl: httpsOrEmpty(r.customInfoUrl),
    customWsUrl: wssOrEmpty(r.customWsUrl),
    customExchangeUrl: httpsOrEmpty(r.customExchangeUrl),
  };
}

export type DesktopWsEvent =
  | Readonly<{ kind: 'open'; id: number; route: string }>
  | Readonly<{ kind: 'message'; id: number; data: string }>
  | Readonly<{ kind: 'error'; id: number; message: string }>
  | Readonly<{ kind: 'close'; id: number; code: number; reason: string }>;

export type DesktopNetBridge = Readonly<{
  getConfig: () => Promise<NetConfig>;
  setConfig: (config: NetConfig) => Promise<NetConfig>;
  ping: (config?: NetConfig) => Promise<PingResult>;
  /** Routes signed `/exchange` JSON through the native Rust proxy/RPC router; returns null in Direct mode. */
  exchange?: (body: string) => Promise<Readonly<{ status: number; body: string }> | null>;
  /** Routes Hyperliquid `/info` JSON through the native Rust proxy/RPC router; returns null in Direct mode. */
  info?: (body: string) => Promise<Readonly<{ status: number; body: string }> | null>;
  /** Opens a native Rust SOCKS5/HTTP/Custom-RPC tunneled WebSocket; returns null in Direct mode. */
  wsOpen?: (url: string) => Promise<Readonly<{ id: number; route: string }> | null>;
  wsSend?: (id: number, data: string) => Promise<void>;
  wsClose?: (id: number) => Promise<void>;
  onWsEvent?: (listener: (event: DesktopWsEvent) => void) => () => void;
}>;

export type DesktopWindowsBridge = Readonly<{
  /** Opens a same-origin companion window (Screener, Journal, extra Scalp Desk) on another monitor. */
  open: (path?: string, reuse?: boolean) => Promise<void>;
  close: () => Promise<void>;
}>;

/** Returns the native Rust network bridge when running inside RXN Desktop; null in a regular browser. */
export function desktopNet(): DesktopNetBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __RXN_DESKTOP__?: { network?: DesktopNetBridge } };
  return w.__RXN_DESKTOP__?.network ?? null;
}

/** Returns the native multi-monitor window launcher when running inside RXN Desktop; null on web. */
export function desktopWindows(): DesktopWindowsBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { __RXN_DESKTOP__?: { windows?: DesktopWindowsBridge } };
  return w.__RXN_DESKTOP__?.windows ?? null;
}

/** Whether the page is running inside the RXN Desktop shell (via Tauri bridge or ?desktop=1). */
export function isDesktopShell(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { __RXN_DESKTOP__?: unknown };
  if (w.__RXN_DESKTOP__) return true;
  try {
    return new URLSearchParams(window.location.search).get('desktop') === '1';
  } catch {
    return false;
  }
}

/** Measures real round-trip latency to Hyperliquid: via Rust proxy router in Desktop, or direct fetch on Web. */
export async function probeHyperliquidPing(config?: NetConfig): Promise<PingResult> {
  const bridge = desktopNet();
  if (bridge) {
    try {
      return await bridge.ping(config);
    } catch (err) {
      return { ok: false, ms: null, route: config?.mode ?? 'direct', error: err instanceof Error ? err.message : 'Ping failed' };
    }
  }
  /* Through the page's own reader of the venue (`lib/market/info.ts`): its weight counted with every other read of the
     page, and never while the venue has paused this browser (a 429) — that is «limited», not «offline». A browser's first
     read also pays for its permission ask (CORS) and, on a cold line, the handshake: the second read, right after it, is
     what an order meets — that one is the measure. The lightest read there is (`exchangeStatus`, weight 2). */
  const { hlFetchTick, hlPausedFor } = await import('../market/info.ts');
  const limited: PingResult = { ok: false, ms: null, route: 'direct', error: LIMITED };
  if (hlPausedFor() > 0) return limited;
  const once = async (): Promise<PingResult> => {
    const t0 = performance.now();
    const res = await hlFetchTick('https://api.hyperliquid.xyz/info', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'exchangeStatus' }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    if (res.status === 429) return limited;
    return { ok: res.ok, ms: Math.round(performance.now() - t0), route: 'direct' };
  };
  try {
    const first = await once();
    if (!first.ok) return first;
    const second = await once().catch(() => first);
    return second.ok && second.ms !== null && first.ms !== null ? { ...second, ms: Math.min(first.ms, second.ms) } : first;
  } catch {
    /* A refused read and a line down look alike to a page (a 429 comes without the venue's CORS words): offline only
       when the browser itself says it is; else the venue is limiting this address. */
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    return online ? limited : { ok: false, ms: null, route: 'direct', error: 'Unreachable' };
  }
}

/** A probe's word for the venue limiting this browser's address (a 429, or a refusal with the line up). */
export const LIMITED = 'limited';

/**
 * The line to Hyperliquid in one word, for the desk's head (the number stays in its hint and the network window):
 * `good` — the venue answers as fast as it can from far away (its servers are in Tokyo: from Europe a read takes about
 * 0.3 s); `fair` — slower, still fine for limit orders; `slow` — a market order would land late; `limited` — the venue
 * limits this address's reads for a moment (many tabs or apps on one connection); `off` — no answer, the line down.
 */
export type Speed = 'good' | 'fair' | 'slow' | 'limited' | 'off';

/** Up to this many ms a read is `good`; up to `FAIR_MS`, `fair`. */
export const GOOD_MS = 450;
export const FAIR_MS = 1_000;

export function speedOf(ping: Pick<PingResult, 'ok' | 'ms' | 'error'> | null): Speed | null {
  if (!ping) return null;
  if (!ping.ok && ping.error === LIMITED) return 'limited';
  if (!ping.ok || ping.ms === null || !Number.isFinite(ping.ms)) return 'off';
  return ping.ms <= GOOD_MS ? 'good' : ping.ms <= FAIR_MS ? 'fair' : 'slow';
}

/** Serializes the full Desk workspace + global DOM settings + signal levels for backup/sharing. */
export function exportDeskBundle(): string {
  if (typeof window === 'undefined') return '{}';
  const keys = ['rxn.desk.v1', 'rxn.desk.saved.v1', 'rxn.desk.prodom-global.v1', 'rxn.desk.levels.v1', 'rxn.desk.risk.v1'];
  const payload: Record<string, unknown> = { version: 2, exportedAt: new Date().toISOString(), storage: {} as Record<string, string> };
  const bag = payload.storage as Record<string, string>;
  for (const k of keys) {
    const v = window.localStorage.getItem(k);
    if (v !== null) bag[k] = v;
  }
  return JSON.stringify(payload, null, 2);
}

/** Imports a previously exported Desk JSON profile safely, returning the number of sections restored. */
export function importDeskBundle(raw: string): number {
  if (typeof window === 'undefined') return 0;
  const allowed = new Set(['rxn.desk.v1', 'rxn.desk.saved.v1', 'rxn.desk.prodom-global.v1', 'rxn.prodom.global.v1', 'rxn.desk.levels.v1', 'rxn.desk.risk.v1']);
  const parsed = JSON.parse(raw) as { storage?: Record<string, unknown> };
  if (!parsed || typeof parsed !== 'object' || !parsed.storage || typeof parsed.storage !== 'object') return 0;
  let restored = 0;
  for (const [k, v] of Object.entries(parsed.storage)) {
    if (!allowed.has(k) || typeof v !== 'string') continue;
    /* Verify valid JSON before storing. */
    JSON.parse(v);
    window.localStorage.setItem(k, v);
    restored += 1;
  }
  return restored;
}
