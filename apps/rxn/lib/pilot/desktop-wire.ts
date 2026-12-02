/**
 * The bots with the terminal closed: the page that drives the person's bots, wired to the RXN desktop app
 * (`desktop.ts` says what, purely). Behind its own flag, `RXN_BOTS_AWAY`, on only beside the autopilot's (`RXN_PILOT`):
 * loaded only through `desk-state.ts` `deskWire`, in a build with the flag — a build without it leaves this module out of
 * the bundle. Outside the app, or in an app without the tray (`__RXN_DESKTOP__.pilot.live`), nothing here runs and closing
 * the window closes the app, as before.
 *
 * - **The grids and the chases by their handles** (`lib/bots-where.ts`), never by their stores: a page without them
 *   (rxn.gg/autopilot, /agents/connect, /bridge) loads neither, nor their locks; the trading screen hands them as their
 *   code loads there. Its «Stop all» still reaches a chase another tab or window drives: it reads the account's chases as
 *   that tab wrote them down and asks that tab on the chases' channel, opened for the ask alone.
 *
 * - **Wired once for the whole document**, as this module loads — not by a component: the bots' stores and their clocks
 *   live as long as the document, and so do the count it tells the app and its ear for the tray's «Stop all bots»; no
 *   component mounted, unmounted or mounted twice drops them. RXN's pages are documents of their own: leaving the trading
 *   screen by a link (Docs) ends this one and its bots' steps with it — the app counts the window from nothing as the next
 *   page starts loading (`PageLoadEvent::Started`, `src-tauri/src/pilot.rs`), and a count no longer renewed runs out.
 * - **How many bots this page drives** goes to the app whenever it changes and again every `PULSE_MS` — the autopilot's
 *   runs, the copies, the grids, the chases, and a «Stop all» on its way — with the tray's words in the page's language.
 *   While one is driven, closing the terminal leaves the page running off the screen; once none is, the app closes as before.
 * - **«Stop all» from the tray** is the page's own «Stop all» (`stopEverything`), the same as its buttons; what it could
 *   not stop is kept for the page to say (`useDesk.left`), not only written in the journal.
 * - **The executor's journal** (`rxn.pilot.desk.v1`): the account's bots taken, their orders found again on the account
 *   after a start, «Stop all» and what it did, the account let go.
 */

import { readOpenOrders } from '../trading/account.ts';
import type { TwapView } from '../trading/tools/types.ts';
import { rxnTwapIds, useTrading } from '../trading/store.ts';
import { askOwnAlgosStop, CHASES_CHANNEL, CHASES_KEPT, chaseHandle, gridHandle, onChaseHandle, onGridHandle, type ChaseLite, type ChaseWord, type GridLite } from '../bots-where.ts';
import { BOTS_AWAY, PILOT } from '../network.ts';
import { useDesk } from './desk-state.ts';
import { chaseLive, deskLine, gridLive, keptChases, liveBots, parseDesk, reconcile, stopLeftOf, twapsToStop, writtenCloids, type DeskJournal, type DeskWhat, type StopEverything, type TrayWords } from './desktop.ts';
import type { JournalDetail } from './journal.ts';
import { desktopLiveOf } from './lease.ts';
import { usePilot, type StopAllAnswer } from './store.ts';

const KEPT = 'rxn.pilot.desk.v1';
/** How long «Stop all» waits for the grids and the chases to stop — this page's and another tab's — before it sweeps the account. */
export const OWN_STOPS_MS = 5_000;
/** How often the page says its count again, changed or not: the app's report runs out without it (`LIVE_TTL`, `pilot.rs`). */
export const PULSE_MS = 15_000;

/** «Stop all» on its way and what the last one left: one store, light, shared with the pages (`desk-state.ts`). */
export { useDesk };
/** The tray's words in the page's language, for the component that gives them (`components/pilot/Runner.tsx`). */
export { trayWords } from './desktop.ts';

/** The copies as the wire reads them: «Follow»'s store, loaded only in a build with it (`components/pilot/Runner.tsx`). */
type CopyRun = Readonly<{ status: string; written: readonly string[] }>;
export type CopySource = Readonly<{ read(): readonly CopyRun[]; subscribe(listener: () => void): () => void }>;
let copies: () => readonly CopyRun[] = () => [];
let copiesOff: () => void = () => {};
/**
 * «Follow»'s store, once its chunk is loaded: its copies count and stop with the rest. Followed for the whole document —
 * the component that loads it may go, the copies run on — and a source given again takes the place of the one before.
 */
export function setCopies(source: CopySource | null): void {
  copiesOff();
  copies = source ? () => source.read() : () => [];
  copiesOff = source?.subscribe(schedule) ?? (() => {});
  schedule();
}

/** The live grids and the chases on this page, by the handles their code gives (`lib/bots-where.ts`): never their stores. */
const gridsNow = (): readonly GridLite[] => gridHandle()?.grids() ?? [];
const chasesNow = (): readonly ChaseLite[] => chaseHandle()?.chases() ?? [];

/**
 * The account's chases another tab or window drives, as that tab wrote them down — read, never written: a page without
 * the chases' store (rxn.gg/autopilot) neither loads it nor takes its lock.
 */
function keptChasesOf(owner: string): readonly ChaseLite[] {
  try {
    return keptChases(JSON.parse(window.localStorage.getItem(CHASES_KEPT) ?? '{}'), owner);
  } catch {
    return [];
  }
}

/**
 * Each chase asked of the tab that drives it, as its own «Stop» asks it there (`stopId`), on the tabs' channel opened for
 * these words alone: the way to close it again, once «Stop all» has read what became of them. No channel at all — no tab
 * hears it, and the chases are said as not stopped.
 */
function askChases(owner: string, ids: ReadonlySet<string>): () => void {
  if (ids.size === 0 || typeof BroadcastChannel === 'undefined') return () => {};
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(CHASES_CHANNEL);
    for (const id of ids) channel.postMessage({ owner, kind: 'stopId', id } satisfies ChaseWord);
  } catch {
    /* Not said: what still runs is said as not stopped. */
  }
  return () => {
    try {
      channel?.close();
    } catch {
      /* Closed already. */
    }
    channel = null;
  };
}

// ---------- The executor's journal ----------

function journalOf(owner: string): DeskJournal {
  try {
    const all = JSON.parse(window.localStorage.getItem(KEPT) ?? '{}') as Record<string, unknown>;
    return parseDesk(all?.[owner]);
  } catch {
    return parseDesk(null);
  }
}

/** One line in the account's executor journal, kept in this browser or app. */
export function deskSay(owner: string, what: DeskWhat, detail: JournalDetail = {}): void {
  try {
    const all = JSON.parse(window.localStorage.getItem(KEPT) ?? '{}') as Record<string, unknown>;
    all[owner] = deskLine(journalOf(owner), Date.now(), what, detail);
    window.localStorage.setItem(KEPT, JSON.stringify(all));
  } catch {
    /* Kept for this visit only: the runs' own journals still say every order. */
  }
}

/** The account's executor journal as kept here. */
export function deskJournal(owner: string): DeskJournal {
  return journalOf(owner.toLowerCase());
}

// ---------- «Stop all» ----------

/** The work settled and `done()` true, or `ms` gone — whichever is first; the clock let go either way. */
async function settled(work: readonly Promise<unknown>[], done: () => boolean, ms: number): Promise<void> {
  const until = Date.now() + ms;
  let clock: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((resolve) => (clock = setTimeout(resolve, ms)));
  await Promise.race([Promise.allSettled(work), late]);
  /* A chase or a grid another tab drives was only asked: its tab stops it, and this page reads that a moment later. */
  while (!done() && Date.now() < until) await Promise.race([late, new Promise((resolve) => setTimeout(resolve, 100))]);
  clearTimeout(clock);
}

const BUSY: StopAllAnswer = { ok: false, cancelled: 0, kept: 0, closed: 0, asked: 0, unclosed: [], grids: 0, rounds: 0, left: 0, detail: 'busy' };

/**
 * «Stop all», one press for every bot: the chases and the grids stop themselves (their own orders off) — those another tab
 * of this browser or app drives are asked of that tab, which stops them — then the autopilot's «Stop all» sweeps the
 * account from Hyperliquid's list — the runs, the copies, any bot order left, a grid driven elsewhere too — and the TWAPs
 * RXN started on this device that Hyperliquid says still run are cancelled (`twapsToStop`); any other TWAP of the account
 * runs on. With `close`, the bots' positions too — the grids' markets among them: their lines are off Hyperliquid's list
 * by then, so the list alone would not name them. A page with no chase store of its own (rxn.gg/autopilot) reads the
 * account's chases as the tab that drives them wrote them down and asks that tab on the tabs' channel, opened for the ask
 * and closed after it. A grid or a chase still running at the end, a TWAP whose cancel was refused or a list of TWAPs not
 * read is kept in `useDesk.left` for the page to say. One at a time: a press while one is on its way does nothing.
 * `waitMs` — how long the grids and the chases are given to stop before the sweep.
 */
export async function stopEverything(close: boolean, from: 'tray' | 'button', waitMs: number = OWN_STOPS_MS): Promise<StopAllAnswer> {
  if (useDesk.getState().stopping) return BUSY;
  useDesk.setState({ stopping: true, left: null });
  let letChannel = () => {};
  try {
    const chases = chaseHandle();
    const grids = gridHandle();
    /* No chase store here: the account's chases as their tab wrote them down, until it writes them stopped. */
    const account = usePilot.getState().owner ?? useTrading.getState().owner;
    const chasesSeen = (): readonly ChaseLite[] => (chases ? chasesNow() : account ? keptChasesOf(account) : []);
    /* Every chase that runs or waits for its «Resume», and every grid not over — this page's and another tab's. */
    const chaseIds = new Set(chasesSeen().filter(chaseLive).map((c) => c.id));
    const gridCoins = new Set(gridsNow().filter(gridLive).map((g) => g.coin));
    const pending = () => stopLeftOf({ grids: gridsNow(), chases: chasesSeen(), gridCoins, chaseIds, twapsLeft: 0, twapsUnread: false });
    if (!chases && account) letChannel = askChases(account, chaseIds);
    /* RXN's own TWAPs and trailing stops: every tab of this browser that drives the account's stops them. */
    if (account) askOwnAlgosStop(account);
    const stops = [...(chases ? [...chaseIds].map((id) => chases.stop(id)) : []), ...[...gridCoins].map((coin) => grids!.stop(coin))];
    await settled(stops, () => pending() === null, waitMs);
    /* The ask is over: whatever still runs is read below and said. */
    letChannel();
    const answer = await usePilot.getState().stopAll(close, close ? [...gridCoins] : []);
    const trading = useTrading.getState();
    const tools = trading.tools();
    let twaps = 0;
    let twapsLeft = 0;
    let twapsUnread = false;
    if (tools && trading.owner) {
      const ours = rxnTwapIds(trading.owner);
      const running = ours.size === 0 ? { stop: [] } : await tools.reads.twaps().then(
        (all: readonly TwapView[]) => twapsToStop(all, ours),
        () => null,
      );
      if (running === null) twapsUnread = true;
      else {
        for (const twap of running.stop) {
          const out = await tools.cancelTwap({ coin: twap.coin, twapId: twap.twapId! }).catch(() => null);
          if (out?.ok) twaps += 1;
          else twapsLeft += 1;
        }
      }
    }
    /* Read once more at the end: the sweep took a grid's lines off, and its tab stopped it meanwhile. */
    const left = stopLeftOf({ grids: gridsNow(), chases: chasesSeen(), gridCoins, chaseIds, twapsLeft, twapsUnread });
    useDesk.setState({ left });
    const owner = usePilot.getState().owner;
    const did: StopEverything = {
      ok: answer.ok && left === null,
      cancelled: answer.cancelled,
      kept: answer.kept,
      chases: chaseIds.size,
      twaps,
      twapsLeft,
      twapsUnread: twapsUnread ? 1 : 0,
      gridsLeft: left?.grids.length ?? 0,
      chasesLeft: left?.chases.length ?? 0,
    };
    if (owner) deskSay(owner, 'stop_all', { from, close: close ? 1 : 0, ...did, ok: did.ok ? 1 : 0, grids: gridCoins.size });
    return answer;
  } finally {
    letChannel();
    useDesk.setState({ stopping: false });
  }
}

// ---------- What the app is told ----------

let say: (bots: number) => TrayWords = (bots) => ({ open: 'Open RXN', stopAll: 'Stop all bots', quit: 'Quit RXN', running: `RXN · ${bots} bots running`, awayTitle: 'Your bots keep running', awayBody: 'RXN runs them while your computer is on. Open or quit RXN from its icon by the clock.' });
let told = '';
let pending: ReturnType<typeof setTimeout> | null = null;

/** The bots this page drives now, as the app is told: a «Stop all» on its way among them. */
export function botsNow(): number {
  const pilot = usePilot.getState();
  return liveBots({ pilot: { driving: pilot.driving, runs: pilot.runs }, stopping: pilot.stopping || useDesk.getState().stopping, copies: copies(), grids: gridsNow(), chases: chasesNow() });
}

function tell(): void {
  pending = null;
  const desk = typeof window === 'undefined' ? null : desktopLiveOf(window);
  if (!PILOT || !BOTS_AWAY || !desk) return;
  const bots = botsNow();
  const words = say(bots);
  const said = JSON.stringify([bots, words]);
  if (said === told) return;
  told = said;
  void desk.live(bots, words).catch(() => {
    told = '';
  });
}

function schedule(): void {
  if (pending === null && typeof window !== 'undefined') pending = setTimeout(tell, 300);
}

/** The tray's words in the page's language, from the component that wires this (`components/pilot/Runner.tsx`). */
export function setTrayWords(words: (bots: number) => TrayWords): void {
  say = words;
  schedule();
}

// ---------- Found again ----------

/** The account the executor last took. */
let took: string | null = null;
/** How long after taking the account its orders are read: the grids and the chases find what they kept first. */
const FOUND_AFTER_MS = 10_000;

async function tookAccount(owner: string): Promise<void> {
  const mine = () => ({ pilot: usePilot.getState(), grids: gridsNow().filter((g) => !g.away), chases: chasesNow().filter((c) => !c.away) });
  const at = mine();
  deskSay(owner, 'drive', { runs: at.pilot.runs.filter((r) => r.status !== 'stopped').length, copies: copies().filter((c) => c.status === 'running').length, grids: at.grids.filter((g) => g.state !== 'stopped').length, chases: at.chases.filter((c) => c.state === 'running' || c.state === 'paused').length });
  await new Promise((done) => setTimeout(done, FOUND_AFTER_MS));
  if (took !== owner) return;
  const orders = await readOpenOrders(owner, '', undefined, 'trade').catch(() => null);
  if (!orders || took !== owner) return;
  const { pilot, grids, chases } = mine();
  const written = writtenCloids({ runs: pilot.runs, copies: copies(), grids, chases });
  const found = reconcile(
    orders.map((o) => ({ coin: o.coin, cloid: o.cloid ?? null })),
    written,
  );
  deskSay(owner, 'found', { ...found.found, ours: found.ours, foreign: found.foreign, foreignCoins: found.foreignCoins.join(',') || null });
}

/** The one wiring of this document, while it holds. */
let wired: (() => void) | null = null;

/**
 * Wire this page to the desktop app: how many bots it drives, «Stop all» from the tray, the executor's journal. Once a
 * document — it wires itself as this module loads, and a second call returns the same way to let go. Nothing at all
 * without the flags, or outside an app with the tray.
 */
export function wireDesktop(): () => void {
  if (wired) return wired;
  const desk = typeof window === 'undefined' ? null : desktopLiveOf(window);
  if (!PILOT || !BOTS_AWAY || !desk) return () => {};
  const offs = [usePilot.subscribe(schedule), useDesk.subscribe(schedule)];
  /* The grids' and the chases' handles come when their code loads on the trading screen, and may come after this. */
  for (const [on, handle] of [
    [onGridHandle, gridHandle],
    [onChaseHandle, chaseHandle],
  ] as const) {
    let off = () => {};
    const follow = () => {
      off();
      off = handle()?.subscribe(schedule) ?? (() => {});
      schedule();
    };
    offs.push(on(follow), () => off());
    follow();
  }
  offs.push(desk.onStopAll(() => void stopEverything(false, 'tray')));
  const watch = (st: ReturnType<typeof usePilot.getState>) => {
    const now = st.driving && st.owner ? st.owner : null;
    if (now === took) return;
    if (took) deskSay(took, 'released');
    took = now;
    if (now) void tookAccount(now);
  };
  offs.push(usePilot.subscribe(watch));
  watch(usePilot.getState());
  /* Said again, changed or not: the app keeps a report only while the page renews it. */
  const pulse = setInterval(() => {
    told = '';
    tell();
  }, PULSE_MS);
  offs.push(() => clearInterval(pulse));
  schedule();
  const off = () => {
    for (const o of offs) o();
    if (pending !== null) clearTimeout(pending);
    pending = null;
    told = '';
    wired = null;
  };
  wired = off;
  return off;
}

/* Once, for the whole document, as this module loads: no component holds it, so leaving the trading screen keeps it. */
if (typeof window !== 'undefined') wireDesktop();
