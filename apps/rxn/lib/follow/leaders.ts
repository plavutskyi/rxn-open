/**
 * Where «Follow» keeps the leaders' own word: each account's signed «Copyable» (`engine/copyable.ts`) and the
 * moment it withdrew it. On rxn.gg it is the project's Redis under `rxn:follow:`, beside the agents'; it keeps no secret —
 * a «Copyable» is the leader's own public signature, an account is public.
 *
 * - **One word an account**: a new «Copyable» replaces the one before it (another agent, more days); a withdrawal stands
 *   for every word signed before it, and a word signed after it opens the account again.
 * - **A leader of an agent runs it**: «Copyable» for agent n is taken only from an account with a run of that agent signed
 *   in the agents' store — nobody lists themselves under Trend Rider without running it. 0 — a trader of their own.
 * - **A list to follow**: the leaders of one agent, or one leader by address; a withdrawn or ended word is not listed.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { copyableLive, copyableProblem, type SignedCopyable } from '../../engine/copyable.ts';
import { partnerRedisOf } from '../partners/store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const FOLLOW_PREFIX = 'rxn:follow:';
/** Leaders listed for one agent at most: the window shows the first of them by when they said it. */
export const LEADERS_LISTED = 50;

export type LeaderEntry = Readonly<{ copyable: SignedCopyable; withdrawnAt: number | null }>;

export interface LeaderStore {
  /** A leader's word, kept — replacing theirs before it. */
  put(copyable: SignedCopyable): Promise<void>;
  /** A leader's withdrawal from this moment. */
  withdraw(leader: string, at: number): Promise<void>;
  /** One leader's entry, whatever its standing; null — never said. */
  leader(address: string): Promise<LeaderEntry | null>;
  /** Every entry of an agent's leaders (0 — the traders'). */
  ofAgent(agent: number): Promise<readonly LeaderEntry[]>;
}

const parse = (raw: unknown): LeaderEntry | null => {
  if (typeof raw !== 'string') return null;
  try {
    const e = JSON.parse(raw) as LeaderEntry;
    return e && e.copyable && copyableProblem(e.copyable) === null ? e : null;
  } catch {
    return null;
  }
};

export function memoryLeaderStore(seed: readonly LeaderEntry[] = []): LeaderStore {
  const leaders = new Map<string, LeaderEntry>(seed.map((e) => [e.copyable.leader, e]));
  return {
    async put(copyable) {
      leaders.set(copyable.leader, { copyable, withdrawnAt: leaders.get(copyable.leader)?.withdrawnAt ?? null });
    },
    async withdraw(leader, at) {
      const held = leaders.get(leader.toLowerCase());
      if (held) leaders.set(held.copyable.leader, { ...held, withdrawnAt: at });
    },
    async leader(address) {
      return leaders.get(address.toLowerCase()) ?? null;
    },
    async ofAgent(agent) {
      return [...leaders.values()].filter((e) => e.copyable.agent === agent);
    },
  };
}

export function redisLeaderStore(call: RedisCall, prefix = FOLLOW_PREFIX): LeaderStore {
  const key = (name: string) => `${prefix}${name}`;
  const store: LeaderStore = {
    async put(copyable) {
      const held = await store.leader(copyable.leader);
      if (held && held.copyable.agent !== copyable.agent) await call(['SREM', key(`agent:${held.copyable.agent}`), copyable.leader]);
      await call(['SET', key(`leader:${copyable.leader}`), JSON.stringify({ copyable, withdrawnAt: held?.withdrawnAt ?? null })]);
      await call(['SADD', key(`agent:${copyable.agent}`), copyable.leader]);
    },
    async withdraw(leader, at) {
      const held = await store.leader(leader);
      if (held) await call(['SET', key(`leader:${held.copyable.leader}`), JSON.stringify({ ...held, withdrawnAt: at })]);
    },
    async leader(address) {
      return parse(await call(['GET', key(`leader:${address.toLowerCase()}`)]));
    },
    async ofAgent(agent) {
      const raw = await call(['SMEMBERS', key(`agent:${agent}`)]);
      const ids = Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string').slice(0, 500) : [];
      if (!ids.length) return [];
      const values = await call(['MGET', ...ids.map((id) => key(`leader:${id}`))]);
      return (Array.isArray(values) ? values : []).map(parse).filter((e): e is LeaderEntry => e !== null);
    },
  };
  return store;
}

/** The leaders a follower may follow now: standing, not withdrawn, oldest word first, at most `LEADERS_LISTED`. */
export function listedLeaders(entries: readonly LeaderEntry[], now: number): readonly SignedCopyable[] {
  return entries
    .filter((e) => copyableLive(e.copyable, now, e.withdrawnAt) === null)
    .map((e) => e.copyable)
    .sort((a, b) => a.issuedAt - b.issuedAt || a.leader.localeCompare(b.leader))
    .slice(0, LEADERS_LISTED);
}

const deployed = (env: Env) => Boolean(env.VERCEL_ENV?.trim());

/** Made-up leaders for this machine's look at the pages (`RXN_FOLLOW_STORE=fixtures`): two of Trend Rider, one trader. */
export function fixtureLeaders(now: number): readonly LeaderEntry[] {
  const day = 86_400_000;
  const word = (leader: string, agent: number, ago: number): LeaderEntry => ({
    copyable: { version: 1, leader, agent, network: 'mainnet', chainId: 42161, issuedAt: now - ago * day, validUntil: now + 60 * day, signature: `0x${'00'.repeat(65)}` },
    withdrawnAt: null,
  });
  return [word('0x7a1e000000000000000000000000000000000a01', 2, 20), word('0x7a1e000000000000000000000000000000000a02', 2, 9), word('0x7a1e000000000000000000000000000000000b01', 0, 12)];
}

/** The leaders' store of this deployment: the project's Redis, the made-up one off any deployment, or none. */
export function leaderStoreOf(env: Env = process.env, now = Date.now()): LeaderStore | null {
  const choice = env.RXN_FOLLOW_STORE?.trim();
  if (choice === 'fixtures') return deployed(env) ? null : memoryLeaderStore(fixtureLeaders(now));
  const redis = partnerRedisOf(env);
  return redis ? redisLeaderStore(redis, env.VERCEL_ENV === 'production' ? FOLLOW_PREFIX : `${FOLLOW_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`) : null;
}
