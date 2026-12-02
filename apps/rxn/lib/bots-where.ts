/**
 * Where a bot runs now, for any bot's page — the grid's in the ticket too — without reaching the
 * autopilot's code (`lib/pilot/`, behind its own door): one word, and whether the RXN desktop app keeps a page that
 * drives running with its window closed (an app with the tray, `apps/rxn-desktop/src-tauri/src/tray.rs`).
 *
 * And the handles of the live grids and the chases for the app's executor: the grid's panel (`components/trading/LiveGrid.tsx`,
 * the one way to its store) and the chases' store (`lib/trading/algo/store.ts`, loaded only by the trading screen: its ticket,
 * positions and keys) hand theirs here, only in a build with the bots with the terminal closed, so the executor counts and stops the
 * grids and the chases this page drives without ever loading their stores itself. Not handed — no grid or chase on this
 * page: none is counted, and a page without them (rxn.gg/autopilot) never loads their code or takes their lock; its
 * «Stop all» reads the chases another tab wrote down (`CHASES_KEPT`) and asks that tab on their channel (`CHASES_CHANNEL`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** Where this page is, as the autopilot names it: the desktop app's desk window, or a tab. */
export type WhereHost = 'desktop' | 'tab';

/** Where a bot runs now: `app` — in the RXN app on this computer, its window closed too; `tab` — while this tab is open; `window` — while this window of the app is open; `elsewhere` — another tab or window drives it. */
export type BotWhere = 'app' | 'tab' | 'window' | 'elsewhere';

/**
 * `host` — where this page is; `driving` — this page drives the bot; `offScreen` — closing this window leaves the bots of
 * the app running off the screen: the first desk of an app with the tray (`appKeepsBots`), with the flag on. Another desk
 * window closes for real, and the bots it drives stop with it: there a bot runs «while this window is open».
 */
export function botWhere(x: Readonly<{ host: WhereHost; driving: boolean; offScreen: boolean }>): BotWhere {
  if (x.host === 'desktop' && x.offScreen) return 'app';
  if (!x.driving) return 'elsewhere';
  return x.host === 'desktop' ? 'window' : 'tab';
}

type Desk = { v?: unknown; role?: unknown; pilot?: Record<string, unknown> };

/** Where this page is: the app's desk window (a bridge it knows), or a tab — a browser, or a block's window of the app. */
export function whereHostOf(win: unknown): WhereHost {
  try {
    const desk = (win as { __RXN_DESKTOP__?: Desk } | null)?.__RXN_DESKTOP__;
    return desk && desk.v === 1 && desk.role === 'desk' ? 'desktop' : 'tab';
  } catch {
    return 'tab';
  }
}

/**
 * Whether closing this window leaves the app's bots running off the screen: the first desk of an app with the tray
 * (`pilot.first`, `apps/rxn-desktop/bridge/bridge.js`) — closing it takes every window off the screen while a bot is driven
 * (`src-tauri/src/lib.rs`). Another desk window is destroyed when closed: its own bots stop there.
 */
export function appKeepsBots(win: unknown): boolean {
  if (whereHostOf(win) !== 'desktop') return false;
  const pilot = (win as { __RXN_DESKTOP__: Desk }).__RXN_DESKTOP__.pilot;
  return Boolean(pilot && typeof pilot.live === 'function' && typeof pilot.onStopAll === 'function' && pilot.first === true);
}

// ---------- The live grids' and the chases' handles ----------

/** A handle's place: handed once its module loads, read by the executor, which hears when it comes or goes. */
function slot<T>() {
  let held: T | null = null;
  const listeners = new Set<() => void>();
  return {
    set(handle: T | null): void {
      held = handle;
      for (const listener of [...listeners]) listener();
    },
    get: (): T | null => held,
    on(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** A live grid as the executor reads it: its market, its state, another tab driving it, the ids it wrote. */
export type GridLite = Readonly<{ coin: string; state: string; away?: boolean; orders: Readonly<Record<string, unknown>> }>;
export type GridHandle = Readonly<{ grids(): readonly GridLite[]; stop(coin: string): Promise<void>; subscribe(listener: () => void): () => void }>;

const grids = slot<GridHandle>();

/** The grid's panel hands its store's handle here once its chunk loads. */
export function setGridHandle(handle: GridHandle | null): void {
  grids.set(handle);
}

/** The handle, or null: no live grid on this page. */
export function gridHandle(): GridHandle | null {
  return grids.get();
}

/** Told when the handle comes or goes. */
export function onGridHandle(listener: () => void): () => void {
  return grids.on(listener);
}

/**
 * Where the chases' store writes down the chases its tab drives (`lib/trading/algo/store.ts`): by account, then by id, a
 * chase taken off once it is over. Every other tab reads it; only the tab that drives them writes it.
 */
export const CHASES_KEPT = 'rxn.chases.v3';
/** The tabs' channel of the chases: what a tab says to the one that drives an account's chases. */
export const CHASES_CHANNEL = 'rxn.chases';
/** A word on that channel: a panic, a market's chases or one chase to stop — heard by the tab whose account it names. */
export type ChaseWord = Readonly<{ owner: string } & ({ kind: 'panic' } | { kind: 'stop'; coin: string } | { kind: 'stopId'; id: string })>;

/** A chase as the executor reads it: its id and market, its state, another tab driving it, the ids it wrote. */
export type ChaseLite = Readonly<{ id: string; state: string; away?: boolean; plan: Readonly<{ coin: string }>; cloid: string | null; sending: string | null }>;
/** `stop` — a chase this page drives stops here, its order taken off; one another tab drives is asked of that tab. */
export type ChaseHandle = Readonly<{ chases(): readonly ChaseLite[]; stop(id: string): Promise<void>; subscribe(listener: () => void): () => void }>;

const chases = slot<ChaseHandle>();

/** The chases' store hands its handle here as it loads. */
export function setChaseHandle(handle: ChaseHandle | null): void {
  chases.set(handle);
}

/** The handle, or null: no chase's code on this page. */
export function chaseHandle(): ChaseHandle | null {
  return chases.get();
}

/** Told when the handle comes or goes. */
export function onChaseHandle(listener: () => void): () => void {
  return chases.on(listener);
}

/**
 * The tabs' channel of RXN's own TWAP and trailing stop (`lib/algos/store.ts`): a panic in any tab, a «Stop all», or one
 * run to stop — heard by the tab that drives the account's runs, which stops them. A page without their store (the
 * autopilot) only speaks on it.
 */
export const OWN_ALGOS_CHANNEL = 'rxn.algos.own';
export type OwnAlgosWord = Readonly<{ owner: string } & ({ kind: 'panic' } | { kind: 'stopAll' } | { kind: 'stopId'; id: string })>;

/** Ask every tab of this browser to stop the account's own TWAPs and trailing stops: on the channel opened for the word alone. */
export function askOwnAlgosStop(owner: string): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(OWN_ALGOS_CHANNEL);
    channel.postMessage({ owner: owner.toLowerCase(), kind: 'stopAll' } satisfies OwnAlgosWord);
    channel.close();
  } catch {
    /* No other tab hears it: each run stops on its own card. */
  }
}
