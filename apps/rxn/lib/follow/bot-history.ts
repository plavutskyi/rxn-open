/**
 * A bot account's history as the bots' pages read it from Hyperliquid — every fill from the account's first, every hour
 * of funding from then on, its market's candles — read page by page **once**, kept, and from then on only what is new:
 *
 * - **Pages, then only the tail** (`advanceFills`, `advanceFunding`): the first read pages from the start
 *   (`userFillsByTime` from 0, `userFunding` from the first fill); every later read asks only from the last row it holds,
 *   the rows of that very millisecond told apart so none is counted twice and none at a page's edge is lost. A read that
 *   has not yet reached now is said so (`READING`), never a short record.
 * - **No stretch skipped** (`advance`): a full page that begins after the last row held may be the latest rows of the
 *   stretch, not its first — what lies between is read back, page by page up to the earliest row read (`ahead`), before
 *   any of it is counted. And the rows of the last millisecond held must come back with the next page: when they do not,
 *   the venue no longer keeps them, rows after them may be gone too, and the history is cut (`lost`) — never counted as
 *   whole.
 * - **The venue keeps 10 000 fills** (`origin`): an account whose first pass held fewer reached its first fill —
 *   `whole`, and kept so for good, whatever the venue forgets later; one that held more may miss its first ones — `cut`,
 *   and its numbers are never shown (`FILLS`).
 * - **The venue's weight** (`Budget`): Hyperliquid allows 1 200 weight a minute an address; the bots' reads spend at
 *   most `ARENA_WEIGHT.perMinute` of it, each ask counted at its weight (`weightOf`: 2 for an account's state, 20 for
 *   the rest, and one more each 20 fills or funding rows, each 60 candles) — on every instance of this deployment at
 *   once (`windowBudget`: the shared window in the project's Redis, taken in leases), or, with none, on this one. A page
 *   the budget does not cover waits for the next read; what it read is kept.
 * - **Kept where** (`HistoryStore`): this server's memory always; with the project's Redis, the closed pages too — a
 *   page of 2 000 fills or 1 000 funding rows is written once and never again — so a new instance starts from them and
 *   an account past the venue's 10 000 fills keeps its first ones. Candles stay in memory: one ask reads them again.
 * - **Never written over** (`historyCache`, `HISTORY_SAVE_SCRIPT`): a history whose kept pages could not be read — Redis
 *   did not answer, or what it holds is not whole — is never written to it until they are read; and Redis takes a
 *   history only when it starts at the same first fill as the one it holds and is no shorter, so a history read again
 *   from the venue's latest 10 000 fills never replaces the whole one.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { RedisCall } from '../vendor/rxn-bot/src/redis-store.ts';
import type { Window } from '../v1/window.ts';

/** Hyperliquid answers at most this many fills, funding rows a request; keeps an account's latest fills only. */
export const FILLS_PAGE = 2_000;
export const FUNDING_PAGE = 500;
export const FILLS_KEPT = 10_000;
/** Rows a closed page of the durable store holds. */
export const STORE_PAGE = { fills: 2_000, funding: 1_000 } as const;

/**
 * The bots' share of the venue's weight a minute, out of Hyperliquid's 1 200 an address: for every instance together
 * (`perMinute`), or for one alone while the shared window cannot be read (`alone`); taken from the window in leases of
 * `lease`, so an instance asks Redis once every few asks of the venue; under `key` in the window.
 */
export const ARENA_WEIGHT = { perMinute: 600, alone: 300, lease: 150, key: 'arena-weight' } as const;
const MINUTE = 60_000;

/** What one ask weighs on Hyperliquid's info API: its base, and the rows it answered with. */
export function weightOf(type: string, rows = 0): number {
  const base = type === 'clearinghouseState' || type === 'l2Book' || type === 'allMids' || type === 'orderStatus' || type === 'spotClearinghouseState' ? 2 : 20;
  if (type === 'userFillsByTime' || type === 'userFunding' || type === 'userFills') return base + Math.floor(Math.max(0, rows) / 20);
  if (type === 'candleSnapshot') return base + Math.floor(Math.max(0, rows) / 60);
  return base;
}

/** The weight a page of fills or funding may cost at most: asked only when the budget holds it. */
export const PAGE_COST = { fills: weightOf('userFillsByTime', FILLS_PAGE), funding: weightOf('userFunding', FUNDING_PAGE) } as const;

export type Budget = Readonly<{
  /** Takes `cost` when the budget holds it now; false — not taken. */
  take(cost: number): Promise<boolean>;
  /** Gives back what an ask did not weigh, or takes what it weighed more (a budget may go below zero). */
  settle(delta: number): void;
  left(): number;
}>;

/** A budget that fills at `perMinute` a minute up to `perMinute`: what this server alone may still ask of the venue. */
export function weightBudget(perMinute: number = ARENA_WEIGHT.perMinute, now: () => number = Date.now): Budget {
  let tokens = perMinute;
  let at = now();
  const fill = () => {
    const t = now();
    tokens = Math.min(perMinute, tokens + ((t - at) * perMinute) / 60_000);
    at = t;
  };
  return {
    async take(cost) {
      fill();
      if (tokens < cost) return false;
      tokens -= cost;
      return true;
    },
    settle(delta) {
      fill();
      tokens = Math.min(perMinute, tokens - delta);
    },
    left() {
      fill();
      return tokens;
    },
  };
}

/**
 * The bots' budget for every instance of this deployment at once: `perMinute` in a rolling minute of the shared window
 * (`lib/v1/window.ts` — the project's Redis, falling back to this instance's memory while it fails), taken in leases
 * of `lease` and spent here ask by ask. A lease is this instance's only within the minute it was taken: after it the
 * window has it back, and what was left of it — or owed past it — is forgotten. What an ask did not weigh stays in the
 * lease for the next one; what it weighed more is taken from the next lease. A window that fails throws (`sharedOrAlone`).
 */
export function windowBudget(window: Window, now: () => number = Date.now, perMinute: number = ARENA_WEIGHT.perMinute, lease: number = ARENA_WEIGHT.lease): Budget {
  let held = 0;
  let at = Number.NEGATIVE_INFINITY;
  return {
    async take(cost) {
      const t = now();
      if (t - at >= MINUTE) held = 0;
      if (held >= cost) {
        held -= cost;
        return true;
      }
      const need = cost - held;
      /* A whole lease when the window holds it; else only what this ask needs. */
      for (const n of need < lease ? [lease, need] : [need]) {
        const taken = await window.take(ARENA_WEIGHT.key, n, perMinute, MINUTE, t);
        if (taken.ok) {
          held += n - cost;
          at = t;
          return true;
        }
      }
      return false;
    },
    settle(delta) {
      held -= delta;
    },
    left: () => held,
  };
}

/**
 * The shared budget while its window answers; this instance's own smaller one (`alone`) while it does not. An ask the
 * shared one refuses is refused: the minute's weight is spent for every instance.
 */
export function sharedOrAlone(shared: Budget, alone: Budget): Budget {
  let last: Budget = shared;
  return {
    async take(cost) {
      try {
        const ok = await shared.take(cost);
        last = shared;
        return ok;
      } catch {
        last = alone;
        return alone.take(cost);
      }
    },
    settle: (delta) => last.settle(delta),
    left: () => last.left(),
  };
}

/** A budget that never runs out: a test's, or a read of this machine's made-up bots. */
export const unlimited: Budget = { take: async () => true, settle: () => undefined, left: () => Number.POSITIVE_INFINITY };

type Row = Record<string, unknown>;

/**
 * One run of rows read page by page: the rows, oldest first, each once; the time of the last; the keys of the rows at
 * that time; whether it reached now; and rows already read past a stretch not read yet (`ahead`: oldest first, the
 * earliest at `lo`) — counted only once what lies before them is read.
 */
type Run = { rows: Row[]; through: number; edge: string[]; now: boolean; ahead?: { rows: Row[]; lo: number } | null };

/**
 * An account's history: its fills from the first, its funding from the first fill, and — by market and candle size —
 * its candles. `origin` — whether its fills reach its first fill with nothing missing; null — not passed yet.
 * `fundingCut` — funding rows the venue no longer gave. `stored` — the closed pages the durable store already holds,
 * and the last description of them written there (null — none).
 */
export type History = {
  fills: Run;
  funding: Run;
  origin: 'whole' | 'cut' | null;
  fundingCut?: boolean;
  candles: Record<string, { interval: string; rows: Row[] }>;
  stored: { fills: number; funding: number; meta: string | null };
};

export const emptyHistory = (): History => ({
  fills: { rows: [], through: 0, edge: [], now: false },
  funding: { rows: [], through: 0, edge: [], now: false },
  origin: null,
  fundingCut: false,
  candles: {},
  stored: { fills: 0, funding: 0, meta: null },
});

const fillKey = (r: Row) => `${String(r.time)}:${String(r.tid ?? '')}:${String(r.oid ?? '')}:${String(r.coin)}:${String(r.px)}:${String(r.sz)}:${String(r.side)}`;
const fundingKey = (r: Row) => {
  const d = (r.delta ?? {}) as Row;
  return `${String(r.time)}:${String(d.coin)}:${String(d.usdc)}:${String(d.szi)}`;
};
const timeOf = (r: unknown): number => Number((r as { time?: unknown } | null)?.time);

/** Rows of one answer added to a run, each once: those before its last time are read already, those at it by their keys. */
function addRows(run: Run, answer: readonly Row[], key: (r: Row) => string): number {
  let added = 0;
  const edge = new Set(run.edge);
  for (const r of answer) {
    const t = timeOf(r);
    if (!Number.isFinite(t) || t < run.through) continue;
    const k = key(r);
    if (t === run.through && edge.has(k)) continue;
    if (t > run.through) {
      run.through = t;
      edge.clear();
    }
    edge.add(k);
    run.rows.push(r);
    added += 1;
  }
  run.edge = [...edge];
  return added;
}

/**
 * Rows added to a run (`addRows`) — and whether rows the venue no longer keeps were lost before them: the rows of the
 * last millisecond the run holds did not come back, though the venue answered rows from that moment on.
 */
function addChecked(run: Run, rows: readonly Row[], key: (r: Row) => string): boolean {
  const edge = new Set(run.edge);
  const lost = edge.size > 0 && rows.length > 0 && !rows.some((r) => timeOf(r) === run.through && edge.has(key(r)));
  addRows(run, rows, key);
  return lost;
}

/** Two answers as one, each row once (by its key), oldest first; rows of one millisecond in the order they came. */
function merged(earlier: readonly Row[], later: readonly Row[], key: (r: Row) => string): Row[] {
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const r of [...earlier, ...later]) {
    const k = key(r);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out.sort((x, y) => timeOf(x) - timeOf(y));
}

/** An ask of one page: from `startTime`, up to `endTime` when given (both inclusive). */
type PageAsk = (startTime: number, endTime?: number) => Promise<unknown>;

/** One page asked within the budget: its rows, oldest first; `'later'` — the budget does not hold it now. Throws when not read. */
async function pageOf(ask: PageAsk, type: string, cost: number, budget: Budget, start: number, end?: number): Promise<Row[] | 'later'> {
  if (!(await budget.take(cost))) return 'later';
  const answer = await ask(start, end).catch(() => null);
  if (!Array.isArray(answer)) {
    budget.settle(weightOf(type) - cost);
    throw new Error(`${type} was not read`);
  }
  budget.settle(weightOf(type, answer.length) - cost);
  /* Oldest first, whatever order the page came in: a row is told read by its time. */
  return answer.filter((r): r is Row => Boolean(r) && typeof r === 'object' && Number.isFinite(timeOf(r))).sort((x, y) => timeOf(x) - timeOf(y));
}

/** What reading a run on came to: whether it reached now, and whether rows the venue no longer keeps were lost on the way. */
type Advanced = Readonly<{ now: boolean; lost: boolean }>;

/**
 * Pages of one run read on from its last row until a page comes back short (`now`), or the budget does not hold the
 * next (waits for the next read, what it read kept). A full page that begins after the last row held is set `ahead`,
 * and the stretch before it read back page by page with an end at the earliest row read, until a page comes back short
 * — whichever way the venue fills a page, its earliest rows or its latest, nothing between is skipped. A full page of
 * one millisecond asks on from the next. Throws when a page is not read: what it read before is kept.
 */
async function advance(run: Run, ask: PageAsk, type: string, size: number, cost: number, key: (r: Row) => string, budget: Budget): Promise<Advanced> {
  run.now = false;
  let lost = false;
  for (;;) {
    const start = run.through;
    if (run.ahead) {
      const ahead = run.ahead;
      const back = await pageOf(ask, type, cost, budget, start, ahead.lo);
      if (back === 'later') return { now: false, lost };
      const all = merged(back, ahead.rows, key);
      const earliest = back.length > 0 ? timeOf(back[0]) : ahead.lo;
      /* Full again and earlier still: more lies before it. */
      if (back.length >= size && earliest > start && earliest < ahead.lo) {
        run.ahead = { rows: all, lo: earliest };
        continue;
      }
      run.ahead = null;
      lost = addChecked(run, all, key) || lost;
      continue;
    }
    const rows = await pageOf(ask, type, cost, budget, start);
    if (rows === 'later') return { now: false, lost };
    if (rows.length >= size && timeOf(rows[0]) > start) {
      run.ahead = { rows, lo: timeOf(rows[0]) };
      continue;
    }
    const before = run.through;
    lost = addChecked(run, rows, key) || lost;
    if (rows.length < size) {
      run.now = true;
      return { now: true, lost };
    }
    /* A full page whose rows share one millisecond: on from the next, never the same page again. */
    if (run.through === before && run.through === start) {
      run.through = start + 1;
      run.edge = [];
    }
  }
}

/**
 * The account's fills read on (`advance`); the first pass that reaches now says whether it reached the first fill, and
 * fills the venue no longer keeps lost on the way cut the history for good.
 */
export async function advanceFills(h: History, user: string, ask: (body: unknown) => Promise<unknown>, budget: Budget): Promise<boolean> {
  const { now, lost } = await advance(h.fills, (startTime, endTime) => ask({ type: 'userFillsByTime', user, startTime, ...(endTime === undefined ? {} : { endTime }), aggregateByTime: false }), 'userFillsByTime', FILLS_PAGE, PAGE_COST.fills, fillKey, budget);
  if (lost) h.origin = 'cut';
  if (now && h.origin === null) h.origin = h.fills.rows.length < FILLS_KEPT ? 'whole' : 'cut';
  return now;
}

/** The account's funding read on from its first fill (`advance`); no fill — nothing to read. Rows lost on the way — `fundingCut`. */
export async function advanceFunding(h: History, user: string, ask: (body: unknown) => Promise<unknown>, budget: Budget): Promise<boolean> {
  const first = h.fills.rows.reduce((m, r) => Math.min(m, timeOf(r)), Number.POSITIVE_INFINITY);
  if (!Number.isFinite(first)) {
    h.funding.now = true;
    return true;
  }
  if (h.funding.rows.length === 0 && !h.funding.ahead && h.funding.through < first) h.funding.through = Math.floor(first);
  const { now, lost } = await advance(h.funding, (startTime, endTime) => ask({ type: 'userFunding', user, startTime, ...(endTime === undefined ? {} : { endTime }) }), 'userFunding', FUNDING_PAGE, PAGE_COST.funding, fundingKey, budget);
  if (lost) h.fundingCut = true;
  return now;
}

/**
 * Candles of a market in one size from `from` to `now`: the closed ones kept, only those from the last kept on asked
 * again (the last is still open). A new size starts again. Null — not read (the kept ones stay for the next read);
 * `'later'` — the budget does not hold the ask now.
 */
export async function advanceCandles(h: History, coin: string, interval: string, ms: number, from: number, now: number, ask: (body: unknown) => Promise<unknown>, budget: Budget): Promise<readonly Record<string, unknown>[] | null | 'later'> {
  const kept = h.candles[coin]?.interval === interval ? h.candles[coin]! : { interval, rows: [] as Record<string, unknown>[] };
  const closed = kept.rows.filter((r) => Number(r.T) < now);
  const last = closed.length ? Number(closed[closed.length - 1]!.t) : null;
  const startTime = last !== null && last >= from - ms ? last : from - ms;
  /* Taken at the most the answer can weigh: the candles from its start to now, the venue's 5 000 at most. */
  const cost = weightOf('candleSnapshot', Math.min(5_000, Math.ceil((now - startTime) / ms) + 1));
  if (!(await budget.take(cost))) return 'later';
  const answer = await ask({ type: 'candleSnapshot', req: { coin, interval, startTime, endTime: now } }).catch(() => null);
  if (!Array.isArray(answer)) {
    budget.settle(weightOf('candleSnapshot') - cost);
    return null;
  }
  budget.settle(weightOf('candleSnapshot', answer.length) - cost);
  const byTime = new Map<number, Record<string, unknown>>();
  for (const r of closed) if (Number(r.t) >= from - ms) byTime.set(Number(r.t), r);
  for (const raw of answer) if (raw && typeof raw === 'object' && Number.isFinite(Number((raw as { t?: unknown }).t))) byTime.set(Number((raw as { t: unknown }).t), raw as Record<string, unknown>);
  const rows = [...byTime.values()].sort((a, b) => Number(a.t) - Number(b.t));
  h.candles[coin] = { interval, rows };
  return rows;
}

// ---------- Where a history is kept ----------

export interface HistoryStore {
  /** The history kept; null — none kept. Throws when what is kept could not be read: then nothing may be written over it. */
  load(network: string, account: string): Promise<History | null>;
  /** Keeps what is new: the closed pages a durable store does not hold yet. False — the store holds another or a longer history, and took nothing. */
  save(network: string, account: string, h: History): Promise<boolean>;
}

/** This server's memory: the history as it is. */
export function memoryHistoryStore(): HistoryStore {
  const kept = new Map<string, History>();
  return {
    async load(network, account) {
      return kept.get(`${network}:${account}`) ?? null;
    },
    async save(network, account, h) {
      kept.set(`${network}:${account}`, h);
      return true;
    },
  };
}

/* The rows as the durable store keeps them: the fields the record reads, in a fixed order. */
const FILL_FIELDS = ['time', 'coin', 'side', 'px', 'sz', 'fee', 'builderFee', 'feeToken', 'oid', 'tid', 'cloid', 'liquidation'] as const;
const packFill = (r: Row) => FILL_FIELDS.map((f) => (f === 'liquidation' ? (r.liquidation ? 1 : 0) : (r[f] ?? null)));
const unpackFill = (a: unknown): Row | null => {
  if (!Array.isArray(a) || a.length !== FILL_FIELDS.length) return null;
  const r: Row = {};
  FILL_FIELDS.forEach((f, i) => {
    if (f === 'liquidation') {
      if (a[i]) r.liquidation = true;
    } else if (a[i] !== null) r[f] = a[i];
  });
  return r;
};
const packFunding = (r: Row) => {
  const d = (r.delta ?? {}) as Row;
  return [r.time ?? null, d.coin ?? null, d.usdc ?? null, d.szi ?? null];
};
const unpackFunding = (a: unknown): Row | null => (Array.isArray(a) && a.length === 4 ? { time: a[0], delta: { type: 'funding', coin: a[1], usdc: a[2], szi: a[3] } } : null);

/** A run made again from closed pages: on from the last row they hold, the rows of its millisecond told apart. */
function runOf(rows: Row[], key: (r: Row) => string): Run {
  const through = rows.length ? timeOf(rows[rows.length - 1]) : 0;
  return { rows, through, edge: rows.filter((r) => timeOf(r) === through).map(key), now: false };
}

/**
 * The most bytes of pages one command to the durable store carries: Upstash takes a request of at most 1 MB, and a page of
 * 2 000 fills is about a third of that — so pages go in commands of half a megabyte, a page too big for one alone.
 */
export const HISTORY_EVAL_BYTES = 512_000;

const encoder = new TextEncoder();
const utf8Bytes = (text: string): number => encoder.encode(text).length;

/** What the durable store says of a history beside its pages: its origin, its closed pages, its first fill, and whether funding was lost. */
type Meta = { origin: 'whole' | 'cut'; fills: number; funding: number; first?: string; fundingCut?: boolean };

/**
 * KEYS: the account's hash · ARGV: the new meta (JSON), then field, page pairs. Takes the history only when the one it
 * holds starts at the same first fill (or names none), holds no more pages of either kind, is not cut where this one is
 * whole and has not lost funding this one has; then writes only the pages it does not hold yet — a page is never written
 * twice — and the meta. 1 — taken; 0 — it holds another or a longer history, nothing written. Plain string matching on
 * meta this module writes itself.
 */
export const HISTORY_SAVE_SCRIPT = `-- rxn:arena-history
local new = ARGV[1]
local old = redis.call('HGET', KEYS[1], 'meta')
if old then
  local function str(s, name) return string.match(s, '"' .. name .. '":"([^"]*)"') or '' end
  local function num(s, name) return tonumber(string.match(s, '"' .. name .. '":(%d+)')) or 0 end
  local function yes(s, name) return string.find(s, '"' .. name .. '":true', 1, true) ~= nil end
  if str(old, 'first') ~= '' and str(old, 'first') ~= str(new, 'first') then return 0 end
  if num(old, 'fills') > num(new, 'fills') or num(old, 'funding') > num(new, 'funding') then return 0 end
  if str(old, 'origin') == 'cut' and str(new, 'origin') ~= 'cut' then return 0 end
  if yes(old, 'fundingCut') and not yes(new, 'fundingCut') then return 0 end
end
for i = 2, #ARGV - 1, 2 do redis.call('HSETNX', KEYS[1], ARGV[i], ARGV[i + 1]) end
redis.call('HSET', KEYS[1], 'meta', new)
return 1`;

/**
 * The project's Redis: one hash a bot account (`<prefix>history:<network>:<account>`) — `meta` (its origin, its closed
 * pages, its first fill), `f:<n>` a closed page of 2 000 fills, `u:<n>` one of 1 000 funding rows, each written once
 * (`HISTORY_SAVE_SCRIPT`), in commands of at most `HISTORY_EVAL_BYTES`. Nothing kept — null; Redis not answering, or
 * pages that do not read back whole — a throw,
 * so the history is read again from the venue but never written over what is kept.
 */
export function redisHistoryStore(call: RedisCall, prefix: string): HistoryStore {
  const keyOf = (network: string, account: string) => `${prefix}history:${network}:${account}`;
  return {
    async load(network, account) {
      const flat = await call(['HGETALL', keyOf(network, account)]);
      if (!Array.isArray(flat)) throw new Error('the kept history was not read');
      if (flat.length === 0) return null;
      const map = new Map<string, string>();
      for (let i = 0; i + 1 < flat.length; i += 2) map.set(String(flat[i]), String(flat[i + 1]));
      const raw = map.get('meta') ?? null;
      const meta = (raw ? JSON.parse(raw) : null) as Partial<Meta> | null;
      if (!meta || (meta.origin !== 'whole' && meta.origin !== 'cut') || !Number.isInteger(meta.fills) || !Number.isInteger(meta.funding)) throw new Error('the kept history is not whole');
      const pages = (tag: string, count: number, unpack: (a: unknown) => Row | null, size: number) => {
        const rows: Row[] = [];
        for (let n = 0; n < count; n += 1) {
          const page = JSON.parse(map.get(`${tag}:${n}`) ?? 'null') as unknown;
          if (!Array.isArray(page) || page.length !== size) throw new Error('a kept page is not whole');
          for (const a of page) {
            const r = unpack(a);
            if (!r) throw new Error('a kept row is not whole');
            rows.push(r);
          }
        }
        return rows;
      };
      const fills = pages('f', meta.fills as number, unpackFill, STORE_PAGE.fills);
      const funding = pages('u', meta.funding as number, unpackFunding, STORE_PAGE.funding);
      return { fills: runOf(fills, fillKey), funding: runOf(funding, fundingKey), origin: meta.origin, fundingCut: meta.fundingCut === true, candles: {}, stored: { fills: meta.fills as number, funding: meta.funding as number, meta: raw } };
    },
    async save(network, account, h) {
      if (h.origin === null) return true;
      const closed = (rows: readonly Row[], size: number) => {
        /* A page is closed once a later row exists: rows of its last millisecond may still come. */
        const lastTime = rows.length ? timeOf(rows[rows.length - 1]) : 0;
        let n = 0;
        while ((n + 1) * size <= rows.length && timeOf(rows[(n + 1) * size - 1]) < lastTime) n += 1;
        return n;
      };
      const fillPages = closed(h.fills.rows, STORE_PAGE.fills);
      const fundingPages = closed(h.funding.rows, STORE_PAGE.funding);
      const first = h.fills.rows.length ? fillKey(h.fills.rows[0]!) : '';
      const metaOf = (fills: number, funding: number) => JSON.stringify({ origin: h.origin!, fills, funding, first, fundingCut: h.fundingCut === true } satisfies Meta);
      const pages: { field: string; page: string; fill: boolean }[] = [];
      for (let n = h.stored.fills; n < fillPages; n += 1) pages.push({ field: `f:${n}`, page: JSON.stringify(h.fills.rows.slice(n * STORE_PAGE.fills, (n + 1) * STORE_PAGE.fills).map(packFill)), fill: true });
      for (let n = h.stored.funding; n < fundingPages; n += 1) pages.push({ field: `u:${n}`, page: JSON.stringify(h.funding.rows.slice(n * STORE_PAGE.funding, (n + 1) * STORE_PAGE.funding).map(packFunding)), fill: false });
      const meta = metaOf(fillPages, fundingPages);
      /* Nothing new to keep: no command spent. */
      if (pages.length === 0 && h.stored.meta === meta) return true;
      /* Pages in commands of at most `HISTORY_EVAL_BYTES` each, in order, every one with the meta of what is kept once it
         lands: a command that fails leaves a history that is whole up to its last page, and the next save goes on from it. */
      const groups: (typeof pages)[] = [];
      let size = 0;
      for (const p of pages) {
        const bytes = p.field.length + utf8Bytes(p.page);
        if (groups.length === 0 || size + bytes > HISTORY_EVAL_BYTES) {
          groups.push([]);
          size = 0;
        }
        groups[groups.length - 1]!.push(p);
        size += bytes;
      }
      if (groups.length === 0) groups.push([]);
      let fills = h.stored.fills;
      let funding = h.stored.funding;
      for (const group of groups) {
        for (const p of group) {
          if (p.fill) fills += 1;
          else funding += 1;
        }
        const step = group === groups[groups.length - 1] ? meta : metaOf(fills, funding);
        const taken = Number(await call(['EVAL', HISTORY_SAVE_SCRIPT, 1, keyOf(network, account), step, ...group.flatMap((p) => [p.field, p.page])])) === 1;
        if (!taken) return false;
        h.stored = { fills, funding, meta: step };
      }
      return true;
    },
  };
}

/**
 * A history kept in memory before the durable store: read from it once an instance, written to it after each read.
 * What the durable store holds is known only once it is read: while its read fails — Redis not answering, pages not
 * whole — or after it refused or failed a write, the account's history is read from the venue and kept in memory, but
 * never written to it, and the next read asks it again; read, its history (when it holds one) is the one read on.
 */
export function historyCache(durable: HistoryStore | null): HistoryStore {
  const memory = new Map<string, History>();
  const unknown = new Set<string>();
  return {
    async load(network, account) {
      const k = `${network}:${account}`;
      const held = memory.get(k) ?? null;
      if (!durable || (held && !unknown.has(k))) return held;
      try {
        const loaded = await durable.load(network, account);
        unknown.delete(k);
        if (loaded) memory.set(k, loaded);
        return loaded ?? held;
      } catch {
        unknown.add(k);
        return held;
      }
    },
    async save(network, account, h) {
      const k = `${network}:${account}`;
      memory.set(k, h);
      if (!durable || unknown.has(k)) return false;
      const kept = await durable.save(network, account, h).catch(() => false);
      if (!kept) unknown.add(k);
      return kept;
    },
  };
}
