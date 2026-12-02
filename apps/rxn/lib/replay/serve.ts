/**
 * The answers of a trade's replay. The route files under `app/replay/` and `app/api/replay/` only call these.
 *
 * - `POST /api/replay` — from the portfolio's «Replay» window, a page of this site only, a few a caller in ten minutes
 *   (counted first, before a signature is even recovered): the account, the market, the side and the moments the trade
 *   opened and closed, what the person shows (the wallet, the dollars) — and the account's own signature of all those
 *   words (`sign.ts`): a replay speaks in the person's name, so without the signature of that very account nothing is
 *   read and nothing is made (`unsigned`, `signature`, `stale`), and one signature makes one replay, however its bytes
 *   are written. The server then reads the trade from Hyperliquid itself (`read.ts`) — a browser's word about a trade
 *   makes no replay — each read within the project's one budget of Hyperliquid's weight (`replayInfoOf`; a trade whose
 *   own reads weigh more than two thirds of a minute of it is `long`), and keeps the engine's
 *   replay under an id no one guesses (96 random bits; it says nothing of the account) — only once the record reads back
 *   as the page will read it, so a link it answers always opens. Without the wallet shown, the address is read and
 *   forgotten: it is in no record. The answer is the link and its delete key, which only that browser keeps (`mine.ts`).
 * - `DELETE /api/replay/<id>` — with the key, the replay is gone; its page and card say so within a minute.
 * - `GET /replay/<id>` (and `/<locale>/replay/<id>`) — the page (`page.ts`), never indexed; `/card.png` — its card for
 *   X and Telegram (`card.tsx`), drawn from the record.
 *
 * While `NEXT_PUBLIC_RXN_REPLAY` is not `on` (`flag.ts`), every one of them is a 404. Server only. Relative imports only:
 * `node --test` imports this module directly.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { DEFAULT_LOCALE, type Locale } from '../../i18n/config.ts';
import { NETWORK, type Network } from '../network.ts';
import { recoverSigner } from '../partners/recover.ts';
import { WeightSpentError } from '../reads/hl.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { sharedWeight } from '../v1/budget.ts';
import { V1_LIMITS } from '../v1/limits.ts';
import { redisWindow } from '../v1/window.ts';
import { lostReplayPage, isReplayId, replayCsp, replayLinkOf, replayPage } from './page.ts';
import { REPLAY } from './flag.ts';
import { infoOf, parseAsk, readReplay, type Info } from './read.ts';
import { replayMessageOf, signedFresh, SIGNED_AHEAD_MS, SIGNED_TTL_MS } from './sign.ts';
import { parseReplayRecord, replayStoreOf, type ReplayRecord, type ReplayStore } from './store.ts';

export type Deps = Readonly<{
  /** The flag (`NEXT_PUBLIC_RXN_REPLAY`): off, every answer is a 404. */
  on: boolean;
  store: ReplayStore | null;
  /** Hyperliquid's `/info` on the build's network. */
  info: Info;
  /** What `info` may spend a minute (`replayBudgetOf`): one replay whose own reads weigh more than two thirds of it is `long` (`read.ts`). */
  budget: number;
  network: Network;
  /** The site the links name: `https://rxn.gg` on production, the deployment's own address elsewhere. */
  site: string;
  now: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
  dev?: boolean;
  /** What the callers' addresses are hashed with: a secret of the deployment's own. */
  salt?: string;
  /** Who signed `message` (EIP-191), or null; the partners' recovery by default (`lib/partners/recover.ts`, viem's). */
  recover?: (message: string, signature: `0x${string}`) => Promise<string | null>;
}>;

const sha = (text: string, enc: 'base64' | 'hex' = 'hex') => createHash('sha256').update(text, 'utf8').digest(enc);

const PRIVATE = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' } as const;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });

/** A page and its card live a minute on the CDN: a replay taken back is gone from rxn.gg within it. */
const PAGE_CACHE = 'public, max-age=60, s-maxage=60';
export const CARD_CACHE = 'public, max-age=300, s-maxage=60';
/** A replay not there is never kept: X's crawler may ask a moment after the link is made. */
const LOST_CACHE = 'no-store';

const WINDOW_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

/**
 * Tries per caller, in ten minutes and in a day, and records for everyone together in a day: each replay is a record in
 * the store. A try is counted before its signature is recovered — recovering one is the dearest step before a read, so a
 * caller past the limit costs nothing, and a forged signature is a try like any other. The records of everyone together
 * (`allDay`) are looked at before anything is read (`dayFull`, counting nothing): past them, a signed try is refused
 * without a read of Hyperliquid or its signature used up. They are counted only when one is about to be kept
 * (`keptToday`): a try that keeps nothing — unsigned, forged, stale, `missing`, `long` — never spends everyone's day. Two
 * tries at the day's last record both read, and the one counted second is refused. Hyperliquid's weight is not counted
 * here — a make is 4 to 14 reads, an active account's orders alone about 120 of weight, so a count of makes says nothing
 * of it: every read takes its own weight from the project's one budget (`replayInfoOf`), the window the public REST and
 * push spend from, and past it the make is refused (`spent`, 503). Taking one back is the person's own say: no shared
 * ceiling.
 */
export const LIMITS = {
  make: { caller: 10, callerDay: 40, allDay: 6_000 },
  drop: { caller: 30, callerDay: 300 },
} as const;

/** The caller, as the edge names them, hashed with a salt of this deployment's own; an IPv6 address by its /64. */
export function callerOf(ip: string | null, salt: string): string {
  const raw = ip?.trim() || 'unknown';
  const net = raw.includes(':') ? raw.toLowerCase().split(':').slice(0, 4).join(':') : raw;
  return sha(`${salt}|${net}`).slice(0, 32);
}

const callerKey = (request: Request, deps: Deps): string => callerOf(deps.onVercel ? request.headers.get('x-real-ip') : 'here', deps.salt ?? '');

/** A caller's tries of one kind: in ten minutes, then in a day. */
async function allowed(store: ReplayStore, kind: keyof typeof LIMITS, caller: string, now: number): Promise<boolean> {
  const L = LIMITS[kind];
  if (!(await store.hit(`${kind}:${caller}`, L.caller, WINDOW_MS, now))) return false;
  return store.hit(`${kind}:day:${caller}`, L.callerDay, DAY_MS, now);
}

/** One more record of everyone's together today: counted only for a replay about to be kept. */
const keptToday = (store: ReplayStore, now: number): Promise<boolean> => store.hit('make:day:all', LIMITS.make.allDay, DAY_MS, now);

/** Everyone's records of today all made: looked at before anything is read, counting nothing. */
const dayFull = (store: ReplayStore, now: number): Promise<boolean> => store.full('make:day:all', LIMITS.make.allDay, DAY_MS, now);

/**
 * How long the store remembers a signature's words were used: a signature is taken from as much as `SIGNED_AHEAD_MS`
 * before the moment it names (a clock ahead of the server's) to `SIGNED_TTL_MS` after it, so the words are remembered a
 * minute past the longest a signature lives — used again at its very last moment, it is still the same words seen.
 */
export const SIGNATURE_SEEN_MS = SIGNED_TTL_MS + SIGNED_AHEAD_MS + 60_000;

/** Sent by a page of this very site: the browser says so, and no other site can make it say so. */
function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

/**
 * What the window says to a refusal: a word the window turns into its language (`lib/replay/mine.ts`). `unsigned` — no
 * signature; `signature` — not this account's wallet's; `stale` — signed too long ago, or used already; `busy` — too
 * many tries; `spent` — the budget of Hyperliquid's weight is spent this minute; `missing` — the account's fills hold no
 * such trade whole; `long` — the trade has more fills or funding than one replay reads.
 */
export type MakeError = 'off' | 'bad' | 'unsigned' | 'signature' | 'stale' | 'busy' | 'spent' | 'missing' | 'long' | 'down';

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
/** 96 random bits: an id no one guesses, that names no account. */
export const newReplayId = (): string => base64url(random(12));
/** 256 random bits: the key that takes a replay back, held only by the browser that made it. */
export const newReplayKey = (): string => base64url(random(32));
const isKey = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

/** `POST /api/replay`: the trade read from Hyperliquid, its replay kept, the link and its key handed back. */
export async function makeRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' satisfies MakeError });
  const { store } = deps;
  if (!store) return json(503, { error: 'off' satisfies MakeError });
  if (!fromPage(request)) return json(403, { error: 'bad' satisfies MakeError });
  const length = Number(request.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(length) && length > 2_048) return json(413, { error: 'bad' satisfies MakeError });
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > 2_048) return json(413, { error: 'bad' satisfies MakeError });
    raw = JSON.parse(text);
  } catch {
    return json(400, { error: 'bad' satisfies MakeError });
  }
  const ask = parseAsk(raw, deps.now);
  if (!ask) return json(400, { error: 'bad' satisfies MakeError });
  // The caller's tries first: past them, not even a signature is recovered.
  if (!(await allowed(store, 'make', callerKey(request, deps), deps.now))) return json(429, { error: 'busy' satisfies MakeError });
  // The account's own wallet says the trade is theirs, and what its link shows — checked before anything is read.
  if (!ask.signature) return json(401, { error: 'unsigned' satisfies MakeError });
  if (!signedFresh(ask.signedAt, deps.now)) return json(401, { error: 'stale' satisfies MakeError });
  const words = replayMessageOf({ host: new URL(request.url).host, address: ask.address, coin: ask.coin, side: ask.side, openedAt: ask.openedAt, closedAt: ask.closedAt, show: ask.show, signedAt: ask.signedAt });
  const signer = await (deps.recover ?? recoverSigner)(words, ask.signature);
  if (signer?.toLowerCase() !== ask.address) return json(403, { error: 'signature' satisfies MakeError });
  // Everyone's day spent: refused before the signature is used up and before a read of Hyperliquid — a try then costs
  // none of the 4 to 14 reads a make takes.
  if (await dayFull(store, deps.now)) return json(429, { error: 'busy' satisfies MakeError });
  // One signature, one replay — counted by the words signed, never by the signature's bytes: viem takes one signature
  // written with `v` 27/28 or 0/1 and with `s` low or high, four ways of the same words. The same words sent again (a
  // page's request seen and sent once more) make nothing.
  if (!(await store.hit(`sig:${sha(words).slice(0, 32)}`, 1, SIGNATURE_SEEN_MS, deps.now))) return json(409, { error: 'stale' satisfies MakeError });
  let read;
  try {
    read = await readReplay(deps.info, deps.network, ask, { address: ask.show.address ? ask.address : null, usd: ask.show.usd }, deps.now, deps.budget);
  } catch (error) {
    if (error instanceof WeightSpentError) return new Response(JSON.stringify({ error: 'spent' satisfies MakeError }), { status: 503, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': String(Math.ceil(error.retryInMs / 1_000)) } });
    console.error('[replay] read', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' satisfies MakeError });
  }
  if (!read.ok) return json(422, { error: read.why satisfies MakeError });
  const id = newReplayId();
  const key = newReplayKey();
  const made: ReplayRecord = { v: 1, replay: read.replay, keyHash: sha(key), day: new Date(deps.now).toISOString().slice(0, 10) };
  // Kept only as the page will read it back (`parseReplayRecord`): a link answered is a link that opens.
  const record = parseReplayRecord(JSON.stringify(made));
  if (!record) {
    console.error('[replay] the record does not read back', read.replay.coin, read.replay.interval, read.replay.candles.length, read.replay.marks.length);
    return json(500, { error: 'down' satisfies MakeError });
  }
  // Everyone's records of the day, counted only now: a record is about to be kept.
  if (!(await keptToday(store, deps.now))) return json(429, { error: 'busy' satisfies MakeError });
  try {
    await store.put(id, record);
  } catch (error) {
    console.error('[replay] put', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' satisfies MakeError });
  }
  return json(201, { id, link: replayLinkOf(id, deps.site), key, pct: read.replay.pct.net, usd: read.replay.usd?.net ?? null });
}

/** `DELETE /api/replay/<id>`: the replay gone, by the key of the browser that made it. */
export async function dropRoute(deps: Deps, request: Request, id: string): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' });
  const { store } = deps;
  if (!store) return json(503, { error: 'off' });
  if (!fromPage(request)) return json(403, { error: 'bad' });
  const key = request.headers.get('x-replay-key');
  if (!isReplayId(id) || !isKey(key)) return json(400, { error: 'bad' });
  if (!(await allowed(store, 'drop', callerKey(request, deps), deps.now))) return json(429, { error: 'busy' });
  const record = await store.get(id);
  if (!record) return json(200, { gone: true });
  if (!timingSafeEqual(Buffer.from(sha(key), 'hex'), Buffer.from(record.keyHash, 'hex'))) return json(403, { error: 'key' });
  await store.drop(id);
  return json(200, { gone: true });
}

const page = (body: string, status: number, cache: string, dev?: boolean) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': replayCsp(dev), 'Cache-Control': cache, 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'strict-origin-when-cross-origin' } });

/** The record of a replay, or null — off, no store, no such id. Throws when the store does not answer. */
export async function recordOf(deps: Deps, id: string): Promise<ReplayRecord | null> {
  if (!deps.on || !deps.store || !isReplayId(id)) return null;
  return deps.store.get(id);
}

/** `GET /replay/<id>` in `locale`: the page; a store that does not answer gets the short page, uncached. */
export async function pageRoute(deps: Deps, id: string, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  try {
    const record = await recordOf(deps, id);
    if (!record) return page(lostReplayPage(locale), 404, LOST_CACHE, deps.dev);
    return page(replayPage(id, record, deps.site, locale), 200, PAGE_CACHE, deps.dev);
  } catch (error) {
    console.error('[replay] page', error instanceof Error ? error.message : 'unknown');
    return page(lostReplayPage(locale), 503, 'no-store', deps.dev);
  }
}

type Env = Readonly<Record<string, string | undefined>>;

/** The public REST's prefix in the project's Redis (`lib/v1/server.ts` `v1PrefixOf`, the same words — a test holds them so). */
export const weightPrefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? 'rxn:v1:' : `rxn:v1:${env.VERCEL_ENV?.trim() || 'local'}:`);

let reader: Readonly<{ info: Info; budget: number }> | null = null;

function readerOf(env: Env): Readonly<{ info: Info; budget: number }> {
  if (reader) return reader;
  const redis = projectRedisOf(env, fetch, 3_000);
  const now = () => Date.now();
  const shared = redis ? sharedWeight(redisWindow(redis, weightPrefixOf(env)), now, V1_LIMITS.weightPerMinute) : null;
  const budget = redis ? V1_LIMITS.weightPerMinute : V1_LIMITS.localWeightPerMinute;
  reader = { info: infoOf({ network: NETWORK, shared, budget, now }), budget };
  return reader;
}

/**
 * This instance's reads of Hyperliquid for replays, made once: within the project's one budget of Hyperliquid's weight
 * — with its Redis, the window every instance of the public REST (`lib/v1/budget.ts`, `hl-weight` under `rxn:v1:`) and
 * push (`lib/push/http.ts`) spend from, `V1_LIMITS.weightPerMinute` a minute, falling back to this instance's own half
 * while Redis fails; without one, this instance's own half (`V1_LIMITS.localWeightPerMinute`), as the REST keeps.
 */
export const replayInfoOf = (env: Env = process.env): Info => readerOf(env).info;

/**
 * What those reads may spend a minute — 600 with the project's Redis, 300 without — and so the most one replay's own reads
 * may weigh: two thirds of it, 400 or 200 (`read.ts` `replayOwnMostOf`, `long`), the last third left to the public REST
 * and push that read from the same window. While a Redis that is there fails, the shared budget falls back to the
 * instance's half (`lib/v1/budget.ts`): a trade that weighs between 300 and 400 is `spent` until Redis answers again.
 */
export const replayBudgetOf = (env: Env = process.env): number => readerOf(env).budget;

/** The deps of a request: the flag, the store, the build's network, the site the links name. Server only. */
export function depsOf(request: Request | null, env: Env = process.env): Deps {
  const production = env.VERCEL_ENV === 'production';
  return {
    // As the build wrote it: the portfolio's button and these answers are on together, or off together.
    on: REPLAY,
    store: replayStoreOf(env),
    info: replayInfoOf(env),
    budget: replayBudgetOf(env),
    network: NETWORK,
    site: production || !request ? 'https://rxn.gg' : new URL(request.url).origin,
    now: Date.now(),
    onVercel: Boolean(env.VERCEL),
    dev: env.NODE_ENV === 'development',
    salt: sha(`rxn-replay|${env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN ?? 'here'}`),
  };
}
