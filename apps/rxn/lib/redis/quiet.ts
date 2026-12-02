/**
 * The project's Upstash Redis with a fuse: one transport for every store of rxn.gg's server, and when Redis
 * stops answering — the plan's monthly commands spent (11.11: «max requests limit exceeded»), a timeout, an Upstash
 * 5xx — this instance stops asking it for a while instead of failing every call over the network:
 *
 * - **Down, then quiet.** The plan's limit spent trips the fuse for this instance at once; a timeout, no connection or an
 *   Upstash 5xx trips it only at the `downAfter`-th in a row — one slow answer fails its own call, never the operator's
 *   next tap in Telegram. Tripped, every call fails at once with `RedisDownError` (no request, no command spent, no
 *   wait), until `coolMs` passes — five minutes when the plan's limit is spent (it comes back only with a new month or a
 *   bigger plan), half a minute for anything else. The first call after that asks Redis again: answered — the fuse
 *   closes; refused — it trips again. Any answer closes it at once, even one to a call sent before it tripped.
 * - **One line.** The fuse says it tripped once (`{"redis":"down",…}`) and that Redis is back once
 *   (`{"redis":"back"}`) — not a line per call, so a store that is down never floods the function's log.
 * - **A wrong command is not an outage.** Redis's own refusal of a command (`ERR wrong number of arguments`, a script's
 *   error) is the caller's to see: it fails as it did and trips nothing.
 * - **Shared by name.** Every transport of one database in an instance (`projectRedisOf`) shares its fuse: the visits,
 *   the news and `/v1` learn Redis is down from one failure, not from one each.
 *
 * Callers keep their own rule for a call that fails (the REST counts in its own memory, a cron skips its run, a page
 * shows what it has); the fuse only makes the failure quick and quiet. `redisDown` tells a caller before it starts.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** How long the fuse stays open: the plan's limit spent comes back no sooner than a new month — ask rarely. */
export const FUSE = { coolMs: 30_000, spentCoolMs: 5 * 60_000, downAfter: 3 } as const;

/** Redis is down for this instance: the call was not made. */
export class RedisDownError extends Error {
  readonly code = 'REDIS_DOWN';
  /** Milliseconds until this instance asks Redis again. */
  readonly retryInMs: number;
  constructor(why: string, retryInMs: number) {
    super(`redis is down: ${why}`);
    this.name = 'RedisDownError';
    this.retryInMs = retryInMs;
  }
}

/** The plan's commands spent: Upstash's own words for it (monthly, and the daily limit of older plans). */
const SPENT = /max (?:daily |monthly )?requests? limit|limit exceeded|max_requests_limit/i;

/**
 * Whether a call's failure says Redis is not there: the network, a timeout, a status with no Redis answer (an Upstash
 * 5xx, a 401 for a token no longer good, a 429), the plan's limit spent. Redis's own refusal of a command
 * (`redis EVAL: ERR …`) is not — nor is anything that is not a transport's failure.
 */
export function outageOf(error: unknown): 'spent' | 'down' | null {
  if (error instanceof RedisDownError) return 'down';
  const message = error instanceof Error ? error.message : String(error);
  if (SPENT.test(message)) return 'spent';
  const name = (error as { name?: unknown } | null)?.name;
  if (name === 'TimeoutError' || name === 'AbortError' || error instanceof TypeError) return 'down';
  /* `upstashTransport`'s words: `redis <COMMAND>: <status>` when the answer carried no Redis error, only a status. */
  if (/^redis \S+: \d{3}$/.test(message)) return 'down';
  return null;
}

/** The fuse's reason in a few words — never the URL, the token or the command's arguments. */
function whyOf(outage: 'spent' | 'down', error: unknown): string {
  if (outage === 'spent') return "the plan's commands are spent";
  if (error instanceof RedisDownError) return error.message.replace(/^redis is down: /, '');
  const name = (error as { name?: unknown } | null)?.name;
  if (name === 'TimeoutError' || name === 'AbortError') return 'no answer in time';
  if (error instanceof TypeError) return 'no connection';
  const status = /: (\d{3})$/.exec(error instanceof Error ? error.message : '')?.[1];
  return status ? `Upstash answered ${status}` : 'no answer';
}

type Fuse = { until: number; why: string; down: boolean; fails: number };
const fuses = new Map<string, Fuse>();

export type QuietOptions = Readonly<{
  /** The fuse's name: one per database, shared by every transport of it in this instance. */
  name?: string;
  now?: () => number;
  /** Where the fuse says it tripped and that Redis is back: one line each (`console.warn` unless said). */
  log?: (line: string) => void;
}>;

const fuseOf = (name: string): Fuse => {
  let fuse = fuses.get(name);
  if (!fuse) fuses.set(name, (fuse = { until: 0, why: '', down: false, fails: 0 }));
  return fuse;
};

/** A transport behind the fuse named `name`: while it is open, every call fails at once with `RedisDownError`. */
export function quietRedis(call: RedisCall, options: QuietOptions = {}): RedisCall {
  const name = options.name ?? 'redis';
  const now = options.now ?? Date.now;
  const log = options.log ?? ((line: string) => console.warn(line));
  return async (command) => {
    const fuse = fuseOf(name);
    const at = now();
    if (fuse.until > at) throw new RedisDownError(fuse.why, fuse.until - at);
    try {
      const reply = await call(command);
      /* Answered: the fuse closes, even for an answer to a call sent before it tripped. */
      fuse.fails = 0;
      fuse.until = 0;
      if (fuse.down) {
        fuse.down = false;
        fuse.why = '';
        log(JSON.stringify({ redis: 'back' }));
      }
      return reply;
    } catch (error) {
      const outage = outageOf(error);
      if (!outage) throw error;
      /* One slow answer is not an outage: it fails its own call, and the fuse trips only at the `downAfter`-th in a row —
       at once again while it is already down. */
      if (outage === 'down' && !fuse.down && !(error instanceof RedisDownError) && ++fuse.fails < FUSE.downAfter) throw error;
      fuse.fails = 0;
      const why = whyOf(outage, error);
      const coolMs = outage === 'spent' ? FUSE.spentCoolMs : FUSE.coolMs;
      /* Said once while it stays down for the same reason: a fuse that trips again after its wait says nothing new. */
      if (!fuse.down || fuse.why !== why) log(JSON.stringify({ redis: 'down', why, quietFor: `${Math.round(coolMs / 1000)}s` }));
      fuse.down = true;
      fuse.why = why;
      fuse.until = now() + coolMs;
      throw new RedisDownError(why, coolMs);
    }
  };
}

/** Why Redis is down for this instance now, or null — it is asked as usual (and may still fail). */
export function redisDown(name = 'redis', now: number = Date.now()): string | null {
  const fuse = fuses.get(name);
  return fuse && fuse.until > now ? fuse.why : null;
}

/** The fuses forgotten — for the tests, which trip them on purpose. */
export function resetFuses(): void {
  fuses.clear();
}

/** The project's database as every store names it: the Vercel integration's variables, or Upstash's own. */
export function redisUrlOf(env: Env): Readonly<{ url: string; token: string }> | null {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  return url && token ? { url, token } : null;
}

/** The fuse's name for a database: its host — nothing secret, one fuse for every store of it. */
export function fuseNameOf(url: string): string {
  try {
    return `redis:${new URL(url).host}`;
  } catch {
    return 'redis';
  }
}

/** The project's Redis behind its fuse, or null when the deployment has none (or its URL is not https). */
export function projectRedisOf(env: Env, fetchImpl: typeof fetch = fetch, timeoutMs?: number): RedisCall | null {
  const where = redisUrlOf(env);
  if (!where) return null;
  try {
    return quietRedis(upstashTransport(where.url, where.token, fetchImpl, timeoutMs), { name: fuseNameOf(where.url) });
  } catch {
    return null;
  }
}

/**
 * Why the project's Redis is down for this instance now — a cron asks before it starts — or null. Either name of its
 * address counts: the admin's stores read Upstash's own first, the REST the integration's.
 */
export function projectRedisDown(env: Env, now: number = Date.now()): string | null {
  for (const url of [env.KV_REST_API_URL, env.UPSTASH_REDIS_REST_URL]) {
    const why = url?.trim() ? redisDown(fuseNameOf(url.trim()), now) : null;
    if (why) return why;
  }
  return null;
}
