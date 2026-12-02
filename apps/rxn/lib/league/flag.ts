/**
 * Leagues' switch, `RXN_LEAGUES`, read by the server on every request — the page, its answers and the
 * background run are drawn per request, so nothing of it is written into the build:
 *
 * - `on` — rxn.gg/rewards/league, `/api/league` and its run answer, with the project's Redis (without one they stay shut);
 * - `fixtures` — made-up players and made-up Hyperliquid answers in memory, for a machine of one's own: never on a
 *   deployment, where it reads as off;
 * - anything else — nothing, a typo — and all of them are the site's 404.
 *
 * A day's prize is a setting of its own (`prize.ts`, `RXN_LEAGUE_PRIZE`): without one, the page names no prize and says
 * nothing about money.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export type LeaguesMode = 'on' | 'fixtures' | 'off';

/** Any deployment — production or a preview — where made-up figures must never show. */
export const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

export function leaguesModeOf(env: Env = process.env): LeaguesMode {
  const word = env.RXN_LEAGUES?.trim().toLowerCase() ?? '';
  if (word === 'on') return 'on';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}
