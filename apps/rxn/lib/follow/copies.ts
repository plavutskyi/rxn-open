/**
 * The copies of bots this browser started, each bound to its bot and its author (`engine/copy-share.ts` `CopyBinding`),
 * kept beside the grids this browser drives (`rxn.grids.copies.v1`, named with them in the Cookie Policy) and back as they were on the next visit.
 *
 * - **In Demo** a copy is the paper grid it started (`gridId`): it runs while that grid runs, and is over once the grid
 *   is — stopped here, on the bots page, or by its own loss limit. Its fees are paper: shown as what they would be,
 *   never booked (`demoBooks`).
 * - **With real money** the grid is started and signed in the terminal's own grid panel, as any grid is. The copy is
 *   asked with the connected account and the grid it hands the panel (`asked`: side, lines, leverage, loss limit to the
 *   cent), and is bound (`bindLive`) only to a grid of **that account**, on its market, started within `LIVE_WAIT_MS`
 *   after it was asked, with **that very rule** — from then on it is that grid by its key on the venue. A grid already
 *   running when it was asked, a grid of another account, or a grid of the person's own with any other rule is never
 *   taken for it; once the wait is over, nothing more is.
 * - **One list for every tab**: each change reads the list again from the browser before it writes, and a change made
 *   in another tab is read here as it lands (`storage`): a copy bound in one tab is never written away by another.
 * - **The books** (`demoBooks`): RXN's part of each paper fee of the copy's market in its time, and the author's share
 *   of their sum at the share the copy started with — the engine's arithmetic (`copyShare`), on Demo's own pairs of
 *   rates — what it would be with real money; nothing of it is paid.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { create } from 'zustand';
import { copyBindingProblem, copyShare, rxnPartMicro, shareOfBinding, type CopyBinding, type CopyShare, type RatePair } from '../../engine/copy-share.ts';

export const COPIES_KEY = 'rxn.grids.copies.v1';

/** How long a copy asked with real money waits for its grid to start in the terminal before it is let go. */
export const LIVE_WAIT_MS = 3_600_000;

/** The grid a copy with real money handed the terminal: what its grid must be to be the copy. */
export type AskedGrid = Readonly<{ side: 'long' | 'short'; lines: number; leverage: number; maxLoss: number }>;

export type KeptCopy = CopyBinding &
  Readonly<{
    /** Demo: the paper grid it started; null with real money. */
    gridId: string | null;
    /** When it was asked: with real money, the grid it binds to starts after this. */
    askedAt: number;
    /** With real money: the start of the grid it is bound to; null — not started yet. */
    boundAt: number | null;
    /** With real money: the grid it handed the terminal; null in Demo. */
    asked: AskedGrid | null;
  }>;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const askedOk = (a: unknown): a is AskedGrid => {
  const g = a as AskedGrid | null;
  return !!g && typeof g === 'object' && (g.side === 'long' || g.side === 'short') && Number.isInteger(g.lines) && g.lines > 0 && finite(g.leverage) && g.leverage > 0 && finite(g.maxLoss) && g.maxLoss > 0;
};

/** A kept copy, or null when it is not one: the binding whole, its own fields too. */
export function parseCopy(raw: unknown): KeptCopy | null {
  const c = raw && typeof raw === 'object' ? (raw as KeptCopy) : null;
  if (!c || copyBindingProblem(c) !== null) return null;
  if (!(c.gridId === null || typeof c.gridId === 'string') || !finite(c.askedAt) || !(c.boundAt === null || finite(c.boundAt))) return null;
  if (c.where === 'demo' && (c.gridId === null || c.asked !== null)) return null;
  if (c.where === 'live' && (!askedOk(c.asked) || (c.boundAt !== null) !== (c.key !== null))) return null;
  return c;
}

/** Every kept copy that is one, the newest of each bot and place. */
export function parseCopies(raw: unknown): readonly KeptCopy[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<string, KeptCopy>();
  for (const item of raw) {
    const c = parseCopy(item);
    if (!c) continue;
    const key = `${c.bot}|${c.where}`;
    const held = out.get(key);
    if (!held || held.askedAt <= c.askedAt) out.set(key, c);
  }
  return [...out.values()];
}

/**
 * A grid as the copies need it: its market, its start, its state — Demo's with its id; a live one with its key on the
 * venue and the account it trades for.
 */
export type GridSeen = Readonly<{
  id?: string;
  coin: string;
  startedAt: number;
  state: 'running' | 'paused' | 'stopping' | 'stopped';
  key?: string;
  owner?: string;
}>;

/**
 * A live grid exactly as the terminal's grid store hands it to the bots' pages (`lib/bots/live-board.ts` `LiveGridIn`):
 * its rule in its plan — the side and every line — with its leverage and loss limit beside it. The copy is bound by
 * this shape and no other, so a grid is never read by fields it does not have.
 */
export type LiveGridSeen = GridSeen &
  Readonly<{
    plan: Readonly<{ side: 'long' | 'short'; lines: readonly number[] }>;
    leverage: number;
    maxLoss: number;
  }>;

/** Whether a live grid is the one a copy asked for: its account, its market, its side, its lines, its leverage, its loss limit to the cent. */
export const isAsked = (copy: KeptCopy, g: LiveGridSeen): boolean =>
  copy.asked !== null &&
  typeof g.key === 'string' &&
  /^[0-9a-f]{6}$/.test(g.key) &&
  typeof g.owner === 'string' &&
  g.owner.toLowerCase() === copy.account &&
  g.coin === copy.coin &&
  !!g.plan &&
  g.plan.side === copy.asked.side &&
  Array.isArray(g.plan.lines) &&
  g.plan.lines.length === copy.asked.lines &&
  g.leverage === copy.asked.leverage &&
  finite(g.maxLoss) &&
  Math.round(g.maxLoss * 100) === Math.round(copy.asked.maxLoss * 100);

/**
 * A copy with real money bound to its grid: the first one started after it was asked — within `LIVE_WAIT_MS` — on its
 * account, its market, with its rule (`isAsked`); from that grid's start on, by that grid's key. Already bound, stopped,
 * or none such: as it was.
 */
export function bindLive(copy: KeptCopy, grids: readonly LiveGridSeen[]): KeptCopy {
  if (copy.where !== 'live' || copy.boundAt !== null || copy.stoppedAt !== null) return copy;
  const grid = grids
    .filter((g) => g.startedAt >= copy.askedAt && g.startedAt - copy.askedAt <= LIVE_WAIT_MS && isAsked(copy, g))
    .sort((a, b) => a.startedAt - b.startedAt)[0];
  return grid ? { ...copy, boundAt: grid.startedAt, startedAt: grid.startedAt, key: grid.key ?? null } : copy;
}

export type CopyState = 'running' | 'waiting' | 'stopped';

/**
 * Where a copy stands: Demo's runs while its paper grid runs; one with real money waits for its grid, runs while it
 * runs, and is let go when none started within `LIVE_WAIT_MS`. A copy marked stopped is stopped.
 */
export function copyState(copy: KeptCopy, grids: readonly GridSeen[], now: number): CopyState {
  if (copy.stoppedAt !== null) return 'stopped';
  if (copy.where === 'demo') {
    const g = grids.find((x) => x.coin === copy.coin && x.id === copy.gridId);
    return g && g.state !== 'stopped' ? 'running' : 'stopped';
  }
  if (copy.boundAt === null) return now - copy.askedAt <= LIVE_WAIT_MS ? 'waiting' : 'stopped';
  const g = liveGridOf(copy, grids);
  return g && g.state !== 'stopped' ? 'running' : 'stopped';
}

/** The live grid a bound copy is: its key on its account and market. */
export function liveGridOf<G extends GridSeen>(copy: KeptCopy, grids: readonly G[]): G | null {
  if (copy.where !== 'live' || copy.key === null) return null;
  return grids.find((g) => g.key === copy.key && g.coin === copy.coin && typeof g.owner === 'string' && g.owner.toLowerCase() === copy.account) ?? null;
}

/** A paper trade as Demo keeps it (`PaperState['trades']`): its moment, its price and size as strings, its fee. */
export type PaperFill = Readonly<{ t: number; price: string | null; size: string | null; fee: string }>;

/**
 * How far the paper's clock may stand from the page's: a paper trade is dated by the market's clock, the copy by the
 * page's — a fill a few seconds before the copy's start is still its own (its market was flat and free before it began).
 */
export const PAPER_SLACK_MS = 10_000;

/** A Demo copy's paper books: RXN's part of each paper fee of its market in its time, and the author's share of the sum — what they would be; nothing is paid. */
export function demoBooks(copy: KeptCopy, trades: readonly PaperFill[], pairs: readonly RatePair[], until: number): CopyShare {
  const from = copy.startedAt - PAPER_SLACK_MS;
  const end = (copy.stoppedAt ?? until) + PAPER_SLACK_MS;
  const fees: { rxnFeeMicro: number }[] = [];
  for (const tr of trades) {
    const price = Number(tr.price);
    const size = Number(tr.size);
    const fee = Number(tr.fee);
    if (!(tr.t >= from && tr.t <= end) || !(price > 0) || !(size > 0) || !(fee > 0)) continue;
    fees.push({ rxnFeeMicro: rxnPartMicro(Math.round(fee * 1e6), Math.round(price * size * 1e6), pairs) });
  }
  return copyShare(fees, shareOfBinding(copy));
}

type State = { copies: readonly KeptCopy[] };

/** What the browser keeps; null — no storage to read. */
function stored(): readonly KeptCopy[] | null {
  try {
    return typeof localStorage === 'undefined' ? null : parseCopies(JSON.parse(localStorage.getItem(COPIES_KEY) ?? '[]'));
  } catch {
    return null;
  }
}

const read = (): readonly KeptCopy[] => stored() ?? [];

export const useCopies = create<State>(() => ({ copies: read() }));

/* Another tab's change, read here as it lands. */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === COPIES_KEY) useCopies.setState({ copies: read() });
  });
}

/** A copy put in a list in place of the one of its bot and place. */
export const withCopy = (list: readonly KeptCopy[], copy: KeptCopy): readonly KeptCopy[] => [...list.filter((c) => !(c.bot === copy.bot && c.where === copy.where)), copy];

/** A list with the copy of a bot and place marked stopped at `at`. */
export const withEnded = (list: readonly KeptCopy[], bot: string, where: KeptCopy['where'], at: number): readonly KeptCopy[] =>
  list.map((c) => (c.bot === bot && c.where === where && c.stoppedAt === null ? { ...c, stoppedAt: Math.max(at, c.startedAt) } : c));

/** One change: the list read again from the browser (another tab may have written it), changed, written, shown. */
function change(edit: (list: readonly KeptCopy[]) => readonly KeptCopy[]): void {
  const fresh = stored() ?? useCopies.getState().copies;
  const next = edit(fresh);
  useCopies.setState({ copies: next });
  try {
    localStorage.setItem(COPIES_KEY, JSON.stringify(next));
  } catch {
    /* A full or closed storage: the copy lives on in the page. */
  }
}

/** A copy kept: it replaces the one before it of the same bot and place. */
export function putCopy(copy: KeptCopy): void {
  change((list) => withCopy(list, copy));
}

/** A copy marked stopped at `at`. */
export function endCopy(bot: string, where: KeptCopy['where'], at: number): void {
  change((list) => withEnded(list, bot, where, at));
}

/** The copies read again from what the browser kept: another tab may have started or stopped one. */
export function rereadCopies(): void {
  useCopies.setState({ copies: read() });
}
