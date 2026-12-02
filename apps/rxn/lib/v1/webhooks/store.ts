/**
 * Where RXN's webhooks live: the subscriptions, what the minute's run has seen, and the deliveries waiting for
 * their time — in the project's Redis under `rxn:v1:wh:` (production; a deployment's own prefix elsewhere), or in memory
 * for the tests. A subscription is the address it is sent to, its events, its secret (RXN signs every delivery with it,
 * so it is kept as it is), the hash of the address that made it, its state and its days — nothing else about anyone.
 *
 * - **A queue per subscription**, at most `cap` waiting: one subscriber's flood of events or pings never fills the
 *   others' way out.
 * - **Taken round-robin:** the due deliveries are taken one subscription at a time, so each gets its turn.
 * - **Leased, not removed:** a taken delivery stays in its queue until it is done, due again after its lease — a run
 *   that dies half-way loses nothing; the next sends it again under the same id.
 * - **Every key named:** each Lua script touches only the keys it is given in `KEYS` — what Upstash, like a Redis
 *   cluster, may hold a script to (`webhooks.test.mjs` reads every script for it). The due subscriptions are read first, and
 *   their queues are passed to the lease.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../../vendor/rxn-bot/src/redis-store.ts';
import type { WatchEvent } from './events.ts';

export type SubscriptionStatus = 'pending' | 'active' | 'paused';

export type Subscription = Readonly<{
  id: string;
  url: string;
  events: readonly WatchEvent[];
  secret: string;
  /** The hash of the address that made it (`lib/v1/server.ts`, IPv4 by its /24, IPv6 by its /48): its limit, never a person. */
  caller: string;
  createdAt: number;
  /** `pending` — until its address answers the `verify` delivery with its challenge; `paused` — three given up in a row. */
  status: SubscriptionStatus;
  /** The challenge its address must answer to switch it on (`pending` only). */
  challenge?: string;
  /** When it ends unless renewed (30 days, `POST …/renew`). */
  expiresAt: number;
  /** When it was paused: a paused subscription goes after 7 days. */
  pausedAt?: number;
  /** Deliveries given up in a row. */
  failures: number;
  /** Whether each price event's level was met last minute, by the event's place in `events`. */
  met: Readonly<Record<string, boolean>>;
  last: Readonly<{ at: number; ok: boolean; status: number | null; error?: string }> | null;
}>;

export type Delivery = Readonly<{
  /** The event's id — the same on every try, so a receiver can drop a repeat. */
  id: string;
  sub: string;
  type: string;
  data: Readonly<Record<string, unknown>>;
  createdAt: number;
  /** Tries made so far. */
  attempt: number;
}>;

export type AddResult = 'ok' | 'caller-full' | 'full';

export interface WebhookStore {
  add(sub: Subscription, perCaller: number, total: number): Promise<AddResult>;
  get(id: string): Promise<Subscription | null>;
  all(): Promise<Subscription[]>;
  /** No subscription at all — one command: the minute with nothing to watch or send asks nothing more. */
  empty?(): Promise<boolean>;
  update(sub: Subscription): Promise<void>;
  /** The subscription gone, with its queue. */
  remove(sub: Subscription): Promise<void>;
  /** The markets the run has seen — null before its first minute. */
  seen(): Promise<string[] | null>;
  setSeen(coins: readonly string[]): Promise<void>;
  /** A mark that lives `ttlMs`: one funding check a market an hour, one ping waiting a subscription. */
  flag(name: string): Promise<boolean>;
  setFlag(name: string, ttlMs: number): Promise<void>;
  clearFlag(name: string): Promise<void>;
  /** Queues a try at `dueAt`; false — the subscription already has `cap` waiting, and this one is not kept. */
  enqueue(delivery: Delivery, dueAt: number, cap: number): Promise<boolean>;
  /** Up to `max` deliveries due now, one subscription at a time, each leased to this run until `leaseUntil`. */
  lease(now: number, max: number, leaseUntil: number): Promise<Delivery[]>;
  /** A try that is over — delivered or given up: out of its queue. */
  done(delivery: Delivery): Promise<void>;
  /** Tried and failed: due again at `dueAt`, with its attempts counted. */
  retry(delivery: Delivery, dueAt: number): Promise<void>;
  /** One run at a time: a token, or null when another run holds it. */
  lock(ms: number): Promise<string | null>;
  unlock(token: string): Promise<void>;
}

/** A record as kept, checked; anything else is none. */
const parse = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const token = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

export function memoryWebhookStore(now: () => number = Date.now): WebhookStore {
  const subs = new Map<string, Subscription>();
  const flags = new Map<string, number>();
  const queues = new Map<string, Map<string, { delivery: Delivery; dueAt: number }>>();
  let seen: string[] | null = null;
  let held: { token: string; until: number } | null = null;
  const queueOf = (sub: string) => queues.get(sub) ?? queues.set(sub, new Map()).get(sub)!;
  const head = (sub: string) => Math.min(...[...(queues.get(sub)?.values() ?? [])].map((q) => q.dueAt));
  return {
    async add(sub, perCaller, total) {
      if ([...subs.values()].filter((s) => s.caller === sub.caller).length >= perCaller) return 'caller-full';
      if (subs.size >= total) return 'full';
      subs.set(sub.id, sub);
      return 'ok';
    },
    get: async (id) => subs.get(id) ?? null,
    all: async () => [...subs.values()],
    empty: async () => subs.size === 0,
    async update(sub) {
      if (subs.has(sub.id)) subs.set(sub.id, sub);
    },
    async remove(sub) {
      subs.delete(sub.id);
      queues.delete(sub.id);
    },
    seen: async () => (seen ? [...seen] : null),
    async setSeen(coins) {
      seen = [...coins];
    },
    async flag(name) {
      const until = flags.get(name);
      return until !== undefined && until > now();
    },
    async setFlag(name, ttlMs) {
      flags.set(name, now() + ttlMs);
    },
    async clearFlag(name) {
      flags.delete(name);
    },
    async enqueue(delivery, dueAt, cap) {
      const q = queueOf(delivery.sub);
      if (!q.has(delivery.id) && q.size >= cap) return false;
      q.set(delivery.id, { delivery, dueAt });
      return true;
    },
    async lease(at, max, leaseUntil) {
      const out: Delivery[] = [];
      for (let pass = 0; out.length < max && pass < max; pass++) {
        const ready = [...queues.keys()].filter((sub) => head(sub) <= at).sort((a, b) => head(a) - head(b) || a.localeCompare(b));
        if (ready.length === 0) break;
        for (const sub of ready) {
          const q = queues.get(sub)!;
          const first = [...q.values()].filter((x) => x.dueAt <= at).sort((a, b) => a.dueAt - b.dueAt)[0];
          if (!first) continue;
          first.dueAt = leaseUntil;
          out.push(first.delivery);
          if (out.length >= max) break;
        }
      }
      return out;
    },
    async done(delivery) {
      queues.get(delivery.sub)?.delete(delivery.id);
    },
    async retry(delivery, dueAt) {
      const q = queues.get(delivery.sub);
      if (q?.has(delivery.id)) q.set(delivery.id, { delivery, dueAt });
    },
    async lock(ms) {
      if (held && held.until > now()) return null;
      held = { token: token(), until: now() + ms };
      return held.token;
    },
    async unlock(t) {
      if (held?.token === t) held = null;
    },
  };
}

/** KEYS: all, the caller's, the subscription · ARGV: id, record, per caller, total. */
export const ADD_SCRIPT = `-- rxn:v1:wh:add
if redis.call('SCARD', KEYS[2]) >= tonumber(ARGV[3]) then return 'caller-full' end
if redis.call('SCARD', KEYS[1]) >= tonumber(ARGV[4]) then return 'full' end
redis.call('SET', KEYS[3], ARGV[2])
redis.call('SADD', KEYS[1], ARGV[1])
redis.call('SADD', KEYS[2], ARGV[1])
return 'ok'`;

/** KEYS: the lock · ARGV: token. Lets go only of this run's own lock. */
export const UNLOCK_SCRIPT = `-- rxn:v1:wh:unlock
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;

/** After a queue changed: the subscription's place among the due is its queue's head, or none. KEYS: queue, due · ARGV: sub. */
const HEAD = `
local head = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
if #head == 0 then redis.call('ZREM', KEYS[2], ARGV[1]) else redis.call('ZADD', KEYS[2], head[2], ARGV[1]) end`;

/** KEYS: queue, due, record · ARGV: sub, id, due at, record, cap, keep ms. 1 — queued; 0 — the queue is full. */
export const ENQUEUE_SCRIPT = `-- rxn:v1:wh:enqueue
if redis.call('ZSCORE', KEYS[1], ARGV[2]) == false and redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[5]) then return 0 end
redis.call('SET', KEYS[3], ARGV[4], 'PX', tonumber(ARGV[6]))
redis.call('ZADD', KEYS[1], tonumber(ARGV[3]), ARGV[2])${HEAD}
return 1`;

/** KEYS: queue, due, record · ARGV: sub, id, due at, record, keep ms. Only a try still in its queue is moved. */
export const RETRY_SCRIPT = `-- rxn:v1:wh:retry
if redis.call('ZSCORE', KEYS[1], ARGV[2]) == false then return 0 end
redis.call('SET', KEYS[3], ARGV[4], 'PX', tonumber(ARGV[5]))
redis.call('ZADD', KEYS[1], tonumber(ARGV[3]), ARGV[2])${HEAD}
return 1`;

/** KEYS: queue, due, record · ARGV: sub, id. */
export const DONE_SCRIPT = `-- rxn:v1:wh:done
redis.call('ZREM', KEYS[1], ARGV[2])
redis.call('DEL', KEYS[3])${HEAD}
return 1`;

/**
 * KEYS: due, then the queue of each subscription in ARGV · ARGV: now, max, lease until, then those subscriptions, one
 * per queue (`KEYS[i]` is the queue of `ARGV[i + 2]`). One due try a subscription a pass, each leased (its score moved
 * to `lease until`), until `max` or none of them has one due; only these queues are touched. Returns «sub id» pairs.
 */
export const LEASE_SCRIPT = `-- rxn:v1:wh:lease
local now = tonumber(ARGV[1])
local max = tonumber(ARGV[2])
local out = {}
local live = {}
for i = 2, #KEYS do live[i] = true end
local any = true
while any and #out < max * 2 do
  any = false
  for i = 2, #KEYS do
    if #out >= max * 2 then break end
    if live[i] then
      local q = KEYS[i]
      local sub = ARGV[i + 2]
      local first = redis.call('ZRANGEBYSCORE', q, '-inf', now, 'LIMIT', 0, 1)
      if #first > 0 then
        redis.call('ZADD', q, tonumber(ARGV[3]), first[1])
        table.insert(out, sub)
        table.insert(out, first[1])
        any = true
      else
        live[i] = false
      end
      local head = redis.call('ZRANGE', q, 0, 0, 'WITHSCORES')
      if #head == 0 then redis.call('ZREM', KEYS[1], sub) else redis.call('ZADD', KEYS[1], head[2], sub) end
    end
  end
end
return out`;

/** How long a try's record outlives its due time (the retries end within about four hours). */
const RECORD_KEEP_MS = 86_400_000;

export function redisWebhookStore(call: RedisCall, prefix: string): WebhookStore {
  const key = (name: string) => `${prefix}${name}`;
  const ALL = key('subs');
  const DUE = key('due');
  const subKey = (id: string) => key(`sub:${id}`);
  const callerKey = (caller: string) => key(`caller:${caller}`);
  const queueKey = (sub: string) => key(`q:${sub}`);
  const recordKey = (sub: string, id: string) => key(`d:${sub}:${id}`);
  const keep = (dueAt: number) => Math.max(0, dueAt - Date.now()) + RECORD_KEEP_MS;
  return {
    async add(sub, perCaller, total) {
      return (await call(['EVAL', ADD_SCRIPT, 3, ALL, callerKey(sub.caller), subKey(sub.id), sub.id, JSON.stringify(sub), perCaller, total])) as AddResult;
    },
    get: async (id) => parse<Subscription>(await call(['GET', subKey(id)])),
    async all() {
      const ids = (await call(['SMEMBERS', ALL])) as string[] | null;
      if (!ids?.length) return [];
      const out: Subscription[] = [];
      for (let at = 0; at < ids.length; at += 200) {
        const raw = (await call(['MGET', ...ids.slice(at, at + 200).map(subKey)])) as unknown[];
        for (const r of raw) {
          const sub = parse<Subscription>(r);
          if (sub) out.push(sub);
        }
      }
      return out;
    },
    empty: async () => Number(await call(['SCARD', ALL])) === 0,
    async update(sub) {
      await call(['SET', subKey(sub.id), JSON.stringify(sub), 'XX']);
    },
    async remove(sub) {
      await call(['DEL', subKey(sub.id), queueKey(sub.id)]);
      await call(['SREM', ALL, sub.id]);
      await call(['SREM', callerKey(sub.caller), sub.id]);
      await call(['ZREM', DUE, sub.id]);
    },
    seen: async () => parse<string[]>(await call(['GET', key('seen')])),
    async setSeen(coins) {
      await call(['SET', key('seen'), JSON.stringify(coins)]);
    },
    flag: async (name) => (await call(['EXISTS', key(`flag:${name}`)])) === 1,
    async setFlag(name, ttlMs) {
      await call(['SET', key(`flag:${name}`), '1', 'PX', Math.max(1, Math.floor(ttlMs))]);
    },
    async clearFlag(name) {
      await call(['DEL', key(`flag:${name}`)]);
    },
    async enqueue(delivery, dueAt, cap) {
      return Number(await call(['EVAL', ENQUEUE_SCRIPT, 3, queueKey(delivery.sub), DUE, recordKey(delivery.sub, delivery.id), delivery.sub, delivery.id, Math.floor(dueAt), JSON.stringify(delivery), cap, keep(dueAt)])) === 1;
    },
    async lease(at, max, leaseUntil) {
      /* The due subscriptions first, then their queues named to the script: it touches no key it is not given. */
      const subs = ((await call(['ZRANGEBYSCORE', DUE, '-inf', Math.floor(at), 'LIMIT', 0, max])) as string[] | null) ?? [];
      if (subs.length === 0) return [];
      const pairs = ((await call(['EVAL', LEASE_SCRIPT, 1 + subs.length, DUE, ...subs.map(queueKey), Math.floor(at), max, Math.floor(leaseUntil), ...subs])) as string[] | null) ?? [];
      if (pairs.length === 0) return [];
      const keys: string[] = [];
      for (let i = 0; i < pairs.length; i += 2) keys.push(recordKey(pairs[i]!, pairs[i + 1]!));
      const raw = (await call(['MGET', ...keys])) as unknown[];
      return raw.map((r) => parse<Delivery>(r)).filter((d): d is Delivery => d !== null);
    },
    async done(delivery) {
      await call(['EVAL', DONE_SCRIPT, 3, queueKey(delivery.sub), DUE, recordKey(delivery.sub, delivery.id), delivery.sub, delivery.id]);
    },
    async retry(delivery, dueAt) {
      await call(['EVAL', RETRY_SCRIPT, 3, queueKey(delivery.sub), DUE, recordKey(delivery.sub, delivery.id), delivery.sub, delivery.id, Math.floor(dueAt), JSON.stringify(delivery), keep(dueAt)]);
    },
    async lock(ms) {
      const t = token();
      return (await call(['SET', key('lock'), t, 'NX', 'PX', ms])) === 'OK' ? t : null;
    },
    async unlock(t) {
      await call(['EVAL', UNLOCK_SCRIPT, 1, key('lock'), t]);
    },
  };
}
