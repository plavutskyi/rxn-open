/**
 * Where a trade's replay is kept: its record — the replay as the engine made it (`engine/replay.ts`
 * `ReplayView`: no address unless the person showed it), a hash of its delete key and the day it was made — in the
 * project's Upstash Redis under `rxn:replay:`, a year from the day it was made. No picture is kept: the card is drawn from
 * the record on request (`app/replay/[id]/card.png`). `memoryReplayStore` is the tests' store and, on a person's machine
 * without Redis, the page's (`RXN_REPLAY_STORE=memory`, refused on production).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { parseReplayView, type ReplayView } from '../../engine/replay.ts';

export const REPLAY_PREFIX = 'rxn:replay:';

/** A replay lives a year from the day it was made. */
export const REPLAY_DAYS = 365;

export type ReplayRecord = Readonly<{
  v: 1;
  replay: ReplayView;
  /** sha256 of the delete key, hex. */
  keyHash: string;
  /** `YYYY-MM-DD`: the day it was made. */
  day: string;
}>;

export interface ReplayStore {
  put(id: string, record: ReplayRecord): Promise<void>;
  /** The record, or null when there is none (never made, taken back, or a year passed). */
  get(id: string): Promise<ReplayRecord | null>;
  drop(id: string): Promise<void>;
  /** Whether a caller may make one more request of this kind now (`limit` in `windowMs`) — and, when so, counts it. */
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** Whether `limit` requests of this kind were made in `windowMs` already: `hit` would refuse the next. Counts nothing. */
  full(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
}

/** A record as the store holds it, checked; anything else is none. */
export function parseReplayRecord(raw: unknown): ReplayRecord | null {
  let r: unknown = raw;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const o = r as Record<string, unknown>;
  const replay = parseReplayView(o.replay);
  if (o.v !== 1 || !replay || typeof o.keyHash !== 'string' || !/^[0-9a-f]{64}$/.test(o.keyHash) || typeof o.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.day)) return null;
  return { v: 1, replay, keyHash: o.keyHash, day: o.day };
}

export function redisReplayStore(call: RedisCall, prefix = REPLAY_PREFIX): ReplayStore {
  const key = (name: string) => `${prefix}${name}`;
  const rand = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  return {
    async put(id, record) {
      // NX: an id is never written twice — a second record under one id would be another trade under someone's link.
      const ok = await call(['SET', key(`link:${id}`), JSON.stringify(record), 'EX', REPLAY_DAYS * 86_400, 'NX']);
      if (ok !== 'OK') throw new Error('replay: the id is taken');
    },
    async get(id) {
      return parseReplayRecord(await call(['GET', key(`link:${id}`)]));
    },
    async drop(id) {
      await call(['DEL', key(`link:${id}`)]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, rand()])) === 1;
    },
    async full(name, limit, windowMs, now) {
      // Each `hit` is one member scored by its moment, and the window keeps those after `now − windowMs`.
      return Number(await call(['ZCOUNT', key(`hit:${name}`), `(${now - windowMs}`, '+inf'])) >= limit;
    },
  };
}

export function memoryReplayStore(): ReplayStore {
  const records = new Map<string, string>();
  const hits = new Map<string, number[]>();
  return {
    async put(id, record) {
      if (records.has(id)) throw new Error('replay: the id is taken');
      records.set(id, JSON.stringify(record));
    },
    async get(id) {
      const raw = records.get(id);
      return raw === undefined ? null : parseReplayRecord(raw);
    },
    async drop(id) {
      records.delete(id);
    },
    async hit(name, limit, windowMs, now) {
      const kept = (hits.get(name) ?? []).filter((t) => t > now - windowMs);
      if (kept.length >= limit) {
        hits.set(name, kept);
        return false;
      }
      hits.set(name, [...kept, now]);
      return true;
    },
    async full(name, limit, windowMs, now) {
      return (hits.get(name) ?? []).filter((t) => t > now - windowMs).length >= limit;
    },
  };
}

type Env = Readonly<Record<string, string | undefined>>;

let memory: ReplayStore | null = null;

/**
 * The replays' store: the project's Redis, or none. `RXN_REPLAY_STORE=memory` only off production (a person's machine);
 * `off` keeps replays off on a deployment that has Redis. A preview keeps its own keys apart, as the card links' do.
 */
export function replayStoreOf(env: Env = process.env): ReplayStore | null {
  const choice = env.RXN_REPLAY_STORE?.trim();
  if (choice === 'off') return null;
  if (choice === 'memory') return env.VERCEL_ENV === 'production' ? null : (memory ??= memoryReplayStore());
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    const where = env.VERCEL_ENV === 'production' ? null : env.VERCEL_ENV?.trim() || 'local';
    return redisReplayStore(upstashTransport(url, token), where ? `${REPLAY_PREFIX}${where}:` : REPLAY_PREFIX);
  } catch {
    return null;
  }
}
