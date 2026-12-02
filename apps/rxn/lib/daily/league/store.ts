/**
 * Where the forecasters' league lives: the markets forecast, each wallet's named chances, the venue's results,
 * the money league's wallets, their HIP-4 fills read so far and their edges. On rxn.gg it is the project's Upstash Redis
 * (`rxn-store`) under `forecast:` — apart from Daily Call's `daily:`; a preview or a machine of one's own keeps apart
 * under `forecast:<env>:`.
 *
 * Every key under the prefix:
 *
 *   m:<market> → the market as it was first seen live or forecast: title, sides, due (JSON, `SET NX`)
 *   f:<market> → hash: wallet → its forecast (JSON; one a wallet a market, never written over)
 *   w:<wallet> → hash: market → its forecast (JSON; the same forecast seen from the wallet)
 *   players → sorted set: wallet by its last forecast, trimmed to the league's window and to `MAX_PLAYERS`
 *   open → sorted set: market forecast and not yet settled, by when it is due
 *   r:<market> → the venue's result (JSON: `o` 1, 0, or null — void); the first settle seen is kept, a void one gives
 *     way to a settle read later
 *   settled → sorted set: market forecast and settled to one side, by when it settled, trimmed to the league's window —
 *     what the tables are drawn from, a market's forecasts at a time
 *   j:<wallet> → when it joined the money league · members → sorted set: wallet by when it joined, `MAX_MEMBERS` at most
 *   hf:<wallet> → a member's HIP-4 buys and settlements read so far (JSON), within `FILLS_KEEP` and the window
 *   pos:<wallet> → a member's markets by their edge, as last worked out from them (JSON); kept until the wallet leaves —
 *     its age says how fresh it is
 *   cur:<address> → how far a member's fills were read: from when the next read starts, when it was read, whether it caught up
 *   lk:<witness> → the stretch of a witness's fills read for the settles: from, to, whether it reached the present
 *   c:<name> → a read of the venue every instance shares (`shared.ts`): the live list, the chances — with when it was read
 *   board → the tables as last drawn (JSON) · hit:<kind>:<caller> → a sliding window · once:<name> → taken once (PX)
 *
 * A forecast is one script (`FORECAST_SCRIPT`): the market's hash, the wallet's, the players and the open markets
 * written together or not at all — a request that fails half-way leaves nothing to block its retry. A wallet's record
 * is never one blob read and written back: each forecast is its own field, written once. A result is one script too
 * (`RESULT_SCRIPT`): kept, the market off the open list and — settled to one side with forecasts — on `settled`. Leaving
 * the money league is one script as well (`LEAVE_SCRIPT`): off the members and every key of the wallet's, together.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { LEAGUE_WINDOW_MS, outcomeOf, type Edge, type Fill, type Forecast, type Result } from '../../../engine/brier.ts';
import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../../vendor/rxn-bot/src/redis-store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const LEAGUE_PREFIX = 'forecast:';
const KEEP_MS = 400 * 86_400_000;
/** A read's cursor is kept this long after the read: a wallet not read for a month starts again from the window. */
const CURSOR_MS = 30 * 86_400_000;
/** The tables are kept this long: a view always finds the last ones while one caller draws them again. */
const BOARD_KEEP_MS = 86_400_000;
/** The players kept: the most recent this many within the window. */
export const MAX_PLAYERS = 5_000;
/** The money league holds at most this many wallets: each is read from Hyperliquid within the score's budget. */
export const MAX_MEMBERS = 500;
/** A member's fills kept: the newest this many. */
export const FILLS_KEEP = 4_000;

export type MarketInfo = Readonly<{ market: number; title: string; sides: readonly [string, string]; due: number | null }>;

/** A money-league wallet's markets by their edge, as last worked out from its fills. */
export type Positions = Readonly<{
  edges: readonly Edge[];
  /** Markets with counted buys still waiting for a result. */
  pending: number;
  /** HIP-4 fills read for it: a wallet with none stands in no table. */
  hip4: number;
  /** When they were worked out. */
  at: number;
}>;

/** How far an address's fills were read. */
export type Cursor = Readonly<{
  /** The next read starts here (ms). */
  from: number;
  /** When it was last read. */
  at: number;
  /** Whether that read reached the present: false — pages remain. */
  done: boolean;
}>;

/** The stretch of a witness's fills read for the venue's settles: every fill from `from` to `to` was read. */
export type Look = Readonly<{
  from: number;
  /** Read up to here: the present of that read when `done`, else the last moment of its last full page. */
  to: number;
  /** Whether that read reached the present: false — pages remain from `to`. */
  done: boolean;
}>;

/** A read of the venue kept for every instance, and when it was read. */
export type Shared<T> = Readonly<{ value: T; at: number }>;

/** What a forecast came to: written; the very chance the wallet already named (a retry); another chance named before. */
export type Named = 'new' | 'same' | 'other';

export interface LeagueStore {
  market(market: number): Promise<MarketInfo | null>;
  markets(markets: readonly number[]): Promise<ReadonlyMap<number, MarketInfo>>;
  keepMarket(info: MarketInfo): Promise<void>;
  /** Markets seen live, each kept once — so a market's due time is known when a wallet's buys on it are scored. */
  keepMarkets(infos: readonly MarketInfo[]): Promise<void>;
  /** One forecast a wallet a market, written whole or not at all; `due` — when the market is due. */
  forecast(wallet: string, f: Forecast, due: number): Promise<Named>;
  forecastsOf(wallet: string): Promise<readonly Forecast[]>;
  /** How many wallets forecast within the window at `now`. */
  playerCount(now: number): Promise<number>;
  /** Every forecast on a market, by wallet. */
  forecastsOn(market: number): Promise<readonly (readonly [string, Forecast])[]>;
  /** Markets forecast and settled to one side since `from`, the newest settle first. */
  settledSince(from: number): Promise<readonly number[]>;
  open(): Promise<readonly number[]>;
  /** Markets forecast and not yet settled, each with when it is due, the soonest first. */
  openDue(): Promise<readonly (readonly [number, number])[]>;
  result(market: number): Promise<Result | null>;
  results(markets: readonly number[]): Promise<ReadonlyMap<number, Result>>;
  /** The venue's result, kept once (a void one gives way to a settle); the market is no longer open. */
  keepResult(r: Result): Promise<void>;
  joined(wallet: string): Promise<number | null>;
  /** False when the money league is full. */
  join(wallet: string, at: number): Promise<boolean>;
  leave(wallet: string): Promise<void>;
  members(): Promise<readonly string[]>;
  positions(wallet: string): Promise<Positions | null>;
  positionsOf(wallets: readonly string[]): Promise<ReadonlyMap<string, Positions>>;
  putPositions(wallet: string, p: Positions): Promise<void>;
  fillsOf(wallet: string): Promise<readonly Fill[]>;
  putFills(wallet: string, fills: readonly Fill[]): Promise<void>;
  cursors(addresses: readonly string[]): Promise<ReadonlyMap<string, Cursor>>;
  putCursor(address: string, c: Cursor): Promise<void>;
  looks(witnesses: readonly string[]): Promise<ReadonlyMap<string, Look>>;
  putLook(witness: string, look: Look): Promise<void>;
  /** A shared read of the venue as kept, checked by `parse`; null when none is kept or it does not parse. */
  cached<T>(name: string, parse: (raw: unknown) => T | null): Promise<Shared<T> | null>;
  putCached<T>(name: string, kept: Shared<T>, ms: number): Promise<void>;
  board<T>(): Promise<T | null>;
  putBoard<T>(board: T): Promise<void>;
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  once(name: string, ms: number): Promise<boolean>;
}

/**
 * One forecast: the market's hash takes it only if the wallet named none there; then the wallet's hash, the players
 * (by this forecast, trimmed to the window and the most recent `MAX_PLAYERS`) and the open markets (by when due).
 * KEYS: f:<market>, w:<wallet>, players, open. ARGV: wallet, market, the forecast, keep ms, at, the window's start,
 * the most players, due. Answers `{1, ''}` written, `{0, <the forecast kept>}` not.
 */
export const FORECAST_SCRIPT = `-- rxnleague:forecast
local had = redis.call('HGET', KEYS[1], ARGV[1])
if had then return {0, had} end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[4])
redis.call('HSET', KEYS[2], ARGV[2], ARGV[3])
redis.call('PEXPIRE', KEYS[2], ARGV[4])
redis.call('ZADD', KEYS[3], ARGV[5], ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', '(' .. ARGV[6])
redis.call('ZREMRANGEBYRANK', KEYS[3], 0, -(tonumber(ARGV[7]) + 1))
redis.call('ZADD', KEYS[4], 'NX', ARGV[8], ARGV[2])
return {1, ''}`;

/**
 * A result: kept unless one is already (a void one gives way to a settle); the market off the open list; settled to one
 * side and forecast (`f:<market>` exists), on `settled`, trimmed to the window. KEYS: r:<market>, open, settled,
 * f:<market>. ARGV: market, the result, `1` when settled to one side (else empty), keep ms, when it settled, the window's
 * start. Answers 1 when it was written.
 */
export const RESULT_SCRIPT = `-- rxnleague:result
local had = redis.call('GET', KEYS[1])
local wrote = 0
if (not had) or (ARGV[3] == '1' and string.find(had, '"o":null', 1, true)) then
  redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[4])
  wrote = 1
end
redis.call('ZREM', KEYS[2], ARGV[1])
if wrote == 1 and ARGV[3] == '1' and redis.call('EXISTS', KEYS[4]) == 1 then
  redis.call('ZADD', KEYS[3], ARGV[5], ARGV[1])
  redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', '(' .. ARGV[6])
end
return wrote`;

/** Markets seen live, each `SET NX` with its time to keep. KEYS: m:<market>… ARGV: keep ms, then each market as JSON. */
export const SEEN_SCRIPT = `-- rxnleague:seen
for i, k in ipairs(KEYS) do redis.call('SET', k, ARGV[i + 1], 'NX', 'PX', ARGV[1]) end
return #KEYS`;

/** Joining: a member stays one; a newcomer only below `MAX_MEMBERS`. KEYS: j:<wallet>, members. ARGV: wallet, at, most, keep ms. */
export const JOIN_SCRIPT = `-- rxnleague:join
if redis.call('ZSCORE', KEYS[2], ARGV[1]) then return 1 end
if redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[3]) then return 0 end
redis.call('ZADD', KEYS[2], ARGV[2], ARGV[1])
redis.call('SET', KEYS[1], ARGV[2], 'NX', 'PX', ARGV[4])
return 1`;

/** Leaving the money league: off the members, and the wallet's join, edges, fills and cursor gone. KEYS: members, j:, pos:, hf:, cur:. ARGV: wallet. */
export const LEAVE_SCRIPT = `-- rxnleague:leave
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('DEL', KEYS[2], KEYS[3], KEYS[4], KEYS[5])
return 1`;

const parse = (raw: unknown): unknown => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

const pairsOf = (raw: unknown): [string, string][] => {
  if (Array.isArray(raw)) {
    const out: [string, string][] = [];
    for (let i = 0; i + 1 < raw.length; i += 2) if (typeof raw[i] === 'string' && typeof raw[i + 1] === 'string') out.push([raw[i], raw[i + 1]]);
    return out;
  }
  return raw && typeof raw === 'object' ? Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string') : [];
};

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const unit = (v: unknown): v is number => fin(v) && v >= 0 && v <= 1;
const WALLET = /^0x[0-9a-f]{40}$/;
export const isMarket = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);

/** A forecast as it was kept, checked; null when it is not one. */
export function parseForecast(market: number, raw: unknown): Forecast | null {
  const r = (typeof raw === 'string' ? parse(raw) : raw) as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !isMarket(market) || !unit(r.p) || !fin(r.at)) return null;
  return { market, p: r.p, at: r.at, marketP: unit(r.mp) ? r.mp : null };
}

const forecastJson = (f: Forecast) => JSON.stringify({ p: f.p, at: f.at, mp: f.marketP });

/** A result as it was kept: `o` 1 or 0, or null for void (a settle at a fraction is void too). */
export function parseResult(market: number, raw: unknown): Result | null {
  const r = (typeof raw === 'string' ? parse(raw) : raw) as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !isMarket(market) || !fin(r.at) || !(r.o === null || unit(r.o))) return null;
  return { market, o: outcomeOf(r.o), at: r.at };
}

export function parseMarketInfo(raw: unknown): MarketInfo | null {
  const r = (typeof raw === 'string' ? parse(raw) : raw) as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !isMarket(r.market) || typeof r.title !== 'string') return null;
  const sides = Array.isArray(r.sides) && r.sides.length === 2 && r.sides.every((s) => typeof s === 'string') ? (r.sides as [string, string]) : null;
  if (!sides) return null;
  return { market: r.market, title: r.title, sides: [sides[0], sides[1]], due: fin(r.due) ? r.due : null };
}

function parseEdge(raw: unknown): Edge | null {
  const e = raw as Record<string, unknown> | null;
  if (!e || typeof e !== 'object' || !isMarket(e.market) || !fin(e.edge) || Math.abs(e.edge) > 1 || !fin(e.shares) || !fin(e.usd) || !fin(e.at) || (e.o !== 0 && e.o !== 1)) return null;
  return { market: e.market, edge: e.edge, shares: e.shares, usd: e.usd, at: e.at, o: e.o };
}

export function parsePositions(raw: unknown): Positions | null {
  const r = parse(raw) as Record<string, unknown> | null;
  if (!r || !fin(r.at) || !Array.isArray(r.edges)) return null;
  return { edges: r.edges.map(parseEdge).filter((e): e is Edge => e !== null), pending: fin(r.pending) ? r.pending : 0, hip4: fin(r.hip4) ? r.hip4 : 0, at: r.at };
}

/** A fill kept compact: [market, side, B|S, px, sz, time, id]. */
const fillJson = (f: Fill) => [f.market, f.side, f.dir === 'Settlement' ? 'S' : f.dir === 'Sell' ? 'X' : 'B', f.px, f.sz, f.time, f.id ?? ''];

export function parseFills(raw: unknown): Fill[] {
  const list = parse(raw);
  if (!Array.isArray(list)) return [];
  const out: Fill[] = [];
  for (const e of list) {
    if (!Array.isArray(e) || e.length < 6) continue;
    const [market, side, d, px, sz, time, id] = e as unknown[];
    const dir = d === 'S' ? 'Settlement' : d === 'B' ? 'Buy' : d === 'X' ? 'Sell' : null;
    if (!isMarket(market) || (side !== 0 && side !== 1) || !dir || !unit(px) || !fin(sz) || !fin(time)) continue;
    out.push({ market, side, dir, px, sz, time, ...(typeof id === 'string' && id ? { id } : {}) });
  }
  return out;
}

function parseCursor(raw: unknown): Cursor | null {
  const r = parse(raw) as Record<string, unknown> | null;
  if (!r || !fin(r.from) || !fin(r.at)) return null;
  return { from: r.from, at: r.at, done: r.done === true };
}

export function parseLook(raw: unknown): Look | null {
  const r = parse(raw) as Record<string, unknown> | null;
  if (!r || !fin(r.from) || !fin(r.to) || r.to < r.from) return null;
  return { from: r.from, to: r.to, done: r.done === true };
}

export function redisLeagueStore(call: RedisCall, prefix = LEAGUE_PREFIX): LeagueStore {
  const key = (name: string) => `${prefix}${name}`;
  const many = async <K extends string | number, T>(names: readonly K[], name: (m: K) => string, read: (m: K, raw: unknown) => T | null): Promise<Map<K, T>> => {
    const list = [...new Set(names)];
    const out = new Map<K, T>();
    for (let i = 0; i < list.length; i += 100) {
      const chunk = list.slice(i, i + 100);
      const raws = (await call(['MGET', ...chunk.map((m) => key(name(m)))])) as unknown[];
      chunk.forEach((m, j) => {
        const v = read(m, Array.isArray(raws) ? raws[j] : null);
        if (v !== null) out.set(m, v);
      });
    }
    return out;
  };
  const wallets = (raw: unknown) => strings(raw).filter((w) => WALLET.test(w));
  return {
    async market(market) {
      return parseMarketInfo(await call(['GET', key(`m:${market}`)]));
    },
    markets(markets) {
      return many(markets.filter(isMarket), (m) => `m:${m}`, (_m, raw) => parseMarketInfo(raw));
    },
    async keepMarket(info) {
      await call(['SET', key(`m:${info.market}`), JSON.stringify(info), 'NX', 'PX', KEEP_MS]);
    },
    async keepMarkets(infos) {
      const list = infos.filter((i) => isMarket(i.market));
      for (let i = 0; i < list.length; i += 100) {
        const chunk = list.slice(i, i + 100);
        await call(['EVAL', SEEN_SCRIPT, chunk.length, ...chunk.map((m) => key(`m:${m.market}`)), KEEP_MS, ...chunk.map((m) => JSON.stringify(m))]);
      }
    },
    async forecast(wallet, f, due) {
      const json = forecastJson(f);
      const answer = await call(['EVAL', FORECAST_SCRIPT, 4, key(`f:${f.market}`), key(`w:${wallet}`), key('players'), key('open'), wallet, String(f.market), json, KEEP_MS, f.at, f.at - LEAGUE_WINDOW_MS, MAX_PLAYERS, due]);
      const [written, had] = Array.isArray(answer) ? answer : [answer, ''];
      if (Number(written) === 1) return 'new';
      const kept = parseForecast(f.market, had);
      return kept && Math.abs(kept.p - f.p) < 1e-9 ? 'same' : 'other';
    },
    async forecastsOf(wallet) {
      return pairsOf(await call(['HGETALL', key(`w:${wallet}`)]))
        .map(([m, raw]) => parseForecast(Number(m), raw))
        .filter((f): f is Forecast => f !== null);
    },
    async playerCount(now) {
      await call(['ZREMRANGEBYSCORE', key('players'), '-inf', `(${now - LEAGUE_WINDOW_MS}`]);
      return Number(await call(['ZCARD', key('players')])) || 0;
    },
    async forecastsOn(market) {
      if (!isMarket(market)) return [];
      return pairsOf(await call(['HGETALL', key(`f:${market}`)]))
        .filter(([w]) => WALLET.test(w))
        .map(([w, raw]) => [w, parseForecast(market, raw)] as const)
        .filter((e): e is readonly [string, Forecast] => e[1] !== null);
    },
    async settledSince(from) {
      return strings(await call(['ZRANGEBYSCORE', key('settled'), from, '+inf'])).map(Number).filter(isMarket).reverse();
    },
    async open() {
      return strings(await call(['ZRANGE', key('open'), 0, -1])).map(Number).filter(isMarket);
    },
    async openDue() {
      const flat = strings(await call(['ZRANGEBYSCORE', key('open'), '-inf', '+inf', 'WITHSCORES']));
      const out: (readonly [number, number])[] = [];
      for (let i = 0; i + 1 < flat.length; i += 2) {
        const market = Number(flat[i]);
        const due = Number(flat[i + 1]);
        if (isMarket(market) && Number.isFinite(due)) out.push([market, due]);
      }
      return out;
    },
    async result(market) {
      return parseResult(market, await call(['GET', key(`r:${market}`)]));
    },
    results(markets) {
      return many(markets.filter(isMarket), (m) => `r:${m}`, parseResult);
    },
    async keepResult(r) {
      if (!isMarket(r.market) || !fin(r.at)) return;
      const json = JSON.stringify({ o: r.o, at: r.at });
      await call(['EVAL', RESULT_SCRIPT, 4, key(`r:${r.market}`), key('open'), key('settled'), key(`f:${r.market}`), String(r.market), json, r.o === null ? '' : '1', KEEP_MS, r.at, r.at - LEAGUE_WINDOW_MS]);
    },
    async joined(wallet) {
      const at = Number(await call(['GET', key(`j:${wallet}`)]));
      return Number.isFinite(at) && at > 0 ? at : null;
    },
    async join(wallet, at) {
      return Number(await call(['EVAL', JOIN_SCRIPT, 2, key(`j:${wallet}`), key('members'), wallet, at, MAX_MEMBERS, KEEP_MS])) === 1;
    },
    async leave(wallet) {
      await call(['EVAL', LEAVE_SCRIPT, 5, key('members'), key(`j:${wallet}`), key(`pos:${wallet}`), key(`hf:${wallet}`), key(`cur:${wallet}`), wallet]);
    },
    async members() {
      return wallets(await call(['ZRANGE', key('members'), 0, -1]));
    },
    async positions(wallet) {
      return parsePositions(await call(['GET', key(`pos:${wallet}`)]));
    },
    positionsOf(list) {
      return many(list, (w) => `pos:${w}`, (_w, raw) => parsePositions(raw));
    },
    async putPositions(wallet, p) {
      await call(['SET', key(`pos:${wallet}`), JSON.stringify({ at: p.at, hip4: p.hip4, pending: p.pending, edges: p.edges }), 'PX', KEEP_MS]);
    },
    async fillsOf(wallet) {
      return parseFills(await call(['GET', key(`hf:${wallet}`)]));
    },
    async putFills(wallet, fills) {
      const kept = [...fills].sort((a, b) => b.time - a.time).slice(0, FILLS_KEEP);
      await call(['SET', key(`hf:${wallet}`), JSON.stringify(kept.map(fillJson)), 'PX', KEEP_MS]);
    },
    cursors(addresses) {
      return many(addresses, (a) => `cur:${a}`, (_a, raw) => parseCursor(raw));
    },
    async putCursor(address, c) {
      await call(['SET', key(`cur:${address}`), JSON.stringify(c), 'PX', CURSOR_MS]);
    },
    looks(witnesses) {
      return many(witnesses, (a) => `lk:${a}`, (_a, raw) => parseLook(raw));
    },
    async putLook(witness, look) {
      await call(['SET', key(`lk:${witness}`), JSON.stringify(look), 'PX', CURSOR_MS]);
    },
    async cached<T>(name: string, read: (raw: unknown) => T | null) {
      const r = parse(await call(['GET', key(`c:${name}`)])) as Record<string, unknown> | null;
      if (!r || !fin(r.at)) return null;
      const value = read(r.value);
      return value === null ? null : { value, at: r.at };
    },
    async putCached(name, kept, ms) {
      await call(['SET', key(`c:${name}`), JSON.stringify({ at: kept.at, value: kept.value }), 'PX', Math.max(1_000, Math.round(ms))]);
    },
    async board<T>() {
      return parse(await call(['GET', key('board')])) as T | null;
    },
    async putBoard(board) {
      await call(['SET', key('board'), JSON.stringify(board), 'PX', BOARD_KEEP_MS]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
    async once(name, ms) {
      return (await call(['SET', key(`once:${name}`), '1', 'NX', 'PX', ms])) === 'OK';
    },
  };
}

/** The store of a deployment: the project's Redis, apart for each environment but production; null without one. */
export function redisLeagueStoreOf(env: Env = process.env): LeagueStore | null {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return redisLeagueStore(upstashTransport(url, token), env.VERCEL_ENV === 'production' ? LEAGUE_PREFIX : `${LEAGUE_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`);
  } catch {
    return null;
  }
}
