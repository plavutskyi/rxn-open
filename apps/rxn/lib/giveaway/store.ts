/**
 * Where the monthly giveaway lives. On rxn.gg it is the project's Upstash Redis (`rxn-store`) under
 * `giveaway:` — a preview or a machine of one's own on the same database keeps apart under its own name
 * (`giveaway:<env>:`).
 *
 * Every key under the prefix:
 *
 *   months → set of the months with a round
 *   r:<month> → the round (JSON, `Round`): its days, how many win, the prize, the commit, the beacon's drand round, the
 *   freeze and the draw once made, who is out
 *   s:<month> → the seed, apart from the round so no read of the round can carry it before the draw
 *   e:<month> → hash: «YYYY-MM-DD handle» → the paste that entered it (`HSETNX`: one entry per account a day, whoever
 *   pastes it first); a whole paste goes in, or is taken back, in one script (`ENTER_SCRIPT`, `UNENTER_SCRIPT`) that
 *   writes only while the round's lock is still the caller's
 *   b:<month> → hash: paste number → the paste (JSON, `Batch`): its day, who it entered, whether it was undone
 *   p:<month> → list: the protocol, oldest first (JSON, `Note`), each note carrying the hash of the one before
 *   lock:<month> → the round's one writer at a time (PX)
 *
 * Only X handles are kept — public names people chose to show by reposting — and, for a winner taken out after the draw
 * for the prize declined or a closed country, the link to their own public post that said so; no wallet, no address, no
 * message.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { parseBatch, parseNote, parseRound, type Batch, type Note, type Round } from './round.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const GIVEAWAY_PREFIX = 'giveaway:';

export interface GiveawayStore {
  months(): Promise<string[]>;
  round(month: string): Promise<Round | null>;
  /** A new round with its seed: false when the month already has one. */
  create(round: Round, seed: string): Promise<boolean>;
  putRound(round: Round): Promise<void>;
  /** Takes a round away whole — only ever one with no entry and no draw. */
  remove(month: string): Promise<void>;
  seed(month: string): Promise<string | null>;
  /** Every entry: its key and the paste that made it. */
  entries(month: string): Promise<Map<string, number>>;
  /** How many entries, without reading them. */
  count(month: string): Promise<number>;
  /**
   * Enters each key not entered yet, for the paste, in one step: the keys this call entered. With the round's lock
   * `token`, only while that lock is still held — null when it is not, and nothing was written.
   */
  enter(month: string, keys: readonly string[], batch: number, token?: string): Promise<string[] | null>;
  /** Takes back the keys a paste entered, in one step: how many went — null when `token` no longer holds the lock. */
  unenter(month: string, keys: readonly string[], batch: number, token?: string): Promise<number | null>;
  batches(month: string): Promise<Batch[]>;
  putBatch(month: string, batch: Batch): Promise<void>;
  notes(month: string): Promise<Note[]>;
  pushNote(month: string, note: Note): Promise<void>;
  lock(month: string, ms: number): Promise<string | null>;
  unlock(month: string, token: string): Promise<void>;
}

/**
 * A paste's entries in one step, all at once: each key not in the hash yet is set to the paste's number (HSETNX), and the
 * keys set come back after a 1 — with the keys already held by this very paste's number: a paste sent again after its
 * answer was lost (the write done, the reply never came) gets its own entries back, not «repeats». With a lock token, nothing is written unless the round's lock is still that token — a
 * step that outlived its lock answers 0 alone. One call, however long the paste: no lock runs out halfway through it.
 *
 * KEYS: the round's lock, its entries. ARGV: the token ('' — none), the paste's number, the keys.
 */
export const ENTER_SCRIPT = `-- rxngiveaway:enter
if ARGV[1] ~= '' and redis.call('GET', KEYS[1]) ~= ARGV[1] then return {0} end
local out = {1}
for i = 3, #ARGV do
  if redis.call('HSETNX', KEYS[2], ARGV[i], ARGV[2]) == 1 or redis.call('HGET', KEYS[2], ARGV[i]) == ARGV[2] then out[#out + 1] = ARGV[i] end
end
return out`;

/**
 * A paste taken back in one step: each key still held by that paste is removed — one entered by another paste stays.
 * How many went; -1, and nothing removed, when the lock token is no longer the round's lock.
 *
 * KEYS: the round's lock, its entries. ARGV: the token ('' — none), the paste's number, the keys.
 */
export const UNENTER_SCRIPT = `-- rxngiveaway:unenter
if ARGV[1] ~= '' and redis.call('GET', KEYS[1]) ~= ARGV[1] then return -1 end
local gone = 0
for i = 3, #ARGV do
  if redis.call('HGET', KEYS[2], ARGV[i]) == ARGV[2] then gone = gone + redis.call('HDEL', KEYS[2], ARGV[i]) end
end
return gone`;

const parse = (raw: unknown): unknown => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

/** A hash as Upstash answers it: a flat list of field, value — or, from the memory stand, already an object. */
const pairsOf = (raw: unknown): [string, string][] => {
  if (Array.isArray(raw)) {
    const out: [string, string][] = [];
    for (let i = 0; i + 1 < raw.length; i += 2) if (typeof raw[i] === 'string' && typeof raw[i + 1] === 'string') out.push([raw[i], raw[i + 1]]);
    return out;
  }
  if (raw && typeof raw === 'object') return Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string');
  return [];
};

export function redisGiveawayStore(call: RedisCall, prefix = GIVEAWAY_PREFIX): GiveawayStore {
  const key = (name: string) => `${prefix}${name}`;
  return {
    async months() {
      const v = await call(['SMEMBERS', key('months')]);
      return (Array.isArray(v) ? v : []).filter((m): m is string => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)).sort();
    },
    async round(month) {
      return parseRound(parse(await call(['GET', key(`r:${month}`)])));
    },
    async create(round, seed) {
      if ((await call(['SET', key(`r:${round.month}`), JSON.stringify(round), 'NX'])) !== 'OK') return false;
      await call(['SET', key(`s:${round.month}`), seed]);
      await call(['SADD', key('months'), round.month]);
      return true;
    },
    async putRound(round) {
      await call(['SET', key(`r:${round.month}`), JSON.stringify(round)]);
    },
    async remove(month) {
      for (const name of [`r:${month}`, `s:${month}`, `e:${month}`, `b:${month}`, `p:${month}`]) await call(['DEL', key(name)]);
      await call(['SREM', key('months'), month]);
    },
    async seed(month) {
      const v = await call(['GET', key(`s:${month}`)]);
      return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v) ? v : null;
    },
    async entries(month) {
      const out = new Map<string, number>();
      for (const [k, v] of pairsOf(await call(['HGETALL', key(`e:${month}`)]))) if (/^\d+$/.test(v)) out.set(k, Number(v));
      return out;
    },
    async count(month) {
      return Number(await call(['HLEN', key(`e:${month}`)])) || 0;
    },
    async enter(month, keys, batch, token = '') {
      if (keys.length === 0) return [];
      const out = await call(['EVAL', ENTER_SCRIPT, 2, key(`lock:${month}`), key(`e:${month}`), token, String(batch), ...keys]);
      if (!Array.isArray(out) || Number(out[0]) !== 1) return null;
      return out.slice(1).filter((k): k is string => typeof k === 'string');
    },
    async unenter(month, keys, batch, token = '') {
      if (keys.length === 0) return 0;
      const gone = Number(await call(['EVAL', UNENTER_SCRIPT, 2, key(`lock:${month}`), key(`e:${month}`), token, String(batch), ...keys]));
      return Number.isInteger(gone) && gone >= 0 ? gone : null;
    },
    async batches(month) {
      return pairsOf(await call(['HGETALL', key(`b:${month}`)]))
        .map(([, v]) => parseBatch(parse(v)))
        .filter((b): b is Batch => b !== null)
        .sort((a, b) => a.n - b.n);
    },
    async putBatch(month, batch) {
      await call(['HSET', key(`b:${month}`), String(batch.n), JSON.stringify(batch)]);
    },
    async notes(month) {
      const raw = await call(['LRANGE', key(`p:${month}`), 0, -1]);
      return (Array.isArray(raw) ? raw : []).map((r) => parseNote(parse(r))).filter((n): n is Note => n !== null);
    },
    async pushNote(month, note) {
      await call(['RPUSH', key(`p:${month}`), JSON.stringify(note)]);
    },
    async lock(month, ms) {
      const token = randomBytes(12).toString('hex');
      return (await call(['SET', key(`lock:${month}`), token, 'PX', ms, 'NX'])) === 'OK' ? token : null;
    },
    async unlock(month, token) {
      if ((await call(['GET', key(`lock:${month}`)])) === token) await call(['DEL', key(`lock:${month}`)]);
    },
  };
}

const redisOf = (env: Env, fetchImpl: typeof fetch = fetch): RedisCall | null => {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token, fetchImpl);
  } catch {
    return null;
  }
};

/** A deployment's prefix: production's own, every other environment apart under its name. */
export const giveawayPrefixOf = (env: Env = process.env): string => (env.VERCEL_ENV === 'production' ? GIVEAWAY_PREFIX : `${GIVEAWAY_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);

/** The store of a deployment: the project's Redis, apart for each environment but production; null without one. */
export function redisGiveawayStoreOf(env: Env = process.env): GiveawayStore | null {
  const redis = redisOf(env);
  return redis ? redisGiveawayStore(redis, giveawayPrefixOf(env)) : null;
}
