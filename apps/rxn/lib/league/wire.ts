/**
 * Leagues on this deployment: the store (the project's Redis, or the fixtures in memory), Hyperliquid's public
 * info within the leagues' own windows of weight (`budget.ts` `leagueInfoOf`, apart from the score's 300 and the REST's
 * 600 — or the made-up answers with the fixtures), the market's prices at the moment a line comes (`mids.ts`, kept a
 * moment in the project's Redis for every instance), a wallet's missions level beside its place while missions are on,
 * and the wallet's signature checked as the partners', missions' and the feed's are. Null store while leagues are off.
 *
 * Server only.
 */

import { levelOf as missionsLevelOf, xpOf } from '../../engine/missions.ts';
import { missionsStoreOf } from '../missions/wire.ts';
import { recoverSigner } from '../partners/recover.ts';
import { practiceFees } from '../practice/rules.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { leagueInfoOf } from './budget.ts';
import { fixtureInfo, fixtureStore, seedPlayer } from './fixtures.ts';
import { leaguesModeOf } from './flag.ts';
import type { Deps } from './http.ts';
import { midsReader, type MidsCache, type Prices } from './mids.ts';
import { leaguePrefixOf, redisLeagueStoreOf, type LeagueStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** The store of this deployment; null while leagues are off or no Redis is set. */
export async function leagueStoreOf(env: Env = process.env): Promise<LeagueStore | null> {
  const mode = leaguesModeOf(env);
  if (mode === 'fixtures') {
    const f = fixtureStore();
    await f.ready;
    return f.store;
  }
  if (mode !== 'on') return null;
  return redisLeagueStoreOf(env);
}

let prices: Prices | null = null;

/** This instance's reader of the market's prices, made once: kept a moment in the project's Redis for every instance. */
function pricesOf(env: Env, fixtures: boolean): Prices {
  if (fixtures) return midsReader(fixtureInfo, null);
  if (prices) return prices;
  const redis = projectRedisOf(env, fetch, 3_000);
  const prefix = `${leaguePrefixOf(env)}mids:`;
  const cache: MidsCache | null = redis
    ? {
        get: async (dex) => {
          const v = await redis(['GET', `${prefix}${dex || '-'}`]);
          return typeof v === 'string' ? v : null;
        },
        put: async (dex, value, ms) => void (await redis(['SET', `${prefix}${dex || '-'}`, value, 'PX', ms])),
        lock: async (dex, ms) => (await redis(['SET', `${prefix}${dex || '-'}:lock`, '1', 'NX', 'PX', ms])) === 'OK',
      }
    : null;
  prices = midsReader(leagueInfoOf(env, 'sync'), cache);
  return prices;
}

/** The deps of a request. */
export async function depsOf(env: Env = process.env, now: number = Date.now()): Promise<Deps> {
  const fixtures = leaguesModeOf(env) === 'fixtures';
  const missions = missionsStoreOf(env);
  return {
    store: await leagueStoreOf(env),
    info: fixtures ? fixtureInfo : leagueInfoOf(env, 'run'),
    prices: pricesOf(env, fixtures),
    recover: recoverSigner,
    levelOf: missions
      ? async (wallet) => {
          const l = missionsLevelOf(xpOf(await missions.journal(wallet))).level;
          return { n: l.n, name: l.name };
        }
      : null,
    now,
    onVercel: Boolean(env.VERCEL),
    cronSecret: env.CRON_SECRET?.trim() || null,
    // A network's one-way code is salted with a secret of the deployment's own, never kept beside it.
    salt: env.RXN_LEAGUE_SALT?.trim() || env.CRON_SECRET?.trim() || '',
    minFeeRate: practiceFees().maker,
    seed: fixtures ? (store, id, at) => seedPlayer(store, id, at) : null,
  };
}
