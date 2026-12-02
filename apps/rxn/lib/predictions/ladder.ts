/**
 * The ladder in Demo: the engine's ladder bot (`engine/bots/ladder.ts`) on one of Hyperliquid's short price questions,
 * with paper orders on the live book. No wallet, no key, nothing sent: the run is a record in this browser — its paper
 * orders, what they bought, and, once the market closes, which side it went to and what the run comes to with the fees a
 * live run would pay. Every figure is the engine's; this module only carries the record from one look at the book to the
 * next.
 *
 * What the paper cannot know is said, not guessed: an order stands in no queue, so it fills only when the market comes to
 * it (`ladderPaperFills`); and the result is read off the underlying's price at the close, left unsaid where that price
 * is at the level (`ladderResultOf`).
 *
 * Demo behaves as a live run would where it matters most: orders rest on the venue, not in the page. While nobody looks —
 * the page shut, the machine asleep — they stand, and on the way back those the market came to are bought at their own
 * prices, and the run says so: how long, how many, at what prices, for how much (`away`). Shut through the close, nothing
 * took them off: the side that lost is bought whole (`ladderCloseFills`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import {
  LADDER,
  ladderBooks,
  ladderCloseFills,
  ladderFromBudget,
  ladderLeft,
  ladderOpening,
  ladderPaperFills,
  ladderPlan,
  ladderProblem,
  ladderRoom,
  ladderRestingUsd,
  ladderResultOf,
  ladderSpent,
  ladderSummary,
  type LadderBook,
  type LadderFill,
  type LadderParams,
  type LadderPlace,
  type LadderProblem,
  type LadderResting,
  type LadderResult,
  type LadderSummary,
  type LadderTop,
} from '../../engine/bots/ladder.ts';
import { isAggEvent } from './agg-event.ts';
import { isFast } from './fast.ts';
import type { PredictionEvent } from './hip4.ts';

export const LADDER_STORE_KEY = 'rxn.practice.predictions.ladder.v1';
/** A market must have at least this long before its last stretch for a ladder to start on it. */
export const LADDER_LEAD_MS = 60_000;
/**
 * A gap between two looks at the book longer than this is time nobody looked: the page shut, the machine asleep, the
 * socket silent. Well over a minute: a tab out of sight has its timers slowed to one a minute, and that is the run going
 * slowly, not away.
 */
export const LADDER_AWAY_MS = 180_000;

/**
 * A book older than this is not the market now. On outcome markets the socket brings a whole book about every 8.1 s,
 * at most 8.5 s apart, quiet or busy — again whether or not it changed (measured live on mainnet, 11.11.2026).
 * Thirty seconds without one — over three
 * books missed — is a socket that went quiet, not a quiet market.
 * Such a book is no look at all (`ladder-loop.ts`); and in the last stretch, orders unseen for longer than this have
 * stood — the next book says what they bought before they come off.
 */
export const LADDER_BOOK_AGE_MS = 30_000;
/** How many times the price at the close is asked for before the run ends without a result. */
export const LADDER_RESULT_TRIES = 6;

export type LadderRunFill = LadderFill & Readonly<{ at: number }>;

export type LadderRun = Readonly<{
  v: 1;
  /** The event (`o<outcome>`), its question as the tab says it, and its two sides. */
  event: string;
  title: string;
  yes: Readonly<{ coin: string; label: string }>;
  no: Readonly<{ coin: string; label: string }>;
  feeScale: number | null;
  /** The market the question follows and the level to beat. */
  underlying: string;
  target: number;
  closesAt: number;
  startedAt: number;
  /** The one sum: this market's budget and the day's. */
  budgetUsd: number;
  /** What the day's earlier runs took. */
  dayElsewhereUsd: number;
  resting: readonly LadderResting[];
  fills: readonly LadderRunFill[];
  /** Orders placed and taken off so far: what a live run would have sent. */
  placed: number;
  cancelled: number;
  /** Stopped by the person: nothing rests, the shares wait for settlement. */
  stopped: boolean;
  /** The last look at the book. */
  lastAt: number;
  /**
   * The last stretch nobody looked while orders stood: from the last look to the way back (`to` — the stamp of what
   * filled on it). `throughClose` — the way back was after the close, with nothing having taken the orders off.
   */
  away: Readonly<{ from: number; to: number; throughClose: boolean }> | null;
  /** Times the price at the close was asked for. */
  tries: number;
  /** The last look placed nothing because one side had no room — the other at 99¢ and over (`ladderPlan`, «ONE_SIDED»). */
  oneSided: boolean;
  ended: Readonly<{ at: number; result: LadderResult | null; price: number | null }> | null;
}>;

/**
 * The last run that ended, as the start shows it: its question, its sides, what it bought — each side's shares
 * by price — and which side won. No figure is kept: the screen asks the engine (`ladderSummary`) what it came to, so a
 * loss reads as the engine says it, as plainly as a gain.
 */
export type LadderLast = Readonly<{
  title: string;
  yes: string;
  no: string;
  feeScale: number | null;
  endedAt: number;
  result: LadderResult | null;
  fills: readonly LadderFill[];
}>;

/** What this browser keeps: the run, what the day's finished runs took, and the last run that ended (`last`, once there is one). */
export type LadderRecord = Readonly<{ v: 1; run: LadderRun | null; day: Readonly<{ date: string; spentUsd: number }>; last?: LadderLast }>;

/** A run that ended, kept as the last one: its fills summed by side and price — a long run stays a short record. */
export function ladderLastOf(run: LadderRun): LadderLast | null {
  if (!run.ended) return null;
  const sums = new Map<string, LadderFill>();
  for (const f of run.fills) {
    const key = `${f.side}@${f.price}`;
    const had = sums.get(key);
    sums.set(key, { side: f.side, price: f.price, shares: (had?.shares ?? 0) + f.shares });
  }
  return { title: run.title, yes: run.yes.label, no: run.no.label, feeScale: run.feeScale, endedAt: run.ended.at, result: run.ended.result, fills: [...sums.values()] };
}

/** The UTC day of a moment: «2026-11-10». */
export const ladderDay = (at: number): string => new Date(at).toISOString().slice(0, 10);
export const emptyLadder = (now: number): LadderRecord => ({ v: 1, run: null, day: { date: ladderDay(now), spentUsd: 0 } });

/** The questions a ladder can stand on: Hyperliquid's own short price questions, with time left before the last stretch — the soonest first. */
export function ladderMarkets(events: readonly PredictionEvent[], now: number): readonly PredictionEvent[] {
  return events
    .filter((e) => !isAggEvent(e) && isFast(e, now) && e.markets.length === 1 && e.closesAt! - now > LADDER.stopBeforeMinMs + LADDER_LEAD_MS)
    .sort((a, b) => a.closesAt! - b.closesAt! || a.id.localeCompare(b.id));
}

/** The engine's ladder for a run: the one sum over every cent, as `ladderFromBudget` sets it. */
export function ladderParams(run: Pick<LadderRun, 'yes' | 'no' | 'feeScale' | 'budgetUsd'>): LadderParams {
  return ladderFromBudget({ yes: run.yes.coin, no: run.no.coin, feeScale: run.feeScale }, run.budgetUsd);
}

export type LadderStartProblem = LadderProblem | 'NO_MARKET' | 'DAY_SPENT' | 'ONE_SIDED';

/** The side's top the screen has, or — for a market it has not opened — its middle as the list says it. */
type TopsOf = (market: PredictionEvent['markets'][number]) => Readonly<{ yes: LadderTop | null; no: LadderTop | null }>;

/**
 * The market the start offers first: the one named, if it is still listed; else the soonest with room for a ladder on
 * both sides (`ladderRoom`) — the soonest question is often decided already, one side at 99¢ — else the soonest.
 */
export function pickLadderMarket(markets: readonly PredictionEvent[], picked: string | null, topsOf: TopsOf): PredictionEvent | null {
  const named = markets.find((e) => e.id === picked);
  if (named) return named;
  const room = (e: PredictionEvent) => {
    const market = e.markets[0];
    return !!market && ladderRoom(ladderFromBudget({ yes: market.yes.coin, no: market.no.coin, feeScale: market.feeScale }, LADDER_ROOM_BUDGET), topsOf(market)).both;
  };
  return markets.find(room) ?? markets[0] ?? null;
}

/** The ladder's dearest rung: a side at this price or over leaves the other no room (`ladderRoom`). */
export const LADDER_HIGH = ladderFromBudget({ yes: '', no: '', feeScale: null }, 0).high;

/** Any sum a ladder runs on: room on the book does not depend on it. */
const LADDER_ROOM_BUDGET = 1_000;

/** A market's tops from its middle, where its book is not read: a bid and an ask at the middle. */
export const topsFromMid = (mid: number | null): Readonly<{ yes: LadderTop | null; no: LadderTop | null }> => (typeof mid === 'number' && mid > 0 && mid < 1 ? { yes: { bid: mid, ask: mid }, no: null } : { yes: null, no: null });

/** What the day's finished runs took, as of `now`: yesterday's are not today's. */
export function daySpent(record: LadderRecord, now: number): number {
  return record.day.date === ladderDay(now) ? record.day.spentUsd : 0;
}

/** A new run on `event` with `budgetUsd`, or why not. */
export function startLadder(record: LadderRecord, event: PredictionEvent | null, budgetUsd: number, now: number): Readonly<{ record: LadderRecord; problem: null }> | Readonly<{ record: LadderRecord; problem: LadderStartProblem }> {
  const market = event?.markets[0];
  if (!event || !market || ladderMarkets([event], now).length === 0) return { record, problem: 'NO_MARKET' };
  const elsewhere = daySpent(record, now);
  const seed = { yes: { coin: market.yes.coin, label: market.yes.label }, no: { coin: market.no.coin, label: market.no.label }, feeScale: market.feeScale, budgetUsd };
  const problem = ladderProblem(ladderParams(seed));
  if (problem) return { record, problem };
  /* The day's budget is the same sum: what earlier runs took of it leaves no room for a rung on each side. */
  if (elsewhere > 0 && ladderProblem(ladderParams({ ...seed, budgetUsd: budgetUsd - elsewhere })) !== null) return { record, problem: 'DAY_SPENT' };
  const run: LadderRun = {
    v: 1,
    event: event.id,
    title: event.title,
    ...seed,
    underlying: event.subject.underlying!,
    target: event.subject.target!,
    closesAt: event.closesAt!,
    startedAt: now,
    dayElsewhereUsd: elsewhere,
    resting: [],
    fills: [],
    placed: 0,
    cancelled: 0,
    stopped: false,
    lastAt: now,
    away: null,
    tries: 0,
    oneSided: false,
    ended: null,
  };
  return { record: { v: 1, run, day: { date: ladderDay(now), spentUsd: elsewhere }, ...(record.last ? { last: record.last } : {}) }, problem: null };
}

/** The ladder a sum would stand as on a question right now, by its book's top — before anything is started — or why it cannot start. */
export function previewLadder(record: LadderRecord, event: PredictionEvent | null, budgetUsd: number, tops: Readonly<{ yes: LadderTop | null; no: LadderTop | null }>, now: number): Readonly<{ problem: LadderStartProblem | null; rungs: readonly LadderPlace[]; opening: ReturnType<typeof ladderOpening> }> {
  const out = startLadder(record, event, budgetUsd, now);
  const run = out.record.run;
  if (out.problem || !run) return { problem: out.problem ?? 'NO_MARKET', rungs: [], opening: ladderOpening([], null) };
  const plan = ladderPlan(ladderParams(run), { tops, resting: [], fills: [], dayElsewhereUsd: run.dayElsewhereUsd, msToClose: run.closesAt - now, settled: false });
  /* One side at 99¢ and over: no ladder stands here — said before the start, not found out after it. */
  if (plan.wait === 'ONE_SIDED') return { problem: 'ONE_SIDED', rungs: [], opening: ladderOpening([], null) };
  const rungs = plan.place;
  /* What the first rungs come to, both ways — the engine's figures, said before the start. */
  return { problem: null, rungs, opening: ladderOpening(rungs, run.feeScale) };
}

/**
 * One look at the book: paper orders the market came to are filled, then the engine says what stays, what comes off and
 * what is placed. With no book read the run is as it was — the look did not happen — except in the last stretch, where
 * the engine takes the orders off whatever the book says.
 *
 * Orders stand whether or not anyone looks. After a stretch nobody did (`LADDER_AWAY_MS`), those the market came to are
 * bought at their own prices — in the last stretch too, since nothing took them off — and the stretch is kept (`away`),
 * so the screen can say what it cost.
 */
export function stepLadder(run: LadderRun, books: Readonly<{ yes: LadderBook | null; no: LadderBook | null }>, now: number): LadderRun {
  /* Stopped, nothing rests: there is nothing to look at until the close. */
  if (run.ended || run.stopped) return run;
  const params = ladderParams(run);
  const msToClose = run.closesAt - now;
  const last = msToClose <= params.stopBeforeMs;
  /* Away: so long unseen that the screen says so. Unseen: longer than a book may be old — orders stood, whatever the reason. */
  const stood = now - run.lastAt > LADDER_AWAY_MS && run.resting.length > 0;
  const unseen = now - run.lastAt > LADDER_BOOK_AGE_MS && run.resting.length > 0;
  const blind = books.yes === null && books.no === null;
  /* No book: the look did not happen. In the last stretch, orders unseen for a while are not taken off blind: the book is waited for — it says what they bought. */
  if (blind && (!last || unseen)) return run;
  const read = ladderBooks(books);
  /* What rested until this look and the book came to is bought — in the last stretch too: the orders come off after it, not before. */
  const paper = ladderPaperFills(run.resting, read.asks);
  const fills = [...run.fills, ...paper.fills.map((f) => ({ side: f.side, price: f.price, shares: f.shares, at: now }))];
  const plan = ladderPlan(params, { tops: read.tops, resting: paper.resting, fills, dayElsewhereUsd: run.dayElsewhereUsd, msToClose, settled: false });
  const off = new Set(plan.cancel.map((c) => c.id));
  const resting = [...paper.resting.filter((o) => !off.has(o.id)), ...plan.place.map((o) => ({ id: o.key, side: o.side, price: o.price, shares: o.shares }))];
  return { ...run, lastAt: now, away: stood ? { from: run.lastAt, to: now, throughClose: false } : run.away, fills, resting, placed: run.placed + plan.place.length, cancelled: run.cancelled + plan.cancel.length, oneSided: plan.wait === 'ONE_SIDED' };
}

/** «Stop»: every paper order off; what was bought waits for settlement. */
export function stopLadder(run: LadderRun, now: number): LadderRun {
  if (run.ended || run.stopped) return run;
  return { ...run, stopped: true, resting: [], cancelled: run.cancelled + run.resting.length, lastAt: now };
}

/**
 * After the close: the result from the underlying's price there (`price`; null — not read this time). The run ends once
 * the price is read — with the side it says, or unsaid at the level — or after `LADDER_RESULT_TRIES` reads that failed.
 *
 * Orders still resting here stood through the close: nobody looked in the last stretch to take them off. Those of the
 * side that lost are bought whole (`ladderCloseFills`); the rest lapse with the market.
 */
export function settleLadder(run: LadderRun, price: number | null, now: number): LadderRun {
  if (run.ended || now < run.closesAt) return run;
  const tries = run.tries + 1;
  if (price === null && tries < LADDER_RESULT_TRIES) return { ...run, tries };
  const result = ladderResultOf(price, run.target);
  const bought = ladderCloseFills(run.resting, result);
  const fills = [...run.fills, ...bought.map((f) => ({ side: f.side, price: f.price, shares: f.shares, at: now }))];
  const away = run.resting.length > 0 ? { from: run.lastAt, to: now, throughClose: true } : run.away;
  return { ...run, fills, resting: [], cancelled: run.cancelled + run.resting.length - bought.length, lastAt: now, away, tries, ended: { at: now, result, price } };
}

/**
 * The record once its run is put away («New run», «Discard»): what the run took stays counted to the day it was bought
 * on — a run started before midnight UTC counts its fills after midnight to the new day.
 */
export function clearLadder(record: LadderRecord, now: number): LadderRecord {
  const run = record.run;
  if (!run) return record;
  const today = ladderDay(now);
  const spentUsd = (record.day.date === today ? record.day.spentUsd : 0) + ladderSpent(run.fills.filter((f) => ladderDay(f.at) === today));
  /* A run that ended is the last one now; one discarded before its result leaves the last as it was. */
  const last = ladderLastOf(run) ?? record.last;
  return { v: 1, run: null, day: { date: today, spentUsd }, ...(last ? { last } : {}) };
}

export type LadderPhase = 'quoting' | 'waiting' | 'oneSided' | 'closing' | 'stopped' | 'settling' | 'settled';

/** The last stretch nobody looked while orders stood, as the screen says it: how long, and what filled on the way back. */
export type LadderAway = Readonly<{ minutes: number; throughClose: boolean; count: number; high: number | null; low: number | null; spentUsd: number }>;

export type LadderView = Readonly<{
  phase: LadderPhase;
  restingCount: number;
  restingUsd: number;
  spentUsd: number;
  /** What the run may still place: the engine's `ladderLeft` — the sum less this run, and less what the day's earlier runs took. */
  leftUsd: number;
  summary: LadderSummary;
  away: LadderAway | null;
}>;

function awayOf(run: LadderRun): LadderAway | null {
  if (!run.away) return null;
  const fills = run.fills.filter((f) => f.at === run.away!.to);
  const prices = fills.map((f) => f.price);
  return { minutes: Math.max(1, Math.round((run.away.to - run.away.from) / 60_000)), throughClose: run.away.throughClose, count: fills.length, high: prices.length ? Math.max(...prices) : null, low: prices.length ? Math.min(...prices) : null, spentUsd: ladderSpent(fills) };
}

/** A run as the screen says it. */
export function ladderView(run: LadderRun, now: number): LadderView {
  const params = ladderParams(run);
  const restingUsd = ladderRestingUsd(run.resting);
  const spentUsd = ladderSpent(run.fills);
  const phase: LadderPhase = run.ended ? 'settled' : now >= run.closesAt ? 'settling' : run.stopped ? 'stopped' : run.closesAt - now <= params.stopBeforeMs ? 'closing' : run.resting.length > 0 ? 'quoting' : run.oneSided ? 'oneSided' : 'waiting';
  return { phase, restingCount: run.resting.length, restingUsd, spentUsd, leftUsd: ladderLeft(params, { spentUsd, restingUsd, dayElsewhereUsd: run.dayElsewhereUsd }), summary: ladderSummary(run.fills, run.feeScale, run.ended?.result ?? null), away: awayOf(run) };
}

export type LadderRung = Readonly<{ price: number; shares: number; state: 'resting' | 'bought' }>;

/** A run's rungs as the screen draws them: each side's, the dearest first — what rests and what was bought. */
export function ladderRungs(run: Pick<LadderRun, 'resting' | 'fills'>): Readonly<{ yes: readonly LadderRung[]; no: readonly LadderRung[] }> {
  const of = (side: 'yes' | 'no'): LadderRung[] => {
    const bought = new Map<number, number>();
    for (const f of run.fills) if (f.side === side) bought.set(f.price, (bought.get(f.price) ?? 0) + f.shares);
    return [...[...bought].map(([price, shares]) => ({ price, shares, state: 'bought' as const })), ...run.resting.filter((o) => o.side === side).map((o) => ({ price: o.price, shares: o.shares, state: 'resting' as const }))].sort((a, b) => b.price - a.price || (a.state === 'bought' ? -1 : 1));
  };
  return { yes: of('yes'), no: of('no') };
}

/** The underlying's price at the close from its one-minute candles (`candleSnapshot`): the close of the last minute that ended by then. Null for anything else. */
export function closePriceOf(body: unknown, closesAt: number): number | null {
  if (!Array.isArray(body)) return null;
  let best: Readonly<{ t: number; p: number }> | null = null;
  for (const raw of body as unknown[]) {
    const c = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const t = Number(c?.t);
    const p = Number(c?.c);
    /* A minute that opened within the last one before the close: an older candle says nothing of the close. */
    if (!Number.isFinite(t) || !Number.isFinite(p) || !(p > 0) || t >= closesAt || t < closesAt - 2 * 60_000) continue;
    if (!best || t > best.t) best = { t, p };
  }
  return best?.p ?? null;
}

/* ------------------------------------------------------------------ this browser's record */

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const COIN = /^#\d{1,15}$/;
const side = (v: unknown): v is Readonly<{ coin: string; label: string }> => !!v && typeof v === 'object' && COIN.test(String((v as { coin?: unknown }).coin)) && typeof (v as { label?: unknown }).label === 'string';
const order = (v: unknown): v is LadderResting => !!v && typeof v === 'object' && typeof (v as LadderResting).id === 'string' && ((v as LadderResting).side === 'yes' || (v as LadderResting).side === 'no') && finite((v as LadderResting).price) && (v as LadderResting).price > 0 && (v as LadderResting).price < 1 && Number.isSafeInteger((v as LadderResting).shares) && (v as LadderResting).shares > 0;
const fill = (v: unknown): v is LadderRunFill => order({ ...(v as object), id: '' }) && finite((v as LadderRunFill).at);

function runOf(raw: unknown): LadderRun | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r || r.v !== 1 || typeof r.event !== 'string' || typeof r.title !== 'string' || !side(r.yes) || !side(r.no) || typeof r.underlying !== 'string') return null;
  if (![r.target, r.closesAt, r.startedAt, r.budgetUsd, r.dayElsewhereUsd, r.placed, r.cancelled, r.lastAt, r.tries].every((v) => finite(v) && v >= 0)) return null;
  if (!Array.isArray(r.resting) || !r.resting.every(order) || !Array.isArray(r.fills) || !r.fills.every(fill)) return null;
  const e = r.ended && typeof r.ended === 'object' ? (r.ended as Record<string, unknown>) : null;
  const ended = e && finite(e.at) ? { at: e.at, result: e.result === 'yes' || e.result === 'no' ? (e.result as LadderResult) : null, price: finite(e.price) ? e.price : null } : null;
  const a = r.away && typeof r.away === 'object' ? (r.away as Record<string, unknown>) : null;
  const away = a && finite(a.from) && finite(a.to) && a.to >= a.from ? { from: a.from, to: a.to, throughClose: a.throughClose === true } : null;
  const run: LadderRun = {
    v: 1,
    event: r.event,
    title: r.title,
    yes: { coin: r.yes.coin, label: r.yes.label },
    no: { coin: r.no.coin, label: r.no.label },
    feeScale: finite(r.feeScale) ? r.feeScale : null,
    underlying: r.underlying,
    target: r.target as number,
    closesAt: r.closesAt as number,
    startedAt: r.startedAt as number,
    budgetUsd: r.budgetUsd as number,
    dayElsewhereUsd: r.dayElsewhereUsd as number,
    resting: r.resting.map((o) => ({ id: o.id, side: o.side, price: o.price, shares: o.shares })),
    fills: r.fills.map((f) => ({ side: f.side, price: f.price, shares: f.shares, at: f.at })),
    placed: r.placed as number,
    cancelled: r.cancelled as number,
    stopped: r.stopped === true,
    lastAt: r.lastAt as number,
    away,
    tries: r.tries as number,
    oneSided: r.oneSided === true,
    ended,
  };
  /* A record that could not run is not one: its sum must be a ladder's. */
  return ladderProblem(ladderParams(run)) === null ? run : null;
}

/** The last run as kept, read back defensively: anything off is no last run at all. */
function lastOf(raw: unknown): LadderLast | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!r || typeof r.title !== 'string' || typeof r.yes !== 'string' || typeof r.no !== 'string' || !finite(r.endedAt)) return null;
  if (!Array.isArray(r.fills) || r.fills.length > 400 || !r.fills.every((f) => order({ ...(f as object), id: '' }))) return null;
  return {
    title: r.title,
    yes: r.yes,
    no: r.no,
    feeScale: finite(r.feeScale) ? r.feeScale : null,
    endedAt: r.endedAt,
    result: r.result === 'yes' || r.result === 'no' ? r.result : null,
    fills: (r.fills as LadderFill[]).map((f) => ({ side: f.side, price: f.price, shares: f.shares })),
  };
}

/** What this browser kept, read back defensively: a damaged or foreign record is dropped, never trusted. */
export function readLadder(raw: string | null, now: number): LadderRecord {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const p = parsed && typeof parsed === 'object' && (parsed as { v?: unknown }).v === 1 ? (parsed as Record<string, unknown>) : null;
    if (!p) return emptyLadder(now);
    const d = p.day && typeof p.day === 'object' ? (p.day as Record<string, unknown>) : null;
    const day = d && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && finite(d.spentUsd) && d.spentUsd >= 0 ? { date: d.date, spentUsd: d.spentUsd } : emptyLadder(now).day;
    const last = lastOf(p.last);
    return { v: 1, run: runOf(p.run), day, ...(last ? { last } : {}) };
  } catch {
    return emptyLadder(now);
  }
}
