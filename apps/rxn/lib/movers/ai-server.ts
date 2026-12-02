/**
 * Runtime wiring for `/api/movers/ai-brief` and `/api/movers/ai-coin`:
 * - Requires both `NEXT_PUBLIC_RXN_AI === 'on'` AND `RXN_AI` enabled (`aiOffered`) AND `screenerOn()`.
 * - Uses Upstash Redis (`KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL`) under prefix `rxn:movers:` for shared
 *   response caching and cross-instance rate-limiting on Vercel; falls back to memory cache/window locally.
 *
 * Server only. Relative imports only.
 */

import { createHash, randomBytes } from 'node:crypto';
import { aiOn } from '../ai/config.ts';
import { screenerOn } from './flag.ts';
import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { analystModelOf } from './ai-model.ts';
import {
  memoryMoversAiCache,
  memoryRateWindow,
  MOVERS_AI_EVERYONE,
  type MoversAiCache,
  type MoversAiDeps,
  type RateWindow,
} from './ai-serve.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const MOVERS_AI_PREFIX = 'rxn:movers:';

const MOVERS_WINDOW_SCRIPT = `-- rxn:movers:window
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local cost = tonumber(ARGV[4])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local list = redis.call('ZRANGE', KEYS[1], 0, -1, 'WITHSCORES')
local used = 0
for i = 1, #list, 2 do
  used = used + (tonumber(string.match(list[i], '^(%d+):')) or 0)
end
if used + cost > limit then
  local freed = used
  local at = now
  for i = 1, #list, 2 do
    freed = freed - (tonumber(string.match(list[i], '^(%d+):')) or 0)
    at = tonumber(list[i + 1]) + window
    if freed + cost <= limit then break end
  end
  return {0, math.max(1, at - now)}
end
if cost > 0 then
  redis.call('ZADD', KEYS[1], now, cost .. ':' .. ARGV[5])
  redis.call('PEXPIRE', KEYS[1], window)
end
return {1, 0}
`;

function redisRateWindow(call: RedisCall, prefix: string): RateWindow {
  const full = (k: string) => `${prefix}rl:${k}`;
  return {
    async take(key, cost, limit, windowMs, now) {
      const id = cost > 0 ? randomBytes(6).toString('hex') : '';
      const raw = (await call(['EVAL', MOVERS_WINDOW_SCRIPT, 1, full(key), now, windowMs, limit, cost, id])) as [number, number];
      const ok = Number(raw?.[0]) === 1;
      const waitMs = Math.max(0, Number(raw?.[1]) || 0);
      return { ok, waitMs, ...(ok && id ? { id: `${cost}:${id}` } : {}) };
    },
    async give(key, id) {
      await call(['ZREM', full(key), id]);
    },
  };
}

function redisOf(env: Env): RedisCall | null {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token, fetch, 2_000);
  } catch {
    return null;
  }
}

function redisCacheOf(call: RedisCall, prefix: string): MoversAiCache {
  const key = (k: string) => `${prefix}cache:${k}`;
  return {
    async get(k) {
      const val = await call(['GET', key(k)]);
      return typeof val === 'string' ? val : null;
    },
    async set(k, value, ttlSec) {
      await call(['SET', key(k), value, 'EX', Math.max(30, Math.round(ttlSec))]);
    },
  };
}

function ipOf(request: Request, onVercel: boolean): string {
  return ((onVercel ? request.headers.get('x-real-ip')?.trim() : '') || 'here').toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
}

function v6Net(ip: string, groups: number): string | null {
  if (!ip.includes(':') || /^::ffff:\d+\.\d+\.\d+\.\d+$/.test(ip)) return null;
  const [head = '', tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, groups).map((g) => g.padStart(4, '0')).join(':');
}

const hashed = (salt: string, scope: string, value: string) =>
  createHash('sha256').update(`${salt}|rxn:movers${scope}|${value}`).digest('hex').slice(0, 32);

const EVERYONE = new Set<string>(Object.values(MOVERS_AI_EVERYONE));

function limitsWindowOf(call: RedisCall, env: Env): RateWindow {
  const own = redisRateWindow(call, env.VERCEL_ENV === 'production' ? MOVERS_AI_PREFIX : `${MOVERS_AI_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
  const everyone = redisRateWindow(call, MOVERS_AI_PREFIX);
  const of = (key: string) => (EVERYONE.has(key) ? everyone : own);
  return {
    take: (key, cost, limit, windowMs, now) => of(key).take(key, cost, limit, windowMs, now),
    give: (key, id) => of(key).give(key, id),
  };
}

let cachedDeps: MoversAiDeps | null = null;

export function moversAiDepsOf(env: Env = process.env): MoversAiDeps {
  if (env === process.env && cachedDeps) return cachedDeps;
  // Literal `process.env.NEXT_PUBLIC_*` allows Next.js build-time inlining while keeping custom `env` testable.
  const buildOn =
    env === process.env
      ? process.env.NEXT_PUBLIC_RXN_SCREENER_AI === 'on' || process.env.NEXT_PUBLIC_RXN_AI === 'on'
      : env.NEXT_PUBLIC_RXN_SCREENER_AI === 'on' || env.NEXT_PUBLIC_RXN_AI === 'on';
  const runtimeOn = aiOn(env.RXN_SCREENER_AI) || aiOn(env.RXN_AI);
  const on = screenerOn(env) && buildOn && runtimeOn;
  const onVercel = Boolean(env.VERCEL?.trim());
  const salt = env.RXN_AI_SECRET?.trim() || env.CRON_SECRET?.trim() || 'rxn-movers-local';
  const redis = redisOf(env);
  const localWin = memoryRateWindow();
  const localCache = memoryMoversAiCache();

  const sharedWin = redis ? limitsWindowOf(redis, env) : null;
  const ready = onVercel ? sharedWin !== null : true;
  const window: RateWindow = onVercel
    ? sharedWin ?? localWin
    : sharedWin
      ? {
          take: (k, c, l, w, n) => sharedWin.take(k, c, l, w, n).catch(() => localWin.take(k, c, l, w, n)),
          give: async (k, id) => {
            await sharedWin.give(k, id).catch(() => undefined);
            await localWin.give(k, id);
          },
        }
      : localWin;

  const cachePrefix = env.VERCEL_ENV === 'production' ? MOVERS_AI_PREFIX : `${MOVERS_AI_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`;
  const cache: MoversAiCache = redis
    ? {
        get: (k, now) => redisCacheOf(redis, cachePrefix).get(k, now).catch(() => localCache.get(k, now)),
        set: async (k, v, ttl, now) => {
          await localCache.set(k, v, ttl, now);
          await redisCacheOf(redis, cachePrefix).set(k, v, ttl, now).catch(() => undefined);
        },
      }
    : localCache;

  const deps: MoversAiDeps = {
    on,
    onVercel,
    ready,
    model: on ? analystModelOf(env) : null,
    window,
    cache,
    callerOf: (request) => {
      const ip = ipOf(request, onVercel);
      return hashed(salt, '', v6Net(ip, 4) ?? ip);
    },
    netOf: (request) => {
      if (!onVercel) return null;
      const ip = ipOf(request, onVercel);
      const v4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/.exec(ip);
      const net = v4 ? `${Number(v4[1])}.${Number(v4[2])}.${Number(v4[3])}.0/24` : v6Net(ip, 3);
      return net ? hashed(salt, ':net', net) : null;
    },
    now: Date.now,
  };

  if (env === process.env) cachedDeps = deps;
  return deps;
}
