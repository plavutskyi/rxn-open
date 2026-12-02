/**
 * The forecasters' league on this deployment: its store (the project's Redis under `forecast:`, or the
 * fixtures in memory), Daily Call's store for its signed wallets, and Hyperliquid's public info API. Null while the
 * league is off.
 *
 * Every read of the venue goes through a budget of Hyperliquid's weight in the project's Redis, shared by every
 * instance, apart from the 600 a minute the public REST, its webhooks and push spend:
 *
 * - **The league's reads** — the live list and wallets' fills — through the trader score's own 300 a minute
 *   (`lib/score/budget.ts` `scoreInfoOf`). The list is read once a minute for the whole site and kept for every instance
 *   (`shared.ts`), not once an instance; a wallet's fills a page at a time (`fills.ts`).
 * - **The chance a forecast is stamped with** — `allMids`, or one side's book — through a small window of its own
 *   (`CHANCE_WEIGHT`, under `score:` `chance:`, `chanceInfoOf`): a forecast never waits behind the score's pages or the fills, and is
 *   never refused because they spent the minute. Shared for three seconds, it is asked at most about 20 times a minute
 *   (40 of weight) however many forecast at once.
 *
 * Nothing here keeps a read of the venue in this instance's memory.
 *
 * Server only.
 */

import { chanceInfoOf, scoreInfoOf } from '../../score/budget.ts';
import type { Read } from '../source.ts';
import type { DailyStore } from '../store.ts';
import { dailyOf } from '../wire.ts';
import { leagueFixtureRead, leagueFixtureStore } from './fixtures.ts';
import { leagueModeOf, prizeOf, witnessesOf, type Prize } from './flag.ts';
import type { LeagueDeps } from './http.ts';
import { redisLeagueStoreOf, type LeagueStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export { CHANCE_WEIGHT } from '../../score/budget.ts';

/** One ask of the info API within the score's budget. */
export function budgetedRead(env: Env = process.env): Read {
  const info = scoreInfoOf(env);
  return (body) => info((body ?? {}) as Readonly<Record<string, unknown>>);
}

/** This instance's asks of a forecast's chance, within the chance's own window (`lib/score/budget.ts` `chanceInfoOf`). */
export function chanceRead(env: Env = process.env): Read {
  const ask = chanceInfoOf(env);
  return (body) => ask((body ?? {}) as Readonly<Record<string, unknown>>);
}

export type League = Readonly<{ league: LeagueStore; daily: DailyStore; read: Read; chance: Read; witnesses: readonly string[]; prize: Prize | null }>;

/** Whether the league's page answers on this deployment, as `leagueOf` finds it — for a link to it never to be a 404. */
export function leagueServed(env: Env = process.env): boolean {
  const mode = leagueModeOf(env);
  return mode === 'fixtures' || (mode === 'on' && dailyOf(env) !== null && redisLeagueStoreOf(env) !== null);
}

/** The league of this deployment; null while it is off or no Redis is set. */
export async function leagueOf(env: Env = process.env): Promise<League | null> {
  const mode = leagueModeOf(env);
  if (mode === 'fixtures') {
    const held = leagueFixtureStore();
    await held.ready;
    return { league: held.league, daily: held.daily, read: leagueFixtureRead, chance: leagueFixtureRead, witnesses: [], prize: prizeOf(env) };
  }
  if (mode !== 'on') return null;
  const daily = dailyOf(env);
  const league = redisLeagueStoreOf(env);
  return daily && league ? { league, daily: daily.store, read: budgetedRead(env), chance: chanceRead(env), witnesses: witnessesOf(env), prize: prizeOf(env) } : null;
}

/** The deps of a request. */
export async function leagueDepsOf(env: Env = process.env, now: number = Date.now()): Promise<LeagueDeps> {
  const l = await leagueOf(env);
  return { league: l?.league ?? null, daily: l?.daily ?? null, read: l?.read ?? budgetedRead(env), chance: l?.chance ?? chanceRead(env), now, onVercel: Boolean(env.VERCEL) };
}
