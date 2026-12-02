/**
 * How a deployment runs, from its environment: which store, and how Telegram reaches the bot.
 *
 * - **Store** — Upstash Redis when its REST URL and token are there (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`,
 *   or the Vercel integration's `KV_REST_API_URL` / `KV_REST_API_TOKEN`), keys under `rxnbot:<network>:<bot id>:` — the
 *   bot's id is the token's own first part (`123456789:AA…`, public), so a trial bot, a staging bot and production never
 *   touch each other's chats in one database, whatever name is typed; the store in
 *   memory only when asked (`RXN_BOT_STORE=memory`) or for the local trial — a restart forgets every link.
 * - **Mode** — `webhook` (production: Telegram posts to `/telegram`) or `polling` (the local trial: the bot asks Telegram,
 *   no public address needed).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Network } from './config.ts';
import { memoryStore } from './memory-store.ts';
import { redisStore, upstashTransport } from './redis-store.ts';
import type { BotStore } from './store.ts';

export type StoreChoice = Readonly<{ store: BotStore; kind: 'upstash' | 'memory' }>;

/** The store the environment names; null when it names none (and memory was not allowed). */
/** The bot's id — the part of a BotFather token before its colon, public; null when the token is not shaped like one. */
export function botIdOf(token: string | undefined): string | null {
  return /^(\d{3,20}):[A-Za-z0-9_-]{20,}$/.exec(token?.trim() ?? '')?.[1] ?? null;
}

/** The store for the bot whose token this is — its keys follow the token's bot id, never a name typed beside it. */
export function storeFromEnv(env: Readonly<Record<string, string | undefined>>, network: Network, botToken: string, allowMemory = false, fetchImpl: typeof fetch = fetch): StoreChoice | null {
  const botId = botIdOf(botToken);
  if (!botId) throw new Error('not a BotFather token');
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL)?.trim();
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN)?.trim();
  if (url && token) return { store: redisStore(upstashTransport(url, token, fetchImpl), `rxnbot:${network}:${botId}:`), kind: 'upstash' };
  if (allowMemory || env.RXN_BOT_STORE?.trim() === 'memory') return { store: memoryStore(), kind: 'memory' };
  return null;
}

export type Mode = 'webhook' | 'polling';

/** `polling` for the local trial (`--trial` or `RXN_BOT_MODE=polling`); otherwise `webhook`. */
export function modeFromEnv(env: Readonly<Record<string, string | undefined>>, argv: readonly string[] = []): Mode {
  return argv.includes('--trial') || env.RXN_BOT_MODE?.trim() === 'polling' ? 'polling' : 'webhook';
}
