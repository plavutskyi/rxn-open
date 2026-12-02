import { create } from 'zustand';
import { LIST_TABS, type ListTab } from './categories.ts';
import type { SortDir, SortKey } from './list.ts';

/**
 * The spot market page's own choices: the pair on screen, the person's favourite pairs, the list's order and tab,
 * live or practice, whether small balances are folded away — the last five kept on this device — and what one part of the
 * page hands the ticket: a price from the book, a side from a balance's Buy or Sell, the phone's ticket opened.
 */

const FAVS_KEY = 'rxn.spot.favs.v1';
const SORT_KEY = 'rxn.spot.sort.v1';
const MODE_KEY = 'rxn.spot.mode.v1';
const SMALL_KEY = 'rxn.spot.small.v1';
const TAB_KEY = 'rxn.spot.tab.v1';

/** The pairs a new visitor sees starred: none — a star is the person's own word. */
const NO_FAVS: ReadonlySet<string> = new Set();

export type DeskMode = 'live' | 'practice';

export type DeskSide = 'buy' | 'sell';
export type DeskType = 'limit' | 'market';

/**
 * What the ticket is handed: a side, a type, a price from the book (the ticket writes it on the order's grid) — each only
 * when said; `n` tells one hand-off from the next.
 */
export type Draft = Readonly<{ n: number; side?: DeskSide; type?: DeskType; price?: number }>;

type State = {
  loaded: boolean;
  /** The pair on screen, by its coin («@142»); null until the list is read. */
  coin: string | null;
  favs: ReadonlySet<string>;
  sort: Readonly<{ key: SortKey; dir: SortDir }>;
  /** The list's tab: All, Favourites, a kind or New. */
  tab: ListTab;
  mode: DeskMode;
  hideSmall: boolean;
  draft: Draft;
  /** The ticket's order type as last chosen: a phone's ticket opens again on it. For this visit only. */
  type: DeskType;
  /** A phone's ticket, open over the page. */
  sheet: boolean;
  load: () => void;
  choose: (coin: string) => void;
  star: (coin: string) => void;
  sortBy: (key: SortKey) => void;
  setTab: (tab: ListTab) => void;
  setMode: (mode: DeskMode) => void;
  setHideSmall: (on: boolean) => void;
  hand: (draft: Omit<Draft, 'n'>, open?: boolean) => void;
  setSheet: (open: boolean) => void;
  setType: (type: DeskType) => void;
};

const keep = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* A browser that keeps nothing keeps the choice for this visit. */
  }
};

const kept = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const SORT_KEYS: readonly SortKey[] = ['volume', 'change', 'price', 'name'];

export const useSpotDesk = create<State>((set, get) => ({
  loaded: false,
  coin: null,
  favs: NO_FAVS,
  sort: { key: 'volume', dir: 'down' },
  tab: 'all',
  mode: 'live',
  hideSmall: false,
  draft: { n: 0 },
  type: 'limit',
  sheet: false,
  load: () => {
    if (get().loaded) return;
    let favs: ReadonlySet<string> = NO_FAVS;
    try {
      const list = JSON.parse(kept(FAVS_KEY) ?? '[]') as unknown;
      if (Array.isArray(list)) favs = new Set(list.filter((c): c is string => typeof c === 'string' && c.length <= 24).slice(0, 100));
    } catch {
      /* Nothing readable kept: no stars. */
    }
    const [key, dir] = (kept(SORT_KEY) ?? '').split(':');
    const sort = SORT_KEYS.includes(key as SortKey) && (dir === 'up' || dir === 'down') ? { key: key as SortKey, dir: dir as SortDir } : get().sort;
    const tab = LIST_TABS.find((one) => one === kept(TAB_KEY)) ?? 'all';
    set({ loaded: true, favs, sort, tab, mode: kept(MODE_KEY) === 'practice' ? 'practice' : 'live', hideSmall: kept(SMALL_KEY) === '1' });
  },
  choose: (coin) => {
    if (get().coin !== coin) set({ coin, draft: { n: get().draft.n + 1 } });
  },
  star: (coin) => {
    const favs = new Set(get().favs);
    if (favs.has(coin)) favs.delete(coin);
    else favs.add(coin);
    set({ favs });
    keep(FAVS_KEY, favs.size ? JSON.stringify([...favs]) : null);
  },
  sortBy: (key) => {
    const now = get().sort;
    /* The same column again turns the order round; another starts on its natural way (names A→Z, figures high first). */
    const sort = now.key === key ? { key, dir: now.dir === 'down' ? ('up' as const) : ('down' as const) } : { key, dir: key === 'name' ? ('up' as const) : ('down' as const) };
    set({ sort });
    keep(SORT_KEY, `${sort.key}:${sort.dir}`);
  },
  setTab: (tab) => {
    set({ tab });
    keep(TAB_KEY, tab === 'all' ? null : tab);
  },
  setMode: (mode) => {
    set({ mode });
    keep(MODE_KEY, mode === 'practice' ? 'practice' : null);
  },
  setHideSmall: (on) => {
    set({ hideSmall: on });
    keep(SMALL_KEY, on ? '1' : null);
  },
  hand: (draft, open = false) => set({ draft: { ...draft, n: get().draft.n + 1 }, ...(open ? { sheet: true } : {}) }),
  setSheet: (open) => set({ sheet: open }),
  setType: (type) => set({ type }),
}));
