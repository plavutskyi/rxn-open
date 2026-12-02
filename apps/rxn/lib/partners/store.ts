/**
 * Where the partner programme keeps its log: the claims of codes, the signed joins, a count of clicks,
 * each partner's figures as the last weekly statement left them, the statements themselves and the operator's record of
 * each payout. On rxn.gg it is the project's Upstash Redis (`rxn-store`) under `rxn:partners:` — `redisPartnerStore`;
 * without one `partnerStoreOf` is null: `/r/<code>` still opens the site, `/api/partners` says the programme is not open,
 * and rxn.gg/partners says so in words.
 *
 * What any store must give is `PartnerStore`; `memoryPartnerStore` is that in memory — the tests' store, and with
 * `RXN_PARTNERS_STORE=fixtures` made-up partners to look at the page on this machine (refused on production, as the
 * admin's fixtures are).
 *
 * The store keeps no secret and no request's address: wallets are public, a click is a number, a caller's address is
 * hashed before it is counted (`http.ts`).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import { HIT_SCRIPT, UNLOCK_SCRIPT, upstashTransport, type RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import { parseDecision, parseStatement, statsOf, type Statement } from './books.ts';
import { cabinetsOf, parseCabinet, type Cabinet } from './cabinet.ts';
import { isSource, SOURCES, type Source } from './code.ts';
import { parseDeskIndex, type DeskIndex } from './desk.ts';
import type { Join, Partner } from './graph.ts';
import { FIXTURE_CLICKS, FIXTURE_CODE, FIXTURE_PARTNERS, fixtureBooks } from './fixtures.ts';
import type { Payout } from './ledger.ts';
import type { HoldDecision } from './rules.ts';

/** A partner's figures as the weekly statement left them: counts and micro-USDC, no trader's address. */
export type PartnerStats = Readonly<{
  /** The last day the statement covers, `YYYY-MM-DD`. */
  through: string;
  traders: number;
  volumeMicro: number;
  feesMicro: number;
  earnedMicro: number;
  paidMicro: number;
}>;

export type ClaimResult = 'ok' | 'taken' | 'has-code';

/** A partner's «Claim»: asked to be paid what they were owed then; it stands until a payout after it. */
export type PayAsk = Readonly<{ at: number; micro: number }>;

/** A count for each place a link was. */
export type BySource = Readonly<Record<Source, number>>;

/**
 * Clicks and joins of a link to date, and of them those counted by the place — the places are counted for
 * newer joins only, so they may add up to less than the whole: the rest came before.
 */
export type Counts = Readonly<{ clicks: number; joins: number; sources?: Readonly<{ clicks: BySource; joins: BySource }> }>;

const noneBySource = (): Record<Source, number> => Object.fromEntries(SOURCES.map((k) => [k, 0])) as Record<Source, number>;

/** The codes one wallet may say it came by: the graph takes the first, a few more are kept for its thirty days; no more. */
export const JOINS_PER_WALLET = 8;

export interface PartnerStore {
  /** The partner behind a code, or null. */
  byCode(code: string): Promise<Partner | null>;
  /** The code a wallet holds, or null. */
  byAddress(address: string): Promise<Partner | null>;
  /** A claim, all at once: `taken` — the code is another wallet's; `has-code` — this wallet holds another. */
  claim(partner: Partner): Promise<ClaimResult>;
  /**
   * A signed join, kept as it came (the log `graph.ts` resolves). The same wallet and code twice is kept once, and a
   * wallet's joins past `JOINS_PER_WALLET` are not kept.
   */
  join(join: Join): Promise<void>;
  /** One click on a code's link on a day, from the place its channel says. */
  click(code: string, day: string, source?: Source): Promise<void>;
  /** Clicks on a code's link to date, and wallets that joined by it — in all and by place. */
  counts(code: string): Promise<Counts>;
  /** The figures the last statement wrote for a partner. */
  stats(address: string): Promise<PartnerStats | null>;
  /** The partner's cabinet from every statement kept: no trader's full address. */
  cabinet(address: string): Promise<Cabinet | null>;
  /** Whether a caller may make one more request of this kind now (`limit` in `windowMs`). */
  hit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  /** The whole log, for the weekly statement. */
  log(): Promise<Readonly<{ partners: readonly Partner[]; joins: readonly Join[] }>>;
  /** Every claim of a code. */
  claims(): Promise<readonly Partner[]>;
  /** The joins from the `from`-th, at most `count` — the log a page at a time. */
  joinsFrom(from: number, count: number): Promise<readonly Join[]>;
  /** How many codes are claimed and joins kept. */
  sizes(): Promise<Readonly<{ partners: number; joins: number }>>;
  /** Every statement kept, one a week. */
  statements(): Promise<readonly Statement[]>;
  /** One week's statement whole, or null — one read, whatever the other weeks (the rewards' shadow step). */
  statement(label: string): Promise<Statement | null>;
  /**
   * Statements made by the weekly job, each kept under its week (again replaces); the latest week's figures go to the
   * partners' pages, and every partner's cabinet is made again from all the weeks kept.
   */
  keep(statements: readonly Statement[]): Promise<void>;
  /** Every payout the operator wrote down. */
  payouts(): Promise<readonly Payout[]>;
  /** A payout written down once per transaction: false when that transaction is already written. */
  pay(payout: Payout): Promise<boolean>;
  /** A payout written down by mistake, taken back: false when there is none of that transaction. */
  unpay(tx: string): Promise<boolean>;
  /** A partner asked to be paid now: the latest ask of each partner is kept. */
  askPay(partner: string, ask: PayAsk): Promise<void>;
  /** Every partner's latest ask, by address. */
  payAsks(): Promise<Readonly<Record<string, PayAsk>>>;
  /** The decisions on held payouts written on rxn.gg/admin (the second rules), oldest first: each kept as made, never changed. */
  decisions(): Promise<readonly HoldDecision[]>;
  /** One more decision, at the end. */
  decide(decision: HoldDecision): Promise<void>;
  /** A lock for `ms` at most: its token, or null while another holds it. */
  lock(name: string, ms: number): Promise<string | null>;
  /** The lock let go — only by the token that took it. */
  unlock(name: string, token: string): Promise<void>;
  /** The partner's desk's index of first trades (`desk.ts`), or null before the first read kept one. */
  deskIndex(): Promise<DeskIndex | null>;
  keepDeskIndex(index: DeskIndex): Promise<void>;
}

export function memoryPartnerStore(): PartnerStore & { putStats(address: string, stats: PartnerStats): void } {
  const codes = new Map<string, Partner>();
  const wallets = new Map<string, string>();
  const joins: Join[] = [];
  const clicks = new Map<string, number>();
  const clicksBy = new Map<string, Record<Source, number>>();
  const stats = new Map<string, PartnerStats>();
  const cabinets = new Map<string, Cabinet>();
  const hits = new Map<string, number[]>();
  const weeks = new Map<string, Statement>();
  let deskIndex: DeskIndex | null = null;
  const paid = new Map<string, Payout>();
  const asks = new Map<string, PayAsk>();
  const decided: HoldDecision[] = [];
  const locks = new Map<string, string>();
  return {
    async byCode(code) {
      return codes.get(code) ?? null;
    },
    async byAddress(address) {
      const code = wallets.get(address.toLowerCase());
      return code ? (codes.get(code) ?? null) : null;
    },
    async claim(p) {
      const address = p.address.toLowerCase();
      const held = wallets.get(address);
      if (held === p.code) return 'ok';
      if (codes.has(p.code)) return 'taken';
      if (held) return 'has-code';
      codes.set(p.code, { ...p, address });
      wallets.set(address, p.code);
      return 'ok';
    },
    async join(j) {
      const referee = j.referee.toLowerCase();
      const own = joins.filter((x) => x.referee === referee);
      if (!own.some((x) => x.code === j.code) && own.length < JOINS_PER_WALLET) joins.push({ ...j, referee });
    },
    async click(code, _day, source) {
      clicks.set(code, (clicks.get(code) ?? 0) + 1);
      if (isSource(source)) {
        const by = clicksBy.get(code) ?? noneBySource();
        by[source] += 1;
        clicksBy.set(code, by);
      }
    },
    async counts(code) {
      const mine = joins.filter((j) => j.code === code);
      const joinsBy = noneBySource();
      for (const j of mine) if (isSource(j.source)) joinsBy[j.source] += 1;
      return { clicks: clicks.get(code) ?? 0, joins: mine.length, sources: { clicks: { ...(clicksBy.get(code) ?? noneBySource()) }, joins: joinsBy } };
    },
    async stats(address) {
      return stats.get(address.toLowerCase()) ?? null;
    },
    async cabinet(address) {
      return cabinets.get(address.toLowerCase()) ?? null;
    },
    async hit(key, limit, windowMs, now) {
      const kept = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
      if (kept.length >= limit) {
        hits.set(key, kept);
        return false;
      }
      hits.set(key, [...kept, now]);
      return true;
    },
    async log() {
      return { partners: [...codes.values()], joins: [...joins] };
    },
    async claims() {
      return [...codes.values()];
    },
    async joinsFrom(from, count) {
      return joins.slice(from, from + count);
    },
    async sizes() {
      return { partners: codes.size, joins: joins.length };
    },
    async statements() {
      return [...weeks.values()];
    },
    async statement(label) {
      return weeks.get(label) ?? null;
    },
    async keep(list) {
      for (const st of list) weeks.set(st.week.label, st);
      const latest = [...weeks.keys()].sort().at(-1);
      const fresh = list.find((st) => st.week.label === latest);
      if (fresh) for (const [address, st] of statsOf(fresh)) stats.set(address, st);
      for (const [address, c] of cabinetsOf([...weeks.values()])) cabinets.set(address, c);
    },
    async payouts() {
      return [...paid.values()];
    },
    async pay(p) {
      const tx = p.tx.toLowerCase();
      if (paid.has(tx)) return false;
      paid.set(tx, { partner: p.partner.toLowerCase(), micro: p.micro, at: p.at, tx });
      return true;
    },
    async askPay(partner, ask) {
      asks.set(partner.toLowerCase(), { at: ask.at, micro: ask.micro });
    },
    async payAsks() {
      return Object.fromEntries(asks);
    },
    async unpay(tx) {
      return paid.delete(tx.toLowerCase());
    },
    async decisions() {
      return [...decided];
    },
    async decide(d) {
      decided.push({ ...d, partner: d.partner.toLowerCase() });
    },
    async lock(name) {
      if (locks.has(name)) return null;
      const token = randomBytes(8).toString('hex');
      locks.set(name, token);
      return token;
    },
    async unlock(name, token) {
      if (locks.get(name) === token) locks.delete(name);
    },
    async deskIndex() {
      return deskIndex;
    },
    async keepDeskIndex(index) {
      deskIndex = index;
    },
    putStats(address, s) {
      stats.set(address.toLowerCase(), s);
    },
  };
}

export { FIXTURE_CODE };

let fixtures: PartnerStore | null = null;

/**
 * Made-up figures for `RXN_PARTNERS_STORE=fixtures`: a store in memory that works as a real one — a wallet claims its
 * link with its signature, the operator marks a payout — with six made-up weeks counted by the weekly job's own code
 * (`fixtures.ts`), and shows every partner who signs in the first made-up partner's link counts, figures and cabinet,
 * so the whole cabinet and the admin's table can be seen on this machine.
 */
function fixtureStore(): PartnerStore {
  if (fixtures) return fixtures;
  const store = memoryPartnerStore();
  const now = Date.now();
  const books = fixtureBooks(now);
  const claimedAt = Math.min(...books.bindings.map((b) => b.at)) - 86_400_000;
  for (const p of FIXTURE_PARTNERS) void store.claim({ code: p.code, address: p.address, at: claimedAt });
  /* Clicks on each link by place, and some from before places were counted. */
  for (const p of FIXTURE_PARTNERS) {
    const by = FIXTURE_CLICKS[p.code];
    for (const source of SOURCES) for (let k = 0; k < by[source]; k += 1) void store.click(p.code, '', source);
    for (let k = 0; k < by.before; k += 1) void store.click(p.code, '');
  }
  /* The joins the bindings came from, and a few that brought nobody. */
  for (const b of books.bindings) void store.join({ referee: b.referee, code: b.code, at: b.at, ...(b.source ? { source: b.source } : {}), ...(b.told ? { told: true as const } : {}) });
  for (let k = 0; k < 3; k += 1) void store.join({ referee: `0x0f${k.toString(16).padStart(38, '0')}`, code: FIXTURE_CODE, at: now - k * 7_200_000, source: 'x', told: true });
  void store.keep(books.statements);
  void store.pay({ partner: FIXTURE_PARTNERS[2].address, micro: 24_000_000, at: now - 9 * 86_400_000, tx: `0x${'7c'.repeat(32)}` });
  const shown = FIXTURE_PARTNERS[0];
  fixtures = {
    ...store,
    counts: async () => store.counts(shown.code),
    stats: async () => store.stats(shown.address),
    cabinet: async () => store.cabinet(shown.address),
  };
  return fixtures;
}

type Env = Readonly<Record<string, string | undefined>>;

/** Any deployment — production or a preview — where made-up figures must never show (as the admin's fixtures). */
const production = (env: Env) => env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';

/** Bytes of cabinets written in one request: well under the megabyte an Upstash request may carry. */
const CABINET_BYTES_A_CALL = 512 * 1024;

/** Values read in one request. */
const MGET_CHUNK = 200;

const parse = <T>(raw: unknown): T | null => {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

export const PARTNERS_PREFIX = 'rxn:partners:';

/**
 * The programme in Redis (Upstash over REST on rxn.gg). Every key under `rxn:partners:`:
 *
 *   code:<code> → the claim (JSON) · wallet:<address> → its code · codes → the set of codes
 *   join:<wallet>:<code> → when (once) · joined:<wallet> → how many codes it said · joins → the log of joins (a list)
 *   clicks:<code>, joins:<code> → counts · clicks:<code>:<source>, joins:<code>:<source> → by place
 *   hit:<kind>:<caller> → the sliding window (`HIT_SCRIPT`, as the admin's)
 *   week:<label> → a statement · weeks → the set of weeks · stats:<address> → the latest week's figures
 *   cabinet:<address> → the partner's cabinet from every week (`cabinet.ts`: no trader's full address)
 *   payout:<tx> → a payout · payouts → the set of transactions · pay-asks → each partner's latest «Claim»
 *   desk-index → every wallet's first trade over the settled days, for the partner's desk (`desk.ts`)
 *
 * A claim takes the wallet's key and the code's key each with `SET NX`, so two claims at once cannot both hold one code or
 * one wallet: the second finds it taken and lets go of what it took. Only what a route checked is written.
 */
export function redisPartnerStore(call: RedisCall, prefix = PARTNERS_PREFIX): PartnerStore {
  const key = (name: string) => `${prefix}${name}`;
  const id = () => randomBytes(8).toString('hex');
  const mget = async <T>(keys: readonly string[]): Promise<T[]> => {
    const out: T[] = [];
    for (let i = 0; i < keys.length; i += MGET_CHUNK) {
      const values = await call(['MGET', ...keys.slice(i, i + MGET_CHUNK)]);
      for (const v of Array.isArray(values) ? values : []) {
        const parsed = parse<T>(v);
        if (parsed !== null) out.push(parsed);
      }
    }
    return out;
  };
  const members = async (name: string): Promise<string[]> => {
    const value = await call(['SMEMBERS', key(name)]);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  };
  const store: PartnerStore = {
    async byCode(code) {
      return parse<Partner>(await call(['GET', key(`code:${code}`)]));
    },
    async byAddress(address) {
      const code = await call(['GET', key(`wallet:${address.toLowerCase()}`)]);
      return typeof code === 'string' && code ? store.byCode(code) : null;
    },
    async claim(p) {
      const address = p.address.toLowerCase();
      const walletKey = key(`wallet:${address}`);
      const held = await call(['GET', walletKey]);
      if (held === p.code) return 'ok';
      if (typeof held === 'string' && held) return 'has-code';
      const codeKey = key(`code:${p.code}`);
      if ((await call(['SET', codeKey, JSON.stringify({ code: p.code, address, at: p.at }), 'NX'])) !== 'OK') {
        // Taken — unless by this very wallet, in a claim that stopped half way: then it goes on to the wallet's key.
        if (parse<Partner>(await call(['GET', codeKey]))?.address !== address) return 'taken';
      }
      if ((await call(['SET', walletKey, p.code, 'NX'])) !== 'OK') {
        // Another claim of this wallet came first: the code taken here is let go, and the wallet keeps that one.
        if ((await call(['GET', walletKey])) === p.code) return 'ok';
        await call(['DEL', codeKey]);
        return 'has-code';
      }
      await call(['SADD', key('codes'), p.code]);
      return 'ok';
    },
    async join(j) {
      const referee = j.referee.toLowerCase();
      // The place first, taken back when over: joins of one wallet at once cannot pass the cap together.
      if (Number(await call(['INCR', key(`joined:${referee}`)])) > JOINS_PER_WALLET) {
        await call(['DECR', key(`joined:${referee}`)]);
        return;
      }
      if ((await call(['SET', key(`join:${referee}:${j.code}`), String(j.at), 'NX'])) !== 'OK') {
        await call(['DECR', key(`joined:${referee}`)]);
        return;
      }
      await call(['INCR', key(`joins:${j.code}`)]);
      const source = isSource(j.source) ? j.source : null;
      if (source) await call(['INCR', key(`joins:${j.code}:${source}`)]);
      await call(['RPUSH', key('joins'), JSON.stringify({ referee, code: j.code, at: j.at, ...(source ? { source } : {}), ...(j.told === true ? { told: true } : {}) })]);
    },
    async click(code, _day, source) {
      await call(['INCR', key(`clicks:${code}`)]);
      if (isSource(source)) await call(['INCR', key(`clicks:${code}:${source}`)]);
    },
    async counts(code) {
      const values = await call(['MGET', key(`clicks:${code}`), key(`joins:${code}`), ...SOURCES.map((k) => key(`clicks:${code}:${k}`)), ...SOURCES.map((k) => key(`joins:${code}:${k}`))]);
      const all = Array.isArray(values) ? values : [];
      const by = (from: number) => Object.fromEntries(SOURCES.map((k, i) => [k, Number(all[from + i]) || 0])) as Record<Source, number>;
      return { clicks: Number(all[0]) || 0, joins: Number(all[1]) || 0, sources: { clicks: by(2), joins: by(2 + SOURCES.length) } };
    },
    async stats(address) {
      return parse<PartnerStats>(await call(['GET', key(`stats:${address.toLowerCase()}`)]));
    },
    async cabinet(address) {
      return parseCabinet(parse<unknown>(await call(['GET', key(`cabinet:${address.toLowerCase()}`)])));
    },
    async hit(name, limit, windowMs, now) {
      return Number(await call(['EVAL', HIT_SCRIPT, 1, key(`hit:${name}`), now, windowMs, limit, 1, id()])) === 1;
    },
    async log() {
      return { partners: await store.claims(), joins: await store.joinsFrom(0, Number.MAX_SAFE_INTEGER) };
    },
    async claims() {
      return mget<Partner>((await members('codes')).map((c) => key(`code:${c}`)));
    },
    async joinsFrom(from, count) {
      const raw = await call(['LRANGE', key('joins'), from, count === Number.MAX_SAFE_INTEGER ? -1 : from + count - 1]);
      return (Array.isArray(raw) ? raw : []).map((v) => parse<Join>(v)).filter((v): v is Join => v !== null);
    },
    async sizes() {
      const [partners, joins] = await Promise.all([call(['SCARD', key('codes')]), call(['LLEN', key('joins')])]);
      return { partners: Number(partners) || 0, joins: Number(joins) || 0 };
    },
    async statements() {
      const kept = await mget<unknown>((await members('weeks')).map((w) => key(`week:${w}`)));
      return kept.map(parseStatement).filter((v): v is Statement => v !== null);
    },
    async statement(label) {
      if (!/^\d{4}-W\d{2}$/.test(label)) return null;
      return parseStatement(parse<unknown>(await call(['GET', key(`week:${label}`)])));
    },
    async keep(list) {
      for (const st of list) {
        await call(['SET', key(`week:${st.week.label}`), JSON.stringify(st)]);
        await call(['SADD', key('weeks'), st.week.label]);
      }
      const latest = (await members('weeks')).sort().at(-1);
      const fresh = list.find((st) => st.week.label === latest);
      if (fresh) for (const [address, st] of statsOf(fresh)) await call(['SET', key(`stats:${address}`), JSON.stringify(st)]);
      // Each partner's cabinet from every week kept: a week made again changes the sums it is part of.
      // A few at a time by size, so no request outgrows what Upstash takes, however large one partner's table.
      let batch: string[] = [];
      let bytes = 0;
      for (const [address, c] of cabinetsOf(await store.statements())) {
        const value = JSON.stringify(c);
        if (batch.length && bytes + value.length > CABINET_BYTES_A_CALL) {
          await call(['MSET', ...batch]);
          batch = [];
          bytes = 0;
        }
        batch.push(key(`cabinet:${address}`), value);
        bytes += value.length;
      }
      if (batch.length) await call(['MSET', ...batch]);
    },
    async payouts() {
      return mget<Payout>((await members('payouts')).map((tx) => key(`payout:${tx}`)));
    },
    async pay(p) {
      const tx = p.tx.toLowerCase();
      if ((await call(['SET', key(`payout:${tx}`), JSON.stringify({ partner: p.partner.toLowerCase(), micro: p.micro, at: p.at, tx }), 'NX'])) !== 'OK') return false;
      await call(['SADD', key('payouts'), tx]);
      return true;
    },
    async askPay(partner, ask) {
      await call(['HSET', key('pay-asks'), partner.toLowerCase(), JSON.stringify({ at: ask.at, micro: ask.micro })]);
    },
    async payAsks() {
      const raw = await call(['HGETALL', key('pay-asks')]);
      // Upstash answers HGETALL as a flat list: field, value, field, value.
      const flat = Array.isArray(raw) ? raw : [];
      const out: Record<string, PayAsk> = {};
      for (let i = 0; i + 1 < flat.length; i += 2) {
        const ask = parse<PayAsk>(flat[i + 1]);
        if (typeof flat[i] === 'string' && ask && Number.isFinite(ask.at) && Number.isSafeInteger(ask.micro)) out[flat[i] as string] = ask;
      }
      return out;
    },
    async unpay(tx) {
      const t = tx.toLowerCase();
      const gone = Number(await call(['DEL', key(`payout:${t}`)])) > 0;
      await call(['SREM', key('payouts'), t]);
      return gone;
    },
    async decisions() {
      const raw = await call(['LRANGE', key('decisions'), 0, -1]);
      return (Array.isArray(raw) ? raw : []).map((v) => parseDecision(parse<unknown>(v))).filter((v): v is HoldDecision => v !== null);
    },
    async decide(d) {
      await call(['RPUSH', key('decisions'), JSON.stringify({ ...d, partner: d.partner.toLowerCase() })]);
    },
    async lock(name, ms) {
      const token = id();
      // `token|until`, as the bot's locks: the token-checked unlock (`UNLOCK_SCRIPT`) lets go of this one only.
      return (await call(['SET', key(`lock:${name}`), `${token}|${Date.now() + ms}`, 'NX', 'PX', ms])) === 'OK' ? token : null;
    },
    async unlock(name, token) {
      await call(['EVAL', UNLOCK_SCRIPT, 1, key(`lock:${name}`), token]);
    },
    async deskIndex() {
      return parseDeskIndex(parse<unknown>(await call(['GET', key('desk-index')])));
    },
    async keepDeskIndex(index) {
      await call(['SET', key('desk-index'), JSON.stringify(index)]);
    },
  };
  return store;
}

/** The project's Redis — the variables the Vercel integration writes (`rxn-store`), or Upstash's own names, as the admin reads them. */
export function partnerRedisOf(env: Env, fetchImpl: typeof fetch = fetch): RedisCall | null {
  const url = (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL)?.trim();
  const token = (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN)?.trim();
  if (!url || !token) return null;
  try {
    return upstashTransport(url, token, fetchImpl);
  } catch {
    return null;
  }
}

/**
 * The programme's store: the project's Redis, or none — and the programme says it is not open. `fixtures` only off
 * production; `RXN_PARTNERS_STORE=off` keeps the programme closed on a deployment that has a Redis.
 */
export function partnerStoreOf(env: Env = process.env): PartnerStore | null {
  const choice = env.RXN_PARTNERS_STORE?.trim();
  if (choice === 'fixtures') return production(env) ? null : fixtureStore();
  if (choice === 'off') return null;
  const redis = partnerRedisOf(env);
  // rxn.gg's own keys for production only: a preview or a machine of one's own on the same database keeps apart.
  return redis ? redisPartnerStore(redis, env.VERCEL_ENV === 'production' ? PARTNERS_PREFIX : `${PARTNERS_PREFIX}${env.VERCEL_ENV?.trim() || 'local'}:`) : null;
}
