/**
 * Where Daily Call lives: each day's question, its answers and its result, each player's streak, the keys
 * browsers hold, the invitations of two who play together and the board of the longest streaks. On rxn.gg it is the
 * project's Upstash Redis (`rxn-store`) under `daily:` — a preview or a machine of one's own on the same database keeps
 * apart under its own name (`daily:<env>:`).
 *
 * Every key under the prefix:
 *
 *   q:<day> → the day's question (JSON; written once, `SET NX`) · r:<day> → its result once settled (JSON, once)
 *   a:<day> → hash: player → its answer (JSON; `HSETNX`, so one answer a player a day) · n:<day>[:<pick>] → counts
 *   p:<player> → the player: how it plays, its streak, its pair (JSON)
 *   k:<sha256 of a key> → the player a browser's key opens (PX) · i:<code> → the player who invited (PX), taken once
 *   (`GETDEL`) · ic:<player> → its one live invitation (JSON: code and until; PX)
 *   board → hash: wallet → its streak and last day (JSON), for wallets of `BOARD_FROM` days or more; a row whose streak
 *   ended is dropped when the board is read
 *   hit:<kind>:<caller> → a sliding window (`HIT_SCRIPT`) · once:<name> → taken once (PX)
 *
 * Players: `w:<address>` — a wallet that signed (`sign.ts`); `g:<id>` — a guest of one browser; `t:<id>` — a Telegram
 * account through RXN's bot. Only public addresses are kept; a browser's key is kept as its hash.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { NEW_STREAK, isDay, parseAnswer, parseQuestion, parseStreak, type Answer, type Day, type DayResult, type Question, type Streak } from '../../engine/daily-call.ts';
import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';

type Env = Readonly<Record<string, string | undefined>>;

export const DAILY_PREFIX = 'daily:';
/** A wallet stands on the board from this streak on. */
export const BOARD_FROM = 3;

export type PlayerKind = 'wallet' | 'guest' | 'telegram';

export type Pair = Readonly<{ with: string; since: Day }>;

export type Player = Readonly<{
  id: string;
  kind: PlayerKind;
  streak: Streak;
  pair: Pair | null;
  /** When it first played. */
  at: number;
}>;

export type BoardRow = Readonly<{ wallet: string; current: number; last: Day; freezes: number }>;

const PLAYER_ID = /^(w:0x[0-9a-f]{40}|g:[A-Za-z0-9_-]{16}|t:\d{1,15})$/;
export const isPlayerId = (v: unknown): v is string => typeof v === 'string' && PLAYER_ID.test(v);
export const kindOf = (id: string): PlayerKind => (id.startsWith('w:') ? 'wallet' : id.startsWith('t:') ? 'telegram' : 'guest');

export const newPlayer = (id: string, at: number): Player => ({ id, kind: kindOf(id), streak: NEW_STREAK, pair: null, at });

export function parsePlayer(raw: unknown): Player | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!isPlayerId(r.id) || typeof r.at !== 'number') return null;
  const p = r.pair as Record<string, unknown> | null;
  const pair = p && isPlayerId(p.with) && isDay(p.since) ? { with: p.with, since: p.since } : null;
  return { id: r.id, kind: kindOf(r.id), streak: parseStreak(r.streak), pair, at: r.at };
}

export interface DailyStore {
  question(day: Day): Promise<Question | null>;
  /** The day's question, written once: the one kept wins, whatever is offered after. */
  keepQuestion(q: Question): Promise<Question>;
  /** One answer a player a day: false when the player already answered. */
  answer(day: Day, player: string, a: Answer): Promise<boolean>;
  answerOf(day: Day, player: string): Promise<Answer | null>;
  /** One player's answers of many days, in one call (`ANSWERS_SCRIPT`): by day, the days answered only. */
  answersOf(days: readonly Day[], player: string): Promise<ReadonlyMap<Day, Answer>>;
  /** A guest's answer of the day handed to the wallet it signed in with: counted once still. */
  moveAnswer(day: Day, from: string, to: string, a: Answer): Promise<void>;
  answers(day: Day): Promise<readonly Answer[]>;
  /** How many answered so far. */
  count(day: Day): Promise<number>;
  result(day: Day): Promise<DayResult | null>;
  /** The results of many days, a hundred a call: by day, the days settled only. */
  resultsOf(days: readonly Day[]): Promise<ReadonlyMap<Day, DayResult>>;
  /** The day's result, written once. */
  keepResult(r: DayResult): Promise<void>;
  player(id: string): Promise<Player | null>;
  putPlayer(p: Player): Promise<void>;
  /** The player a key's hash opens. */
  owner(hash: string): Promise<string | null>;
  putKey(hash: string, player: string, ms: number): Promise<void>;
  /** A key that opens nothing any more: a guest's, once its streak moved to a wallet. */
  dropKey(hash: string): Promise<void>;
  inviter(code: string): Promise<string | null>;
  /** A player's one live invitation, if any. */
  inviteOf(player: string): Promise<Readonly<{ code: string; until: number }> | null>;
  /** A new invitation, the player's only one: its earlier code stops opening. */
  putInvite(code: string, player: string, until: number, ms: number): Promise<void>;
  /** The invitation taken by the one who accepts it first: the inviter, or null when it was taken or is gone. */
  takeInvite(code: string): Promise<string | null>;
  /** A player's invitation, gone: it was paired, or moved to a wallet. */
  dropInvites(player: string): Promise<void>;
  board(): Promise<readonly BoardRow[]>;
  /** A wallet's place on the board: written from `BOARD_FROM` on, taken off below it. */
  putBoard(wallet: string, current: number, last: Day, freezes: number): Promise<void>;
  /** Rows of streaks that ended, taken off: the board keeps no wallet longer than its streak. */
  dropBoard(wallets: readonly string[]): Promise<void>;
  /** Whether a caller may make one more request of this kind now (`limit` in `windowMs`). */
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** True for the one that takes `name` first in `ms`. */
  once(name: string, ms: number): Promise<boolean>;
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
  return raw && typeof raw === 'object' ? Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string') : [];
};

const WALLET = /^0x[0-9a-f]{40}$/;

function boardRowOf(wallet: string, raw: unknown): BoardRow | null {
  const r = parse(raw) as Record<string, unknown> | null;
  if (!WALLET.test(wallet) || !r || typeof r.current !== 'number' || !isDay(r.last)) return null;
  return { wallet, current: r.current, last: r.last, freezes: typeof r.freezes === 'number' ? r.freezes : 0 };
}

/** Days answers and results are kept: a year and a little, for the history the pair and the board read. */
const KEEP_MS = 400 * 86_400_000;

/** One player's answer in each day's hash, in one call. KEYS: a:<day>… ARGV: the player. Answers one value a day (nil — none). */
export const ANSWERS_SCRIPT = `-- rxndaily:answers
local out = {}
for i, k in ipairs(KEYS) do out[i] = redis.call('HGET', k, ARGV[1]) or false end
return out`;

/** Days asked at once. */
const DAYS_A_CALL = 100;

const resultOf = (day: Day, raw: unknown): DayResult | null => {
  const r = parse(raw) as DayResult | null;
  return r && r.day === day && parseQuestion(r.question) ? r : null;
};

export function redisDailyStore(call: RedisCall, prefix = DAILY_PREFIX): DailyStore {
  const key = (name: string) => `${prefix}${name}`;
  return {
    async question(day) {
      return parseQuestion(parse(await call(['GET', key(`q:${day}`)])));
    },
    async keepQuestion(q) {
      await call(['SET', key(`q:${q.day}`), JSON.stringify(q), 'NX', 'PX', KEEP_MS]);
      return parseQuestion(parse(await call(['GET', key(`q:${q.day}`)]))) ?? q;
    },
    async answer(day, player, a) {
      if (Number(await call(['HSETNX', key(`a:${day}`), player, JSON.stringify(a)])) !== 1) return false;
      await call(['INCR', key(`n:${day}`)]);
      await call(['INCR', key(`n:${day}:${a.pick}`)]);
      await call(['PEXPIRE', key(`a:${day}`), KEEP_MS]);
      await call(['PEXPIRE', key(`n:${day}`), KEEP_MS]);
      await call(['PEXPIRE', key(`n:${day}:${a.pick}`), KEEP_MS]);
      return true;
    },
    async answerOf(day, player) {
      return parseAnswer(parse(await call(['HGET', key(`a:${day}`), player])));
    },
    async answersOf(days, player) {
      const list = [...new Set(days)].filter(isDay);
      const out = new Map<Day, Answer>();
      for (let i = 0; i < list.length; i += DAYS_A_CALL) {
        const chunk = list.slice(i, i + DAYS_A_CALL);
        const raws = await call(['EVAL', ANSWERS_SCRIPT, chunk.length, ...chunk.map((d) => key(`a:${d}`)), player]);
        chunk.forEach((day, j) => {
          const a = parseAnswer(parse(Array.isArray(raws) ? raws[j] : null));
          if (a) out.set(day, a);
        });
      }
      return out;
    },
    async moveAnswer(day, from, to, a) {
      if (Number(await call(['HSETNX', key(`a:${day}`), to, JSON.stringify(a)])) === 1) await call(['HDEL', key(`a:${day}`), from]);
    },
    async answers(day) {
      return pairsOf(await call(['HGETALL', key(`a:${day}`)]))
        .map(([, raw]) => parseAnswer(parse(raw)))
        .filter((a): a is Answer => a !== null);
    },
    async count(day) {
      const n = Number(await call(['GET', key(`n:${day}`)]));
      return Number.isFinite(n) ? n : 0;
    },
    async result(day) {
      return resultOf(day, await call(['GET', key(`r:${day}`)]));
    },
    async resultsOf(days) {
      const list = [...new Set(days)].filter(isDay);
      const out = new Map<Day, DayResult>();
      for (let i = 0; i < list.length; i += DAYS_A_CALL) {
        const chunk = list.slice(i, i + DAYS_A_CALL);
        const raws = await call(['MGET', ...chunk.map((d) => key(`r:${d}`))]);
        chunk.forEach((day, j) => {
          const r = resultOf(day, Array.isArray(raws) ? raws[j] : null);
          if (r) out.set(day, r);
        });
      }
      return out;
    },
    async keepResult(r) {
      await call(['SET', key(`r:${r.day}`), JSON.stringify(r), 'NX', 'PX', KEEP_MS]);
    },
    async player(id) {
      return parsePlayer(parse(await call(['GET', key(`p:${id}`)])));
    },
    async putPlayer(p) {
      await call(['SET', key(`p:${p.id}`), JSON.stringify(p), 'PX', KEEP_MS]);
    },
    async owner(hash) {
      const id = await call(['GET', key(`k:${hash}`)]);
      return isPlayerId(id) ? id : null;
    },
    async putKey(hash, player, ms) {
      await call(['SET', key(`k:${hash}`), player, 'PX', ms]);
    },
    async dropKey(hash) {
      await call(['DEL', key(`k:${hash}`)]);
    },
    async inviter(code) {
      const id = await call(['GET', key(`i:${code}`)]);
      return isPlayerId(id) ? id : null;
    },
    async inviteOf(player) {
      const r = parse(await call(['GET', key(`ic:${player}`)])) as { code?: unknown; until?: unknown } | null;
      if (!r || typeof r.code !== 'string' || typeof r.until !== 'number') return null;
      // Its code still opens: the two keys live as long as each other, but a taken code is gone at once.
      return (await call(['GET', key(`i:${r.code}`)])) === player ? { code: r.code, until: r.until } : null;
    },
    async putInvite(code, player, until, ms) {
      const was = parse(await call(['GET', key(`ic:${player}`)])) as { code?: unknown } | null;
      if (was && typeof was.code === 'string') await call(['DEL', key(`i:${was.code}`)]);
      await call(['SET', key(`i:${code}`), player, 'PX', ms]);
      await call(['SET', key(`ic:${player}`), JSON.stringify({ code, until }), 'PX', ms]);
    },
    async takeInvite(code) {
      const id = await call(['GETDEL', key(`i:${code}`)]);
      if (!isPlayerId(id)) return null;
      await call(['DEL', key(`ic:${id}`)]);
      return id;
    },
    async dropInvites(player) {
      const was = parse(await call(['GETDEL', key(`ic:${player}`)])) as { code?: unknown } | null;
      if (was && typeof was.code === 'string') await call(['DEL', key(`i:${was.code}`)]);
    },
    async board() {
      return pairsOf(await call(['HGETALL', key('board')]))
        .map(([wallet, raw]) => boardRowOf(wallet, raw))
        .filter((r): r is BoardRow => r !== null);
    },
    async putBoard(wallet, current, last, freezes) {
      if (current >= BOARD_FROM) await call(['HSET', key('board'), wallet, JSON.stringify({ current, last, freezes })]);
      else await call(['HDEL', key('board'), wallet]);
    },
    async dropBoard(wallets) {
      if (wallets.length) await call(['HDEL', key('board'), ...wallets]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
    async once(name, ms) {
      return (await call(['SET', key(`once:${name}`), '1', 'NX', 'PX', ms])) === 'OK';
    },
  };
}

const redisOf = (env: Env, fetchImpl: typeof fetch = fetch): RedisCall | null => {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token, fetchImpl);
  } catch {
    return null;
  }
};

/** The store of a deployment: the project's Redis, apart for each environment but production; null without one. */
export function redisDailyStoreOf(env: Env = process.env): DailyStore | null {
  const redis = redisOf(env);
  return redis ? redisDailyStore(redis, env.VERCEL_ENV === 'production' ? DAILY_PREFIX : `${DAILY_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`) : null;
}
