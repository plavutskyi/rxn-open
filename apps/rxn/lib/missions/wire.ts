/**
 * Missions on this deployment: the store (the project's Redis, or the fixtures in memory), Hyperliquid's public
 * info within the score's own window of weight (`lib/score/budget.ts` `scoreInfoOf`, 300 a minute apart from the REST's
 * 600 — never the window trading and push read from; or the recorded answers with the
 * fixtures), Daily Call's store while Daily Call is on (its missions and the lessons' freezes), RXN's bot for the Telegram
 * mission when it is set, and the wallet's signature checked as the partners' and Daily Call's are. Null store while
 * missions are off.
 *
 * Server only.
 */

import { dailyOf } from '../daily/wire.ts';
import { recoverSigner } from '../partners/recover.ts';
import { scoreInfoOf } from '../score/budget.ts';
import { fixtureInfo, fixtureStore } from './fixtures.ts';
import { missionsModeOf, telegramOf } from './flag.ts';
import type { Deps } from './http.ts';
import { redisMissionsStoreOf, type MissionsStore } from './store.ts';
import { botCallOf } from './telegram.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** The store of this deployment; null while missions are off or no Redis is set. */
export function missionsStoreOf(env: Env = process.env): MissionsStore | null {
  const mode = missionsModeOf(env);
  if (mode === 'fixtures') return fixtureStore();
  if (mode !== 'on') return null;
  return redisMissionsStoreOf(env);
}

/** The deps of a request. */
export function depsOf(env: Env = process.env, now: number = Date.now()): Deps {
  const fixtures = missionsModeOf(env) === 'fixtures';
  const tg = telegramOf(env);
  return {
    store: missionsStoreOf(env),
    info: fixtures ? fixtureInfo : scoreInfoOf(env),
    daily: dailyOf(env)?.store ?? null,
    telegram: tg ? { ...tg, call: botCallOf(tg.token) } : null,
    recover: recoverSigner,
    now,
    onVercel: Boolean(env.VERCEL),
  };
}
