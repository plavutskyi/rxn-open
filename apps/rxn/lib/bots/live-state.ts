import { create } from 'zustand';
import type { BoardLine } from './board.ts';
import type { LiveCopyIn, LiveGridIn, LiveRunIn } from './live-board.ts';

/**
 * What the bots' pages know of the connected account with real money, in one light store with no trading code
 * of its own — the way the live grids and the chases hand the desktop app their handles (`lib/bots-where.ts`): the trading
 * code fills it as its modules load, only in a build that has them, and the pages only read it.
 *
 * - **The live grid's store** (`lib/trading/algo/grid-store.ts`, `RXN_GRID`) writes the grids this browser drives and the
 *   account it trades for: what is free on Hyperliquid's perps and the maker rate a grid's fill pays there.
 * - **The autopilot's executor** (`components/pilot/Runner.tsx`, `RXN_PILOT`) writes its DCA and Trend runs, each with
 *   what it holds by its own count and its realised rows, and — where «Follow» is loaded beside it — the copies.
 * - Each hands its stops here (`handles`); «Stop all» (`stopEverything`) goes through them and waits for each to say it
 *   is over. A kind whose code this build or page does not load has no handle: none of it is shown, none is stopped here.
 * - **«Stop» asks about the position** (`stopLine`): kept — its orders off, what it holds stays with its stop and Guard —
 *   or closed at the market once the bot is over. Only a grid's is closed here (`canCloseLine`): a grid's position on its
 *   market is all its own (another's ends it), so its close takes the market's whole position. A run's or a copy's may
 *   sit beside the person's own coins on the same market: those close in the terminal, where the person sees the size.
 */

export type LiveAccount = Readonly<{
  owner: string | null;
  /** What is free to back new orders on Hyperliquid's own perps; null — not read (no wallet, or not yet). */
  free: number | null;
  /** The account's maker rate on Hyperliquid's perps with RXN's algorithm rate: what a live grid's fill pays; null — not read. */
  makerRate: number | null;
}>;

type State = LiveAccount & {
  grids: readonly LiveGridIn[];
  runs: readonly LiveRunIn[];
  copies: readonly LiveCopyIn[];
  /** Which kinds this page reads: a kind not read is not on the board. */
  reads: Readonly<{ grids: boolean; runs: boolean; copies: boolean }>;
};

export const useBotsLive = create<State>(() => ({
  owner: null,
  free: null,
  makerRate: null,
  grids: [],
  runs: [],
  copies: [],
  reads: { grids: false, runs: false, copies: false },
}));

// ---------- The handles ----------

export type GridHandle = Readonly<{
  stop(coin: string): Promise<void>;
  /** Over by its store, and none of its orders left in Hyperliquid's list as last read. */
  over(coin: string): boolean;
  /** Hyperliquid's list of the account's orders read again. */
  reread(): Promise<unknown>;
  /**
   * The market's position closed at the market, reduce-only — asked only once its grid is over, never while one of its
   * orders may still rest. True once Hyperliquid answered it filled; absent where the build cannot close here.
   */
  close?(coin: string): Promise<boolean>;
  /** What the account holds on the market as last read: signed coins, 0 — nothing; null — not read. Absent — this build does not say. */
  held?(coin: string): number | null;
  /**
   * What the grid of this market (with this key, when one is named) holds of its own once it is over — from Hyperliquid's
   * fills of its orders, signed coins; null — no such grid, not over, or its fills not read. A copy's Stop closes this
   * much and no more.
   */
  own?(coin: string, key?: string | null): Promise<number | null>;
  /**
   * What a copy's grid holds of its own on the market, from Hyperliquid's fills since `since` of the orders sent under its
   * key (every order of a grid carries it in its id) — read from the venue alone: after a reload, from another tab, once
   * its grid has ended and left this page's list. Signed coins; null — the account or its fills not read.
   */
  copyOwn?(coin: string, side: 'long' | 'short', key: string, since: number): Promise<number | null>;
  /** At most `coins` of the market's position closed at the market, reduce-only, on `side` only. True once Hyperliquid answered it. */
  closeCoins?(coin: string, coins: number, side: 'long' | 'short'): Promise<boolean>;
}>;

export type PilotHandle = Readonly<{
  stop(runId: string): Promise<void>;
  /** The autopilot's own «Stop all»: Hyperliquid's list swept of every bot order — runs, copies, grids — read until none is left. */
  stopAll(): Promise<Readonly<{ ok: boolean; kept: number; detail: string | null }>>;
  over(runId: string): boolean;
}>;

export type CopyHandle = Readonly<{
  stop(runId: string): void;
  over(runId: string): boolean;
}>;

/**
 * RXN's own TWAPs and trailing stops of the account (`lib/algos/`), handed by their cards where the build has them:
 * «Stop all» stops them too — this tab's, and every other tab's of this browser that drives the account's.
 */
export type OwnAlgosHandle = Readonly<{ stopAll(): void }>;

export const handles: { grid: GridHandle | null; pilot: PilotHandle | null; copy: CopyHandle | null; own: OwnAlgosHandle | null } = { grid: null, pilot: null, copy: null, own: null };

// ---------- «Stop», «Stop all» ----------

/**
 * «Stop all» as Hyperliquid answered it: `stopped` — the bots now shown over; `left` — those still running or whose stop
 * is not confirmed, by their line's id; `detail` — why the sweep was not whole, when it said so.
 */
export type StopAllOutcome = Readonly<{ stopped: number; left: readonly string[]; detail: string | null }>;

const isRun = (line: BoardLine) => line.type === 'dca' || line.type === 'trend';

/** Whether a bot is over by its own store's word; a kind with no handle here is not this page's to judge. */
export function lineOver(line: BoardLine): boolean {
  if (line.type === 'grid') return handles.grid ? handles.grid.over(line.ref) : false;
  if (isRun(line)) return handles.pilot ? handles.pilot.over(line.ref) : false;
  if (line.type === 'copy') return handles.copy ? handles.copy.over(line.ref) : false;
  return false;
}

/** How long «Stop all» waits for each bot's word before it names those not confirmed; «Stop» with a close, before it closes. */
export const CONFIRM_MS = 30_000;

/** Whether «Stop» can close a live bot's position at the market here: a grid's, the whole of it its own. */
export function canCloseLine(line: BoardLine): boolean {
  return line.type === 'grid' && typeof handles.grid?.close === 'function';
}

/**
 * «Stop» as Hyperliquid answered it: `stopped` — its store shows it over; `closed` — its position closed at the market
 * (null: kept, or not this bot's to close here; false: asked and not confirmed, or not asked because it is not over yet);
 * `words` — why it did not go, where the bot's own code says it (a bot of RXN's server: the wallet's or the server's refusal).
 */
export type StopOutcome = Readonly<{ stopped: boolean; closed: boolean | null; words?: string }>;

/**
 * «Stop» of one live bot, through its own store. With `close`, a grid's position is closed at the market — only once the
 * grid is over by its store and by Hyperliquid's list read again (`waitMs` at most): an order of it still resting could
 * open again what the close took. `pause` — the wait between reads (a test's clock).
 */
export async function stopLine(line: BoardLine, close = false, waitMs: number = CONFIRM_MS, pause: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms))): Promise<StopOutcome> {
  if (line.type === 'grid') await handles.grid?.stop(line.ref);
  else if (isRun(line)) await handles.pilot?.stop(line.ref);
  else if (line.type === 'copy') handles.copy?.stop(line.ref);
  if (!close || !canCloseLine(line)) return { stopped: lineOver(line), closed: null };
  const until = Date.now() + waitMs;
  while (!lineOver(line) && Date.now() < until) {
    await handles.grid?.reread().catch(() => undefined);
    if (lineOver(line)) break;
    await pause(1_500);
  }
  if (!lineOver(line)) return { stopped: false, closed: false };
  const closed = (await handles.grid?.close?.(line.ref).catch(() => false)) ?? false;
  return { stopped: true, closed };
}

/**
 * «Stop all» with real money: RXN's own TWAPs and trailing stops of the account stopped (`handles.own`), every grid
 * stopped by its own store (its orders off, Hyperliquid read again), every copy
 * stopped, then the autopilot's own «Stop all» sweeps Hyperliquid's list of every bot order — runs, copies, grids — and
 * reads it until none is left (without the autopilot, each run is stopped by itself). A bot counts as stopped only once
 * its store says it is over — a grid, also with none of its orders in Hyperliquid's list read again here; one not
 * confirmed within `waitMs` is named as still running. Positions stay, each with its stop and Guard: closing them is the
 * person's. `pause` — the wait between reads (a test's clock).
 */
export async function stopEverything(lines: readonly BoardLine[], waitMs: number = CONFIRM_MS, pause: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms))): Promise<StopAllOutcome> {
  /* RXN's own TWAPs and trailing stops first: nothing more of theirs goes from here on. */
  handles.own?.stopAll();
  const going = lines.filter((l) => !lineOver(l));
  await Promise.all(going.filter((l) => l.type === 'grid').map((l) => stopLine(l).catch(() => undefined)));
  for (const l of going) if (l.type === 'copy') await stopLine(l).catch(() => undefined);
  let detail: string | null = null;
  if (handles.pilot) {
    const answer = await handles.pilot.stopAll().catch(() => ({ ok: false, kept: 0, detail: 'failed' }));
    if (!answer.ok) detail = answer.detail ?? 'failed';
    else if (answer.kept > 0) detail = 'kept';
  } else {
    for (const l of going) if (isRun(l)) await stopLine(l).catch(() => undefined);
  }
  const until = Date.now() + waitMs;
  let left = going.filter((l) => !lineOver(l));
  while (left.length > 0 && Date.now() < until) {
    await handles.grid?.reread().catch(() => undefined);
    await pause(1_500);
    left = going.filter((l) => !lineOver(l));
  }
  return { stopped: going.length - left.length, left: left.map((l) => l.id), detail };
}
