/**
 * The public REST's answers kept on the server: the same question within its few seconds is answered once from
 * Hyperliquid and then from here — by this instance from its memory, by the others from the project's Upstash Redis — so
 * a thousand callers asking for BTC's book cost Hyperliquid one read. Only successful answers are kept, each for its
 * route's time (`routes.ts`, `ttlMs`): a market list a quarter of a minute, a book two seconds. Nothing about a caller is
 * kept: the key is the route and its arguments.
 *
 * Only what is kept `SHARED_FROM_MS` or longer goes to Redis: a book or trades kept two seconds would cost a
 * `GET` and a `SET` of the plan's commands for each miss, to spare another instance a read of weight 2 it is unlikely
 * to ask within those two seconds — they stay in this instance's memory. The market lists and the longer answers, which
 * spare Hyperliquid real weight, are shared as before.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';

export type AnswerCache = Readonly<{
  /** `ttlMs` — how long the answer under this key is kept when it is (the route's or the read's own): a short one is never asked of Redis. */
  get(key: string, now: number, ttlMs?: number): Promise<string | null>;
  /**
   * Kept `ttlMs` from `givenAt` — when the answer was given (now, unless it is older): it leaves as much sooner as it is
   * older, and is not kept at all past its time. Whether it is shared goes by `ttlMs` itself, not by what is left of it:
   * a list a moment old is shared as one just read.
   */
  set(key: string, body: string, ttlMs: number, now: number, givenAt?: number): Promise<void>;
}>;

/** Answers this instance keeps at most; past it, the oldest go first. */
export const MAX_ANSWERS = 500;
/** An answer larger than this is not kept in Redis (Upstash's request limit is 1 MB): this instance keeps it alone. */
export const MAX_SHARED_BYTES = 512_000;
/** An answer kept less than this stays in this instance's memory: not worth two commands of Redis for each miss. */
export const SHARED_FROM_MS = 10_000;

export function memoryCache(max = MAX_ANSWERS): AnswerCache {
  const kept = new Map<string, { until: number; body: string }>();
  return {
    async get(key, now) {
      const hit = kept.get(key);
      if (!hit) return null;
      if (hit.until <= now) {
        kept.delete(key);
        return null;
      }
      return hit.body;
    },
    async set(key, body, ttlMs, now, givenAt = now) {
      kept.delete(key);
      const until = givenAt + ttlMs;
      if (until <= now) return;
      kept.set(key, { until, body });
      while (kept.size > max) kept.delete(kept.keys().next().value!);
    },
  };
}

/**
 * This instance's memory first, then Redis for every instance — for what is kept `sharedFromMs` or longer; a Redis that
 * fails is a miss, never a failed answer.
 */
export function sharedCache(call: RedisCall, prefix: string, local: AnswerCache = memoryCache(), sharedFromMs: number = SHARED_FROM_MS): AnswerCache {
  return {
    async get(key, now, ttlMs) {
      const mine = await local.get(key, now);
      if (mine !== null) return mine;
      if (ttlMs !== undefined && ttlMs < sharedFromMs) return null;
      const reply = await call(['GET', `${prefix}${key}`]).catch(() => null);
      if (typeof reply !== 'string') return null;
      /* `ttl|body`: the instance that reads it keeps it no longer than it has left. */
      const bar = reply.indexOf('|');
      const until = Number(reply.slice(0, bar));
      if (bar < 0 || !Number.isFinite(until) || until <= now) return null;
      const body = reply.slice(bar + 1);
      await local.set(key, body, until - now, now);
      return body;
    },
    async set(key, body, ttlMs, now, givenAt = now) {
      await local.set(key, body, ttlMs, now, givenAt);
      const until = givenAt + ttlMs;
      if (body.length > MAX_SHARED_BYTES || ttlMs < sharedFromMs || until <= now) return;
      await call(['SET', `${prefix}${key}`, `${until}|${body}`, 'PX', until - now]).catch(() => null);
    },
  };
}
