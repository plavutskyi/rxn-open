/**
 * Daily Call's switch, `RXN_DAILY_CALL`, read by the server on every request — the page and its answers are
 * drawn per request, so nothing of it is written into the build:
 *
 * - `on` — rxn.gg/daily and `/api/daily` answer, with the project's Redis (without one they stay shut);
 * - `fixtures` — made-up players and recorded Hyperliquid answers in memory, for a machine of one's own: never on a
 *   deployment, where it reads as off;
 * - anything else — nothing, a typo — and both are the site's 404.
 *
 * The question's source is `RXN_DAILY_SOURCE`: `hip4` asks a live HIP-4 outcome market when one fits the day
 * (`source.ts`), anything else asks BTC. A weekly prize (`RXN_DAILY_PRIZE`) is not read anywhere: the page says
 * nothing of money.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export type DailyMode = 'on' | 'fixtures' | 'off';

/** Any deployment — production or a preview — where made-up figures must never show. */
export const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

export function dailyModeOf(env: Env = process.env): DailyMode {
  const word = env.RXN_DAILY_CALL?.trim().toLowerCase() ?? '';
  if (word === 'on') return 'on';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

export type SourceKind = 'price' | 'hip4';

/** Which question a new day asks: a HIP-4 outcome market only when the deployment names it. */
export function sourceKindOf(env: Env = process.env): SourceKind {
  return env.RXN_DAILY_SOURCE?.trim().toLowerCase() === 'hip4' ? 'hip4' : 'price';
}
