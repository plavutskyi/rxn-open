/**
 * The giveaway on this deployment: the store — the project's Redis, or the fixtures in memory — and the prize
 * a round without its own says. Null while the giveaway is off or no Redis is set: its page and its JSON are the site's
 * 404.
 *
 * Server only.
 */

import { fixtureStore } from './fixtures.ts';
import { giveawayModeOf, prizeOf } from './flag.ts';
import { giveawayPrefixOf, redisGiveawayStoreOf, type GiveawayStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** `key` — which store it is (the deployment's prefix), so the page's short cache of reads never mixes two. */
export type Giveaway = Readonly<{ store: GiveawayStore; prize: string | null; fixtures: boolean; key: string }>;

export async function giveawayOf(env: Env = process.env, now: number = Date.now()): Promise<Giveaway | null> {
  const mode = giveawayModeOf(env);
  if (mode === 'fixtures') return { store: await fixtureStore(now), prize: prizeOf(env), fixtures: true, key: 'fixtures' };
  if (mode !== 'on') return null;
  const store = redisGiveawayStoreOf(env);
  return store ? { store, prize: prizeOf(env), fixtures: false, key: giveawayPrefixOf(env) } : null;
}

/** The store the operator's console writes: the fixtures with its own, else this deployment's Redis whether or not the page is on. */
export async function deskGiveawayStore(env: Env, fixtures: boolean, now: number = Date.now()): Promise<GiveawayStore | null> {
  if (fixtures || giveawayModeOf(env) === 'fixtures') return fixtureStore(now);
  return redisGiveawayStoreOf(env);
}
