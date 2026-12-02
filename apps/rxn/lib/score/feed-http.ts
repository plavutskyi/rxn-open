/**
 * The honest feed's doors over plain `Request` and `Response` — the route files only call these, so the tests
 * run them as they are.
 *
 *   POST /api/score/feed  { word: 'show' | 'hide', address, signedAt, signature }
 *        → 200 { in, since }: the wallet's own signature of the words (`feed-sign.ts`) puts its address in the feed or
 *          takes it out. Only from a page of this site; a few tries a caller (`LIMITS`); the words taken once, by the
 *          wallet and the moment they name, and only when later than the wallet's last word.
 *   GET  /api/score/feed?address=0x…  → 200 { in, since }: whether an address is in the feed — public, as the feed is.
 *   GET  /api/score/feed/refresh  Vercel Cron, `Authorization: Bearer <CRON_SECRET>` — one background run (`feed.ts`
 *        `refreshRun`). Without `CRON_SECRET` the route is closed (503); a wrong one — 401.
 *
 * While the feed is off (`RXN_HONEST_FEED`, with the trader score on) every one of them is a 404. Nothing is paid,
 * counted or rewarded for being in the feed, and no partner code goes with it.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { memoryRedis } from '../memory-redis.ts';
import { HONEST_FEED } from '../network.ts';
import { recoverSigner } from '../partners/recover.ts';
import { FEED, feedView, refreshRun, type RunSaid } from './feed.ts';
import { feedMessageOf, isAddress, isFeedWord, isSignature, SIGNED_AHEAD_MS, SIGNED_TTL_MS, signedFresh } from './feed-sign.ts';
import { feedStoreOf, redisFeedStore, type FeedStore } from './feed-store.ts';
import type { Info } from './read.ts';
import { EMPTY, LOOSE, NEWCOMER, RECORDED_AT, recordedInfo, STEADY } from './recorded.ts';
import { fixturesOf, infoOf, nowOf } from './serve.ts';

export type Deps = Readonly<{
  on: boolean;
  store: FeedStore | null;
  info: Info;
  /** Who signed `message` (EIP-191), or null. */
  recover: (message: string, signature: `0x${string}`) => Promise<string | null>;
  /** The moment words are signed against: the clock. */
  now: number;
  /** The moment Hyperliquid is read at: the clock, or the recorded answers' own on a stand. */
  readNow: number;
  /** On Vercel the edge's `x-real-ip` names the caller; elsewhere a header proves nothing. */
  onVercel: boolean;
  /** `CRON_SECRET`: the background run's key; none — the run is closed. */
  cronSecret: string | null;
}>;

const WINDOW_MS = 10 * 60_000;
/** Words signed per caller and for everyone in ten minutes; status asks per caller. */
export const LIMITS = { words: 10, allWords: 2_000, asks: 120 } as const;
/** How long one wallet's word is held while it is taken: a second word of it then is turned away, not raced. */
const HOLD_MS = 5_000;

export const REFUSALS = ['off', 'bad', 'busy', 'stale', 'signer', 'unsigned', 'full'] as const;
export type Refusal = (typeof REFUSALS)[number];

const PRIVATE: Readonly<Record<string, string>> = { 'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'Content-Type': 'application/json; charset=utf-8' } });
const refuse = (status: number, code: Refusal) => json(status, { code });

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/**
 * An IPv6 address's /64: its first four groups, `::` written out first — `2001:db8::1:2:3:4` is
 * `2001:db8:0:0`, never `2001:db8::1`. Anything else as it came.
 */
export function net64Of(ip: string): string {
  const raw = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  if (!raw.includes(':')) return raw;
  const [head, tail] = raw.includes('::') ? (raw.split('::', 2) as [string, string]) : [raw, null];
  const left = head ? head.split(':') : [];
  const right = tail === null ? [] : tail ? tail.split(':') : [];
  const groups = tail === null ? left : [...left, ...new Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups
    .slice(0, 4)
    .map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? String(parseInt(g, 16).toString(16)) : g))
    .join(':');
}

/** The caller as the edge names it; an IPv6 address by its /64. */
const callerOf = (request: Request, onVercel: boolean): string => {
  const ip = onVercel ? request.headers.get('x-real-ip')?.trim() || 'unknown' : 'here';
  return sha(net64Of(ip)).slice(0, 32);
};

function fromPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

async function bodyOf(request: Request): Promise<Record<string, unknown> | null> {
  const length = Number(request.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(length) && length > 2_048) return null;
  try {
    const text = await request.text();
    if (text.length > 2_048) return null;
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** `POST /api/score/feed`: a wallet's `show` or `hide`, signed. */
export async function wordRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return refuse(404, 'off');
  const { store } = deps;
  if (!store) return refuse(503, 'off');
  if (!fromPage(request)) return refuse(403, 'bad');
  const caller = callerOf(request, deps.onVercel);
  // The caller's tries first: past them, not even a signature is recovered.
  if (!(await store.hit(`word:${caller}`, LIMITS.words, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const body = await bodyOf(request);
  if (!body) return refuse(400, 'bad');
  const { word, address, signedAt, signature } = body;
  if (!isFeedWord(word) || !isAddress(address) || typeof signedAt !== 'string') return refuse(400, 'bad');
  if (!isSignature(signature)) return refuse(400, 'unsigned');
  if (!signedFresh(signedAt, deps.now)) return refuse(400, 'stale');
  const wallet = address.toLowerCase();
  const signer = await deps.recover(feedMessageOf({ word, host: new URL(request.url).host, address: wallet, signedAt }), signature).catch(() => null);
  if (!signer || signer.toLowerCase() !== wallet) return refuse(400, 'signer');
  // Everyone's tries count only signed words, and never a `hide`: junk without a signature cannot shut the door on
  // anyone taking their trades back.
  if (word === 'show' && !(await store.hit('word:all', LIMITS.allWords, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  // One word of a wallet at a time: two sent together never race each other's writes. Held before the signature is
  // spent, so a second click turned away keeps its signature good.
  if (!(await store.once(`hold:${wallet}`, HOLD_MS))) return refuse(429, 'busy');
  try {
    // Taken once by the words signed — the wallet and the moment — not by the signature's bytes: the same signature
    // written another way (its `v`, its high `s`) is the same signing.
    if (!(await store.once(`sig:${wallet}:${signedAt}`, SIGNED_TTL_MS + SIGNED_AHEAD_MS + 60_000))) return refuse(400, 'stale');
    const at = Date.parse(signedAt);
    // An older word never undoes a newer one: a `show` signed before the last `hide` stays unsaid.
    const last = await store.lastWord(wallet);
    if (last !== null && at <= last) return refuse(400, 'stale');
    if (word === 'hide') {
      await store.drop(wallet);
      await store.putLastWord(wallet, at);
      return json(200, { in: false, since: null });
    }
    const was = await store.consent(wallet);
    if (!was && (await store.consents()).length >= FEED.most) return refuse(409, 'full');
    await store.putConsent({ address: wallet, at });
    await store.putLastWord(wallet, at);
    return json(200, { in: true, since: at });
  } finally {
    await store.release(`hold:${wallet}`);
  }
}

/** `GET /api/score/feed?address=0x…`: whether an address is in the feed. */
export async function statusRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return refuse(404, 'off');
  const { store } = deps;
  if (!store) return refuse(503, 'off');
  if (!(await store.hit(`ask:${callerOf(request, deps.onVercel)}`, LIMITS.asks, WINDOW_MS, deps.now))) return refuse(429, 'busy');
  const raw = new URL(request.url).searchParams.get('address');
  if (!isAddress(raw)) return refuse(400, 'bad');
  const c = await store.consent(raw.toLowerCase());
  return json(200, { in: c !== null, since: c?.at ?? null });
}

/** The run's one line, for the function's log. */
export const runSaid = (r: RunSaid): string => `[feed] people ${r.people} · read ${r.read} · quiet ${r.quiet} · failed ${r.failed} · swept ${r.swept}${r.busy ? ' · budget spent' : ''}`;

/** `GET /api/score/feed/refresh`: one background run, for Vercel Cron only. */
export async function refreshRoute(deps: Deps, request: Request): Promise<Response> {
  if (!deps.on) return refuse(404, 'off');
  if (!deps.cronSecret) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  const said = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(sha(said));
  const b = Buffer.from(sha(deps.cronSecret));
  if (!said || !timingSafeEqual(a, b)) return json(401, { ran: false, why: 'unauthorized' });
  if (!deps.store) return json(200, { ran: false, why: 'no store' });
  const r = await refreshRun(deps.store, deps.info, deps.readNow);
  console.log(runSaid(r));
  return json(200, { ran: true, ...r });
}

type Env = Readonly<Record<string, string | undefined>>;

let stand: FeedStore | null = null;

/**
 * The stand's own feed, for the eyes of a deployment that is not Production and names `RXN_SCORE_FIXTURES=on` without a
 * Redis: in this instance's memory, three made-up people who said `show`, read once from the recorded answers. Nothing
 * of anyone real.
 */
async function standStore(): Promise<FeedStore> {
  if (stand) return stand;
  const store = redisFeedStore(memoryRedis().call, 'stand:feed:');
  for (const [address, ago] of [[STEADY, 5], [LOOSE, 4], [NEWCOMER, 3], [EMPTY, 2]] as const) await store.putConsent({ address, at: RECORDED_AT - ago * 86_400_000 });
  // As the cron would over its first minutes: each run gives a few more trades their candles.
  for (let i = 0; i < 6; i += 1) await refreshRun(store, recordedInfo, RECORDED_AT + i * FEED.freshMs);
  stand = store;
  return store;
}

/** The deps of a request: the flag, the store, the score's reader and moment. Server only. */
export async function depsOf(env: Env = process.env): Promise<Deps> {
  const fixtures = fixturesOf(env);
  const real = feedStoreOf(env);
  return {
    on: HONEST_FEED,
    store: real ?? (fixtures ? await standStore() : null),
    info: infoOf(env),
    recover: recoverSigner,
    now: Date.now(),
    readNow: nowOf(env),
    onVercel: Boolean(env.VERCEL),
    cronSecret: env.CRON_SECRET?.trim() || null,
  };
}

/** The feed's view for a page; null — off. */
export async function feedFor(env: Env = process.env) {
  if (!HONEST_FEED) return null;
  const deps = await depsOf(env);
  if (!deps.store) return { ok: false as const };
  try {
    return { ok: true as const, ...(await feedView(deps.store, deps.readNow)), now: deps.readNow };
  } catch (error) {
    console.error('[feed] view', error instanceof Error ? error.message : 'unknown');
    return { ok: false as const };
  }
}
