/**
 * Runtime wiring for `/api/predictions/ai-brief` and `/api/predictions/ai-event`:
 * - Requires `NEXT_PUBLIC_RXN_PREDICT_AI === 'on'` AND `RXN_PREDICT_AI` enabled (`predictAiOffered`).
 * - Uses Upstash Redis (`KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL`) under prefix `rxn:predict-ai:` for shared
 *   response caching and cross-instance rate-limiting on Vercel; falls back to memory cache/window locally.
 *
 * Server only. Relative imports only.
 */

import { createHash, randomBytes } from 'node:crypto';
import { upstashTransport, type RedisCall } from '../../vendor/rxn-bot/src/redis-store.ts';
import { predictAiModelOf } from './model.ts';
import {
  memoryPredictAiCache,
  memoryRateWindow,
  PREDICT_AI_EVERYONE,
  type PredictAiCache,
  type PredictAiDeps,
  type RateWindow,
} from './serve.ts';
import { predictAiOffered } from './switch.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const PREDICT_AI_PREFIX = 'rxn:predict-ai:';

const WINDOW_SCRIPT = `-- rxn:predict-ai:window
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
      const raw = (await call(['EVAL', WINDOW_SCRIPT, 1, full(key), now, windowMs, limit, cost, id])) as [number, number];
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

function redisCacheOf(call: RedisCall, prefix: string): PredictAiCache {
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
  createHash('sha256').update(`${salt}|rxn:predict-ai${scope}|${value}`).digest('hex').slice(0, 32);

const EVERYONE = new Set<string>(Object.values(PREDICT_AI_EVERYONE));

function limitsWindowOf(call: RedisCall, env: Env): RateWindow {
  const own = redisRateWindow(call, env.VERCEL_ENV === 'production' ? PREDICT_AI_PREFIX : `${PREDICT_AI_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
  const everyone = redisRateWindow(call, PREDICT_AI_PREFIX);
  const of = (key: string) => (EVERYONE.has(key) ? everyone : own);
  return {
    take: (key, cost, limit, windowMs, now) => of(key).take(key, cost, limit, windowMs, now),
    give: (key, id) => of(key).give(key, id),
  };
}

const localWindow = memoryRateWindow();
const localCache = memoryPredictAiCache();
const fallbackSalt = randomBytes(16).toString('hex');

let cachedKey: string | null = null;
let cachedDeps: PredictAiDeps | null = null;

export function predictAiDeps(env: Env = process.env): PredictAiDeps {
  // Literal `process.env.NEXT_PUBLIC_*` allows Next.js build-time inlining while keeping custom `env` testable.
  const buildFlag = env === process.env ? process.env.NEXT_PUBLIC_RXN_PREDICT_AI : env.NEXT_PUBLIC_RXN_PREDICT_AI;
  const on = predictAiOffered(buildFlag, env);
  const onVercel = Boolean(env.VERCEL?.trim());
  const key = [
    on ? '1' : '0',
    onVercel ? '1' : '0',
    env.VERCEL_ENV ?? '',
    env.RXN_AI_MODEL ?? '',
    env.RXN_AI_LOCAL ?? '',
    env.RXN_AI_QUICK_MODEL ?? '',
    env.ANTHROPIC_API_KEY ? 'k' : '',
    env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL ?? '',
  ].join('|');
  if (env === process.env && cachedDeps && cachedKey === key) return cachedDeps;

  const redis = redisOf(env);
  const model = on ? predictAiModelOf(env) : null;
  const ready = Boolean(on && model && (!onVercel || redis !== null));
  const salt = env.RXN_AI_SALT?.trim() || env.KV_REST_API_TOKEN?.trim() || fallbackSalt;
  const cachePrefix = env.VERCEL_ENV === 'production' ? PREDICT_AI_PREFIX : `${PREDICT_AI_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`;
  const sharedCache = redis ? redisCacheOf(redis, cachePrefix) : null;
  const sharedWindow = redis ? limitsWindowOf(redis, env) : null;

  const cache: PredictAiCache = sharedCache
    ? {
        get: (k, now) => sharedCache.get(k, now).catch(() => localCache.get(k, now)),
        set: async (k, value, ttlSec, now) => {
          await localCache.set(k, value, ttlSec, now);
          await sharedCache.set(k, value, ttlSec, now).catch(() => undefined);
        },
      }
    : localCache;

  const window: RateWindow = onVercel
    ? sharedWindow ?? localWindow
    : sharedWindow
      ? {
          take: (k, c, l, w, n) => sharedWindow.take(k, c, l, w, n).catch(() => localWindow.take(k, c, l, w, n)),
          give: async (k, id) => {
            await sharedWindow.give(k, id).catch(() => undefined);
            await localWindow.give(k, id);
          },
        }
      : localWindow;

  const deps: PredictAiDeps = {
    on,
    onVercel,
    ready,
    model,
    window,
    cache,
    callerOf(request) {
      const ip = ipOf(request, onVercel);
      return hashed(salt, 'c', v6Net(ip, 4) ?? ip);
    },
    netOf(request) {
      const ip = ipOf(request, onVercel);
      const v6 = v6Net(ip, 3);
      if (v6) return hashed(salt, 'n', v6);
      const v4 = /^(\d+\.\d+\.\d+)\.\d+$/.exec(ip);
      return hashed(salt, 'n', v4 ? `${v4[1]}.0/24` : ip);
    },
  };
  if (env === process.env) {
    cachedKey = key;
    cachedDeps = deps;
  }
  return deps;
}
