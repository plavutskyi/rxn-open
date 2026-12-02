/**
 * The count of places on the server: one number per day, place, partner's code and step — what
 * `/api/ref` adds to, the operator's overview reads as one table a week and the weekly
 * report reads as a funnel (`apps/rxn-report`, `--funnel`). A row holds no address, no id, no time finer than the day,
 * nothing from the request but the place, the code and the step the page sent.
 *
 * - **The store** is the project's Upstash (`rxn-store`, the variables every store reads) under `rxn:ref:` — a hash a day,
 *   `d:<day>`, field `<place>|<code>|<step>` (the code empty but for a partner's link), kept 400 days, as the visit
 *   counter's days. Each count is two commands: the caller's window and the add (`ADD_SCRIPT`). The closed list's places
 *   are never capped — a closed list times the steps is a few hundred fields at most; the two kinds whose words are not a
 *   closed list — a post's tag with its day, a partner's code — each stop at a cap of their own a day (`FIELD_CAPS`), so
 *   a script that claims to be a page can neither crowd out the closed list's places nor cost more than that. Production
 *   keeps `rxn:ref:`; a preview or a machine of one's own keeps apart under its own name.
 * - **The switch** is the build's `NEXT_PUBLIC_RXN_REF_TALLY=1` — the same word that lets a page send at all. Without it,
 *   or without the project's Redis, `refStore()` and `refTally()` are null: `/api/ref` answers 404, nothing is kept, and
 *   the overview says the count is off.
 * - **What a page may claim** is checked, not only its form: a post's tag only while its day is at most `POST_DAYS`
 *   behind today and at most a day ahead; a partner's code only while the programme knows it as live (`liveCodesOf`,
 *   read at most once in `LIVE_MS` a code) — a code no partner holds now counts as a partner's link without a code.
 * - **One caller** writes at most `CALLER_DAY` a day, counted or left out; past it, nothing. The caller is a key of the
 *   day (`callerOfDay`): on Vercel the edge's address — an IPv6 one by its /64 — hashed with a secret of the deployment
 *   and the day, kept only in the callers' window (`lib/v1/window.ts`, under `rxn:ref:w:`) for a day. The address itself
 *   is never kept, and tomorrow's key of the same caller is another.
 * - **Not a person's** — a request whose agent is a crawler's, a link preview's or a script's (`lib/visits/robot.ts`) —
 *   is not counted, only counted as left out (`skip`): `step` for a step sent to `/api/ref`, `click` for a click on a
 *   partner's link (`lib/partners/http.ts`), so the overview can say how many it left out. The agent is read to decide,
 *   never kept.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import type { RedisCall } from './vendor/rxn-bot/src/redis-store.ts';
import { isCode } from './partners/code.ts';
import { REVOKED_CODES } from './partners/rules.ts';
import { partnerStoreOf, type PartnerStore } from './partners/store.ts';
import { projectRedisOf } from './redis/quiet.ts';
import { isPartnerRef, isPlace, isRefStep, postDayOf, REF_DAYS, type RefStep } from './ref.ts';
import { fallbackWindow, memoryWindow, redisWindow, type Window } from './v1/window.ts';
import { robot } from './visits/robot.ts';

export type RefCount = Readonly<{ day: string; ref: string; step: RefStep; via?: string }>;

/** What was left out as not a person's: a click on a partner's link, a step sent to `/api/ref`. */
export const SKIPS = ['click', 'step'] as const;
export type Skip = (typeof SKIPS)[number];

export type RefRow = Readonly<{ day: string; ref: string; via?: string; step: RefStep; count: number }>;

/** Days read: their rows, and what each day left out. */
export type RefRead = Readonly<{ rows: readonly RefRow[]; skipped: readonly Readonly<{ day: string } & Record<Skip, number>>[] }>;

export interface RefTallyStore {
  /** One more of a day's place, code and step. */
  add(count: RefCount): Promise<void>;
  /** One request of the day left out as not a person's. */
  skip(day: string, what: Skip): Promise<void>;
  /** The rows and the left-out of these days. */
  read(days: readonly string[]): Promise<RefRead>;
}

/** The file the report reads: one row per day, place, code and step. */
export type RefTally = Readonly<{ v: 1; kind: 'rxn.ref-tally'; rows: readonly RefRow[] }>;

const DAY_MS = 86_400_000;

/**
 * A post's tag counts while its day is at most this many days behind today: a browser keeps a place `REF_DAYS` after it
 * came (`lib/ref.ts`), so a step of a post clicked on its last day comes up to twice that after the post's day.
 */
export const POST_DAYS = 2 * REF_DAYS;

/** A post's day is one a real link carries: at most `POST_DAYS` behind today, at most a day ahead (RXN's time runs ahead of UTC). */
export function postFresh(postDay: string, today: string): boolean {
  const at = Date.parse(`${postDay}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  return at >= now - POST_DAYS * DAY_MS && at <= now + DAY_MS;
}

/**
 * What a page sent, as a count of today — or null when it is anything but a place, a step and a partner's code, or a
 * post's tag whose day no link of today carries (`postFresh`).
 */
export function countOf(body: unknown, now: number): RefCount | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { ref, step, via, ...rest } = body as Record<string, unknown>;
  if (Object.keys(rest).length) return null;
  if (!isPlace(ref) || !isRefStep(step)) return null;
  if (via !== undefined && !(isPartnerRef(ref) && isCode(via))) return null;
  const day = new Date(now).toISOString().slice(0, 10);
  const post = postDayOf(ref);
  if (post && !postFresh(post, day)) return null;
  return { day, ref, step, ...(via !== undefined ? { via: via as string } : {}) };
}

const rowKey = (r: Readonly<{ day: string; ref: string; via?: string; step: string }>) => `${r.day}|${r.ref}|${r.via ?? ''}|${r.step}`;
const byRow = (a: RefRow, b: RefRow) => a.day.localeCompare(b.day) || a.ref.localeCompare(b.ref) || (a.via ?? '').localeCompare(b.via ?? '') || a.step.localeCompare(b.step);

/** A tally kept in memory: what a test, or an export of the store, writes. */
export function tallyOf(counts: readonly RefCount[]): RefTally {
  const rows = new Map<string, { day: string; ref: string; via?: string; step: RefStep; count: number }>();
  for (const c of counts) {
    const key = rowKey(c);
    const row = rows.get(key) ?? { day: c.day, ref: c.ref, ...(c.via ? { via: c.via } : {}), step: c.step, count: 0 };
    row.count += 1;
    rows.set(key, row);
  }
  return { v: 1, kind: 'rxn.ref-tally', rows: [...rows.values()].sort(byRow) };
}

/**
 * The kinds of field whose words are not a closed list, and how many distinct fields of each a day keeps: a post's tag
 * with its day (`post`), a partner's code (`code`). Past its cap a new field of the kind is not counted; the closed
 * list's places — the bot's, the cards', a partner's link without a code, the places a browser names itself — never stop.
 */
export const FIELD_CAPS = { post: 400, code: 600 } as const;
export type CappedKind = keyof typeof FIELD_CAPS;

/** The kind a count's field is capped as: a partner's code, a post's tag; null — a place of the closed list. */
export function cappedOf(c: Readonly<{ ref: string; via?: string }>): CappedKind | null {
  if (c.via) return 'code';
  return postDayOf(c.ref) ? 'post' : null;
}

/** A day's counts live a little over a year, as the visit counter's. */
export const KEEP_S = 400 * 86_400;

/** The field a count adds to; a left-out count's field starts with `~` and is never capped. */
export const fieldOf = (c: Readonly<{ ref: string; via?: string; step: string }>): string => `${c.ref}|${c.via ?? ''}|${c.step}`;
const skipField = (what: Skip) => `~${what}`;
/** The day's number of distinct fields of a capped kind: a field of the hash itself, never a row. */
const kindField = (kind: CappedKind) => `#${kind}`;

/**
 * A day's hash, as HGETALL gives it (a flat list or an object), as rows and the day's left-out: a field that is not a
 * place, a code and a step is left out of the rows, as are the hash's own numbers of fields (`#post`, `#code`).
 */
export function hashOf(day: string, raw: unknown): Readonly<{ rows: RefRow[]; skipped: Readonly<{ day: string } & Record<Skip, number>> }> {
  const pairs: [unknown, unknown][] = Array.isArray(raw) ? Array.from({ length: Math.floor(raw.length / 2) }, (_, i) => [raw[2 * i], raw[2 * i + 1]]) : raw && typeof raw === 'object' ? Object.entries(raw) : [];
  const rows: RefRow[] = [];
  const skipped = { day, click: 0, step: 0 };
  for (const [f, n] of pairs) {
    const count = Number(n);
    if (!Number.isInteger(count) || count <= 0) continue;
    const field = String(f);
    if (field.startsWith('#')) continue;
    if (field.startsWith('~')) {
      const what = field.slice(1);
      if ((SKIPS as readonly string[]).includes(what)) skipped[what as Skip] += count;
      continue;
    }
    const [ref, via, step, ...more] = field.split('|');
    if (more.length || !isPlace(ref) || !isRefStep(step) || (via && !(isPartnerRef(ref) && isCode(via)))) continue;
    rows.push({ day, ref, ...(via ? { via } : {}), step, count });
  }
  return { rows: rows.sort(byRow), skipped };
}

/**
 * KEYS: the day's hash · ARGV: the field, its capped kind (`-` — never capped), the kind's cap, seconds kept. A new
 * field of a capped kind adds one to the kind's number (`#<kind>`) while it is under the cap, and is not counted past it.
 */
export const ADD_SCRIPT = `-- rxnref:add
local f = ARGV[1]
local kind = ARGV[2]
if kind ~= '-' and redis.call('HEXISTS', KEYS[1], f) == 0 then
  local n = '#' .. kind
  if tonumber(redis.call('HGET', KEYS[1], n) or '0') >= tonumber(ARGV[3]) then return 0 end
  redis.call('HINCRBY', KEYS[1], n, 1)
end
redis.call('HINCRBY', KEYS[1], f, 1)
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[4]))
return 1`;

/** KEYS: the days' hashes · the answer: each day's hash, in the order of the keys. */
export const READ_SCRIPT = `-- rxnref:read
local out = {}
for i = 1, #KEYS do out[i] = redis.call('HGETALL', KEYS[i]) end
return out`;

export const REF_PREFIX = 'rxn:ref:';

/** The count in the project's Redis: one command a count, one a read of any number of days. */
export function redisRefStore(call: RedisCall, prefix = REF_PREFIX): RefTallyStore {
  const key = (day: string) => `${prefix}d:${day}`;
  return {
    async add(c) {
      const kind = cappedOf(c);
      await call(['EVAL', ADD_SCRIPT, 1, key(c.day), fieldOf(c), kind ?? '-', kind ? FIELD_CAPS[kind] : 0, KEEP_S]);
    },
    async skip(day, what) {
      await call(['EVAL', ADD_SCRIPT, 1, key(day), skipField(what), '-', 0, KEEP_S]);
    },
    async read(days) {
      if (!days.length) return { rows: [], skipped: [] };
      const raw = await call(['EVAL', READ_SCRIPT, days.length, ...days.map(key)]);
      const list = Array.isArray(raw) ? raw : [];
      const read = days.map((day, i) => hashOf(day, list[i]));
      return { rows: read.flatMap((d) => d.rows), skipped: read.map((d) => d.skipped) };
    },
  };
}

/** The same count in memory: the tests, and the admin's made-up overview on a machine of one's own. */
export function memoryRefStore(): RefTallyStore & { seed(day: string, fields: Readonly<Record<string, number>>): void } {
  const days = new Map<string, Map<string, number>>();
  const hash = (day: string) => days.get(day) ?? (days.set(day, new Map()), days.get(day)!);
  // As `ADD_SCRIPT` does it.
  const bump = (day: string, f: string, kind: CappedKind | null) => {
    const h = hash(day);
    if (kind && !h.has(f)) {
      const n = kindField(kind);
      if ((h.get(n) ?? 0) >= FIELD_CAPS[kind]) return;
      h.set(n, (h.get(n) ?? 0) + 1);
    }
    h.set(f, (h.get(f) ?? 0) + 1);
  };
  return {
    async add(c) {
      bump(c.day, fieldOf(c), cappedOf(c));
    },
    async skip(day, what) {
      bump(day, skipField(what), null);
    },
    async read(list) {
      const read = list.map((day) => hashOf(day, Object.fromEntries(days.get(day) ?? [])));
      return { rows: read.flatMap((d) => d.rows), skipped: read.map((d) => d.skipped) };
    },
    seed(day, fields) {
      const h = hash(day);
      for (const [f, n] of Object.entries(fields)) h.set(f, n);
    },
  };
}

type Env = Readonly<Record<string, string | undefined>>;

/** The count is on: the build's word, the same one that lets a page send. */
export const tallyOn = (env: Env): boolean => env.NEXT_PUBLIC_RXN_REF_TALLY?.trim() === '1';

/** The prefix of this deployment's keys: production's own, a preview's or a machine's apart. */
const prefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? REF_PREFIX : `${REF_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);

/** The count's store: the project's Redis behind its fuse, when the build turns the count on; null otherwise. */
export function refStoreOf(env: Env = process.env): RefTallyStore | null {
  if (!tallyOn(env)) return null;
  const redis = projectRedisOf(env);
  return redis ? redisRefStore(redis, prefixOf(env)) : null;
}

/** The count's store for this deployment. */
export function refStore(): RefTallyStore | null {
  return refStoreOf(process.env);
}

/** What one caller may write a day, counted or left out: a browser sends each step once a place, ten at most. */
export const CALLER_DAY = 30;

/** A partner's code, once read live or not, is believed this long. */
export const LIVE_MS = 5 * 60_000;
/** At most this many codes are remembered; past it, all are forgotten and read again. */
const LIVE_KEPT = 1_000;

/** What `/api/ref` counts with: the store, the callers' window, who is asking, and whether a partner's code is live. */
export type TallyDeps = Readonly<{
  store: RefTallyStore;
  /** The callers' window (`lib/v1/window.ts`): `CALLER_DAY` a caller a day. */
  window: Window;
  /** Who is asking on a day, as a key that names no one (`callerOfDay`). */
  callerOf: (request: Request, day: string) => string;
  /** Whether the programme knows a partner's code as live now (`liveCodesOf`). */
  live: (code: string) => Promise<boolean>;
}>;

/** An IPv6 address's /64, written whole: one person's many addresses are one caller. Null for anything else. */
function v6Net(ip: string): string | null {
  if (!ip.includes(':') || /^::ffff:\d+\.\d+\.\d+\.\d+$/.test(ip)) return null;
  const [head = '', tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, 4).map((g) => g.padStart(4, '0')).join(':');
}

/**
 * The caller of a day, as the callers' window counts it: on Vercel the edge's `x-real-ip` — an IPv6 address by its /64;
 * anywhere else a header proves nothing, and every caller is one. Hashed with a secret of the deployment and the day:
 * the key names no address, and tomorrow's key of the same caller is another.
 */
export function callerOfDay(onVercel: boolean, secret: string): (request: Request, day: string) => string {
  return (request, day) => {
    const ip = ((onVercel ? request.headers.get('x-real-ip')?.trim() : '') || 'here').toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
    return createHash('sha256').update(`${secret}|rxn:ref|${day}|${v6Net(ip) ?? ip}`).digest('hex').slice(0, 32);
  };
}

/**
 * Whether a partner's code is live — the programme's store knows it, and the operator has not taken it back — remembered
 * `LIVE_MS` a code, so a page's steps cost the store one read a code in that time. No store, or one that does not answer
 * with nothing remembered: not live — the step counts without the code, never for a code nobody could check.
 */
export function liveCodesOf(store: PartnerStore | null, clock: () => number = Date.now): (code: string) => Promise<boolean> {
  const seen = new Map<string, { live: boolean; until: number }>();
  return async (code) => {
    if (REVOKED_CODES.includes(code) || !store) return false;
    const now = clock();
    const kept = seen.get(code);
    if (kept && kept.until > now) return kept.live;
    let live: boolean;
    try {
      live = (await store.byCode(code)) !== null;
    } catch {
      return kept?.live ?? false;
    }
    if (seen.size >= LIVE_KEPT) seen.clear();
    seen.set(code, { live, until: now + LIVE_MS });
    return live;
  };
}

/**
 * What `/api/ref` counts with on this deployment, when the build turns the count on and the project has a Redis: the
 * store, the callers' window in the same Redis under `rxn:ref:w:` (this instance's memory while Redis fails), the caller's
 * key salted with a secret of the deployment's own, and the programme's store for live codes.
 */
export function refTallyOf(env: Env = process.env, partners?: PartnerStore | null): TallyDeps | null {
  if (!tallyOn(env)) return null;
  const redis = projectRedisOf(env);
  if (!redis) return null;
  const prefix = prefixOf(env);
  const secret = createHash('sha256').update(`rxn-ref|${env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || 'here'}`).digest('hex');
  return {
    store: redisRefStore(redis, prefix),
    window: fallbackWindow(redisWindow(redis, `${prefix}w:`), memoryWindow()),
    callerOf: callerOfDay(Boolean(env.VERCEL), secret),
    live: liveCodesOf(partners === undefined ? partnerStoreOf(env) : partners),
  };
}

let made: TallyDeps | null | undefined;

/** What `/api/ref` counts with on this deployment: made once an instance, so its memory and its codes last. */
export function refTally(): TallyDeps | null {
  if (made === undefined) made = refTallyOf(process.env);
  return made;
}

/** The largest body a page sends: a place, a step, a partner's code. */
export const MAX_BODY = 256;

const WORDS: Readonly<Record<number, string>> = { 400: 'Bad request.', 403: 'Forbidden.', 404: 'Not found.' };
const answer = (status: 204 | 400 | 403 | 404) =>
  status === 204
    ? new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
    : new Response(JSON.stringify({ error: WORDS[status] }), { status, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' } });

/** Sent by a page of this very site: the browser says so, and no other site can make it say so. */
function ownSite(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

/**
 * `POST /api/ref {"ref":"tg-trade","step":"wallet"}` — one counted step: 204 whatever it counted (a page learns nothing
 * from it), 404 while the count is off, 403 from any other site, 400 for anything but a place, a step and a code (and a
 * post's tag of a day no link carries now). A caller past its day's `CALLER_DAY` writes nothing more; a robot's step is
 * left out and counted as left out; a partner's code the programme does not know as live is dropped, the step counted
 * without it; a store that does not answer costs the page nothing.
 */
export async function tallyRoute(deps: TallyDeps | null, request: Request, now = Date.now()): Promise<Response> {
  if (!deps) return answer(404);
  const { store } = deps;
  if (!ownSite(request)) return answer(403);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return answer(400);
  const text = await request.text().catch(() => '');
  if (text.length > MAX_BODY) return answer(400);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return answer(400);
  }
  const count = countOf(body, now);
  if (!count) return answer(400);
  try {
    // The caller's day first: past it, nothing is written, not even as left out, and no code is read.
    if (!(await deps.window.take(deps.callerOf(request, count.day), 1, CALLER_DAY, DAY_MS, now)).ok) return answer(204);
    if (robot(request.headers.get('user-agent'))) await store.skip(count.day, 'step');
    else if (count.via && !(await deps.live(count.via))) await store.add({ day: count.day, ref: count.ref, step: count.step });
    else await store.add(count);
  } catch {
    /* a count lost is only a count */
  }
  return answer(204);
}
