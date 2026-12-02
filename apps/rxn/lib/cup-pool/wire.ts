/**
 * The RXN Cup's readers on this server: Hyperliquid's public `/info` and its explorer on mainnet, the
 * partners' joins (whether a partner's code ever named a wallet: its fills then keep the partners' most back), and RXN's
 * own builder income by day as the overview keeps it from the venue's indexer (`lib/stats/stats.ts`) — the ceiling the
 * pool never passes. In `fixtures`, the made-up season in memory and no reader at all.
 *
 * The readers of the joined wallets (`cupReadersOf`) answer whatever the switch says: every season anyone joined is read
 * up to its end or its close for good, and a week after — a cup switched off, its share taken away or its page gone
 * stops joins, never the count of a fill that already earns no cashback.
 *
 * Server only. Relative imports only.
 */

import { dayOf, seasonOf } from '../../engine/cup-pool.ts';
import { addressRoom } from '../competitions/address.ts';
import { JOIN_WEIGHT_PER_MINUTE } from '../competitions/read.ts';
import { partnerRedisOf, partnerStoreOf } from '../partners/store.ts';
import { daysBetween } from '../stats/stats.ts';
import { statsStoreOf } from '../stats/stores.ts';
import { URLS } from '../vendor/rxn-report/src/config.ts';
import { redisWindow } from '../v1/window.ts';
import { COMMUNITY_CUPS, communityOk, type CommunityCup } from './communities.ts';
import { FIXTURE_COMMUNITY, fixtureNamed, seedFixtures } from './fixtures.ts';
import { builderOf, cupPoolSetupOf, type CupPoolSetup } from './flag.ts';
import { cupEndOf, sealCups } from './pause.ts';
import type { Named, ReadDeps } from './read.ts';
import { cupPoolStoreFor, cupPoolStoreOf, cupSeasonsOf, type CupPoolStore, type CupSeasons } from './store.ts';
import { CUP_POOL_WEIGHT } from './weight.ts';

type Env = Readonly<Record<string, string | undefined>>;

const DAY_MS = 86_400_000;
/** A season's wallets are read on this long after its end or close: a reading paused then catches up. */
export const READ_ON_MS = 7 * DAY_MS;

/** The communities' cups here: the list in code, and the made-up one under `fixtures`. */
export const communitiesOf = (setup: CupPoolSetup | null): readonly CommunityCup[] => (setup?.mode === 'fixtures' ? [FIXTURE_COMMUNITY] : COMMUNITY_CUPS.filter(communityOk));

/** Hyperliquid's public explorer: a transaction by its hash, a wallet's latest transactions. */
const EXPLORER_URL = 'https://rpc.hyperliquid.xyz/explorer';

const postOf = (url: string, name: string) => async (body: unknown): Promise<unknown> => {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8_000), cache: 'no-store' });
  // The status rides along: a refusal of this very ask (4xx) is told apart from the venue out of reach (`read.ts` `unreadable`).
  if (!response.ok) throw Object.assign(new Error(`hyperliquid ${name} ${response.status}`), { status: response.status });
  return response.json();
};
const info = postOf(URLS.info, 'info');
const explorer = postOf(EXPLORER_URL, 'explorer');

/** Whether a partner's code ever named a wallet: every join kept, whether it holds or not — the partners' most kept back. */
export async function namedOf(env: Env): Promise<Named> {
  const store = partnerStoreOf(env);
  if (!store) return () => false;
  const named = new Set((await store.log()).joins.map((j) => j.referee.toLowerCase()));
  return (a) => named.has(a.toLowerCase());
}

/**
 * RXN's builder income by UTC day of the season so far, micro-USDC, as the indexer reported it; a day not reported is
 * absent — and so is a day it reported only part of (fewer than its 24 hours): read as «not reported yet» until it is whole.
 */
export async function incomeOf(env: Env, setup: CupPoolSetup, now: number): Promise<Record<string, number>> {
  const stats = statsStoreOf(env);
  const { start, end } = seasonOf(setup.from);
  const last = Math.min(end - DAY_MS, now);
  if (!stats || last < start) return {};
  const days = daysBetween(setup.from, dayOf(last));
  const out: Record<string, number> = {};
  for (const day of await stats.indexer(days)) if (day && day.hours >= 24 && Number.isFinite(day.fees) && day.fees >= 0) out[day.day] = Math.floor(day.fees * 1_000_000);
  return out;
}

export type CupPoolWire = Readonly<{
  setup: CupPoolSetup;
  store: CupPoolStore;
  communities: readonly CommunityCup[];
  named: () => Promise<Named>;
  /** RXN's income by day, for the ceiling; null — none applies (a made-up season). */
  income: (now: number) => Promise<Record<string, number>>;
  /** When this season's cup was closed for good (`<season>:closed`, `pause.ts`): no join, nothing read past it. */
  closedAt: number | null;
}>;

/** Everything the cup needs here, or null — off, or no store. Under `fixtures` the made-up season is seeded, and nothing is read. */
export async function cupPoolWireOf(env: Env = process.env, now = Date.now()): Promise<CupPoolWire | null> {
  const setup = cupPoolSetupOf(env, now);
  const store = cupPoolStoreOf(env, now);
  if (!setup || !store) return null;
  const communities = communitiesOf(setup);
  if (setup.mode === 'fixtures') {
    await seedFixtures(store, setup, now);
    return { setup, store, communities, named: async () => fixtureNamed, income: async () => ({}), closedAt: null };
  }
  // Every close due written first: sub-builders on close the season at the first read that finds them.
  await sealCups(env, now).catch(() => []);
  return { setup, store, communities, named: () => namedOf(env), income: (at) => incomeOf(env, setup, at), closedAt: await store.season.closed() };
}

/** What reading a season needs besides its store: Hyperliquid's calls, the partners' joins, the address's room, a clock. */
export type ReadIo = Pick<ReadDeps, 'info' | 'explorer' | 'named' | 'room' | 'now'>;

/**
 * The readers of every season still to read: each season anyone joined, up to its end or its close for good, and
 * `READ_ON_MS` after. Its share is the one on here for it (`on`); none on (switched off, another season set, no share) —
 * 0, and each wallet counts at the share it was counted at, or the one its join named (`read.ts` `termsOf`).
 */
export async function seasonReadersOf(seasons: CupSeasons, storeFor: (season: string) => CupPoolStore | null, on: CupPoolSetup | null, builder: string, io: ReadIo, now: number, board?: (setup: CupPoolSetup) => ReadDeps['board']): Promise<ReadDeps[]> {
  const out: ReadDeps[] = [];
  for (const season of await seasons.seasons()) {
    if (now >= (await cupEndOf(seasons, season)) + READ_ON_MS) continue;
    const store = storeFor(season);
    if (!store) continue;
    const setup: CupPoolSetup = { mode: 'on', from: season, shareBps: on?.mode === 'on' && on.from === season ? on.shareBps : 0, builder };
    const drawn = board?.(setup);
    out.push({ ...io, store, setup, ...(drawn ? { board: drawn } : {}) });
  }
  return out;
}

/** The readers of every season still to read here, whatever the switch says (`seasonReadersOf`); none without Redis or under `fixtures`. */
export async function cupReadersOf(env: Env = process.env, now = Date.now()): Promise<ReadDeps[]> {
  const seasons = cupSeasonsOf(env);
  if (!seasons) return [];
  const room = addressRoom(partnerRedisOf(env), env, CUP_POOL_WEIGHT, JOIN_WEIGHT_PER_MINUTE, redisWindow, 'cup-pool');
  const board = (setup: CupPoolSetup) => ({ communities: communitiesOf(setup), income: (at: number) => incomeOf(env, setup, at) });
  return seasonReadersOf(seasons, (season) => cupPoolStoreFor(env, season), cupPoolSetupOf(env, now), builderOf(env), { info, explorer, named: () => namedOf(env), room, now: Date.now }, now, board);
}
