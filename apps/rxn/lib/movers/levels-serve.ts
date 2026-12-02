import { createHash, timingSafeEqual } from 'node:crypto';
import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { projectRedisOf, RedisDownError } from '../redis/quiet.ts';
import { redisWindow } from '../v1/window.ts';
import { dayPrefixOf, screenerTakes } from './day-serve.ts';
import { EMPTY_STATE, runCollect, STATE_KEEP_MS, type CollectDeps, type CollectState, type LevelsStore } from './levels-collect.ts';
import { LEVELS_CACHE, levelsTextOf } from './levels-json.ts';

/**
 * The server's side of the levels store of the screener's «Near a level» (`RXN_LEVELS_SERVER`): the store in
 * the project's Redis (`redisLevelsStore`), the job's minute as Vercel Cron calls it (`serveLevelsRun`), and the one
 * answer every visitor takes (`levelsServer`, `/api/movers/levels`).
 *
 * - **The store**: a hash of every market's levels under this deployment's prefix — the public REST's, as the screener's
 *   budget has it (`day-serve.ts` `dayPrefixOf`) — `levels:hours`, and the job's own state beside it, `levels:state`.
 *   A working run sends four commands (its state, the budget, the levels, the state again; once an hour one more to give
 *   the levels their life again), a run with nothing due one.
 * - **The cron** answers as the site's other crons do: off — 404 at once, nothing read; no `CRON_SECRET` — 503; a wrong
 *   one — 401; no store on the deployment — 200 with why; a store that does not answer — the minute skipped quietly.
 *   Each run that read or was refused says so in one line of the log.
 * - **The answer** is the store read whole, kept by the instance `SERVED_KEEP_MS` and by the CDN `LEVELS_KEEP_S`
 *   (`LEVELS_CACHE`): a visitor never makes the store answer again. No store, or one that does not answer — a refusal
 *   nobody keeps, and the page reads every market itself, as it would without the store.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

export const STORE_KEYS = { levels: 'levels:hours', state: 'levels:state' } as const;

/** How long an instance keeps the store's answer it read: a crowd at a cold CDN asks the store once. */
export const SERVED_KEEP_MS = 30_000;

const pairsOf = (raw: unknown): [string, string][] => {
  if (Array.isArray(raw)) {
    const out: [string, string][] = [];
    for (let i = 0; i + 1 < raw.length; i += 2) if (typeof raw[i] === 'string' && typeof raw[i + 1] === 'string') out.push([raw[i] as string, raw[i + 1] as string]);
    return out;
  }
  return raw && typeof raw === 'object' ? Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string') : [];
};

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const numbers = (v: unknown): Record<string, number> => (record(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]))) : {});

/** The job's state as the store wrote it; anything else — none, the job starts over. */
export function stateOf(text: unknown): CollectState | null {
  if (typeof text !== 'string') return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!record(raw) || !record(raw.lists)) return null;
  const dexes = record(raw.dexes) && typeof raw.dexes.at === 'number' && Array.isArray(raw.dexes.names) && raw.dexes.names.every((n) => typeof n === 'string') ? (raw.dexes as CollectState['dexes']) : null;
  const lists: CollectState['lists'] = Object.fromEntries(
    Object.entries(raw.lists).filter(([, l]) => record(l) && typeof l.at === 'number' && Array.isArray(l.markets) && l.markets.every((m) => Array.isArray(m) && typeof m[0] === 'string' && typeof m[1] === 'number')),
  ) as CollectState['lists'];
  return { ...EMPTY_STATE, dexes, lists, read: numbers(raw.read), failed: numbers(raw.failed), heldUntil: typeof raw.heldUntil === 'number' ? raw.heldUntil : 0, keptAt: typeof raw.keptAt === 'number' ? raw.keptAt : 0 };
}

/** The store in the project's Redis, every key under `prefix`. */
export function redisLevelsStore(call: RedisCall, prefix: string): LevelsStore {
  const levels = `${prefix}${STORE_KEYS.levels}`;
  const state = `${prefix}${STORE_KEYS.state}`;
  return {
    state: async () => stateOf(await call(['GET', state])),
    async save(next, read, drop, keep) {
      if (read.size) await call(['HSET', levels, ...[...read].flat()]);
      if (drop.length) await call(['HDEL', levels, ...drop]);
      if (keep) await call(['PEXPIRE', levels, STATE_KEEP_MS]);
      await call(['SET', state, JSON.stringify(next), 'PX', STATE_KEEP_MS]);
    },
    entries: async () => pairsOf(await call(['HGETALL', levels])),
  };
}

type Answer = Readonly<{ status: number; body: string; cache: string }>;

const NO_STORE = 'no-store';
const refusal = (why: 'failed'): Answer => ({ status: 200, body: JSON.stringify({ refused: why }), cache: NO_STORE });

/**
 * The store's answer of every market whose levels stand, kept by the instance a little: an `Answer` the route writes as
 * it is. No store — a refusal nobody keeps.
 */
export function levelsServer(store: LevelsStore | null, now: () => number = Date.now): () => Promise<Answer> {
  let kept: { until: number; answer: Promise<Answer> } | null = null;
  return () => {
    if (!store) return Promise.resolve(refusal('failed'));
    const t = now();
    if (kept && t < kept.until) return kept.answer;
    const answer = store.entries().then(
      (entries): Answer => ({ status: 200, body: levelsTextOf(entries, now()), cache: LEVELS_CACHE }),
      (): Answer => refusal('failed'),
    );
    const entry = { until: t + SERVED_KEEP_MS, answer };
    kept = entry;
    // A refusal is not kept: the next visitor asks again.
    void answer.then((a) => {
      if (a.cache === NO_STORE && kept === entry) kept = null;
    });
    return answer;
  };
}

export type LevelsCronDeps = Readonly<{
  /** The feature's switches all on: the screener, levels on the chart, and the store (`RXN_LEVELS_SERVER`). */
  on: boolean;
  secret: string | null;
  /** The job's deps; null — no store on this deployment. */
  collect: CollectDeps | null;
  /** Why the store is down for this instance now (its fuse), or null. */
  storeDown?: () => string | null;
  /** The run's one line (`console.info` unless said). */
  log?: (line: string) => void;
}>;

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest();
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': NO_STORE, 'x-robots-tag': 'noindex' } });

/** The job's minute as Vercel Cron calls it: `GET` with `Authorization: Bearer <CRON_SECRET>`. */
export async function serveLevelsRun(request: Request, deps: LevelsCronDeps): Promise<Response> {
  if (!deps.on) return new Response('Not Found', { status: 404, headers: { 'cache-control': NO_STORE } });
  if (!deps.secret) return json(503, { ran: false, why: 'closed — CRON_SECRET is not set' });
  const auth = request.headers.get('authorization') ?? '';
  if (!timingSafeEqual(sha(auth.startsWith('Bearer ') ? auth.slice(7) : ''), sha(deps.secret))) return json(401, { ran: false, why: 'not the cron' });
  if (!deps.collect) return json(200, { ran: false, why: 'no store on this deployment: the screener reads every market itself' });
  const log = deps.log ?? ((line: string) => console.info(line));
  const skipped = (why: string) => {
    log(JSON.stringify({ job: 'levels', skipped: why }));
    return json(200, { ran: false, why: `the store does not answer (${why}): this minute is skipped` });
  };
  const down = deps.storeDown?.() ?? null;
  if (down) return skipped(down);
  try {
    const run = await runCollect(deps.collect);
    if (run.ran || run.busyMs !== undefined) log(JSON.stringify({ job: 'levels', read: run.read.length, lists: run.lists, failed: run.failed, markets: run.markets, due: run.due, ...(run.busyMs !== undefined ? { busyMs: run.busyMs } : {}) }));
    return json(200, run);
  } catch (error) {
    if (error instanceof RedisDownError) return skipped(error.message.replace(/^redis is down: /, '').slice(0, 200));
    return json(502, { ran: false, why: 'the run failed; the next minute tries again' });
  }
}

type Env = Readonly<Record<string, string | undefined>>;

let collecting: CollectDeps | null | undefined;

/**
 * The job's deps on this deployment, made once per instance: the store and the hours' share of the one budget in the
 * project's Redis (with this instance's own count beside it, should Redis fail mid-run); null — no Redis.
 */
export function levelsCollectOf(infoUrl: string, env: Env = process.env): CollectDeps | null {
  if (collecting !== undefined) return collecting;
  const redis = projectRedisOf(env, fetch, 3_000);
  const now = () => Date.now();
  const prefix = dayPrefixOf(env);
  collecting = redis ? { infoUrl, now, take: screenerTakes(redisWindow(redis, prefix), now).takeHours, store: redisLevelsStore(redis, prefix) } : null;
  return collecting;
}

let served: (() => Promise<Answer>) | null = null;

/** The store's answer, made once per instance: the project's Redis under this deployment's prefix; without it, a refusal. */
export function levelsAnswerOf(env: Env = process.env): () => Promise<Answer> {
  if (served) return served;
  const redis = projectRedisOf(env, fetch, 3_000);
  served = levelsServer(redis ? redisLevelsStore(redis, dayPrefixOf(env)) : null);
  return served;
}
