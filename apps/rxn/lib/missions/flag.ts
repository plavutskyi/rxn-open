/**
 * Missions' switch, `RXN_MISSIONS`, read by the server on every request — the page and its answers are drawn
 * per request, so nothing of it is written into the build:
 *
 * - `on` — rxn.gg/rewards/missions and `/api/missions` answer, with the project's Redis (without one they stay shut);
 * - `fixtures` — made-up wallets and recorded Hyperliquid answers in memory, for a machine of one's own: never on a
 *   deployment, where it reads as off;
 * - anything else — nothing, a typo — and both are the site's 404.
 *
 * The Telegram mission needs RXN's bot: `RXN_MISSIONS_BOT_TOKEN` (the bot's token, server only) and the channel
 * `RXN_MISSIONS_CHANNEL` (`@rxn_gg` when unset). Without the token — or while the bot is not an admin of the channel —
 * the mission is hidden. What a level unlocks, AI credits, USDC and chests are not read from anywhere: the page says
 * «soon».
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export type MissionsMode = 'on' | 'fixtures' | 'off';

/** Any deployment — production or a preview — where made-up figures must never show. */
export const deployed = (env: Env): boolean => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

export function missionsModeOf(env: Env = process.env): MissionsMode {
  const word = env.RXN_MISSIONS?.trim().toLowerCase() ?? '';
  if (word === 'on') return 'on';
  if (word === 'fixtures' && !deployed(env)) return 'fixtures';
  return 'off';
}

export const DEFAULT_CHANNEL = '@rxn_gg';

/** RXN's bot for the Telegram mission, or null — the mission is hidden. */
export function telegramOf(env: Env = process.env): Readonly<{ token: string; channel: string; botId: string }> | null {
  const token = env.RXN_MISSIONS_BOT_TOKEN?.trim() ?? '';
  const m = /^(\d{5,15}):[A-Za-z0-9_-]{30,}$/.exec(token);
  if (!m) return null;
  const channel = env.RXN_MISSIONS_CHANNEL?.trim() || DEFAULT_CHANNEL;
  return /^@[A-Za-z0-9_]{5,32}$/.test(channel) ? { token, channel, botId: m[1]! } : null;
}
