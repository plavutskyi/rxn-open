import { followStart, followTerms, gridFollow, type FollowMove } from '../../engine/grid-range.ts';
import { gridInventory, gridNet, gridRules, gridStart, gridStopReason, gridSync, gridUnrealised, type GridPlan, type GridSpacing } from '../trading/algo/grid.ts';
import { formatPrice } from '../market/hyperliquid.ts';
import { useMarket } from '../market/store.ts';
import type { PracticeBook } from './book.ts';
import { botClose, bookSettling, cancelGridLine, liveBook, pageAllowsBatch, placeGridOrder, say, syncRules, tell } from './engine.ts';
import { gridAfterTrades, gridOn, gridWriter, isGridLine, putGrid, rereadGrids, usePracticeGrid, type GridEnd, type GridFollowKept, type PracticeGrid } from './grid-store.ts';
import { gridMoveWords, gridSay, gridSpeaks } from './grid-words.ts';
import { practiceFees } from './rules.ts';
import { setPracticeGuard, usePractice } from './store.ts';
import { botOn } from './bot-store.ts';
import type { PaperState } from './types.ts';

/**
 * A grid in practice: the grid's arithmetic (`lib/trading/algo/grid.ts`) on a market's paper book — the same
 * lines, size, cap and turns as live, on Hyperliquid's live prices, with no money.
 *
 * - **Its orders** are plain limits at its lines on the market's live book (never a replay's), isolated at the grid's
 *   leverage; each fill pays Hyperliquid's maker rate and RXN's algorithm rate (1 bp), as the live grid's post-only
 *   orders do (`rules.ts`). A paper limit fills whole once the price trades through it, at its own price — as a maker.
 * - **Its market is its own** while it runs: it starts on a market with no position and no order, the Guard on; the
 *   person's entries there — and a move or a cancel of its orders — wait for «Stop grid». A close, a TP or SL, the Guard
 *   or a liquidation go, and end it: what of its inventory left is counted at that price.
 * - **The page away**: its orders rest in the kept book; back, the time away is played to the book (`engine.ts`) and
 *   the grid reads what filled meanwhile, then makes its orders true against the book's — before anything else.
 * - **What stops it**: its result down to the loss set, the account's free margin under the floor, an order refused,
 *   the Guard turned off, «Stop grid». Its orders go; the position stays, guarded.
 * - **It leads its range** (`engine/grid-range.ts`): past the far end for the pause, the range
 *   moves around the price — its orders off first, the same orders at most; at the stop's side, or at its loss limit,
 *   its orders go and what its own slots hold is closed at the market at once (no more); every new range comes only from
 *   what is left of the loss, after the pause when the stop went. Flat after a close it asked for, a position on its
 *   market is not its own: it ends (`OUTSIDE`) and closes none of it. Every move is a row of its journal
 *   (`follow.state.moves`) and a sentence on its panel; at most so many a day. A grid kept from an older build has no
 *   follow and stops a step past either end, as it did.
 *
 * Practice differs from Hyperliquid in two ways: a paper limit that closes holds margin as if
 * it opened (Hyperliquid holds none for what only reduces), and paper has no reduce-only limit — the close of a long
 * grid is a plain sell, which, with the position closed by the Guard while the page was away, could open a short.
 */

const TICK_MS = 500;
/** A mark heard longer ago than this no longer says where the mark is: the last price stands in. */
const MARK_FRESH_MS = 10_000;

const id = () => Math.random().toString(36).slice(2, 10);
/** A close asked of the paper account goes once in this long while it is in flight: the paper fills it on its next price. */
const CLOSE_AGAIN_MS = 3_000;
const closeAsked = new Map<string, number>();

/** The book each grid reads its fills from, and the trades of it already counted. */
const attached = new Map<string, { book: PracticeBook; off: () => void; seen: Set<string> }>();
let timer: ReturnType<typeof setInterval> | null = null;
let soon: ReturnType<typeof setTimeout> | null = null;
const markSeen = new Map<string, { mark: number; at: number }>();

const practising = () => usePractice.getState().on && !usePractice.getState().elsewhere;

/** The grid's orders on a book: its plain limits — the only ones its market holds while it runs. */
export function gridLinesOf(state: PaperState | null): PaperState['lines'] {
  return state ? state.lines.filter(isGridLine) : [];
}

/** The mark while it is fresh, else the book's last price. */
function markOf(coin: string, book: PracticeBook | null): number | null {
  const ctx = useMarket.getState().ctx[coin];
  const kept = markSeen.get(coin);
  if (ctx?.markPx && (!kept || kept.mark !== ctx.markPx)) markSeen.set(coin, { mark: ctx.markPx, at: Date.now() });
  const seen = markSeen.get(coin);
  if (seen && Date.now() - seen.at <= MARK_FRESH_MS) return seen.mark;
  const last = book?.last ? Number(book.last.price) : null;
  return last && last > 0 ? last : null;
}

/** The grid's result now, said whole: pairs and what left outside, the inventory at the mark, funding, fees. */
export function gridTotals(g: PracticeGrid, mark: number | null): Readonly<{ realised: number; unrealised: number; funding: number; fees: number; net: number }> {
  const unrealised = g.state === 'stopped' ? (g.final?.unrealised ?? 0) : gridUnrealised(g.plan, g.slots, mark);
  const totals = { realised: g.realised + g.outside, unrealised, funding: g.funding, fees: g.fees };
  return { ...totals, net: gridNet(totals) };
}

/** What a book's new trades did to the grid (`gridAfterTrades`): kept, and an end said once the book is still. */
function read(coin: string): void {
  const g = gridOn(coin);
  const a = attached.get(coin);
  if (!g || !a) return;
  const { grid, end, changed } = gridAfterTrades(g, a.book.state().trades, { generation: a.book.generation, seen: a.seen, isMarket: (order) => a.book.kindOf(order) === 'market' });
  if (changed) putGrid(grid);
  if (end) queueMicrotask(() => stopPracticeGrid(coin, end));
  else if (changed) nudge();
}

function attach(coin: string, book: PracticeBook | null): void {
  const was = attached.get(coin);
  if (was?.book === book) return;
  was?.off();
  attached.delete(coin);
  if (!book) return;
  /* Every trade it reads afresh: the ones before the grid began are told by their moment. */
  const entry = { book, off: () => {}, seen: new Set<string>() };
  attached.set(coin, entry);
  entry.off = book.subscribe(() => read(coin));
  read(coin);
}

const sameWait = (a: GridFollowKept['wait'], b: GridFollowKept['wait']) => (a === null ? b === null : b !== null && a.why === b.why && a.until === b.until);

/**
 * One step of the range the grid leads, done on the paper book: the engine's action for the state and the
 * price now. `go` — the grid trades on, its orders made true after this (on a new plan when it moved); `done` — this step
 * is over: it is clearing its orders and closing, it waits after its stop, or it ended.
 */
function follow(coin: string, g: PracticeGrid, f: GridFollowKept, book: PracticeBook, mark: number | null, net: number): 'go' | 'done' {
  const st = book.state();
  const lines = gridLinesOf(st);
  const held = st.position ? Math.abs(Number(st.position.size)) : 0;
  const rules = gridRules({ side: g.plan.side, lines: g.plan.lines.length, spacing: f.terms.spacing, perOrderUsd: f.terms.perOrderUsd, szDecimals: g.plan.szDecimals, makerRate: f.terms.rates.maker });
  /* Its own slots, as its fills turned them: paper tells every fill at once, so they are known. */
  const own = Math.abs(gridInventory(g.plan, g.slots));
  const tick = { now: Date.now(), price: mark, net, held: Number.isFinite(held) ? held : 0, resting: lines.length, own, funding: useMarket.getState().ctx[coin]?.funding ?? null };
  const { action, state } = gridFollow({ terms: f.terms, state: f.state, plan: g.plan, tick, rules });
  const wait = action.kind === 'wait' ? { why: action.why, until: action.until } : null;
  const kept = state === f.state && sameWait(wait, f.wait) ? g : { ...g, follow: { ...f, state, wait } };
  if (action.kind === 'move') {
    closeAsked.delete(coin);
    putGrid({ ...kept, plan: action.plan, slots: gridStart(action.plan), follow: { ...f, state, wait: null } });
    syncRules(coin);
    /* Said in the page's language, or not at all: the panel and its list of moves say it whenever they are opened. */
    if (gridSpeaks()) say(gridMoveWords(action.move, (v) => formatPrice(v, g.plan.szDecimals)), 'info');
    return 'go';
  }
  if (kept !== g) putGrid(kept);
  if (action.kind === 'end') {
    stopPracticeGrid(coin, action.why);
    return 'done';
  }
  if (action.kind === 'close') {
    /* Every order off, then what its own slots hold closed at the market, reduce-only — no more, and only on its own side:
       once while the paper fills it. A position the other way is someone else's: it ends, and closes none of it. */
    for (const line of lines) cancelGridLine(coin, line.id);
    if (held > 0 && own > 10 ** -g.plan.szDecimals / 2 && Date.now() - (closeAsked.get(coin) ?? 0) > CLOSE_AGAIN_MS) {
      if ((Number(st.position?.size ?? 0) > 0 ? 'long' : 'short') !== g.plan.side) {
        stopPracticeGrid(coin, 'OUTSIDE');
        return 'done';
      }
      closeAsked.set(coin, Date.now());
      botClose(coin, own, g.plan.side);
    }
    return 'done';
  }
  /* Waiting after its stop, or with its orders already off for a move: nothing rests until the new range. */
  return state.stopped !== null || state.closing !== null ? 'done' : 'go';
}

/** The grid made true against the book: the stops first, then what is missing placed and what is stray taken off. */
function keep(coin: string): void {
  let g = gridOn(coin);
  if (!g) return;
  const book = liveBook(coin);
  attach(coin, book);
  if (!book || bookSettling(coin)) return;
  if (g.state === 'stopping') return finish(coin, g.end ?? 'HAND');
  if (usePractice.getState().guardOff[coin]) return stopPracticeGrid(coin, 'GUARD_OFF');
  const last = book.last ? Number(book.last.price) : null;
  if (!last || !(last > 0)) return;
  const mark = markOf(coin, book);
  const totals = gridTotals(g, mark);
  /* A grid that leads its range: its ends move it (the engine), never stop it; its loss and margin floor still do.
     Paused, it moves nothing: no close, no new range — its stops below still hold. */
  if (g.follow && g.state !== 'paused') {
    if (follow(coin, g, g.follow, book, mark, totals.net) === 'done') return;
    g = gridOn(coin);
    if (!g) return;
  }
  const stop = gridStopReason({ plan: g.plan, mark, net: totals.net, maxLoss: g.maxLoss, free: usePractice.getState().account.free, floor: g.floor, ends: !g.follow });
  if (stop) return stopPracticeGrid(coin, stop);
  /* Paused: its stops above still hold; no order of it rests. */
  if (g.state === 'paused') {
    for (const line of gridLinesOf(book.state())) cancelGridLine(coin, line.id);
    return;
  }
  /* Post-only on paper: a buy below the last price, a sell above it — the price paper fills on. */
  const lines = gridLinesOf(book.state());
  const { place, cancel } = gridSync(g.plan, g.slots, last, last, lines.map((l) => ({ key: l.id, side: l.side, price: Number(l.price), size: Number(l.remaining) })));
  for (const line of cancel) cancelGridLine(coin, line);
  /* The batch weighed whole by a page's own limits, as the live grid's is in one action: refused, nothing of it goes. */
  if (place.length > 0 && !pageAllowsBatch(coin, place)) return stopPracticeGrid(coin, 'REFUSED');
  for (const o of place) {
    const answer = placeGridOrder(coin, o, g.plan.szDecimals, true);
    if (!answer.ok) return stopPracticeGrid(coin, 'REFUSED');
  }
}

function tick(): void {
  if (!practising()) return;
  for (const g of Object.values(usePracticeGrid.getState().grids)) if (g.state !== 'stopped') keep(g.coin);
}

/** A fill turned a slot: its other order goes at once, not on the next tick. */
function nudge(): void {
  if (soon) return;
  soon = setTimeout(() => {
    soon = null;
    tick();
  }, 0);
}

/**
 * The runner, once a page: it looks every half second while practice runs in this tab, and writes the grids only from
 * it. Practice taken by another tab: what that tab wrote is read when this one takes practice back.
 */
export function runGrids(): void {
  if (timer || typeof window === 'undefined') return;
  gridWriter(practising);
  usePractice.subscribe((now, before) => {
    if (now.on && !now.elsewhere && (!before.on || before.elsewhere)) rereadGrids();
    if (!now.on || now.elsewhere) for (const coin of [...attached.keys()]) attach(coin, null);
  });
  timer = setInterval(tick, TICK_MS);
}

export type StartProblem = 'NOT_FLAT' | 'RUNNING' | 'NO_BOOK' | 'SETTLING';

/**
 * A grid begins on a market whose live book holds nothing — no position, no order — with the Guard on: its first
 * orders go at once, the buys below the price (a long grid) or the sells above it (a short one). It leads its range
 *: the terms the engine moves it by are set here — the panel's spacing and dollars an order, or its plan's.
 */
export function startPracticeGrid(input: Readonly<{ coin: string; plan: GridPlan; leverage: number; maxLoss: number; floor: number; spacing?: GridSpacing; perOrderUsd?: number; maxLeverage?: number; follow?: boolean }>): StartProblem | null {
  const { coin } = input;
  if (gridOn(coin) || botOn(coin)) return 'RUNNING';
  const book = liveBook(coin);
  if (!book) return 'NO_BOOK';
  if (bookSettling(coin)) return 'SETTLING';
  if (!book.flat) return 'NOT_FLAT';
  if (usePractice.getState().guardOff[coin]) {
    setPracticeGuard(coin, true);
    tell('gridGuardOn', { coin });
  }
  putGrid({
    id: id(),
    coin,
    plan: input.plan,
    slots: gridStart(input.plan),
    leverage: input.leverage,
    maxLoss: input.maxLoss,
    floor: input.floor,
    startedAt: Date.now(),
    state: 'running',
    end: null,
    endedAt: null,
    realised: 0,
    pairs: 0,
    fills: 0,
    fees: 0,
    funding: 0,
    outside: 0,
    final: null,
    /* `follow: false` (the bots page's own switch): it stops a step past either end, as a grid from before did. */
    follow: input.follow === false ? null : practiceFollowOf(input),
  });
  syncRules(coin);
  attach(coin, book);
  keep(coin);
  if (gridOn(coin)) tell('gridStarted', { coin }, 'good');
  return null;
}

/**
 * The terms a practice grid leads its range by: its plan, its spacing, its dollars an order, its loss, practice's fees —
 * and its leverage with the market's maximum, so a new range's worst counts a liquidation before its stop.
 * A start that names no spacing or dollars (a grid from one sentence) has them read off its plan: equal-% lines
 * when their ratios hold and their steps do not, else equal-$; the dollars its lowest order is worth, to the cent.
 */
export function practiceFollowOf(input: Readonly<{ plan: GridPlan; maxLoss: number; spacing?: GridSpacing; perOrderUsd?: number; leverage?: number; maxLeverage?: number }>): GridFollowKept | null {
  const { plan } = input;
  const fees = practiceFees();
  const lines = plan.lines;
  const steps = lines.slice(1).map((l, i) => l - lines[i]!);
  const ratios = lines.slice(1).map((l, i) => l / lines[i]!);
  const even = (xs: readonly number[]) => xs.every((x) => Math.abs(x - xs[0]!) <= Math.abs(xs[0]!) * 0.02);
  const spacing: GridSpacing = input.spacing ?? (!even(steps) && even(ratios) ? 'geometric' : 'arithmetic');
  const perOrderUsd = typeof input.perOrderUsd === 'number' && input.perOrderUsd > 0 ? input.perOrderUsd : Math.floor(plan.size * lines[0]! * 100) / 100;
  if (!(perOrderUsd > 0)) return null;
  return { terms: followTerms(plan, { spacing, perOrderUsd, maxLoss: input.maxLoss, rates: { maker: fees.grid, taker: fees.taker }, leverage: input.leverage, maxLeverage: input.maxLeverage }), state: followStart(), wait: null };
}

/** The ends a grid that led its range comes to: what the page says of them is the grid's own (its position is closed). */
const FOLLOW_ENDS: ReadonlySet<GridEnd> = new Set(['LOSS', 'SPENT', 'NO_RANGE']);

/** The grid's orders taken off and the grid over; its result kept, the inventory at the mark of this moment. */
function finish(coin: string, end: GridEnd): void {
  const g = usePracticeGrid.getState().grids[coin];
  if (!g || g.state === 'stopped') return;
  const book = liveBook(coin);
  if (!book) return void putGrid({ ...g, state: 'stopping', end });
  for (const line of gridLinesOf(book.state())) cancelGridLine(coin, line.id);
  const mark = markOf(coin, book);
  const unrealised = gridUnrealised(g.plan, g.slots, mark);
  putGrid({ ...g, state: 'stopped', end, endedAt: Date.now(), final: { mark: mark ?? 0, unrealised } });
  attach(coin, null);
  syncRules(coin);
  closeAsked.delete(coin);
  /* A grid that led its range and ends flat after its stop: said in the grid's words, never «the position stays» — or,
     those not in the page's language yet, practice's plain «stopped, its orders cancelled»; its panel says why. */
  const flat = book.flat || !book.state().position;
  if (g.follow && flat && FOLLOW_ENDS.has(end)) return gridSpeaks() ? say(gridSay('said', { coin, why: end }), 'bad') : tell('gridStopped', { coin, why: 'HAND' }, 'bad');
  tell('gridStopped', { coin, why: end }, end === 'HAND' ? 'info' : 'bad');
}

export type { FollowMove };

/** «Pause» and «Resume» on the bots page: a running grid takes its orders off and keeps what it holds; resumed, it lays them again. */
export function pausePracticeGrid(coin: string, paused: boolean): void {
  const g = gridOn(coin);
  if (!g || g.state === 'stopping' || (paused ? g.state !== 'running' : g.state !== 'paused')) return;
  putGrid({ ...g, state: paused ? 'paused' : 'running' });
  nudge();
}

/** «Stop grid», and every stop of the runner: its orders go now — or as soon as the market's book is back. */
export function stopPracticeGrid(coin: string, end: GridEnd = 'HAND'): void {
  finish(coin, end);
}
