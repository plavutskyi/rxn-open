/**
 * How the arena is read: on RXN's server, for everyone at once — never by a browser, never an agent at a time.
 *
 * - **One budget, minute by minute.** Every call to Hyperliquid's info is first taken from one counter of weight a minute
 *   that all of the arena's reads share (`ARENA_READ.perMinute` of the 1 200 Hyperliquid gives an address); a read that
 *   finds the minute spent stops and the next goes on. One refresh at a time (a lock), at most once every
 *   `ARENA_READ.everyMs`; every page between them reads the board the last refresh left.
 * - **Each day.** A refresh reads the run accounts read longest ago first, each from where it stopped (`userFillsByTime`,
 *   then `userFunding` on the markets its agents traded) — after its runs end too, while a part a run opened is still
 *   open. Each read is folded at once into the account's totals (`arena.ts` `foldAccount`): no fill is kept. An account
 *   not read within `ARENA_READ.staleMs`, or never, or not whole, makes its agents' rows «partial».
 * - **The mark price now** of every open part, from `metaAndAssetCtxs` (`markPx`: the venue's own, from its oracle and
 *   other books — never the middle of a book one resting order can move) — and the points' rules against farming, a day at a time, on
 *   RXN's builder file (`engine/arena-farm.ts`).
 * - **Kept** in the agent market's Redis under `rxn:agents:arena:` (a machine of one's own or the made-up market: memory).
 *   Only the refresh that holds the lock writes. A read that fails — the store's runs, a cache read — leaves the board as
 *   it was and writes nothing.
 *
 * What it reads is public: an account's own fills and funding, as any explorer shows them, and the builder's daily file.
 * It signs nothing and sends nothing. Server only; `fetch` and the clock are passed in, so a test runs it without the
 * network.
 */

import { DAY_MS, seasonAt, type Season } from '../../engine/arena.ts';
import { clustersOf, flagDay, linksOf, parseFarmCsv, pingPongGroups, ZERO_ADDRESS, type FarmCandle, type FarmFill } from '../../engine/arena-farm.ts';
import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { arenaBoard, emptyAccount, foldAccount, matchedFarm, mergeMatched, openCoinsOf, seasonRuns, thinParts, type AccountState, type ArenaBoard, type MatchedDay } from './arena.ts';
import { agentFillOf, agentFundingOf } from './fills.ts';
import type { AgentFill, AgentFunding, Run } from './ledger.ts';
import type { Listing } from './listing.ts';
import { modeOf } from './listing.ts';
import { AGENT } from './rules.ts';
import { agentOfCloid } from './tag.ts';
import { hlFetch } from '../market/info.ts';

export const ARENA_READ = {
  /** Weight a minute all of the arena's reads share: a third of Hyperliquid's minute for one address. */
  perMinute: 400,
  /**
   * Of it, kept from the accounts for the rules against farming (the builder's day, the candles) while they have
   * something to read: the accounts read first and never wait on them, and they still go on every minute.
   */
  farmShare: 100,
  /** Of it, kept from the accounts for the mark prices of what their reads opened (one dex a call, 20 each). */
  markShare: 40,
  /** The board is everyone's for this long before a refresh is asked. */
  everyMs: 10 * 60_000,
  /** An account not read within this is «not read». */
  staleMs: 26 * 3_600_000,
  /** Pages of fills (2 000 each) and of funding (500 each) one account may read in a refresh. */
  pages: 5,
  /** The longest a refresh runs while a page waits for the very first board; and one after the page is sent. */
  waitMs: 6_000,
  backgroundMs: 25_000,
  /** A call that takes longer is given up. */
  callMs: 8_000,
  /** How long one refresh holds the arena. */
  lockMs: 60_000,
  /** Hyperliquid serves an account's last 10 000 fills. */
  fillsServed: 10_000,
  /** A builder file is read once its day is this far behind. */
  fileAfterMs: 6 * 3_600_000,
  /** No file this long after its day ended (403/404) is a day without RXN's fills, as the points take it: kept empty. */
  fileGiveUpMs: 48 * 3_600_000,
} as const;

const FILL_PAGE = 2_000;
const FUNDING_PAGE = 500;
/** What an info call of a user's history weighs: 20, and 1 more for every 20 items it answers; `metaAndAssetCtxs` 20. */
const BASE_WEIGHT = 20;
const weightOf = (items: number) => Math.floor(items / 20);

/* -------------------------------------------------------------- cache -- */

export interface ArenaCache {
  getMany(keys: readonly string[]): Promise<readonly unknown[]>;
  set(key: string, value: unknown, ttlMs: number): Promise<void>;
  /** A token when the lock was free and is now held, else null. */
  lock(ms: number): Promise<string | null>;
  unlock(token: string): Promise<void>;
  /** Takes `weight` from this minute's counter; false — the minute is spent (nothing taken). `force` takes it anyway. */
  spend(weight: number, perMinute: number, now: number, force?: boolean): Promise<boolean>;
}

export function memoryArenaCache(now: () => number = Date.now): ArenaCache {
  const kept = new Map<string, { value: string; until: number }>();
  const minutes = new Map<number, number>();
  let held: { token: string; until: number } | null = null;
  return {
    async getMany(keys) {
      return keys.map((k) => {
        const v = kept.get(k);
        return v && v.until > now() ? JSON.parse(v.value) : null;
      });
    },
    async set(key, value, ttlMs) {
      kept.set(key, { value: JSON.stringify(value), until: now() + ttlMs });
    },
    async lock(ms) {
      if (held && held.until > now()) return null;
      held = { token: Math.random().toString(36).slice(2), until: now() + ms };
      return held.token;
    },
    async unlock(token) {
      if (held?.token === token) held = null;
    },
    async spend(weight, perMinute, at, force = false) {
      const minute = Math.floor(at / 60_000);
      for (const m of minutes.keys()) if (m < minute - 1) minutes.delete(m);
      const used = (minutes.get(minute) ?? 0) + weight;
      if (!force && used > perMinute) return false;
      minutes.set(minute, used);
      return true;
    },
  };
}

const UNLOCK = "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";
const SPEND = "local v = redis.call('INCRBY', KEYS[1], ARGV[1]) redis.call('PEXPIRE', KEYS[1], 120000) if ARGV[3] == '0' and v > tonumber(ARGV[2]) then redis.call('DECRBY', KEYS[1], ARGV[1]) return 0 end return 1";

export const ARENA_PREFIX = 'rxn:agents:arena:';

export function redisArenaCache(call: RedisCall, prefix: string = ARENA_PREFIX): ArenaCache {
  return {
    async getMany(keys) {
      if (!keys.length) return [];
      const out: unknown[] = [];
      // One MGET a hundred keys: a season of many accounts is still a few calls. A failed call fails the read.
      for (let i = 0; i < keys.length; i += 100) {
        const raw = await call(['MGET', ...keys.slice(i, i + 100).map((k) => `${prefix}${k}`)]);
        if (!Array.isArray(raw)) throw new Error('arena: MGET answered no list');
        for (let j = 0; j < Math.min(100, keys.length - i); j += 1) {
          const v = raw[j];
          try {
            out.push(typeof v === 'string' && v ? JSON.parse(v) : null);
          } catch {
            out.push(null);
          }
        }
      }
      return out;
    },
    async set(key, value, ttlMs) {
      await call(['SET', `${prefix}${key}`, JSON.stringify(value), 'PX', Math.max(1, Math.round(ttlMs))]);
    },
    async lock(ms) {
      const token = Math.random().toString(36).slice(2) + Date.now().toString(36);
      return (await call(['SET', `${prefix}lock`, token, 'NX', 'PX', ms])) === 'OK' ? token : null;
    },
    async unlock(token) {
      await call(['EVAL', UNLOCK, 1, `${prefix}lock`, token]);
    },
    async spend(weight, perMinute, at, force = false) {
      return Number(await call(['EVAL', SPEND, 1, `${prefix}weight:${Math.floor(at / 60_000)}`, Math.max(0, Math.round(weight)), perMinute, force ? '1' : '0'])) === 1;
    },
  };
}

/* ------------------------------------------------------------ accounts -- */

export type Info = (body: unknown) => Promise<unknown>;

/** Hyperliquid's info over `fetch`, each call given up after `ARENA_READ.callMs`. */
export function infoOf(url: string, fetchImpl: typeof fetch = hlFetch): Info {
  return async (body) => {
    const r = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ARENA_READ.callMs), cache: 'no-store' });
    if (!r.ok) throw new Error(`info answered ${r.status}`);
    return r.json();
  };
}

/**
 * The mark price of each market of a dex, from `metaAndAssetCtxs` (`[meta, ctxs]`, one context a market of `meta.universe`
 * in its order): Hyperliquid's own mark — from its oracle and other venues' books — which a resting order alone cannot
 * move, as it moves the middle of a thin book. A market of a builder's dex is named `dex:COIN`.
 */
export function marksOf(answer: unknown, dex: string): Readonly<Record<string, number>> {
  if (!Array.isArray(answer) || answer.length < 2) return {};
  const [meta, ctxs] = answer as [{ universe?: unknown }, unknown];
  if (!meta || !Array.isArray(meta.universe) || !Array.isArray(ctxs)) return {};
  const out: Record<string, number> = {};
  meta.universe.forEach((u: unknown, i: number) => {
    const name = u && typeof u === 'object' ? (u as { name?: unknown }).name : null;
    const px = Number((ctxs[i] as { markPx?: unknown } | undefined)?.markPx);
    if (typeof name !== 'string' || !name || !(px > 0) || !Number.isFinite(px)) return;
    out[dex && !name.includes(':') ? `${dex}:${name}` : name] = px;
  });
  return out;
}

/** Takes weight for a call, or says the minute is spent. */
export type Spend = (weight: number, force?: boolean) => Promise<boolean>;

/**
 * One account read further, to `to`, and folded: its fills from where it stopped — the ones that name an agent and the
 * ones without a tag on a market an agent of it traded before (the ledger's rule for the closes of its parts) — then its
 * funding on those markets. Stops when the minute's weight or the time is spent; what it folded stays, and the next
 * refresh goes on.
 */
export async function readAccount(info: Info, had: AccountState, to: number, spend: Spend, deadline: number, now: () => number, fold: Readonly<{ season: Season; listings: readonly Listing[]; runs: readonly Run[] }>): Promise<AccountState> {
  const user = had.account;
  const fills: AgentFill[] = [];
  // Every fill read, the person's own too: what tells a position seen from zero, and the day's count of the account.
  const all: AgentFill[] = [];
  const funding: AgentFunding[] = [];
  const traded = new Set(had.traded);
  let fillsTo = had.fillsTo;
  let fundingTo = had.fundingTo;
  let edge = new Set(had.edge);
  let full = had.full;
  for (let page = 0; page < ARENA_READ.pages && fillsTo < to; page += 1) {
    if (now() > deadline || !(await spend(BASE_WEIGHT))) break;
    const answer = await info({ type: 'userFillsByTime', user, startTime: fillsTo, endTime: to - 1, aggregateByTime: false });
    if (!Array.isArray(answer)) throw new Error('userFillsByTime: not a list');
    await spend(weightOf(answer.length), true);
    const rows = (answer as Record<string, unknown>[]).filter((r) => r && typeof r === 'object').sort((x, y) => Number(x.time) - Number(y.time));
    let last = fillsTo;
    for (const raw of rows) {
      const parsed = agentFillOf(user, raw);
      if (!parsed) continue;
      last = Math.max(last, parsed.at);
      const tid = Number(raw.tid);
      if (parsed.at === fillsTo && Number.isSafeInteger(tid) && edge.has(tid)) continue;
      if (parsed.at < had.from || parsed.at >= to) continue;
      const f: AgentFill = raw.tid !== undefined && Number.isSafeInteger(tid) ? { ...parsed, tid } : parsed;
      all.push(f);
      const tagged = agentOfCloid(f.cloid) !== null;
      if (!tagged && !traded.has(f.coin)) continue;
      if (tagged) traded.add(f.coin);
      fills.push(f);
    }
    if (answer.length < FILL_PAGE) {
      fillsTo = to;
      edge = new Set();
      break;
    }
    if (last <= fillsTo) throw new Error('a full page within one millisecond');
    fillsTo = last;
    edge = new Set(rows.filter((r) => Number(r.time) === last).map((r) => Number(r.tid)).filter(Number.isSafeInteger));
  }
  // Funding only up to the fills read: an hour's payment follows the position the fills made.
  const fundingUntil = Math.min(fillsTo, to);
  if (!traded.size) fundingTo = fundingUntil;
  for (let page = 0; page < ARENA_READ.pages && fundingTo < fundingUntil && traded.size; page += 1) {
    if (now() > deadline || !(await spend(BASE_WEIGHT))) break;
    const answer = await info({ type: 'userFunding', user, startTime: fundingTo, endTime: fundingUntil - 1 });
    if (!Array.isArray(answer)) throw new Error('userFunding: not a list');
    await spend(weightOf(answer.length), true);
    let last = fundingTo;
    for (const raw of answer as Record<string, unknown>[]) {
      const f = raw && agentFundingOf(user, raw);
      if (!f) continue;
      last = Math.max(last, f.at);
      if (f.at < fundingTo || f.at >= fundingUntil || !traded.has(f.coin)) continue;
      funding.push(f);
    }
    if (answer.length < FUNDING_PAGE) {
      fundingTo = fundingUntil;
      break;
    }
    fundingTo = last + 1;
  }
  // Fold in time order, and only what lies before where both reads stopped: the fills at or past it — the last moment of a
  // full page, or past a funding read that stopped short — are read again next time, from there.
  fillsTo = Math.min(fillsTo, fundingTo);
  const kept = all.filter((f) => f.at < fillsTo);
  const folded = foldAccount({ ...had, traded: [...traded] }, { ...fold, fills: fills.filter((f) => f.at < fillsTo), funding: funding.filter((f) => f.at < fillsTo), all: kept });
  const done = fillsTo >= to;
  // Hyperliquid serves an account's last 10 000 fills: as many read, read after read, before the account was first read
  // through means the oldest were never served — it is not read whole. Once read through, a read takes minutes of fills.
  let served = had.served ?? 0;
  let caught = had.caught ?? false;
  if (!caught) {
    served += kept.length;
    if (served >= ARENA_READ.fillsServed) full = true;
    caught = done;
  }
  return { ...folded, fillsTo, fundingTo: fillsTo, edge: [], full, served, caught, readAt: done ? now() : had.readAt };
}

/** The accounts the season's runs read, each from its earliest run (and `AGENT.maxDays` before the season at most). */
export function accountSpans(runs: readonly Run[], season: Season): ReadonlyMap<string, Readonly<{ from: number; until: number }>> {
  const earliest = season.from - AGENT.maxDays * DAY_MS;
  const spans = new Map<string, { from: number; until: number }>();
  for (const r of seasonRuns(runs, season)) {
    const account = r.account.toLowerCase();
    const from = Math.max(r.from, earliest);
    const had = spans.get(account);
    spans.set(account, had ? { from: Math.min(had.from, from), until: Math.max(had.until, r.until) } : { from, until: r.until });
  }
  return spans;
}

/** How far an account is read now: to now while a run is at work or a part a run opened is still open; else to its runs' end. */
export function readTo(state: AccountState, span: Readonly<{ until: number }>, season: Season, now: number): number {
  const through = Math.min(season.to, now);
  const open = state.book.some(([, lots]) => lots.some(([, l]) => l.counted));
  return Math.max(state.fillsTo, open ? through : Math.min(span.until, through));
}

/* ---------------------------------------------------------------- farm -- */

/** What the rules against farming found on one day of RXN's builder file, as kept: no fill, only wallets. */
export type FarmDay = Readonly<{
  day: string;
  flagged: readonly string[];
  links: readonly (readonly [string, string])[];
  seen: Readonly<Record<string, number>>;
  /** The run accounts' fills through RXN in the file (`day|account|coin`, micro-USDC): what the thin rule weighs, with their own reads. */
  volumes?: Readonly<Record<string, number>>;
  /** No file `fileGiveUpMs` after the day: a day without RXN's fills (the accounts' own reads still weigh it). */
  none?: boolean;
}>;

/** The builder's file of a day as text, or null while there is none (403/404); a failed read throws. */
export type FileOf = (day: string) => Promise<string | null>;

/**
 * The counterparties of a day whose own fills decide anything: of a run account's fill, one RXN
 * had seen trade by then (the ring rule), or one it traded back and forth with (the ping-pong rule). A market maker it
 * merely met once decides nothing, and is never read.
 */
export function farmCandidates(ours: readonly FarmFill[], known: ReadonlyMap<string, number>): readonly string[] {
  const out = new Set<string>();
  for (const f of ours) if (f.counterparty !== ZERO_ADDRESS && f.counterparty !== f.user && (known.get(f.counterparty) ?? Infinity) <= f.at) out.add(f.counterparty);
  for (const g of pingPongGroups(ours)) out.add(g[0].counterparty);
  return [...out].sort();
}

/**
 * One day of the rules against farming: the builder's file, each wallet's first fill through RXN (from the days before
 * and this one), and the fill count of each candidate counterparty (`farmCandidates`) — its own day read, unread is
 * narrow, as the points take it. `counts` — the ones read before, kept: each read adds to them, so a day bigger than a
 * minute goes on where it stopped. `day` null when the minute's weight ran out first. The thin rule is weighed on the
 * whole day elsewhere (`thinAccounts`): the file gives it the run accounts' volumes.
 */
export async function farmDay(day: string, text: string, info: Info, spend: Spend, firstSeen: ReadonlyMap<string, number>, accounts: ReadonlySet<string>, counts: Readonly<Record<string, number>> = {}): Promise<Readonly<{ day: FarmDay | null; counts: Readonly<Record<string, number>> }>> {
  const fills = parseFarmCsv(text);
  const from = Date.parse(`${day}T00:00:00Z`);
  const seen: Record<string, number> = {};
  for (const f of fills) seen[f.user] = Math.min(seen[f.user] ?? Infinity, f.at);
  const known = new Map(firstSeen);
  for (const [w, at] of Object.entries(seen)) known.set(w, Math.min(known.get(w) ?? Infinity, at));
  // Only what touches an account that ran an agent decides anything for the arena.
  const ours = fills.filter((f) => accounts.has(f.user) || accounts.has(f.counterparty));
  const read: Record<string, number> = { ...counts };
  for (const cp of farmCandidates(ours, known)) {
    if (cp in read) continue;
    if (!(await spend(BASE_WEIGHT))) return { day: null, counts: read };
    const answer = await info({ type: 'userFillsByTime', user: cp, startTime: from, endTime: from + DAY_MS - 1, aggregateByTime: false }).catch(() => null);
    if (!Array.isArray(answer)) return { day: null, counts: read };
    await spend(weightOf(answer.length), true);
    read[cp] = answer.length;
  }
  const { flags } = flagDay(ours, known, read, {});
  const flagged = [...new Set(flags.map((f) => f.wallet).filter((w) => accounts.has(w)))].sort();
  const volumes: Record<string, number> = {};
  for (const f of ours) if (accounts.has(f.user)) volumes[`${day}|${f.user}|${f.coin}`] = (volumes[`${day}|${f.user}|${f.coin}`] ?? 0) + f.notionalMicro;
  return { day: { day, flagged, links: linksOf(flags).filter(([a, b]) => accounts.has(a) || accounts.has(b)), seen, volumes }, counts: read };
}

/** RXN's builder file of a day, from Hyperliquid's stats: lz4, then the CSV text; null while it is not out. */
export function builderFileOf(builder: string, fetchImpl: typeof fetch = fetch, decode: (bytes: Uint8Array) => Uint8Array): FileOf {
  return async (day) => {
    const r = await fetchImpl(`https://stats-data.hyperliquid.xyz/Mainnet/builder_fills/${builder.toLowerCase()}/${day.replace(/-/g, '')}.csv.lz4`, { signal: AbortSignal.timeout(ARENA_READ.callMs), cache: 'no-store' });
    if (r.status === 404 || r.status === 403) return null;
    if (!r.ok) throw new Error(`builder file answered ${r.status}`);
    return new TextDecoder().decode(decode(new Uint8Array(await r.arrayBuffer())));
  };
}

/* -------------------------------------------------------------- board -- */

/** What a page draws: the board of the season as the last refresh left it. */
export type ArenaSnapshot = Readonly<{
  v: 2;
  season: number;
  /** When it was made, and when the account read longest ago was read (of the ones read); null — none read. */
  at: number;
  readThrough: number | null;
  /** Run accounts this season, and of them not read within the day or not whole. */
  accounts: number;
  unread: number;
  /** The last day the rules against farming were checked on; null — none yet. */
  checkedThrough: string | null;
  board: ArenaBoard;
}>;

/**
 * A season's keys: `s0` — the stretch before RXN's season; any season with a number — `s<n>@<its first day>`, always, even
 * one that starts on the arena's own first day: never the bare `s<n>` of the old four-week seasons, so a board counted over
 * another window is never read as this one's.
 */
const seasonTag = (season: Season) => (season.n === 0 ? 's0' : `s${season.n}@${new Date(season.from).toISOString().slice(0, 10)}`);
const accountKey = (season: Season, account: string) => `${seasonTag(season)}:acct:${account}`;
const boardKey = (season: Season) => `${seasonTag(season)}:board`;
const farmKey = (day: string) => `farm:${day}`;
/** A day's counterparties read so far, while the day is not done. */
const countsKey = (day: string) => `farm:${day}:counts`;
/** The season's daily candles of each market its run accounts traded: `{ coin: { through, days } }`. */
const candlesKey = (season: Season) => `${seasonTag(season)}:candles`;
type Candles = Record<string, Readonly<{ through: string; days: Readonly<Record<string, FarmCandle>> }>>;
/** What matching trade ids between run accounts found, a day at a time: `{ day: { flagged, links } }`, only growing. */
const matchedKey = (season: Season) => `${seasonTag(season)}:matched`;
/** Kept past the season's end, so its last board can still be read. */
const KEEP_MS = 60 * DAY_MS;

export type ArenaDeps = Readonly<{
  cache: ArenaCache;
  info: Info;
  now: () => number;
  /** Every agent anyone can see, and the ones taken down; every run signed. A failure fails the refresh. */
  listings: () => Promise<readonly Listing[]>;
  removed: () => Promise<ReadonlySet<string>>;
  runs: () => Promise<readonly Run[]>;
  /** RXN's builder file of a day (mainnet only); absent — the rules against farming are not read. */
  file?: FileOf;
  /** The first day of RXN's builder files. */
  firstDay?: string;
  /** RXN's own wallets: out of every table, and the house agents' creator. */
  rxnWallets?: ReadonlySet<string>;
  /**
   * The stretch the board counts at a moment: RXN's season once it is open, the stretch since the agent market's first
   * week before (`lib/agents/view.ts` `arenaSeasonOf`); absent — the arena's own weeks (`seasonAt`).
   */
  season?: (now: number) => Season | null;
}>;

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Reads what this minute's weight allows — the accounts read longest ago first; then, with what the minute has left, the
 * next day of the rules against farming and the season's daily candles — and makes the board again from every account's
 * totals. Only with the lock: without it, it reads nothing, writes nothing, and makes the board from what is kept. A
 * failed read of the runs or of the cache throws: the board kept stays.
 */
export async function refreshArena(deps: ArenaDeps, season: Season, wallMs: number): Promise<ArenaSnapshot> {
  const token = await deps.cache.lock(ARENA_READ.lockMs).catch(() => null);
  try {
    const [listings, removed, runs] = await Promise.all([deps.listings(), deps.removed(), deps.runs()]);
    const spans = accountSpans(runs, season);
    const accounts = [...spans.keys()].sort();
    const kept = await deps.cache.getMany(accounts.map((a) => accountKey(season, a)));
    const states = new Map<string, AccountState>();
    accounts.forEach((account, i) => {
      const span = spans.get(account)!;
      const k = kept[i] as AccountState | null;
      // A total kept before an account's every fill was read, or its fills kept by market, is read again from the start.
      const fits = k && k.season === season.n && k.account === account && Array.isArray(k.book) && Array.isArray(k.explained) && typeof k.served === 'number' && k.byCoin && typeof k.byCoin === 'object' && k.hours && typeof k.hours === 'object' && k.from <= span.from;
      states.set(account, fits ? k : emptyAccount(account, season.n, span.from));
    });
    const trading = listings.filter((l) => modeOf(l) === 'trade');
    const spend: Spend = (w, force) => deps.cache.spend(w, ARENA_READ.perMinute, deps.now(), force);
    const deadline = deps.now() + wallMs;

    // The rules against farming: every day of RXN's files so far, a new one a refresh — kept, no fill in it.
    const days: string[] = [];
    if (deps.file) for (let t = Date.parse(`${deps.firstDay ?? dayOf(season.from)}T00:00:00Z`); t + DAY_MS + ARENA_READ.fileAfterMs <= deps.now() && t < season.to; t += DAY_MS) days.push(dayOf(t));
    const [candlesKept, matchedKept, ...farmKept] = (await deps.cache.getMany([candlesKey(season), matchedKey(season), ...days.map(farmKey)])) as [Candles | null, Record<string, MatchedDay> | null, ...(FarmDay | null)[]];
    const farm: FarmDay[] = farmKept.filter((d): d is FarmDay => !!d && Array.isArray(d.flagged));
    const candles: Candles = candlesKept && typeof candlesKept === 'object' ? { ...candlesKept } : {};

    // Mark prices first, so the reads that follow cannot spend the minute they need: `metaAndAssetCtxs` once a dex.
    const marks: Record<string, number> = {};
    const price = async (coins: readonly string[]) => {
      for (const dex of [...new Set(coins.filter((c) => !(c in marks)).map((c) => (c.includes(':') ? c.split(':')[0] : '')))]) {
        if (!(await spend(BASE_WEIGHT))) break;
        const answer = await deps.info({ type: 'metaAndAssetCtxs', ...(dex ? { dex } : {}) }).catch(() => null);
        for (const [coin, px] of Object.entries(marksOf(answer, dex))) if (coins.includes(coin)) marks[coin] = px;
      }
    };
    if (token) await price(openCoinsOf([...states.values()]));

    // What the rules against farming still have to read: then the accounts leave them `farmShare` of the minute.
    const through = lastWholeDay(season, deps.now());
    const coinsOf = (list: readonly AccountState[]) => [...new Set(list.flatMap((s) => Object.keys(s.dayCoin ?? {}).map((k) => k.slice(11))).concat(farm.flatMap((d) => Object.keys(d.volumes ?? {}).map((k) => k.split('|').slice(2).join('|')))))].sort();
    const farmWaits = (!!deps.file && days.some((_, i) => !farmKept[i])) || (!!through && coinsOf([...states.values()]).some((c) => (candles[c]?.through ?? '') < through));
    const accountsMax = ARENA_READ.perMinute - ARENA_READ.markShare - (farmWaits ? ARENA_READ.farmShare : 0);
    const spendAccounts: Spend = (w, force) => deps.cache.spend(w, accountsMax, deps.now(), force);

    if (token) {
      // The accounts first: the rules against farming read with what the minute has left, and never stop them.
      const order = [...states.values()].sort((a, b) => (a.readAt ?? -1) - (b.readAt ?? -1) || (a.account < b.account ? -1 : 1));
      for (const had of order) {
        if (deps.now() > deadline) break;
        const to = readTo(had, spans.get(had.account)!, season, deps.now());
        if (had.readAt !== null && deps.now() - had.readAt < ARENA_READ.everyMs && had.fillsTo >= to) continue;
        try {
          const own = runs.filter((r) => r.account.toLowerCase() === had.account);
          const next = await readAccount(deps.info, had, to, spendAccounts, deadline, deps.now, { season, listings: trading, runs: own });
          states.set(had.account, next);
          await deps.cache.set(accountKey(season, had.account), next, KEEP_MS);
        } catch {
          // Not read this time: what was folded before stays, and the account reads as not read until it is.
        }
      }
    }

    // A price now for every open part a run opened — the ones a read opened just now too.
    const all = [...states.values()];
    if (token) await price(openCoinsOf(all));

    if (token) {
      const next = days.find((_, i) => !farmKept[i]);
      if (next && deps.file && deps.now() < deadline) {
        const firstSeen = new Map<string, number>();
        for (const d of farm) for (const [w, at] of Object.entries(d.seen)) firstSeen.set(w, Math.min(firstSeen.get(w) ?? Infinity, at));
        // A read that failed is tried again later; a day with no file (403/404) is, 48 hours after it, a day without
        // RXN's fills — kept empty, and the next day is read (the points do the same).
        const text = await deps.file(next).catch(() => undefined);
        if (text === null && deps.now() >= Date.parse(`${next}T00:00:00Z`) + DAY_MS + ARENA_READ.fileGiveUpMs) {
          const quiet: FarmDay = { day: next, flagged: [], links: [], seen: {}, volumes: {}, none: true };
          farm.push(quiet);
          await deps.cache.set(farmKey(next), quiet, KEEP_MS);
        } else if (typeof text === 'string') {
          const [had] = (await deps.cache.getMany([countsKey(next)]).catch(() => [null])) as [Record<string, number> | null];
          const before = had && typeof had === 'object' ? had : {};
          const read = await farmDay(next, text, deps.info, spend, firstSeen, new Set(accounts), before).catch(() => null);
          if (read?.day) {
            farm.push(read.day);
            await deps.cache.set(farmKey(next), read.day, KEEP_MS);
          } else if (read && Object.keys(read.counts).length > Object.keys(before).length) await deps.cache.set(countsKey(next), read.counts, 2 * DAY_MS);
        }
      }
      // The season's daily candles of each market a run account's agent traded, one call a market, once a day.
      if (through) {
        let grew = false;
        for (const coin of coinsOf(all)) {
          if ((candles[coin]?.through ?? '') >= through || deps.now() > deadline) continue;
          if (!(await spend(BASE_WEIGHT))) break;
          const answer = await deps.info({ type: 'candleSnapshot', req: { coin, interval: '1d', startTime: season.from, endTime: Date.parse(`${through}T00:00:00Z`) + DAY_MS - 1 } }).catch(() => null);
          if (!Array.isArray(answer)) continue;
          await spend(Math.floor(answer.length / 60), true);
          const got: Record<string, FarmCandle> = {};
          for (const c of answer as (FarmCandle & { t?: unknown })[]) if (c && typeof c === 'object' && Number.isFinite(Number(c.t))) got[dayOf(Number(c.t))] = { h: c.h, l: c.l, c: c.c, v: c.v };
          candles[coin] = { through, days: got };
          grew = true;
        }
        if (grew) await deps.cache.set(candlesKey(season), candles, KEEP_MS);
      }
    }

    const now = deps.now();
    const fresh = all.filter((r) => r.readAt !== null && now - r.readAt <= ARENA_READ.staleMs && !r.full && !r.cut);
    const unread = all.filter((r) => !fresh.includes(r)).map((r) => r.account);
    // Flags of this season's days only: a wallet flagged in an earlier season starts this one clean. When RXN first saw
    // a wallet is from every day.
    const first = dayOf(season.from);
    const last = dayOf(season.to - 1);
    const seasonFarm = farm.filter((d) => d.day >= first && d.day <= last);
    const firstSeen = new Map<string, number>();
    for (const d of farm) for (const [w, at] of Object.entries(d.seen)) firstSeen.set(w, Math.min(firstSeen.get(w) ?? Infinity, at));
    // Matching trade ids: what is found now, with what was found before — an account keeps its last trades only.
    const { days: matchedDays, grew } = mergeMatched(matchedKept && typeof matchedKept === 'object' ? matchedKept : {}, matchedFarm(all, season, firstSeen).days);
    if (token && grew) await deps.cache.set(matchedKey(season), matchedDays, KEEP_MS);
    const matched = Object.entries(matchedDays).filter(([day]) => day >= first && day <= last).map(([, d]) => d);
    const volumes = Object.assign({}, ...seasonFarm.map((d) => d.volumes ?? {})) as Record<string, number>;
    const thin = thinParts(all, season, now, Object.fromEntries(Object.entries(candles).map(([coin, c]) => [coin, c.days])), volumes);
    const linked = clustersOf([...seasonFarm.flatMap((d) => d.links), ...matched.flatMap((d) => d.links)]);
    const board = arenaBoard({
      season: { ...season, through: Math.min(season.to, now) },
      listings,
      removed,
      runs,
      states: all,
      unread,
      marks,
      flagged: new Set([...seasonFarm.flatMap((d) => d.flagged), ...matched.flatMap((d) => d.flagged)]),
      linked,
      rxnWallets: deps.rxnWallets,
      thin: new Set(thin),
    });
    const snapshot: ArenaSnapshot = {
      v: 2,
      season: season.n,
      at: now,
      readThrough: fresh.length ? Math.min(...fresh.map((r) => r.readAt!)) : null,
      accounts: all.length,
      unread: unread.length,
      checkedThrough: seasonFarm.length ? seasonFarm.map((d) => d.day).sort().at(-1)! : null,
      board,
    };
    // Only the refresh that holds the lock writes the board.
    if (token) await deps.cache.set(boardKey(season), snapshot, KEEP_MS);
    return snapshot;
  } finally {
    if (token) await deps.cache.unlock(token).catch(() => {});
  }
}

/** The season's last whole UTC day by `now`, or null while there is none. */
function lastWholeDay(season: Readonly<{ from: number; to: number }>, now: number): string | null {
  const end = Math.floor(Math.min(season.to, now) / DAY_MS) * DAY_MS;
  return end - DAY_MS >= season.from ? dayOf(end - DAY_MS) : null;
}

const isSnapshot = (v: unknown, season: number): v is ArenaSnapshot => {
  const s = v as ArenaSnapshot | null;
  return !!s && s.v === 2 && s.season === season && typeof s.at === 'number' && !!s.board && Array.isArray(s.board.live) && Array.isArray(s.board.practice) && Array.isArray(s.board.feed);
};

/**
 * The board of the season that holds `now`, for a page: the one kept if there is one — and, when it is older than
 * `ARENA_READ.everyMs`, a refresh after the page is sent (`later`) — or, the first time, one made while the page waits,
 * at most `ARENA_READ.waitMs`. `snapshot` null — no board could be made just now (the store did not answer). Null
 * before the first season.
 */
export async function arenaSnapshot(deps: ArenaDeps, later: (task: () => Promise<unknown>) => void): Promise<Readonly<{ season: Season; snapshot: ArenaSnapshot | null }> | null> {
  const now = deps.now();
  const season = deps.season ? deps.season(now) : seasonAt(now);
  if (!season) return null;
  const kept = await deps.cache
    .getMany([boardKey(season)])
    .then(([v]) => v)
    .catch(() => null);
  if (isSnapshot(kept, season.n)) {
    if (now - kept.at > ARENA_READ.everyMs) later(() => refreshArena(deps, season, ARENA_READ.backgroundMs).catch(() => null));
    return { season, snapshot: kept };
  }
  return { season, snapshot: await refreshArena(deps, season, ARENA_READ.waitMs).catch(() => null) };
}
