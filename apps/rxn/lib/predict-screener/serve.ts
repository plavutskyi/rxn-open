import { createHlReader, type Network } from '../reads/hl.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { sharedWeight } from '../v1/budget.ts';
import { memoryWindow, redisWindow, type Window } from '../v1/window.ts';
import { readScreen, screenCache, screenState, type Info } from './read.ts';
import type { ScreenWire } from './wire.ts';

/**
 * The prediction screener's reader on the server, made once per instance. Its weight comes out of the one
 * budget every instance of RXN's server shares with the public REST, replays, push and the screener of perps — the
 * project's Redis window `hl-weight` under this deployment's prefix (`lib/v1/budget.ts`) — and only while that budget,
 * all of them counted, stays under a ceiling: the day of every side, the list and the perps' middles under `SCREEN_SHARE`;
 * books and candles sooner, under `SCREEN_MORE_SHARE`, so the day always has room past them. While Redis fails, or where
 * there is none, the instance keeps to `SCREEN_LOCAL` of its own, books and candles to `SCREEN_MORE_LOCAL`.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

/** The server's weight a minute — of all its reads together — under which the screener's day may still be read. */
export const SCREEN_SHARE = 400;
/** …and under which its books and candles may: `SCREEN_SHARE` less the room the day keeps. */
export const SCREEN_MORE_SHARE = 300;
/** What one instance may spend a minute — and without the shared budget, all it may — on the day, and on books and candles. */
export const SCREEN_LOCAL = 200;
export const SCREEN_MORE_LOCAL = 240;

/** This deployment's prefix in the project's Redis — the public REST's own (`lib/v1/server.ts` `v1PrefixOf`). */
export const screenPrefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? 'rxn:v1:' : `rxn:v1:${env.VERCEL_ENV?.trim() || 'local'}:`);

/** The two readers: the day's under the higher ceiling, books' and candles' under the lower — one count, two ceilings. */
export function screenReaders(network: Network, window: Window | null, now: () => number = Date.now): Readonly<{ info: Info; more: Info }> {
  const own = memoryWindow();
  const day = window ? sharedWeight(window, now, SCREEN_SHARE, { window: own, limit: SCREEN_LOCAL }) : null;
  const rest = window ? sharedWeight(window, now, SCREEN_MORE_SHARE, { window: own, limit: SCREEN_MORE_LOCAL }) : null;
  const dayReader = createHlReader({ network, budget: SCREEN_LOCAL, reserve: 0, timeoutMs: 6_000, shared: day });
  const moreReader = createHlReader({ network, budget: SCREEN_MORE_LOCAL, reserve: 0, timeoutMs: 6_000, shared: rest });
  return { info: (body) => dayReader.info(body), more: (body) => moreReader.info(body) };
}

let snapshot: Readonly<{ get(): Promise<ScreenWire | null> }> | null = null;

/** The instance's one snapshot: every visitor's answer while it is fresh (`read.ts` `screenCache`). */
export function screenSnapshotOf(network: Network, env: Env = process.env): Readonly<{ get(): Promise<ScreenWire | null> }> {
  if (snapshot) return snapshot;
  const redis = projectRedisOf(env, fetch, 3_000);
  const { info, more } = screenReaders(network, redis ? redisWindow(redis, screenPrefixOf(env)) : null);
  const state = screenState();
  snapshot = screenCache((now) => readScreen(info, now, state, undefined, more));
  return snapshot;
}
