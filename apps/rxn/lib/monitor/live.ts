/**
 * The Monitor on rxn.gg: whether this deployment has it live for people.
 *
 * Live means all of: the switch `RXN_MONITOR=on` (the bot's own reading, `configFromEnv`), the bot's token, the
 * project's Redis and the webhook's secret — the bot that answers Telegram's webhook (its name for `t.me/<bot>` has a
 * default). Without the secret Telegram's webhook is closed (503) and Start in the chat says
 * nothing, so a card that signs and then cannot link is not drawn. Anything missing, and rxn.gg shows no «Connect
 * Telegram» of the Monitor's: a button that cannot link is not drawn.
 *
 * The words a wallet signs are the bot's own (`signed.ts` of `apps/rxn-bot`): the bot writes them with its nonce and
 * keeps them, so rxn.gg writes none itself. A public page reads this, so nothing of the autopilot is imported here:
 * only the bot's own reading of its switch and its name.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { configFromEnv, groupOf } from '../vendor/rxn-bot/src/config.ts';
import { botIdOf } from '../vendor/rxn-bot/src/runtime.ts';

export type Env = Readonly<Record<string, string | undefined>>;

/**
 * Whether the builder watch runs on this deployment's bot tick: `RXN_BUILDER_WATCH=on` (the bot's own reading,
 * `configFromEnv`) with the builder's address (`RXN_BUILDER`), the bot's token and the project's Redis. The operator's chat it
 * writes to is bound at rxn.gg/admin, in Redis — the tick says when there is none.
 */
export function builderWatchOn(env: Env): boolean {
  const redis = Boolean((env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim() && (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim());
  return configFromEnv(env).builderWatch?.address != null && botIdOf(env.TELEGRAM_BOT_TOKEN) !== null && redis;
}

/** Whether the Monitor is live on this deployment: switched on, and a bot that can answer — Start in Telegram included. */
export function monitorOn(env: Env): boolean {
  const redis = Boolean((env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim() && (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim());
  const webhook = Boolean(env.TELEGRAM_WEBHOOK_SECRET?.trim());
  return configFromEnv(env).monitor && botIdOf(env.TELEGRAM_BOT_TOKEN) !== null && redis && webhook;
}

/**
 * Whether RXN's chat in Telegram has the bot on this deployment: `RXN_TG_COMMUNITY=on` (the bot's own reading)
 * with the chat named (`RXN_TG_CHAT`), the bot's token, the project's Redis and the webhook's secret — the bot that
 * answers there is the one at `/api/telegram`.
 */
export function communityOn(env: Env): boolean {
  const redis = Boolean((env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim() && (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim());
  const community = configFromEnv(env).community;
  return community !== null && community.chat !== null && botIdOf(env.TELEGRAM_BOT_TOKEN) !== null && redis && Boolean(env.TELEGRAM_WEBHOOK_SECRET?.trim());
}

/**
 * Whether RXN's channel gets the weekly digest on this deployment: `RXN_TG_DIGEST=on` — the Monday draft in the
 * autopilot's queue — and the channel named (`RXN_TG_CHANNEL`), where the operator's «To Telegram» posts it.
 */
export function digestOn(env: Env): boolean {
  return env.RXN_TG_DIGEST?.trim() === 'on' && groupOf(env.RXN_TG_CHANNEL) !== null;
}
