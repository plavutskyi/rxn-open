/**
 * Where the honest feed lives: who said `show`, and what was read of them. On rxn.gg it is the project's
 * Upstash Redis (`rxn-store`) under `score:feed:` — a preview or a machine of one's own on the same database keeps
 * apart under its own name (`score:<env>:feed:`).
 *
 * Every key under the prefix:
 *
 *   c → hash: address → its consent (JSON: the moment its wallet signed `show`)
 *   t:<address> → what was read of it (JSON, `feed.ts` `FeedRecord`)
 *   n → hash: address → the close of its newest trade kept, so a view reads only the records it shows
 *   r → hash: address → when it was read last, so a run reads the longest unread first
 *   w:<address> → the moment of its last word signed (`show` or `hide`; PX a day): an older word is never taken after it
 *   hit:<kind>:<caller> → a sliding window (`HIT_SCRIPT`) · once:<name> → taken once (PX)
 *
 * Only public addresses and their public trades are kept; nothing of who asked. `drop` takes everything of an address
 * away at once.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { addressOf } from '../../engine/discipline.ts';
import { HIT_SCRIPT, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { scorePrefixOf } from './budget.ts';
import { parseRecord, type Consent, type FeedRecord } from './feed.ts';

type Env = Readonly<Record<string, string | undefined>>;

const WORD_KEPT_MS = 86_400_000;

export interface FeedStore {
  consents(): Promise<readonly Consent[]>;
  consent(address: string): Promise<Consent | null>;
  putConsent(c: Consent): Promise<void>;
  /** Everything of an address gone: its consent, its record, its places. */
  drop(address: string): Promise<void>;
  /** A record left by a read that landed after its consent was taken back: gone. */
  sweep(address: string): Promise<void>;
  record(address: string): Promise<FeedRecord | null>;
  records(addresses: readonly string[]): Promise<readonly (FeedRecord | null)[]>;
  putRecord(r: FeedRecord): Promise<void>;
  readTimes(): Promise<ReadonlyMap<string, number>>;
  newest(): Promise<ReadonlyMap<string, number>>;
  lastWord(address: string): Promise<number | null>;
  putLastWord(address: string, at: number): Promise<void>;
  /** Whether a caller may make one more request of this kind now (`limit` in `windowMs`). */
  hit(name: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** True for the one that takes `name` first in `ms`. */
  once(name: string, ms: number): Promise<boolean>;
  /** `name` free again before its time: a hold let go. */
  release(name: string): Promise<void>;
}

const parse = (raw: unknown): unknown => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

/** A hash as Upstash answers `HGETALL` — a flat list of field and value — or as an object. */
const pairsOf = (raw: unknown): [string, string][] => {
  if (Array.isArray(raw)) {
    const out: [string, string][] = [];
    for (let i = 0; i + 1 < raw.length; i += 2) if (typeof raw[i] === 'string' && typeof raw[i + 1] === 'string') out.push([raw[i], raw[i + 1]]);
    return out;
  }
  if (raw && typeof raw === 'object') return Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string');
  return [];
};

const consentOf = (address: string, raw: unknown): Consent | null => {
  const a = addressOf(address);
  const v = parse(raw) as { at?: unknown } | null;
  return a && v && typeof v.at === 'number' && Number.isFinite(v.at) ? { address: a, at: v.at } : null;
};

const numbers = (raw: unknown): Map<string, number> => {
  const out = new Map<string, number>();
  for (const [k, v] of pairsOf(raw)) {
    const a = addressOf(k);
    const n = Number(v);
    if (a && Number.isFinite(n)) out.set(a, n);
  }
  return out;
};

export function redisFeedStore(call: RedisCall, prefix: string): FeedStore {
  const key = (name: string) => `${prefix}${name}`;
  const forget = async (address: string) => {
    await call(['DEL', key(`t:${address}`)]);
    await call(['HDEL', key('n'), address]);
    await call(['HDEL', key('r'), address]);
  };
  return {
    async consents() {
      return pairsOf(await call(['HGETALL', key('c')]))
        .map(([a, raw]) => consentOf(a, raw))
        .filter((c): c is Consent => c !== null);
    },
    async consent(address) {
      return consentOf(address, await call(['HGET', key('c'), address]));
    },
    async putConsent(c) {
      await call(['HSET', key('c'), c.address, JSON.stringify({ at: c.at })]);
    },
    async drop(address) {
      // The consent first: from this moment no view lists the address, whatever is still being removed.
      await call(['HDEL', key('c'), address]);
      await forget(address);
    },
    sweep: forget,
    async record(address) {
      return parseRecord(parse(await call(['GET', key(`t:${address}`)])));
    },
    async records(addresses) {
      if (!addresses.length) return [];
      const raw = await call(['MGET', ...addresses.map((a) => key(`t:${a}`))]);
      return addresses.map((_, i) => parseRecord(parse(Array.isArray(raw) ? raw[i] : null)));
    },
    async putRecord(r) {
      await call(['SET', key(`t:${r.address}`), JSON.stringify(r)]);
      await call(['HSET', key('r'), r.address, String(r.readAt)]);
      const newest = r.trades[0]?.closedAt;
      if (newest !== undefined) await call(['HSET', key('n'), r.address, String(newest)]);
      else await call(['HDEL', key('n'), r.address]);
    },
    async readTimes() {
      return numbers(await call(['HGETALL', key('r')]));
    },
    async newest() {
      return numbers(await call(['HGETALL', key('n')]));
    },
    async lastWord(address) {
      const n = Number(await call(['GET', key(`w:${address}`)]));
      return Number.isFinite(n) && n > 0 ? n : null;
    },
    async putLastWord(address, at) {
      await call(['SET', key(`w:${address}`), String(at), 'PX', WORD_KEPT_MS]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
    async once(name, ms) {
      return (await call(['SET', key(`once:${name}`), '1', 'NX', 'PX', ms])) === 'OK';
    },
    async release(name) {
      await call(['DEL', key(`once:${name}`)]);
    },
  };
}

/** The feed's prefix: under the score's own (`budget.ts` `scorePrefixOf`), apart for each environment but production. */
export const feedPrefixOf = (env: Env): string => `${scorePrefixOf(env)}feed:`;

/** The store of a deployment: the project's Redis; null without one. */
export function feedStoreOf(env: Env = process.env): FeedStore | null {
  const redis = projectRedisOf(env, fetch, 3_000);
  return redis ? redisFeedStore(redis, feedPrefixOf(env)) : null;
}
