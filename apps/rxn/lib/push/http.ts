/**
 * Web Push over plain `Request` and `Response` — the route handlers only call these, so the tests run them as
 * they are:
 *
 *   POST   /api/push         a browser's subscription with what it watches → `{ said }`: the price alerts push said, for
 *                            the browser to drop
 *   DELETE /api/push         notifications off: the server forgets this browser
 *   GET    /api/cron/push    the watch (`watch.ts`) — Vercel Cron, `Authorization: Bearer <CRON_SECRET>`
 *
 * Until push is live (`server.ts` `pushStore`: `RXN_PUSH=on`, the VAPID pair, the project's Redis, `CRON_SECRET`)
 * `/api/push` answers 404 and the cron does nothing. Only from RXN's own pages, a small JSON body, the endpoint a real
 * push service, a limit of asks per address (`rate`) and a few new browsers a day per network (`busy`), and an
 * account's browsers counted per network (`limits.ts`); a caller is a salted hash of its internet address or network,
 * never the address (RXN's privacy policy). A browser the watch has no room for is refused with why (`full`, `account`),
 * so the page never says «on» for it; an ask refused for its rate leaves what is kept of the browser as it was (the page
 * says nothing new). Nothing secret is answered or logged.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { configFromEnv as botConfigOf } from '../vendor/rxn-bot/src/config.ts';
import { clientOf, sameSecret } from '../vendor/rxn-bot/src/http.ts';
import { infoClient, type Info } from '../vendor/rxn-bot/src/hyperliquid.ts';
import { networkConfig, networkOf } from '../network.ts';
import { V1_LIMITS } from '../v1/limits.ts';
import { redisWindow, type Window } from '../v1/window.ts';
import { PUSH_LIMITS } from './limits.ts';
import { pushRedisOf, pushStore, vapidFrom, type Env } from './server.ts';
import type { PushRun, PushStore } from './store.ts';
import { isPushEndpoint, watchOf } from './subscription.ts';
import { runPushWatch, type Send, type SharedBudget } from './watch.ts';

const MAX_BODY = 16_384;
const DAY_MS = 86_400_000;
/** Asks of `/api/push` one caller may make in ten minutes: a page tells the server on each change of its alerts. */
export const API_LIMIT = { limit: PUSH_LIMITS.apiPerTenMinutes, windowMs: 10 * 60_000 } as const;

/** An IPv6 address's first `groups` groups — one caller, however many addresses of its block it uses (as `lib/v1/server.ts`). */
export function v6Net(ip: string, groups: number): string {
  const bare = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  const [head = '', tail] = bare.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, groups).map((g) => g.padStart(4, '0')).join(':');
}

/** An IPv4 address, or one written as IPv6 (`::ffff:a.b.c.d`): itself; null for anything else. */
function v4Of(ip: string): string | null {
  const bare = ip.toLowerCase().replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');
  const octets = bare.split('.');
  return octets.length === 4 && octets.every((o) => /^\d{1,3}$/.test(o) && Number(o) <= 255) ? octets.map((o) => String(Number(o))).join('.') : null;
}

/**
 * Who asked, as the store keeps it: a hash of the internet address, salted with the deployment's own secret — what the
 * limits count by, never the address itself (RXN's privacy policy: an IP only hashed, or in memory for a minute). An
 * IPv6 address is its block, as the public REST counts it (`lib/v1/server.ts`): `api` — the asks, by a /64 (one
 * device's network); `new` — the new browsers a day, by a /48 (one site), so a block of addresses is never many new
 * callers; `seat` — an account's browsers, by a /64 (one subscriber's line: a provider's /48 or a mobile network is many
 * people, and one of them never takes another's room). An IPv4 address is itself for all three.
 */
export function callerOf(request: Request, env: Env, scope: 'api' | 'new' | 'seat' = 'api'): string {
  const salt = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || 'here';
  const ip = clientOf(request);
  const net = v4Of(ip) ?? (ip.includes(':') ? `${v6Net(ip, scope === 'new' ? 3 : 4)}::/${scope === 'new' ? 48 : 64}` : ip);
  return createHash('sha256').update(`rxn-push|${salt}|${scope}|${net}`).digest('hex').slice(0, 32);
}

const NO_STORE = { 'cache-control': 'no-store' } as const;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...NO_STORE, 'content-type': 'application/json; charset=utf-8' } });
const notFound = () => json(404, { error: 'Not found.' });

/** Sent by a page or the worker of this very site: the browser says so, and no other site can make it say so. */
export function ownSite(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

async function jsonOf(request: Request): Promise<unknown> {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return undefined;
  // A body said to be large is not read at all.
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return undefined;
  const text = await request.text();
  if (text.length > MAX_BODY) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export type PushRouteDeps = Readonly<{ env?: Env; store?: PushStore | null; now?: number }>;

/** `/api/push`: POST keeps a browser's watch, DELETE forgets it. */
export async function pushRoute(request: Request, deps: PushRouteDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const store = deps.store === undefined ? pushStore(env) : deps.store;
  if (!store || !vapidFrom(env)) return notFound();
  if (request.method !== 'POST' && request.method !== 'DELETE') return json(405, { error: 'Method not allowed.' });
  if (!ownSite(request)) return json(403, { error: 'Forbidden.' });
  const now = deps.now ?? Date.now();
  const caller = callerOf(request, env);
  // Too many asks: nothing is changed, and the page keeps saying what it said of this browser (`rate`, never `busy`).
  if (!(await store.hit(`api:${caller}`, API_LIMIT.limit, API_LIMIT.windowMs, now))) return json(429, { error: 'Too many requests.', why: 'rate' });
  const body = await jsonOf(request);
  if (request.method === 'DELETE') {
    const endpoint = (body as { endpoint?: unknown } | undefined)?.endpoint;
    if (!isPushEndpoint(endpoint)) return json(400, { error: 'Not a push subscription.' });
    await store.remove(endpoint);
    return new Response(null, { status: 204, headers: NO_STORE });
  }
  const watch = watchOf(body);
  if (!watch) return json(400, { error: 'Not a push subscription.' });
  // A browser kept anew counts against its network's day — only one there is room for, taken in the same step that keeps
  // it (`KEEP_SCRIPT`), so a refusal for room spends nothing: a script cannot fill the watch from one place, and a person
  // refused while push is full is not locked out after. An account's browsers are counted per line (`seat`): a
  // stranger's network never takes the person's own room. No lock: asks at once never wait on one another.
  const network = callerOf(request, env, 'new');
  const saved = await store.save(watch, now, { caller: callerOf(request, env, 'seat'), day: { name: `new:${network}`, limit: PUSH_LIMITS.newRowsPerCallerDay, windowMs: DAY_MS } });
  if (!saved.ok && saved.why === 'busy') return json(429, { error: 'Too many new devices from this network today.', why: 'busy' });
  if (!saved.ok) return json(503, { error: saved.why === 'account' ? 'This account has the most devices push takes from this network.' : 'Push is full for now.', why: saved.why });
  return json(200, { said: saved.said });
}

/** Vercel Cron's call: the project's `CRON_SECRET` as a bearer token; null — no secret, nothing runs. */
export function cronAllowed(request: Request, env: Env): boolean | null {
  const secret = env.CRON_SECRET?.trim();
  if (!secret) return null;
  const auth = request.headers.get('authorization') ?? '';
  return sameSecret(auth.startsWith('Bearer ') ? auth.slice(7) : null, secret);
}

export type CronDeps = Readonly<{ env?: Env; store?: PushStore | null; info?: Info; send?: Send; now?: () => number; fetchImpl?: typeof fetch; shared?: SharedBudget | null }>;

/**
 * The deployment's shared budget of Hyperliquid's weight — the public REST's own window (`lib/v1/budget.ts`, `hl-weight`
 * under `rxn:v1:`), so the two never spend more than it between them but for push's own reads (`limits.ts`).
 */
export function sharedBudgetOf(env: Env, fetchImpl: typeof fetch = fetch, now: () => number = Date.now): SharedBudget | null {
  const redis = pushRedisOf(env, fetchImpl);
  return redis ? sharedBudgetFrom(redisWindow(redis, sharedPrefixOf(env)), now) : null;
}

/** The REST's prefix in Redis (`v1PrefixOf` of `lib/v1/server.ts`, the same words — a test holds them so), without its reads. */
export const sharedPrefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? 'rxn:v1:' : `rxn:v1:${env.VERCEL_ENV?.trim() || 'local'}:`);

/** Push's takes from a window of the REST's: the same key and limit `lib/v1/budget.ts` takes from. */
export function sharedBudgetFrom(window: Window, now: () => number = Date.now): SharedBudget {
  return { take: async (weight, force) => (await window.take('hl-weight', weight, V1_LIMITS.weightPerMinute, 60_000, now(), force)).ok };
}

/** `/api/cron/push`: one run of the watch. The answer is its report — counts and reasons, nothing secret. */
export async function pushCronRoute(request: Request, deps: CronDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const allowed = cronAllowed(request, env);
  if (allowed === null) return new Response('closed — CRON_SECRET is not set', { status: 503, headers: NO_STORE });
  if (!allowed) return new Response('no', { status: 401, headers: NO_STORE });
  const store = deps.store === undefined ? pushStore(env, deps.fetchImpl) : deps.store;
  const vapid = vapidFrom(env);
  if (!store || !vapid) return json(200, { job: 'push', ran: false, why: 'push is off — RXN_PUSH, the VAPID pair and the store' });
  const info = deps.info ?? infoClient(networkConfig(networkOf(env.NEXT_PUBLIC_RXN_NETWORK)).info, deps.fetchImpl);
  try {
    const shared = deps.shared === undefined ? sharedBudgetOf(env, deps.fetchImpl, deps.now) : deps.shared;
    const report = await runPushWatch({ store, vapid, info, monitor: botConfigOf(env).monitor, shared, send: deps.send, now: deps.now, log: (event, detail) => console.info(JSON.stringify({ job: 'push', event, ...detail })) });
    if (report.ran && (report.notes || report.gone || report.waiting || report.behind)) console.info(JSON.stringify({ job: 'push', run: report }));
    return json(200, { job: 'push', ...report });
  } catch (error) {
    const why = error instanceof Error ? error.message.slice(0, 200) : 'failed';
    console.error(JSON.stringify({ job: 'push', failed: why }));
    const run: PushRun = { at: (deps.now ?? Date.now)(), ok: false, counts: null, behind: null, failed: why };
    await store.set('run', JSON.stringify(run), 7 * DAY_MS).catch(() => undefined);
    return json(500, { job: 'push', ran: false, why });
  }
}
