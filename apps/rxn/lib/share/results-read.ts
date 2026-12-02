/**
 * What a results card reads: an account's own public record on Hyperliquid, straight from the browser — reads
 * only, the same any explorer makes — or the practice journal kept in this browser. The figures are the engine's reading
 * of it (`engine/dexes.ts` `parseDexFills`, `engine/funding.ts` `parseUserFunding`); this module only fetches, pages and
 * marks which of RXN's algorithms placed each fill (`lib/algo-tags.ts`, a TWAP's slices by Hyperliquid's own list).
 *
 * Weight (1 200 a minute for one address of the internet): the fills, a page of 2 000 at ≈ 20 + 1 for each 20 (at most
 * five pages — Hyperliquid serves the last 10 000 fills); the TWAP slices (20); the account's value over time (20); funding
 * from the period's start, a page of 500 at a time, at most `FUNDING_PAGES`. A period switch reads only funding it lacks.
 *
 * `fillsOf`, `twapIdsOf`, `windowOf`, `practiceRecordOf` are pure (`results.test.mjs`); the rest fetch.
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseDexFills } from '../../engine/dexes.ts';
import { parseUserFunding } from '../../engine/funding.ts';
import { protectiveOf } from '../agents/tag.ts';
import { algoOfCloid, TAGS_SINCE, type AlgoKind } from '../algo-tags.ts';
import { fromLiveFills, fromPracticeLines, liveFillId, type PracticeLine } from './trades.ts';
import { DAY_MS, PERIOD_MS, type FundingRow, type Period, type ResultsFill } from './results.ts';

export type Info = (body: unknown) => Promise<unknown>;

/** Hyperliquid answers `userFillsByTime` 2 000 at a time, and keeps an account's last 10 000. */
export const FILL_PAGE = 2_000;
export const FILLS_KEPT = 10_000;
export const FUNDING_PAGE = 500;
/**
 * Funding pages a period may read: 20 × 500 hours of a market — a month of fourteen markets held at once, ≈ 900 of the
 * 1 200 weight a minute. Past them the card says «funding in part» (`readPeriodFunding`).
 */
export const FUNDING_PAGES = 20;

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/**
 * The fills of `userFillsByTime` pages, as the engine reads them, each marked with the algorithm that placed it: its
 * `cloid` (a grid, a chase, a scale) or, by its order and trade, a TWAP's slice. Each also says whether it took from the
 * book (`crossed`) and whether it was the Guard's (its `cloid` tagged «rxnguard», `protectiveOf` in `lib/agents/tag.ts`).
 */
export function fillsOf(pages: readonly unknown[], twap: ReadonlySet<string> = new Set()): ResultsFill[] {
  return readFills(pages, twap).fills;
}

/** The fills, and how many perp fills the engine left out (a fee paid in another token than USDC is not dollars). */
export function readFills(pages: readonly unknown[], twap: ReadonlySet<string> = new Set()): Readonly<{ fills: ResultsFill[]; skipped: number }> {
  let skipped = 0;
  const seen = new Set<string>();
  const out: ResultsFill[] = [];
  for (const body of pages) {
    const parsed = parseDexFills(body);
    if (!parsed || !Array.isArray(body)) continue;
    skipped += body.filter((f) => {
      const r = record(f);
      return r && typeof r.coin === 'string' && !/[/@]/.test(r.coin) && typeof r.feeToken === 'string' && r.feeToken !== 'USDC';
    }).length;
    // The engine's reading drops the `cloid` and `crossed`: the raw fills say them, by the same order, trade and time.
    const tags = new Map<string, Readonly<{ algo: AlgoKind | null; taker: boolean | null; guard: boolean; order: number | null }>>();
    for (const raw of body) {
      const f = record(raw);
      if (!f) continue;
      const order = Number(f.oid);
      tags.set(liveFillId({ orderId: order, tradeId: Number(f.tid), time: Number(f.time) }), { algo: algoOfCloid(f.cloid), taker: typeof f.crossed === 'boolean' ? f.crossed : null, guard: protectiveOf(typeof f.cloid === 'string' ? f.cloid : null) === 'guard', order: Number.isFinite(order) ? order : null });
    }
    for (const f of fromLiveFills(parsed)) {
      if (seen.has(f.id)) continue;
      seen.add(f.id);
      const tag = tags.get(f.id);
      const algo = twap.has(twapKey(f.id)) ? 'twap' : (tag?.algo ?? null);
      out.push({ ...f, algo, taker: tag?.taker ?? null, guard: tag?.guard ?? false, order: tag?.order ?? null });
    }
  }
  return { fills: out.sort((a, b) => a.time - b.time), skipped };
}

/** A fill's order and trade: what a TWAP's slice and the same fill in `userFillsByTime` share. */
const twapKey = (fillId: string) => fillId.split(':').slice(0, 2).join(':');

/** `userTwapSliceFills`: the order and trade of each slice of the account's TWAPs. */
export function twapIdsOf(body: unknown): Set<string> {
  const out = new Set<string>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    const fill = record(record(raw)?.fill);
    if (fill && Number.isFinite(Number(fill.oid)) && Number.isFinite(Number(fill.tid))) out.add(`${Number(fill.oid)}:${Number(fill.tid)}`);
  }
  return out;
}

/** Hyperliquid's `portfolio` window of a period: the whole account's value over it (perps, spot and vaults, as its page). */
const WINDOW: Readonly<Record<Period, string>> = { '24h': 'day', '7d': 'week', '30d': 'month', all: 'allTime' };

/** The account's value points over a period, `[ms, value]` oldest first; null when the answer has no such window. */
export function windowOf(body: unknown, period: Period): readonly (readonly [number, number])[] | null {
  if (!Array.isArray(body)) return null;
  for (const entry of body) {
    if (!Array.isArray(entry) || entry[0] !== WINDOW[period]) continue;
    const history = record(entry[1])?.accountValueHistory;
    if (!Array.isArray(history)) return null;
    const out: [number, number][] = [];
    for (const p of history) {
      const t = Array.isArray(p) ? Number(p[0]) : Number.NaN;
      const v = Array.isArray(p) ? Number(p[1]) : Number.NaN;
      if (Number.isFinite(t) && Number.isFinite(v)) out.push([t, v]);
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
  return null;
}

/** What the live record holds once read: every fill it serves, and how far back they reach. */
export type LiveRecord = Readonly<{
  fills: readonly ResultsFill[];
  /** The record starts here: 0 when every fill of the account was read, else the oldest fill read. */
  readFrom: number;
  /** The `portfolio` answer, read once. */
  portfolio: unknown;
  /** Hyperliquid's list of TWAP slices is its newest 2 000: a TWAP's record starts at its oldest then (0 — whole). */
  twapFrom: number;
  /** Perp fills left out: their fee was paid in another token than USDC. */
  skipped: number;
  at: number;
}>;

/** An account's fills (every page Hyperliquid serves), its TWAPs' slices and its value over time. */
export async function readLive(user: string, info: Info, now: number = Date.now()): Promise<LiveRecord> {
  const address = user.toLowerCase();
  const pages: unknown[] = [];
  let from = 0;
  let total = 0;
  let full = false;
  for (let i = 0; i < FILLS_KEPT / FILL_PAGE; i += 1) {
    const body = await info({ type: 'userFillsByTime', user: address, startTime: from, endTime: now, aggregateByTime: false });
    if (!Array.isArray(body)) throw new Error('fills');
    pages.push(body);
    total += body.length;
    full = body.length >= FILL_PAGE;
    if (!full) break;
    // The next page starts at the last fill's very millisecond: one order filled against many makers shares it (read
    // twice, counted once — `readFills`). A page all of one millisecond cannot move on.
    const last = Math.max(...body.map((f) => Number(record(f)?.time)).filter(Number.isFinite));
    if (!Number.isFinite(last) || last <= from) break;
    from = last;
  }
  const [slices, portfolio] = await Promise.all([info({ type: 'userTwapSliceFills', user: address }).catch(() => null), info({ type: 'portfolio', user: address }).catch(() => null)]);
  const { fills, skipped } = readFills(pages, twapIdsOf(slices));
  // The record is whole only when Hyperliquid's list did not run out: past its last 10 000 fills, older ones are gone.
  const whole = !full && total < FILLS_KEPT;
  const sliceTimes = Array.isArray(slices) ? slices.map((x) => Number(record(record(x)?.fill)?.time)).filter(Number.isFinite) : [];
  const twapFrom = sliceTimes.length >= FILL_PAGE ? Math.min(...sliceTimes) : 0;
  return { fills, readFrom: whole ? 0 : (fills[0]?.time ?? now), portfolio, twapFrom, skipped, at: now };
}

/** Funding over `[from, until]`, a page at a time, at most `pages`; `partial` — the pages ran out before `until`. */
export async function readFunding(user: string, info: Info, from: number, until: number = Date.now(), pages: number = FUNDING_PAGES): Promise<Readonly<{ rows: readonly FundingRow[]; partial: boolean; used: number }>> {
  const bodies: unknown[] = [];
  let at = from;
  let partial = false;
  for (let i = 0; i < pages; i += 1) {
    const body = await info({ type: 'userFunding', user: user.toLowerCase(), startTime: at, endTime: until });
    if (!Array.isArray(body)) throw new Error('funding');
    bodies.push(body);
    if (body.length < FUNDING_PAGE) break;
    // A full page means more may follow: unless the next page can be read, the read is in part.
    partial = true;
    const last = Math.max(...body.map((r) => Number(record(r)?.time)).filter(Number.isFinite));
    if (!Number.isFinite(last) || last <= at) break;
    at = last;
    if (i < pages - 1) partial = false;
  }
  const seen = new Set<string>();
  const rows: FundingRow[] = [];
  for (const body of bodies) {
    for (const r of parseUserFunding(body) ?? []) {
      const key = `${r.time}:${r.coin}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ time: r.time, coin: r.coin, usd: r.usdc });
    }
  }
  rows.sort((a, b) => a.time - b.time);
  return { rows, partial, used: bodies.length };
}

/**
 * A period's funding: its own span first, from its start to now — what its result holds — then, with the pages left, back
 * to the opening of the earliest trade it closes, for that trade's win. `partial` — the span's own read ran out (the card
 * says «funding in part»); `winsPartial` — only the reach back did (the win rate is then not said).
 */
export async function readPeriodFunding(user: string, info: Info, start: number, opened: number | null, now: number = Date.now()): Promise<Readonly<{ rows: readonly FundingRow[]; partial: boolean; winsPartial: boolean; start: number; opened: number | null }>> {
  const main = await readFunding(user, info, start, now);
  if (opened === null || opened >= start) return { rows: main.rows, partial: main.partial, winsPartial: false, start, opened };
  const left = FUNDING_PAGES - main.used;
  if (left <= 0) return { rows: main.rows, partial: main.partial, winsPartial: true, start, opened };
  const back = await readFunding(user, info, opened, start - 1, left);
  return { rows: [...back.rows, ...main.rows], partial: main.partial, winsPartial: back.partial, start, opened };
}

/** Where an algorithm's record starts: chase and scale tags from their day, a TWAP's slices from Hyperliquid's list. */
export function algoFrom(scope: string, live: Pick<LiveRecord, 'readFrom' | 'twapFrom'>): number {
  if (scope === 'chase' || scope === 'scale') return Math.max(live.readFrom, TAGS_SINCE);
  if (scope === 'twap') return Math.max(live.readFrom, live.twapFrom);
  return live.readFrom;
}

/** Where a period's funding starts reading: its own start, or for «all» the record's first fill. */
export function fundingFrom(period: Period, now: number, firstAt: number | null): number {
  const ms = PERIOD_MS[period];
  return ms === null ? Math.max(0, (firstAt ?? now) - DAY_MS) : now - ms;
}

/* ------------------------------------------------------------ practice -- */

/** The practice account as this browser keeps it (`lib/practice/store.ts`): its start, its journal, what was cut from it. */
export type PracticeState = Readonly<{
  start: number;
  since: number;
  ledger: readonly (PracticeLine & Readonly<{ realised: string; fee: string }>)[];
  carried: Readonly<{ realised: number; fees: number; funding: number }>;
}>;

/**
 * The practice journal as a record: its fills, its funding, how far back it reaches — the journal keeps its newest
 * lines, and what was cut only as sums — and the balance when a moment came: the start, with every line before it.
 */
export function practiceRecordOf(state: PracticeState): Readonly<{ fills: readonly ResultsFill[]; funding: readonly FundingRow[]; readFrom: number; balanceAt: (at: number) => number }> {
  const fills = fromPracticeLines(state.ledger).map((f) => ({ ...f, algo: null }));
  const funding = state.ledger.filter((e) => e.what === 'funding').map((e) => ({ time: e.t, coin: e.coin, usd: Number(e.realised) }));
  const cut = state.carried.realised !== 0 || state.carried.fees !== 0 || state.carried.funding !== 0;
  // Whole since the account began (0: nothing before it was cut), or from its oldest kept line.
  const readFrom = cut ? (state.ledger[0]?.t ?? state.since) : 0;
  const carriedNet = state.carried.realised - state.carried.fees - state.carried.funding;
  const balanceAt = (at: number) => {
    let balance = state.start + carriedNet;
    for (const e of state.ledger) {
      if (e.t >= at) break;
      balance += e.what === 'funding' ? Number(e.realised) : Number(e.realised) - Number(e.fee);
    }
    return balance;
  };
  return { fills, funding, readFrom, balanceAt };
}
