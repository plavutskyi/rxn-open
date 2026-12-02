/**
 * The venue's own word on the league's markets: wallets' HIP-4 fills read from Hyperliquid's public info API
 * (`userFillsByTime`) — nothing signed, no key — turned into what the engine scores: the results their `Settlement` fills
 * show (`engine/brier.ts` `settlementsOf`) and, for a money-league wallet, its markets by their edge (`edgesOf`).
 *
 * A result is taken only from a `Settlement` fill — the venue paying a side 1 or 0 a share once it settled the outcome
 * — never from a price that looks decided.
 *
 * **The witnesses** (`RXN_FORECAST_WITNESSES`) are read for the settles only, over a narrow stretch: from
 * `SETTLE_EARLY_MS` before the earliest open market was due, to the present — and only while some open market is that
 * close to its due time. Never a witness's whole history: what each read covered is kept (`lk:`, a `Look`), and the next
 * read goes on from where it stopped. The venue answers only a wallet's newest 10 000 fills: a witness looked at every
 * `LOOK_EVERY_MS` finds a settle among its newest fills minutes after it happened, however much it trades (the tool that
 * picks the witnesses leaves out wallets whose 10 000 fills span less than a day).
 *
 * **Void only when sure.** An open market is void once `VOID_AFTER_MS` past its due time *and* every witness's stretch
 * covers it — from `SETTLE_EARLY_MS` before it was due to `VOID_AFTER_MS` after — with no `Settlement` found: a witness
 * not read that far yet keeps it waiting. Without witnesses, `VOID_AFTER_MS` alone. `GIVE_UP_MS` after its due time a
 * market is void whatever was read, so a witness the venue never answers for cannot hold it open for good. Void is worked
 * out after the turn's reads: a settle read in the same turn wins.
 *
 * **The money league's wallets** are read from where their last read stopped (`cur:`), within the league's window, once
 * the last read is `READ_EVERY_MS` old or did not reach the present: their buys and settles kept, their markets by their
 * edge worked out again once a read reaches the present. A member's last edges stay on the table until its next read
 * replaces them: their age is the only mark of staleness.
 *
 * **A turn** — one caller a minute (`once`): the cron (`/api/cron/forecast`, every minute) or a view of the page —
 * alternates the witnesses due and the members due (a witness, a member, a witness…), the least read first, at most
 * `READS_A_TURN` of them: a queue of members never starves the witnesses, and no member waits behind them.
 *
 * **Within the weight**: every page is one read through the score's own budget of Hyperliquid's weight
 * (`lib/score/budget.ts`): it takes its weight before it goes and its rows once it came. A turn stops at `TURN_WEIGHT` —
 * a page starts only if its most (`PAGE_MOST`, or `STEP_MOST` for an address that caught up a little ago) still fits;
 * the turn's first page always starts — and stops on `WeightSpentError` without failing. Pages are asked oldest first
 * (`startTime` on), the next from the last moment of a full one; fills read twice are told apart by the venue's trade id.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { edgesOf, LEAGUE_WINDOW_MS, settlementsOf, type Fill, type Result } from '../../../engine/brier.ts';
import { OUTCOME_VOID_MS } from '../../../engine/daily-call.ts';
import { sideOfCoin } from '../../predictions/hip4.ts';
import { actualWeightOf, mostWeightOf } from '../../score/budget.ts';
import type { Read } from '../source.ts';
import type { Cursor, LeagueStore, Look } from './store.ts';

/** A member is read again once its last read is this old. */
export const READ_EVERY_MS = 30 * 60_000;
/** A witness is looked at again once its last look is this old, while markets wait for a settle. */
export const LOOK_EVERY_MS = 2 * 60_000;
/** At most this many addresses a turn. */
export const READS_A_TURN = 6;
/** A turn spends at most this much of the score's weight: half its minute, the rest left to the score's pages. */
export const TURN_WEIGHT = 150;
/** The venue answers at most this many fills a page. */
export const PAGE = 2_000;
/** A full page weighs this: its own 20 and one for each 20 rows — as the score's budget counts it. */
export const PAGE_MOST = mostWeightOf({ type: 'userFillsByTime' });
/** What a page of an address that caught up a little ago is expected to weigh at most. */
export const STEP_MOST = 40;
/** A read that reached the present starts the next one this far back: a fill the venue shows a moment late is not missed. */
export const CURSOR_LAG_MS = 15 * 60_000;
/** A member's first read starts this far back: the league's window. */
export const FILLS_BACK_MS = LEAGUE_WINDOW_MS;
/** A witness's stretch starts this long before the earliest open market was due: a settle a little early is not missed. */
export const SETTLE_EARLY_MS = 2 * 60 * 60_000;
/** A market forecast and not settled this long after it was due is void, once every witness was read that far. */
export const VOID_AFTER_MS = OUTCOME_VOID_MS;
/** A market still open this long after it was due is void whatever the witnesses' reads: none holds it open for good. */
export const GIVE_UP_MS = 14 * 86_400_000;
/** Markets found void at most this many a turn. */
const VOIDS_A_TURN = 50;

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : typeof v === 'number' ? v : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** `userFills` / `userFillsByTime` as the venue answers them: the HIP-4 ones (`#` coins) the engine reads; the rest dropped. */
export function fillsOf(raw: unknown): Fill[] {
  if (!Array.isArray(raw)) return [];
  const out: Fill[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const r = e as Record<string, unknown>;
    const coin = typeof r.coin === 'string' ? r.coin : '';
    if (!coin.startsWith('#')) continue;
    const at = sideOfCoin(coin);
    const dir = r.dir === 'Buy' || r.dir === 'Sell' || r.dir === 'Settlement' ? r.dir : null;
    const px = num(r.px);
    const sz = num(r.sz);
    const time = num(r.time);
    if (!at || !dir || px === null || sz === null || time === null) continue;
    const tid = typeof r.tid === 'number' || typeof r.tid === 'string' ? String(r.tid) : '';
    // The venue's trade id tells a fill read twice (pages meet at a moment, reads overlap by `CURSOR_LAG_MS`).
    const id = tid ? `${coin}:${tid}:${dir}` : `${coin}:${time}:${dir}:${px}:${sz}`;
    out.push({ market: at.outcome, side: at.side, dir, px, sz, time, id });
  }
  return out;
}

const idOf = (f: Fill) => f.id ?? `${f.market}:${f.side}:${f.time}:${f.dir}:${f.px}:${f.sz}`;

/** Fills put together, each once; only buys and settles — what the edge is worked out from — within `from`. */
export function mergeFills(had: readonly Fill[], more: readonly Fill[], from: number): Fill[] {
  const out = new Map<string, Fill>();
  for (const f of [...had, ...more]) if ((f.dir === 'Buy' || f.dir === 'Settlement') && f.time >= from) out.set(idOf(f), f);
  return [...out.values()].sort((a, b) => a.time - b.time);
}

export type Turn = Readonly<{
  /** Addresses read to the present this turn. */
  read: number;
  /** Pages asked. */
  pages: number;
  /** Weight spent, as the venue counts it. */
  weight: number;
  /** Why the turn stopped short: the turn's own share spent, the score's budget spent, or nothing. */
  stopped: 'turn' | 'budget' | null;
  /** Markets found void. */
  voided: number;
}>;

const NO_TURN: Turn = { read: 0, pages: 0, weight: 0, stopped: null, voided: 0 };

/** What a turn has spent so far: shared by its reads. */
export type Spend = { weight: number; pages: number; stopped: Turn['stopped'] };

const spentError = (e: unknown) => (e as { code?: unknown } | null)?.code === 'WEIGHT_SPENT';

/** Whether the turn still has room for a page that weighs at most `most`: its first page always does. */
function roomFor(spend: Spend, most: number): boolean {
  if (spend.pages > 0 && spend.weight + most > TURN_WEIGHT) {
    spend.stopped = 'turn';
    return false;
  }
  return true;
}

/** One page of an address's fills from `from` to `now`, counted in the turn: its rows, or null when the read failed. */
async function pageOf(read: Read, address: string, from: number, now: number, spend: Spend): Promise<unknown[] | null> {
  const body = { type: 'userFillsByTime', user: address, startTime: from, endTime: now, aggregateByTime: false };
  try {
    const raw = await read(body);
    const list = Array.isArray(raw) ? raw : [];
    spend.pages += 1;
    spend.weight += actualWeightOf(body, list);
    return list;
  } catch (error) {
    if (spentError(error)) spend.stopped = 'budget';
    else {
      // A read that went out and failed still weighed its own weight: the turn counts it as a page.
      spend.pages += 1;
      spend.weight += actualWeightOf(body, null);
    }
    return null;
  }
}

/** Where the page after a full one starts: its last moment (fills of that moment read twice are told apart by id). */
const nextFrom = (list: readonly unknown[], from: number): number => {
  const last = Math.max(...list.map((f) => num((f as Record<string, unknown>)?.time) ?? 0));
  return last > from ? last : from + 1;
};

/** The results a page's settles show, each market once a read. */
async function keepSettles(store: LeagueStore, fills: readonly Fill[], seen: Set<number>): Promise<void> {
  for (const r of settlementsOf(fills)) {
    if (seen.has(r.market)) continue;
    seen.add(r.market);
    await store.keepResult(r);
  }
}

/**
 * A witness looked at for the settles: its fills over the stretch from `start` to the present, read on from where its
 * last look stopped, a page after another while the turn's weight allows. A look that no longer reaches back to `start`
 * (a market due earlier came), or that a gap separates from it, starts again at `start`. Answers whether it reached the present.
 */
export async function lookAt(store: LeagueStore, read: Read, witness: string, look: Look | null, start: number, now: number, spend: Spend): Promise<boolean> {
  const again = !look || look.from > start || look.to < start;
  const coverFrom = again ? start : look.from;
  const caughtUp = !again && look.done;
  let from = again ? start : look.done ? Math.max(start, look.to - CURSOR_LAG_MS) : look.to;
  const seen = new Set<number>();
  for (let page = 0; ; page++) {
    if (!roomFor(spend, caughtUp && page === 0 ? STEP_MOST : PAGE_MOST)) return false;
    const list = await pageOf(read, witness, from, now, spend);
    if (!list) return false;
    await keepSettles(store, fillsOf(list), seen);
    const done = list.length < PAGE;
    if (!done) from = nextFrom(list, from);
    await store.putLook(witness, { from: coverFrom, to: done ? now : from, done });
    if (done) return true;
  }
}

/**
 * A member read on from its cursor, a page after another while the turn's weight allows: the results its settles show
 * kept, its HIP-4 buys and settles kept and, once the read reaches the present, its markets by their edge worked out
 * again. Answers whether it reached the present.
 */
export async function readMember(store: LeagueStore, read: Read, wallet: string, cursor: Cursor | null, now: number, spend: Spend): Promise<boolean> {
  let from = cursor?.from ?? now - FILLS_BACK_MS;
  const caughtUp = cursor?.done === true;
  let kept: Fill[] = [...(await store.fillsOf(wallet))];
  const seen = new Set<number>();
  for (let page = 0; ; page++) {
    if (!roomFor(spend, caughtUp && page === 0 ? STEP_MOST : PAGE_MOST)) return false;
    const list = await pageOf(read, wallet, from, now, spend);
    if (!list) return false;
    const fills = fillsOf(list);
    await keepSettles(store, fills, seen);
    kept = mergeFills(kept, fills, now - FILLS_BACK_MS);
    const done = list.length < PAGE;
    from = done ? Math.max(from, now - CURSOR_LAG_MS) : nextFrom(list, from);
    await store.putFills(wallet, kept);
    await store.putCursor(wallet, { from, at: now, done });
    if (done) {
      await workOut(store, wallet, kept, now);
      return true;
    }
  }
}

/** A member's markets by their edge, from its fills kept and the results the league read elsewhere. */
export async function workOut(store: LeagueStore, wallet: string, fills: readonly Fill[], now: number): Promise<void> {
  const markets = [...new Set(fills.filter((f) => f.dir === 'Buy').map((f) => f.market))];
  const [results, infos] = await Promise.all([store.results(markets), store.markets(markets)]);
  const dues = new Map<number, number>();
  for (const [m, info] of infos) if (info.due !== null) dues.set(m, info.due);
  const { edges, pending } = edgesOf(fills, results as ReadonlyMap<number, Result>, now, dues);
  await store.putPositions(wallet, { edges, pending, hip4: fills.length, at: now });
}

/** Whether a witness's stretch covers a market due at `due`: from `SETTLE_EARLY_MS` before it to `VOID_AFTER_MS` after. */
export const covers = (look: Look | null | undefined, due: number): boolean => !!look && look.from <= due - SETTLE_EARLY_MS && look.to >= due + VOID_AFTER_MS;

/**
 * Open markets `VOID_AFTER_MS` past their due time that every witness's stretch covers with no settle found — or
 * `GIVE_UP_MS` past it — found void: no longer open, counted for nothing.
 */
export async function voidOverdue(store: LeagueStore, witnesses: readonly string[], now: number): Promise<number> {
  const overdue = (await store.openDue()).filter(([, due]) => due + VOID_AFTER_MS <= now);
  if (!overdue.length) return 0;
  const looks = witnesses.length ? await store.looks(witnesses) : new Map<string, Look>();
  let voided = 0;
  for (const [market, due] of overdue) {
    if (voided >= VOIDS_A_TURN) break;
    const sure = now - due >= GIVE_UP_MS || witnesses.every((w) => covers(looks.get(w), due));
    if (!sure) continue;
    await store.keepResult({ market, o: null, at: now });
    voided += 1;
  }
  return voided;
}

/** `[a1, b1, a2, b2, …]`, then the longer one's rest. */
const alternate = <T>(a: readonly T[], b: readonly T[]): T[] => {
  const out: T[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
};

/** Where the witnesses' stretch starts now: before the earliest open market near or past its due time; null — none is. */
export function stretchStart(openDue: readonly (readonly [number, number])[], now: number): number | null {
  const near = openDue.filter(([, due]) => due - SETTLE_EARLY_MS <= now).map(([, due]) => due);
  return near.length ? Math.max(Math.min(...near) - SETTLE_EARLY_MS, now - GIVE_UP_MS - SETTLE_EARLY_MS) : null;
}

/**
 * A turn of reading, taken by one caller a minute: the witnesses due and the members due in turn, the least read first,
 * within `READS_A_TURN` and `TURN_WEIGHT`; then the markets now sure to be void.
 */
export async function readSome(store: LeagueStore, read: Read, witnesses: readonly string[], now: number): Promise<Turn> {
  if (!(await store.once(`turn:${Math.floor(now / 60_000)}`, 60_000))) return NO_TURN;
  const [members, openDue] = await Promise.all([store.members(), store.openDue()]);
  const start = stretchStart(openDue, now);
  const lookers = start === null ? [] : witnesses;
  const [looks, cursors] = await Promise.all([store.looks(lookers), store.cursors(members)]);
  const lookDue = (w: string) => {
    const l = looks.get(w);
    return !l || !l.done || l.from > start! || l.to < start! || now - l.to >= LOOK_EVERY_MS;
  };
  const readDue = (a: string) => {
    const c = cursors.get(a);
    return !c || !c.done || now - c.at >= READ_EVERY_MS;
  };
  // The least read first; a read that did not reach the present, before one that did.
  const witnessQueue = lookers.filter(lookDue).sort((a, b) => (looks.get(a)?.done ? 1 : 0) - (looks.get(b)?.done ? 1 : 0) || (looks.get(a)?.to ?? 0) - (looks.get(b)?.to ?? 0));
  const memberQueue = members.filter(readDue).sort((a, b) => (cursors.get(a)?.done ? 1 : 0) - (cursors.get(b)?.done ? 1 : 0) || (cursors.get(a)?.at ?? 0) - (cursors.get(b)?.at ?? 0));
  const queue = alternate(
    witnessQueue.map((a) => ({ a, witness: true })),
    memberQueue.map((a) => ({ a, witness: false })),
  ).slice(0, READS_A_TURN);
  const spend: Spend = { weight: 0, pages: 0, stopped: null };
  let reached = 0;
  for (const { a, witness } of queue) {
    if (spend.stopped) break;
    const done = witness ? await lookAt(store, read, a, looks.get(a) ?? null, start!, now, spend) : await readMember(store, read, a, cursors.get(a) ?? null, now, spend);
    if (done) reached += 1;
  }
  // After the reads: a settle read this turn has already taken its market off the open list.
  const voided = await voidOverdue(store, witnesses, now);
  return { read: reached, pages: spend.pages, weight: spend.weight, stopped: spend.stopped, voided };
}
