/**
 * Where the Community Cup keeps what is its own — the teams' people and readings stay in the
 * competitions' store (`lib/competitions/store.ts`): the team each wallet joined (taken once, at the join: one wallet, one
 * team, even for two joins at the same moment), each wallet that left its team after the start — its team, when it joined
 * and when it left: it stays an entrant for the links, so leaving never undoes a review — the wallets the organiser freed
 * from a team before the start (each freeing written down once, never rewritten), the days as moved on the desk while it had not started, whether it
 * started or was held back and why (decided once at its first day), the days of RXN's builder file and of the rules against farming read on it, each day's standing kept once
 * the day is read whole (the first kept stands: a day's prize never moves), the organiser's
 * disqualifications with their reasons (published), the organiser's word on each link of two entrants of one team («one
 * person» or «not one person»), every link between entrants as first seen (kept for the whole cup), the cup as last read whole (the pages draw it, so no page reads every
 * team), the final table once confirmed and complete (kept once: the first kept stands on every server), the winners'
 * claims signed by their wallets, and the payouts written down with their transfers' hashes. On rxn.gg it is the project's Upstash Redis under `rxn:cup:` — a preview or a machine of one's own on
 * the same database keeps apart under its own name — and every record keeps apart by the cup's `id`.
 *
 * Public addresses only, lower case. Nothing here pays: a payout is sent by hand from the organizer's own wallet, and the
 * desk only writes down what went.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import type { CupFarmDay, LinkVerdict } from '../../engine/cup.ts';
import type { CupDates } from './plan.ts';
import { HIT_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { deployed } from './flag.ts';

type Env = Readonly<Record<string, string | undefined>>;

export type Disqualification = Readonly<{ reason: string; at: number }>;
/** The organiser's word on a link of two entrants of one team (`engine/cup.ts` `LinkVerdict`), and when it was said. */
export type LinkReview = Readonly<{ verdict: LinkVerdict; at: number }>;
/**
 * A link between two entrants as first seen (`engine/cup.ts` `linkSightsOf`): the day at whose end it passed the
 * thresholds, what the two had traded against each other by then (USD, fills, share of the larger one's volume through
 * RXN), and when a run wrote it down. Kept for the whole cup: a share that falls later never undoes it.
 */
export type SeenLink = Readonly<{ day: string; usd: number; fills: number; share: number; at: number }>;
/** A winner's claim: its wallet signed the claim's words at `at`. */
export type CupClaim = Readonly<{ address: string; at: number }>;
export type CupTrack = 'team' | 'streak' | 'captain' | 'daily';
/** A payout written down: who, for what (a day's prize — which day), how much (micro-USDC), the transfer's hash, when. */
export type CupPayout = Readonly<{ v: 1; address: string; track: CupTrack; place: number; micro: number; tx: string; at: number; day?: string | null }>;
/** Whether the cup started at its first day, with the counts it was decided on. */
export type CupStart = Readonly<{ ok: boolean; captains: number; wallets: number; at: number }>;
/**
 * A wallet that left its team after the cup started: the team, when it joined and when it left. Kept for the length of
 * the cup: the links it was part of and the organiser's word on them stand.
 */
export type CupLeft = Readonly<{ team: string; joinedAt: number; leftAt: number }>;
/**
 * The organiser freed a wallet from a team before the start (a join made by mistake): the wallet, the team it held, whether
 * it was still in that team then, and when. The record of freeings: written once per freeing, never changed.
 */
export type CupFreed = Readonly<{ address: string; team: string; member: boolean; at: number }>;

/** The longest a disqualification's reason may be: it is published as written. */
export const REASON_MAX = 200;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const TX = /^0x[0-9a-f]{64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface CupStore {
  /**
   * The team a wallet is in, taken at its join all at once: the team that holds it — this one, or the one it joined first.
   * Held for good: leaving a team does not free a wallet for another.
   */
  holdTeam(id: string, wallet: string, team: string): Promise<Readonly<{ team: string; fresh: boolean }>>;
  /** The team that holds a wallet; null — none. */
  teamOf(id: string, wallet: string): Promise<string | null>;
  /** A hold let go when the join it was taken for did not go through — only by the team that holds it. */
  dropTeam(id: string, wallet: string, team: string): Promise<void>;
  /** Every wallet that left its team after the start, by wallet. */
  left(id: string): Promise<Readonly<Record<string, CupLeft>>>;
  /** A wallet that left its team after the start, written before the leave goes through. */
  putLeft(id: string, wallet: string, left: CupLeft): Promise<void>;
  /** The wallets the organiser freed before the start, the oldest first. */
  freed(id: string): Promise<readonly CupFreed[]>;
  /**
   * A wallet freed by the organiser before the start, in one step: its hold let go — only by the team named — and the freeing
   * written down. False — that team held no hold of it (the record is written all the same).
   */
  free(id: string, f: CupFreed): Promise<boolean>;
  /** The cup's days as moved on the desk, over the plan's; null — never moved. */
  dates(id: string): Promise<CupDates | null>;
  putDates(id: string, dates: CupDates): Promise<void>;
  /** Whether the cup started (`key` — its first day), decided once: the first kept stands. */
  started(id: string, key: string): Promise<CupStart | null>;
  putStarted(id: string, key: string, s: CupStart): Promise<void>;
  /** The cup as last read whole: what the pages draw. */
  view<T>(id: string): Promise<T | null>;
  putView(id: string, view: unknown): Promise<void>;
  farmDays(id: string, days: readonly string[]): Promise<readonly (CupFarmDay | null)[]>;
  putFarmDay(id: string, day: CupFarmDay): Promise<void>;
  /** The counterparties' fill counts read so far for a day not finished yet. */
  farmCounts(id: string, day: string): Promise<Readonly<Record<string, number>>>;
  putFarmCounts(id: string, day: string, counts: Readonly<Record<string, number>>): Promise<void>;
  /** Each day's standing as kept, by day (null — not kept yet). */
  keptDays<T>(id: string, days: readonly string[]): Promise<readonly (T | null)[]>;
  /** A day's standing, kept once: the first kept stands. False — one was kept already. */
  keepDay(id: string, day: string, standing: unknown): Promise<boolean>;
  disqualified(id: string): Promise<Readonly<Record<string, Disqualification>>>;
  disqualify(id: string, address: string, d: Disqualification): Promise<void>;
  reinstate(id: string, address: string): Promise<boolean>;
  /** The organiser's word on each link reviewed, by the link's key (`engine/cup.ts` `linkKeyOf`). */
  linkReviews(id: string): Promise<Readonly<Record<string, LinkReview>>>;
  /** The organiser's word on a link (by its key): said again, the last word stands. */
  reviewLink(id: string, key: string, review: LinkReview): Promise<void>;
  /** Every link seen, by its key, as first seen. */
  seenLinks(id: string): Promise<Readonly<Record<string, SeenLink>>>;
  /** Links seen, each written once: the first written stands. */
  seeLinks(id: string, links: Readonly<Record<string, SeenLink>>): Promise<void>;
  claims(id: string): Promise<readonly CupClaim[]>;
  /** A claim, once per wallet: false — it had claimed already. */
  claim(id: string, c: CupClaim): Promise<boolean>;
  paid(id: string): Promise<readonly CupPayout[]>;
  /**
   * A payout written once per transfer and once per prize (`prizeKeyOf`: the wallet, the track, the day and the place),
   * both in one step: `tx` — that transfer is written already, `prize` — that prize is paid already; nothing written.
   */
  pay(id: string, p: CupPayout): Promise<'ok' | 'tx' | 'prize'>;
  /** A payout taken back: its transfer and its prize freed together. */
  unpay(id: string, tx: string): Promise<boolean>;
  /** The final table, kept once: the first one kept stands. */
  final<T>(id: string): Promise<T | null>;
  putFinal(id: string, table: unknown): Promise<boolean>;
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  turn(name: string, ms: number): Promise<boolean>;
  lock(name: string, ms: number): Promise<string | null>;
  unlock(name: string, token: string): Promise<void>;
}

const parse = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as T;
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

/** One prize, as a payout pays it: the wallet, the track, the day (a day's prize) and the place. */
export const prizeKeyOf = (p: Pick<CupPayout, 'address' | 'track' | 'place' | 'day'>): string => `${p.track}|${p.day ?? ''}|${p.place}|${p.address.toLowerCase()}`;

const isLeft = (v: unknown): v is CupLeft => {
  const x = v as CupLeft | null;
  return !!x && typeof x.team === 'string' && x.team !== '' && [x.joinedAt, x.leftAt].every((n) => typeof n === 'number' && Number.isFinite(n));
};
const isFreed = (v: unknown): v is CupFreed => {
  const x = v as CupFreed | null;
  return !!x && ADDRESS.test(x.address) && typeof x.team === 'string' && typeof x.member === 'boolean' && typeof x.at === 'number' && Number.isFinite(x.at);
};
const isDq = (v: unknown): v is Disqualification => !!v && typeof (v as Disqualification).reason === 'string' && typeof (v as Disqualification).at === 'number';
const LINK_KEY = /^0x[0-9a-f]{40}\|0x[0-9a-f]{40}$/;
const isSeen = (v: unknown): v is SeenLink => {
  const x = v as SeenLink | null;
  return !!x && typeof x.day === 'string' && DAY.test(x.day) && [x.usd, x.fills, x.share, x.at].every((n) => typeof n === 'number' && Number.isFinite(n));
};
const isReview = (v: unknown): v is LinkReview => !!v && ((v as LinkReview).verdict === 'one' || (v as LinkReview).verdict === 'apart') && typeof (v as LinkReview).at === 'number';
const isPayout = (v: unknown): v is CupPayout => {
  const p = v as CupPayout | null;
  return !!p && p.v === 1 && ADDRESS.test(p.address) && ['team', 'streak', 'captain', 'daily'].includes(p.track) && Number.isSafeInteger(p.place) && Number.isSafeInteger(p.micro) && p.micro > 0 && TX.test(p.tx) && typeof p.at === 'number' && (p.track !== 'daily' || (typeof p.day === 'string' && DAY.test(p.day)));
};

/** A wallet's team, taken once. KEYS: the holds; ARGV: wallet, team. «1|team» — taken now, «0|team» — held before. */
const HOLD_SCRIPT = `-- rxncup:hold
local fresh = redis.call('HSETNX', KEYS[1], ARGV[1], ARGV[2])
return fresh .. '|' .. redis.call('HGET', KEYS[1], ARGV[1])`;

/** A hold let go only by the team that holds it. KEYS: the holds; ARGV: wallet, team. */
const DROP_SCRIPT = `-- rxncup:drop
if redis.call('HGET', KEYS[1], ARGV[1]) == ARGV[2] then return redis.call('HDEL', KEYS[1], ARGV[1]) end
return 0`;

/**
 * A wallet freed by the organiser: its hold let go only by the team named, and the freeing written down, in one step.
 * KEYS: the holds, the list of freeings; ARGV: wallet, team, the record. 1 — a hold let go, 0 — none of that team.
 */
const FREE_SCRIPT = `-- rxncup:free
local dropped = 0
if redis.call('HGET', KEYS[1], ARGV[1]) == ARGV[2] then dropped = redis.call('HDEL', KEYS[1], ARGV[1]) end
redis.call('RPUSH', KEYS[2], ARGV[3])
return dropped`;

/**
 * A payout, once per transfer and once per prize, in one step. KEYS: payouts by transfer, prizes paid; ARGV: transfer,
 * prize, the payout. «prize» — that prize is paid already, «tx» — that transfer is written already, «ok» — written.
 */
const PAY_SCRIPT = `-- rxncup:pay
if redis.call('HEXISTS', KEYS[2], ARGV[2]) == 1 then return 'prize' end
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 1 then return 'tx' end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
redis.call('HSET', KEYS[2], ARGV[2], ARGV[1])
return 'ok'`;

/** A payout taken back: its transfer and its prize together. KEYS: payouts by transfer, prizes paid; ARGV: transfer, prize. */
const UNPAY_SCRIPT = `-- rxncup:unpay
if redis.call('HDEL', KEYS[1], ARGV[1]) == 0 then return 0 end
if redis.call('HGET', KEYS[2], ARGV[2]) == ARGV[1] then redis.call('HDEL', KEYS[2], ARGV[2]) end
return 1`;

/** The script that lets go of a lock only for the one that holds it. */
const UNLOCK_SCRIPT = `-- rxncup:unlock
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;

export const CUP_PREFIX = 'rxn:cup:';

/**
 * The cup in Redis. Every key under the prefix, by the cup's id:
 *
 *   team:<id> → hash: wallet → the team it joined (`HOLD_SCRIPT`) · start:<id>:<first day> → whether it started (JSON, NX)
 *   left:<id> → hash: wallet → its team, when it joined and left, once it left after the start (JSON)
 *   freed:<id> → list: the wallets the organiser freed before the start (JSON, pushed with the hold let go: `FREE_SCRIPT`)
 *   dates:<id> → the days as moved on the desk (JSON) — a new first day is a new decision to start
 *   view:<id> → the cup as last read whole (JSON)
 *   farm:<id>:<day> → the builder's day and its rules against farming (JSON) · fc:<id>:<day> → counterparties read so far
 *   day:<id>:<day> → the day's standing, kept once (JSON, `SET NX`)
 *   dq:<id> → hash: wallet → its disqualification (JSON) · claim:<id> → hash: wallet → its claim (JSON)
 *   link:<id> → hash: a link's key (`a|b`) → the organiser's word on it (JSON)
 *   seen:<id> → hash: a link's key → the link as first seen (JSON, `HSETNX`: the first written stands)
 *   paid:<id> → hash: transfer → its payout (JSON) · prize:<id> → hash: prize → the transfer that paid it (`PAY_SCRIPT`)
 *   final:<id> → the final table (JSON, `SET NX`)
 *   hit:<kind>:<caller> · turn:<name> · lock:<name>
 */
export function redisCupStore(call: RedisCall, prefix = CUP_PREFIX): CupStore {
  const key = (name: string) => `${prefix}${name}`;
  return {
    async holdTeam(id, wallet, team) {
      const held = await call(['EVAL', HOLD_SCRIPT, 1, key(`team:${id}`), wallet.toLowerCase(), team]);
      const m = typeof held === 'string' ? /^([01])\|(.+)$/.exec(held) : null;
      if (!m) throw new Error('cup: the team hold did not answer');
      return { team: m[2], fresh: m[1] === '1' };
    },
    async teamOf(id, wallet) {
      const held = await call(['HGET', key(`team:${id}`), wallet.toLowerCase()]);
      return typeof held === 'string' && held ? held : null;
    },
    async dropTeam(id, wallet, team) {
      await call(['EVAL', DROP_SCRIPT, 1, key(`team:${id}`), wallet.toLowerCase(), team]);
    },
    async left(id) {
      const out: Record<string, CupLeft> = {};
      for (const [a, raw] of pairsOf(await call(['HGETALL', key(`left:${id}`)]))) {
        const l = parse<unknown>(raw);
        if (ADDRESS.test(a) && isLeft(l)) out[a] = { team: l.team, joinedAt: l.joinedAt, leftAt: l.leftAt };
      }
      return out;
    },
    async putLeft(id, wallet, l) {
      await call(['HSET', key(`left:${id}`), wallet.toLowerCase(), JSON.stringify(l)]);
    },
    async freed(id) {
      const raw = await call(['LRANGE', key(`freed:${id}`), 0, -1]);
      return (Array.isArray(raw) ? raw : []).map((r) => parse<unknown>(r)).filter(isFreed);
    },
    async free(id, f) {
      const rec: CupFreed = { address: f.address.toLowerCase(), team: f.team, member: f.member, at: f.at };
      return Number(await call(['EVAL', FREE_SCRIPT, 2, key(`team:${id}`), key(`freed:${id}`), rec.address, rec.team, JSON.stringify(rec)])) === 1;
    },
    async dates(id) {
      return parse<CupDates>(await call(['GET', key(`dates:${id}`)]));
    },
    async putDates(id, dates) {
      await call(['SET', key(`dates:${id}`), JSON.stringify(dates)]);
    },
    async started(id, at) {
      return parse<CupStart>(await call(['GET', key(`start:${id}:${at}`)]));
    },
    async putStarted(id, at, s) {
      await call(['SET', key(`start:${id}:${at}`), JSON.stringify(s), 'NX']);
    },
    async view<T>(id: string) {
      return parse<T>(await call(['GET', key(`view:${id}`)]));
    },
    async putView(id, view) {
      await call(['SET', key(`view:${id}`), JSON.stringify(view)]);
    },
    async farmDays(id, days) {
      if (!days.length) return [];
      const raw = await call(['MGET', ...days.map((d) => key(`farm:${id}:${d}`))]);
      return days.map((d, i) => {
        const v = parse<CupFarmDay>(Array.isArray(raw) ? raw[i] : null);
        return v && v.day === d ? v : null;
      });
    },
    async putFarmDay(id, day) {
      await call(['SET', key(`farm:${id}:${day.day}`), JSON.stringify(day)]);
      await call(['DEL', key(`fc:${id}:${day.day}`)]);
    },
    async farmCounts(id, day) {
      return parse<Record<string, number>>(await call(['GET', key(`fc:${id}:${day}`)])) ?? {};
    },
    async putFarmCounts(id, day, counts) {
      await call(['SET', key(`fc:${id}:${day}`), JSON.stringify(counts), 'PX', 3 * 86_400_000]);
    },
    async keptDays<T>(id: string, days: readonly string[]) {
      if (!days.length) return [];
      const raw = await call(['MGET', ...days.map((d) => key(`day:${id}:${d}`))]);
      return days.map((_, i) => parse<T>(Array.isArray(raw) ? raw[i] : null));
    },
    async keepDay(id, day, standing) {
      return (await call(['SET', key(`day:${id}:${day}`), JSON.stringify(standing), 'NX'])) === 'OK';
    },
    async disqualified(id) {
      const out: Record<string, Disqualification> = {};
      for (const [a, raw] of pairsOf(await call(['HGETALL', key(`dq:${id}`)]))) {
        const d = parse<unknown>(raw);
        if (ADDRESS.test(a) && isDq(d)) out[a] = d;
      }
      return out;
    },
    async disqualify(id, address, d) {
      await call(['HSET', key(`dq:${id}`), address.toLowerCase(), JSON.stringify(d)]);
    },
    async reinstate(id, address) {
      return Number(await call(['HDEL', key(`dq:${id}`), address.toLowerCase()])) > 0;
    },
    async linkReviews(id) {
      const out: Record<string, LinkReview> = {};
      for (const [k, raw] of pairsOf(await call(['HGETALL', key(`link:${id}`)]))) {
        const r = parse<unknown>(raw);
        if (LINK_KEY.test(k) && isReview(r)) out[k] = { verdict: r.verdict, at: r.at };
      }
      return out;
    },
    async reviewLink(id, k, review) {
      await call(['HSET', key(`link:${id}`), k.toLowerCase(), JSON.stringify(review)]);
    },
    async seenLinks(id) {
      const out: Record<string, SeenLink> = {};
      for (const [k, raw] of pairsOf(await call(['HGETALL', key(`seen:${id}`)]))) {
        const r = parse<unknown>(raw);
        if (LINK_KEY.test(k) && isSeen(r)) out[k] = { day: r.day, usd: r.usd, fills: r.fills, share: r.share, at: r.at };
      }
      return out;
    },
    async seeLinks(id, links) {
      for (const [k, l] of Object.entries(links)) if (LINK_KEY.test(k.toLowerCase())) await call(['HSETNX', key(`seen:${id}`), k.toLowerCase(), JSON.stringify(l)]);
    },
    async claims(id) {
      return pairsOf(await call(['HGETALL', key(`claim:${id}`)]))
        .map(([a, raw]) => ({ address: a, at: parse<{ at: number }>(raw)?.at ?? Number.NaN }))
        .filter((c) => ADDRESS.test(c.address) && Number.isFinite(c.at))
        .sort((a, b) => a.at - b.at);
    },
    async claim(id, c) {
      return Number(await call(['HSETNX', key(`claim:${id}`), c.address.toLowerCase(), JSON.stringify({ at: c.at })])) === 1;
    },
    async paid(id) {
      return pairsOf(await call(['HGETALL', key(`paid:${id}`)]))
        .map(([, raw]) => parse<unknown>(raw))
        .filter(isPayout)
        .sort((a, b) => b.at - a.at);
    },
    async pay(id, p) {
      const got = await call(['EVAL', PAY_SCRIPT, 2, key(`paid:${id}`), key(`prize:${id}`), p.tx, prizeKeyOf(p), JSON.stringify(p)]);
      if (got === 'ok' || got === 'tx' || got === 'prize') return got;
      throw new Error('cup: the payout did not answer');
    },
    async unpay(id, tx) {
      const p = parse<unknown>(await call(['HGET', key(`paid:${id}`), tx]));
      return Number(await call(['EVAL', UNPAY_SCRIPT, 2, key(`paid:${id}`), key(`prize:${id}`), tx, isPayout(p) ? prizeKeyOf(p) : ''])) > 0;
    },
    async final<T>(id: string) {
      return parse<T>(await call(['GET', key(`final:${id}`)]));
    },
    async putFinal(id, table) {
      return (await call(['SET', key(`final:${id}`), JSON.stringify(table), 'NX'])) === 'OK';
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, randomBytes(8).toString('hex')])) === 1;
    },
    async turn(name, ms) {
      return (await call(['SET', key(`turn:${name}`), '1', 'NX', 'PX', ms])) === 'OK';
    },
    async lock(name, ms) {
      const token = randomBytes(8).toString('hex');
      return (await call(['SET', key(`lock:${name}`), token, 'NX', 'PX', ms])) === 'OK' ? token : null;
    },
    async unlock(name, token) {
      await call(['EVAL', UNLOCK_SCRIPT, 1, key(`lock:${name}`), token]);
    },
  };
}

/** The same in memory: the tests', and the fixtures'. */
export function memoryCupStore(clock: () => number = Date.now): CupStore {
  const holds = new Map<string, Map<string, string>>();
  const leavers = new Map<string, Map<string, CupLeft>>();
  const freedList = new Map<string, CupFreed[]>();
  const starts = new Map<string, CupStart>();
  const moved = new Map<string, CupDates>();
  const views = new Map<string, string>();
  const farm = new Map<string, CupFarmDay>();
  const counts = new Map<string, Record<string, number>>();
  const daysKept = new Map<string, string>();
  const prizes = new Map<string, Map<string, string>>();
  const dq = new Map<string, Map<string, Disqualification>>();
  const reviews = new Map<string, Map<string, LinkReview>>();
  const seen = new Map<string, Map<string, SeenLink>>();
  const claims = new Map<string, Map<string, CupClaim>>();
  const paid = new Map<string, Map<string, CupPayout>>();
  const finals = new Map<string, string>();
  const hits = new Map<string, number[]>();
  const turns = new Map<string, number>();
  const locks = new Map<string, { token: string; until: number }>();
  const of = <T>(m: Map<string, Map<string, T>>, id: string) => m.get(id) ?? m.set(id, new Map()).get(id)!;
  return {
    async holdTeam(id, wallet, team) {
      const m = of(holds, id);
      const fresh = !m.has(wallet.toLowerCase());
      if (fresh) m.set(wallet.toLowerCase(), team);
      return { team: m.get(wallet.toLowerCase())!, fresh };
    },
    async teamOf(id, wallet) {
      return of(holds, id).get(wallet.toLowerCase()) ?? null;
    },
    async dropTeam(id, wallet, team) {
      if (of(holds, id).get(wallet.toLowerCase()) === team) of(holds, id).delete(wallet.toLowerCase());
    },
    async left(id) {
      return Object.fromEntries(of(leavers, id));
    },
    async putLeft(id, wallet, l) {
      of(leavers, id).set(wallet.toLowerCase(), { ...l });
    },
    async freed(id) {
      return [...(freedList.get(id) ?? [])];
    },
    async free(id, f) {
      const wallet = f.address.toLowerCase();
      const dropped = of(holds, id).get(wallet) === f.team;
      if (dropped) of(holds, id).delete(wallet);
      freedList.set(id, [...(freedList.get(id) ?? []), { address: wallet, team: f.team, member: f.member, at: f.at }]);
      return dropped;
    },
    async dates(id) {
      return moved.get(id) ?? null;
    },
    async putDates(id, dates) {
      moved.set(id, { ...dates });
    },
    async started(id, at) {
      return starts.get(`${id}:${at}`) ?? null;
    },
    async putStarted(id, at, s) {
      if (!starts.has(`${id}:${at}`)) starts.set(`${id}:${at}`, s);
    },
    async view<T>(id: string) {
      const raw = views.get(id);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    async putView(id, view) {
      views.set(id, JSON.stringify(view));
    },
    async farmDays(id, days) {
      return days.map((d) => farm.get(`${id}:${d}`) ?? null);
    },
    async putFarmDay(id, day) {
      farm.set(`${id}:${day.day}`, day);
      counts.delete(`${id}:${day.day}`);
    },
    async farmCounts(id, day) {
      return counts.get(`${id}:${day}`) ?? {};
    },
    async putFarmCounts(id, day, c) {
      counts.set(`${id}:${day}`, { ...c });
    },
    async keptDays<T>(id: string, days: readonly string[]) {
      return days.map((d) => {
        const raw = daysKept.get(`${id}:${d}`);
        return raw ? (JSON.parse(raw) as T) : null;
      });
    },
    async keepDay(id, day, standing) {
      if (daysKept.has(`${id}:${day}`)) return false;
      daysKept.set(`${id}:${day}`, JSON.stringify(standing));
      return true;
    },
    async disqualified(id) {
      return Object.fromEntries(of(dq, id));
    },
    async disqualify(id, address, d) {
      of(dq, id).set(address.toLowerCase(), d);
    },
    async reinstate(id, address) {
      return of(dq, id).delete(address.toLowerCase());
    },
    async linkReviews(id) {
      return Object.fromEntries(of(reviews, id));
    },
    async reviewLink(id, k, review) {
      of(reviews, id).set(k.toLowerCase(), { ...review });
    },
    async seenLinks(id) {
      return Object.fromEntries(of(seen, id));
    },
    async seeLinks(id, links) {
      for (const [k, l] of Object.entries(links)) if (!of(seen, id).has(k.toLowerCase())) of(seen, id).set(k.toLowerCase(), { ...l });
    },
    async claims(id) {
      return [...of(claims, id).values()].sort((a, b) => a.at - b.at);
    },
    async claim(id, c) {
      const m = of(claims, id);
      if (m.has(c.address.toLowerCase())) return false;
      m.set(c.address.toLowerCase(), { address: c.address.toLowerCase(), at: c.at });
      return true;
    },
    async paid(id) {
      return [...of(paid, id).values()].sort((a, b) => b.at - a.at);
    },
    async pay(id, p) {
      const m = of(paid, id);
      const done = of(prizes, id);
      if (done.has(prizeKeyOf(p))) return 'prize';
      if (m.has(p.tx)) return 'tx';
      m.set(p.tx, p);
      done.set(prizeKeyOf(p), p.tx);
      return 'ok';
    },
    async unpay(id, tx) {
      const p = of(paid, id).get(tx);
      if (!p) return false;
      of(paid, id).delete(tx);
      if (of(prizes, id).get(prizeKeyOf(p)) === tx) of(prizes, id).delete(prizeKeyOf(p));
      return true;
    },
    async final<T>(id: string) {
      const raw = finals.get(id);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    async putFinal(id, table) {
      if (finals.has(id)) return false;
      finals.set(id, JSON.stringify(table));
      return true;
    },
    async hit(name, limit, windowMs, now) {
      const kept = (hits.get(name) ?? []).filter((t) => t > now - windowMs);
      if (kept.length >= limit) {
        hits.set(name, kept);
        return false;
      }
      hits.set(name, [...kept, now]);
      return true;
    },
    async turn(name, ms) {
      const now = clock();
      if ((turns.get(name) ?? 0) > now) return false;
      turns.set(name, now + ms);
      return true;
    },
    async lock(name, ms) {
      const now = clock();
      const held = locks.get(name);
      if (held && held.until > now) return null;
      const token = randomBytes(8).toString('hex');
      locks.set(name, { token, until: now + ms });
      return token;
    },
    async unlock(name, token) {
      if (locks.get(name)?.token === token) locks.delete(name);
    },
  };
}

const redisOf = (env: Env): RedisCall | null => {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token);
  } catch {
    return null;
  }
};

/** One fixtures store for the whole process: the desk and the pages read the same one. */
const FIXTURES = Symbol.for('rxn-cup-fixtures');
export function fixtureCupStore(): CupStore {
  const held = globalThis as unknown as Record<symbol, CupStore | undefined>;
  return (held[FIXTURES] ??= memoryCupStore());
}

/** The cup's store here: the fixtures' off a deployment when asked for, else the project's Redis, else none. */
export function cupStoreOf(env: Env = process.env, fixtures = false): CupStore | null {
  if (fixtures && !deployed(env)) return fixtureCupStore();
  const redis = redisOf(env);
  return redis ? redisCupStore(redis, env.VERCEL_ENV === 'production' ? CUP_PREFIX : `${CUP_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`) : null;
}
