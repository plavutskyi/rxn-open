/**
 * Where the RXN Cup keeps what it counted. On rxn.gg it is the project's Upstash Redis under `rxn:cup-pool:`,
 * one season apart from another by its first day; without one there is no store, and the cup is off.
 *
 *   <from>:joined:<address> → the wallet's signed join: which cup (RXN's, or a community's code) and when · <from>:joins →
 *     every wallet that joined · seasons → every season anyone joined. All three written at once by one script
 *     (`JOIN_SCRIPT`): one cup a wallet a season, for good, never past the ceiling. The join is the one record of a
 *     wallet's time in the cup: cashback reads it too (`lib/cup-pool/pause.ts`), so a wallet is either in the cup — its
 *     fills earning the pool — or not, never both nor neither
 *   <from>:closed → when the season's cup was closed for good and when that was written (`SET NX`: the first close
 *     stands) — by the word `closed` (`pause.ts`): the wallets are read up to it, and nothing after
 *   <from>:w:<address> → a wallet's season so far (`engine/cup-pool.ts` `CupTally`), the terms it is counted at, the last
 *     fill read, the verdicts of its orders, why its preliminary fills are, and whether its history could be read whole
 *   <from>:board:<cup> → the board the clock last drew for a cup (`board.ts`): what a page shows, one read
 *   assets → the venue's market ids (`engine/fill-proof.ts` `AssetTables`), kept an hour
 *   nonce:<nonce> → a signed join taken once · <from>:lock:<name> → one reading at a time; `turn` — one turn a minute
 *   hit:<name> → the sliding window of tries · hl-weight → what the cup spent of Hyperliquid's weight this minute
 *
 * The store keeps no secret and no request's address: wallets are public, a caller is hashed before it is counted.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import type { CupTally, Terms } from '../../engine/cup-pool.ts';
import { memoryRedis } from '../memory-redis.ts';
import { partnerRedisOf } from '../partners/store.ts';
import { memoryWindow, redisWindow, type Window } from '../v1/window.ts';
import { HIT_SCRIPT, UNLOCK_SCRIPT, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { cupPoolModeOf, cupPoolSetupOf } from './flag.ts';
import { CUP_POOL_PREFIX, cupPoolPrefixOf } from './weight.ts';

type Env = Readonly<Record<string, string | undefined>>;

/**
 * A wallet's signed join: the cup it plays in (null — RXN's own, else a community's code), when it signed, and the share of
 * RXN's fee its words named (`shareBps`): what its fills count at should the share here be taken away.
 */
export type Joined = Readonly<{ address: string; cup: string | null; at: number; shareBps?: number }>;

/**
 * Why a fill is preliminary: its order placed before the wallet's latest transactions began (`window`), two transactions
 * that match (`twice`), an action that is not an order — a modify, a TWAP (`moved`), no transaction found (`unread`), or
 * the venue never answered for it (`unanswered`: `read.ts` `STUCK_TRIES`).
 */
export type UnprovenWhy = 'window' | 'twice' | 'moved' | 'unread' | 'unanswered';
export const UNPROVEN_WHY: readonly UnprovenWhy[] = ['window', 'twice', 'moved', 'unread', 'unanswered'];

/** A wallet as the cup keeps it. */
export type KeptWallet = Readonly<{
  tally: CupTally;
  /** The terms it is counted at now: terms that change count from then on. */
  terms: Terms;
  /** When its fills were last read (-1 — never), and when a reading of it last failed. */
  readAt: number;
  /** When a reading of it last ran, whether or not it got anywhere: the line goes by it. */
  triedAt: number;
  failAt: number | null;
  /** The last fill read (its moment and id), or null: the next reading starts at it and checks the venue still serves it. */
  anchor: Readonly<{ at: number; tid: number }> | null;
  /** The verdict each order's placing transaction gave (`engine/fill-proof.ts`), by its id: each order is proven once. */
  orders: Readonly<Record<string, 'rxn' | 'not'>>;
  /** Volume of its preliminary fills by why (`UnprovenWhy`), micro-USDC: the page says it. */
  why: Readonly<Partial<Record<UnprovenWhy, number>>>;
  /** Its transactions outran the explorer's window between the last two readings: it is read again sooner. */
  busy: boolean;
  /** False once the reading may have missed fills the venue no longer serves: the wallet takes no place. */
  complete: boolean;
  /** How many fills its last reading's first page held: the next reading reserves Hyperliquid's weight by it. */
  rows?: number;
  /** The fill whose proof the venue could not give (`read.ts` `STUCK_TRIES`): since when, and how many readings tried. */
  stuck?: Readonly<{ tid: number; since: number; tries: number }> | null;
}>;

export type JoinResult = 'ok' | 'other' | 'full';

/**
 * A join, whole or not at all: the record (`SET` only where none is), the wallet in the season's set and the season in the
 * list of seasons — or `other` (the record names another cup), or `full` (the ceiling reached, nothing written).
 * KEYS: joined, joins, seasons · ARGV: the record, the address, the record's own words for its cup, the ceiling, the season.
 */
export const JOIN_SCRIPT = `-- rxncup:join
local was = redis.call('GET', KEYS[1])
if was then
  if not string.find(was, ARGV[3], 1, true) then return 'other' end
else
  if redis.call('SCARD', KEYS[2]) >= tonumber(ARGV[4]) then return 'full' end
  redis.call('SET', KEYS[1], ARGV[1])
end
redis.call('SADD', KEYS[2], ARGV[2])
redis.call('SADD', KEYS[3], ARGV[5])
return 'ok'`;

/** A season's cup closed for good: at which moment, and when that was written. */
export type Closing = Readonly<{ at: number; written: number }>;

/** Each season's cup as cashback and the clock read it, whatever the switch says: joins and the close. */
export type CupSeasons = Readonly<{
  /** Every season anyone joined. */
  seasons(): Promise<string[]>;
  joined(season: string, address: string): Promise<Joined | null>;
  /** When the season's cup was closed for good (null — it was not), and closing it: the first close stands. */
  closed(season: string): Promise<Closing | null>;
  close(season: string, at: number, written: number): Promise<Closing>;
}>;

const moment = (raw: unknown): number | null => {
  const at = Number(raw);
  return raw !== null && raw !== undefined && raw !== '' && Number.isSafeInteger(at) && at >= 0 ? at : null;
};

/** A close read back: `<at>:<written>`; null — none, or not one. */
const closingOf = (raw: unknown): Closing | null => {
  if (typeof raw !== 'string') return null;
  const [a, w] = raw.split(':');
  const at = moment(a);
  const written = moment(w);
  return at !== null && written !== null ? { at, written } : null;
};

export function redisCupSeasons(call: RedisCall, prefix: string): CupSeasons {
  const key = (name: string) => `${prefix}${name}`;
  const seasons: CupSeasons = {
    async seasons() {
      const members = await call(['SMEMBERS', key('seasons')]);
      return (Array.isArray(members) ? members : []).filter((m): m is string => typeof m === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m)).sort();
    },
    async joined(season, address) {
      const a = address.toLowerCase();
      const record = joinedOf(await call(['GET', key(`${season}:joined:${a}`)]));
      // In the cup only when the whole join was written: the record and the season's set.
      return record && Number(await call(['SISMEMBER', key(`${season}:joins`), a])) === 1 ? record : null;
    },
    async closed(season) {
      return closingOf(await call(['GET', key(`${season}:closed`)]));
    },
    async close(season, at, written) {
      await call(['SET', key(`${season}:closed`), `${Math.floor(at)}:${Math.floor(written)}`, 'NX']);
      return closingOf(await call(['GET', key(`${season}:closed`)])) ?? { at: Math.floor(at), written: Math.floor(written) };
    },
  };
  return seasons;
}

export type CupPoolStore = Readonly<{
  /**
   * A join written down: `other` — the wallet already plays in another cup this season (it stays there); `full` — `max`
   * wallets were in already (a new one is taken back at once, so two joins at the same moment never pass the ceiling).
   */
  join(joined: Joined, max?: number): Promise<JoinResult>;
  joined(address: string): Promise<Joined | null>;
  wallet(address: string): Promise<KeptWallet | null>;
  keep(address: string, kept: KeptWallet): Promise<void>;
  /** How many wallets joined this season. */
  joinedCount(): Promise<number>;
  /** When this season's cup was closed for good (`CupSeasons`): null — it was not. */
  season: Readonly<{ closed(): Promise<number | null> }>;
  /** Every wallet that joined, its join and what is kept of it (null — never read). */
  all(): Promise<ReadonlyArray<Readonly<{ address: string; joined: Joined; kept: KeptWallet | null }>>>;
  /** The board the clock last drew for a cup (`main` — RXN's own), and keeping one. */
  board<T>(cup: string): Promise<T | null>;
  keepBoard(cup: string, board: unknown): Promise<void>;
  /** A signed message taken once: false — it was taken before. */
  once(nonce: string, ms: number): Promise<boolean>;
  /** A value kept a while (`assets`), and keeping one. */
  kept<T>(name: string): Promise<T | null>;
  keepFor(name: string, value: unknown, seconds: number): Promise<void>;
  /** A token, or null while another holds the name. */
  lock(name: string, ms: number): Promise<string | null>;
  unlock(name: string, token: string): Promise<void>;
  /** A try counted in its window: false — over the limit, not counted. */
  hit(name: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** Hyperliquid's weight the cup spends, by the minute. */
  weight: Window;
}>;

const ADDRESS = /^0x[0-9a-f]{40}$/;

const json = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

/** A join read back whole; null — not one. */
export function joinedOf(raw: unknown): Joined | null {
  const j = json<Joined>(raw);
  return j && typeof j.address === 'string' && ADDRESS.test(j.address) && (j.cup === null || typeof j.cup === 'string') && Number.isFinite(j.at) ? j : null;
}

/** A kept wallet read back whole; null — not one (a key written by another version is read again from the start). */
export function keptOf(raw: unknown): KeptWallet | null {
  const k = json<KeptWallet>(raw);
  const t = k?.tally;
  if (!k || !t || typeof t.user !== 'string' || !Number.isFinite(t.through) || !Number.isFinite(t.from) || !Array.isArray(t.edge)) return null;
  if (!t.dayVolume || typeof t.dayVolume !== 'object' || !t.dayPool || typeof t.dayPool !== 'object' || !(t.firstAt === null || Number.isFinite(t.firstAt))) return null;
  for (const n of [t.fills, t.volumeMicro, t.rxnMicro, t.cashbackMicro, t.partnerMicro, t.poolMicro, t.unprovenMicro, t.peakMicro, t.drawdownMicro]) if (!Number.isSafeInteger(n) || n < 0) return null;
  if (!Number.isSafeInteger(t.pnlMicro)) return null;
  if (!k.terms || !Number.isSafeInteger(k.terms.shareBps) || !Number.isSafeInteger(k.terms.partnerBps) || !(k.terms.cashback === undefined || typeof k.terms.cashback === 'boolean') || !Number.isFinite(k.readAt) || !Number.isFinite(k.triedAt)) return null;
  if (typeof k.complete !== 'boolean' || typeof k.busy !== 'boolean' || !k.orders || typeof k.orders !== 'object' || !k.why || typeof k.why !== 'object') return null;
  if (!(k.anchor === null || (k.anchor && Number.isFinite(k.anchor.at) && Number.isFinite(k.anchor.tid)))) return null;
  return k;
}

export function redisCupPoolStore(call: RedisCall, prefix: string, season: string, weight: Window = redisWindow(call, prefix)): CupPoolStore {
  const key = (name: string) => `${prefix}${name}`;
  const own = (name: string) => key(`${season}:${name}`);
  const seasons = redisCupSeasons(call, prefix);
  return {
    async join(j, max = Number.POSITIVE_INFINITY) {
      const a = j.address.toLowerCase();
      const written = JSON.stringify({ address: a, cup: j.cup, at: j.at, ...(j.shareBps === undefined ? {} : { shareBps: j.shareBps }) });
      const ceiling = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : 1_000_000_000;
      const said = await call(['EVAL', JOIN_SCRIPT, 3, own(`joined:${a}`), own('joins'), key('seasons'), written, a, `"cup":${JSON.stringify(j.cup)}`, ceiling, season]);
      if (said === 'ok' || said === 'other' || said === 'full') return said;
      throw new Error('the join was not answered');
    },
    async joinedCount() {
      return Number(await call(['SCARD', own('joins')])) || 0;
    },
    async joined(address) {
      return seasons.joined(season, address);
    },
    season: {
      closed: async () => (await seasons.closed(season))?.at ?? null,
    },
    async wallet(address) {
      return keptOf(await call(['GET', own(`w:${address.toLowerCase()}`)]));
    },
    async keep(address, kept) {
      await call(['SET', own(`w:${address.toLowerCase()}`), JSON.stringify(kept)]);
    },
    async all() {
      const members = await call(['SMEMBERS', own('joins')]);
      const addresses = (Array.isArray(members) ? members : []).filter((m): m is string => typeof m === 'string' && ADDRESS.test(m)).sort();
      const out: { address: string; joined: Joined; kept: KeptWallet | null }[] = [];
      for (let i = 0; i < addresses.length; i += 50) {
        const slice = addresses.slice(i, i + 50);
        const values = await call(['MGET', ...slice.flatMap((a) => [own(`joined:${a}`), own(`w:${a}`)])]);
        slice.forEach((address, j) => {
          const joined = joinedOf(Array.isArray(values) ? values[2 * j] : null);
          if (joined) out.push({ address, joined, kept: keptOf(Array.isArray(values) ? values[2 * j + 1] : null) });
        });
      }
      return out;
    },
    async board<T>(cup: string) {
      return json<T>(await call(['GET', own(`board:${cup}`)]));
    },
    async keepBoard(cup, board) {
      await call(['SET', own(`board:${cup}`), JSON.stringify(board)]);
    },
    async once(nonce, ms) {
      return (await call(['SET', key(`nonce:${nonce}`), '1', 'NX', 'PX', Math.max(1, Math.floor(ms))])) === 'OK';
    },
    async kept<T>(name: string) {
      return json<T>(await call(['GET', key(name)]));
    },
    async keepFor(name, value, seconds) {
      await call(['SET', key(name), JSON.stringify(value), 'EX', Math.max(1, Math.round(seconds))]);
    },
    async lock(name, ms) {
      const token = randomBytes(8).toString('hex');
      return (await call(['SET', own(`lock:${name}`), token, 'NX', 'PX', Math.max(1, Math.floor(ms))])) === 'OK' ? token : null;
    },
    async unlock(name, token) {
      await call(['EVAL', UNLOCK_SCRIPT, 1, own(`lock:${name}`), token]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
    weight,
  };
}

/** A store in memory: the tests', and the made-up season's on a machine of one's own. */
/** A season's store, every season's reader and the raw calls, over one Redis in memory (a test, a made-up season). */
export function memoryCupPool(season: string, clock: () => number = Date.now): Readonly<{ store: CupPoolStore; seasons: CupSeasons; call: RedisCall }> {
  const { call } = memoryRedis(clock);
  return { store: redisCupPoolStore(call, CUP_POOL_PREFIX, season, memoryWindow()), seasons: redisCupSeasons(call, CUP_POOL_PREFIX), call };
}

export const memoryCupPoolStore = (season: string, clock: () => number = Date.now): CupPoolStore => memoryCupPool(season, clock).store;

let fixtures: { season: string; store: CupPoolStore } | null = null;

/** The store here for the season on: the project's Redis, the made-up one in memory under `fixtures`, or none — off, or no Redis. */
export function cupPoolStoreOf(env: Env = process.env, now = Date.now()): CupPoolStore | null {
  const setup = cupPoolSetupOf(env, now);
  if (!setup) return null;
  if (cupPoolModeOf(env) === 'fixtures') {
    if (fixtures?.season !== setup.from) fixtures = { season: setup.from, store: memoryCupPoolStore(setup.from) };
    return fixtures.store;
  }
  const redis = partnerRedisOf(env);
  return redis ? redisCupPoolStore(redis, cupPoolPrefixOf(env), setup.from) : null;
}

/** A season's store here, whatever the switch says: the project's Redis; none without one, or under `fixtures`. */
export function cupPoolStoreFor(env: Env, season: string): CupPoolStore | null {
  if (cupPoolModeOf(env) === 'fixtures') return null;
  const redis = partnerRedisOf(env);
  return redis ? redisCupPoolStore(redis, cupPoolPrefixOf(env), season) : null;
}

/**
 * Every season's cup here as cashback and the clock read it, whatever the switch says: the project's Redis under the cup's
 * own keys; none without Redis, or under `fixtures` (a made-up season moves no cashback).
 */
export function cupSeasonsOf(env: Env = process.env): CupSeasons | null {
  if (cupPoolModeOf(env) === 'fixtures') return null;
  const redis = partnerRedisOf(env);
  return redis ? redisCupSeasons(redis, cupPoolPrefixOf(env)) : null;
}
