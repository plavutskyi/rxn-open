/**
 * Visits of rxn.gg, counted by the site itself — no cookie, no address, no agent kept; in the browser only the
 * newcomer's mark of which first steps it has already said (`first.ts`):
 *
 * - a page of the site, once it is open, sends `{"k":"view"}` to `/api/visit`, and `{"k":"beat"}` every four minutes
 *   while it stays in front (`components/Visit.tsx`); the admin's own page sends nothing, and a browser that asks not to
 *   be tracked (Global Privacy Control, Do Not Track) sends nothing either;
 * - the server makes a key of the day from the caller's address and agent with a salt of the day — random, made on the
 *   day's first visit and dropped by Redis two days later — and adds it to a HyperLogLog: the count of distinct keys is
 *   kept, never a key. A salt of its own each day: tomorrow's key of the same person is another, so nobody is followed
 *   from day to day (the price: visitors are counted per day, not over a week);
 * - views of the day and of each hour UTC are plain counters; «now» is the distinct keys of the last two five-minute
 *   buckets (a page in front beats every four minutes, so a person reading it is in every bucket, the last full one
 *   included);
 * - each view, beat and step is one command of the store (a script), and the day's salt one more per instance a day
 *   (the plan's commands are counted, and a view was up to nine of them);
 * - the newcomer's funnel (`first.ts`) rides on the same hits: a browser says each of its first steps once, a
 *   view carrying the ones of a page, a hit of its own (`first`) the terminal's. Each word of the closed list is counted
 *   as the day's steps are: the day's visitor key added to that word's HyperLogLog, so one visitor says a word once a
 *   day however often it is sent, and the words — fifteen, never more — sit outside the day's hash and its cap. The
 *   browser keeps what it has said (`rxn.first.v1`); the server keeps only the counts. Days counted before that kept
 *   the words in the hash as `c:<word>`; they are still read, and added to.
 *
 * Why not Vercel Web Analytics: the site does not load it (no `@vercel/analytics`, no `/_vercel/insights` script), and
 * its numbers are read in Vercel's dashboard, not by the site — the admin could not show them without a token of the
 * owner's account. This counter writes to the Upstash the project already has; `RXN_VISITS=off` stops it.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { fuseNameOf, quietRedis } from '../redis/quiet.ts';
import { HOST_CAP, hitOf, STEPS, type Hit, type Step } from './entry.ts';
import { FIRST_FIELDS, isFirstField } from './first.ts';
import { robot } from './robot.ts';

export type VisitKind = Hit['kind'];

export const BEAT_MS = 240_000;
export const BUCKET_MS = 300_000;
/** The day's counters live a little over a year. */
export const KEEP_S = 400 * 86_400;
/** Past this many views a day the counter stops for the day: a script that claims to be a page costs no more. */
export const DAY_CAP = 500_000;

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** What a page sent, or null — its kind (`entry.ts` `hitOf` reads the rest). */
export function visitOf(body: unknown): VisitKind | null {
  return hitOf(body)?.kind ?? null;
}

/** Crawlers, previews, monitors and scripts are not visitors (`robot.ts`: the same list leaves them out of every count). */
export { robot };

/** The day's key of a visitor: a hash of the salt, the address and the agent. Never kept — only counted. */
export const visitorKey = (salt: string, address: string, agent: string): string => createHash('sha256').update(`${salt}\n${address}\n${agent}`).digest('hex').slice(0, 32);

export type VisitDay = Readonly<{ day: string; views: number; visitors: number }>;
/**
 * A day of transitions (`entry.ts`): entries per channel, per referring host and per `ref` tag, views per
 * article, the distinct visitors of each step — and the newcomer's words said that day (`first.ts`), each a
 * browser's once: `n:wallet`, `back`.
 */
export type TrafficDay = Readonly<{
  day: string;
  channels: Readonly<Record<string, number>>;
  hosts: Readonly<Record<string, number>>;
  refs: Readonly<Record<string, number>>;
  news: Readonly<Record<string, number>>;
  steps: Readonly<Record<Step, number>>;
  firsts: Readonly<Record<string, number>>;
}>;

/** `traffic` absent — the store did not answer for the transitions (the views stand as they were). */
export type VisitsRead = Readonly<{ days: readonly VisitDay[]; now: number; hours: readonly Readonly<{ day: string; hours: readonly number[] }>[]; traffic?: readonly TrafficDay[] }>;

export interface VisitStore {
  /** The salt of a day, made once. */
  salt(day: string): Promise<string>;
  /** One view, beat or step of a visitor's key — with what the page said of itself and of where it came from. */
  add(kind: VisitKind, key: string, now: number, hit?: Hit | null): Promise<void>;
  read(days: readonly string[], hourDays: readonly string[], now: number): Promise<VisitsRead>;
}

/**
 * The fields of the day's hash a hit adds one to: `e:<channel>`, `h:<host>`, `t:<ref>`, `n:<slug>`. The channels are a
 * closed list, so always counted; the rest stop at the hash's cap.
 */
export function fieldsOf(hit: Hit | null | undefined): string[] {
  if (!hit || hit.kind !== 'view') return [];
  const out: string[] = [];
  if (hit.entry) {
    out.push(`e:${hit.entry.channel}`);
    if (hit.entry.host) out.push(`h:${hit.entry.host}`);
    if (hit.entry.ref) out.push(`t:${hit.entry.ref}`);
  }
  if (hit.page?.kind === 'news' && hit.page.slug) out.push(`n:${hit.page.slug}`);
  return out;
}

/** The newcomer's words a hit says: only those of the closed list, each once — each counted once a visitor a day. */
export function wordsOf(hit: Hit | null | undefined): string[] {
  if (!hit || (hit.kind !== 'view' && hit.kind !== 'first')) return [];
  return [...new Set((hit.firsts ?? []).filter(isFirstField))];
}

/** The step a hit is: a view of the landing or the terminal, or a step the terminal sent; null — none. */
export function stepOf(hit: Hit | null | undefined): Step | null {
  if (!hit) return null;
  if (hit.kind === 'view') return hit.page?.kind === 'landing' ? 'landing' : hit.page?.kind === 'terminal' ? 'terminal' : null;
  return hit.kind === 'beat' || hit.kind === 'first' ? null : hit.kind;
}

/**
 * A day's hash, as HGETALL gives it (a flat list or an object), sorted into its five counts; the five steps; and the
 * distinct visitors of each newcomer's word, in the order of `FIRST_FIELDS` — added to what a day counted before kept of
 * the word in its hash.
 */
export function trafficOf(day: string, raw: unknown, steps: readonly unknown[], words: readonly unknown[] = []): TrafficDay {
  const channels: Record<string, number> = {};
  const hosts: Record<string, number> = {};
  const refs: Record<string, number> = {};
  const news: Record<string, number> = {};
  const firsts: Record<string, number> = {};
  const into: Readonly<Record<string, Record<string, number>>> = { e: channels, h: hosts, t: refs, n: news, c: firsts };
  const pairs: [unknown, unknown][] = Array.isArray(raw) ? Array.from({ length: Math.floor(raw.length / 2) }, (_, i) => [raw[2 * i], raw[2 * i + 1]]) : raw && typeof raw === 'object' ? Object.entries(raw) : [];
  for (const [f, n] of pairs) {
    const m = /^([ehtnc]):(.+)$/.exec(String(f));
    const v = Number(n);
    if (m && Number.isFinite(v) && v > 0 && (m[1] !== 'c' || isFirstField(m[2]))) into[m[1]][m[2]] = v;
  }
  FIRST_FIELDS.forEach((word, i) => {
    const v = Number(words[i] ?? 0);
    if (Number.isFinite(v) && v > 0) firsts[word] = (firsts[word] ?? 0) + v;
  });
  return { day, channels, hosts, refs, news, steps: Object.fromEntries(STEPS.map((st, i) => [st, Number(steps[i] ?? 0) || 0])) as Record<Step, number>, firsts };
}

/**
 * KEYS: the day's hash, then the HyperLogLogs the visitor's key joins — the step's, the newcomer's words' (or none) ·
 * ARGV: seconds kept, the cap, the visitor's key, the hash's fields.
 */
export const ADD_SCRIPT = `-- rxnvisits:add
local keep = tonumber(ARGV[1])
local cap = tonumber(ARGV[2])
for i = 4, #ARGV do
  local f = ARGV[i]
  if string.sub(f, 1, 2) == 'e:' or redis.call('HEXISTS', KEYS[1], f) == 1 or redis.call('HLEN', KEYS[1]) < cap then
    redis.call('HINCRBY', KEYS[1], f, 1)
  end
end
if #ARGV >= 4 then redis.call('EXPIRE', KEYS[1], keep) end
for i = 2, #KEYS do
  redis.call('PFADD', KEYS[i], ARGV[3])
  redis.call('EXPIRE', KEYS[i], keep)
end
return 1`;

/**
 * A view in one command (it was up to nine: the day's views, visitors and hour, «now», their days' lives and
 * the transitions each a command of its own). KEYS: the day's views, visitors, hours, the «now» bucket, the day's hash,
 * then the HyperLogLogs the visitor's key joins — the step's, the newcomer's words' (or none) · ARGV: seconds kept, the
 * day's cap, the hash's cap, the visitor's key, the hour UTC, the fields. The transitions count past the day's cap, as
 * they did; the views stop there. The answer: the day's views.
 */
export const VIEW_SCRIPT = `-- rxnvisits:view
local keep = tonumber(ARGV[1])
local cap = tonumber(ARGV[3])
for i = 6, #ARGV do
  local f = ARGV[i]
  if string.sub(f, 1, 2) == 'e:' or redis.call('HEXISTS', KEYS[5], f) == 1 or redis.call('HLEN', KEYS[5]) < cap then
    redis.call('HINCRBY', KEYS[5], f, 1)
  end
end
if #ARGV >= 6 then redis.call('EXPIRE', KEYS[5], keep) end
for i = 6, #KEYS do
  redis.call('PFADD', KEYS[i], ARGV[4])
  redis.call('EXPIRE', KEYS[i], keep)
end
local views = redis.call('INCR', KEYS[1])
if views > tonumber(ARGV[2]) then return views end
redis.call('PFADD', KEYS[2], ARGV[4])
redis.call('HINCRBY', KEYS[3], ARGV[5], 1)
redis.call('PFADD', KEYS[4], ARGV[4])
redis.call('EXPIRE', KEYS[4], 900)
if views == 1 then
  redis.call('EXPIRE', KEYS[1], keep)
  redis.call('EXPIRE', KEYS[2], keep)
  redis.call('EXPIRE', KEYS[3], keep)
end
return views`;

/** A beat in one command (it was two). KEYS: the «now» bucket · ARGV: the visitor's key, seconds kept. */
export const BEAT_SCRIPT = `-- rxnvisits:beat
redis.call('PFADD', KEYS[1], ARGV[1])
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
return 1`;

/** The day's salt in one command (it was two): the one kept, or this one, kept for its seconds. KEYS: the salt · ARGV: a new salt, seconds. */
export const SALT_SCRIPT = `-- rxnvisits:salt
local salt = redis.call('GET', KEYS[1])
if salt then return salt end
redis.call('SET', KEYS[1], ARGV[1], 'EX', tonumber(ARGV[2]))
return ARGV[1]`;

/**
 * KEYS: per day its hash, its five steps' HyperLogLogs and its newcomer's words', in that order · ARGV: the keys of one
 * day · the answer: per day the hash and a count for each of the rest.
 */
export const READ_SCRIPT = `-- rxnvisits:read
local out = {}
local stride = tonumber(ARGV[1])
for i = 1, #KEYS, stride do
  local row = { redis.call('HGETALL', KEYS[i]) }
  for j = 1, stride - 1 do table.insert(row, redis.call('PFCOUNT', KEYS[i + j])) end
  table.insert(out, row)
end
return out`;

const salts = new Map<string, string>();
const randomSalt = () => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(18))).toString('base64url');

export const VISITS_PREFIX = 'rxn:visits:';

/** The counters in the project's Redis. */
export function redisVisitStore(call: RedisCall, prefix = VISITS_PREFIX): VisitStore {
  const k = (...parts: (string | number)[]) => `${prefix}${parts.join(':')}`;
  return {
    async salt(day) {
      const known = salts.get(day);
      if (known) return known;
      const salt = String((await call(['EVAL', SALT_SCRIPT, 1, k('salt', day), randomSalt(), 2 * 86_400])) ?? '');
      if (!salt) throw new Error('no salt');
      salts.clear();
      salts.set(day, salt);
      return salt;
    },
    async add(kind, key, now, hit) {
      const day = dayOf(now);
      const bucket = Math.floor(now / BUCKET_MS);
      const nowKey = k('now', bucket);
      if (kind === 'beat') {
        await call(['EVAL', BEAT_SCRIPT, 1, nowKey, key, 900]);
        return;
      }
      const step = stepOf(hit);
      const fields = fieldsOf(hit);
      const sets = [...(step ? [k('f', step, day)] : []), ...wordsOf(hit).map((word) => k('c', word, day))];
      if (kind !== 'view') {
        if (sets.length || fields.length) await call(['EVAL', ADD_SCRIPT, 1 + sets.length, k('x', day), ...sets, KEEP_S, HOST_CAP * 3, key, ...fields]);
        return;
      }
      const hour = new Date(now).getUTCHours();
      const keys = [k('v', day), k('u', day), k('h', day), nowKey, k('x', day), ...sets];
      await call(['EVAL', VIEW_SCRIPT, keys.length, ...keys, KEEP_S, DAY_CAP, HOST_CAP * 3, key, hour, ...fields]);
    },
    async read(days, hourDays, now) {
      const bucket = Math.floor(now / BUCKET_MS);
      const keys = days.flatMap((d) => [k('x', d), ...STEPS.map((st) => k('f', st, d)), ...FIRST_FIELDS.map((word) => k('c', word, d))]);
      const [views, visitors, hours, live, traffic] = await Promise.all([
        days.length ? (call(['MGET', ...days.map((d) => k('v', d))]) as Promise<unknown[]>) : Promise.resolve([]),
        Promise.all(days.map((d) => call(['PFCOUNT', k('u', d)]))),
        Promise.all(hourDays.map((d) => call(['HGETALL', k('h', d)]))),
        call(['PFCOUNT', k('now', bucket), k('now', bucket - 1)]),
        /* The transitions in one round trip; a store that does not answer them leaves the views as they were. */
        days.length ? (call(['EVAL', READ_SCRIPT, keys.length, ...keys, 1 + STEPS.length + FIRST_FIELDS.length]) as Promise<unknown>).catch(() => null) : Promise.resolve([]),
      ]);
      const rows = Array.isArray(traffic) ? (traffic as unknown[]) : null;
      return {
        days: days.map((day, i) => ({ day, views: Number((views as unknown[])[i] ?? 0) || 0, visitors: Number(visitors[i] ?? 0) || 0 })),
        now: Number(live) || 0,
        hours: hourDays.map((day, i) => ({ day, hours: hoursOf(hours[i]) })),
        ...(rows ? { traffic: days.map((day, i) => (Array.isArray(rows[i]) ? trafficOf(day, (rows[i] as unknown[])[0], (rows[i] as unknown[]).slice(1, 1 + STEPS.length), (rows[i] as unknown[]).slice(1 + STEPS.length)) : trafficOf(day, null, []))) } : {}),
      };
    },
  };
}

/** HGETALL as Upstash answers it — a flat list or an object — as 24 counts. */
export function hoursOf(raw: unknown): number[] {
  const out = Array.from({ length: 24 }, () => 0);
  const pairs: [unknown, unknown][] = Array.isArray(raw) ? Array.from({ length: Math.floor(raw.length / 2) }, (_, i) => [raw[2 * i], raw[2 * i + 1]]) : raw && typeof raw === 'object' ? Object.entries(raw) : [];
  for (const [h, n] of pairs) {
    const hour = Number(h);
    if (Number.isInteger(hour) && hour >= 0 && hour < 24) out[hour] = Number(n) || 0;
  }
  return out;
}

/** The same counters in memory: the tests, and the admin's fixtures on a machine of one's own. */
export function memoryVisitStore(): VisitStore & { seed(day: string, views: number, keys: readonly string[], hours: readonly number[]): void; seedTraffic(day: string, fields: Readonly<Record<string, number>>, steps: Readonly<Partial<Record<Step, number>>>): void } {
  const extra = new Map<string, Map<string, number>>();
  const stepSets = new Map<string, Set<string>>();
  const wordSets = new Map<string, Set<string>>();
  const stepSeed = new Map<string, number>();
  const views = new Map<string, number>();
  const uniq = new Map<string, Set<string>>();
  const hours = new Map<string, number[]>();
  const live = new Map<number, Set<string>>();
  const setOf = <K>(m: Map<K, Set<string>>, key: K) => m.get(key) ?? (m.set(key, new Set()), m.get(key)!);
  return {
    async salt(day) {
      return `salt-${day}`;
    },
    async add(kind, key, now, hit) {
      const bucket = Math.floor(now / BUCKET_MS);
      if (kind === 'beat') {
        setOf(live, bucket).add(key);
        return;
      }
      const day = dayOf(now);
      const step = stepOf(hit);
      if (step) setOf(stepSets, `${step}:${day}`).add(key);
      const hash = extra.get(day) ?? (extra.set(day, new Map()), extra.get(day)!);
      for (const f of fieldsOf(hit)) if (f.startsWith('e:') || hash.has(f) || hash.size < HOST_CAP * 3) hash.set(f, (hash.get(f) ?? 0) + 1);
      for (const word of wordsOf(hit)) setOf(wordSets, `${word}:${day}`).add(key);
      if (kind !== 'view') return;
      setOf(live, bucket).add(key);
      const n = (views.get(day) ?? 0) + 1;
      views.set(day, n);
      if (n > DAY_CAP) return;
      setOf(uniq, day).add(key);
      const h = hours.get(day) ?? Array.from({ length: 24 }, () => 0);
      h[new Date(now).getUTCHours()] += 1;
      hours.set(day, h);
    },
    async read(days, hourDays, now) {
      const bucket = Math.floor(now / BUCKET_MS);
      return {
        days: days.map((day) => ({ day, views: views.get(day) ?? 0, visitors: uniq.get(day)?.size ?? 0 })),
        now: new Set([...(live.get(bucket) ?? []), ...(live.get(bucket - 1) ?? [])]).size,
        hours: hourDays.map((day) => ({ day, hours: hours.get(day) ?? Array.from({ length: 24 }, () => 0) })),
        traffic: days.map((day) => trafficOf(day, Object.fromEntries(extra.get(day) ?? []), STEPS.map((st) => (stepSeed.get(`${st}:${day}`) ?? 0) + (stepSets.get(`${st}:${day}`)?.size ?? 0)), FIRST_FIELDS.map((word) => wordSets.get(`${word}:${day}`)?.size ?? 0))),
      };
    },
    seed(day, n, keys, h) {
      views.set(day, n);
      uniq.set(day, new Set(keys));
      hours.set(day, [...h]);
    },
    seedTraffic(day, fields, steps) {
      extra.set(day, new Map(Object.entries(fields)));
      for (const [st, n] of Object.entries(steps)) stepSeed.set(`${st}:${day}`, n ?? 0);
    },
  };
}

/** The largest body a page sends: a kind, a path, the entry's host and tag, the newcomer's words. */
export const MAX_BODY = 384;

/** Who sent it, as the counter keys it: on Vercel the address its edge writes; anywhere else one caller. */
export const callerAddress = (headers: Headers, onVercel = Boolean(process.env.VERCEL)): string => (onVercel ? headers.get('x-real-ip')?.trim() || 'unknown' : 'here');

/**
 * `POST /api/visit`: one view or beat, from this site's own page. Answers 204 whatever it counted — a page learns
 * nothing from it — and 404 while there is no store or the counter is off.
 */
export async function visitRoute(store: VisitStore | null, request: Request, now = Date.now(), onVercel = Boolean(process.env.VERCEL)): Promise<Response> {
  const headers = { 'Cache-Control': 'no-store' };
  if (!store) return new Response(null, { status: 404, headers });
  const site = request.headers.get('sec-fetch-site');
  const own = site !== null ? site === 'same-origin' : request.headers.get('origin') === new URL(request.url).origin;
  if (!own) return new Response(null, { status: 403, headers });
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return new Response(null, { status: 400, headers });
  const text = (await request.text().catch(() => '')).slice(0, MAX_BODY + 1);
  let hit: Hit | null = null;
  try {
    hit = text.length <= MAX_BODY ? hitOf(JSON.parse(text), new URL(request.url).hostname) : null;
  } catch {
    hit = null;
  }
  if (!hit) return new Response(null, { status: 400, headers });
  const kind = hit.kind;
  const agent = request.headers.get('user-agent');
  if (robot(agent)) return new Response(null, { status: 204, headers });
  try {
    const salt = await store.salt(dayOf(now));
    await store.add(kind, visitorKey(salt, callerAddress(request.headers, onVercel), agent ?? ''), now, hit);
  } catch {
    /* A counter that did not answer costs the page nothing. */
  }
  return new Response(null, { status: 204, headers });
}

type Env = Readonly<Record<string, string | undefined>>;

/**
 * The counter in the project's Upstash (the variables the admin and the bot read), or null — no store, or
 * `RXN_VISITS=off`. Production keeps `rxn:visits:`; a preview or a machine of one's own keeps apart under its own name.
 */
export function visitStoreOf(env: Env = process.env): VisitStore | null {
  if (env.RXN_VISITS?.trim() === 'off') return null;
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL)?.trim();
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    /* Behind the project's fuse: while Redis is down a visit costs the page no wait — it is not counted. */
    return redisVisitStore(quietRedis(upstashTransport(url, token), { name: fuseNameOf(url) }), env.VERCEL_ENV === 'production' ? VISITS_PREFIX : `${VISITS_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
  } catch {
    return null;
  }
}
