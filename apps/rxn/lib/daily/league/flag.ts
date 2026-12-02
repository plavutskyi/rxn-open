/**
 * The forecasters' league's switch, `RXN_FORECAST_LEAGUE`, read by the server on every request:
 *
 * - `on` — rxn.gg/daily/league and `/api/daily/league` answer, with the project's Redis and Daily Call on (a player is
 *   Daily Call's signed wallet: without Daily Call there is nobody to forecast);
 * - `fixtures` — made-up forecasters and recorded Hyperliquid answers in memory, for a machine of one's own with Daily
 *   Call's fixtures: never on a deployment, where it reads as off;
 * - anything else — both are the site's 404.
 *
 * `RXN_FORECAST_WITNESSES` — public addresses, comma-separated, whose fills are read for the venue's `Settlement` of the
 * markets RXN's people forecast (beside the money league's own wallets).
 *
 * `RXN_FORECAST_PRIZE` — the day's prize as a short label (`50 USDC`), shown in a sentence of the page's language; with
 * `RXN_FORECAST_PRIZE_URL` (https only) the sentence links where its terms are published. Unset, the page says nothing of
 * a prize at all. Daily Call's own `RXN_DAILY_PRIZE` stays unread.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { dailyModeOf, deployed } from '../flag.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type LeagueMode = 'on' | 'fixtures' | 'off';

export function leagueModeOf(env: Env = process.env): LeagueMode {
  const word = env.RXN_FORECAST_LEAGUE?.trim().toLowerCase() ?? '';
  const daily = dailyModeOf(env);
  if (word === 'on' && daily === 'on') return 'on';
  if (word === 'fixtures' && daily === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

/** A prize's label is at most this long. */
export const PRIZE_MAX = 60;

export type Prize = Readonly<{ label: string; url: string | null }>;

/** The day's prize as the page says it: its label and where its terms are; null — no prize, nothing said. */
export function prizeOf(env: Env = process.env): Prize | null {
  const label = (env.RXN_FORECAST_PRIZE ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!label || label.length > PRIZE_MAX) return null;
  let url: string | null = null;
  try {
    const u = new URL((env.RXN_FORECAST_PRIZE_URL ?? '').trim());
    url = u.protocol === 'https:' ? u.href : null;
  } catch {
    url = null;
  }
  return { label, url };
}

/** At most this many witnesses are read. */
export const MAX_WITNESSES = 20;

/** The witnesses named: lower-case addresses, each once. */
export function witnessesOf(env: Env = process.env): readonly string[] {
  const out = new Set<string>();
  for (const part of (env.RXN_FORECAST_WITNESSES ?? '').split(',')) {
    const a = part.trim().toLowerCase();
    if (/^0x[0-9a-f]{40}$/.test(a)) out.add(a);
    if (out.size >= MAX_WITNESSES) break;
  }
  return [...out];
}
