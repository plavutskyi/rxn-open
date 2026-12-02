/**
 * The overlays' part of Hyperliquid's weight: what every stream overlay of the deployment reads with — all its
 * links on all its instances together — and how a link learns its share of it (`live.ts` paces itself by that share).
 *
 * - **A window of their own, ahead of the deployment's.** Each take of the overlays' reads counts in two windows at once,
 *   in one script of the project's Redis (`PART_SCRIPT`): the overlays' own — `STREAM_LIMITS.weightPerMinute` a rolling
 *   minute, under `stream:hl-weight` — and the deployment's one budget (`hl-weight`, `lib/v1/budget.ts`,
 *   `V1_LIMITS.weightPerMinute`), the window the public REST, the replays, push and the hosted MCP server spend from.
 *   Refused by either, nothing is counted in either. So the overlays never spend more than their part of the minute,
 *   whatever else is idle — the rest of the deployment always has the other half against them — and a read that was not
 *   made costs no one anything. One command a take, never two.
 * - **The links that read.** The same script keeps which links took in the last `STREAM_LIMITS.liveMs` (a hash of the
 *   link's id and of the instance that reads it: one link read by two instances costs twice) and answers how many there
 *   are. A link's share is the part over that count (`shareOf`): two links at full pace fit, more read slower, and none
 *   takes another's room.
 * - **Redis failing or absent** (`lib/redis/quiet.ts`): this instance's overlays count alone in its own memory,
 *   `STREAM_LIMITS.localWeightPerMinute` a minute (instances counting alone could otherwise together pass the part) —
 *   counted with what they spent while Redis still answered, so a Redis that fails mid-minute starts no fresh minute.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { V1_LIMITS } from '../v1/limits.ts';
import type { Window } from '../v1/window.ts';

export const STREAM_LIMITS = {
  /** Every overlay of the deployment, all instances together, a rolling minute: half of the deployment's 600. */
  weightPerMinute: 300,
  /** This instance's overlays alone while the part cannot be counted in Redis, or on a deployment with none. */
  localWeightPerMinute: 150,
  /** A link counts as reading this long after its last take. */
  liveMs: 60_000,
} as const;

const MINUTE = 60_000;
const PART_KEY = 'stream:hl-weight';
const LIVE_KEY = 'stream:live';
/** The deployment's one budget (`lib/v1/budget.ts`): the same key under the same prefix. */
const SHARED_KEY = 'hl-weight';

/** What a take answers: counted or not, when it would fit, how many links read now, and the part those links share. */
export type StreamTaken = Readonly<{ ok: boolean; waitMs: number; live: number; limit: number }>;

export type StreamWeight = Readonly<{
  /** One ask's reads of `link` taken from both windows at once, or refused by either; `after` — weight already spent: counted, never refused. */
  take(link: string, weight: number, after?: boolean): Promise<StreamTaken>;
}>;

/** A link's share of the part: the part over the links that read now, the link itself among them. */
export const shareOf = (live: number, limit: number = STREAM_LIMITS.weightPerMinute): number => Math.floor(limit / Math.max(1, live));

/**
 * KEYS: the overlays' window, the deployment's window, the links that read · ARGV: now, window ms, the part's limit, the
 * deployment's limit, cost, a unique id, force (1/0), the link's member, live ms. A member is `cost:id`, as in the
 * deployment's own window script (`lib/v1/window.ts`), so both count it alike. Returns { counted 1/0, ms until it fits,
 * links that read }.
 */
export const PART_SCRIPT = `-- rxn:stream:part
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local cost = tonumber(ARGV[5])
local function used(key)
  redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
  local list = redis.call('ZRANGE', key, 0, -1, 'WITHSCORES')
  local sum = 0
  for i = 1, #list, 2 do sum = sum + (tonumber(string.match(list[i], '^(%d+):')) or 0) end
  return sum, list
end
local function wait(list, sum, limit)
  local freed = sum
  local at = now
  for i = 1, #list, 2 do
    freed = freed - (tonumber(string.match(list[i], '^(%d+):')) or 0)
    at = tonumber(list[i + 1]) + window
    if freed + cost <= limit then break end
  end
  return math.max(1, at - now)
end
local liveMs = tonumber(ARGV[9])
redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', now - liveMs)
redis.call('ZADD', KEYS[3], now, ARGV[8])
redis.call('PEXPIRE', KEYS[3], liveMs)
local live = redis.call('ZCARD', KEYS[3])
local part, partList = used(KEYS[1])
local shared, sharedList = used(KEYS[2])
if ARGV[7] ~= '1' then
  if part + cost > tonumber(ARGV[3]) then return {0, wait(partList, part, tonumber(ARGV[3])), live} end
  if shared + cost > tonumber(ARGV[4]) then return {0, wait(sharedList, shared, tonumber(ARGV[4])), live} end
end
if cost > 0 then
  local member = cost .. ':' .. ARGV[6]
  redis.call('ZADD', KEYS[1], now, member)
  redis.call('PEXPIRE', KEYS[1], window)
  redis.call('ZADD', KEYS[2], now, member)
  redis.call('PEXPIRE', KEYS[2], window)
end
return {1, 0, live}`;

type Ask = Readonly<{ member: string; cost: number; force: boolean; now: number }>;
type Answer = Readonly<{ ok: boolean; waitMs: number; live: number }>;

/** Where the two windows and the links are counted: the project's Redis (`PART_SCRIPT`), or one instance's memory. */
export type PartCounter = Readonly<{ take(ask: Ask): Promise<Answer>; limit: number }>;

const unique = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/** The two windows and the links in the project's Redis, every key under `prefix` — the public REST's (`lib/v1/server.ts` `v1PrefixOf`). */
export function redisPart(call: RedisCall, prefix: string, limit: number = STREAM_LIMITS.weightPerMinute, sharedLimit: number = V1_LIMITS.weightPerMinute): PartCounter {
  return {
    limit,
    async take({ member, cost, force, now }) {
      const reply = await call(['EVAL', PART_SCRIPT, 3, `${prefix}${PART_KEY}`, `${prefix}${SHARED_KEY}`, `${prefix}${LIVE_KEY}`, Math.floor(now), MINUTE, limit, sharedLimit, cost, unique(), force ? 1 : 0, member, STREAM_LIMITS.liveMs]);
      const [ok, wait, live] = Array.isArray(reply) ? reply.map(Number) : [];
      if (![ok, wait, live].every(Number.isFinite)) throw new Error('redis: the overlays’ part answered nothing it should');
      return { ok: ok === 1, waitMs: ok === 1 ? 0 : Math.max(1, wait!), live: Math.max(1, live!) };
    },
  };
}

/**
 * The same two windows and links in one instance's memory: the fallback, and the tests' twin of `PART_SCRIPT`. `shared`
 * — the deployment's window to count in (`lib/v1/window.ts`, key `hl-weight`), so a test's REST and its overlays spend
 * from one minute; none — a minute of its own.
 */
export function memoryPart(limit: number = STREAM_LIMITS.localWeightPerMinute, sharedLimit: number = limit, shared: Window | null = null): PartCounter {
  const part: { at: number; cost: number }[] = [];
  const own: { at: number; cost: number }[] = [];
  const live = new Map<string, number>();
  const trim = (list: { at: number; cost: number }[], now: number) => {
    while (list.length > 0 && list[0]!.at <= now - MINUTE) list.shift();
    return list.reduce((sum, e) => sum + e.cost, 0);
  };
  const wait = (list: { at: number; cost: number }[], used: number, cost: number, cap: number, now: number) => {
    let freed = used;
    let at = now;
    for (const e of list) {
      freed -= e.cost;
      at = e.at + MINUTE;
      if (freed + cost <= cap) break;
    }
    return Math.max(1, at - now);
  };
  return {
    limit,
    async take({ member, cost, force, now }) {
      for (const [m, at] of live) if (at <= now - STREAM_LIMITS.liveMs) live.delete(m);
      live.set(member, now);
      const used = trim(part, now);
      if (!force && used + cost > limit) return { ok: false, waitMs: wait(part, used, cost, limit, now), live: live.size };
      // Counted in the part before the deployment's window is asked, and taken back if it refuses: no other take sees room that is not there.
      const entry = { at: now, cost };
      if (cost > 0) part.push(entry);
      const back = () => {
        const at = part.indexOf(entry);
        if (at >= 0) part.splice(at, 1);
      };
      if (shared) {
        const taken = await shared.take(SHARED_KEY, cost, sharedLimit, MINUTE, now, force);
        if (!taken.ok) {
          back();
          return { ok: false, waitMs: Math.max(1, taken.waitMs), live: live.size };
        }
      } else {
        const sharedUsed = trim(own, now);
        if (!force && sharedUsed + cost > sharedLimit) {
          back();
          return { ok: false, waitMs: wait(own, sharedUsed, cost, sharedLimit, now), live: live.size };
        }
        if (cost > 0) own.push({ at: now, cost });
      }
      return { ok: true, waitMs: 0, live: live.size };
    },
  };
}

export type WeightOptions = Readonly<{
  /** The project's Redis, or none: this instance's memory alone. */
  primary: PartCounter | null;
  /** This instance's own count while the primary fails (and on a deployment with no Redis, the only one). */
  fallback?: PartCounter;
  now?: () => number;
  /** What names this instance among the readers of a link; random by default. */
  instance?: string;
}>;

/** A link's member in the count of links that read: its id and this instance, hashed — the id itself is not kept twice. */
const memberOf = (link: string, instance: string) => createHash('sha256').update(`rxn-stream-live|${link}|${instance}`, 'utf8').digest('hex').slice(0, 24);

/**
 * The overlays' weight: each take in the primary count (the project's Redis), and in this instance's memory too, so a
 * Redis that fails the next moment starts no fresh minute here; while the primary fails, in this instance's memory alone.
 * A take never throws: refused, it says when it would fit.
 */
export function streamWeightOf(options: WeightOptions): StreamWeight {
  const fallback = options.fallback ?? memoryPart();
  const now = options.now ?? Date.now;
  const instance = options.instance ?? unique();
  return {
    async take(link, weight, after = false) {
      const ask: Ask = { member: memberOf(link, instance), cost: Math.max(0, Math.round(weight)), force: after, now: now() };
      if (options.primary) {
        try {
          const taken = await options.primary.take(ask);
          // Spent through Redis: this instance's own count knows it too.
          if (taken.ok) await fallback.take({ ...ask, force: true });
          return { ...taken, limit: options.primary.limit };
        } catch {
          /* Redis does not answer: this instance's own, smaller part decides — counted with what it spent before. */
        }
      }
      return { ...(await fallback.take(ask)), limit: fallback.limit };
    },
  };
}
