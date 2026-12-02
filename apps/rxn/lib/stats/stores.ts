/**
 * The overview's own store in the project's Upstash — the variables the admin and the bot read. Production
 * keeps `rxn:stats:`; a preview or a machine of one's own on the same database keeps apart under its own name, as the
 * partners' keys do. Kept apart from `load.ts` so the cron loads nothing more than it needs.
 *
 * Server only. Relative imports only.
 */

import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { redisStatsStore, STATS_PREFIX, type StatsStore } from './stats.ts';

type Env = Readonly<Record<string, string | undefined>>;

export function overviewRedisOf(env: Env): RedisCall | null {
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL)?.trim();
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token);
  } catch {
    return null;
  }
}

export const scoped = (prefix: string, env: Env): string => (env.VERCEL_ENV === 'production' ? prefix : `${prefix}${env.VERCEL_ENV?.trim() || 'local'}:`);

export function statsStoreOf(env: Env = process.env): StatsStore | null {
  const redis = overviewRedisOf(env);
  return redis ? redisStatsStore(redis, scoped(STATS_PREFIX, env)) : null;
}
