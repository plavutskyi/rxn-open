import { create } from 'zustand';
import { parseFollow, type FollowState, type FollowTerms } from '../../engine/grid-range.ts';
import { applyFill, closeOutside, slotOfFill, type GridPlan, type GridSlot, type GridStop } from '../trading/algo/grid.ts';
import type { PaperState, PaperTrade } from './types.ts';

/**
 * Practice's grids, one a market at most: what each holds and has done, kept in this browser beside the
 * account (`rxn.practice.grid.v1`) and back as it was on the next visit — the runner (`grid.ts`) makes it true against
 * the market's paper book first. Written by the tab that practises; read by the engine (the grid's own rules on its
 * market), the ticket and the account.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

export const PRACTICE_GRID_KEY = 'rxn.practice.grid.v1';

/** A close this long before the grid asked for it is still the one it asked for: the paper's clock against the page's. */
const CLOSE_SLACK_MS = 10_000;

/**
 * Why a grid ended: a step past its range, its loss, its margin floor (`GridStop`); «Stop grid» (`HAND`); the position
 * closed outside it — the Guard, a close, a TP or SL (`CLOSED`), a liquidation; the Guard turned off; an order the paper
 * account refused (`REFUSED`) or turned away at its price (`REJECTED`). A grid that leads its range ends too
 * when too little of its loss is left for one order of a new range (`SPENT`), no range fits the price (`NO_RANGE`), or,
 * flat after a close it asked for, a position stands on its market that is not its own (`OUTSIDE`).
 */
export type GridEnd = GridStop | 'HAND' | 'CLOSED' | 'LIQUIDATED' | 'GUARD_OFF' | 'REFUSED' | 'REJECTED' | 'SPENT' | 'NO_RANGE' | 'OUTSIDE';

/**
 * A grid that leads its range (`engine/grid-range.ts`): the terms it was started with, the engine's state of it
 * (its moves among them — the journal), and what it waits for now, said on its panel.
 */
export type GridFollowKept = Readonly<{ terms: FollowTerms; state: FollowState; wait: Readonly<{ why: 'PAUSE' | 'DAY'; until: number }> | null }>;

export type PracticeGrid = Readonly<{
  id: string;
  coin: string;
  plan: GridPlan;
  slots: readonly GridSlot[];
  leverage: number;
  /** The loss it stops at, in dollars; the free margin it stops under. */
  maxLoss: number;
  floor: number;
  startedAt: number;
  /**
   * `stopping` — its orders still to be taken off (the market's book not back yet); `paused` — «Pause» on the bots page
   *: its orders off, what it holds kept with its stops, nothing new placed until «Resume».
   */
  state: 'running' | 'paused' | 'stopping' | 'stopped';
  end: GridEnd | null;
  endedAt: number | null;
  /** What closed pairs made, before fees; pairs closed; fills. */
  realised: number;
  pairs: number;
  fills: number;
  /** Every fee its fills paid — and a close outside it, of its inventory. */
  fees: number;
  /** Funding on its position: above zero — received. */
  funding: number;
  /** What its inventory made or lost when it left outside the grid (the Guard, a close, a liquidation). */
  outside: number;
  /** At the end: the mark, and what the inventory left in the position was worth at it. */
  final: Readonly<{ mark: number; unrealised: number }> | null;
  /** It leads its range: every grid started in practice since; a grid kept from before has none and stops at its ends. */
  follow?: GridFollowKept | null;
}>;

/** What the grid's panel shows of a follow (`components/grid/GridPanel.tsx` `GridFollowView`): its state, its wait, its rules. */
export function followView(follow: GridFollowKept | null | undefined) {
  return follow ? { state: follow.state, wait: follow.wait, rules: { pauseMs: follow.terms.pauseMs, perDay: follow.terms.perDay } } : null;
}

type State = { grids: Readonly<Record<string, PracticeGrid>> };

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A kept grid, or null when it is not one: every figure checked, the slots as many as its lines. */
export function parseGrid(raw: unknown): PracticeGrid | null {
  const g = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const plan = g?.plan && typeof g.plan === 'object' ? (g.plan as Record<string, unknown>) : null;
  if (!g || !plan || typeof g.id !== 'string' || typeof g.coin !== 'string') return null;
  const lines = Array.isArray(plan.lines) ? plan.lines : null;
  if (!lines || lines.length < 3 || !lines.every(positive) || !positive(plan.size) || !positive(plan.cap) || !finite(plan.szDecimals)) return null;
  if ((plan.side !== 'long' && plan.side !== 'short') || !positive(plan.stopBelow) || !positive(plan.stopAbove)) return null;
  const slots = Array.isArray(g.slots) ? g.slots : null;
  if (!slots || slots.length !== lines.length - 1) return null;
  if (!slots.every((s) => s && typeof s === 'object' && (s.phase === 'open' || s.phase === 'close') && finite(s.done) && s.done >= 0)) return null;
  if (g.state !== 'running' && g.state !== 'paused' && g.state !== 'stopping' && g.state !== 'stopped') return null;
  if (![g.leverage, g.maxLoss, g.floor, g.startedAt].every(finite) || ![g.realised, g.pairs, g.fills, g.fees, g.funding, g.outside].every(finite)) return null;
  if (g.follow === undefined || g.follow === null) return raw as PracticeGrid;
  /* Its follow read figure by figure: one that is not whole is no follow, and the grid stops at its ends as before. */
  const follow = parseFollow(g.follow);
  const w = (g.follow as Record<string, unknown>).wait as Record<string, unknown> | null | undefined;
  const wait: GridFollowKept['wait'] = w && (w.why === 'PAUSE' || w.why === 'DAY') && finite(w.until) ? { why: w.why, until: w.until } : null;
  return { ...(raw as PracticeGrid), follow: follow ? { ...follow, wait } : null };
}

function readGrids(): Record<string, PracticeGrid> {
  try {
    const kept = typeof localStorage === 'undefined' ? null : (JSON.parse(localStorage.getItem(PRACTICE_GRID_KEY) ?? 'null') as unknown);
    if (!kept || typeof kept !== 'object') return {};
    const out: Record<string, PracticeGrid> = {};
    for (const raw of Object.values(kept as Record<string, unknown>)) {
      const g = parseGrid(raw);
      if (g) out[g.coin] = g;
    }
    return out;
  } catch {
    return {};
  }
}

export const usePracticeGrid = create<State>(() => ({ grids: readGrids() }));

/** Whether this tab writes what the browser keeps: the runner says so (the tab that practises). */
let writes: () => boolean = () => false;
export function gridWriter(may: () => boolean): void {
  writes = may;
}

function keep(): void {
  if (!writes()) return;
  try {
    localStorage.setItem(PRACTICE_GRID_KEY, JSON.stringify(usePracticeGrid.getState().grids));
  } catch {
    /* A full or closed storage: the grid lives on in the page. */
  }
}

/** The grid running on a market — or still taking its orders off — or null. */
export function gridOn(coin: string): PracticeGrid | null {
  const g = usePracticeGrid.getState().grids[coin];
  return g && g.state !== 'stopped' ? g : null;
}

export function putGrid(grid: PracticeGrid): void {
  usePracticeGrid.setState((st) => ({ grids: { ...st.grids, [grid.coin]: grid } }));
  keep();
}

/** A stopped grid's summary put away. */
export function dropGrid(coin: string): void {
  const g = usePracticeGrid.getState().grids[coin];
  if (!g || g.state !== 'stopped') return;
  usePracticeGrid.setState((st) => {
    const grids = { ...st.grids };
    delete grids[coin];
    return { grids };
  });
  keep();
}

/** A fresh practice account: no grid. */
export function resetGrids(): void {
  usePracticeGrid.setState({ grids: {} });
  keep();
}

/** What the browser keeps read again — another tab practised meanwhile and wrote it. */
export function rereadGrids(): void {
  usePracticeGrid.setState({ grids: readGrids() });
}

/** A grid's order on a paper book: a plain limit — no trigger, not reduce-only — which only the grid rests there. */
export function isGridLine(line: PaperState['lines'][number]): boolean {
  return line.role === 'limit' && line.trigger === null && !line.reduce_only;
}

/**
 * What a book's trades did to a grid, those not counted yet (`seen`, by the book's generation and the trade's id) and
 * none from before it began: its fills turn its slots and pay their fees; funding counts (above zero — received); an
 * order turned away at its price ends it; anything else on its market — a close, the Guard, a TP or SL, a liquidation —
 * takes its inventory at that price and ends it. `isMarket` — whether a fill was an order at the market (never the grid's).
 * A grid that leads its range and has asked to close what it holds (its stop, its loss limit, or the way cleared
 * for a move) counts as its own a close since that moment, until it is flat, of its own side and no bigger than what its
 * slots hold — at that price, with its fee — and goes on. Anything else ends it: an entry, a close past what it holds, a
 * close once it is flat, a liquidation.
 */
export function gridAfterTrades(
  grid: PracticeGrid,
  trades: readonly PaperTrade[],
  book: Readonly<{ generation: number; seen: Set<string>; isMarket: (order: string | null) => boolean }>,
): Readonly<{ grid: PracticeGrid; end: GridEnd | null; changed: boolean }> {
  let next = grid;
  let end: GridEnd | null = null;
  let changed = false;
  for (const t of trades) {
    const key = `${book.generation}:${t.id}`;
    if (book.seen.has(key)) continue;
    book.seen.add(key);
    if (t.t < grid.startedAt) continue;
    changed = true;
    if (t.cause === 'funding') {
      next = { ...next, funding: next.funding + Number(t.realised) };
      continue;
    }
    if (t.cause === 'rejected') {
      end ??= 'REJECTED';
      continue;
    }
    const price = Number(t.price);
    const size = Number(t.size);
    if (t.cause === 'limit' && !book.isMarket(t.order) && t.side && price > 0 && size > 0) {
      /* Its own line — or, a gap on paper, the line it filled better than: the difference counts at once. */
      const found = slotOfFill(next.plan, next.slots, t.side, price);
      const fill = found === null ? null : applyFill(next.plan, next.slots, found.slot, t.side, found.line, size);
      if (found && fill) {
        const better = (t.side === 'buy' ? found.line - price : price - found.line) * fill.coins;
        next = { ...next, slots: fill.slots, realised: next.realised + fill.realised + better, pairs: next.pairs + (fill.pair ? 1 : 0), fills: next.fills + 1, fees: next.fees + Number(t.fee) };
        continue;
      }
    }
    let took = 0;
    if (price > 0 && size > 0) {
      const out = closeOutside(next.plan, next.slots, size, price);
      took = out.coins;
      next = { ...next, slots: out.slots, outside: next.outside + out.realised, fees: next.fees + Number(t.fee) };
    }
    /* The close it asked for: its moment, give or take the paper's clock against the page's — its side, what it held, before it was flat. */
    const asked = next.follow?.state ?? null;
    const closing = asked && (asked.flat ?? null) === null ? asked.closing : null;
    const reduces = t.side === (next.plan.side === 'long' ? 'sell' : 'buy');
    const lot = 10 ** -next.plan.szDecimals;
    if (closing !== null && t.t >= closing - CLOSE_SLACK_MS && t.cause !== 'liquidation' && reduces && size > 0 && took >= size - lot / 2) continue;
    end = t.cause === 'liquidation' ? 'LIQUIDATED' : (end ?? 'CLOSED');
  }
  return { grid: next, end, changed };
}
