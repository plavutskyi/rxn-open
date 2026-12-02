/**
 * The bots with the terminal closed: what the page that drives the person's bots says to the
 * RXN desktop app, and where a bot runs now, in one word. Pure; the wiring is `desktop-wire.ts`.
 *
 * - **The executor is the page that drives.** In the desktop app a desk window's page drives the account's bots — the
 *   autopilot's runs (DCA, Trend), the copies, the grids, the chases — with the person's own RXN key, the mandate they
 *   signed and the engine's signer (`engine/pilot-sign.ts`). It tells the app how many it drives (`liveBots`); while one
 *   is driven, closing the terminal leaves that page running off the screen, RXN in the tray
 *   (`apps/rxn-desktop/src-tauri/src/tray.rs`). Nothing moves: the same page, the same key, the same leases, so there is
 *   no second executor to hand over to and no order sent twice.
 * - **One executor an account** stays the leases' (`lease.ts`): a window opened again in the app does not hold them while
 *   the one off the screen does; it shows the bots and can stop them.
 * - **After a restart** the page finds its bots' orders on the account by their cloid tags (`reconcile`): each bot's
 *   own steps then go on from what it wrote before each order went (`runner.ts`, the grid's and the chase's stores).
 * - **A TWAP** is Hyperliquid's own and runs there with RXN closed; it needs no executor. «Stop all» cancels only those
 *   RXN started on this device (`twapsToStop`); any other TWAP of the account runs on.
 * - **Where a bot runs** (`botWhere`), one line on its page: in the app on this computer — its window closed too; while
 *   this tab is open; while this window is open (an app without the tray); or in another tab or window.
 * - **Every step of the executor itself** — the account's bots taken, found again after a restart, «Stop all» from the
 *   tray — is a line in its own journal, chained by hashes as a run's journal is (`journal.ts`), under its own domain.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { botWhere, type BotWhere, type ChaseLite } from '../bots-where.ts';
import type { StopLeft } from './desk-state.ts';
import { canonicalJson } from '../../engine/canonical-json.ts';
import { COPY_TAG } from '../../engine/follow.ts';
import { PILOT_TAG, taggedWith } from '../../engine/pilot.ts';
import { sha256Hex } from '../../engine/sha256.ts';
import { CHASE_TAG } from '../algo-tags.ts';
import { GRID_TAG } from '../trading/algo/grid.ts';
import { GENESIS, type JournalDetail, type JournalLine } from './journal.ts';

// ---------- Where a bot runs ----------

/** Where a bot runs now, one word (`lib/bots-where.ts`): the line on a bot's page — the grid's too — needs no autopilot code. */
export { botWhere, type BotWhere };

// ---------- How many bots this page drives ----------

type Status = Readonly<{ status: string }>;
type State = Readonly<{ state: string; away?: boolean }>;

export type LiveInput = Readonly<{
  /** The autopilot's runs, and whether this page drives them. */
  pilot: Readonly<{ driving: boolean; runs: readonly Status[] }>;
  /** «Stop all» on its way from this page: the grids and the chases stopping themselves, the autopilot's sweep, the TWAPs. */
  stopping?: boolean;
  /** The copies («Follow»): driven by the autopilot's executor, so only where it drives. */
  copies: readonly Status[];
  /** The live grids and the chases of this page; `away` — another tab drives it. */
  grids: readonly State[];
  chases: readonly State[];
}>;

/**
 * The bots this page drives now, which the app keeps running with its window closed: a run that runs, is paused for the
 * day or is stopping; a copy that runs; a grid that runs, is paused (its key back, it goes on) or is stopping; a chase
 * that runs. A paused chase waits for the person's «Resume» and an ended bot has nothing left to do: neither keeps the app.
 * A «Stop all» on its way is one at least: its runs already read «stopped» while it still cancels on Hyperliquid, and the
 * app closed now would cut it off.
 */
export function liveBots(x: LiveInput): number {
  const runs = x.pilot.driving ? x.pilot.runs.filter((r) => r.status === 'running' || r.status === 'paused' || r.status === 'stopping').length : 0;
  const copies = x.pilot.driving ? x.copies.filter((c) => c.status === 'running').length : 0;
  const grids = x.grids.filter((g) => !g.away && gridLive(g)).length;
  const chases = x.chases.filter((c) => !c.away && c.state === 'running').length;
  return Math.max(runs + copies + grids + chases, x.stopping ? 1 : 0);
}

/** A live grid not over yet: running, paused (its key back, it goes on) or stopping. */
export const gridLive = (g: State): boolean => g.state === 'running' || g.state === 'paused' || g.state === 'stopping';
/** A chase that runs, or waits for its «Resume»: «Stop all» stops both. */
export const chaseLive = (c: State): boolean => c.state === 'running' || c.state === 'paused';

// ---------- The tray's words ----------

/** The tray's words, as the bridge hands them to the app (`pilot.live`, `Words` in `src-tauri/src/pilot.rs`). */
export type TrayWords = Readonly<{ open: string; stopAll: string; quit: string; running: string; awayTitle: string; awayBody: string }>;

/** The words in the page's language: `t` says a key of `botsWhere`. */
export function trayWords(t: (key: string, vars?: Readonly<Record<string, string | number>>) => string, bots: number): TrayWords {
  return { open: t('trayOpen'), stopAll: t('trayStopAll'), quit: t('trayQuit'), running: t('trayRunning', { n: bots }), awayTitle: t('awayTitle'), awayBody: t('awayBody') };
}

// ---------- Found again after a restart ----------

export type BotKind = 'pilot' | 'copy' | 'grid' | 'chase';
export const BOT_KINDS: readonly BotKind[] = ['pilot', 'copy', 'grid', 'chase'];
const TAGS: Readonly<Record<BotKind, string>> = { pilot: PILOT_TAG, copy: COPY_TAG, grid: GRID_TAG, chase: CHASE_TAG };

/** Which of RXN's bots an order's cloid names, by its tag — or null: the person's own, the Guard's, an agent's. */
export function botKindOf(cloid: unknown): BotKind | null {
  return BOT_KINDS.find((kind) => taggedWith(cloid, [TAGS[kind]])) ?? null;
}

export type Reconciled = Readonly<{
  /** The bots' orders resting on the account, by kind. */
  found: Readonly<Record<BotKind, number>>;
  /** Those this page wrote before they went: its own bots go on with them. */
  ours: number;
  /** Bots' orders this page never wrote: another executor's, on another device or browser — their markets are not this page's to drive. */
  foreign: number;
  foreignCoins: readonly string[];
}>;

/**
 * The account's open orders after a restart, by the bots' cloid tags: which are the bots' of this page — each cloid it
 * wrote before the order went — and which another executor placed. Orders without a bot's tag are not counted.
 */
export function reconcile(orders: readonly Readonly<{ coin: string; cloid: string | null }>[], written: ReadonlySet<string>): Reconciled {
  const found: Record<BotKind, number> = { pilot: 0, copy: 0, grid: 0, chase: 0 };
  let ours = 0;
  const foreign = new Set<string>();
  let foreignCount = 0;
  for (const o of orders) {
    const kind = botKindOf(o.cloid);
    if (!kind) continue;
    found[kind] += 1;
    if (written.has(o.cloid!.toLowerCase())) ours += 1;
    else {
      foreignCount += 1;
      foreign.add(o.coin);
    }
  }
  return { found, ours, foreign: foreignCount, foreignCoins: [...foreign].sort() };
}

/** Every cloid this page's bots wrote down before their orders went, lower case. */
export function writtenCloids(x: Readonly<{ runs: readonly Readonly<{ written: readonly string[] }>[]; copies: readonly Readonly<{ written: readonly string[] }>[]; grids: readonly Readonly<{ orders: Readonly<Record<string, unknown>> }>[]; chases: readonly Readonly<{ cloid: string | null; sending: string | null }>[] }>): ReadonlySet<string> {
  const out = new Set<string>();
  const add = (c: unknown) => typeof c === 'string' && out.add(c.toLowerCase());
  for (const r of x.runs) r.written.forEach(add);
  for (const c of x.copies) c.written.forEach(add);
  for (const g of x.grids) Object.keys(g.orders).forEach(add);
  for (const c of x.chases) {
    add(c.cloid);
    add(c.sending);
  }
  return out;
}

// ---------- The executor's own journal ----------

/** The executor's journal's domain: a line of it never passes as a run's (`journal.ts`). */
export const DESK_JOURNAL_DOMAIN = 'RXN desktop executor journal v1';
/** Lines kept: the newest. */
export const DESK_JOURNAL_KEPT = 200;

export type DeskJournal = Readonly<{ journal: readonly JournalLine[]; head: string }>;

/**
 * What the executor writes: `drive` — this page took the account's bots, `found` — the bots' orders read on the account
 * after a start (`reconcile`), `stop_all` — «Stop all» from the tray or a button, and what it did, `released` — the page
 * let the account go (another wallet, the page closed).
 */
export type DeskWhat = 'drive' | 'found' | 'stop_all' | 'released';
export const DESK_WHATS: readonly DeskWhat[] = ['drive', 'found', 'stop_all', 'released'];

export function deskLineHash(prev: string, t: number, what: string, detail: JournalDetail): string {
  return sha256Hex(`${DESK_JOURNAL_DOMAIN}\n${prev}\n${canonicalJson({ t, what, detail })}`);
}

export const emptyDesk = (): DeskJournal => ({ journal: [], head: '' });

/** One more line, chained to the head. */
export function deskLine(desk: DeskJournal, t: number, what: DeskWhat, detail: JournalDetail = {}): DeskJournal {
  const prev = desk.head || GENESIS;
  const line: JournalLine = { t, what, detail, prev, hash: deskLineHash(prev, t, what, detail) };
  const journal = [...desk.journal, line];
  return { journal: journal.length > DESK_JOURNAL_KEPT ? journal.slice(-DESK_JOURNAL_KEPT) : journal, head: line.hash };
}

/** Whether the kept journal is whole: every line hashes to itself and names the one before it, the last is the head. */
export function deskWhole(desk: DeskJournal): boolean {
  let prev: string | null = null;
  for (const line of desk.journal) {
    if (prev !== null && line.prev !== prev) return false;
    if (deskLineHash(line.prev, line.t, line.what, line.detail) !== line.hash) return false;
    prev = line.hash;
  }
  return desk.journal.length === 0 ? desk.head === '' || desk.head === GENESIS : prev === desk.head;
}

/** A kept journal read back: whole, or a new one — a journal changed by hand is not continued. */
export function parseDesk(raw: unknown): DeskJournal {
  const d = raw as { journal?: unknown; head?: unknown } | null;
  if (!d || !Array.isArray(d.journal) || typeof d.head !== 'string') return emptyDesk();
  const desk = { journal: d.journal as JournalLine[], head: d.head };
  try {
    return deskWhole(desk) ? desk : emptyDesk();
  } catch {
    return emptyDesk();
  }
}

// ---------- «Stop all» from the tray ----------

/**
 * What «Stop all» did, for the journal: the bots' orders cancelled and kept, the chases asked to stop, RXN's TWAPs
 * cancelled and refused, the list of TWAPs not read (1), and the grids and the chases still running at its end.
 */
export type StopEverything = Readonly<{ ok: boolean; cancelled: number; kept: number; chases: number; twaps: number; twapsLeft: number; twapsUnread: number; gridsLeft: number; chasesLeft: number }>;

/**
 * What «Stop all» could not stop, for the page to say (`useDesk.left`), or null when it stopped all it was asked to: of
 * the grids (`gridCoins`) and the chases (`chaseIds`) it asked to stop, those still running now — this page's or another
 * tab's — by their markets; the TWAPs RXN started here whose cancel was refused; and whether Hyperliquid's list of TWAPs
 * went unread, so none was cancelled.
 */
export function stopLeftOf(x: Readonly<{ grids: readonly (State & Readonly<{ coin: string }>)[]; chases: readonly (State & Readonly<{ id: string; plan: Readonly<{ coin: string }> }>)[]; gridCoins: ReadonlySet<string>; chaseIds: ReadonlySet<string>; twapsLeft: number; twapsUnread: boolean }>): StopLeft | null {
  const grids = [...new Set(x.grids.filter((g) => x.gridCoins.has(g.coin) && gridLive(g)).map((g) => g.coin))].sort();
  const chases = [...new Set(x.chases.filter((c) => x.chaseIds.has(c.id) && chaseLive(c)).map((c) => c.plan.coin))].sort();
  if (grids.length === 0 && chases.length === 0 && x.twapsLeft === 0 && !x.twapsUnread) return null;
  return { grids, chases, twaps: x.twapsLeft, twapsUnread: x.twapsUnread };
}

/**
 * The chases of an account as the tab that drives them wrote them down (`CHASES_KEPT`, the chases' own store), for a page
 * that has no chase store of its own (rxn.gg/autopilot): each one another tab's or window's (`away`). A record that is
 * not an account's chases, or a chase without its id, market or state, is none — a chase taken off when it ended is gone.
 */
export function keptChases(raw: unknown, owner: string): readonly ChaseLite[] {
  const mine = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)[owner] : null;
  if (!mine || typeof mine !== 'object') return [];
  const out: ChaseLite[] = [];
  for (const c of Object.values(mine as Record<string, unknown>)) {
    const x = c as { id?: unknown; state?: unknown; plan?: { coin?: unknown } | null; cloid?: unknown; sending?: unknown } | null;
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || typeof x.state !== 'string' || !x.plan || typeof x.plan.coin !== 'string') continue;
    out.push({ id: x.id, state: x.state, away: true, plan: { coin: x.plan.coin }, cloid: typeof x.cloid === 'string' ? x.cloid : null, sending: typeof x.sending === 'string' ? x.sending : null });
  }
  return out;
}

/**
 * The TWAPs «Stop all» cancels: only those RXN started — the ticket's, on this device, whose ids it kept when Hyperliquid
 * answered (`rxn.twaps.v1`, `rxnTwapIds` in `lib/trading/store.ts`) — that Hyperliquid says still run. A TWAP started on
 * Hyperliquid's own site, by another app or on another device is not RXN's to stop: it runs on, and is not counted. An id
 * Hyperliquid's list read back from the slices' fills proves nothing of who started it, so only a kept id counts.
 */
export function twapsToStop<T extends Readonly<{ running: boolean; twapId: number | null }>>(twaps: readonly T[], rxn: ReadonlySet<number>): Readonly<{ stop: readonly T[] }> {
  return { stop: twaps.filter((t) => t.running && t.twapId !== null && rxn.has(t.twapId)) };
}
