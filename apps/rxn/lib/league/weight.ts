/**
 * The leagues' two lanes of Hyperliquid's weight — what each may spend a minute at most, and where its window
 * lies in the project's Redis — apart from how they are read (`budget.ts`), so the address's whole account
 * (`lib/competitions/address.ts`) can name them without reading anything of the leagues.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const LEAGUE_WEIGHT = {
  run: { perMinute: 190, alonePerMinute: 95 },
  sync: { perMinute: 60, alonePerMinute: 30 },
} as const;

export type Lane = keyof typeof LEAGUE_WEIGHT;

type Env = Readonly<Record<string, string | undefined>>;

/** A lane's prefix in the project's Redis: under the leagues' own name, a deployment's own elsewhere — never the score's. */
export const leagueWeightPrefixOf = (env: Env, lane: Lane): string => `league-hl:${env.VERCEL_ENV === 'production' ? '' : `${env.VERCEL_ENV?.trim() || 'local'}:`}${lane}:`;
