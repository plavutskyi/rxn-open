/**
 * The competitions' readers from this deployment: Hyperliquid's public `/info`, paid from the store's budget a
 * minute (`read.ts` `budgeted`), and the overview's store of the builder's daily files — or, with the fixtures, made-up
 * readings that never reach the network (`fixtures.ts`).
 *
 * Server only. Relative imports only.
 */

import { tallyFrom } from '../../engine/competition.ts';
import { infoFetch } from '../../engine/info.ts';
import { fixtureCupFigures, fixtureCupFold } from '../cup/fixtures.ts';
import { addressRoom } from './address.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import { statsStoreOf } from '../stats/stores.ts';
import { fixtureAccount, fixtureVolume } from './fixtures.ts';
import { budgeted, builderVolumes, hyperliquidAccount, hyperliquidIdle, hyperliquidLive, JOIN_WEIGHT_PER_MINUTE, WEIGHT_PER_MINUTE, type ReadAccount, type ReadIdle, type ReadLive, type ReadVolumes } from './read.ts';
import { fixturesHere, type CompetitionStore } from './store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type Readers = Readonly<{ account: ReadAccount; volumes: ReadVolumes; live: ReadLive; idle: ReadIdle }>;

/** The made-up readers: every wallet read whole in one turn, every day's file out the night after, every wallet live. */
const fixtureReaders: Readers = {
  // A team of the made-up Community Cup gets the cup's made-up figures too (`lib/cup/fixtures.ts`).
  account: async (address, from, until, _end, _kept, cup) => {
    const read = { ...tallyFrom(from), caughtUp: true, settled: true };
    if (!cup) return { progress: { from, fills: read, funding: read }, account: fixtureAccount(address), spent: false };
    return { progress: { from, fills: read, funding: read, cup: fixtureCupFold(address, from, until) }, account: fixtureAccount(address), spent: false, cup: fixtureCupFigures(address, from, until) };
  },
  volumes: async (days, addresses) => {
    const done = days.filter((d) => Date.parse(`${d}T00:00:00Z`) + 86_400_000 + 2 * 3_600_000 <= Date.now());
    const each = (a: string) => fixtureVolume(a) / Math.max(1, days.length);
    return { days: done.map((day) => ({ day, traders: Object.fromEntries(addresses.map((a) => [a, each(a)])) })), through: done.at(-1) ?? null };
  },
  live: async () => 'live',
  // No made-up wallet is thin: none is ever let go.
  idle: async () => 'active',
};

/**
 * The tables' (and the Community Cup's) reading ceiling now: their own, never past what Hyperliquid's address has left
 * after the site's other pools and the join checks' ceiling (`lib/competitions/address.ts`).
 */
export const readRoomOf = (env: Env): ((now: number) => Promise<number>) => addressRoom(projectRedisOf(env, fetch, 3_000), env, WEIGHT_PER_MINUTE, JOIN_WEIGHT_PER_MINUTE);

export function readersOf(store: CompetitionStore, env: Env = process.env, deskFixtures = false): Readers {
  if (fixturesHere(env) || deskFixtures) return fixtureReaders;
  // Each read bounded: a page waits for a few at most (`lib/competitions/read.ts` `tableOf`).
  const info = infoFetch(fetch, 8_000);
  const joins = budgeted(info, store, Date.now, JOIN_WEIGHT_PER_MINUTE, 'join');
  // The tables' reading yields to the site's other pools of Hyperliquid's weight; the join checks keep their own ceiling.
  const room = readRoomOf(env);
  return { account: hyperliquidAccount(budgeted(info, store, Date.now, WEIGHT_PER_MINUTE, 'read', room)), volumes: builderVolumes(statsStoreOf(env)), live: hyperliquidLive(joins), idle: hyperliquidIdle(joins) };
}
