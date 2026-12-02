/**
 * A rolling window of weight for the public REST: at most `limit` of it under one key in any `windowMs`. Two
 * uses, one rule:
 *
 * - **A caller's requests** (`serve.ts`): one each, by the caller's address — past the limit, 429 with when to ask again.
 * - **Hyperliquid's weight** (`budget.ts`): each read's weight in one budget every instance of rxn.gg's server shares —
 *   past it, the read is refused (`lib/reads/hl.ts`, `WeightSpentError`), never queued.
 *
 * In memory for one instance (a person's machine, the tests), or in the project's Upstash Redis for all of them: a
 * sorted set per key, scored by time, each member `cost:id`, trimmed and counted in one script, so two instances never
 * both take the last of the window. The answer says what is left and when the oldest weight leaves the window — the
 * caller's `RateLimit-*` headers. Nothing but counters for a minute is kept, under a hash of the caller's address.
 * A counted take can be given back (`give`): weight reserved for a read that was then not made.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';

export type Taken = Readonly<{
  /** Counted; false — over the limit, nothing counted. */
  ok: boolean;
  /** Weight in the window now, this take included when counted. */
  used: number;
  /** When `ok` is false: milliseconds until enough weight leaves the window for this take to fit. */
  waitMs: number;
  /** Milliseconds until the oldest weight in the window leaves it (the whole window when it is empty). */
  resetMs: number;
  /** What was counted, to give it back (`give`); none when nothing was counted. */
  id?: string;
  /**
   * In Redis: how many instances took under this key within the window, the one asking included — each member carries
   * its instance's tag (`redisWindow`). What one instance keeps to while the window cannot be read (`budget.ts`).
   */
  peers?: number;
}>;

export type Window = Readonly<{
  /** Takes `cost` under `key` against `limit` in `windowMs`; `force` — counts it even past the limit (weight already spent); 0 — only looks. */
  take(key: string, cost: number, limit: number, windowMs: number, now: number, force?: boolean): Promise<Taken>;
  /** Gives back one counted take (its `id`): weight reserved for a read that was then not made. Unknown — nothing. */
  give(key: string, id: string): Promise<void>;
}>;

/** At most this many keys in memory; past it, keys whose window is empty go first. */
export const MAX_KEYS = 20_000;

export function memoryWindow(): Window {
  const seen = new Map<string, { at: number; cost: number; id: string }[]>();
  let next = 0;
  return {
    async take(key, cost, limit, windowMs, now, force = false) {
      const from = now - windowMs;
      if (!seen.has(key) && seen.size >= MAX_KEYS) for (const [k, list] of seen) if (list.length === 0 || list[list.length - 1]!.at <= from) seen.delete(k);
      const list = seen.get(key) ?? [];
      seen.set(key, list);
      while (list.length > 0 && list[0]!.at <= from) list.shift();
      const used = list.reduce((sum, e) => sum + e.cost, 0);
      if (!force && used + cost > limit) {
        let freed = used;
        let at = now;
        for (const e of list) {
          freed -= e.cost;
          at = e.at + windowMs;
          if (freed + cost <= limit) break;
        }
        return { ok: false, used, waitMs: Math.max(1, at - now), resetMs: list.length > 0 ? Math.max(1, list[0]!.at + windowMs - now) : windowMs };
      }
      /* A take of 0 only looks: nothing is kept for it. */
      const id = cost > 0 ? `m${++next}` : undefined;
      if (id) list.push({ at: now, cost, id });
      return { ok: true, used: used + cost, waitMs: 0, resetMs: list.length > 0 ? Math.max(1, list[0]!.at + windowMs - now) : windowMs, ...(id ? { id } : {}) };
    },
    async give(key, id) {
      const list = seen.get(key);
      const at = list?.findIndex((e) => e.id === id) ?? -1;
      if (at >= 0) list!.splice(at, 1);
    },
  };
}

/**
 * KEYS: the window · ARGV: now, window ms, limit, cost, a unique id, force (1/0). A cost of 0 only looks.
 * Returns { counted 1/0, used, ms until it fits, ms until the oldest leaves, instances }: the id is `<tag>.<random>`,
 * and instances are the tags among the members, the asker's included — counted in the same pass as the weight, so no
 * command more. A member with no tag (the overlays' part writes its own) is weight, never an instance.
 */
export const WINDOW_SCRIPT = `-- rxn:v1:window
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local cost = tonumber(ARGV[4])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local list = redis.call('ZRANGE', KEYS[1], 0, -1, 'WITHSCORES')
local used = 0
local tags = {}
local peers = 0
local function seen(tag)
  if tag and not tags[tag] then
    tags[tag] = true
    peers = peers + 1
  end
end
for i = 1, #list, 2 do
  used = used + (tonumber(string.match(list[i], '^(%d+):')) or 0)
  seen(string.match(list[i], '^%d+:(%w+)%.'))
end
if cost > 0 then seen(string.match(ARGV[5], '^(%w+)%.')) end
local oldest = now
if #list > 0 then oldest = tonumber(list[2]) end
if ARGV[6] ~= '1' and used + cost > limit then
  local freed = used
  local at = now
  for i = 1, #list, 2 do
    freed = freed - (tonumber(string.match(list[i], '^(%d+):')) or 0)
    at = tonumber(list[i + 1]) + window
    if freed + cost <= limit then break end
  end
  return {0, used, at - now, oldest + window - now, peers}
end
if cost > 0 then
  redis.call('ZADD', KEYS[1], now, cost .. ':' .. ARGV[5])
  redis.call('PEXPIRE', KEYS[1], window)
end
if #list == 0 then return {1, used + cost, 0, window, peers} end
return {1, used + cost, 0, oldest + window - now, peers}`;

const unique = (bytes = 8) => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

/** This instance's tag in a window: one for the life of the process. */
const INSTANCE = unique(4);

/**
 * The window in Redis, every key under `prefix` (`rxn:v1:` on production, a deployment's own elsewhere); `tag` — the
 * instance's own in each member it writes (letters and digits; a test gives each instance its own).
 */
export function redisWindow(call: RedisCall, prefix: string, tag: string = INSTANCE): Window {
  return {
    async take(key, cost, limit, windowMs, now, force = false) {
      const member = `${tag}.${unique()}`;
      const reply = await call(['EVAL', WINDOW_SCRIPT, 1, `${prefix}${key}`, Math.floor(now), windowMs, limit, cost, member, force ? 1 : 0]);
      const [ok, used, wait, reset, peers] = Array.isArray(reply) ? reply.map(Number) : [];
      if (![ok, used, wait, reset].every(Number.isFinite)) throw new Error('redis: the window answered nothing it should');
      return { ok: ok === 1, used: used!, waitMs: Math.max(ok === 1 ? 0 : 1, wait!), resetMs: Math.max(1, reset!), ...(ok === 1 && cost > 0 ? { id: `${cost}:${member}` } : {}), ...(Number.isFinite(peers) && peers! >= 1 ? { peers: peers! } : {}) };
    },
    async give(key, id) {
      await call(['ZREM', `${prefix}${key}`, id]);
    },
  };
}

/** A window in Redis that, when Redis fails, counts in this instance's memory instead (`server.ts`). */
export function fallbackWindow(primary: Window, local: Window): Window {
  return {
    take: (key, cost, limit, windowMs, now, force) => primary.take(key, cost, limit, windowMs, now, force).catch(() => local.take(key, cost, limit, windowMs, now, force)),
    /* Where the take was counted is not known here: given back in both; an id one of them never had changes nothing. */
    give: async (key, id) => {
      await primary.give(key, id).catch(() => undefined);
      await local.give(key, id);
    },
  };
}
