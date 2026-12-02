/**
 * MCP over Streamable HTTP (spec 2025-06-18, «Transports — Streamable HTTP»): one endpoint, `POST` a JSON-RPC message
 * and read its answer as JSON. This server opens no stream of its own (it never asks the client anything), so `GET`
 * answers 405, as the spec allows.
 *
 * - **Sessions:** `initialize` opens one and its id comes back in `Mcp-Session-Id`; every later message carries it — a
 *   message without it is 400, an unknown or closed one 404 (the client then starts again); `DELETE` closes it. A
 *   session keeps only its previews (`trading/`), for an hour after its last message.
 * - **Origin:** a browser page of another site must not drive a server on this machine (DNS rebinding): a request with
 *   an `Origin` that is not allowed is 403. Allowed: this machine's own pages, and the origins named in `origins`.
 * - **Where it listens:** 127.0.0.1 unless told otherwise. An agent key is never served to the network: the CLI refuses
 *   a key with any other host, and with a key every request carries the person's bearer token (`RXN_MCP_TOKEN`) — another
 *   program on the same machine cannot trade with it (`cli.ts`).
 * - **Size:** a body over 1 MB is 413 — never kept whole in memory.
 * - **Pace** (`perAddress`, the catalog's default — `cli.ts`): requests a minute from one network address; past it 429
 *   with `Retry-After` and the words. Behind a proxy (`trustProxy`) the address is the last hop of `X-Forwarded-For` —
 *   the one the proxy itself wrote. Tool calls a minute on one session are the protocol's pace (`protocol.ts`).
 * - **Browsers:** a page of an allowed origin may call (CORS: the preflight, and the session id it may read).
 * - **Pages:** `/` says what the server is and lists its tools as `tools/list` does; `/privacy`, `/terms` (`pages.ts`) —
 *   never on a server with a token (a person's own, with their key). `/healthz` answers for a load balancer. Every error
 *   is JSON-RPC with words, never a bare status.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { pageAt, PAGE_HEADERS } from './pages.ts';
import { isProtocolVersion, newSession, parseError, type McpServer, type Session } from './protocol.ts';
import { createLimiter } from './rate.ts';

export const MAX_BODY = 1_000_000;
export const SESSION_IDLE_MS = 3_600_000;
export const MAX_SESSIONS = 1_000;

export type HttpOptions = Readonly<{
  host?: string;
  port?: number;
  path?: string;
  /** Origins a browser page may call from, beyond this machine's own (`http://localhost:*`, `http://127.0.0.1:*`). */
  origins?: readonly string[];
  /** A bearer token every request must carry (`Authorization: Bearer …`) — required by the CLI when the server holds an agent key. */
  token?: string | null;
  /** Requests a minute from one network address; null — no pace. */
  perAddress?: number | null;
  /** The address is the last hop of `X-Forwarded-For` (a proxy in front of the server wrote it), not the socket's. */
  trustProxy?: boolean;
  /** Sessions held at once (default `MAX_SESSIONS`). */
  maxSessions?: number;
  /** Where the world reaches `/mcp` — said on the page at `/`. */
  publicUrl?: string | null;
  now?: () => number;
}>;

/** Who a request comes from, for the pace: the socket's address, or — behind a trusted proxy — the hop the proxy wrote. */
export function addressOf(req: IncomingMessage, trustProxy = false): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (trustProxy && typeof forwarded === 'string' && forwarded.trim() !== '') return forwarded.split(',').at(-1)!.trim();
  return req.socket.remoteAddress ?? 'unknown';
}

const CORS_HEADERS = 'content-type, accept, authorization, mcp-session-id, mcp-protocol-version, last-event-id';

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** Whether a request's `Origin` may call: none (not a browser), this machine's own page, or one named. */
export function originAllowed(origin: string | undefined, allowed: readonly string[] = []): boolean {
  if (origin === undefined || origin === '') return true;
  return LOCAL_ORIGIN.test(origin) || allowed.includes(origin);
}

/** Whether `Authorization` carries the token — compared in constant time. */
export function tokenMatches(header: string | undefined, token: string): boolean {
  const said = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const a = Buffer.from(said);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Kept = { session: Session; seenAt: number };

export function createHttpHandler(server: McpServer, options: HttpOptions = {}) {
  const path = options.path ?? '/mcp';
  const now = options.now ?? Date.now;
  const maxSessions = options.maxSessions ?? MAX_SESSIONS;
  const sessions = new Map<string, Kept>();
  const pace = options.perAddress ? { per: options.perAddress, limiter: createLimiter(options.perAddress, now) } : null;

  const stale = (kept: Kept) => kept.seenAt < now() - SESSION_IDLE_MS;
  const sweep = () => {
    for (const [id, kept] of sessions) if (stale(kept)) sessions.delete(id);
  };
  /* A session an hour unused is gone within a minute, whether or not anyone calls (the privacy policy says so, `legal.ts`). */
  setInterval(sweep, 60_000).unref();
  const send = (res: ServerResponse, status: number, body?: unknown, headers: Record<string, string> = {}) => {
    if (body === undefined) {
      res.writeHead(status, headers).end();
      return;
    }
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }).end(JSON.stringify(body));
  };
  const plain = (res: ServerResponse, status: number, message: string, headers: Record<string, string> = {}, data?: unknown) => send(res, status, { jsonrpc: '2.0', id: null, error: { code: -32000, message, ...(data === undefined ? {} : { data }) } }, headers);

  const readBody = (req: IncomingMessage): Promise<string | null> =>
    new Promise((resolve, reject) => {
      let size = 0;
      const chunks: Buffer[] = [];
      /* Past the limit nothing more is kept; the rest is drained so the client reads the 413. */
      req.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size <= MAX_BODY) chunks.push(chunk);
        else chunks.length = 0;
      });
      req.on('end', () => resolve(size > MAX_BODY ? null : Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/healthz' && req.method === 'GET') return send(res, 200, { ok: true, server: server.info.name, version: server.info.version });
    if (pace) {
      const waitMs = pace.limiter.take(addressOf(req, options.trustProxy));
      if (waitMs > 0) {
        const seconds = Math.ceil(waitMs / 1000);
        return plain(res, 429, `Too many requests from this address: ${pace.per} a minute. Try again in ${seconds} s.`, { 'retry-after': String(seconds) }, { retryInSeconds: seconds });
      }
    }
    if (url.pathname !== path) {
      /* A server with a token is a person's own, holding their key: it shows no page to anyone. */
      const page = !options.token && (req.method === 'GET' || req.method === 'HEAD') ? pageAt(url.pathname, server, { publicUrl: options.publicUrl, path, perAddress: pace?.per ?? null }) : null;
      if (page !== null) {
        res.writeHead(200, PAGE_HEADERS);
        res.end(req.method === 'HEAD' ? undefined : page);
        return;
      }
      return plain(res, 404, `Not found: this server answers MCP at ${path} (POST), and its pages at /, /privacy and /terms.`);
    }
    const origin = req.headers.origin;
    if (!originAllowed(origin, options.origins)) return plain(res, 403, 'Origin not allowed: a page of another site may not call this server.');
    /* A browser page of an allowed origin may read the answer and the session id it carries. */
    const cors: Record<string, string> = origin ? { 'access-control-allow-origin': origin, 'access-control-expose-headers': 'mcp-session-id', vary: 'origin' } : {};
    if (req.method === 'OPTIONS') return send(res, 204, undefined, { ...cors, 'access-control-allow-methods': 'POST, DELETE', 'access-control-allow-headers': CORS_HEADERS, 'access-control-max-age': '600' });
    if (options.token && !tokenMatches(req.headers.authorization, options.token)) return plain(res, 401, 'A bearer token is required: Authorization: Bearer <RXN_MCP_TOKEN>.', { 'www-authenticate': 'Bearer', ...cors });
    const version = req.headers['mcp-protocol-version'];
    if (typeof version === 'string' && !isProtocolVersion(version)) return plain(res, 400, `Unsupported MCP-Protocol-Version: ${version.slice(0, 20)}.`);
    const sessionId = typeof req.headers['mcp-session-id'] === 'string' ? req.headers['mcp-session-id'] : null;

    if (req.method === 'GET') return plain(res, 405, 'This server opens no stream: POST each JSON-RPC message.', { allow: 'POST, DELETE', ...cors });
    if (req.method === 'DELETE') {
      if (!sessionId) return plain(res, 400, 'No Mcp-Session-Id: name the session to close.', cors);
      return sessions.delete(sessionId) ? send(res, 204, undefined, cors) : plain(res, 404, 'Session not found: it was closed already, or it expired after an hour unused.', cors);
    }
    if (req.method !== 'POST') return plain(res, 405, `Method not allowed: ${String(req.method).slice(0, 10)}. POST a JSON-RPC message.`, { allow: 'POST, DELETE', ...cors });

    const accept = req.headers.accept;
    if (typeof accept === 'string' && accept !== '' && !/application\/json|\*\/\*|application\/\*/.test(accept)) return plain(res, 406, 'Accept application/json: this server answers every message as JSON.', cors);
    const type = req.headers['content-type'];
    if (typeof type !== 'string' || !/^application\/json\b/i.test(type)) return plain(res, 415, 'Content-Type must be application/json.', cors);
    const text = await readBody(req).catch(() => null);
    if (text === null) return plain(res, 413, `Body too large: at most ${MAX_BODY.toLocaleString('en-US')} bytes.`, cors);
    let message: unknown;
    try {
      message = JSON.parse(text);
    } catch {
      return send(res, 400, parseError(), cors);
    }

    const initializing = !Array.isArray(message) && (message as { method?: unknown } | null)?.method === 'initialize';
    let kept: Kept | undefined;
    const headers: Record<string, string> = { ...cors };
    if (initializing) {
      sweep();
      if (sessions.size >= maxSessions) return plain(res, 503, 'Too many open sessions on this server now; try again in a minute.', { 'retry-after': '60', ...cors });
      const id = randomUUID();
      kept = { session: newSession(id), seenAt: now() };
      sessions.set(id, kept);
      headers['mcp-session-id'] = id;
    } else {
      if (!sessionId) return plain(res, 400, 'No Mcp-Session-Id: initialize first.', cors);
      kept = sessions.get(sessionId);
      if (kept && stale(kept)) {
        sessions.delete(sessionId);
        kept = undefined;
      }
      if (!kept) return plain(res, 404, 'Session not found: it expired after an hour unused, or the server restarted. Initialize again.', cors);
      kept.seenAt = now();
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) controller.abort();
    });
    /* Who the call comes from — the pace's address — for what a tool keeps per caller (Elysium's shares of its sources). */
    const answer = await server.handle(message, kept.session, controller.signal, addressOf(req, options.trustProxy));
    if (answer === null) return send(res, 202, undefined, headers);
    return send(res, 200, answer, headers);
  };
}

/** The HTTP server, listening; resolves once it does. */
export function serveHttp(server: McpServer, options: HttpOptions = {}): Promise<Server> {
  const handler = createHttpHandler(server, options);
  const http = createServer((req, res) => {
    handler(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'The server failed while answering; try again.' } }));
    });
  });
  return new Promise((resolve, reject) => {
    http.once('error', reject);
    http.listen(options.port ?? 3720, options.host ?? '127.0.0.1', () => resolve(http));
  });
}
