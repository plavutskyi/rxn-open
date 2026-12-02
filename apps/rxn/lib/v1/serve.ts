/**
 * The public REST at rxn.gg/v1 answering a request: a standard `Request` in, a `Response` out — the route
 * (`app/v1/[[...path]]/route.ts`) only hands it over, so the tests run it as it is.
 *
 * - **Off unless the build says so** (`RXN_API`, `lib/network.ts`): off, the site answers `/v1` with its own 404 page
 *   (`next.config.ts` sends it there); this handler, if reached, answers 404 too.
 * - **Read only:** `GET` and `HEAD` (and `OPTIONS` for a browser's question); anything else is 405. No route signs,
 *   sends, takes a key or reads an account. The one thing it takes in is a subscription to market events, under
 *   `/v1/webhooks` (`webhooks/http.ts`), held to the same limits.
 * - **No key, honest limits:** `V1_LIMITS.perMinute` requests a minute per caller's address, said on every answer in
 *   `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` and `RateLimit-Policy`; past it, 429 with `Retry-After`.
 *   An address over its limit is answered from this instance's memory until its wait ends — a flood costs no store call.
 * - **Each address its share of Hyperliquid:** what an address's misses cost Hyperliquid is counted against it,
 *   `V1_LIMITS.callerWeightPerMinute` a minute (`fixed.ts` says what each miss weighed); past it, 429 — so one address
 *   cannot spend the budget everyone shares.
 * - **Hyperliquid's weight shared:** every read takes its weight from one budget all instances share (`budget.ts`);
 *   spent, the answer is 503 with `Retry-After` — never a queue, never a stale answer passed off as fresh.
 * - **Kept on the server:** a successful answer is kept for its route's few seconds (`cache.ts`), under the market's own
 *   name — `BTC`, `btc` and `Btc` are one answer — and Hyperliquid is asked one fixed question per market (`fixed.ts`).
 * - **Failures in words:** 400 with what is wrong in the query, 404 for a market Hyperliquid does not list, 502 when
 *   Hyperliquid did not answer — never this machine's stack.
 * - **Any site may read it** (`Access-Control-Allow-Origin: *`): nothing in it is anyone's own.
 * - **Verdicts**: three more routes — the cost to hold, an order checked before signing, the cheapest venue —
 *   only while the deployment's `RXN_VERDICTS` is on (`verdicts`), each the MCP tool of the same name on the same reads,
 *   weight and kept answers; off, they are no route (404) and not in the document.
 * - **Skill passports**: `/agents/{id}/passport` only while `RXN_SKILLS` is on (`skills`) — an agent's
 *   passport from public fills with the requests it was counted from and its hash (`passport`); each request it makes
 *   to Hyperliquid reserves its weight from the caller's share first; kept `SKILL_ROUTES`' ten minutes. Off — no route.
 * - **Elysium**: five more routes under `/v1/elysium`, only while the deployment's `RXN_ELYSIUM_READS` is on
 *   (`elysium`), from GeckoTerminal, DexScreener, DefiLlama and Elysium's RPC within budgets of their own
 *   (`elysium.ts`) — never Hyperliquid's weight but HYPE's mark; off, they are no route (404) and not in the document.
 * - **The market wire**: `/markets/{coin}/wire` only while the deployment's `RXN_WIRE` is on (`wire`) — what is
 *   new on one market from RXN's calendar and Hyperliquid, and the deployment's own news and filings (`wireExtras`); its
 *   slow parts are kept in the same kept answers (a listing half a day, the week of funding until the next hour).
 * - **Receipts**: while the deployment's `RXN_RECEIPTS` is on and it holds its key (`receipts`), every answer
 *   carries its signed receipt (`lib/reads/receipt.ts`) — its sources, the questions asked of Hyperliquid and when each
 *   was answered, its age and whether it was kept, its digest, one figure to check, and the Ed25519 signature over them
 *   — stamped and signed again when a kept answer is served; and `POST /v1/verify` checks a receipt — its signature
 *   always, then its figure with one read of Hyperliquid now (`lib/reads/verify.ts`): `VERIFY_LIMITS` a minute per
 *   address, the checks' own budget of weight, a body of at most `VERIFY_LIMITS.bodyBytes`. Off, or no key — the
 *   answers are as they were and `/v1/verify` is no route.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { ReadError } from '../reads/error.ts';
import { WeightSpentError } from '../reads/hl.ts';
import { findMarket, type MarketData } from '../reads/market.ts';
import { ShareSpentError, type SharedReader } from './fixed.ts';
import { READS, type ReadDeps } from '../reads/read.ts';
import { isVerdict, VERDICTS } from '../reads/verdicts.ts';
import { isWireRead, WIRE_READS, type WireExtras } from '../reads/wire.ts';
import { ELYSIUM_READS, isElysiumRead, type ElysiumDeps } from '../reads/elysium/read.ts';
import { ElysiumSpentError } from '../reads/elysium/sources.ts';
import { ElysiumShareSpentError, elysiumShareOf, reserveOf } from './elysium.ts';
import type { AnswerCache } from './cache.ts';
import type { Passport } from '../../engine/skill-passport.ts';
import { openApiOf, V1_VERSION } from './openapi.ts';
import { argsOf, pathParamsOf, routeOf, routesOf, V1_LIMITS } from './routes.ts';
import type { Taken, Window } from './window.ts';
import { serveWebhooks } from './webhooks/http.ts';
import { RedisDownError } from '../redis/quiet.ts';
import { receiptOf, restamp, signReceipt, withReceipt, type Receipt, type ReceiptDoor } from '../reads/receipt.ts';
import type { ReceiptSigner } from '../reads/receipt-key.ts';
import { traced, type ReadNote } from '../reads/trail.ts';
import { checkValue } from '../reads/schema.ts';
import { VERIFY_LIMITS, verifyInputs, verifyReceipt, type VerifyDeps } from '../reads/verify.ts';
import type { WebhookStore } from './webhooks/store.ts';
import type { PartBudget } from './budget.ts';

export type V1Deps = Readonly<{
  /** The build's switch (`RXN_API`): off — every address under `/v1` is a 404. */
  on: boolean;
  reads: ReadDeps;
  /** The callers' window (`window.ts`): their requests, and their share of Hyperliquid's weight. */
  window: Window;
  cache: AnswerCache;
  now: () => number;
  /** Who is asking, as a key that names no one (a hash of the address the host saw). */
  callerOf: (request: Request, scope?: 'webhooks') => string;
  /** The site the document names: `https://rxn.gg` on production. */
  origin: string;
  /** The webhooks' store (`webhooks/store.ts`): the project's Redis, or none — and then no webhooks (503). */
  webhooks?: WebhookStore | null;
  /** The verdicts' routes while `RXN_VERDICTS` is on; off — they are no route. */
  verdicts?: boolean;
  /** The skills' route while `RXN_SKILLS` is on; off — it is no route. */
  skills?: boolean;
  /** An agent's passport (`lib/skills/passport.ts`), or null — no such agent. */
  passport?: (id: string) => Promise<Passport | null>;
  /** Elysium's reads while `RXN_ELYSIUM_READS` is on; none — their routes are no route. */
  elysium?: ElysiumDeps | null;
  /** The market wire's route while `RXN_WIRE` is on; off — it is no route. */
  wire?: boolean;
  /** What only this deployment holds for the wire: its news and its editor's filings (`lib/wire/server.ts`); none — said so. */
  wireExtras?: WireExtras | null;
  /**
   * Where a part of Hyperliquid's weight counts (`budget.ts` `PartBudget`): the window every instance shares, this
   * instance's memory, and what this instance alone may spend while that cannot be read — the terminal's wire route
   * keeps its part in it (`lib/wire/serve.ts`).
   */
  parts?: PartBudget;
  /**
   * The receipts while `RXN_RECEIPTS` is on and the deployment holds its key (`RXN_RECEIPT_KEY`): the key they
   * are signed with, the checks' reader — Hyperliquid now, within their own budget — and the daily check's sample; none — off.
   */
  receipts?: Readonly<{ verify: VerifyDeps; signer: ReceiptSigner; offer?: ((receipt: Receipt) => void) | null }> | null;
}>;

const MINUTE = 60_000;
/** When the webhooks' store does not answer, ask again after this. */
const STORE_WAIT_S = 30;
const EXPOSED = 'RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, RateLimit-Policy, Retry-After';
/** The headers a browser may send with a read: the ordinary ones, nothing that carries a key. */
export const ALLOWED_HEADERS = 'Accept, Accept-Language, Cache-Control, Content-Type, If-None-Match';
const BASE: Readonly<Record<string, string>> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Expose-Headers': EXPOSED,
  'X-Robots-Tag': 'noindex',
};

/** A share of Hyperliquid's weight: how to take from it, and how to give back what a read that was not made took. */
export type Share = Readonly<{ take: (weight: number, force?: boolean) => Promise<Taken>; give: (taken: Taken) => Promise<void> }>;

/** Whose request is running now: its address's share of Hyperliquid's weight (`fixed.ts` → `reserve`). */
const running = new AsyncLocalStorage<Share>();

/** A share in a window, under one key, `limit` a minute. */
export function shareOf(window: Window, key: string, limit: number, now: () => number): Share {
  return {
    take: (weight, force = false) => window.take(key, weight, limit, MINUTE, now(), force),
    give: async (taken) => {
      if (taken.id) await window.give(key, taken.id);
    },
  };
}

const NOTHING = async () => undefined;

/**
 * The dexes whose lists a reading answered with: those with markets in it, as they answered now — not a dex with no
 * market (read again only every ten minutes), one that did not answer, or one gone from Hyperliquid's list.
 */
function dexesRead(data: MarketData | null): string[] {
  if (!data) return [];
  return [...new Set(data.markets.map((m) => m.dex))].filter((dex) => !data.unanswered.includes(dex));
}

/** Runs `work` under another share than a request's — the webhooks' cron's own (`app/api/cron/v1-webhooks`). */
export function withShare<T>(share: Share, work: () => Promise<T>): Promise<T> {
  return running.run(share, work);
}

/**
 * A miss is about to go to Hyperliquid for one market's own data: its weight is taken from the share of the address
 * whose request is running — atomically, in the window's one step — or the read is refused (`ShareSpentError`). The
 * answer gives the weight back: the shared budget or Hyperliquid refused the read after all, and nothing was spent.
 */
export async function reserve(weight: number, force = false): Promise<() => Promise<void>> {
  const share = running.getStore();
  if (!share) return NOTHING;
  const taken = await share.take(weight, force);
  if (!taken.ok) throw new ShareSpentError(taken.waitMs);
  return () => share.give(taken);
}

/** Callers over their limit, until when — this instance's own memory, asked before any store. */
const blockedOf = new WeakMap<V1Deps, Map<string, number>>();
const MAX_BLOCKED = 20_000;

function json(request: Request, status: number, body: unknown | string, headers: Readonly<Record<string, string>> = {}): Response {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(request.method === 'HEAD' ? null : text, { status, headers: { ...BASE, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}

/** The words a read fails with, for a caller of the REST: it names the REST's routes, not the MCP's tools. */
const restWords = (words: string): string => words.replace('Use list_markets to find its name', 'GET /v1/markets lists every name').replace('elysium_new_tokens lists', 'GET /v1/elysium/new-tokens lists');

/** The cache's key: the route and its arguments in one order, whatever order the query gave them in. */
const keyOf = (read: string, args: Readonly<Record<string, unknown>>) => `${read}:${JSON.stringify(Object.keys(args).sort().map((k) => [k, args[k]]))}`;

/** The caller's limit as every answer says it (`RateLimit-*`, IETF draft). */
function limitHeaders(taken: Pick<Taken, 'used' | 'resetMs'>): Record<string, string> {
  return {
    'RateLimit-Limit': String(V1_LIMITS.perMinute),
    'RateLimit-Remaining': String(Math.max(0, V1_LIMITS.perMinute - taken.used)),
    'RateLimit-Reset': String(Math.max(1, Math.ceil(taken.resetMs / 1000))),
    'RateLimit-Policy': `${V1_LIMITS.perMinute};w=60`,
  };
}

function tooMany(request: Request, waitMs: number, limits: Record<string, string>, words: string): Response {
  const wait = Math.max(1, Math.ceil(waitMs / 1000));
  return json(request, 429, { error: `${words} Ask again in ${wait} s.`, retryInSeconds: wait }, { ...limits, 'Retry-After': String(wait) });
}

export async function serveV1(request: Request, segments: readonly string[], deps: V1Deps): Promise<Response> {
  if (!deps.on) return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const hooks = segments[0] === 'webhooks';
  const receipts = deps.receipts ?? null;
  const verify = receipts !== null && segments.length === 1 && segments[0] === 'verify';
  if (verify && request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...BASE, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': ALLOWED_HEADERS, 'Access-Control-Max-Age': '86400', Allow: 'POST, OPTIONS' } });
  }
  if (verify && request.method !== 'POST') return json(request, 405, { error: 'A receipt is checked with POST: its JSON — `{ "receipt": … }` or `{ "answer": … }` — in the body.' }, { Allow: 'POST, OPTIONS' });
  if (request.method === 'OPTIONS') {
    /* The webhooks are server to server: no CORS — a page on another site cannot subscribe in its visitors' names. */
    if (hooks) return new Response(null, { status: 204, headers: { Allow: 'GET, HEAD, POST, DELETE, OPTIONS', 'Cache-Control': 'no-store' } });
    return new Response(null, { status: 204, headers: { ...BASE, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': ALLOWED_HEADERS, 'Access-Control-Max-Age': '86400', Allow: 'GET, HEAD, OPTIONS' } });
  }
  if (!hooks && !verify && request.method !== 'GET' && request.method !== 'HEAD') return json(request, 405, { error: 'The API only reads: GET (or HEAD). The one thing it takes in is a webhook subscription, at /v1/webhooks.' }, { Allow: 'GET, HEAD, OPTIONS' });

  const url = new URL(request.url);
  /* The switches the routes beyond the reads stand behind: off, a route is no route and not in the document. */
  const elysium = deps.elysium ?? null;
  const switches = { verdicts: deps.verdicts === true, skills: deps.skills === true && typeof deps.passport === 'function', elysium: elysium !== null, wire: deps.wire === true, receipts: receipts !== null };
  if (segments.length === 0) {
    return json(request, 200, { name: 'RXN public API', version: V1_VERSION, readOnly: true, openapi: `${deps.origin}/v1/openapi.json`, docs: `${deps.origin}/docs/developers#rest`, routes: [...routesOf(switches).map((r) => `/v1${r.path}`), ...(receipts ? ['/v1/verify'] : [])], limits: { requestsPerMinute: V1_LIMITS.perMinute } }, { 'Cache-Control': 'public, max-age=300' });
  }
  if (segments.length === 1 && segments[0] === 'openapi.json') return json(request, 200, openApiOf(deps.origin, switches), { 'Cache-Control': 'public, max-age=300' });

  const found = hooks || verify ? null : routeOf(segments, switches);
  if (!hooks && !verify && !found) return json(request, 404, { error: `No such route. Every route is in ${deps.origin}/v1/openapi.json.` });

  /* A caller over its limit is answered from memory until its wait ends: a flood never reaches the store. */
  const now = deps.now();
  const caller = deps.callerOf(request);
  let blocked = blockedOf.get(deps);
  if (!blocked) blockedOf.set(deps, (blocked = new Map()));
  const until = blocked.get(caller);
  if (until !== undefined && until > now) return tooMany(request, until - now, limitHeaders({ used: V1_LIMITS.perMinute, resetMs: until - now }), `Too many requests from this address: ${V1_LIMITS.perMinute} a minute.`);
  if (until !== undefined) blocked.delete(caller);
  const block = (waitMs: number) => {
    if (blocked.size >= MAX_BLOCKED) for (const [k, v] of blocked) if (v <= now) blocked.delete(k);
    if (blocked.size < MAX_BLOCKED) blocked.set(caller, now + waitMs);
  };

  const taken = await deps.window.take(`ip:${caller}`, 1, V1_LIMITS.perMinute, MINUTE, now);
  const limits = limitHeaders(taken);
  if (!taken.ok) {
    block(taken.waitMs);
    return tooMany(request, taken.waitMs, limits, `Too many requests from this address: ${V1_LIMITS.perMinute} a minute.`);
  }

  if (verify) return checkReceipt(request, deps, receipts!.verify, caller, limits);

  if (hooks || !found) {
    /* The subscriptions live only in the store: one that does not answer now is a 503 to ask again, never this machine's stack. */
    const answer = await serveWebhooks(request, segments.slice(1), { store: deps.webhooks ?? null, window: deps.window, now: deps.now, callerOf: (r) => deps.callerOf(r, 'webhooks') }).catch((error: unknown) => {
      /* Redis down is said once by its fuse; anything else, here — the caller still gets words, not a stack. */
      if (!(error instanceof RedisDownError)) console.error(JSON.stringify({ route: 'v1/webhooks', failed: error instanceof Error ? error.message.slice(0, 200) : 'failed' }));
      return { status: 503, body: { error: `The webhooks' store does not answer now. Ask again in ${STORE_WAIT_S} s.`, retryInSeconds: STORE_WAIT_S }, headers: { 'Retry-After': String(STORE_WAIT_S) } as Readonly<Record<string, string>> };
    });
    /* No CORS on the webhooks' answers: they are for servers. */
    const own = { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store', ...limits, ...(answer.headers ?? {}) };
    if (answer.status === 204) return new Response(null, { status: 204, headers: own });
    return new Response(request.method === 'HEAD' ? null : JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...own } });
  }

  const parsed = argsOf(found.route, found.params, url.searchParams);
  if ('problem' in parsed) return json(request, 400, { error: `Invalid request: ${parsed.problem}.` }, limits);

  try {
    const read = found.route.read;
    /* The market by its own name: `btc` and `BTC` are one question, one answer kept — a token's address likewise. */
    let args = parsed.args;
    if (isElysiumRead(read)) {
      if (typeof args.address === 'string') args = { ...args, address: args.address.toLowerCase() };
    } else if (pathParamsOf(found.route).includes('coin') || typeof args.coin === 'string') {
      const market = findMarket(await deps.reads.markets.read([String(args.coin)]), String(args.coin));
      if (market) args = { ...args, coin: market.coin };
    }
    const key = keyOf(read, args);
    const fresh = { ...limits, 'Cache-Control': `private, max-age=${Math.max(1, Math.floor(found.route.ttlMs / 1000))}` };
    const kept = await deps.cache.get(key, now, found.route.ttlMs).catch(() => null);
    if (kept !== null) return json(request, 200, receipts || kept.includes('"receipt"') ? servedAgain(kept, receipts?.signer ?? null, deps.now()) : kept, { ...fresh, 'X-RXN-Cache': 'hit' });
    const door: ReceiptDoor | null = receipts ? { network: deps.reads.hl.network, api: deps.reads.hl.api, verify: `POST ${deps.origin}/v1/verify`, signer: receipts.signer } : null;
    const notes: ReadNote[] = [];
    const stamped = (data: Record<string, unknown>): Record<string, unknown> => {
      if (!door || !receipts) return data;
      const receipt = signReceipt(receiptOf({ tool: read, door, args, data, notes, now: deps.now() }), door.signer);
      receipts.offer?.(receipt);
      return withReceipt(data, receipt);
    };

    /* Each of this address's misses reserves its weight from the address's share before it is read (`reserve`). */
    const share = shareOf(deps.window, `share:${caller}`, V1_LIMITS.callerWeightPerMinute, deps.now);
    if (read === 'get_passport') {
      const passport = await traced(notes, () => running.run(share, () => deps.passport!(String(args.id))));
      if (!passport) return json(request, 404, { error: `No agent «${String(args.id)}» on rxn.gg.` }, limits);
      const body = JSON.stringify(stamped(passport as unknown as Record<string, unknown>));
      await deps.cache.set(key, body, found.route.ttlMs, now).catch(() => undefined);
      return json(request, 200, body, { ...fresh, 'X-RXN-Cache': 'miss' });
    }
    /* Elysium's misses ask its sources from the caller's own share of them (`elysium.ts`), never from Hyperliquid's. */
    const result = await traced(notes, () =>
      isElysiumRead(read)
        ? running.run(share, () => ELYSIUM_READS[read]({ ...elysium!, sources: elysium!.sources.as(reserveOf(elysiumShareOf(deps.window, caller, deps.now))) }, args))
        : running.run(share, () => (isVerdict(read) ? VERDICTS[read](deps.reads, args) : isWireRead(read) ? WIRE_READS[read]({ ...deps.reads, keep: deps.cache, extras: deps.wireExtras ?? null }, args) : READS[read](deps.reads, args, null))),
    );
    if (result.error) return json(request, 502, { error: typeof result.data === 'string' ? result.data : 'Hyperliquid did not answer as it should; ask again.' }, limits);
    const data = result.data as Record<string, unknown>;
    if (!isElysiumRead(read)) {
      /* The lists' age is when Hyperliquid answered them — here or on another instance — not when they were put together. */
      const listsAt = 'listsAt' in deps.reads.hl ? (deps.reads.hl as SharedReader).listsAt(dexesRead(deps.reads.markets.known())) : null;
      if (listsAt !== null && typeof data?.asOf === 'string' && listsAt < Date.parse(data.asOf)) data.asOf = new Date(listsAt).toISOString();
    }
    /* The receipt last: its digest is of the answer as it is sent, its age corrected above. */
    const body = JSON.stringify(stamped(data));
    await deps.cache.set(key, body, found.route.ttlMs, now).catch(() => undefined);
    return json(request, 200, body, { ...fresh, 'X-RXN-Cache': 'miss' });
  } catch (error) {
    if (error instanceof ShareSpentError) return tooMany(request, error.retryInMs, limits, `This address asked Hyperliquid for ${V1_LIMITS.callerWeightPerMinute} of its weight this minute — its share; what is kept on the server is still answered.`);
    if (error instanceof ElysiumShareSpentError) return tooMany(request, error.retryInMs, limits, error.message);
    if (error instanceof ElysiumSpentError) {
      const wait = Math.max(1, Math.ceil(error.retryInMs / 1000));
      return json(request, 503, { error: `${error.message.replace(/ — ask again in \d+ s\.$/, '.')} Ask again in ${wait} s.`, retryInSeconds: wait }, { ...limits, 'Retry-After': String(wait) });
    }
    if (error instanceof ReadError) return json(request, error.status, { error: restWords(error.message) }, limits);
    if (error instanceof WeightSpentError) {
      const wait = Math.max(1, Math.ceil(error.retryInMs / 1000));
      return json(request, 503, { error: `The server’s share of Hyperliquid’s request weight is spent for now. Ask again in ${wait} s.`, retryInSeconds: wait }, { ...limits, 'Retry-After': String(wait) });
    }
    return json(request, 502, { error: 'Hyperliquid did not answer; ask again.' }, limits);
  }
}

/** A kept answer served again: its receipt stamped with its age now and as kept, and signed again — or, with receipts off, taken away. */
function servedAgain(kept: string, signer: ReceiptSigner | null, now: number): string {
  let data: unknown;
  try {
    data = JSON.parse(kept);
  } catch {
    return kept;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !('receipt' in data)) return kept;
  const { receipt, ...rest } = data as Record<string, unknown> & { receipt: Receipt };
  return JSON.stringify(signer ? { ...rest, receipt: restamp(receipt, now, signer) } : rest);
}

/** The body of a check, read as it comes and never past `VERIFY_LIMITS.bodyBytes`; null — too large. */
async function bodyOf(request: Request): Promise<string | null> {
  const said = Number(request.headers.get('content-length'));
  if (Number.isFinite(said) && said > VERIFY_LIMITS.bodyBytes) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > VERIFY_LIMITS.bodyBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(parts));
}

/** `POST /v1/verify`: a receipt checked with one read of Hyperliquid now, within the address's checks a minute. */
async function checkReceipt(request: Request, deps: V1Deps, verify: VerifyDeps, caller: string, limits: Record<string, string>): Promise<Response> {
  const paced = await deps.window.take(`verify:${caller}`, 1, VERIFY_LIMITS.perCallerPerMinute, MINUTE, deps.now());
  if (!paced.ok) return tooMany(request, paced.waitMs, limits, `Too many checks from this address: ${VERIFY_LIMITS.perCallerPerMinute} a minute.`);
  const text = await bodyOf(request).catch(() => null);
  if (text === null) return json(request, 413, { error: `A check’s body is at most ${VERIFY_LIMITS.bodyBytes.toLocaleString('en-US')} bytes: send the receipt alone.` }, limits);
  let args: unknown;
  try {
    args = JSON.parse(text);
  } catch {
    return json(request, 400, { error: 'The body is not JSON: send `{ "receipt": … }` or `{ "answer": … }`.' }, limits);
  }
  const problem = checkValue(verifyInputs(), args, 'body');
  if (problem) return json(request, 400, { error: `Invalid request: ${problem.replace('is not a field of this tool', 'is not a field of a check')}.` }, limits);
  try {
    const result = await verifyReceipt(verify, args as Record<string, unknown>);
    return json(request, 200, result.data, limits);
  } catch (error) {
    if (error instanceof ReadError) return json(request, error.status, { error: error.message }, limits);
    if (error instanceof WeightSpentError) {
      const wait = Math.max(1, Math.ceil(error.retryInMs / 1000));
      return json(request, 503, { error: `The checks’ share of Hyperliquid’s request weight is spent for now. Ask again in ${wait} s.`, retryInSeconds: wait }, { ...limits, 'Retry-After': String(wait) });
    }
    return json(request, 502, { error: 'Hyperliquid did not answer; ask again.' }, limits);
  }
}
