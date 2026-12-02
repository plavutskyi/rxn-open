/**
 * Where leagues live: who plays in which league and tier, the week's groups, each one's week as last read, the
 * results of weeks closed, Practice players and their lines, the markets' hours and leverage the count needs, and the keys
 * browsers hold. On rxn.gg it is the project's Upstash Redis (`rxn-store`) under `league:` — a preview or a machine of
 * one's own on the same database keeps apart under its own name (`league:<env>:`). Every key either expires or is bounded:
 *
 *   m:<league> → hash: player → its place (JSON: tier, when it joined, when it was last seen) — `practice` by its id,
 *   `live` by its wallet (PX, renewed on every write; a place not seen for weeks is dropped when a week closes)
 *   gi:<league>:<week> → hash: player → `<tier>:<n>`, its group this week · gn:<league>:<week>:<tier> → groups made ·
 *   g:<league>:<week>:<tier>:<n> → set: the group — all three written at once (`PLACE_SCRIPT`, `SEAT_SCRIPT`), PX six weeks
 *   w:<league>:<week>:<player> → its week as last counted (JSON, `engine/league.ts` `WeekLine`; PX six weeks) — kept when
 *   it leaves · fe:<league>:<week> → hash: player who left that week → its first entry of the week (JSON; PX six weeks)
 *   res:<league>:<week>:<player> → its result when the week closed (JSON; PX six weeks)
 *   cl:<league>:<week> → how far the week's closing got (JSON) · cli:<…> → the players it closes (list) · ft:<week>:<id> →
 *   a Practice player's closed trades of the week, for the farm check (JSON) — all PX six weeks
 *   r:live → hash: wallet → when it was last read, so a run reads the longest unread first (PX, renewed)
 *   pk:<sha256 of a key> → the Practice player a device's key opens (PX) · p:<id> → the player (JSON; PX, renewed on sync)
 *   pc:<id> → its RXN Challenge (JSON; changed only from the state it was read in) · pn:<id> → the networks it was seen
 *   from · pw:<id> → the one wallet its passed Challenge opened (taken once)
 *   pl:<id> → hash: line id → the line as it came (`HSETNX`: a line is kept once, never rewritten; PX, renewed)
 *   pv:<id> → hash: line id → whether its price stood (`1`/`0`, or the price it counts at no better than: the worst of its
 *   minute, for a fill that came without the market's price of its moment) · po:<id> → hash: resting order → first and
 *   last seen and its state (`ORDERS_SCRIPT`; one settled dropped `backMs` after, any other once Hyperliquid's minutes no
 *   longer reach it) · ps:<id> → hash: resting order → where the time it rested that the market has not decided yet
 *   starts · pq:<id> → hash: fill said for an order whose check is read a part at a time → how far it got with no touch ·
 *   pg:<id> → hash: gone order waiting for the market's word → when last seen and missed ·
 *   pt:<id> → the latest moment of its own lines kept
 *   due → sorted set: Practice player with work for the run — lines whose price is not checked yet, orders the market has
 *   to decide — → the moment it is due from (a change: at once; a wait: when it ends) (PX, renewed)
 *   op → hash: Practice player with a position open → when its week was last counted (PX, renewed)
 *   mk:<coin>:<week> → the market's hours that week (JSON, Hyperliquid's `1h` candles, each with the funding rate paid at
 *   its start from `fundingHistory`) · ma:<week> → hash: market → when
 *   they were read · oc:<week> → hash: market → when a counted position last needed them — PX six weeks
 *   lev → the markets' own maximum leverage (JSON, Hyperliquid's `meta`; PX two days) · mids:<dex> → the market's prices
 *   a moment (`mids.ts`, PX three seconds)
 *   nk:<network> → set: the Practice players seen from a network (a salted hash of the caller's address; PX)
 *   lk:<sha256 of a key> → the wallet a browser's key opens (PX) · pass:<wallet> → its passed Challenge (PX a year)
 *   hit:<kind>:<caller> → a sliding window · once:<name> → taken once (PX)
 *
 * Only public addresses, made-up Practice names, Practice lines and public market prices are kept; a key is kept as its
 * hash, a network as a hash salted with the deployment's own secret.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { isTier, type FarmPlayer, type LeagueKind, type Mark, type PracticeTrade, type Tier, type WeekLine } from '../../engine/league.ts';
import { HIT_SCRIPT, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import type { OrderWord, ServerOrder } from '../../engine/league-exec.ts';
import { type KeptLine } from './practice.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const LEAGUE_PREFIX = 'league:';
/** Weeks' groups, lines and results are kept this long. */
export const WEEKS_KEPT_MS = 6 * 7 * 86_400_000;
export const PRACTICE_KEPT_MS = 40 * 86_400_000;
export const KEY_MS = 90 * 86_400_000;
export const PASS_KEPT_MS = 365 * 86_400_000;
/** The places of a league: renewed on every write — a league no one touched for this long is gone. */
export const PLACES_KEPT_MS = 120 * 86_400_000;
export const LEVS_KEPT_MS = 2 * 86_400_000;

/**
 * A player's group this week, written at once: the one it has, or the smallest group of its tier with room, or a new
 * one. Its place, the group and the count of groups move together — two placed at the same moment never make a group
 * of 31, and a newcomer never stands alone while a group of its tier has room.
 */
export const PLACE_SCRIPT = `-- rxnleague:place
local have = redis.call('HGET', KEYS[1], ARGV[1])
if have then return have end
local n = tonumber(redis.call('GET', KEYS[2]) or '0')
local size = tonumber(ARGV[4])
local best = 0
local least = size
for i = 1, n do
  local c = redis.call('SCARD', ARGV[3] .. i)
  if c < least then
    least = c
    best = i
  end
end
if best == 0 then
  n = n + 1
  best = n
end
redis.call('SET', KEYS[2], n, 'PX', ARGV[5])
local g = ARGV[3] .. best
redis.call('SADD', g, ARGV[1])
redis.call('PEXPIRE', g, ARGV[5])
local place = ARGV[2] .. ':' .. best
redis.call('HSET', KEYS[1], ARGV[1], place)
redis.call('PEXPIRE', KEYS[1], ARGV[5])
return place`;

/**
 * Players seated where the week's closing drew them, at once: `ARGV` is the size, the time to keep, then a tier, a group
 * and a player for each. One already seated this week keeps its group; a group already full sends the player to the
 * smallest group of its tier with room, or a new one.
 */
export const SEAT_SCRIPT = `-- rxnleague:seat
local size = tonumber(ARGV[1])
local ttl = ARGV[2]
local seated = 0
for i = 3, #ARGV, 3 do
  local tier = ARGV[i]
  local want = tonumber(ARGV[i + 1])
  local id = ARGV[i + 2]
  if not redis.call('HGET', KEYS[1], id) then
    local countKey = KEYS[2] .. tier
    local prefix = KEYS[3] .. tier .. ':'
    local n = tonumber(redis.call('GET', countKey) or '0')
    local g = want
    if redis.call('SCARD', prefix .. g) >= size then
      g = 0
      local least = size
      for k = 1, n do
        local c = redis.call('SCARD', prefix .. k)
        if c < least then
          least = c
          g = k
        end
      end
      if g == 0 then g = math.max(n, want) + 1 end
    end
    if g > n then redis.call('SET', countKey, g, 'PX', ttl) end
    redis.call('SADD', prefix .. g, id)
    redis.call('PEXPIRE', prefix .. g, ttl)
    redis.call('HSET', KEYS[1], id, tier .. ':' .. g)
    seated = seated + 1
  end
end
redis.call('PEXPIRE', KEYS[1], ttl)
return seated`;

/** A player leaves its group this week: its place and its seat in the group, at once. */
export const UNPLACE_SCRIPT = `-- rxnleague:unplace
local have = redis.call('HGET', KEYS[1], ARGV[1])
if not have then return 0 end
redis.call('HDEL', KEYS[1], ARGV[1])
redis.call('SREM', ARGV[2] .. have, ARGV[1])
return 1`;

/**
 * Values written at once: `ARGV` is the time to keep, `1` to write only where none is (`0` to rewrite), then a key and a
 * value for each; the number written.
 */
export const PUT_SCRIPT = `-- rxnleague:put
local n = 0
for i = 3, #ARGV, 2 do
  local done
  if ARGV[2] == '1' then
    done = redis.call('SET', ARGV[i], ARGV[i + 1], 'NX', 'PX', ARGV[1])
  else
    done = redis.call('SET', ARGV[i], ARGV[i + 1], 'PX', ARGV[1])
  end
  if done then n = n + 1 end
end
return n`;

/** Fields written only where none is (`HSETNX`) in one hash: the number written. */
export const FIELDS_ONCE_SCRIPT = `-- rxnleague:fields-once
local n = 0
for i = 2, #ARGV, 2 do
  n = n + redis.call('HSETNX', KEYS[1], ARGV[i], ARGV[i + 1])
end
redis.call('PEXPIRE', KEYS[1], ARGV[1])
return n`;

/**
 * Work for the run on a Practice player from `ARGV[2]` (`KEYS`: the queue, the marks' count of each player): it is due from
 * the earliest moment marked and not yet worked — a player that syncs every few seconds keeps its place in the line, never
 * goes to its back — and its count moves on, so the run knows a change came while it worked.
 */
export const MARK_SCRIPT = `-- rxnleague:mark
local was = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not was or tonumber(ARGV[2]) < tonumber(was) then redis.call('ZADD', KEYS[1], ARGV[2], ARGV[1]) end
redis.call('HINCRBY', KEYS[2], ARGV[1], 1)
redis.call('PEXPIRE', KEYS[1], ARGV[3])
redis.call('PEXPIRE', KEYS[2], ARGV[3])
return 1`;

/**
 * The run's word on a Practice player it took at its count `ARGV[2]` (`KEYS`: the queue, the counts): due next from
 * `ARGV[3]` (`''` — no work left) — only while nothing marked it since: a sync's change made meanwhile is never lost. 1
 * written, 0 not.
 */
export const DUE_SCRIPT = `-- rxnleague:due
local v = redis.call('HGET', KEYS[2], ARGV[1]) or '0'
if v ~= ARGV[2] then return 0 end
if ARGV[3] == '' then
  redis.call('ZREM', KEYS[1], ARGV[1])
else
  redis.call('ZADD', KEYS[1], ARGV[3], ARGV[1])
  redis.call('PEXPIRE', KEYS[1], ARGV[4])
end
return 1`;

/** A player due for the run: the moment it is due from, and its count of marks when read (`MARK_SCRIPT`). */
export type Due = Readonly<{ at: number; v: string }>;

/** A value changed only from the one it was read as (`''` — none): 1 written, 0 not. */
export const SWAP_SCRIPT = `-- rxnleague:swap
local was = redis.call('GET', KEYS[1]) or ''
if was ~= ARGV[1] then return 0 end
if ARGV[2] == '' then
  redis.call('DEL', KEYS[1])
else
  redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3])
end
return 1`;

export type Place = Readonly<{ tier: Tier; joinedAt: number; seenAt?: number }>;
export type Group = Readonly<{ tier: Tier; n: number }>;

/** `why: 'farm'` — ended for trades that mirrored another Practice account (`engine/league.ts` `farmsOf`). */
export type Challenge = Readonly<{ startedAt: number; state: 'running' | 'passed' | 'failed'; endedAt: number | null; why?: 'farm' }>;
/** `nets` — the networks it was seen from, the newest last (at most `NETS_KEPT`). */
export type PracticePlayer = Readonly<{ id: string; at: number; challenge: Challenge | null; wallet: string | null; nets?: readonly string[] }>;

/** A week's result of one player, as the week closed; `farm` — out of it for mirrored trades. */
export type Result = Readonly<{ tier: Tier; next: Tier; zone: 'up' | 'down' | 'stay'; rank: number | null; of: number; farm?: true }>;

/** The week's first entry of a player who left it: when, at which tier, in which group — a return the same week takes it back. */
export type FirstEntry = Readonly<{ at: number; tier: Tier; n: number | null }>;

/** How far a week's closing got: its step, and where in it; `farm` — the players found farming. */
export type CloseState = Readonly<{ phase: 'count' | 'farm' | 'rank' | 'seat' | 'done'; i: number; n: number; farm?: readonly string[] }>;

/**
 * Whether a line's price stood: `true`, `false`, or the price it counts at no better than — a fill that came on time
 * without the market's price of its moment stands at the worst of its minute (`engine/league-fills.ts` `worstOfMinute`).
 */
export type Verdict = boolean | number;
export const stands = (v: Verdict | undefined): boolean => v === true || (typeof v === 'number' && v > 0);

/** Networks kept per player, and players read per network. */
export const NETS_KEPT = 4;
export const NET_PLAYERS = 20;

export interface LeagueStore {
  places(league: LeagueKind): Promise<ReadonlyMap<string, Place>>;
  placeCount(league: LeagueKind): Promise<number>;
  place(league: LeagueKind, id: string): Promise<Place | null>;
  placesOf(league: LeagueKind, ids: readonly string[]): Promise<readonly (Place | null)[]>;
  putPlace(league: LeagueKind, id: string, p: Place): Promise<void>;
  putPlaces(league: LeagueKind, places: readonly (readonly [string, Place])[]): Promise<void>;
  /** Out of the league: its place and its seat this week. Its week as counted stays. */
  drop(league: LeagueKind, id: string, week: string): Promise<void>;
  /** The week's first entry of a player who left it (written once a week), and the record of it. */
  keepFirst(league: LeagueKind, week: string, id: string, first: FirstEntry): Promise<void>;
  firstOf(league: LeagueKind, week: string, id: string): Promise<FirstEntry | null>;
  /** Its group this week, placed now if it has none. */
  seat(league: LeagueKind, week: string, id: string, tier: Tier, size: number): Promise<Group>;
  /** Players seated where a week's closing drew them; one already seated keeps its group. The number seated. */
  seatAt(league: LeagueKind, week: string, seats: readonly Readonly<{ id: string; tier: Tier; n: number }>[], size: number): Promise<number>;
  groupOf(league: LeagueKind, week: string, id: string): Promise<Group | null>;
  groupCount(league: LeagueKind, week: string, tier: Tier): Promise<number>;
  members(league: LeagueKind, week: string, g: Group): Promise<readonly string[]>;
  weekLine(league: LeagueKind, week: string, id: string): Promise<WeekLine | null>;
  weekLines(league: LeagueKind, week: string, ids: readonly string[]): Promise<readonly (WeekLine | null)[]>;
  putWeekLine(league: LeagueKind, id: string, line: WeekLine): Promise<void>;
  putWeekLines(league: LeagueKind, rows: readonly (readonly [string, WeekLine])[]): Promise<void>;
  result(league: LeagueKind, week: string, id: string): Promise<Result | null>;
  results(league: LeagueKind, week: string, ids: readonly string[]): Promise<readonly (Result | null)[]>;
  /** Written once: the first result stands. */
  putResult(league: LeagueKind, week: string, id: string, r: Result): Promise<Result>;
  /** A group's results, each written once, and the week lines beside them (rewritten), at once. */
  putResults(league: LeagueKind, week: string, rows: readonly Readonly<{ id: string; result: Result; line: WeekLine | null }>[]): Promise<void>;
  closeState(league: LeagueKind, week: string): Promise<CloseState | null>;
  putCloseState(league: LeagueKind, week: string, s: CloseState): Promise<void>;
  putCloseIds(league: LeagueKind, week: string, ids: readonly string[]): Promise<void>;
  closeIds(league: LeagueKind, week: string, from: number, n: number): Promise<readonly string[]>;
  /** A week's closed trades of each Practice player, and the networks it was seen from: what the farm check reads. */
  putFarmTrades(week: string, rows: readonly FarmPlayer[]): Promise<void>;
  farmTrades(week: string, ids: readonly string[]): Promise<readonly (FarmPlayer | null)[]>;
  readTimes(): Promise<ReadonlyMap<string, number>>;
  putReadTime(wallet: string, at: number): Promise<void>;
  dropReadTime(wallet: string): Promise<void>;
  practiceByKey(hash: string): Promise<string | null>;
  putPracticeKey(hash: string, id: string): Promise<void>;
  /** The player with its Challenge and networks. */
  player(id: string): Promise<PracticePlayer | null>;
  /** The player itself — its Challenge and networks are written apart (`swapChallenge`, `seeNet`). */
  putPlayer(p: PracticePlayer): Promise<void>;
  /** Its Challenge changed only from the one it was read as: false — it changed meanwhile, nothing written. */
  swapChallenge(id: string, was: Challenge | null, next: Challenge | null): Promise<boolean>;
  /** The one wallet a player's passed Challenge opens: the first that asks takes it; the wallet that holds it. */
  claimWallet(id: string, wallet: string): Promise<string>;
  /** A player's keys renewed: it is still here. */
  touchPlayer(id: string): Promise<void>;
  /** Lines added; one already kept is never rewritten. The number newly kept. */
  addLines(id: string, lines: readonly KeptLine[]): Promise<number>;
  lines(id: string): Promise<readonly KeptLine[]>;
  dropLines(id: string, ids: readonly string[]): Promise<void>;
  verdicts(id: string): Promise<ReadonlyMap<string, Verdict>>;
  /** Verdicts written; the checks of those lines read so far go with them. */
  putVerdicts(id: string, v: ReadonlyMap<string, Verdict>): Promise<void>;
  /** The orders the server keeps for a player, each with its word (`engine/league-exec.ts`). */
  serverOrders(id: string): Promise<ReadonlyMap<string, Readonly<{ order: ServerOrder; word: OrderWord & Readonly<{ to?: number }> }>>>;
  /** An order kept with its word — only under a name not taken before: false — taken. */
  newOrder(id: string, order: ServerOrder, word: OrderWord): Promise<boolean>;
  /** The run's word on an order kept, and how far its time is decided (`to`). */
  putWord(id: string, order: ServerOrder, word: OrderWord & Readonly<{ to?: number }>): Promise<void>;
  /** When each order was cancelled: the first word stands. */
  cancels(id: string): Promise<ReadonlyMap<string, number>>;
  /** An order cancelled at `at`: false — cancelled before. */
  cancelOrder(id: string, cid: string, at: number): Promise<boolean>;
  /** What a player asked within the minute of `at`, `n` more counted: the count now. */
  askedIn(id: string, at: number, n: number): Promise<number>;
  /** The number of lines kept. */
  lineCount(id: string): Promise<number>;
  /** Orders long done (filled or never filled): dropped, with their cancels. A player gone quiet: every key ends with its time. */
  dropOrders(id: string, cids: readonly string[]): Promise<void>;
  /** How far each market's position was checked for liquidation: the position's moment, and the last minute checked. */
  liquidChecks(id: string): Promise<ReadonlyMap<string, Readonly<{ since: number; to: number }>>>;
  putLiquidCheck(id: string, coin: string, check: Readonly<{ since: number; to: number }>): Promise<void>;
  /** Every Practice player with work for the run, due now or later. */
  pending(): Promise<readonly string[]>;
  /** The players due by `now`, the longest due first, at most `most`: each with the moment it is due from and its count. */
  due(now: number, most: number): Promise<ReadonlyMap<string, Due>>;
  /**
   * Work for the run on a player from `at` — a change asks for it at once, at its own moment; due already from earlier, it
   * keeps that place — or none (`null`).
   */
  setPending(id: string, at: number | null): Promise<void>;
  /**
   * The run's word on a player it took as `was`: due next from `next`, or no work left (`null`). False — something marked
   * it since: it stays as that left it.
   */
  settlePending(id: string, was: Due, next: number | null): Promise<boolean>;
  /** Practice players with a position open, and when each one's week was last counted. */
  openPlayers(): Promise<ReadonlyMap<string, number>>;
  setOpen(id: string, at: number | null): Promise<void>;
  /** The hours of `coins` over `weeks`, each market's oldest first. */
  marks(coins: readonly string[], weeks: readonly string[]): Promise<ReadonlyMap<string, readonly Mark[]>>;
  putMarks(coin: string, week: string, marks: readonly Mark[], at: number): Promise<void>;
  /** When each market's hours of a week were last read. */
  marksRead(week: string): Promise<ReadonlyMap<string, number>>;
  /** Markets a counted position needs the hours of, that week. */
  needMarks(week: string, coins: readonly string[], at: number): Promise<void>;
  marksNeeded(week: string): Promise<ReadonlyMap<string, number>>;
  /** The markets' own maximum leverage, and when it was read; null — never. */
  levs(): Promise<Readonly<{ at: number; max: Readonly<Record<string, number>> }> | null>;
  putLevs(max: Readonly<Record<string, number>>, at: number): Promise<void>;
  walletByKey(hash: string): Promise<string | null>;
  putWalletKey(hash: string, wallet: string): Promise<void>;
  passOf(wallet: string): Promise<string | null>;
  putPass(wallet: string, practice: string): Promise<void>;
  dropPass(wallet: string): Promise<void>;
  /** The player seen from a network: kept on the player and in the network's set. */
  seeNet(id: string, net: string): Promise<void>;
  /** The Practice players seen from a network, at most `NET_PLAYERS`. */
  playersOn(net: string): Promise<readonly string[]>;
  hit(name: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  once(name: string, ms: number): Promise<boolean>;
  release(name: string): Promise<void>;
}

const parse = (raw: unknown): unknown => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

/** A hash as Upstash answers `HGETALL` — a flat list of field and value — or as an object. */
const pairsOf = (raw: unknown): [string, string][] => {
  if (Array.isArray(raw)) {
    const out: [string, string][] = [];
    for (let i = 0; i + 1 < raw.length; i += 2) if (typeof raw[i] === 'string' && typeof raw[i + 1] === 'string') out.push([raw[i], raw[i + 1]]);
    return out;
  }
  if (raw && typeof raw === 'object') return Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string');
  return [];
};

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const placeOf = (raw: unknown): Place | null => {
  const v = parse(raw) as { tier?: unknown; joinedAt?: unknown; seenAt?: unknown } | null;
  return v && isTier(v.tier) && num(v.joinedAt) ? { tier: v.tier, joinedAt: v.joinedAt, ...(num(v.seenAt) ? { seenAt: v.seenAt } : {}) } : null;
};

const groupOf = (raw: unknown): Group | null => {
  const m = typeof raw === 'string' ? /^([a-z]+):(\d{1,6})$/.exec(raw) : null;
  return m && isTier(m[1]) ? { tier: m[1], n: Number(m[2]) } : null;
};

export function parseWeekLine(raw: unknown): WeekLine | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r || typeof r.week !== 'string' || !['in', 'quiet', 'deep', 'unread', 'farm'].includes(r.status as string)) return null;
  const orNull = (v: unknown) => (num(v) ? v : null);
  if (!num(r.activeDays) || !num(r.to) || !num(r.readAt)) return null;
  return { week: r.week, status: r.status as WeekLine['status'], returnPct: orNull(r.returnPct), drawdownPct: orNull(r.drawdownPct), activeDays: r.activeDays, daysAll: r.daysAll !== false, score: orNull(r.score), to: r.to, readAt: r.readAt };
}

const resultOf = (raw: unknown): Result | null => {
  const r = parse(raw) as Record<string, unknown> | null;
  if (!r || !isTier(r.tier) || !isTier(r.next) || !['up', 'down', 'stay'].includes(r.zone as string) || !num(r.of)) return null;
  return { tier: r.tier, next: r.next, zone: r.zone as Result['zone'], rank: num(r.rank) ? r.rank : null, of: r.of, ...(r.farm === true ? { farm: true as const } : {}) };
};

const challengeOf = (raw: unknown): Challenge | null => {
  const c = parse(raw) as Record<string, unknown> | null;
  return c && num(c.startedAt) && ['running', 'passed', 'failed'].includes(c.state as string) ? { startedAt: c.startedAt, state: c.state as Challenge['state'], endedAt: num(c.endedAt) ? c.endedAt : null, ...(c.why === 'farm' ? { why: 'farm' as const } : {}) } : null;
};

const netsOf = (raw: unknown): string[] => {
  const v = parse(raw);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[0-9a-f]{8,64}$/.test(x)).slice(-NETS_KEPT) : [];
};

/** The challenge as it is written: one shape, so the same state always reads as the same text. */
const challengeText = (c: Challenge | null): string => (c ? JSON.stringify({ startedAt: c.startedAt, state: c.state, endedAt: c.endedAt, ...(c.why ? { why: c.why } : {}) }) : '');

const keptLineOf = (raw: unknown): KeptLine | null => {
  const r = parse(raw) as Record<string, unknown> | null;
  if (!r || typeof r.id !== 'string' || typeof r.coin !== 'string' || !num(r.t) || !num(r.at) || typeof r.what !== 'string') return null;
  return {
    id: r.id,
    coin: r.coin,
    t: r.t,
    what: r.what,
    side: r.side === 'buy' || r.side === 'sell' ? r.side : null,
    price: typeof r.price === 'string' ? r.price : null,
    size: typeof r.size === 'string' ? r.size : null,
    fee: String(r.fee ?? '0'),
    realised: String(r.realised ?? '0'),
    after: String(r.after ?? '0'),
    at: r.at,
    ...(r.late === true ? { late: true } : {}),
    ...(num(r.ref) && r.ref > 0 ? { ref: r.ref } : {}),
    ...(r.book === 'entry' || r.book === 'exit' ? { book: r.book } : {}),
    ...(typeof r.by === 'string' ? { by: r.by } : {}),
    ...(num(r.seen) ? { seen: r.seen } : {}),
  };
};

const markOf = (raw: unknown): Mark | null => {
  if (!Array.isArray(raw) || (raw.length !== 5 && raw.length !== 6) || !raw.every(num)) return null;
  const [t, o, h, l, c, f] = raw as number[];
  return o! > 0 && h! >= l! && l! > 0 ? { t: t!, o: o!, h: h!, l: l!, c: c!, ...(f !== undefined ? { f } : {}) } : null;
};

/** A sighting's state by its letter. */
const STATES = { '': 'rest', u: 'used', g: 'gone', f: 'filled', n: 'none' } as const;

/** In pieces of at most `n`: one call each. */
const chunks = <T>(list: readonly T[], n: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
};

export function redisLeagueStore(call: RedisCall, prefix = LEAGUE_PREFIX): LeagueStore {
  const key = (name: string) => `${prefix}${name}`;
  const gKey = (league: LeagueKind, week: string) => key(`g:${league}:${week}:`);
  const hashOf = async (name: string) => pairsOf(await call(['HGETALL', key(name)]));
  return {
    async places(league) {
      const out = new Map<string, Place>();
      for (const [id, raw] of await hashOf(`m:${league}`)) {
        const p = placeOf(raw);
        if (p) out.set(id, p);
      }
      return out;
    },
    async placeCount(league) {
      const n = Number(await call(['HLEN', key(`m:${league}`)]));
      return Number.isSafeInteger(n) ? n : 0;
    },
    async place(league, id) {
      return placeOf(await call(['HGET', key(`m:${league}`), id]));
    },
    async placesOf(league, ids) {
      const out: (Place | null)[] = [];
      for (const part of chunks(ids, 500)) {
        const raw = await call(['HMGET', key(`m:${league}`), ...part]);
        part.forEach((_, i) => out.push(placeOf(Array.isArray(raw) ? raw[i] : null)));
      }
      return out;
    },
    async putPlace(league, id, p) {
      await call(['HSET', key(`m:${league}`), id, JSON.stringify(p)]);
      await call(['PEXPIRE', key(`m:${league}`), PLACES_KEPT_MS]);
    },
    async putPlaces(league, places) {
      for (const part of chunks(places, 500)) await call(['HSET', key(`m:${league}`), ...part.flatMap(([id, p]) => [id, JSON.stringify(p)])]);
      if (places.length) await call(['PEXPIRE', key(`m:${league}`), PLACES_KEPT_MS]);
    },
    async drop(league, id, week) {
      // Its place first: from this moment no run counts it, whatever is still being removed. Its week line stays: a return
      // the same week goes on from it.
      await call(['HDEL', key(`m:${league}`), id]);
      await call(['EVAL', UNPLACE_SCRIPT, 1, key(`gi:${league}:${week}`), id, gKey(league, week)]);
      if (league === 'live') await call(['HDEL', key('r:live'), id]);
      else await call(['HDEL', key('op'), id]);
    },
    async keepFirst(league, week, id, first) {
      await call(['HSETNX', key(`fe:${league}:${week}`), id, JSON.stringify(first)]);
      await call(['PEXPIRE', key(`fe:${league}:${week}`), WEEKS_KEPT_MS]);
    },
    async firstOf(league, week, id) {
      const v = parse(await call(['HGET', key(`fe:${league}:${week}`), id])) as Record<string, unknown> | null;
      return v && num(v.at) && isTier(v.tier) ? { at: v.at, tier: v.tier, n: num(v.n) ? v.n : null } : null;
    },
    async seat(league, week, id, tier, size) {
      const placed = await call(['EVAL', PLACE_SCRIPT, 2, key(`gi:${league}:${week}`), key(`gn:${league}:${week}:${tier}`), id, tier, `${gKey(league, week)}${tier}:`, size, WEEKS_KEPT_MS]);
      return groupOf(placed) ?? { tier, n: 1 };
    },
    async seatAt(league, week, seats, size) {
      let n = 0;
      for (const part of chunks(seats, 200)) n += Number(await call(['EVAL', SEAT_SCRIPT, 3, key(`gi:${league}:${week}`), key(`gn:${league}:${week}:`), gKey(league, week), size, WEEKS_KEPT_MS, ...part.flatMap((s) => [s.tier, s.n, s.id])])) || 0;
      return n;
    },
    async groupOf(league, week, id) {
      return groupOf(await call(['HGET', key(`gi:${league}:${week}`), id]));
    },
    async groupCount(league, week, tier) {
      const n = Number(await call(['GET', key(`gn:${league}:${week}:${tier}`)]));
      return Number.isSafeInteger(n) && n > 0 ? n : 0;
    },
    async members(league, week, g) {
      const v = await call(['SMEMBERS', `${gKey(league, week)}${g.tier}:${g.n}`]);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').sort() : [];
    },
    async weekLine(league, week, id) {
      return parseWeekLine(parse(await call(['GET', key(`w:${league}:${week}:${id}`)])));
    },
    async weekLines(league, week, ids) {
      const out: (WeekLine | null)[] = [];
      for (const part of chunks(ids, 500)) {
        const raw = await call(['MGET', ...part.map((id) => key(`w:${league}:${week}:${id}`))]);
        part.forEach((_, i) => out.push(parseWeekLine(parse(Array.isArray(raw) ? raw[i] : null))));
      }
      return out;
    },
    async putWeekLine(league, id, line) {
      await call(['SET', key(`w:${league}:${line.week}:${id}`), JSON.stringify(line), 'PX', WEEKS_KEPT_MS]);
    },
    async putWeekLines(league, rows) {
      for (const part of chunks(rows, 100)) await call(['EVAL', PUT_SCRIPT, 0, WEEKS_KEPT_MS, '0', ...part.flatMap(([id, line]) => [key(`w:${league}:${line.week}:${id}`), JSON.stringify(line)])]);
    },
    async result(league, week, id) {
      return resultOf(await call(['GET', key(`res:${league}:${week}:${id}`)]));
    },
    async results(league, week, ids) {
      const out: (Result | null)[] = [];
      for (const part of chunks(ids, 500)) {
        const raw = await call(['MGET', ...part.map((id) => key(`res:${league}:${week}:${id}`))]);
        part.forEach((_, i) => out.push(resultOf(Array.isArray(raw) ? raw[i] : null)));
      }
      return out;
    },
    async putResult(league, week, id, r) {
      await call(['SET', key(`res:${league}:${week}:${id}`), JSON.stringify(r), 'NX', 'PX', WEEKS_KEPT_MS]);
      return resultOf(await call(['GET', key(`res:${league}:${week}:${id}`)])) ?? r;
    },
    async putResults(league, week, rows) {
      for (const part of chunks(rows, 100)) {
        await call(['EVAL', PUT_SCRIPT, 0, WEEKS_KEPT_MS, '1', ...part.flatMap((r) => [key(`res:${league}:${week}:${r.id}`), JSON.stringify(r.result)])]);
        const lines = part.filter((r) => r.line);
        if (lines.length) await call(['EVAL', PUT_SCRIPT, 0, WEEKS_KEPT_MS, '0', ...lines.flatMap((r) => [key(`w:${league}:${week}:${r.id}`), JSON.stringify(r.line)])]);
      }
    },
    async closeState(league, week) {
      const v = parse(await call(['GET', key(`cl:${league}:${week}`)])) as Record<string, unknown> | null;
      if (!v || !['count', 'farm', 'rank', 'seat', 'done'].includes(v.phase as string) || !num(v.i) || !num(v.n)) return null;
      return { phase: v.phase as CloseState['phase'], i: v.i, n: v.n, ...(Array.isArray(v.farm) ? { farm: v.farm.filter((x): x is string => typeof x === 'string') } : {}) };
    },
    async putCloseState(league, week, s) {
      await call(['SET', key(`cl:${league}:${week}`), JSON.stringify(s), 'PX', WEEKS_KEPT_MS]);
    },
    async putCloseIds(league, week, ids) {
      await call(['DEL', key(`cli:${league}:${week}`)]);
      for (const part of chunks(ids, 500)) await call(['RPUSH', key(`cli:${league}:${week}`), ...part]);
      await call(['PEXPIRE', key(`cli:${league}:${week}`), WEEKS_KEPT_MS]);
    },
    async closeIds(league, week, from, n) {
      if (n <= 0) return [];
      const v = await call(['LRANGE', key(`cli:${league}:${week}`), from, from + n - 1]);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    },
    async putFarmTrades(week, rows) {
      for (const part of chunks(rows, 100)) await call(['EVAL', PUT_SCRIPT, 0, WEEKS_KEPT_MS, '0', ...part.flatMap((p) => [key(`ft:${week}:${p.id}`), JSON.stringify({ t: p.trades, n: p.nets ?? [] })])]);
    },
    async farmTrades(week, ids) {
      const out: (FarmPlayer | null)[] = [];
      for (const part of chunks(ids, 500)) {
        const raw = await call(['MGET', ...part.map((id) => key(`ft:${week}:${id}`))]);
        part.forEach((id, i) => {
          const v = parse(Array.isArray(raw) ? raw[i] : null) as { t?: unknown; n?: unknown } | null;
          out.push(v && Array.isArray(v.t) ? { id, trades: v.t as PracticeTrade[], nets: Array.isArray(v.n) ? v.n.filter((x): x is string => typeof x === 'string') : [] } : null);
        });
      }
      return out;
    },
    async readTimes() {
      const out = new Map<string, number>();
      for (const [a, v] of await hashOf('r:live')) if (Number.isFinite(Number(v))) out.set(a, Number(v));
      return out;
    },
    async putReadTime(wallet, at) {
      await call(['HSET', key('r:live'), wallet, String(at)]);
      await call(['PEXPIRE', key('r:live'), PLACES_KEPT_MS]);
    },
    async dropReadTime(wallet) {
      await call(['HDEL', key('r:live'), wallet]);
    },
    async practiceByKey(hash) {
      const v = await call(['GET', key(`pk:${hash}`)]);
      return typeof v === 'string' && v ? v : null;
    },
    async putPracticeKey(hash, id) {
      await call(['SET', key(`pk:${hash}`), id, 'PX', KEY_MS]);
    },
    async player(id) {
      const raw = await call(['MGET', key(`p:${id}`), key(`pc:${id}`), key(`pn:${id}`)]);
      const [p, c, n] = Array.isArray(raw) ? raw : [null, null, null];
      const r = parse(p) as Record<string, unknown> | null;
      if (!r || typeof r.id !== 'string' || !num(r.at)) return null;
      const nets = netsOf(n);
      return { id: r.id, at: r.at, challenge: challengeOf(c), wallet: typeof r.wallet === 'string' && /^0x[0-9a-f]{40}$/.test(r.wallet) ? r.wallet : null, ...(nets.length ? { nets } : {}) };
    },
    async putPlayer(p) {
      await call(['SET', key(`p:${p.id}`), JSON.stringify({ id: p.id, at: p.at, wallet: p.wallet }), 'PX', PRACTICE_KEPT_MS]);
    },
    async swapChallenge(id, was, next) {
      const stored = await call(['GET', key(`pc:${id}`)]);
      // What is stored is compared as written: read back through the same shape it was read in.
      const now = typeof stored === 'string' ? challengeText(challengeOf(stored)) : '';
      if (now !== challengeText(was)) return false;
      return Number(await call(['EVAL', SWAP_SCRIPT, 1, key(`pc:${id}`), typeof stored === 'string' ? stored : '', challengeText(next), PRACTICE_KEPT_MS])) === 1;
    },
    async claimWallet(id, wallet) {
      await call(['SET', key(`pw:${id}`), wallet, 'NX', 'PX', PASS_KEPT_MS]);
      const v = await call(['GET', key(`pw:${id}`)]);
      return typeof v === 'string' ? v : wallet;
    },
    async touchPlayer(id) {
      for (const k of ['p', 'pc', 'pn', 'pl', 'pv', 'pq', 'po', 'ps', 'pw', 'pg', 'pt']) await call(['PEXPIRE', key(`${k}:${id}`), PRACTICE_KEPT_MS]);
    },
    async addLines(id, lines) {
      if (!lines.length) return 0;
      return Number(await call(['EVAL', FIELDS_ONCE_SCRIPT, 1, key(`pl:${id}`), PRACTICE_KEPT_MS, ...lines.flatMap((l) => [l.id, JSON.stringify(l)])])) || 0;
    },
    async lines(id) {
      return (await hashOf(`pl:${id}`))
        .map(([, raw]) => keptLineOf(raw))
        .filter((l): l is KeptLine => l !== null)
        .sort((a, b) => a.t - b.t || a.at - b.at);
    },
    async dropLines(id, ids) {
      if (!ids.length) return;
      await call(['HDEL', key(`pl:${id}`), ...ids]);
      await call(['HDEL', key(`pv:${id}`), ...ids]);
      await call(['HDEL', key(`pq:${id}`), ...ids]);
    },
    async verdicts(id) {
      const out = new Map<string, Verdict>();
      for (const [l, v] of await hashOf(`pv:${id}`)) out.set(l, v === '1' ? true : v === '0' ? false : Number(v) > 0 ? Number(v) : false);
      return out;
    },
    async putVerdicts(id, v) {
      if (!v.size) return;
      await call(['HSET', key(`pv:${id}`), ...[...v].flatMap(([l, ok]) => [l, typeof ok === 'number' ? String(ok) : ok ? '1' : '0'])]);
      await call(['PEXPIRE', key(`pv:${id}`), PRACTICE_KEPT_MS]);
      await call(['HDEL', key(`pq:${id}`), ...v.keys()]);
    },
    async serverOrders(id) {
      const out = new Map<string, { order: ServerOrder; word: OrderWord & { to?: number } }>();
      for (const [cid, raw] of await hashOf(`px:${id}`)) {
        try {
          const v = JSON.parse(raw) as { order?: ServerOrder; word?: OrderWord & { to?: number } };
          if (v.order && v.word && v.order.cid === cid) out.set(cid, { order: v.order, word: v.word });
        } catch {
          /* Not one of ours: skipped. */
        }
      }
      return out;
    },
    async newOrder(id, order, word) {
      const took = Number(await call(['HSETNX', key(`px:${id}`), order.cid, JSON.stringify({ order, word })])) === 1;
      await call(['PEXPIRE', key(`px:${id}`), PRACTICE_KEPT_MS]);
      return took;
    },
    async putWord(id, order, word) {
      await call(['HSET', key(`px:${id}`), order.cid, JSON.stringify({ order, word })]);
      await call(['PEXPIRE', key(`px:${id}`), PRACTICE_KEPT_MS]);
    },
    async cancels(id) {
      const out = new Map<string, number>();
      for (const [cid, raw] of await hashOf(`pz:${id}`)) if (Number.isSafeInteger(Number(raw))) out.set(cid, Number(raw));
      return out;
    },
    async cancelOrder(id, cid, at) {
      const took = Number(await call(['HSETNX', key(`pz:${id}`), cid, String(at)])) === 1;
      await call(['PEXPIRE', key(`pz:${id}`), PRACTICE_KEPT_MS]);
      return took;
    },
    async lineCount(id) {
      const n = Number(await call(['HLEN', key(`pl:${id}`)]));
      return Number.isSafeInteger(n) ? n : 0;
    },
    async dropOrders(id, cids) {
      if (!cids.length) return;
      await call(['HDEL', key(`px:${id}`), ...cids]);
      await call(['HDEL', key(`pz:${id}`), ...cids]);
    },
    async liquidChecks(id) {
      const out = new Map<string, { since: number; to: number }>();
      for (const [coin, raw] of await hashOf(`pj:${id}`)) {
        const m = /^(\d+)\|(\d+)$/.exec(raw);
        if (m) out.set(coin, { since: Number(m[1]), to: Number(m[2]) });
      }
      return out;
    },
    async putLiquidCheck(id, coin, check) {
      await call(['HSET', key(`pj:${id}`), coin, `${check.since}|${check.to}`]);
      await call(['PEXPIRE', key(`pj:${id}`), PRACTICE_KEPT_MS]);
    },
    async askedIn(id, at, n) {
      const k = key(`pa:${id}:${Math.floor(at / 60_000)}`);
      const count = Number(await call(['INCRBY', k, String(n)]));
      await call(['PEXPIRE', k, 120_000]);
      return count;
    },
    async pending() {
      const v = await call(['ZRANGE', key('due'), 0, -1]);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    },
    async due(now, most) {
      const v = await call(['ZRANGEBYSCORE', key('due'), '-inf', String(now), 'WITHSCORES', 'LIMIT', 0, most]);
      const at = new Map<string, number>();
      if (Array.isArray(v)) for (let i = 0; i + 1 < v.length; i += 2) if (typeof v[i] === 'string' && Number.isFinite(Number(v[i + 1]))) at.set(v[i], Number(v[i + 1]));
      const out = new Map<string, Due>();
      if (!at.size) return out;
      const ids = [...at.keys()];
      const counts = await call(['HMGET', key('duev'), ...ids]);
      ids.forEach((id, i) => out.set(id, { at: at.get(id)!, v: Array.isArray(counts) && typeof counts[i] === 'string' ? counts[i] : '0' }));
      return out;
    },
    async setPending(id, at) {
      if (at === null) await call(['ZREM', key('due'), id]);
      else await call(['EVAL', MARK_SCRIPT, 2, key('due'), key('duev'), id, String(at), PRACTICE_KEPT_MS]);
    },
    async settlePending(id, was, next) {
      return Number(await call(['EVAL', DUE_SCRIPT, 2, key('due'), key('duev'), id, was.v, next === null ? '' : String(next), PRACTICE_KEPT_MS])) === 1;
    },
    async openPlayers() {
      const out = new Map<string, number>();
      for (const [id, v] of await hashOf('op')) if (Number.isFinite(Number(v))) out.set(id, Number(v));
      return out;
    },
    async setOpen(id, at) {
      if (at === null) await call(['HDEL', key('op'), id]);
      else {
        await call(['HSET', key('op'), id, String(at)]);
        await call(['PEXPIRE', key('op'), PRACTICE_KEPT_MS]);
      }
    },
    async marks(coins, weeks) {
      const pairs = coins.flatMap((coin) => weeks.map((week) => [coin, week] as const));
      const out = new Map<string, Mark[]>();
      for (const part of chunks(pairs, 200)) {
        const raw = await call(['MGET', ...part.map(([coin, week]) => key(`mk:${coin}:${week}`))]);
        part.forEach(([coin], i) => {
          const v = parse(Array.isArray(raw) ? raw[i] : null) as { m?: unknown } | null;
          const list = Array.isArray(v?.m) ? v.m.map(markOf).filter((m): m is Mark => m !== null) : [];
          if (list.length) out.set(coin, [...(out.get(coin) ?? []), ...list]);
        });
      }
      for (const list of out.values()) list.sort((a, b) => a.t - b.t);
      return out;
    },
    async putMarks(coin, week, marks, at) {
      await call(['SET', key(`mk:${coin}:${week}`), JSON.stringify({ at, m: marks.map((m) => [m.t, m.o, m.h, m.l, m.c, ...(m.f !== undefined ? [m.f] : [])]) }), 'PX', WEEKS_KEPT_MS]);
      await call(['HSET', key(`ma:${week}`), coin, String(at)]);
      await call(['PEXPIRE', key(`ma:${week}`), WEEKS_KEPT_MS]);
    },
    async marksRead(week) {
      const out = new Map<string, number>();
      for (const [coin, v] of await hashOf(`ma:${week}`)) if (Number.isFinite(Number(v))) out.set(coin, Number(v));
      return out;
    },
    async needMarks(week, coins, at) {
      if (!coins.length) return;
      await call(['HSET', key(`oc:${week}`), ...coins.flatMap((c) => [c, String(at)])]);
      await call(['PEXPIRE', key(`oc:${week}`), WEEKS_KEPT_MS]);
    },
    async marksNeeded(week) {
      const out = new Map<string, number>();
      for (const [coin, v] of await hashOf(`oc:${week}`)) if (Number.isFinite(Number(v))) out.set(coin, Number(v));
      return out;
    },
    async levs() {
      const v = parse(await call(['GET', key('lev')])) as { at?: unknown; max?: unknown } | null;
      if (!v || !num(v.at) || !v.max || typeof v.max !== 'object') return null;
      const max: Record<string, number> = {};
      for (const [coin, x] of Object.entries(v.max as Record<string, unknown>)) if (num(x) && x > 0) max[coin] = x;
      return { at: v.at, max };
    },
    async putLevs(max, at) {
      await call(['SET', key('lev'), JSON.stringify({ at, max }), 'PX', LEVS_KEPT_MS]);
    },
    async walletByKey(hash) {
      const v = await call(['GET', key(`lk:${hash}`)]);
      return typeof v === 'string' && /^0x[0-9a-f]{40}$/.test(v) ? v : null;
    },
    async putWalletKey(hash, wallet) {
      await call(['SET', key(`lk:${hash}`), wallet, 'PX', KEY_MS]);
    },
    async passOf(wallet) {
      const v = await call(['GET', key(`pass:${wallet}`)]);
      return typeof v === 'string' && v ? v : null;
    },
    async putPass(wallet, practice) {
      await call(['SET', key(`pass:${wallet}`), practice, 'PX', PASS_KEPT_MS]);
    },
    async dropPass(wallet) {
      await call(['DEL', key(`pass:${wallet}`)]);
    },
    async seeNet(id, net) {
      const nets = netsOf(await call(['GET', key(`pn:${id}`)]));
      if (nets.at(-1) !== net) await call(['SET', key(`pn:${id}`), JSON.stringify([...nets.filter((x) => x !== net), net].slice(-NETS_KEPT)), 'PX', PRACTICE_KEPT_MS]);
      await call(['SADD', key(`nk:${net}`), id]);
      await call(['PEXPIRE', key(`nk:${net}`), PRACTICE_KEPT_MS]);
    },
    async playersOn(net) {
      const v = await call(['SMEMBERS', key(`nk:${net}`)]);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').sort().slice(0, NET_PLAYERS) : [];
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
    async once(name, ms) {
      return (await call(['SET', key(`once:${name}`), '1', 'NX', 'PX', ms])) === 'OK';
    },
    async release(name) {
      await call(['DEL', key(`once:${name}`)]);
    },
  };
}

/** The leagues' prefix: `league:` on production, a deployment's own elsewhere. */
export const leaguePrefixOf = (env: Env): string => (env.VERCEL_ENV === 'production' ? LEAGUE_PREFIX : `${LEAGUE_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);

/** The store of a deployment: the project's Redis; null without one. */
export function redisLeagueStoreOf(env: Env = process.env): LeagueStore | null {
  const redis = projectRedisOf(env, fetch, 3_000);
  return redis ? redisLeagueStore(redis, leaguePrefixOf(env)) : null;
}
