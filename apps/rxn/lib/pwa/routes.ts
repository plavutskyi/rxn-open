import { create } from 'zustand';
import { DEFAULT_ROUTES, kindsOn, routeKindOf, routeOn, sanitizeRoutes, withRoute, type Channel, type RouteKind, type Routes } from '../../engine/alerts-routes.ts';
import { changeSetting, settingsNow } from '../bar/use-settings.ts';
import { NOTIFY } from '../network.ts';
import type { Note } from './notes';

/**
 * The notifications screen's choices on this device: which kind of notification goes where — the open terminal,
 * push, Telegram — and the Telegram chat linked from here (its settings key, the address it follows). Kept in this
 * browser; the terminal's notes ask `terminalTakes`, push tells the server `kindsOn(routes, 'push')`, and the Telegram
 * bot holds its own copy, set with the key. Off (`RXN_NOTIFY`), every note goes as it always has.
 *
 * The terminal's fills follow the gear's «Fill notifications» (`fillNotify`), which the terminal reads: the screen keeps it
 * on while fills or the bots' actions go to the terminal, and reads it as its start where the person turned it off before.
 */

const STORE = 'rxn.notify.v1';

/**
 * The chat linked from this screen: its key (only this browser has it), the address, when it was linked — and whether the
 * key may change what the chat gets (`manage`, as the bot last said: a link the wallet signed); not said — it reads only.
 */
export type TelegramLink = Readonly<{ key: string; address: string; at: number; manage?: boolean }>;

type Kept = Readonly<{ routes: Routes; telegram: TelegramLink | null }>;

const KEY = /^[A-Za-z0-9_-]{32}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** What this browser kept, checked: routes cell by cell, a link only whole. Nothing kept — the defaults, the gear's fills as set. */
export function keptOf(raw: unknown, fillNotify: boolean): Kept {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const link = value?.telegram && typeof value.telegram === 'object' ? (value.telegram as Record<string, unknown>) : null;
  const telegram =
    link && typeof link.key === 'string' && KEY.test(link.key) && typeof link.address === 'string' && ADDRESS.test(link.address) && typeof link.at === 'number' && Number.isFinite(link.at)
      ? { key: link.key, address: link.address, at: link.at, ...(typeof link.manage === 'boolean' ? { manage: link.manage } : {}) }
      : null;
  if (value?.routes) return { routes: sanitizeRoutes(value.routes), telegram };
  // First visit to the screen: a person who turned fill notifications off in the gear keeps them off in the terminal.
  const routes = fillNotify ? DEFAULT_ROUTES : withRoute(withRoute(DEFAULT_ROUTES, 'fills', 'terminal', false), 'bots', 'terminal', false);
  return { routes, telegram };
}

function readKept(): Kept {
  let fillNotify = true;
  try {
    fillNotify = settingsNow().fillNotify;
    return keptOf(JSON.parse(localStorage.getItem(STORE) ?? 'null'), fillNotify);
  } catch {
    return keptOf(null, fillNotify);
  }
}

function writeKept(kept: Kept): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(kept));
  } catch {
    // A private window keeps nothing: the choice holds for this visit.
  }
}

type State = Kept & {
  /** One cell: kind × channel. */
  set: (kind: RouteKind, channel: Channel, on: boolean) => void;
  /** The chat linked from here; null — forgotten (its key no longer sets anything). */
  setTelegram: (link: TelegramLink | null) => void;
  /** The Telegram column as the bot says it is: its kinds, written over this device's copy. */
  fromBot: (kinds: readonly string[]) => void;
};

export const useRoutes = create<State>((set, get) => {
  const keep = (next: Partial<Kept>) => {
    set(next);
    writeKept({ routes: get().routes, telegram: get().telegram });
  };
  return {
    routes: DEFAULT_ROUTES,
    telegram: null,
    set: (kind, channel, on) => {
      const routes = withRoute(get().routes, kind, channel, on);
      keep({ routes });
      // The terminal reads fills by the gear's switch: on while either row sends fills there.
      if (channel === 'terminal' && (kind === 'fills' || kind === 'bots')) {
        const fillNotify = routes.fills.terminal || routes.bots.terminal;
        if (settingsNow().fillNotify !== fillNotify) changeSetting({ fillNotify });
      }
    },
    setTelegram: (telegram) => keep({ telegram }),
    fromBot: (kinds) => {
      let routes = get().routes;
      for (const kind of Object.keys(routes) as RouteKind[]) routes = withRoute(routes, kind, 'telegram', kinds.includes(kind));
      if (JSON.stringify(routes) !== JSON.stringify(get().routes)) keep({ routes });
    },
  };
});

/** Reads this device's choices once, then keeps tabs in step. */
export function startRoutes(): () => void {
  const read = () => useRoutes.setState(readKept());
  read();
  const changed = (event: StorageEvent) => event.key === STORE && read();
  window.addEventListener('storage', changed);
  return () => window.removeEventListener('storage', changed);
}

/** Whether the open terminal says a note: always without the screen; with it, as its row says for the terminal. */
export function terminalTakes(note: Pick<Note, 'kind' | 'actor'>, routes: Routes = useRoutes.getState().routes, on: boolean = NOTIFY): boolean {
  if (!on) return true;
  const kind = routeKindOf(note.kind, note.actor);
  return kind === null || routeOn(routes, 'terminal', kind);
}

/** The kinds push takes for this browser, told to the server with its subscription; none without the screen — every kind. */
export function pushKinds(routes: Routes = useRoutes.getState().routes, on: boolean = NOTIFY): readonly RouteKind[] | undefined {
  return on ? kindsOn(routes, 'push') : undefined;
}
