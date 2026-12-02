/**
 * Where a stream overlay's link is kept: its record — the account it shows, the one switch, the language its
 * words are in, a hash of its key and the day it was made — in the project's Upstash Redis under `rxn:stream:`, a year
 * from the day it was made or last changed. An account has one link at a time: a new one takes the place of the last
 * (`own:<sha of the account>` names it), so a link made in another browser — whose key this one never had — still goes
 * the moment the account makes another. `memoryStreamStore` is the tests' store and, on a person's machine without
 * Redis, the overlay's (`RXN_STREAM_STORE=memory`, refused on production).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { isLocale, type Locale } from '../../i18n/config.ts';

export const STREAM_PREFIX = 'rxn:stream:';

/** A link lives a year from the day it was made or last changed. */
export const STREAM_DAYS = 365;

export type StreamRecord = Readonly<{
  v: 1;
  /** Lower-case: the account the overlay shows. */
  address: string;
  /** The one switch: the sizes, the dollars and the wallet hidden. */
  hidden: boolean;
  /** The language the overlay's few words are in: the terminal's, when the link was made or changed. */
  locale: Locale;
  /** sha256 of the key, hex. */
  keyHash: string;
  /** `YYYY-MM-DD`: the day it was made. */
  day: string;
}>;

export interface StreamStore {
  /** Keeps the account's link and returns the one it takes the place of, if any — that one is gone. */
  put(id: string, record: StreamRecord): Promise<string | null>;
  /** The record, or null when there is none (never made, turned off, replaced, or a year passed). */
  get(id: string): Promise<StreamRecord | null>;
  /** The record changed in place; false when it is gone. */
  set(id: string, record: StreamRecord): Promise<boolean>;
  drop(id: string, address: string): Promise<void>;
  /** Whether a caller may make one more request of this kind now (`limit` in `windowMs`) — and, when so, counts it. */
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
}

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** A record as the store holds it, checked; anything else is none. */
export function parseStreamRecord(raw: unknown): StreamRecord | null {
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
  if (o.v !== 1 || typeof o.address !== 'string' || !ADDRESS.test(o.address) || typeof o.hidden !== 'boolean' || !isLocale(o.locale)) return null;
  if (typeof o.keyHash !== 'string' || !/^[0-9a-f]{64}$/.test(o.keyHash) || typeof o.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.day)) return null;
  return { v: 1, address: o.address, hidden: o.hidden, locale: o.locale, keyHash: o.keyHash, day: o.day };
}

/** The account's place in the store: a hash, so the key that names its link says nothing of it. */
const ownOf = (address: string): string => createHash('sha256').update(`rxn-stream|${address.toLowerCase()}`, 'utf8').digest('hex').slice(0, 40);

const TTL = STREAM_DAYS * 86_400;

export function redisStreamStore(call: RedisCall, prefix = STREAM_PREFIX): StreamStore {
  const key = (name: string) => `${prefix}${name}`;
  const rand = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  return {
    async put(id, record) {
      // NX: an id is never written twice — a second record under one id would be another account under someone's link.
      const ok = await call(['SET', key(`link:${id}`), JSON.stringify(record), 'EX', TTL, 'NX']);
      if (ok !== 'OK') throw new Error('stream: the id is taken');
      const before = await call(['SET', key(`own:${ownOf(record.address)}`), id, 'EX', TTL, 'GET']);
      const last = typeof before === 'string' && before !== id ? before : null;
      if (last) await call(['DEL', key(`link:${last}`)]);
      return last;
    },
    async get(id) {
      return parseStreamRecord(await call(['GET', key(`link:${id}`)]));
    },
    async set(id, record) {
      // XX: only a link that is still there changes; one turned off meanwhile stays off.
      return (await call(['SET', key(`link:${id}`), JSON.stringify(record), 'EX', TTL, 'XX'])) === 'OK';
    },
    async drop(id, address) {
      await call(['DEL', key(`link:${id}`)]);
      // The account's pointer goes only while it still names this link: a newer one keeps its place.
      const own = key(`own:${ownOf(address)}`);
      if ((await call(['GET', own])) === id) await call(['DEL', own]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, rand()])) === 1;
    },
  };
}

export function memoryStreamStore(): StreamStore {
  const records = new Map<string, string>();
  const owns = new Map<string, string>();
  const hits = new Map<string, number[]>();
  return {
    async put(id, record) {
      if (records.has(id)) throw new Error('stream: the id is taken');
      records.set(id, JSON.stringify(record));
      const own = ownOf(record.address);
      const last = owns.get(own) ?? null;
      owns.set(own, id);
      if (last && last !== id) {
        records.delete(last);
        return last;
      }
      return null;
    },
    async get(id) {
      const raw = records.get(id);
      return raw === undefined ? null : parseStreamRecord(raw);
    },
    async set(id, record) {
      if (!records.has(id)) return false;
      records.set(id, JSON.stringify(record));
      return true;
    },
    async drop(id, address) {
      records.delete(id);
      const own = ownOf(address);
      if (owns.get(own) === id) owns.delete(own);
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
  };
}

type Env = Readonly<Record<string, string | undefined>>;

let memory: StreamStore | null = null;

/**
 * The links' store: the project's Redis, or none. `RXN_STREAM_STORE=memory` only off production (a person's machine);
 * `off` keeps overlays off on a deployment that has Redis. A preview keeps its own keys apart, as the replays' do.
 */
export function streamStoreOf(env: Env = process.env): StreamStore | null {
  const choice = env.RXN_STREAM_STORE?.trim();
  if (choice === 'off') return null;
  if (choice === 'memory') return env.VERCEL_ENV === 'production' ? null : (memory ??= memoryStreamStore());
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    const where = env.VERCEL_ENV === 'production' ? null : env.VERCEL_ENV?.trim() || 'local';
    return redisStreamStore(upstashTransport(url, token), where ? `${STREAM_PREFIX}${where}:` : STREAM_PREFIX);
  } catch {
    return null;
  }
}
