/**
 * Missions' fixtures, for a machine of one's own (`RXN_MISSIONS=fixtures`, never on a deployment) and the
 * tests: Hyperliquid's answers from `recorded.ts`, counted back from the moment the process started, and a store in
 * memory (`lib/memory-redis.ts`) where `FRIEND` took `READY`'s invitation. Made-up addresses, made-up figures.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { memoryRedis } from '../memory-redis.ts';
import type { Info } from './read.ts';
import { FRIEND, FRIEND_SINCE_MS, READY, recordedInfoAt } from './recorded.ts';
import { redisMissionsStore, type MissionsStore } from './store.ts';

/** The moment the made-up answers stand at: when the process started, to the hour. */
export const FIXTURES_AT = Math.floor(Date.now() / 3_600_000) * 3_600_000;

export const fixtureInfo: Info = recordedInfoAt(FIXTURES_AT);

/** A store in memory with `FRIEND` invited by `READY`. */
export async function seedFixtures(store: MissionsStore, base: number = FIXTURES_AT): Promise<void> {
  await store.bindFriend(FRIEND, READY, base - FRIEND_SINCE_MS);
}

const FIXTURES = Symbol.for('rxn-missions-fixtures');

/** One fixtures store for the whole process. */
export function fixtureStore(): MissionsStore {
  const held = globalThis as unknown as Record<symbol, MissionsStore | undefined>;
  if (!held[FIXTURES]) {
    const store = redisMissionsStore(memoryRedis().call);
    void seedFixtures(store);
    held[FIXTURES] = store;
  }
  return held[FIXTURES]!;
}
