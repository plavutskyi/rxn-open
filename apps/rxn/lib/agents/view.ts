/**
 * What the market's pages show, read on the server: every agent anyone can see, its record from the weekly
 * statements (real fills only), and how many runs it had — ranked (`rankOf`). One agent's page adds its passport
 * (`passport.ts`). Nothing leaves the record: a withdrawn agent — by its creator or by RXN — keeps its page and
 * its place on the shelf, under «Withdrawn». Server only.
 */

import { partnerStoreOf } from '../partners/store.ts';
import type { Statement } from '../partners/books.ts';
import { houseShelf, removedListings, visibleListing, visibleListings, weeksOf } from './http.ts';
import { HIDDEN_AGENTS } from './rules.ts';
import { rankOf, recordsOf, type AgentRecord, type Run } from './ledger.ts';
import type { Listing } from './listing.ts';
import { passportOf, type Passport, type StatementWeek } from './passport.ts';
import { agentResults, type AgentResults } from './results.ts';
import { modeOf } from './listing.ts';
import { agentStoreOf, fixtureWeeksOf, marketOpen, type AgentStore } from './store.ts';
import { demoAgentOf } from './demo-agents.ts';
import { partnerRedisOf } from '../partners/store.ts';
import { AGENT_ARENA, CREATORS, HL } from '../network.ts';
import { SEASON, SEASON_OPEN } from '../points/view.ts';
import { agentRunsOf, creatorWeeksOf, type AgentRuns, type CreatorWeek } from './creator.ts';
import type { Version } from './source.ts';
import { seasonOf, sinceLaunch, type Season } from '../../engine/arena.ts';
import { lz4Decode } from '../vendor/rxn-report/src/lz4.ts';
import { BUILDER, LAUNCH_DAY } from '../vendor/rxn-report/src/config.ts';
import { arenaSnapshot, builderFileOf, infoOf, memoryArenaCache, redisArenaCache, ARENA_PREFIX, type ArenaCache, type ArenaSnapshot } from './arena-read.ts';

/** On the market; withdrawn by its creator (no new run, its words stay); taken down by RXN (its words gone). */
export type Standing = 'open' | 'withdrawn' | 'removed';

/**
 * `selfWithdrawnAt` — one of RXN's own that the market's store keeps as withdrawn by itself in the Demo league,
 * and when: the pages say so even while the league cannot be read (`lib/agents/demo.ts` `selfWithdrawnOf`).
 */
export type Card = Readonly<{ listing: Listing; record: AgentRecord | null; runs: number; standing: Standing; selfWithdrawnAt?: number }>;

async function weeks(): Promise<readonly StatementWeek[]> {
  const fixtures = fixtureWeeksOf();
  if (fixtures) return fixtures;
  const partners = partnerStoreOf();
  return partners ? weeksOf(await partners.statements().catch(() => [] as readonly Statement[])) : [];
}

/** The weekly statements as the market's pages read them: real fills only. Read once by a page that needs them twice. */
export const statementWeeks = (): Promise<readonly StatementWeek[]> => weeks();

const standingOf = (l: Listing, removed: ReadonlySet<string>): Standing => (removed.has(l.id) ? 'removed' : l.withdrawnAt !== undefined ? 'withdrawn' : 'open');

/** Which of RXN's own agents the store keeps as withdrawn by themselves in the Demo league — only in a build with it. */
async function selfWithdrawals(store: AgentStore | null, listings: readonly Listing[]): Promise<ReadonlyMap<string, number>> {
  const ids = listings.filter((l) => l.creator === null && demoAgentOf(l.id)).map((l) => l.id);
  if (!store || !AGENT_ARENA || !ids.length) return new Map();
  return store.selfWithdrawals(ids).catch(() => new Map<string, number>());
}

const withSelf = (card: Card, self: ReadonlyMap<string, number>): Card => (self.has(card.listing.id) ? { ...card, selfWithdrawnAt: self.get(card.listing.id)! } : card);

/**
 * The market: open or not, the agents on it ranked — losses with the rest — how many of the ranked are up and down, and
 * the withdrawn ones with their records.
 */
export async function marketView(read?: readonly StatementWeek[]): Promise<Readonly<{ open: boolean; cards: readonly Card[]; withdrawn: readonly Card[]; up: number; down: number }>> {
  const store = agentStoreOf();
  const [listings, removed, kept, runs] = await Promise.all([visibleListings(store), removedListings(store), read ?? weeks(), store ? store.runCounts().catch(() => new Map<string, number>()) : new Map<string, number>()]);
  const recs = recordsOf(kept);
  const gone = new Set(removed.map((l) => l.id));
  const cardOf = (listing: Listing): Card => ({ listing, record: recs.get(listing.id) ?? null, runs: runs.get(listing.id) ?? 0, standing: standingOf(listing, gone) });
  const self = await selfWithdrawals(store, listings);
  const all = rankOf([...listings, ...removed], recs, runs).map((l) => withSelf(cardOf(l), self));
  const cards = all.filter((c) => c.standing === 'open');
  const ranked = cards.filter((c) => c.record?.ranked && c.record.returnBps !== null);
  return {
    open: marketOpen(),
    cards,
    withdrawn: all.filter((c) => c.standing !== 'open'),
    up: ranked.filter((c) => c.record!.returnBps! >= 0).length,
    down: ranked.filter((c) => c.record!.returnBps! < 0).length,
  };
}

/** One agent's page, with its passport — and, in a build with the creators' pages, the versions of its code — or null. */
export async function agentView(id: string, now: number = Date.now()): Promise<(Card & Readonly<{ open: boolean; passport: Passport; results: AgentResults; versions: readonly Version[] | null; weeks: readonly StatementWeek[] }>) | null> {
  if (!/^[a-z0-9-]{3,20}$/.test(id)) return null;
  const store = agentStoreOf();
  const removed = await removedListings(store);
  const listing = (await visibleListing(store, id)) ?? removed.find((l) => l.id === id) ?? null;
  if (!listing) return null;
  const code = CREATORS && store && listing.creator !== null;
  const [kept, runs, counts, versions, self] = await Promise.all([
    weeks(),
    store ? store.runs().catch(() => [] as readonly Run[]) : ([] as readonly Run[]),
    store ? store.runCounts().catch(() => new Map<string, number>()) : new Map<string, number>(),
    code ? store.versions([id]).then((m) => m.get(id) ?? [], () => null) : null,
    selfWithdrawals(store, [listing]),
  ]);
  const recs = recordsOf(kept);
  return {
    ...(self.has(id) ? { selfWithdrawnAt: self.get(id)! } : {}),
    versions,
    open: marketOpen(),
    listing,
    record: recs.get(id) ?? null,
    runs: counts.get(id) ?? 0,
    standing: standingOf(listing, new Set(removed.map((l) => l.id))),
    passport: passportOf({ listing, weeks: kept, runs, now }),
    // Its results card, from the same statements: removed or withdrawn, the record stays its own.
    results: agentResults({ listing, weeks: kept, trades: modeOf(listing) === 'trade' }),
    // The statements read once, for the new page's curve of its weeks (`hub.ts` `liveRecordOf`).
    weeks: kept,
  };
}

/** An agent on its creator's page: its card, the versions of its code, and its runs. */
export type CreatorAgent = Card & Readonly<{ versions: readonly Version[]; runsOf: AgentRuns }>;

export type CreatorView = Readonly<{
  address: string;
  agents: readonly CreatorAgent[];
  weeks: readonly CreatorWeek[];
  feesMicro: number;
  earnedMicro: number;
  /** Whether every part was read: a store or the statements that did not answer leave the page with what it has. */
  whole: boolean;
}>;

/**
 * rxn.gg/agents/creator/<address>: every agent the wallet published — on the market, withdrawn, or taken down
 * by RXN (its record without its words) — with the versions of its code, its runs, and the creator's weeks from the
 * partners' statements. Null for a wallet that published none.
 */
export async function creatorView(address: string, now: number = Date.now()): Promise<CreatorView | null> {
  const who = address.toLowerCase();
  const store = agentStoreOf();
  if (!store) return null;
  let whole = true;
  // A store that does not answer fails the page: never «no such creator» for one who is.
  const [listings, removed] = await Promise.all([store.listings(), removedListings(store)]);
  const gone = new Set(removed.map((l) => l.id));
  const own = listings.filter((l) => l.creator === who);
  if (!own.length) return null;
  const ids = own.map((l) => l.id);
  const [kept, runs, code] = await Promise.all([
    weeks(),
    store.runs().catch(() => ((whole = false), [] as readonly Run[])),
    store.versions(ids).catch(() => ((whole = false), new Map<string, readonly Version[]>())),
  ]);
  const recs = recordsOf(kept);
  const counts = new Map<string, number>();
  for (const r of runs) counts.set(r.agent, (counts.get(r.agent) ?? 0) + 1);
  const ranked = rankOf(own, recs, counts);
  const agents = ranked.map((listing): CreatorAgent => {
    const versions = code.get(listing.id) ?? [];
    return { listing, record: recs.get(listing.id) ?? null, runs: counts.get(listing.id) ?? 0, standing: standingOf(listing, gone), versions, runsOf: agentRunsOf(runs, listing.id, versions, now) };
  });
  const earned = creatorWeeksOf(kept, who);
  return { address: who, agents, weeks: earned.weeks, feesMicro: earned.feesMicro, earnedMicro: earned.earnedMicro, whole };
}

type Env = Readonly<Record<string, string | undefined>>;
const deployed = (env: Env) => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';
let memory: ArenaCache | null = null;

/**
 * Where the arena keeps its reads: the agent market's Redis — a deployment's own keys, as the market's — or,
 * with the made-up market or no Redis, this server's memory.
 */
function arenaCacheOf(env: Env = process.env): ArenaCache {
  const fixtures = env.RXN_AGENT_MARKET?.trim() === 'fixtures' && !deployed(env);
  const redis = fixtures ? null : partnerRedisOf(env);
  if (redis) return redisArenaCache(redis, env.VERCEL_ENV === 'production' ? ARENA_PREFIX : `${ARENA_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
  return (memory ??= memoryArenaCache());
}

/**
 * RXN's own wallets: the builder's, and those `RXN_OWN_WALLETS` names (addresses, comma-separated; server
 * only). None of them is in an arena table — the house agents run on them, and RXN judges no agent by its own trades.
 */
export function rxnWalletsOf(builder: string, env: Env = process.env): ReadonlySet<string> {
  const listed = (env.RXN_OWN_WALLETS ?? '').split(/[\s,]+/).map((a) => a.trim().toLowerCase());
  return new Set([builder.toLowerCase(), ...listed].filter((a) => /^0x[0-9a-f]{40}$/.test(a)));
}

/** An agent as the arena names it: its listing and where it stands on the market. */
export type ArenaAgent = Readonly<{ listing: Listing; standing: Standing }>;

/**
 * The arena's season is RXN's: the same first day (`RXN_SEASON_START`) and the same weeks (`SEASON.weeks`). Until it is
 * open — no day named, or a day still ahead — the arena counts one stretch from the agent market's first week, never
 * reset (`sinceLaunch`), and no page says a season: no «Season 1», no dates, no day of it. RXN has one season so far: once it is over, the arena's stands at its end, as /points does.
 */
export function arenaFirstOf(start: string | null = SEASON_OPEN?.start ?? null): number | null {
  return start === null ? null : Date.parse(`${start}T00:00:00Z`);
}

export type ArenaSeason = Readonly<{ season: Season; open: boolean }>;

export function arenaSeasonOf(now: number, first: number | null = arenaFirstOf(), weeks: number = SEASON.weeks, n: number = SEASON.n): ArenaSeason {
  const season = first === null ? null : seasonOf(n, now, first, weeks);
  return season ? { season, open: true } : { season: sinceLaunch(now), open: false };
}

/** The line to the arena on rxn.gg/agents: none without the arena; its season's day only once RXN's season is open. */
export type ArenaBand = Readonly<{ season: Readonly<{ n: number; day: number; days: number }> | null }>;

export function arenaBand(now: number, arena: boolean = AGENT_ARENA, first: number | null = arenaFirstOf()): ArenaBand | null {
  if (!arena) return null;
  const { season, open } = arenaSeasonOf(now, first);
  return { season: open ? { n: season.n, day: season.day, days: season.days } : null };
}

/**
 * rxn.gg/agents/arena: the season — RXN's, or the stretch before it (`arenaSeasonOf`) — its board as the last read
 * left it, and each agent of it. `later` runs a read after the page is sent (`after` of `next/server`). `open`: whether a
 * page may say the season.
 */
export async function arenaView(later: (task: () => Promise<unknown>) => void, env: Env = process.env, first: number | null = arenaFirstOf()): Promise<Readonly<{ season: Season; open: boolean; snapshot: ArenaSnapshot | null; agents: Readonly<Record<string, ArenaAgent>> }> | null> {
  const store = agentStoreOf();
  const fixtures = env.RXN_AGENT_MARKET?.trim() === 'fixtures';
  const builder = /^0x[0-9a-fA-F]{40}$/.test(env.RXN_BUILDER?.trim() ?? '') ? env.RXN_BUILDER!.trim() : BUILDER;
  const [listings, removed] = await Promise.all([visibleListings(store), removedListings(store)]);
  const gone = new Set(removed.map((l) => l.id));
  const all = [...listings, ...removed];
  const found = await arenaSnapshot(
    {
      cache: arenaCacheOf(),
      info: infoOf(HL.info),
      now: Date.now,
      // A store that does not answer fails the read: never a board written without the creators' agents.
      listings: async () => [...(await houseShelf(store)), ...(store ? await store.listings() : [])].filter((l) => !HIDDEN_AGENTS.includes(l.id)).concat(removed),
      removed: async () => gone,
      // A store that does not answer fails the read: the board kept stays as it was.
      runs: async () => (store ? store.runs() : []),
      // RXN's builder file for the rules against farming: mainnet only, never the made-up market's.
      file: HL.network === 'mainnet' && !fixtures ? builderFileOf(builder, fetch, lz4Decode) : undefined,
      firstDay: LAUNCH_DAY,
      rxnWallets: rxnWalletsOf(builder, env),
      // RXN's season once it is open; until then the stretch since the market's first week, said nowhere.
      season: (now) => arenaSeasonOf(now, first).season,
    },
    later,
  );
  if (!found) return null;
  const agents: Record<string, ArenaAgent> = {};
  for (const l of all) agents[l.id] = { listing: l, standing: standingOf(l, gone) };
  return { ...found, open: found.season.n !== 0, agents };
}
