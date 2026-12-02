/**
 * Where cashback keeps what it counted and what was claimed. On rxn.gg it is the project's Upstash Redis
 * (`rxn-store`) under `rxn:cashback:`; without one there is no store, and the page says cashback is not open.
 *
 *   tally:<address> → the trader's count so far (`engine/cashback.ts` `Tally`) and when it was last read
 *   claim:<id> → a claim · claims → every id · user:<address> → the trader's ids
 *   open:<address> → the trader's open claim (`SET NX`: one open claim a trader; two presses at once take one)
 *   tx:<hash> → the claim a transfer paid (`SET NX`: one transfer pays one claim)
 *   file:<YYYYMMDD> → the keys of a final day of RXN's builder file (`fillKey`), kept 120 days
 *   lock:<address> → one count of a trader at a time · hit:<kind>:<caller> → the sliding window of tries
 *
 * The store keeps no secret and no request's address: wallets are public, a caller is hashed before it is counted.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import type { CashbackClaim, Tally } from '../../engine/cashback.ts';
import { memoryRedis } from '../memory-redis.ts';
import { partnerRedisOf } from '../partners/store.ts';
import { HIT_SCRIPT, UNLOCK_SCRIPT, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { cashbackModeOf } from './flag.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const CASHBACK_PREFIX = 'rxn:cashback:';

/** How long a payout written down by mistake may be taken back. */
export const CASHBACK_UNDO_MS = 24 * 3_600_000;
const FILE_TTL_S = 120 * 86_400;

export type AskResult = 'ok' | 'open';
export type PayResult = 'ok' | 'none' | 'paid' | 'tx-used';
export type KeptTally = Readonly<{ tally: Tally; readAt: number }>;

export type CashbackStore = Readonly<{
  tally(user: string): Promise<KeptTally | null>;
  keepTally(tally: Tally, readAt: number): Promise<void>;
  /** Every trader counted so far. */
  tallies(): Promise<KeptTally[]>;
  claims(): Promise<CashbackClaim[]>;
  claimsOf(user: string): Promise<CashbackClaim[]>;
  /** A claim written down — unless the trader already has one open. */
  ask(claim: CashbackClaim): Promise<AskResult>;
  /** The operator's record of the transfer that paid a claim: once a claim, once a transfer. */
  pay(id: string, paid: Readonly<{ at: number; tx: string }>): Promise<PayResult>;
  /** A payout written down by mistake, taken back: the claim is asked again. False — no such paid claim. */
  unpay(id: string): Promise<boolean>;
  /** A final day of RXN's builder file, as the keys of its fills; null — not kept yet. */
  file(day: string): Promise<string[] | null>;
  keepFile(day: string, keys: readonly string[]): Promise<void>;
  /** One count of a trader at a time: a token, or null while another holds it. */
  lock(user: string, ms: number): Promise<string | null>;
  unlock(user: string, token: string): Promise<void>;
  /** A try counted in its window: false — over the limit, not counted. */
  hit(name: string, limit: number, windowMs: number, now: number): Promise<boolean>;
}>;

const json = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const claimOf = (raw: unknown): CashbackClaim | null => {
  const c = json<CashbackClaim>(raw);
  return c && typeof c.id === 'string' && typeof c.user === 'string' && Number.isSafeInteger(c.micro) && typeof c.at === 'number' ? c : null;
};

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

export function redisCashbackStore(call: RedisCall, prefix = CASHBACK_PREFIX): CashbackStore {
  const key = (name: string) => `${prefix}${name}`;
  const many = async <T>(keys: readonly string[], parse: (raw: unknown) => T | null): Promise<T[]> => {
    const out: T[] = [];
    for (let i = 0; i < keys.length; i += 100) {
      const values = await call(['MGET', ...keys.slice(i, i + 100)]);
      for (const v of Array.isArray(values) ? values : []) {
        const parsed = parse(v);
        if (parsed !== null) out.push(parsed);
      }
    }
    return out;
  };
  const claimsBy = async (set: string) => (await many(strings(await call(['SMEMBERS', key(set)])).map((id) => key(`claim:${id}`)), claimOf)).sort((a, b) => b.at - a.at);
  const one = async (id: string) => claimOf(await call(['GET', key(`claim:${id}`)]));
  return {
    async tally(user) {
      return json<KeptTally>(await call(['GET', key(`tally:${user.toLowerCase()}`)]));
    },
    async keepTally(tally, readAt) {
      await call(['SET', key(`tally:${tally.user}`), JSON.stringify({ tally, readAt })]);
      await call(['SADD', key('traders'), tally.user]);
    },
    async tallies() {
      return many(strings(await call(['SMEMBERS', key('traders')])).map((u) => key(`tally:${u}`)), (raw) => json<KeptTally>(raw));
    },
    claims: () => claimsBy('claims'),
    claimsOf: (user) => claimsBy(`user:${user.toLowerCase()}`),
    async ask(claim) {
      const user = claim.user.toLowerCase();
      if ((await call(['SET', key(`open:${user}`), claim.id, 'NX'])) !== 'OK') {
        // Held by a claim no longer open (a mark a stop half way left behind): let it go once, then try again.
        const held = await call(['GET', key(`open:${user}`)]);
        const was = typeof held === 'string' ? await one(held) : null;
        if (was && !was.paid) return 'open';
        await call(['DEL', key(`open:${user}`)]);
        if ((await call(['SET', key(`open:${user}`), claim.id, 'NX'])) !== 'OK') return 'open';
      }
      await call(['SET', key(`claim:${claim.id}`), JSON.stringify({ id: claim.id, user, micro: claim.micro, at: claim.at })]);
      await call(['SADD', key('claims'), claim.id]);
      await call(['SADD', key(`user:${user}`), claim.id]);
      return 'ok';
    },
    async pay(id, paid) {
      const claim = await one(id);
      if (!claim) return 'none';
      if (claim.paid) return 'paid';
      const tx = paid.tx.toLowerCase();
      if ((await call(['SET', key(`tx:${tx}`), id, 'NX'])) !== 'OK') return 'tx-used';
      await call(['SET', key(`claim:${id}`), JSON.stringify({ ...claim, paid: { at: paid.at, tx } })]);
      if ((await call(['GET', key(`open:${claim.user}`)])) === id) await call(['DEL', key(`open:${claim.user}`)]);
      return 'ok';
    },
    async unpay(id) {
      const claim = await one(id);
      if (!claim?.paid) return false;
      const { paid, ...asked } = claim;
      await call(['SET', key(`claim:${id}`), JSON.stringify(asked)]);
      await call(['DEL', key(`tx:${paid.tx}`)]);
      // Open again — unless the trader made another claim meanwhile: then this one waits as asked beside it.
      await call(['SET', key(`open:${claim.user}`), id, 'NX']);
      return true;
    },
    async file(day) {
      const kept = json<string[]>(await call(['GET', key(`file:${day}`)]));
      return Array.isArray(kept) ? kept : null;
    },
    async keepFile(day, keys) {
      await call(['SET', key(`file:${day}`), JSON.stringify(keys), 'EX', FILE_TTL_S]);
    },
    async lock(user, ms) {
      const token = randomBytes(8).toString('hex');
      return (await call(['SET', key(`lock:${user.toLowerCase()}`), `${token}|${Date.now() + ms}`, 'NX', 'PX', ms])) === 'OK' ? token : null;
    },
    async unlock(user, token) {
      await call(['EVAL', UNLOCK_SCRIPT, 1, key(`lock:${user.toLowerCase()}`), token]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
  };
}

let fixtures: CashbackStore | null = null;

/**
 * The store here: the project's Redis (production's own keys; a preview or a machine of one's own apart), claims in
 * memory under `fixtures`, or none — cashback off, or no Redis.
 */
export function cashbackStoreOf(env: Env = process.env): CashbackStore | null {
  const mode = cashbackModeOf(env);
  if (mode === 'off') return null;
  if (mode === 'fixtures') return (fixtures ??= redisCashbackStore(memoryRedis().call));
  const redis = partnerRedisOf(env);
  return redis ? redisCashbackStore(redis, env.VERCEL_ENV === 'production' ? CASHBACK_PREFIX : `${CASHBACK_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`) : null;
}
