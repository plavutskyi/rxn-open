/**
 * RXN's hosted MCP server answering a request: MCP over Streamable HTTP (spec 2025-06-18 and 2025-11-25,
 * «Transports — Streamable HTTP») at rxn.gg/mcp — a standard `Request` in, a `Response` out; the route
 * (`app/mcp/route.ts`) only hands it over, so the tests run it as it is.
 *
 * - **Off unless the build says so** (`RXN_MCP_HOSTED`, `lib/network.ts`): off, the site answers `/mcp` with its own 404
 *   page (`next.config.ts` sends it there); the route, if reached, answers 404 before it builds anything (`hostedRoute`).
 * - **One endpoint, JSON answers:** `POST` a JSON-RPC message (or, before 2025-06-18, a batch) and read its answer as
 *   JSON; a notification or a response is `202` with no body. The server never asks the client anything, so it opens no
 *   stream: `GET` is `405`, as the spec allows.
 * - **No sessions:** nothing about a caller outlives its request — the server issues no `Mcp-Session-Id` (the spec lets a
 *   server go without one), every request is answered on its own, on whichever instance takes it, and `DELETE` has nothing
 *   to close (`405`). A preview is not kept: its link carries the order (`preview.ts`).
 * - **No key, any page:** nothing is anyone's own here and no request carries a credential, so any origin may call
 *   (`Access-Control-Allow-Origin: *`); a browser's preflight is answered. Nothing about the caller is kept but counters.
 * - **Limits per address**, in the project's Redis for every instance (`lib/v1/window.ts`, the REST's own window):
 *   `MCP_LIMITS.requestsPerMinute` requests a minute — past it `429` with `Retry-After` before the body is read, and the
 *   address answered from this instance's memory until its wait ends, so a flood costs no store call; and
 *   `callsPerMinute` and `callsPerHour` tool calls — past either, the call answers `isError` with `retryInSeconds`: a
 *   tool's failure in words the model reads and waits on, as the MCP package answers its own pace (`protocol.ts`).
 * - **Hyperliquid's weight shared with the site:** every read takes its weight from the budget all of rxn.gg's instances
 *   share with the public REST (`lib/v1/budget.ts`, `lib/reads/hl.ts`), and the address's misses from its share of it
 *   (`lib/v1/serve.ts` `reserve`) — an account's reading, which the REST never makes, counted too (`chargedReader`).
 *   Spent, a call answers `isError` with when to ask again; nothing is queued.
 * - **A ceiling of its own inside that budget** (`ceilingOf`): every call reads inside the hosted server's part of it,
 *   `MCP_LIMITS.weightPerMinute` a minute for all its callers on every instance, in the same window — so callers from
 *   any page, which this server answers, never spend what the REST, its webhooks and their retries read with. Only a
 *   read that goes to Hyperliquid counts; past the ceiling a call answers `isError` with when to ask again.
 * - **Size:** a message over `MCP_LIMITS.maxBodyBytes` is `413`, said or not in `Content-Length`: the body is read as it
 *   comes and never past the limit (`bodyOf`); a tool's answer is held to a chat's size.
 * - **Failures in words:** every refusal is JSON-RPC with words, never a bare status and never this machine's stack.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { weightOf, type HlReader } from '../reads/hl.ts';
import { PartSpentError, withinPart, type Part } from '../v1/budget.ts';
import { reserve, shareOf, withShare } from '../v1/serve.ts';
import type { Window } from '../v1/window.ts';
import { MCP_LIMITS, type McpLimits } from './limits.ts';
import { isProtocolVersion, newSession, parseError, toolContent, type JsonRpcId, type JsonRpcResponse, type McpServer } from './protocol.ts';

export type McpDeps = Readonly<{
  /** The build's switch (`RXN_MCP_HOSTED`): off — `/mcp` is a 404. */
  on: boolean;
  /** The server, made once (`hosted.ts`). */
  server: McpServer;
  /** The callers' counters — the REST's window: their requests, their calls, their share of Hyperliquid's weight. */
  window: Window;
  now: () => number;
  /** Who is asking, as a key that names no one (a hash of the address the host saw) — the REST's own. */
  callerOf: (request: Request) => string;
  /** The limits (`MCP_LIMITS`); a test gives smaller ones. */
  limits?: McpLimits;
}>;

const MINUTE = 60_000;
const HOUR = 3_600_000;
/** JSON-RPC's code for a server's own refusal; the words say which. */
const SERVER_ERROR = -32000;
const INTERNAL_ERROR = -32603;
const ALLOW = 'POST, OPTIONS';
/** What a browser may send: the transport's own headers, nothing that carries a key. */
export const ALLOWED_HEADERS = 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID';
const BASE: Readonly<Record<string, string>> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': 'Retry-After',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
};

function json(request: Request, status: number, body: unknown, headers: Readonly<Record<string, string>> = {}): Response {
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(body), { status, headers: { ...BASE, 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}

const refusal = (id: JsonRpcId | null, message: string, data?: unknown, code = SERVER_ERROR): JsonRpcResponse => ({ jsonrpc: '2.0', id, error: data === undefined ? { code, message } : { code, message, data } });

const seconds = (ms: number) => Math.max(1, Math.ceil(ms / 1000));

/** The most messages one JSON-RPC batch may carry (the protocol's older versions only; SDK clients send one at a time). */
export const MAX_BATCH = 10;

/** What reading one account costs Hyperliquid beyond its mode and its open orders: its state on every dex, and its spot. Each dex's open orders are charged as they are read (`chargedReader`). */
export const accountWeightOf = (dexes: number) => weightOf({ type: 'clearinghouseState' }) * Math.max(1, dexes) + weightOf({ type: 'spotClearinghouseState' });

const ACCOUNT_READS = new Set(['userAbstraction', 'clearinghouseState', 'spotClearinghouseState', 'frontendOpenOrders']);

/** A refusal of weight — the budget everyone shares, or the address's share — with when to ask again. */
type Spent = Error & { retryInMs: number };
const isSpent = (error: unknown): error is Spent => error instanceof Error && typeof (error as { retryInMs?: unknown }).retryInMs === 'number';

/** The weight a running call was refused while reading an account — said as the call's answer (`serveMcp`). */
const refusedIn = new AsyncLocalStorage<{ spent: Spent | null }>();

/**
 * A reader whose reading of an account — which the REST never makes — reserves its weight from the share of the caller
 * whose call is running (`reserve`) before it goes, the whole reading at once at its first read (the account's mode):
 * its state on each of `dexes()` dexes and its open orders. Given back when the read is then refused. A reading refused
 * its weight on the way — the share or the budget everyone shares — is noted for the call, which then says it as such
 * (`serveMcp`), never as a dex that did not answer. Every other read is the shared reader's as it is: a market's own
 * misses are reserved there already (`lib/v1/fixed.ts`), and the lists everyone needs are nobody's own.
 */
export function chargedReader<T extends HlReader>(hl: T, dexes: () => number): T {
  return {
    ...hl,
    async info(body, signal, protective) {
      const type = (body as { type?: unknown } | null)?.type;
      if (typeof type !== 'string' || !ACCOUNT_READS.has(type)) return hl.info(body, signal, protective);
      try {
        if (type === 'clearinghouseState' || type === 'spotClearinghouseState') return await hl.info(body, signal, protective);
        /* The mode reserves the account's states; the open orders of each dex it holds anything on are reserved one by one. */
        const back = await reserve(type === 'userAbstraction' ? weightOf(body) + accountWeightOf(dexes()) : weightOf(body), type === 'frontendOpenOrders');
        try {
          return await hl.info(body, signal, protective);
        } catch (error) {
          await back().catch(() => undefined);
          throw error;
        }
      } catch (error) {
        const box = refusedIn.getStore();
        if (box && !box.spent && isSpent(error)) box.spent = error;
        throw error;
      }
    },
  };
}

type Call = Readonly<{ jsonrpc: '2.0'; id: JsonRpcId; method: 'tools/call' }>;

const isToolCall = (item: unknown): item is Call => {
  const m = item as { jsonrpc?: unknown; method?: unknown; id?: unknown } | null;
  return !!m && typeof m === 'object' && m.jsonrpc === '2.0' && m.method === 'tools/call' && (typeof m.id === 'string' || typeof m.id === 'number');
};

/** Callers over their request limit, until when — this instance's own memory, asked before any store. */
const blockedOf = new WeakMap<McpDeps, Map<string, number>>();
const MAX_BLOCKED = 20_000;

/** The hosted server's part of Hyperliquid's weight, in the window every instance counts in (`MCP_LIMITS.weightPerMinute`). */
const CEILING_KEY = 'mcp:hl-weight';

/**
 * The hosted server's own ceiling inside the budget everyone shares (`lib/v1/budget.ts`, a part): `limit` a minute of
 * Hyperliquid's weight for all its callers together, counted in `window` — the project's Redis for every instance, or
 * this instance's memory. Past it a read is not made, and the call says when to ask again.
 */
export function ceilingOf(window: Window, limit: number, now: () => number): Part {
  return {
    async take(weight, after) {
      const taken = await window.take(CEILING_KEY, weight, limit, MINUTE, now(), after);
      if (!taken.ok) {
        const wait = Math.max(1_000, taken.waitMs);
        throw new PartSpentError(wait, `RXN's hosted MCP server has asked Hyperliquid for its ${limit} of weight this minute, all its callers together — ask again in ${seconds(wait)} s.`);
      }
      return async () => {
        if (taken.id) await window.give(CEILING_KEY, taken.id);
      };
    },
  };
}

const notFound = () => new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

/** What the route answers with (`app/mcp/route.ts`): off, a 404 before the server, its reader or its counters are built. */
export function hostedRoute(on: boolean, deps: () => McpDeps): (request: Request) => Promise<Response> {
  return on ? (request) => serveMcp(request, deps()) : async () => notFound();
}

/** The body as it comes, never read past `limit` bytes: `'large'` — it would be longer; `'broken'` — it broke off. */
async function bodyOf(request: Request, limit: number): Promise<string | 'large' | 'broken'> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => undefined);
        return 'large';
      }
      parts.push(value);
    }
  } catch {
    return 'broken';
  }
  return Buffer.concat(parts).toString('utf8');
}

export async function serveMcp(request: Request, deps: McpDeps): Promise<Response> {
  if (!deps.on) return notFound();
  const limits = deps.limits ?? MCP_LIMITS;
  const docs = `${deps.server.info.websiteUrl ?? 'https://rxn.gg'}/docs/developers#hosted`;

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...BASE, 'Access-Control-Allow-Methods': ALLOW, 'Access-Control-Allow-Headers': ALLOWED_HEADERS, 'Access-Control-Max-Age': '86400', Allow: ALLOW } });
  if (request.method !== 'POST') {
    const words =
      request.method === 'GET' || request.method === 'HEAD'
        ? `This is RXN's MCP server: POST each JSON-RPC message here — it opens no stream. How to connect: ${docs}`
        : request.method === 'DELETE'
          ? 'This server keeps no sessions: there is nothing to close.'
          : `Method not allowed: ${request.method.slice(0, 10)}. POST a JSON-RPC message.`;
    return json(request, 405, refusal(null, words), { Allow: ALLOW });
  }

  const accept = request.headers.get('accept');
  if (accept && !/application\/json|application\/\*|\*\/\*/i.test(accept)) return json(request, 406, refusal(null, 'Accept application/json: this server answers every message as JSON.'));
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return json(request, 415, refusal(null, 'Content-Type must be application/json.'));
  const version = request.headers.get('mcp-protocol-version');
  if (version !== null && !isProtocolVersion(version)) return json(request, 400, refusal(null, `Unsupported MCP-Protocol-Version: ${version.slice(0, 20)}.`));

  /* An address over its limit is answered from memory until its wait ends: a flood never reaches the store. */
  const now = deps.now();
  const caller = deps.callerOf(request);
  let blocked = blockedOf.get(deps);
  if (!blocked) blockedOf.set(deps, (blocked = new Map()));
  const tooMany = (waitMs: number) => {
    const wait = seconds(waitMs);
    return json(request, 429, refusal(null, `Too many requests from this address: ${limits.requestsPerMinute} a minute. Ask again in ${wait} s.`, { retryInSeconds: wait }), { 'Retry-After': String(wait) });
  };
  const until = blocked.get(caller);
  if (until !== undefined && until > now) return tooMany(until - now);
  if (until !== undefined) blocked.delete(caller);
  const taken = await deps.window.take(`mcp:req:${caller}`, 1, limits.requestsPerMinute, MINUTE, now);
  if (!taken.ok) {
    if (blocked.size >= MAX_BLOCKED) for (const [k, v] of blocked) if (v <= now) blocked.delete(k);
    if (blocked.size < MAX_BLOCKED) blocked.set(caller, now + taken.waitMs);
    return tooMany(taken.waitMs);
  }

  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > limits.maxBodyBytes) return json(request, 413, refusal(null, `Body too large: at most ${limits.maxBodyBytes.toLocaleString('en-US')} bytes.`));
  /* Said or not in Content-Length, the body is read as it comes and never past the limit. */
  const text = await bodyOf(request, limits.maxBodyBytes);
  if (text === 'large') return json(request, 413, refusal(null, `Body too large: at most ${limits.maxBodyBytes.toLocaleString('en-US')} bytes.`));
  if (text === 'broken') return json(request, 400, refusal(null, 'The message broke off before its end: send it again.'));
  let message: unknown;
  try {
    message = JSON.parse(text);
  } catch {
    return json(request, 400, parseError());
  }

  /* Each request on its own: a session of one message, on the version the client said it speaks. */
  const session = newSession(randomUUID());
  if (version !== null && isProtocolVersion(version)) session.protocolVersion = version;
  /* The address's share of Hyperliquid's weight: one count with its REST requests (the REST's own key). */
  const share = shareOf(deps.window, `share:${caller}`, limits.callerWeightPerMinute, deps.now);
  /* And the hosted server's own ceiling: every read of every call inside it. */
  const ceiling = ceilingOf(deps.window, limits.weightPerMinute, deps.now);
  const handle = (item: unknown) => withinPart(ceiling, () => withShare(share, () => deps.server.handle(item, session, request.signal, caller)));

  /** When this address may call a tool again; null — now. */
  const callWait = async (): Promise<Readonly<{ seconds: number; words: string }> | null> => {
    const at = deps.now();
    const minute = await deps.window.take(`mcp:call:${caller}`, 1, limits.callsPerMinute, MINUTE, at);
    if (!minute.ok) return { seconds: seconds(minute.waitMs), words: `Too many tool calls from this address: ${limits.callsPerMinute} a minute. Ask again in ${seconds(minute.waitMs)} s.` };
    const hour = await deps.window.take(`mcp:hour:${caller}`, 1, limits.callsPerHour, HOUR, at);
    if (hour.ok) return null;
    /* Not made: the minute's count is given back. */
    if (minute.id) await deps.window.give(`mcp:call:${caller}`, minute.id).catch(() => undefined);
    return { seconds: seconds(hour.waitMs), words: `Too many tool calls from this address: ${limits.callsPerHour} an hour. Ask again in ${seconds(hour.waitMs)} s.` };
  };

  const one = async (item: unknown): Promise<JsonRpcResponse | null> => {
    if (!isToolCall(item)) return (await handle(item)) as JsonRpcResponse | null;
    const wait = await callWait();
    if (wait) return { jsonrpc: '2.0', id: item.id, result: toolContent({ data: { error: wait.words, retryInSeconds: wait.seconds }, error: true }) };
    const box: { spent: Spent | null } = { spent: null };
    const answer = (await refusedIn.run(box, () => handle(item))) as JsonRpcResponse | null;
    const result = answer?.result as { isError?: boolean } | undefined;
    if (!box.spent || !answer || !result || result.isError) return answer;
    /* An account read only in part because its weight was refused: said as the refusal, with when to ask again. */
    const wait2 = seconds(box.spent.retryInMs);
    return { jsonrpc: '2.0', id: item.id, result: toolContent({ data: { error: `${box.spent.message.replace(/ — ask again in \d+ s\.$/, '.')} Ask again in ${wait2} s.`, retryInSeconds: wait2 }, error: true }) };
  };

  try {
    let answer: JsonRpcResponse | readonly JsonRpcResponse[] | null;
    const batchesSpoken = session.protocolVersion === null || session.protocolVersion < '2025-06-18';
    if (Array.isArray(message) && message.length > MAX_BATCH) return json(request, 400, refusal(null, `A batch of at most ${MAX_BATCH} messages: send the rest in another request.`, undefined, -32600));
    if (Array.isArray(message) && message.length > 0 && batchesSpoken) {
      const answers = (await Promise.all(message.map(one))).filter((a): a is JsonRpcResponse => a !== null);
      answer = answers.length > 0 ? answers : null;
    } else if (Array.isArray(message)) {
      /* An empty batch, or a batch on a version without them: the protocol's own refusal. */
      answer = await deps.server.handle(message, session, request.signal, caller);
    } else {
      answer = await one(message);
    }
    if (answer === null) return new Response(null, { status: 202, headers: BASE });
    return json(request, 200, answer);
  } catch {
    return json(request, 500, refusal(null, 'The server failed while answering; ask again.', undefined, INTERNAL_ERROR));
  }
}
