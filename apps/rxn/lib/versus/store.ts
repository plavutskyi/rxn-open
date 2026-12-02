/**
 * Where Versus keeps its weeks: each week's entrants and their paper fills in the project's Upstash Redis under
 * `rxn:versus:` (a preview's and a person's machine's apart), for sixty days after the week ends.
 *
 * - `w:<week>:e:<id>` — one entrant: its id, when it joined, a hash of its key, and its wallet only when the person shows
 *   it; a wallet not shown is kept only as a salted hash (`w:<week>:wallet`), so one wallet is one entrant a week without
 *   its address being kept at all.
 * - `w:<week>:wallet` — a wallet's hash to its entrant: the first join of a wallet in a week stands. The wallet and its
 *   entrant are written by one script (`JOIN_SCRIPT`): a wallet is never taken without its entrant.
 * - `w:<week>:f:<id>` — one entrant's fills, written whole under its lock (`lock`), so two orders of one entrant never
 *   cross; an order reads and writes its own entrant's keys and nobody else's.
 * - `w:<week>:n`, `w:<week>:moved` — the week's count of writes, and each entrant by the count at its last join or write:
 *   a board asks only for the entrants that moved since the count it last read (`changed`), and reads those in pages
 *   (`records`), never the week whole.
 * - `w:<week>:pick` — the best and worst trade's replay, by the trade's one name.
 * - `w:<week>:close`, `w:<week>:claims`, `w:<week>:paid` — a week's prize: the table it was decided at, kept
 *   once (the first kept stands); each winner's claim by its entrant; each payout written down by its transfer's hash.
 *   These are the books, kept `PRIZE_KEEP_DAYS` after the week's end, not sixty days.
 *
 * `memoryVersusStore` is the tests' and, on a person's machine without Redis, the page's (`RXN_VERSUS_STORE=memory`,
 * refused on production). Server only. Relative imports only: `node --test` imports this module directly.
 */

import { HIT_SCRIPT, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { projectRedisOf } from '../redis/quiet.ts';
import type { VersusFill } from '../../engine/versus.ts';
import { parseAge, parseClaim, parseClose, parsePaid, type AgeRead, type PrizeClaim, type PrizeClose, type PrizePaid } from './prize.ts';

export const VERSUS_PREFIX = 'rxn:versus:';
/** A week is kept this long after it ends. */
export const KEEP_DAYS = 60;

export type Entrant = Readonly<{
  v: 1;
  id: string;
  joinedAt: number;
  /** sha256 of its key, hex: the key itself is only the browser's. */
  keyHash: string;
  /** Joined with a wallet's signature: one wallet, one entrant a week. */
  signed: boolean;
  /** The wallet, lower-case — only when the person chose to show it; otherwise null. */
  wallet: string | null;
  /** In a week with a prize: how old its wallet is on Hyperliquid, as its join read it. Never the address. */
  age?: AgeRead;
}>;

/** The week's best or worst trade, by its one name (`tradeKeyOf`), and the id of its replay — or null when none was made. */
export type Pick = Readonly<{ key: string; replay: string | null }>;

/** An entrant that moved — joined, or wrote — and the week's count at its last move. */
export type Moved = Readonly<{ id: string; seq: number }>;

/** What the store holds of one entrant: the entrant (null when it is gone) and its fills. */
export type EntrantRecord = Readonly<{ id: string; entrant: Entrant | null; fills: readonly VersusFill[] }>;

export interface VersusStore {
  /** A new entrant; `walletHash` — a wallet's, which only one entrant a week may have: false when it already has one. */
  join(week: string, entrant: Entrant, walletHash: string | null, keepUntil: number): Promise<boolean>;
  /** The entrant a wallet's hash joined as this week, or null. */
  byWallet(week: string, walletHash: string): Promise<string | null>;
  entrant(week: string, id: string): Promise<Entrant | null>;
  /** An entrant written again — a wallet's new key, its wallet shown or not. */
  update(week: string, entrant: Entrant, keepUntil: number): Promise<void>;
  fills(week: string, id: string): Promise<VersusFill[]>;
  /** One entrant's fills written whole: under its lock only. */
  setFills(week: string, id: string, fills: readonly VersusFill[], keepUntil: number): Promise<void>;
  /** Every entrant that joined or wrote after the week's count `after`, the earliest first: 0 — everyone. */
  changed(week: string, after: number): Promise<Moved[]>;
  /** These entrants as the store holds them now, in pages of `READ_PAGE`. */
  records(week: string, ids: readonly string[]): Promise<EntrantRecord[]>;
  /** The entrant's lock for `ms`: a token, or null while another order holds it. */
  lock(week: string, id: string, ms: number): Promise<string | null>;
  unlock(week: string, id: string, token: string): Promise<void>;
  picks(week: string): Promise<Readonly<{ best?: Pick; worst?: Pick }>>;
  setPick(week: string, kind: 'best' | 'worst', pick: Pick, keepUntil: number): Promise<void>;
  /** Whether a caller may make one more request of this kind now (`limit` in `windowMs`) — and, when so, counts it. */
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** The table a week's prize was decided at, or null: not kept yet. */
  close(week: string): Promise<PrizeClose | null>;
  /** Keeps it once: the first kept stands, and that one is the answer. */
  keepClose(week: string, close: PrizeClose, keepUntil: number): Promise<PrizeClose>;
  /** Every claim of a week's prize. */
  claims(week: string): Promise<PrizeClaim[]>;
  /** An entrant's claim, written again whenever it claims again. */
  setClaim(week: string, claim: PrizeClaim, keepUntil: number): Promise<void>;
  /** Every payout of a week's prize written down. */
  paid(week: string): Promise<PrizePaid[]>;
  /** A payout written down by its transfer's hash: false — that transfer is written already. */
  pay(week: string, paid: PrizePaid, keepUntil: number): Promise<boolean>;
  /** A payout written by mistake, taken back. */
  unpay(week: string, tx: string): Promise<void>;
}

/** Entrants read in one request: fifty keys, its answer about half a megabyte at most with every fill a week allows. */
export const READ_PAGE = 25;
/** Requests of one read at once. */
const READ_AT_ONCE = 4;
/** Entrants named in one answer of `changed`. */
const CHANGED_PAGE = 1_000;

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const ID = /^[A-Za-z0-9_-]{16}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** An entrant as the store holds it, checked; anything else is none. */
export function parseEntrant(raw: unknown): Entrant | null {
  let r: unknown = raw;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const o = r as Record<string, unknown>;
  if (o.v !== 1 || typeof o.id !== 'string' || !ID.test(o.id) || !isNum(o.joinedAt) || typeof o.keyHash !== 'string' || !/^[0-9a-f]{64}$/.test(o.keyHash) || typeof o.signed !== 'boolean') return null;
  if (o.wallet !== null && (typeof o.wallet !== 'string' || !ADDRESS.test(o.wallet) || !o.signed)) return null;
  const age = o.age === undefined ? undefined : parseAge(o.age);
  if (age === null || (age && !o.signed)) return null;
  return { v: 1, id: o.id, joinedAt: o.joinedAt, keyHash: o.keyHash, signed: o.signed, wallet: o.wallet as string | null, ...(age ? { age } : {}) };
}

/** A fill as the store writes it: `[at, coin, side, size, price, fee]`, «b» a buy and «s» a sale — a third of the words. */
const packFill = (f: VersusFill) => [f.at, f.coin, f.side === 'buy' ? 'b' : 's', f.size, f.price, f.fee] as const;
/** A list of fills as the store writes it. */
export const packFills = (fills: readonly VersusFill[]): string => JSON.stringify(fills.map(packFill));

/** A list of fills as the store holds it — packed, or written out — checked fill by fill; a list with anything else in it is none. */
export function parseFills(raw: unknown): VersusFill[] | null {
  let r: unknown = raw;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(r)) return null;
  const out: VersusFill[] = [];
  for (const f of r) {
    const o: Record<string, unknown> | null = Array.isArray(f) ? (f.length === 6 ? { at: f[0], coin: f[1], side: f[2] === 'b' ? 'buy' : f[2] === 's' ? 'sell' : null, size: f[3], price: f[4], fee: f[5] } : null) : (f as Record<string, unknown>);
    if (!o || typeof o !== 'object' || !isNum(o.at) || typeof o.coin !== 'string' || (o.side !== 'buy' && o.side !== 'sell') || !isNum(o.size) || !(o.size > 0) || !isNum(o.price) || !(o.price > 0) || !isNum(o.fee)) return null;
    out.push({ at: o.at, coin: o.coin, side: o.side, size: o.size, price: o.price, fee: o.fee });
  }
  return out;
}

function parsePick(raw: unknown): Pick | null {
  try {
    const o = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown> | null;
    if (!o || typeof o.key !== 'string' || (o.replay !== null && (typeof o.replay !== 'string' || !ID.test(o.replay)))) return null;
    return { key: o.key, replay: o.replay as string | null };
  } catch {
    return null;
  }
}

/** Redis's HGETALL answer — a flat list of field, value — as pairs. */
function pairsOf(raw: unknown): [string, unknown][] {
  if (!Array.isArray(raw)) return [];
  const out: [string, unknown][] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) out.push([String(raw[i]), raw[i + 1]]);
  return out;
}

/** `items` in pages of `size`, `atOnce` pages at a time, in their order. */
async function paged<T, R>(items: readonly T[], size: number, atOnce: number, read: (page: readonly T[]) => Promise<R[]>): Promise<R[]> {
  const pages: (readonly T[])[] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  const out: R[][] = new Array(pages.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(atOnce, pages.length) }, async () => {
      while (next < pages.length) {
        const i = next++;
        out[i] = await read(pages[i]!);
      }
    }),
  );
  return out.flat();
}

/**
 * A new entrant in one step: its wallet's hash when it has one — none when the wallet already has an entrant this week —
 * then the entrant, and its move counted. KEYS: the week's wallets, the entrant, the week's count, the week's moves.
 * ARGV: the wallet's hash ('' — none), the id, the entrant, when it all expires (seconds).
 */
export const JOIN_SCRIPT = `-- rxn:versus:join
if ARGV[1] ~= '' then
  if redis.call('HSETNX', KEYS[1], ARGV[1], ARGV[2]) == 0 then return 0 end
  redis.call('EXPIREAT', KEYS[1], ARGV[4])
end
redis.call('SET', KEYS[2], ARGV[3])
redis.call('EXPIREAT', KEYS[2], ARGV[4])
local n = redis.call('INCR', KEYS[3])
redis.call('EXPIREAT', KEYS[3], ARGV[4])
redis.call('ZADD', KEYS[4], n, ARGV[2])
redis.call('EXPIREAT', KEYS[4], ARGV[4])
return 1`;

/**
 * One entrant's key written, and its move counted, in one step. KEYS: the key, the week's count, the week's moves. ARGV:
 * the value, the id, when it all expires (seconds).
 */
export const WRITE_SCRIPT = `-- rxn:versus:write
redis.call('SET', KEYS[1], ARGV[1])
redis.call('EXPIREAT', KEYS[1], ARGV[3])
local n = redis.call('INCR', KEYS[2])
redis.call('EXPIREAT', KEYS[2], ARGV[3])
redis.call('ZADD', KEYS[3], n, ARGV[2])
redis.call('EXPIREAT', KEYS[3], ARGV[3])
return n`;

export function redisVersusStore(call: RedisCall, prefix = VERSUS_PREFIX): VersusStore {
  const key = (name: string) => `${prefix}${name}`;
  const rand = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  const seconds = (until: number) => Math.ceil(until / 1_000);
  const write = (week: string, name: string, id: string, value: string, until: number) => call(['EVAL', WRITE_SCRIPT, 3, key(name), key(`w:${week}:n`), key(`w:${week}:moved`), value, id, seconds(until)]);
  return {
    async join(week, entrant, walletHash, keepUntil) {
      const won = await call(['EVAL', JOIN_SCRIPT, 4, key(`w:${week}:wallet`), key(`w:${week}:e:${entrant.id}`), key(`w:${week}:n`), key(`w:${week}:moved`), walletHash ?? '', entrant.id, JSON.stringify(entrant), seconds(keepUntil)]);
      return Number(won) === 1;
    },
    async byWallet(week, walletHash) {
      const id = await call(['HGET', key(`w:${week}:wallet`), walletHash]);
      return typeof id === 'string' && ID.test(id) ? id : null;
    },
    async entrant(week, id) {
      return parseEntrant(await call(['GET', key(`w:${week}:e:${id}`)]));
    },
    async update(week, entrant, keepUntil) {
      await write(week, `w:${week}:e:${entrant.id}`, entrant.id, JSON.stringify(entrant), keepUntil);
    },
    async fills(week, id) {
      return parseFills(await call(['GET', key(`w:${week}:f:${id}`)])) ?? [];
    },
    async setFills(week, id, fills, keepUntil) {
      await write(week, `w:${week}:f:${id}`, id, packFills(fills), keepUntil);
    },
    async changed(week, after) {
      const out: Moved[] = [];
      for (let from = after; ; ) {
        const raw = await call(['ZRANGEBYSCORE', key(`w:${week}:moved`), `(${from}`, '+inf', 'WITHSCORES', 'LIMIT', 0, CHANGED_PAGE]);
        const page = pairsOf(raw).map(([id, seq]) => ({ id, seq: Number(seq) })).filter((m) => ID.test(m.id) && Number.isFinite(m.seq));
        out.push(...page);
        if (page.length < CHANGED_PAGE) return out;
        from = page.at(-1)!.seq;
      }
    },
    async records(week, ids) {
      return paged(ids, READ_PAGE, READ_AT_ONCE, async (page) => {
        const raw = await call(['MGET', ...page.flatMap((id) => [key(`w:${week}:e:${id}`), key(`w:${week}:f:${id}`)])]);
        const values = Array.isArray(raw) ? raw : [];
        return page.map((id, i) => ({ id, entrant: parseEntrant(values[2 * i] ?? null), fills: parseFills(values[2 * i + 1] ?? null) ?? [] }));
      });
    },
    async lock(week, id, ms) {
      const token = rand();
      return (await call(['SET', key(`lock:${week}:${id}`), token, 'PX', ms, 'NX'])) === 'OK' ? token : null;
    },
    async unlock(week, id, token) {
      if ((await call(['GET', key(`lock:${week}:${id}`)])) === token) await call(['DEL', key(`lock:${week}:${id}`)]);
    },
    async picks(week) {
      const out: { best?: Pick; worst?: Pick } = {};
      const raw = await call(['HMGET', key(`w:${week}:pick`), 'best', 'worst']);
      const [best, worst] = (Array.isArray(raw) ? raw : []).map((v) => (v === null || v === undefined ? null : parsePick(v)));
      if (best) out.best = best;
      if (worst) out.worst = worst;
      return out;
    },
    async setPick(week, kind, pick, keepUntil) {
      await call(['HSET', key(`w:${week}:pick`), kind, JSON.stringify(pick)]);
      await call(['EXPIREAT', key(`w:${week}:pick`), seconds(keepUntil)]);
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, rand()])) === 1;
    },
    async close(week) {
      return parseClose(await call(['GET', key(`w:${week}:close`)]));
    },
    async keepClose(week, close, keepUntil) {
      // The first close kept stands: every server answers with it, whatever it counted itself.
      await call(['SET', key(`w:${week}:close`), JSON.stringify(close), 'NX']);
      await call(['EXPIREAT', key(`w:${week}:close`), seconds(keepUntil)]);
      return parseClose(await call(['GET', key(`w:${week}:close`)])) ?? close;
    },
    async claims(week) {
      return pairsOf(await call(['HGETALL', key(`w:${week}:claims`)]))
        .map(([, v]) => parseClaim(v))
        .filter((c): c is PrizeClaim => c !== null);
    },
    async setClaim(week, claim, keepUntil) {
      await call(['HSET', key(`w:${week}:claims`), claim.id, JSON.stringify(claim)]);
      await call(['EXPIREAT', key(`w:${week}:claims`), seconds(keepUntil)]);
    },
    async paid(week) {
      return pairsOf(await call(['HGETALL', key(`w:${week}:paid`)]))
        .map(([, v]) => parsePaid(v))
        .filter((p): p is PrizePaid => p !== null);
    },
    async pay(week, paid, keepUntil) {
      const won = Number(await call(['HSETNX', key(`w:${week}:paid`), paid.tx, JSON.stringify(paid)])) === 1;
      await call(['EXPIREAT', key(`w:${week}:paid`), seconds(keepUntil)]);
      return won;
    },
    async unpay(week, tx) {
      await call(['HDEL', key(`w:${week}:paid`), tx]);
    },
  };
}

export function memoryVersusStore(): VersusStore {
  type Week = { entrants: Map<string, string>; fills: Map<string, string>; wallets: Map<string, string>; moved: Map<string, number>; n: number; picks: Map<string, string>; close: string | null; claims: Map<string, string>; paid: Map<string, string> };
  const weeks = new Map<string, Week>();
  const locks = new Map<string, { token: string; until: number }>();
  const hits = new Map<string, number[]>();
  const of = (week: string): Week => weeks.get(week) ?? weeks.set(week, { entrants: new Map(), fills: new Map(), wallets: new Map(), moved: new Map(), n: 0, picks: new Map(), close: null, claims: new Map(), paid: new Map() }).get(week)!;
  const move = (w: Week, id: string) => {
    w.n += 1;
    w.moved.delete(id);
    w.moved.set(id, w.n);
  };
  return {
    async join(week, entrant, walletHash) {
      const w = of(week);
      if (walletHash) {
        if (w.wallets.has(walletHash)) return false;
        w.wallets.set(walletHash, entrant.id);
      }
      w.entrants.set(entrant.id, JSON.stringify(entrant));
      move(w, entrant.id);
      return true;
    },
    async byWallet(week, walletHash) {
      return of(week).wallets.get(walletHash) ?? null;
    },
    async entrant(week, id) {
      return parseEntrant(of(week).entrants.get(id) ?? null);
    },
    async update(week, entrant) {
      const w = of(week);
      w.entrants.set(entrant.id, JSON.stringify(entrant));
      move(w, entrant.id);
    },
    async fills(week, id) {
      return parseFills(of(week).fills.get(id) ?? null) ?? [];
    },
    async setFills(week, id, list) {
      const w = of(week);
      w.fills.set(id, packFills(list));
      move(w, id);
    },
    async changed(week, after) {
      return [...of(week).moved.entries()].filter(([, seq]) => seq > after).map(([id, seq]) => ({ id, seq }));
    },
    async records(week, ids) {
      const w = of(week);
      return ids.map((id) => ({ id, entrant: parseEntrant(w.entrants.get(id) ?? null), fills: parseFills(w.fills.get(id) ?? null) ?? [] }));
    },
    async lock(week, id, ms) {
      const name = `${week}:${id}`;
      const held = locks.get(name);
      const now = Date.now();
      if (held && held.until > now) return null;
      const token = Math.random().toString(36).slice(2);
      locks.set(name, { token, until: now + ms });
      return token;
    },
    async unlock(week, id, token) {
      const name = `${week}:${id}`;
      if (locks.get(name)?.token === token) locks.delete(name);
    },
    async picks(week) {
      const out: { best?: Pick; worst?: Pick } = {};
      for (const [kind, v] of of(week).picks) {
        const pick = parsePick(v);
        if (pick && (kind === 'best' || kind === 'worst')) out[kind] = pick;
      }
      return out;
    },
    async setPick(week, kind, pick) {
      of(week).picks.set(kind, JSON.stringify(pick));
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
    async close(week) {
      return parseClose(of(week).close);
    },
    async keepClose(week, close) {
      const w = of(week);
      w.close ??= JSON.stringify(close);
      return parseClose(w.close) ?? close;
    },
    async claims(week) {
      return [...of(week).claims.values()].map(parseClaim).filter((c): c is PrizeClaim => c !== null);
    },
    async setClaim(week, claim) {
      of(week).claims.set(claim.id, JSON.stringify(claim));
    },
    async paid(week) {
      return [...of(week).paid.values()].map(parsePaid).filter((p): p is PrizePaid => p !== null);
    },
    async pay(week, paid) {
      const w = of(week);
      if (w.paid.has(paid.tx)) return false;
      w.paid.set(paid.tx, JSON.stringify(paid));
      return true;
    },
    async unpay(week, tx) {
      of(week).paid.delete(tx);
    },
  };
}

type Env = Readonly<Record<string, string | undefined>>;

let memory: VersusStore | null = null;

/**
 * Versus's store: the project's Redis, or none. `RXN_VERSUS_STORE=memory` only off production (a person's machine);
 * `off` keeps Versus closed to new entrants on a deployment that has Redis. A preview keeps its own keys apart.
 */
export function versusStoreOf(env: Env = process.env): VersusStore | null {
  const choice = env.RXN_VERSUS_STORE?.trim();
  if (choice === 'off') return null;
  if (choice === 'memory') return env.VERCEL_ENV === 'production' ? null : (memory ??= memoryVersusStore());
  // The project's one Redis with its fuse (`lib/redis/quiet.ts`): a Redis that is down fails at once, quietly.
  const call = projectRedisOf(env, fetch, 3_000);
  if (!call) return null;
  const where = env.VERCEL_ENV === 'production' ? null : env.VERCEL_ENV?.trim() || 'local';
  return redisVersusStore(call, where ? `${VERSUS_PREFIX}${where}:` : VERSUS_PREFIX);
}
