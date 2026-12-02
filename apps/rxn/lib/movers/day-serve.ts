import { projectRedisOf } from '../redis/quiet.ts';
import { sharedWeight } from '../v1/budget.ts';
import { memoryWindow, redisWindow, type Window } from '../v1/window.ts';
import { createDayReader, DAY_LOCAL, DAY_SHARE, HOURS_LOCAL, HOURS_SHARE, type DayReader, type Take } from './day.ts';

/**
 * The server's reader of the screener's days of candles (`day.ts`), made once per instance. Its weight comes out of the
 * one budget every instance of RXN's server shares with the public REST, replays and push — the project's Redis window
 * `hl-weight` under this deployment's prefix (`lib/v1/budget.ts`) — and only while that budget, all of them counted,
 * stays under `DAY_SHARE`: the screener never takes what they read with. The hours of Near a level stop sooner, under
 * `HOURS_SHARE`, so the days of the tiles on screen always keep `DAY_ROOM` past them. While Redis fails, or where there
 * is none, the instance keeps to `DAY_LOCAL` of its own, the hours to `HOURS_LOCAL` of it.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

/** This deployment's prefix in the project's Redis — the public REST's own (`lib/v1/server.ts` `v1PrefixOf`; a test holds them the same). */
export const dayPrefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? 'rxn:v1:' : `rxn:v1:${env.VERCEL_ENV?.trim() || 'local'}:`);

/**
 * The two takes of the screener out of the budget every instance shares (`window`): the days and the lists under
 * `DAY_SHARE`, the hours under `HOURS_SHARE` — one count, two ceilings. While the window fails, this instance's own
 * count decides, the same for both.
 */
export function screenerTakes(window: Window, now: () => number): Readonly<{ take: Take; takeHours: Take }> {
  const own = memoryWindow();
  const days = sharedWeight(window, now, DAY_SHARE, { window: own, limit: DAY_LOCAL });
  const hours = sharedWeight(window, now, HOURS_SHARE, { window: own, limit: HOURS_LOCAL });
  return { take: (weight) => days.take(weight), takeHours: (weight) => hours.take(weight) };
}

let reader: DayReader | null = null;

export function dayReaderOf(infoUrl: string, env: Env = process.env): DayReader {
  if (reader) return reader;
  const redis = projectRedisOf(env, fetch, 3_000);
  const now = () => Date.now();
  reader = createDayReader({ infoUrl, now, ...(redis ? screenerTakes(redisWindow(redis, dayPrefixOf(env)), now) : {}) });
  return reader;
}
