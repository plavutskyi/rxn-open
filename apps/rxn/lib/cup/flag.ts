/**
 * The Community Cup's switch, `RXN_CUP`, read by the server on every request — its pages and answers
 * are drawn per request, so nothing of it is written into the build but the bar's one word (`NEXT_PUBLIC_RXN_CUP`, whether
 * the bar may ask if a cup is on):
 *
 * - `on` — rxn.gg/cup, its rules, the cup's look of a team's rxn.gg/c/<code> and `/api/cup` answer, with the project's
 *   Redis and the organizer's plan (`RXN_CUP_PLAN`, `plan.ts`); without either they stay shut;
 * - `fixtures` — a made-up cup of made-up teams in memory (with `RXN_COMPETITIONS=fixtures`), for a machine of one's own:
 *   never on a deployment, where it reads as off;
 * - anything else — nothing, a typo — and every page of it is the site's 404, every team's page is its plain competition.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export type CupMode = 'on' | 'fixtures' | 'off';

/** Any deployment — production or a preview — where made-up figures must never show. */
export const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

export function cupModeOf(env: Env = process.env): CupMode {
  const word = env.RXN_CUP?.trim().toLowerCase() ?? '';
  if (word === 'on') return 'on';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

export const CUP_PATH = '/cup';
export const CUP_RULES_PATH = '/cup/rules';
