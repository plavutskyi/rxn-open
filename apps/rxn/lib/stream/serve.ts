/**
 * The answers of a stream overlay. The route files under `app/stream/` and `app/api/stream/` only call these.
 *
 * - `POST /api/stream` — from the terminal's «Stream» window, a page of this site only, a few a caller in ten minutes
 *   (counted before a signature is even recovered): the account, the one switch, the terminal's language — and the
 *   account's own signature of those words (`sign.ts`): the overlay shows the account to a stream's viewers, its partner
 *   code with it, so without the signature of that very account nothing is made (`unsigned`, `signature`, `stale`), and
 *   one signature makes one link, however its bytes are written. The link takes the place of the account's last one,
 *   wherever that was made. The answer is the link and its key, which only that browser keeps (`mine.ts`).
 * - `GET /api/stream/<id>/frame` — what an open overlay asks every `FRAME_EVERY_MS`: the frame of the account, counted
 *   here by the engine (`streamFrame`) from what this server read of Hyperliquid (`live.ts`) — never the account itself.
 *   With the switch on it holds nothing hidden and is kept two seconds at the edge (`FRAME_CACHE`), one read for every
 *   viewer of the link; with it off, by no cache, so the switch turned on is in the very next frame. A link not there
 *   says `gone`, and the overlay goes blank.
 * - `GET /api/stream/<id>` — the switch, the language and the account's partner link — never the account; private and
 *   kept by no cache (`STATUS_CACHE`): what the terminal's window and an open overlay read is the link as it is now.
 * - **Asks per caller** (`READ_LIMITS`): the frame and the status, each a rolling minute per caller's network, counted
 *   before the store is read — in the project's Redis for every instance (this instance's memory while it fails), and
 *   a caller past it answered `429` from this instance's memory until its wait ends, so a flood costs no store call.
 *   An overlay asks the frame 30 times a minute and the status 4; the limits leave room for a few at once.
 * - `PATCH /api/stream/<id>` — with the key: the switch and the language changed in place; the overlay follows.
 * - `DELETE /api/stream/<id>` — with the key: the link is gone; its overlay goes blank within seconds.
 * - `GET /stream/<id>` — the overlay itself (`app/stream/[id]/page.tsx`), never indexed, never kept by a cache: the
 *   switch, the language and the partner link — the page is never told which account it shows.
 *
 * While `NEXT_PUBLIC_RXN_STREAM` is not `on` (`lib/network.ts` `streamOf`), every one of them is a 404. Server only.
 * Relative imports only: `node --test` imports this module directly.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { DEFAULT_LOCALE, isLocale, type Locale } from '../../i18n/config.ts';
import { NETWORK, STREAM } from '../network.ts';
import { partnerStoreOf, type PartnerStore } from '../partners/store.ts';
import { recoverSigner } from '../partners/recover.ts';
import { SITE } from '../site.ts';
import { createHlReader } from '../reads/hl.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { V1_LIMITS } from '../v1/limits.ts';
import { fallbackWindow, memoryWindow, redisWindow, type Window } from '../v1/window.ts';
import { frameShapeOf, isStreamId, isStreamKey, streamLinkOf, type FrameShape, type FrameView } from './link.ts';
import { StreamReads } from './live.ts';
import { streamRefOf, type StreamRef } from './ref.ts';
import { isSignature, signedFresh, SIGNED_AHEAD_MS, SIGNED_TTL_MS, streamMessageOf } from './sign.ts';
import { parseStreamRecord, streamStoreOf, type StreamRecord, type StreamStore } from './store.ts';
import { memoryPart, redisPart, STREAM_LIMITS, streamWeightOf } from './weight.ts';

export type Deps = Readonly<{
  /** The flag (`NEXT_PUBLIC_RXN_STREAM`): off, every answer is a 404. */
  on: boolean;
  store: StreamStore | null;
  /** The partner programme's store: whose code the overlay shows. None — no code in the frame. */
  partners: PartnerStore | null;
  /** What this server reads of each link's account (`live.ts`): the frames' only source. */
  frames: Pick<StreamReads, 'view' | 'forget'> | null;
  /** Where the callers' asks of the frame and the status are counted (`READ_LIMITS`); none — not counted. */
  callers: Window | null;
  /** The site the links name: `https://rxn.gg` on production, the deployment's own address elsewhere. */
  site: string;
  now: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
  /** What the callers' addresses are hashed with: a secret of the deployment's own. */
  salt?: string;
  /** Who signed `message` (EIP-191), or null; the partners' recovery by default (`lib/partners/recover.ts`). */
  recover?: (message: string, signature: `0x${string}`) => Promise<string | null>;
}>;

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

const PRIVATE = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' } as const;
const json = (status: number, body: unknown, headers: Readonly<Record<string, string>> = PRIVATE) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });

/** The status of a link — its switch first — is the link as it is now: kept by no cache, the edge's or the browser's. */
export const STATUS_CACHE = PRIVATE['Cache-Control'];

/**
 * How long a frame with the switch on is kept at the edge: it names no account and holds nothing hidden, and every
 * viewer of one link asks the same — so one read serves them all. A frame with the switch off is kept by no cache.
 */
export const FRAME_CACHE = 'public, max-age=0, s-maxage=2';

const WINDOW_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

/** Tries per caller, in ten minutes and in a day: a make is a record in the store, a change or a drop one write. */
export const LIMITS = {
  make: { caller: 10, callerDay: 40 },
  change: { caller: 60, callerDay: 600 },
} as const;

/**
 * Asks per caller a rolling minute: of the frame — an open overlay asks 30 (`FRAME_EVERY_MS`), so four at once from one
 * network, a landscape and a vertical source among them — and of the status, which an overlay asks 4 times a minute and
 * the terminal's window once on opening.
 */
export const READ_LIMITS = { frame: 120, status: 30 } as const;

const MINUTE = 60_000;

/** Callers over their limit of asks, until when — this instance's own memory, asked before any store. */
const blockedOf = new WeakMap<Window, Map<string, number>>();
const MAX_BLOCKED = 20_000;

/**
 * A caller's ask of the frame or the status counted, or the `429` that refuses it — with when to ask again, kept by no
 * cache. Past the limit the caller is answered from this instance's memory until its wait ends. A window that cannot
 * count lets the ask through: the reads behind it keep to their own part of the weight.
 */
async function overAsked(deps: Deps, request: Request, kind: keyof typeof READ_LIMITS): Promise<Response | null> {
  const window = deps.callers;
  if (!window) return null;
  const key = `${kind}:${callerKey(request, deps)}`;
  let blocked = blockedOf.get(window);
  if (!blocked) blockedOf.set(window, (blocked = new Map()));
  const refuse = (waitMs: number) => {
    const wait = Math.max(1, Math.ceil(waitMs / 1_000));
    return json(429, { error: 'busy', retryInSeconds: wait }, { ...PRIVATE, 'Retry-After': String(wait) });
  };
  const until = blocked.get(key);
  if (until !== undefined && until > deps.now) return refuse(until - deps.now);
  if (until !== undefined) blocked.delete(key);
  const taken = await window.take(key, 1, READ_LIMITS[kind], MINUTE, deps.now).catch(() => null);
  if (!taken || taken.ok) return null;
  if (blocked.size >= MAX_BLOCKED) for (const [k, v] of blocked) if (v <= deps.now) blocked.delete(k);
  if (blocked.size < MAX_BLOCKED) blocked.set(key, deps.now + taken.waitMs);
  return refuse(taken.waitMs);
}

/** How long the store remembers a signature's words were used: a minute past the longest a signature lives. */
export const SIGNATURE_SEEN_MS = SIGNED_TTL_MS + SIGNED_AHEAD_MS + 60_000;

/** The caller, as the edge names them, hashed with a salt of this deployment's own; an IPv6 address by its /64. */
export function callerOf(ip: string | null, salt: string): string {
  const raw = ip?.trim() || 'unknown';
  const net = raw.includes(':') ? raw.toLowerCase().split(':').slice(0, 4).join(':') : raw;
  return sha(`${salt}|${net}`).slice(0, 32);
}

const callerKey = (request: Request, deps: Deps): string => callerOf(deps.onVercel ? request.headers.get('x-real-ip') : 'here', deps.salt ?? '');

async function allowed(store: StreamStore, kind: keyof typeof LIMITS, caller: string, now: number): Promise<boolean> {
  const L = LIMITS[kind];
  if (!(await store.hit(`${kind}:${caller}`, L.caller, WINDOW_MS, now))) return false;
  return store.hit(`${kind}:day:${caller}`, L.callerDay, DAY_MS, now);
}

/** Sent by a page of this very site: the browser says so, and no other site can make it say so. */
function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

/**
 * What the window says to a refusal (`mine.ts` turns it into its language): `unsigned` — no signature; `signature` — not
 * this account's wallet's; `stale` — signed too long ago, or used already; `busy` — too many tries.
 */
export type MakeError = 'off' | 'bad' | 'unsigned' | 'signature' | 'stale' | 'busy' | 'down';

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
/** 96 random bits: an id no one guesses, that names no account. */
export const newStreamId = (): string => base64url(random(12));
/** 256 random bits: the key that changes or turns off a link, held only by the browser that made it. */
export const newStreamKey = (): string => base64url(random(32));

type Ask = Readonly<{ address: string; hidden: boolean; locale: Locale; signedAt: string; signature: `0x${string}` | null }>;

/** The window's ask, checked: an account, the switch, a language; the signature and its moment. */
export function parseAsk(raw: unknown): Ask | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(o.address) || typeof o.hidden !== 'boolean' || typeof o.signedAt !== 'string') return null;
  const locale = isLocale(o.locale) ? o.locale : DEFAULT_LOCALE;
  return { address: o.address.toLowerCase(), hidden: o.hidden, locale, signedAt: o.signedAt, signature: isSignature(o.signature) ? o.signature : null };
}

async function bodyOf(request: Request, most: number): Promise<{ ok: true; raw: unknown } | { ok: false; status: number }> {
  const length = Number(request.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(length) && length > most) return { ok: false, status: 413 };
  try {
    const text = await request.text();
    if (text.length > most) return { ok: false, status: 413 };
    return { ok: true, raw: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400 };
  }
}

/** `POST /api/stream`: the account's own wallet signed; its link kept — in the place of its last — and handed back with its key. */
export async function makeRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' satisfies MakeError });
  const { store } = deps;
  if (!store) return json(503, { error: 'off' satisfies MakeError });
  if (!fromPage(request)) return json(403, { error: 'bad' satisfies MakeError });
  const body = await bodyOf(request, 1_024);
  if (!body.ok) return json(body.status, { error: 'bad' satisfies MakeError });
  const ask = parseAsk(body.raw);
  if (!ask) return json(400, { error: 'bad' satisfies MakeError });
  // The caller's tries first: past them, not even a signature is recovered.
  if (!(await allowed(store, 'make', callerKey(request, deps), deps.now))) return json(429, { error: 'busy' satisfies MakeError });
  if (!ask.signature) return json(401, { error: 'unsigned' satisfies MakeError });
  if (!signedFresh(ask.signedAt, deps.now)) return json(401, { error: 'stale' satisfies MakeError });
  const words = streamMessageOf({ host: new URL(request.url).host, address: ask.address, hidden: ask.hidden, signedAt: ask.signedAt });
  const signer = await (deps.recover ?? recoverSigner)(words, ask.signature);
  if (signer?.toLowerCase() !== ask.address) return json(403, { error: 'signature' satisfies MakeError });
  // One signature, one link — counted by the words signed, never by the signature's bytes.
  if (!(await store.hit(`sig:${sha(words).slice(0, 32)}`, 1, SIGNATURE_SEEN_MS, deps.now))) return json(409, { error: 'stale' satisfies MakeError });
  const id = newStreamId();
  const key = newStreamKey();
  const record = parseStreamRecord(JSON.stringify({ v: 1, address: ask.address, hidden: ask.hidden, locale: ask.locale, keyHash: sha(key), day: new Date(deps.now).toISOString().slice(0, 10) } satisfies StreamRecord));
  if (!record) return json(500, { error: 'down' satisfies MakeError });
  try {
    await store.put(id, record);
  } catch (error) {
    console.error('[stream] put', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' satisfies MakeError });
  }
  return json(201, { id, link: streamLinkOf(id, deps.site), key, hidden: record.hidden });
}

/** What an open overlay is told, and the terminal's window: the switch, the language, the partner link — never the account. */
export type StreamStatus = Readonly<{ hidden: boolean; locale: Locale; ref: StreamRef | null }>;

/** The record of a link, or null — off, no store, no such id. Throws when the store does not answer. */
export async function recordOf(deps: Deps, id: string): Promise<StreamRecord | null> {
  if (!deps.on || !deps.store || !isStreamId(id)) return null;
  return deps.store.get(id);
}

/**
 * The account's partner link, when it is a partner; none while the programme's store does not answer. On rxn.gg's own
 * address on every deployment, as the programme writes it: a viewer scans the link the partner shares.
 */
async function refOf(deps: Deps, address: string): Promise<StreamRef | null> {
  if (!deps.partners) return null;
  try {
    return streamRefOf(await deps.partners.byAddress(address), SITE);
  } catch {
    return null;
  }
}

const statusOf = async (deps: Deps, record: StreamRecord): Promise<StreamStatus> => ({ hidden: record.hidden, locale: record.locale, ref: await refOf(deps, record.address) });

/**
 * `GET /api/stream/<id>`: what the overlay follows; `{ gone: true }` once the link is gone — an answer, not a failure,
 * so the overlay that asks goes blank without an error of the page's own. Off, the 404 of every answer; past the
 * caller's asks (`READ_LIMITS`), 429.
 */
export async function statusRoute(deps: Deps, request: Request, id: string): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' });
  const over = await overAsked(deps, request, 'status');
  if (over) return over;
  try {
    const record = await recordOf(deps, id);
    if (!record) return json(200, { gone: true });
    return json(200, await statusOf(deps, record));
  } catch (error) {
    console.error('[stream] status', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' });
  }
}

/** The record a key opens: none, another key's, or the one to change. */
async function keyed(deps: Deps, request: Request, id: string): Promise<Response | StreamRecord> {
  if (!deps.on) return json(404, { error: 'off' });
  const { store } = deps;
  if (!store) return json(503, { error: 'off' });
  if (!fromPage(request)) return json(403, { error: 'bad' });
  const key = request.headers.get('x-stream-key');
  if (!isStreamId(id) || !isStreamKey(key)) return json(400, { error: 'bad' });
  if (!(await allowed(store, 'change', callerKey(request, deps), deps.now))) return json(429, { error: 'busy' });
  const record = await store.get(id);
  if (!record) return json(404, { error: 'gone' });
  if (!timingSafeEqual(Buffer.from(sha(key), 'hex'), Buffer.from(record.keyHash, 'hex'))) return json(403, { error: 'key' });
  return record;
}

/** `PATCH /api/stream/<id>`: the switch or the language changed, by the key of the browser that made the link. */
export async function changeRoute(deps: Deps, request: Request, id: string): Promise<Response> {
  const record = await keyed(deps, request, id);
  if (record instanceof Response) return record;
  const body = await bodyOf(request, 256);
  if (!body.ok) return json(body.status, { error: 'bad' });
  const o = body.raw && typeof body.raw === 'object' && !Array.isArray(body.raw) ? (body.raw as Record<string, unknown>) : null;
  if (!o || (o.hidden !== undefined && typeof o.hidden !== 'boolean') || (o.locale !== undefined && !isLocale(o.locale))) return json(400, { error: 'bad' });
  const next: StreamRecord = { ...record, hidden: typeof o.hidden === 'boolean' ? o.hidden : record.hidden, locale: isLocale(o.locale) ? o.locale : record.locale };
  if (!(await deps.store!.set(id, next))) return json(404, { error: 'gone' });
  return json(200, await statusOf(deps, next));
}

/** `DELETE /api/stream/<id>`: the link gone, by the key of the browser that made it. A link already gone is gone. */
export async function dropRoute(deps: Deps, request: Request, id: string): Promise<Response> {
  const record = await keyed(deps, request, id);
  if (record instanceof Response) return record.status === 404 && deps.on && deps.store ? json(200, { gone: true }) : record;
  await deps.store!.drop(id, record.address);
  return json(200, { gone: true });
}

/** What the overlay's page is drawn with: the switch, the language, the partner link — the account is never in it. */
export type OverlayOf = StreamStatus;

/** `GET /stream/<id>`: the overlay's facts, or null — the page is then the 404. Throws when the store does not answer. */
export async function overlayOf(deps: Deps, id: string): Promise<OverlayOf | null> {
  const record = await recordOf(deps, id);
  if (!record) return null;
  return statusOf(deps, record);
}

/** What the overlay draws next, as the server counted it (`FrameView`), or `{ gone: true }`. */
export type FrameAnswer = FrameView | Readonly<{ gone: true }>;

/**
 * `GET /api/stream/<id>/frame?shape=tall|wide`: the frame of the link's account, read and counted here. The switch is
 * the record's as it stands at this very ask. Off, the 404 of every answer; past the caller's asks (`READ_LIMITS`), 429
 * before the store is read; a store that does not answer, 503.
 */
export async function frameRoute(deps: Deps, request: Request, id: string): Promise<Response> {
  if (!deps.on) return json(404, { error: 'off' });
  const over = await overAsked(deps, request, 'frame');
  if (over) return over;
  const shape: FrameShape | string | null = new URL(request.url).searchParams.get('shape');
  const edge = { ...PRIVATE, 'Cache-Control': FRAME_CACHE };
  try {
    const record = await recordOf(deps, id);
    if (!record) {
      if (isStreamId(id)) deps.frames?.forget(id);
      return json(200, { gone: true } satisfies FrameAnswer, edge);
    }
    if (!deps.frames) return json(503, { error: 'off' });
    const view = await deps.frames.view(id, record.address, record.hidden, frameShapeOf(shape));
    return json(200, view satisfies FrameAnswer, record.hidden ? edge : PRIVATE);
  } catch (error) {
    console.error('[stream] frame', error instanceof Error ? error.message : 'unknown');
    return json(503, { error: 'down' });
  }
}

type Env = Readonly<Record<string, string | undefined>>;

/** The public REST's prefix in the project's Redis, where the one budget of Hyperliquid's weight is counted (`lib/v1/server.ts` `v1PrefixOf`). */
export const weightPrefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? 'rxn:v1:' : `rxn:v1:${env.VERCEL_ENV?.trim() || 'local'}:`);

let reads: StreamReads | null = null;
let callers: Window | null = null;

/**
 * This instance's reads of the links' accounts, made once. Every ask's reads are taken from the overlays' own part of
 * Hyperliquid's weight and from the deployment's one budget in the same take (`weight.ts`): with the project's Redis,
 * `STREAM_LIMITS.weightPerMinute` a minute for every overlay on every instance, inside the window the public REST, the
 * replays, push and the hosted MCP server spend from (`hl-weight` under the REST's prefix, `V1_LIMITS.weightPerMinute`)
 * — so the overlays never take more than half of it — falling back to `STREAM_LIMITS.localWeightPerMinute` of this
 * instance's own while Redis fails, and keeping to that on a deployment with no Redis. The reader under them only adds
 * its fuse (`V1_LIMITS.weightPerMinute` for this instance): the part never lets it be reached, so no read whose weight
 * was taken is refused below.
 */
export function streamReadsOf(env: Env = process.env): StreamReads {
  if (reads) return reads;
  const redis = projectRedisOf(env, fetch, 3_000);
  const now = () => Date.now();
  const weight = streamWeightOf({ primary: redis ? redisPart(redis, weightPrefixOf(env), STREAM_LIMITS.weightPerMinute, V1_LIMITS.weightPerMinute) : null, fallback: memoryPart(STREAM_LIMITS.localWeightPerMinute), now });
  const hl = createHlReader({ network: NETWORK, budget: V1_LIMITS.weightPerMinute, reserve: 0, shared: null, now, timeoutMs: 6_000 });
  reads = new StreamReads({ info: (body) => hl.info(body), weight, allDexes: NETWORK === 'mainnet', now });
  return reads;
}

/** Where the callers' asks are counted, made once: the project's Redis under the REST's prefix, this instance's memory while it fails or without it. */
function callersOf(env: Env): Window {
  if (callers) return callers;
  const redis = projectRedisOf(env, fetch, 3_000);
  const local = memoryWindow();
  callers = redis ? fallbackWindow(redisWindow(redis, `${weightPrefixOf(env)}stream:`), local) : local;
  return callers;
}

/** The deps of a request: the flag, the stores, the site the links name. Server only. */
export function depsOf(request: Request | null, env: Env = process.env): Deps {
  const production = env.VERCEL_ENV === 'production';
  return {
    // As the build wrote it: the terminal's «Stream» and these answers are on together, or off together.
    on: STREAM,
    store: streamStoreOf(env),
    partners: partnerStoreOf(env),
    frames: STREAM ? streamReadsOf(env) : null,
    callers: STREAM ? callersOf(env) : null,
    site: production || !request ? 'https://rxn.gg' : new URL(request.url).origin,
    now: Date.now(),
    onVercel: Boolean(env.VERCEL),
    salt: sha(`rxn-stream|${env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN ?? 'here'}`),
  };
}
