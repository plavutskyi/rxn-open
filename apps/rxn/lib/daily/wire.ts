/**
 * Daily Call on this deployment: the store (the project's Redis, or the fixtures in memory), the question's
 * source over Hyperliquid's public info API (`lib/markets/read.ts` `info` — or the recorded answers with the fixtures),
 * the wallet's signature checked as the partners' and the competitions' are, and the bot's key. One read of the mids
 * serves everyone answering in the same moment (`lib/versus/mids.ts`). Null while Daily Call is off.
 *
 * Server only.
 */

import { info } from '../markets/read.ts';
import { recoverSigner } from '../partners/recover.ts';
import { midsReader } from '../versus/mids.ts';
import { fixtureRead, fixtureStore } from './fixtures.ts';
import { dailyModeOf, sourceKindOf } from './flag.ts';
import type { Deps } from './http.ts';
import { sourceOf, type Read } from './source.ts';
import { redisDailyStoreOf, type DailyStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** `allMids` shared by everyone who answers in the same moment. */
const mids = midsReader(() => info({ type: 'allMids' }) as Promise<Readonly<Record<string, number>>>);
const liveRead: Read = (body) => ((body as { type?: unknown })?.type === 'allMids' ? mids() : info(body));

/** The store and the reader of this deployment; null while Daily Call is off or no Redis is set. */
export function dailyOf(env: Env = process.env): Readonly<{ store: DailyStore; read: Read; env: Env }> | null {
  const mode = dailyModeOf(env);
  if (mode === 'fixtures') return { store: fixtureStore(), read: fixtureRead, env };
  if (mode !== 'on') return null;
  const store = redisDailyStoreOf(env);
  return store ? { store, read: liveRead, env } : null;
}

/** The deps of a request. */
export function depsOf(env: Env = process.env, now: number = Date.now()): Deps {
  const daily = dailyOf(env);
  return {
    store: daily?.store ?? null,
    source: sourceOf(sourceKindOf(env), daily?.read ?? liveRead),
    recover: recoverSigner,
    now,
    onVercel: Boolean(env.VERCEL),
    botKey: env.RXN_DAILY_BOT_KEY?.trim() || null,
  };
}
