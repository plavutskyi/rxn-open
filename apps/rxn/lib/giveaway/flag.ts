/**
 * The monthly giveaway's switch, `RXN_GIVEAWAY`, read by the server on every request — the page, its JSON and
 * the list of entries are drawn per request, so nothing of it is written into the build:
 *
 * - `on` — rxn.gg/giveaway and `/api/giveaway` answer, with the project's Redis (without one they stay shut);
 * - `fixtures` — made-up rounds in memory, for a machine of one's own: never on a deployment, where it reads as off;
 * - anything else — nothing, a typo — and both are the site's 404.
 *
 * The prize is a short label (`50 USDC`, `RXN hoodie`), set per round on rxn.gg/admin or, for a round with none, by
 * `RXN_GIVEAWAY_PRIZE` (at most 60 characters, no link). With neither the page says the prize is announced on X.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export type GiveawayMode = 'on' | 'fixtures' | 'off';

/** Any deployment — production or a preview — where made-up rounds must never show. */
export const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

export function giveawayModeOf(env: Env = process.env): GiveawayMode {
  const word = env.RXN_GIVEAWAY?.trim().toLowerCase() ?? '';
  if (word === 'on') return 'on';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

export const PRIZE_MAX = 60;

/**
 * A prize label as a page may say it, or null: one line, at most 60 characters, no link, no markup, nothing that hides
 * or turns text around.
 */
export function prizeLabelOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length < 2 || text.length > PRIZE_MAX) return null;
  if (/[<>{}`\\]|https?:|www\.|\.(?:com|gg|io|xyz|net|org)\b/i.test(text)) return null;
  if (/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩﻿]/.test(text)) return null;
  return text;
}

/** The prize every round without its own says: the deployment's setting, or null. */
export const prizeOf = (env: Env = process.env): string | null => prizeLabelOf(env.RXN_GIVEAWAY_PRIZE);
