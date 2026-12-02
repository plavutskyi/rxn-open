/**
 * Where the communities' competitions live: each competition the operator made, the wallets that joined it by
 * signature, and each one's last reading from Hyperliquid (the cache the table is drawn from). On rxn.gg it is the
 * project's Upstash Redis under `rxn:competitions:` — a preview or a machine of one's own on the same database keeps
 * apart under its own name, as the partners' store does.
 *
 * The switch is `RXN_COMPETITIONS`: `open` — rxn.gg/c/<code> and its «Join» answer (with a Redis); anything else — they
 * are the site's 404 and the docs say «Building». The admin reads and writes the store whenever there is a Redis,
 * so a competition can be made before the pages open. `fixtures` — made-up competitions in memory, open, never on a
 * deployment (as the partners' and the admin's fixtures).
 *
 * The store keeps public addresses only: who joined (lower case), when, and what Hyperliquid shows of them. A caller's
 * address is hashed before it is counted (`http.ts`). What must hold at once holds in one script: a join takes a place
 * only while there is one and never for a wallet that left after the start (`JOIN_SCRIPT`: leaving and joining again would
 * wipe a bad start), a reading is written only for a wallet still in (`KEEP_SCRIPT`: one that left has no row, as the
 * privacy policy says — only that it left is kept, so it cannot come back), and Hyperliquid's weight is spent from one
 * budget a minute for every competition and every join (`SPEND_SCRIPT`, `REFUND_SCRIPT`).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import type { Account, Tally } from '../../engine/competition.ts';
import type { CupFigures, CupFold } from '../../engine/cup.ts';
import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { parseCompetition, type Competition } from './model.ts';
import { seedFixtures } from './fixtures.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** The most wallets one competition takes: each is read from Hyperliquid in turn, and the venue's weight is shared. */
export const MAX_MEMBERS = 300;

export type Member = Readonly<{ address: string; at: number }>;

/**
 * How far a wallet's lists are read (`engine/competition.ts` `Tally`): from `from`, its counted period's first millisecond.
 * A team of the Community Cup also folds the same fills into the cup's own reading (`cup`, `engine/cup.ts` `foldCup`).
 */
export type Progress = Readonly<{ from: number; fills: Tally; funding: Tally; cup?: CupFold }>;

/**
 * A wallet's reading: its account as of `readAt` (null — never read whole yet), how far its lists are read now, the last
 * read that did not answer (`failedAt`), and `final` — read whole after the end: never read again. A team of the Community
 * Cup keeps the cup's figures of the same reading too (`cup`).
 */
export type Reading = Readonly<{ readAt: number; account: Account | null; progress?: Progress; failedAt?: number; final?: boolean; cup?: CupFigures }>;

export interface CompetitionStore {
  /** Every competition, the newest first. */
  list(): Promise<readonly Competition[]>;
  get(code: string): Promise<Competition | null>;
  /** A new competition: `taken` — that word is another's. */
  create(c: Competition): Promise<'ok' | 'taken'>;
  /** No new people from now; the table stays. */
  close(code: string, at: number): Promise<boolean>;
  /**
   * Its days moved (a team of the Community Cup that has not started, moved with the cup): its people stay; a reading made
   * for the old days starts again from the new first one (`read.ts`); the wallets that left «after the start» — of days
   * that never started — may join again: the new start is the one that counts. False — no such competition.
   */
  move(code: string, from: string, to: string): Promise<boolean>;
  /** A competition made by mistake, gone with its people and readings. */
  remove(code: string): Promise<boolean>;
  /** A signed join, once per wallet, all at once: `full` — the competition holds `MAX_MEMBERS`; `left` — it left after the start. */
  join(code: string, address: string, at: number): Promise<'ok' | 'full' | 'left'>;
  /** A signed leave: the wallet and its reading gone; `barred` — after the start, so it cannot join again. */
  leave(code: string, address: string, barred: boolean): Promise<void>;
  /** Whether a wallet left after the start. */
  hasLeft(code: string, address: string): Promise<boolean>;
  members(code: string): Promise<readonly Member[]>;
  /** Whether a wallet is in. */
  isMember(code: string, address: string): Promise<boolean>;
  readings(code: string): Promise<Readonly<Record<string, Reading>>>;
  /** Readings written for the wallets still in, at once; a wallet that left in the meantime gets none. */
  putReadings(code: string, readings: Readonly<Record<string, Reading>>): Promise<void>;
  /** Whether a caller may make one more request of this kind now (`limit` in `windowMs`). */
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** A turn that only one may take in `ms` (a refresh of a table): true for the one that took it. */
  turn(name: string, ms: number): Promise<boolean>;
  /**
   * `weight` of this minute's budget of a pool — `read` (the tables) or `join` (the join checks, apart, so a crowd of joins
   * cannot stop the tables) — all of it or none: the minute's key when granted, null when it would go over `limit`.
   */
  spend(weight: number, limit: number, now: number, pool?: BudgetPool): Promise<string | null>;
  /** What a call did not use, back to the minute it was taken from. */
  refund(minute: string, weight: number): Promise<void>;
}

/**
 * A join takes a place only while one is free and never for a wallet that left after the start; the wallet already in
 * stays in. KEYS: members, the wallets that left; ARGV: wallet, when, the most. 1 — in, 0 — full, 2 — it left.
 */
export const JOIN_SCRIPT = `-- rxncomp:join
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 1 then return 1 end
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then return 2 end
if redis.call('HLEN', KEYS[1]) >= tonumber(ARGV[3]) then return 0 end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
return 1`;

/** Readings for the wallets still in. KEYS: members, readings; ARGV: wallet, reading, wallet, reading… */
export const KEEP_SCRIPT = `-- rxncomp:keep
local kept = 0
for i = 1, #ARGV, 2 do
  if redis.call('HEXISTS', KEYS[1], ARGV[i]) == 1 then
    redis.call('HSET', KEYS[2], ARGV[i], ARGV[i + 1])
    kept = kept + 1
  end
end
return kept`;

/** A minute's weight, all or none. KEYS: the minute; ARGV: weight, limit, how long the key lives. */
export const SPEND_SCRIPT = `-- rxncomp:spend
local used = redis.call('INCRBY', KEYS[1], ARGV[1])
if used == tonumber(ARGV[1]) then redis.call('PEXPIRE', KEYS[1], ARGV[3]) end
if used > tonumber(ARGV[2]) then
  redis.call('DECRBY', KEYS[1], ARGV[1])
  return 0
end
return 1`;

/** What a call did not use, back to its minute — only while the minute's key lives: a gone key is not made again below zero. */
export const REFUND_SCRIPT = `-- rxncomp:refund
if redis.call('EXISTS', KEYS[1]) == 1 then return redis.call('DECRBY', KEYS[1], ARGV[1]) end
return 0`;

export type BudgetPool = 'read' | 'join';
const minuteOf = (now: number, pool: BudgetPool) => `budget:${pool}:${Math.floor(now / 60_000)}`;

export const COMPETITIONS_PREFIX = 'rxn:competitions:';

const parse = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as T;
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
  return raw && typeof raw === 'object' ? Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string') : [];
};

const ADDRESS = /^0x[0-9a-f]{40}$/;

/**
 * The competitions in Redis. Every key under the prefix:
 *
 *   c:<code> → the competition (JSON) · codes → the set of codes
 *   m:<code> → hash: wallet → when it joined · s:<code> → hash: wallet → its last reading (JSON)
 *   left:<code> → the wallets that left after the start (a set: they cannot join again)
 *   hit:<kind>:<caller> → the sliding window (`HIT_SCRIPT`, as the partners') · turn:<name> → a refresh's turn (PX)
 *   budget:<pool>:<minute> → Hyperliquid's weight spent that minute: `read` by every table, `join` by every join check
 *
 * A code is taken with `SET NX`: two competitions at once cannot hold one word.
 */
export function redisCompetitionStore(call: RedisCall, prefix = COMPETITIONS_PREFIX): CompetitionStore {
  const key = (name: string) => `${prefix}${name}`;
  const store: CompetitionStore = {
    async list() {
      const codes = await call(['SMEMBERS', key('codes')]);
      const list = Array.isArray(codes) ? codes.filter((c): c is string => typeof c === 'string') : [];
      if (!list.length) return [];
      const raw = await call(['MGET', ...list.map((c) => key(`c:${c}`))]);
      return (Array.isArray(raw) ? raw : [])
        .map((v) => parseCompetition(parse(v)))
        .filter((c): c is Competition => c !== null)
        .sort((a, b) => b.at - a.at || (a.code < b.code ? -1 : 1));
    },
    async get(code) {
      return parseCompetition(parse(await call(['GET', key(`c:${code}`)])));
    },
    async create(c) {
      if ((await call(['SET', key(`c:${c.code}`), JSON.stringify(c), 'NX'])) !== 'OK') return 'taken';
      await call(['SADD', key('codes'), c.code]);
      return 'ok';
    },
    async close(code, at) {
      const c = await store.get(code);
      if (!c) return false;
      if (c.closedAt === null) await call(['SET', key(`c:${code}`), JSON.stringify({ ...c, closedAt: at })]);
      return true;
    },
    async move(code, from, to) {
      const c = await store.get(code);
      if (!c) return false;
      await call(['SET', key(`c:${code}`), JSON.stringify({ ...c, from, to })]);
      await call(['DEL', key(`left:${code}`)]);
      return true;
    },
    async remove(code) {
      const gone = Number(await call(['DEL', key(`c:${code}`), key(`m:${code}`), key(`s:${code}`), key(`left:${code}`)])) > 0;
      await call(['SREM', key('codes'), code]);
      return gone;
    },
    async join(code, address, at) {
      const r = Number(await call(['EVAL', JOIN_SCRIPT, 2, key(`m:${code}`), key(`left:${code}`), address.toLowerCase(), String(at), MAX_MEMBERS]));
      return r === 1 ? 'ok' : r === 2 ? 'left' : 'full';
    },
    async leave(code, address, barred) {
      const wallet = address.toLowerCase();
      if (barred) await call(['SADD', key(`left:${code}`), wallet]);
      await call(['HDEL', key(`m:${code}`), wallet]);
      await call(['HDEL', key(`s:${code}`), wallet]);
    },
    async members(code) {
      return pairsOf(await call(['HGETALL', key(`m:${code}`)]))
        .filter(([a, at]) => ADDRESS.test(a) && Number.isFinite(Number(at)))
        .map(([address, at]) => ({ address, at: Number(at) }))
        .sort((a, b) => a.at - b.at || (a.address < b.address ? -1 : 1));
    },
    async isMember(code, address) {
      return Number(await call(['HEXISTS', key(`m:${code}`), address.toLowerCase()])) === 1;
    },
    async hasLeft(code, address) {
      return Number(await call(['SISMEMBER', key(`left:${code}`), address.toLowerCase()])) === 1;
    },
    async readings(code) {
      const out: Record<string, Reading> = {};
      for (const [address, raw] of pairsOf(await call(['HGETALL', key(`s:${code}`)]))) {
        const r = parse<Reading>(raw);
        if (ADDRESS.test(address) && r && typeof r.readAt === 'number' && r.account !== undefined) out[address] = r;
      }
      return out;
    },
    async putReadings(code, readings) {
      const pairs = Object.entries(readings).flatMap(([a, r]) => [a.toLowerCase(), JSON.stringify(r)]);
      if (pairs.length) await call(['EVAL', KEEP_SCRIPT, 2, key(`m:${code}`), key(`s:${code}`), ...pairs]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
    async turn(name, ms) {
      return (await call(['SET', key(`turn:${name}`), '1', 'NX', 'PX', ms])) === 'OK';
    },
    async spend(weight, limit, now, pool = 'read') {
      const minute = minuteOf(now, pool);
      return Number(await call(['EVAL', SPEND_SCRIPT, 1, key(minute), weight, limit, 120_000])) === 1 ? minute : null;
    },
    async refund(minute, weight) {
      if (weight > 0) await call(['EVAL', REFUND_SCRIPT, 1, key(minute), weight]);
    },
  };
  return store;
}

/** A store in memory, as the Redis one answers: the tests', and the fixtures' with made-up competitions. */
export function memoryCompetitionStore(clock: () => number = Date.now): CompetitionStore {
  const competitions = new Map<string, Competition>();
  const members = new Map<string, Map<string, number>>();
  const readings = new Map<string, Map<string, Reading>>();
  const left = new Map<string, Set<string>>();
  const hits = new Map<string, number[]>();
  const turns = new Map<string, number>();
  const spent = new Map<string, number>();
  const of = <T>(m: Map<string, Map<string, T>>, code: string) => m.get(code) ?? m.set(code, new Map()).get(code)!;
  return {
    async list() {
      return [...competitions.values()].sort((a, b) => b.at - a.at || (a.code < b.code ? -1 : 1));
    },
    async get(code) {
      return competitions.get(code) ?? null;
    },
    async create(c) {
      if (competitions.has(c.code)) return 'taken';
      competitions.set(c.code, c);
      return 'ok';
    },
    async close(code, at) {
      const c = competitions.get(code);
      if (!c) return false;
      if (c.closedAt === null) competitions.set(code, { ...c, closedAt: at });
      return true;
    },
    async move(code, from, to) {
      const c = competitions.get(code);
      if (!c) return false;
      competitions.set(code, { ...c, from, to });
      left.delete(code);
      return true;
    },
    async remove(code) {
      const gone = competitions.delete(code);
      members.delete(code);
      readings.delete(code);
      left.delete(code);
      return gone;
    },
    async join(code, address, at) {
      const m = of(members, code);
      const wallet = address.toLowerCase();
      if (m.has(wallet)) return 'ok';
      if (left.get(code)?.has(wallet)) return 'left';
      if (m.size >= MAX_MEMBERS) return 'full';
      m.set(wallet, at);
      return 'ok';
    },
    async leave(code, address, barred) {
      if (barred) left.set(code, (left.get(code) ?? new Set()).add(address.toLowerCase()));
      of(members, code).delete(address.toLowerCase());
      of(readings, code).delete(address.toLowerCase());
    },
    async members(code) {
      return [...of(members, code)].map(([address, at]) => ({ address, at })).sort((a, b) => a.at - b.at || (a.address < b.address ? -1 : 1));
    },
    async isMember(code, address) {
      return of(members, code).has(address.toLowerCase());
    },
    async hasLeft(code, address) {
      return left.get(code)?.has(address.toLowerCase()) ?? false;
    },
    async readings(code) {
      return Object.fromEntries(of(readings, code));
    },
    async putReadings(code, fresh) {
      const r = of(readings, code);
      const m = of(members, code);
      for (const [a, reading] of Object.entries(fresh)) if (m.has(a.toLowerCase())) r.set(a.toLowerCase(), reading);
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
    async turn(name, ms) {
      const now = clock();
      if ((turns.get(name) ?? 0) > now) return false;
      turns.set(name, now + ms);
      return true;
    },
    async spend(weight, limit, now, pool = 'read') {
      const minute = minuteOf(now, pool);
      const used = (spent.get(minute) ?? 0) + weight;
      if (used > limit) return null;
      spent.set(minute, used);
      return minute;
    },
    async refund(minute, weight) {
      if (weight > 0 && spent.has(minute)) spent.set(minute, Math.max(0, spent.get(minute)! - weight));
    },
  };
}

/** One fixtures store for the whole process: the admin's form and the page read the same one (as the partners' fixtures). */
const FIXTURES = Symbol.for('rxn-competitions-fixtures');
function fixtureStore(): CompetitionStore {
  const held = globalThis as unknown as Record<symbol, CompetitionStore | undefined>;
  if (!held[FIXTURES]) {
    const store = memoryCompetitionStore();
    void seedFixtures(store, Date.now());
    held[FIXTURES] = store;
  }
  return held[FIXTURES]!;
}

/** Any deployment — production or a preview — where made-up figures must never show. */
const deployed = (env: Env) => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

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

/** Whether the made-up competitions stand here: asked for, and not on a deployment. */
export const fixturesHere = (env: Env = process.env): boolean => env.RXN_COMPETITIONS?.trim() === 'fixtures' && !deployed(env);

/**
 * The store the admin writes: the project's Redis whenever there is one (the pages may still be closed), the
 * fixtures when asked for off a deployment — or when the desk itself shows fixtures — else none.
 */
export function competitionStoreOf(env: Env = process.env, deskFixtures = false): CompetitionStore | null {
  if (fixturesHere(env) || (deskFixtures && !deployed(env))) return fixtureStore();
  const redis = redisOf(env);
  return redis ? redisCompetitionStore(redis, env.VERCEL_ENV === 'production' ? COMPETITIONS_PREFIX : `${COMPETITIONS_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`) : null;
}

/** Whether rxn.gg/c/<code> and its «Join» answer: `RXN_COMPETITIONS=open` with a Redis, or the fixtures off a deployment. */
export function competitionsOpen(env: Env = process.env): boolean {
  if (fixturesHere(env)) return true;
  return env.RXN_COMPETITIONS?.trim() === 'open' && redisOf(env) !== null;
}

/** The store the public pages read: none while they are closed. */
export function openCompetitionStore(env: Env = process.env): CompetitionStore | null {
  return competitionsOpen(env) ? competitionStoreOf(env) : null;
}
