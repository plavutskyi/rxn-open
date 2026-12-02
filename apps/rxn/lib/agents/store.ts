/**
 * Where the agent market keeps what was signed: creators' agents and people's runs. On rxn.gg it is the same
 * Upstash Redis as the partners' (`rxn-store`) under `rxn:agents:`; the money — each week's results and shares — lives
 * in the partners' statements (`../partners/books.ts`), never here.
 *
 * - **Open or not** is the deployment's `RXN_AGENT_MARKET`: `open` takes new agents and runs; anything else shows the
 *   market (RXN's own agents and what was published) and takes nothing new. `fixtures` — made-up agents and runs to
 *   look at the pages on this machine, refused on any deployment.
 * - **A number** for each agent, once, from a counter (`seq`) starting past the house shelf: its orders' tag.
 *
 * The store keeps no secret: wallets are public; a run is the account's own signed words.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { HIT_SCRIPT, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { partnerRedisOf } from '../partners/store.ts';
import { FIRST_CREATOR_N, HOUSE } from './house.ts';
import { listingOf, type Draft, type Listing } from './listing.ts';
import type { AgentLine, Run } from './ledger.ts';
import { AGENT } from './rules.ts';
import { versionsOf, withVersion, type Version } from './source.ts';
import { DEMO_LEAGUE } from '../../engine/demo-league.ts';

export type PublishResult = Readonly<{ ok: true; listing: Listing } | { ok: false; why: 'taken' | 'too-many' }>;

/** A version of an agent's code signed: the versions now, or why not — not the creator's agent, or too many. */
export type DeclareResult = Readonly<{ ok: true; versions: readonly Version[] } | { ok: false; why: 'missing' | 'too-many' }>;

/** Runs one account may sign in all: a person re-runs, nobody fills the log. */
export const RUNS_PER_ACCOUNT = 60;

export interface AgentStore {
  listing(id: string): Promise<Listing | null>;
  listings(): Promise<readonly Listing[]>;
  /** A creator's agent, given its number; `taken` — the id is another's; `too-many` — the wallet has `AGENT.perCreator`. */
  publish(draft: Draft, creator: string, at: number): Promise<PublishResult>;
  /**
   * A creator's agent off the market: no new run from `at`; its listing, page and record stay. `missing` —
   * no such agent of theirs; once withdrawn it stays so, from the first time.
   */
  withdrawAgent(id: string, creator: string, at: number): Promise<Readonly<{ ok: true; listing: Listing } | { ok: false; why: 'missing' }>>;
  /**
   * A version of the creator's own agent's code (`source.ts`): the same commit again is checked again in place,
   * a new one goes last. `missing` — no such agent of theirs; `too-many` — it has `SOURCE.maxVersions`.
   */
  declare(id: string, creator: string, version: Version): Promise<DeclareResult>;
  /** The versions of each agent asked for, oldest first; an agent with none is left out. */
  versions(ids: readonly string[]): Promise<ReadonlyMap<string, readonly Version[]>>;
  /** A signed run, kept; false when the account has signed `RUNS_PER_ACCOUNT` already. */
  run(run: Run): Promise<boolean>;
  /** Every run, for the weekly job. */
  runs(): Promise<readonly Run[]>;
  /** Runs signed to date, per agent. */
  runCounts(): Promise<ReadonlyMap<string, number>>;
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /**
   * The moment a build with the arena first showed RXN's own agents to the house plan (`house.ts`
   * `housePlanned`): kept once, the first time it is asked, and the same ever after.
   */
  planAt(now: number): Promise<number>;
  /**
   * When one of RXN's own agents withdrew itself in this Demo league (it fell its drawdown ceiling, or lost its
   * budget), or null: kept the first time anything on rxn.gg sees it (`keepSelfWithdrawn`) and never undone in this league
   * — no later read of it, one that fails or one whose history no longer reaches back, puts the agent on the market again.
   * A league that starts again on another day (`DEMO_LEAGUE.start`) is another league: what was kept of the last one is not
   * read for it (`selfFieldOf`).
   */
  selfWithdrawn(id: string): Promise<number | null>;
  /** Keeps when RXN's own agent `id` withdrew itself, the first time only: the moment kept, which a later call never moves. */
  keepSelfWithdrawn(id: string, at: number): Promise<number>;
  /** Of RXN's own agents `ids`, the ones kept as withdrawn by themselves in this league, and when — for the pages. */
  selfWithdrawals(ids: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /**
   * The hour of the latest board of this league that showed RXN's own agent `id` trading on, or null: what any instance
   * read, for an instance that cannot read the league itself just then (`lib/agents/http.ts` `selfWithdrawnAt`).
   */
  selfChecked(id: string): Promise<number | null>;
  /** Keeps that hour — only past the hour kept, whichever instance wrote it: an older one changes nothing. */
  keepSelfChecked(id: string, hour: number): Promise<void>;
}

/**
 * The field RXN's own agent's word in the Demo league is kept under: its id and the league's start. Rules that start the
 * league again on another day start a new record, and nothing kept of the old one stands for it — no hand has to clear it.
 */
export const selfFieldOf = (id: string, start: number = DEMO_LEAGUE.start): string => `${id}@${start}`;

/**
 * Keeps the hour of «trades on» in one step on the server (`KEYS[1]` the hash, `ARGV` the field and the hour): written
 * only past the hour kept, and answered with the hour kept after — so an instance on an older board, one standing in or
 * one that read the league later, never writes its hour over a newer one another instance wrote.
 */
const LATEST_HOUR_SCRIPT = `-- rxn:agents:latest-hour
local kept = tonumber(redis.call('HGET', KEYS[1], ARGV[1]) or '0') or 0
if tonumber(ARGV[2]) > kept then
  redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
  return ARGV[2]
end
return redis.call('HGET', KEYS[1], ARGV[1])`;

const RESERVED_IDS = new Set(['new', 'mine', 'run', 'publish', 'house', 'market', 'agents', ...HOUSE.map((l) => l.id)]);
const HOUSE_IDS = HOUSE.map((l) => l.id);

export function memoryAgentStore(): AgentStore {
  const agents = new Map<string, Listing>();
  const runs: Run[] = [];
  const code = new Map<string, readonly Version[]>();
  const hits = new Map<string, number[]>();
  const selfWithdrawn = new Map<string, number>();
  const selfChecked = new Map<string, number>();
  let seq = FIRST_CREATOR_N - 1;
  let plannedAt: number | null = null;
  return {
    async planAt(now) {
      plannedAt ??= now;
      return plannedAt;
    },
    async selfWithdrawn(id) {
      return selfWithdrawn.get(selfFieldOf(id)) ?? null;
    },
    async keepSelfWithdrawn(id, at) {
      const field = selfFieldOf(id);
      if (!selfWithdrawn.has(field)) selfWithdrawn.set(field, Math.floor(at));
      return selfWithdrawn.get(field)!;
    },
    async selfWithdrawals(ids) {
      return new Map(ids.flatMap((id) => (selfWithdrawn.has(selfFieldOf(id)) ? [[id, selfWithdrawn.get(selfFieldOf(id))!] as const] : [])));
    },
    async selfChecked(id) {
      return selfChecked.get(selfFieldOf(id)) ?? null;
    },
    async keepSelfChecked(id, hour) {
      const field = selfFieldOf(id);
      if ((selfChecked.get(field) ?? 0) < hour) selfChecked.set(field, Math.floor(hour));
    },
    async listing(id) {
      return agents.get(id) ?? null;
    },
    async listings() {
      return [...agents.values()];
    },
    async publish(draft, creator, at) {
      const address = creator.toLowerCase();
      if (agents.has(draft.id) || RESERVED_IDS.has(draft.id)) return agents.get(draft.id)?.creator === address ? { ok: true, listing: agents.get(draft.id)! } : { ok: false, why: 'taken' };
      if ([...agents.values()].filter((l) => l.creator === address).length >= AGENT.perCreator) return { ok: false, why: 'too-many' };
      seq += 1;
      const listing: Listing = { ...draft, n: seq, creator: address, at };
      agents.set(draft.id, listing);
      return { ok: true, listing };
    },
    async withdrawAgent(id, creator, at) {
      const held = agents.get(id);
      if (!held || held.creator !== creator.toLowerCase()) return { ok: false, why: 'missing' };
      const kept: Listing = held.withdrawnAt === undefined ? { ...held, withdrawnAt: Math.max(at, held.at) } : held;
      agents.set(id, kept);
      return { ok: true, listing: kept };
    },
    async declare(id, creator, version) {
      if (agents.get(id)?.creator !== creator.toLowerCase()) return { ok: false, why: 'missing' };
      const next = withVersion(code.get(id) ?? [], version);
      if (!next) return { ok: false, why: 'too-many' };
      code.set(id, next);
      return { ok: true, versions: next };
    },
    async versions(ids) {
      const out = new Map<string, readonly Version[]>();
      for (const id of ids) if (code.get(id)?.length) out.set(id, code.get(id)!);
      return out;
    },
    async run(r) {
      const account = r.account.toLowerCase();
      if (runs.filter((x) => x.account === account).length >= RUNS_PER_ACCOUNT) return false;
      runs.push({ ...r, account });
      return true;
    },
    async runs() {
      return [...runs];
    },
    async runCounts() {
      const out = new Map<string, number>();
      for (const r of runs) out.set(r.agent, (out.get(r.agent) ?? 0) + 1);
      return out;
    },
    async hit(key, limit, windowMs, now) {
      const kept = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (kept.length >= limit) return (hits.set(key, kept), false);
      hits.set(key, [...kept, now]);
      return true;
    },
  };
}

const parse = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const runOf = (raw: unknown): Run | null => {
  const r = parse<Record<string, unknown>>(raw);
  if (!r || typeof r.agent !== 'string' || typeof r.account !== 'string' || !/^0x[0-9a-f]{40}$/.test(r.account)) return null;
  if (![r.lossUsd, r.from, r.until].every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  return { agent: r.agent, account: r.account, lossUsd: r.lossUsd as number, from: r.from as number, until: r.until as number };
};

/** A moment kept in Redis: whole milliseconds after 1970, or null. */
const momentOf = (raw: unknown): number | null => {
  const at = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : Number.NaN;
  return Number.isSafeInteger(at) && at > 0 ? at : null;
};

export const AGENTS_PREFIX = 'rxn:agents:';

/**
 * The market in Redis. Every key under `rxn:agents:`:
 *
 *   agent:<id> → the listing (JSON) · ids → the set of ids · creator:<address> → how many it published · seq → the last number
 *   runs → the log of runs (a list) · ran:<account> → how many it signed · runs:<id> → how many runs an agent had
 *   code:<id> → the versions of its code its creator signed (JSON)
 *   self-withdrawn → a hash: `<id>@<league start>` of RXN's own agent → when it withdrew itself in that Demo league
 *    , set once (`HSETNX`) · self-checked → a hash, the same fields → the hour of the latest board that showed
 *     it trading on (`LATEST_HOUR_SCRIPT`: only past the hour kept; an instance sends it once an hour at most)
 *   hit:<kind>:<caller> → the sliding window (`HIT_SCRIPT`, as the partners')
 *
 * An id is taken with `SET NX`, and the creator's place before it, so two at once can neither hold one id nor pass the
 * cap together. Only what a route checked is written.
 */
export function redisAgentStore(call: RedisCall, prefix = AGENTS_PREFIX): AgentStore {
  const key = (name: string) => `${prefix}${name}`;
  /* The plan's moment, once read: written once and never again, so this instance asks for it once (two commands a page view). */
  let planned: number | null = null;
  /* A self-withdrawal, once read, never moves in this league; the latest hour each agent was seen trading on, as known here. */
  const withdrew = new Map<string, number>();
  const checked = new Map<string, number>();
  const store: AgentStore = {
    async planAt(now) {
      if (planned !== null) return planned;
      await call(['SET', key('house-plan-at'), String(Math.floor(now)), 'NX']);
      const at = Number(await call(['GET', key('house-plan-at')]));
      if (!Number.isSafeInteger(at) || at <= 0) throw new Error('agents: the plan moment did not read back');
      return (planned = at);
    },
    async selfWithdrawn(id) {
      const known = withdrew.get(id);
      if (known !== undefined) return known;
      const at = momentOf(await call(['HGET', key('self-withdrawn'), selfFieldOf(id)]));
      if (at !== null) withdrew.set(id, at);
      return at;
    },
    // The first moment stands: two instances that see it at once write one, and every read after gets that one.
    async keepSelfWithdrawn(id, at) {
      if (withdrew.has(id)) return withdrew.get(id)!;
      await call(['HSETNX', key('self-withdrawn'), selfFieldOf(id), String(Math.floor(at))]);
      const kept = await store.selfWithdrawn(id);
      if (kept === null) throw new Error('agents: the self-withdrawal did not read back');
      return kept;
    },
    async selfWithdrawals(ids) {
      const ask = ids.filter((id) => !withdrew.has(id));
      if (ask.length) {
        const values = await call(['HMGET', key('self-withdrawn'), ...ask.map((id) => selfFieldOf(id))]);
        (Array.isArray(values) ? values : []).forEach((v, i) => {
          const at = momentOf(v);
          if (at !== null && ask[i] !== undefined) withdrew.set(ask[i]!, at);
        });
      }
      return new Map(ids.flatMap((id) => (withdrew.has(id) ? [[id, withdrew.get(id)!] as const] : [])));
    },
    async selfChecked(id) {
      const at = momentOf(await call(['HGET', key('self-checked'), selfFieldOf(id)]));
      const best = Math.max(at ?? 0, checked.get(id) ?? 0);
      if (best > 0) checked.set(id, best);
      return best > 0 ? best : null;
    },
    // A later hour only, and once: an instance sends each hour's word one time, and the server writes it only past the
    // hour kept — never an older one over what this instance or another wrote.
    async keepSelfChecked(id, hour) {
      const at = Math.floor(hour);
      if ((checked.get(id) ?? 0) >= at) return;
      const kept = momentOf(await call(['EVAL', LATEST_HOUR_SCRIPT, 1, key('self-checked'), selfFieldOf(id), String(at)]));
      checked.set(id, Math.max(kept ?? 0, at));
    },
    async listing(id) {
      return listingOf(parse(await call(['GET', key(`agent:${id}`)])));
    },
    async listings() {
      const raw = await call(['SMEMBERS', key('ids')]);
      const ids = Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
      if (!ids.length) return [];
      const values = await call(['MGET', ...ids.map((id) => key(`agent:${id}`))]);
      return (Array.isArray(values) ? values : []).map((v) => listingOf(parse(v))).filter((l): l is Listing => l !== null);
    },
    async publish(draft, creator, at) {
      const address = creator.toLowerCase();
      if (RESERVED_IDS.has(draft.id)) return { ok: false, why: 'taken' };
      const held = await store.listing(draft.id);
      if (held) return held.creator === address ? { ok: true, listing: held } : { ok: false, why: 'taken' };
      if (Number(await call(['INCR', key(`creator:${address}`)])) > AGENT.perCreator) {
        await call(['DECR', key(`creator:${address}`)]);
        return { ok: false, why: 'too-many' };
      }
      // The number only once the id is this creator's: a refused publish spends none.
      const listing: Listing = { ...draft, n: 0, creator: address, at };
      if ((await call(['SET', key(`agent:${draft.id}`), JSON.stringify(listing), 'NX'])) !== 'OK') {
        await call(['DECR', key(`creator:${address}`)]);
        return { ok: false, why: 'taken' };
      }
      const seq = Number(await call(['INCR', key('seq')]));
      const n = Math.max(seq, FIRST_CREATOR_N);
      if (seq < FIRST_CREATOR_N) await call(['SET', key('seq'), String(n)]);
      const kept: Listing = { ...listing, n };
      await call(['SET', key(`agent:${draft.id}`), JSON.stringify(kept)]);
      await call(['SADD', key('ids'), draft.id]);
      return { ok: true, listing: kept };
    },
    async withdrawAgent(id, creator, at) {
      const held = await store.listing(id);
      if (!held || held.creator !== creator.toLowerCase()) return { ok: false, why: 'missing' };
      if (held.withdrawnAt !== undefined) return { ok: true, listing: held };
      const kept: Listing = { ...held, withdrawnAt: Math.max(at, held.at) };
      await call(['SET', key(`agent:${id}`), JSON.stringify(kept)]);
      return { ok: true, listing: kept };
    },
    // One creator signs their own agent's code, ten minutes a signature at most: two at the same moment, the later stands.
    async declare(id, creator, version) {
      if ((await store.listing(id))?.creator !== creator.toLowerCase()) return { ok: false, why: 'missing' };
      const next = withVersion(versionsOf(parse(await call(['GET', key(`code:${id}`)]))), version);
      if (!next) return { ok: false, why: 'too-many' };
      await call(['SET', key(`code:${id}`), JSON.stringify(next)]);
      return { ok: true, versions: next };
    },
    async versions(ids) {
      const out = new Map<string, readonly Version[]>();
      if (!ids.length) return out;
      const values = await call(['MGET', ...ids.map((id) => key(`code:${id}`))]);
      (Array.isArray(values) ? values : []).forEach((v, i) => {
        const kept = versionsOf(parse(v));
        if (kept.length) out.set(ids[i], kept);
      });
      return out;
    },
    async run(r) {
      const account = r.account.toLowerCase();
      if (Number(await call(['INCR', key(`ran:${account}`)])) > RUNS_PER_ACCOUNT) {
        await call(['DECR', key(`ran:${account}`)]);
        return false;
      }
      await call(['RPUSH', key('runs'), JSON.stringify({ ...r, account })]);
      await call(['INCR', key(`runs:${r.agent}`)]);
      return true;
    },
    async runs() {
      const raw = await call(['LRANGE', key('runs'), 0, -1]);
      return (Array.isArray(raw) ? raw : []).map(runOf).filter((v): v is Run => v !== null);
    },
    async runCounts() {
      const raw = await call(['SMEMBERS', key('ids')]);
      const ids = [...(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : []), ...HOUSE_IDS];
      const values = await call(['MGET', ...ids.map((id) => key(`runs:${id}`))]);
      const out = new Map<string, number>();
      (Array.isArray(values) ? values : []).forEach((v, i) => {
        const n = Number(v);
        if (n > 0) out.set(ids[i], n);
      });
      return out;
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
  };
  return store;
}

type Env = Readonly<Record<string, string | undefined>>;

const deployed = (env: Env) => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

let fixtures: AgentStore | null = null;

const FIXTURE_CREATORS = ['0x5a1e000000000000000000000000000000c0ffee', '0x7b2f00000000000000000000000000000000beef', '0x9c3d0000000000000000000000000000000f00d5'] as const;

/**
 * Made-up creators' agents and runs for `RXN_AGENT_MARKET=fixtures`: the pages as they look with a market, on this
 * machine — a winner, a loser read in part, one too new to rank, one withdrawn and idle with its record, one for
 * practice and one for research.
 */
function fixtureStore(): AgentStore {
  if (fixtures) return fixtures;
  const store = memoryAgentStore();
  const [a, b, c] = FIXTURE_CREATORS;
  const day = (iso: string) => Date.parse(`${iso}T09:00:00Z`);
  const drafts: readonly (readonly [Draft, string, string])[] = [
    [{ id: 'carry-desk', name: 'Carry Desk', pitch: 'Holds the side that collects funding on BTC and ETH, one position at a time.', strategy: 'Every hour, read funding for BTC and ETH. When one pays more than 30% a year to one side, take the other side with a stop 2.5% away and a fifth of the budget at risk. Close when funding turns or falls under 10% a year.', markets: ['BTC', 'ETH'], maxLeverage: 2, lossUsd: 50, days: 14 }, b, '2026-09-25'],
    [{ id: 'basis-sniper', name: 'Basis Sniper', pitch: 'Shorts the perp when it runs rich to spot, closes when they meet.', strategy: 'Every 15 minutes read get_spot_basis for BTC, ETH and SOL. When the perp trades more than 20 bps over spot and the day’s median is under 8 bps, short the perp with a stop 1.5% away, a fifth of the budget at risk. Close when the basis is back under 5 bps.', markets: ['BTC', 'ETH', 'SOL'], maxLeverage: 3, lossUsd: 50, days: 7 }, a, '2026-10-03'],
    [{ id: 'gold-hours', name: 'Gold Hours', pitch: 'Trades gold and silver breakouts in the London and New York overlap.', strategy: 'Between 13:00 and 16:00 UTC on weekdays, mark the high and low of the hour before. Buy a break of the high, sell a break of the low, on xyz:GOLD and xyz:SILVER. Stop at the other side of the range, half the budget left at risk at most. Flat by 17:00 UTC.', markets: ['xyz:GOLD', 'xyz:SILVER'], maxLeverage: 5, lossUsd: 100, days: 14 }, b, '2026-10-04'],
    [{ id: 'mag7-momentum', name: 'Mag 7 Momentum', pitch: 'Rides the strongest of the big tech stocks while the US session is open.', strategy: 'While get_events says the US market is open, rank NVDA, TSLA, AAPL, MSFT, AMZN, META and GOOGL by their move since the open. Long the strongest if it is up more than 1%, stop 1.5% away, a quarter of the budget left at risk. Close at the session end or on a close under the open.', markets: ['xyz:NVDA', 'xyz:TSLA', 'xyz:AAPL', 'xyz:MSFT', 'xyz:AMZN', 'xyz:META', 'xyz:GOOGL'], maxLeverage: 3, lossUsd: 50, days: 7 }, c, '2026-10-20'],
    [{ id: 'grid-practice', name: 'Range Grid', pitch: 'Buys the bottom of a quiet range and sells the top, on paper first.', strategy: 'On RXN Demo, when BTC has held a 2% range for a day, buy near its low and sell near its high in four steps each. Stop everything on a close outside the range. Run it in Demo for a week before any real budget.', markets: ['BTC'], maxLeverage: 2, lossUsd: 50, days: 7, mode: 'practice' }, c, '2026-10-22'],
    [{ id: 'vol-scout', name: 'Vol Scout', pitch: 'Reads where volatility is building and says which markets to watch.', strategy: 'Every hour, call screen_markets and read the day’s range against the week’s for the top 30 perps by open interest. Name the five whose range is widening fastest, with the funding and the open interest beside each. Say what to watch; place nothing.', markets: '*', maxLeverage: 1, lossUsd: 10, days: 7, mode: 'research' }, a, '2026-10-24'],
  ];
  for (const [d, creator, iso] of drafts) void store.publish(d, creator, day(iso));
  void store.withdrawAgent('carry-desk', b, day('2026-10-08'));
  // Versions of their code: two commits found to match, one the source no longer shows, one never checked, one
  // whose commit is not in its repository's default branch (another branch, or a fork's), one GitHub's limit stopped, and
  // one in the branch's history whose file the branch no longer has (signed before its agent was withdrawn).
  const version = (repo: string, commit: string, iso: string, check: Version['check']): Version => ({ repo, commit, at: day(iso), check, checkedAt: day(iso) });
  void store.declare('basis-sniper', a, version('github.com/basis-lab/basis-sniper', '3f9c2b7e1a0d4c6b8e2f5a7d9c1b3e5f7a9c0d2e', '2026-10-03', 'matches'));
  void store.declare('basis-sniper', a, version('github.com/basis-lab/basis-sniper', '8d41e0c3b5a7f9e2d4c6b8a0f1e3d5c7b9a1e3f5', '2026-10-24', 'matches'));
  void store.declare('gold-hours', b, version('github.com/gold-hours/agent', 'c0ffee00c0ffee00c0ffee00c0ffee00c0ffee00', '2026-10-05', 'missing'));
  void store.declare('carry-desk', b, version('github.com/carry-desk/agent', 'd0d0cafed0d0cafed0d0cafed0d0cafed0d0cafe', '2026-10-06', 'dropped'));
  void store.declare('vol-scout', a, version('github.com/basis-lab/vol-scout', '5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f', '2026-10-24', 'unread'));
  void store.declare('mag7-momentum', c, version('github.com/big-quant/momentum', '4b068dff1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f', '2026-10-21', 'outside'));
  void store.declare('grid-practice', c, version('github.com/range-grid/agent', '9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b', '2026-10-23', 'limited'));
  const runs: readonly (readonly [string, number, string, number])[] = [
    ['carry-desk', 12, '2026-09-26', 14],
    ['basis-sniper', 9, '2026-10-05', 14],
    ['basis-sniper', 8, '2026-10-26', 14],
    ['gold-hours', 6, '2026-10-05', 21],
    ['mag7-momentum', 3, '2026-10-27', 7],
    ['funding-harvest', 22, '2026-11-03', 7],
    ['trend-rider', 9, '2026-11-03', 14],
  ];
  let k = 0;
  for (const [agent, count, iso, days] of runs) {
    for (let i = 0; i < count; i += 1, k += 1) void store.run({ agent, account: `0x${(0xa11ce00 + k).toString(16).padStart(40, '0')}`, lossUsd: 50, from: day(iso), until: day(iso) + days * 86_400_000 });
  }
  fixtures = store;
  return store;
}

/**
 * Made-up weeks of results for `RXN_AGENT_MARKET=fixtures` (off any deployment): what ranked cards, a passport and a
 * creator's money look like before the first statement. Null otherwise — the pages read the partners' statements.
 */
export function fixtureWeeksOf(env: Env = process.env): readonly Readonly<{ start: string; end: string; lines: readonly AgentLine[] }>[] | null {
  if (env.RXN_AGENT_MARKET?.trim() !== 'fixtures' || deployed(env)) return null;
  const M = 1_000_000;
  type Week = Readonly<{ trades: number; closes: number; pnl: number; funding: number; fees: number; high: number; low: number; dd: number; stops: number; liq?: number; slip: readonly (readonly [number, number])[]; runners: number; unread?: number }>;
  const line = (agent: string, creator: string | null, budget: number, w: Week): AgentLine => {
    const builder = creator ? Math.round(w.fees * 0.4 * M) : 0;
    return {
      agent,
      creator,
      shareBps: creator ? AGENT.creatorShareBps : 0,
      runs: w.runners,
      runners: w.runners - (w.unread ?? 0),
      trades: w.trades - w.closes,
      volumeMicro: Math.round(w.fees * 2_200 * M),
      feesMicro: builder,
      earnedMicro: creator ? Math.floor((builder * AGENT.creatorShareBps) / 10_000) : 0,
      uncreditedMicro: 0,
      pnlMicro: Math.round((w.pnl - w.funding) * M),
      budgetMicro: Math.round(budget * M),
      passport: {
        fills: w.trades,
        closes: w.closes,
        netMicro: Math.round(w.pnl * M),
        feesMicro: Math.round(w.fees * M),
        fundingMicro: Math.round(w.funding * M),
        highMicro: Math.round(w.high * M),
        lowMicro: Math.round(w.low * M),
        drawdownMicro: Math.round(w.dd * M),
        stops: w.stops,
        liquidations: w.liq ?? 0,
        slip: w.slip,
        accounts: w.runners,
        unread: w.unread ?? 0,
        firstAt: null,
        lastAt: null,
      },
    };
  };
  const [a, b, c] = FIXTURE_CREATORS;
  return [
    { start: '2026-09-28', end: '2026-10-04', lines: [line('carry-desk', b, 600, { trades: 14, closes: 5, pnl: -41.2, funding: 6.3, fees: 9.8, high: 4.1, low: -48.6, dd: 52.7, stops: 3, slip: [[0, 2], [6, 3], [14, 2]], runners: 12 })] },
    {
      start: '2026-10-05',
      end: '2026-10-11',
      lines: [
        line('carry-desk', b, 600, { trades: 3, closes: 3, pnl: -6.4, funding: 0.9, fees: 1.6, high: 0, low: -6.4, dd: 6.4, stops: 1, slip: [[0, 1]], runners: 4 }),
        line('basis-sniper', a, 450, { trades: 22, closes: 7, pnl: 64.2, funding: -3.1, fees: 18.4, high: 71.5, low: -9.8, dd: 22.6, stops: 2, slip: [[0, 3], [4, 5], [9, 3], [21, 2]], runners: 9 }),
        line('gold-hours', b, 600, { trades: 11, closes: 4, pnl: -22.7, funding: -0.6, fees: 14.2, high: 8.3, low: -31.9, dd: 40.2, stops: 3, slip: [[0, 1], [12, 4], [30, 2]], runners: 6 }),
      ],
    },
    {
      start: '2026-10-12',
      end: '2026-10-18',
      lines: [
        line('basis-sniper', a, 450, { trades: 19, closes: 6, pnl: 38.9, funding: -2.4, fees: 15.1, high: 52.0, low: -14.2, dd: 30.1, stops: 3, slip: [[0, 2], [5, 6], [11, 3]], runners: 9 }),
        line('gold-hours', b, 600, { trades: 9, closes: 4, pnl: -58.3, funding: -0.4, fees: 11.7, high: 2.2, low: -64.0, dd: 66.2, stops: 2, liq: 1, slip: [[0, 1], [18, 4], [45, 2]], runners: 6, unread: 1 }),
      ],
    },
    {
      start: '2026-10-19',
      end: '2026-10-25',
      lines: [
        line('basis-sniper', a, 450, { trades: 8, closes: 3, pnl: -12.6, funding: -0.9, fees: 6.2, high: 3.4, low: -19.8, dd: 23.2, stops: 1, slip: [[0, 1], [7, 2]], runners: 5 }),
        line('gold-hours', b, 600, { trades: 6, closes: 2, pnl: 17.4, funding: -0.2, fees: 7.8, high: 21.0, low: -4.4, dd: 8.1, stops: 1, slip: [[0, 1], [16, 2]], runners: 6 }),
      ],
    },
    {
      start: '2026-10-26',
      end: '2026-11-01',
      lines: [
        line('basis-sniper', a, 400, { trades: 24, closes: 9, pnl: 88.1, funding: -4.0, fees: 20.3, high: 95.7, low: -6.1, dd: 18.4, stops: 2, slip: [[0, 3], [3, 6], [8, 4], [19, 1]], runners: 8 }),
        line('gold-hours', b, 600, { trades: 7, closes: 3, pnl: -9.9, funding: -0.3, fees: 8.4, high: 6.0, low: -15.2, dd: 21.2, stops: 2, slip: [[0, 1], [22, 3]], runners: 6 }),
        line('mag7-momentum', c, 150, { trades: 4, closes: 2, pnl: 6.1, funding: -0.2, fees: 3.9, high: 8.4, low: -1.2, dd: 4.3, stops: 0, slip: [[0, 1]], runners: 3 }),
      ],
    },
  ];
}

/** Whether the market takes new agents and runs on this deployment. */
export const marketOpen = (env: Env = process.env): boolean => env.RXN_AGENT_MARKET?.trim() === 'open' || (env.RXN_AGENT_MARKET?.trim() === 'fixtures' && !deployed(env));

/** The market's stores this instance made, by database and prefix: one each, so what one keeps (the plan's moment) outlives a request. */
const made = new Map<string, AgentStore>();

/** The market's store: the project's Redis, the made-up one off any deployment, or none. */
export function agentStoreOf(env: Env = process.env): AgentStore | null {
  const choice = env.RXN_AGENT_MARKET?.trim();
  if (choice === 'fixtures') return deployed(env) ? null : fixtureStore();
  const prefix = env.VERCEL_ENV === 'production' ? AGENTS_PREFIX : `${AGENTS_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`;
  const name = `${env.KV_REST_API_URL ?? ''}|${env.UPSTASH_REDIS_REST_URL ?? ''}|${prefix}`;
  const known = made.get(name);
  if (known) return known;
  const redis = partnerRedisOf(env);
  if (!redis) return null;
  const store = redisAgentStore(redis, prefix);
  made.set(name, store);
  return store;
}
