/**
 * The leagues' own budget of Hyperliquid's weight: what leagues may spend a minute, in windows of their own —
 * never the score's and the feed's (`lib/score/budget.ts`, 300) nor the public REST's (`lib/v1/budget.ts`, 600). A busy
 * minute of leagues waits for the next run and leaves `/score` every unit of its own.
 *
 * Two lanes, so the background never starves a sync (their numbers and windows: `weight.ts`):
 * - `run` (`LEAGUE_WEIGHT.run`): the background run — candles, hours with their funding, the markets' leverage, live
 *   accounts — and the one read of an account's age when a wallet joins.
 * - `sync` (`LEAGUE_WEIGHT.sync`): the market's prices at the moment a Practice line comes (`allMids`, weight 2, kept a
 *   couple of seconds for everyone — `mids.ts`): at most about thirty reads a minute, however many play.
 *
 * Each lane is a window under `league-hl:<lane>:` in the project's Redis, shared by every instance; while Redis fails, an
 * instance counts alone at half (`scoreBudget`). What that holds, roughly: a live account's week read costs about 40, so
 * the `run` lane reads some 600 live accounts every three hours with room left for candles and hours.
 *
 * **One address, 1 200 a minute, all told** (`lib/competitions/address.ts`): Hyperliquid gives one address of the internet
 * 1 200 a minute, and the REST's 600, the score's 300 and the chance's 60 with the competitions' join checks' 200 already
 * take 1 160 of it. So the lanes yield, each to the pools before it in the address's account: `sync` to the REST, the
 * score and the chance — its 60 whenever the address has them, at least 40 in the minute the others are all at their
 * ceilings; `run` to those and to `sync`. The competitions' tables and the Community Cup's reading yield to both lanes in
 * turn. Together they never pass the address's 1 200.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { addressRoom } from '../competitions/address.ts';
import { JOIN_WEIGHT_PER_MINUTE } from '../competitions/read.ts';
import { NETWORK } from '../network.ts';
import { createHlReader } from '../reads/hl.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { budgetedInfo, scoreBudget } from '../score/budget.ts';
import { memoryWindow, redisWindow } from '../v1/window.ts';
import type { Info } from './read.ts';
import { LEAGUE_WEIGHT, leagueWeightPrefixOf, type Lane } from './weight.ts';

export { LEAGUE_WEIGHT, leagueWeightPrefixOf, type Lane };

type Env = Readonly<Record<string, string | undefined>>;

/** A lane's name in the address's account (`lib/competitions/address.ts` `addressPoolsOf`). */
export const leaguePoolOf = (lane: Lane): string => `league-${lane}`;

const made = new Map<Lane, Info>();

/** This instance's reads of Hyperliquid for one lane of leagues, made once. */
export function leagueInfoOf(env: Env = process.env, lane: Lane = 'run'): Info {
  const have = made.get(lane);
  if (have) return have;
  const redis = projectRedisOf(env, fetch, 3_000);
  // The lane's ceiling this minute: its own, never past what the address has left after the pools before it.
  const room = addressRoom(redis, env, LEAGUE_WEIGHT[lane].perMinute, JOIN_WEIGHT_PER_MINUTE, redisWindow, leaguePoolOf(lane));
  const budget = scoreBudget(redis ? redisWindow(redis, leagueWeightPrefixOf(env, lane)) : null, memoryWindow(), Date.now, LEAGUE_WEIGHT[lane], room);
  // A sync waits for its prices a moment at most; the background, as long as a read of history takes.
  const hl = createHlReader({ network: NETWORK, budget: 1_200, reserve: 0, keep: false, timeoutMs: lane === 'sync' ? 2_500 : 8_000 });
  const info = budgetedInfo((body) => hl.info(body), budget);
  made.set(lane, info);
  return info;
}
