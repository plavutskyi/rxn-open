/**
 * The creator programme on this deployment: its store of applications — the project's Redis, or made-up ones
 * in memory — and the amount one trader who counts is worth when the deployment says it. Null store while the
 * programme is off: rxn.gg/creators is the site's 404 and the partner cabinet has no row for it.
 *
 * Server only.
 */

import { bountyOf, creatorModeOf } from './flag.ts';
import { fixtureCreatorStore, redisCreatorStoreOf, type CreatorStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export function creatorStoreOf(env: Env = process.env): CreatorStore | null {
  const mode = creatorModeOf(env);
  if (mode === 'fixtures') return fixtureCreatorStore();
  if (mode !== 'on') return null;
  return redisCreatorStoreOf(env);
}

/** The console's store: the fixtures with its own, else this deployment's Redis whether or not the page is on. */
export function deskCreatorStore(env: Env, fixtures: boolean): CreatorStore | null {
  if (fixtures || creatorModeOf(env) === 'fixtures') return fixtureCreatorStore();
  return redisCreatorStoreOf(env);
}

export { bountyOf };
