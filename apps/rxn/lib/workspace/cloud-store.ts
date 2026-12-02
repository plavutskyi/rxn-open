/**
 * Server-side storage for RXN Scalp Desk Cloud Sync (`rxn:desk:` in Upstash Redis):
 * - `key:<sha256>` -> wallet address (TTL `DESK_KEY_DAYS`);
 * - `state:<account>` -> sanitized JSON `DeskCloudState` (signal levels + global DOM defaults + saved layouts);
 * - `hit:<bucket>` -> sliding-window rate limits via `HIT_SCRIPT`.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { DESK_KEY_DAYS, EMPTY_DESK_CLOUD, parseDeskCloud, type DeskCloudState } from './cloud-wire.ts';

export const DESK_PREFIX = 'rxn:desk:';

export interface DeskCloudStore {
  owner(keyHash: string): Promise<string | null>;
  open(keyHash: string, account: string): Promise<void>;
  get(account: string): Promise<DeskCloudState>;
  put(account: string, state: DeskCloudState): Promise<void>;
  hit(name: string, limit: number, windowMs: number, now: number): Promise<boolean>;
}

const json = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export function redisDeskStore(call: RedisCall, prefix = DESK_PREFIX): DeskCloudStore {
  const key = (name: string) => `${prefix}${name}`;
  const rand = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  return {
    async owner(keyHash) {
      const raw = await call(['GET', key(`key:${keyHash}`)]);
      return typeof raw === 'string' && /^0x[0-9a-f]{40}$/.test(raw) ? raw : null;
    },
    async open(keyHash, account) {
      await call(['SET', key(`key:${keyHash}`), account, 'EX', DESK_KEY_DAYS * 86_400]);
    },
    async get(account) {
      const raw = await call(['GET', key(`state:${account}`)]);
      return (typeof raw === 'string' ? parseDeskCloud(json(raw)) : null) ?? EMPTY_DESK_CLOUD;
    },
    async put(account, state) {
      await call(['SET', key(`state:${account}`), JSON.stringify(state)]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, rand()])) === 1;
    },
  };
}

export function memoryDeskStore(): DeskCloudStore {
  const keys = new Map<string, string>();
  const states = new Map<string, string>();
  const hits = new Map<string, number[]>();
  return {
    async owner(keyHash) {
      return keys.get(keyHash) ?? null;
    },
    async open(keyHash, account) {
      keys.set(keyHash, account);
    },
    async get(account) {
      const raw = states.get(account);
      return (raw ? parseDeskCloud(json(raw)) : null) ?? EMPTY_DESK_CLOUD;
    },
    async put(account, state) {
      states.set(account, JSON.stringify(state));
    },
    async hit(name, limit, windowMs, now) {
      const kept = (hits.get(name) ?? []).filter((t) => now - t < windowMs);
      if (kept.length >= limit) {
        hits.set(name, kept);
        return false;
      }
      kept.push(now);
      hits.set(name, kept);
      return true;
    },
  };
}

let cachedMemory: DeskCloudStore | null = null;
let cachedRedis: { url: string; store: DeskCloudStore } | null = null;

/** Resolves the configured Desk Cloud store from env: Upstash Redis on production/preview, optional memory store in local dev. */
export function deskStoreOf(env: Readonly<Record<string, string | undefined>>): DeskCloudStore | null {
  const mode = env.RXN_DESK_STORE?.trim().toLowerCase();
  if (mode === 'off') return null;
  if (mode === 'memory' && env.VERCEL_ENV !== 'production') {
    cachedMemory ??= memoryDeskStore();
    return cachedMemory;
  }
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  const where = env.VERCEL_ENV === 'production' ? null : env.VERCEL_ENV?.trim() || 'local';
  const prefix = where ? `${DESK_PREFIX}${where}:` : DESK_PREFIX;
  if (cachedRedis?.url === `${url}|${prefix}`) return cachedRedis.store;
  try {
    const store = redisDeskStore(upstashTransport(url, token), prefix);
    cachedRedis = { url: `${url}|${prefix}`, store };
    return store;
  } catch {
    return null;
  }
}
