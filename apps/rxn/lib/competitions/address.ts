/**
 * Hyperliquid's weight for one address of the internet — 1 200 a minute — as RXN's server spends it, all told.
 * Each pool keeps a window of its own in the project's Redis and its own ceiling, listed here in the order they come first
 * (`addressPoolsOf`):
 *
 * - **Held at their ceilings** — the public REST and push (`lib/v1`, 600), the trader score and the feed
 *   (`lib/score/budget.ts`, 300), a forecast's fresh chance (60), and the competitions' join checks (200, their own pool
 *   in the competitions' store, kept aside by everyone below as `reserved`): 1 160 together, inside the address.
 * - **The leagues' lanes yield** (`lib/league/budget.ts`, `weight.ts`): the Practice prices' `sync` (60) to the pools held
 *   at their ceilings, the leagues' background `run` (190) to those and to `sync` — each only what the address has left.
 * - **The RXN Cup's reading yields** (`lib/cup-pool/weight.ts`, 300) to every pool before it.
 * - **The competitions' tables and the Community Cup's reading yield to every pool** — the leagues' lanes and the RXN Cup too.
 *
 * Before a read of a yielding pool is paid, `addressRoom` looks at what the pools before it took in the last minute and
 * gives it only what the address has left — less the join checks' own ceiling, which stays theirs — never more than its
 * own ceiling. A busy minute of the REST or the score slows the leagues' and the cup's reading down; together they never
 * push the address past its 1 200.
 *
 * A new pool that spends the address's weight adds its window here (`addressPoolsOf`), with its ceiling, where it comes:
 * the pools after it then yield to it too, and the sum held at ceilings must stay inside the address (a test holds it).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { CHANCE_WEIGHT, SCORE_WEIGHT, scorePrefixOf } from '../score/budget.ts';
import { V1_LIMITS } from '../v1/limits.ts';
import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { redisWindow, type Window } from '../v1/window.ts';
import { LEAGUE_WEIGHT, leagueWeightPrefixOf } from '../league/weight.ts';
import { CUP_POOL_WEIGHT, cupPoolPrefixOf } from '../cup-pool/weight.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** What Hyperliquid gives one address of the internet a minute. */
export const ADDRESS_WEIGHT = 1_200;
const MINUTE = 60_000;
/** The room is looked at again after this long at most: a few looks a minute, not one a read. */
export const ROOM_KEEP_MS = 5_000;

/**
 * A pool with a window of its own: where it lies in the project's Redis (its prefix and key), its ceiling a minute, and
 * whether it yields to the pools before it (`yields`) or is held at its ceiling.
 */
export type AddressPool = Readonly<{ name: string; prefix: string; key: string; perMinute: number; yields: boolean }>;

/** The REST's prefix, as `lib/v1/server.ts` `v1PrefixOf` writes it (a test holds the two together). */
const v1Prefix = (env: Env): string => (env.VERCEL_ENV === 'production' ? 'rxn:v1:' : `rxn:v1:${env.VERCEL_ENV?.trim() || 'local'}:`);

/**
 * Every pool that spends the address's weight with a window of its own, in the order they come first — each where it keeps
 * its window: those held at their ceilings, then the leagues' lanes (each yielding to the pools before it). The
 * competitions' tables and the cup's reading come after all of them.
 */
export function addressPoolsOf(env: Env): readonly AddressPool[] {
  return [
    { name: 'rest', prefix: v1Prefix(env), key: 'hl-weight', perMinute: V1_LIMITS.weightPerMinute, yields: false },
    { name: 'score', prefix: scorePrefixOf(env), key: 'hl-weight', perMinute: SCORE_WEIGHT.perMinute, yields: false },
    { name: 'chance', prefix: `${scorePrefixOf(env)}chance:`, key: 'hl-weight', perMinute: CHANCE_WEIGHT.perMinute, yields: false },
    { name: 'league-sync', prefix: leagueWeightPrefixOf(env, 'sync'), key: 'hl-weight', perMinute: LEAGUE_WEIGHT.sync.perMinute, yields: true },
    { name: 'league-run', prefix: leagueWeightPrefixOf(env, 'run'), key: 'hl-weight', perMinute: LEAGUE_WEIGHT.run.perMinute, yields: true },
    { name: 'cup-pool', prefix: cupPoolPrefixOf(env), key: 'hl-weight', perMinute: CUP_POOL_WEIGHT, yields: true },
  ];
}

/** The pools one yields to: those before it in `addressPoolsOf` (`pool` — its name); every pool for the tables and the cup. */
export function poolsBefore(pools: readonly AddressPool[], pool?: string): readonly AddressPool[] {
  if (pool === undefined) return pools;
  const at = pools.findIndex((p) => p.name === pool);
  if (at < 0) throw new Error(`address: no pool «${pool}»`);
  return pools.slice(0, at);
}

/**
 * What the pools took in the last minute, all told: each window looked at (a take of 0 counts nothing); one that cannot
 * be read counts at its ceiling — the reading never guesses room it may not have.
 */
export async function othersUsed(look: (pool: AddressPool) => Promise<number>, pools: readonly AddressPool[]): Promise<number> {
  const used = await Promise.all(pools.map((p) => look(p).then((n) => (Number.isFinite(n) && n >= 0 ? n : p.perMinute), () => p.perMinute)));
  return used.reduce((s, n) => s + n, 0);
}

/** The reading's ceiling now: its own, never past what the address has left after the others and what stays `reserved`. */
export const roomFor = (own: number, others: number, reserved: number): number => Math.max(0, Math.min(own, ADDRESS_WEIGHT - others - reserved));

/**
 * A yielding pool's ceiling this minute, looked at no more often than `ROOM_KEEP_MS`: `own` — its own ceiling,
 * `reserved` — what stays another pool's of its own (the join checks'), `pool` — its name in `addressPoolsOf` (it yields
 * to the pools before it; none — the tables and the cup, which yield to every pool). Without the project's Redis (a
 * machine of one's own) there is no other pool to yield to: its own ceiling.
 */
export function addressRoom(redis: RedisCall | null, env: Env, own: number, reserved: number, windowOf: (call: RedisCall, prefix: string) => Window = redisWindow, pool?: string): (now: number) => Promise<number> {
  if (!redis) return async () => own;
  const pools = poolsBefore(addressPoolsOf(env), pool);
  const windows = new Map(pools.map((p) => [p.name, windowOf(redis, p.prefix)]));
  let kept: { at: number; room: number } | null = null;
  return async (now) => {
    if (kept && now - kept.at < ROOM_KEEP_MS && now >= kept.at) return kept.room;
    const others = await othersUsed(async (p) => (await windows.get(p.name)!.take(p.key, 0, p.perMinute, MINUTE, now)).used, pools);
    kept = { at: now, room: roomFor(own, others, reserved) };
    return kept.room;
  };
}
