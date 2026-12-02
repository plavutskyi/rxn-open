import { create } from 'zustand';
import { DEFAULT_PICK, MOST_PICKS, parsePick, parsePicks, samePick, VIEWS, type KeptPick, type MoverPick, type View } from '../../engine/movers.ts';
import { MARKET_CLASSES } from '../market/classes.ts';

/**
 * What the screener keeps on this device: the pick it was last on, a person's own picks (at most eight) and
 * how many columns the grid stands in. Kept in the browser only; nothing is sent.
 */

export const KEPT_KEY = 'rxn.screener.picks.v1';
export const COLUMNS = [3, 4, 6] as const;
export type Columns = (typeof COLUMNS)[number];

type Kept = Readonly<{ last: MoverPick; picks: readonly KeptPick[]; columns: Columns }>;

type State = Kept &
  Readonly<{
    loaded: boolean;
    /** Reads what the device keeps; `views` — the views this build offers (`viewsOf`): a pick of another is none. */
    load: (views?: readonly View[]) => void;
    setLast: (pick: MoverPick) => void;
    /** Keeps a pick; the same settings kept already — that one. Returns its id, or null when eight are kept. */
    save: (pick: MoverPick) => string | null;
    remove: (id: string) => void;
    setColumns: (columns: Columns) => void;
  }>;

const FIRST: Kept = { last: DEFAULT_PICK, picks: [], columns: 4 };

function read(views: readonly View[]): Kept {
  try {
    const raw = JSON.parse(localStorage.getItem(KEPT_KEY) ?? 'null') as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') return FIRST;
    const columns = COLUMNS.includes(raw.columns as Columns) ? (raw.columns as Columns) : FIRST.columns;
    return { last: parsePick(raw.last, MARKET_CLASSES, views) ?? DEFAULT_PICK, picks: parsePicks(raw.picks, MARKET_CLASSES, views), columns };
  } catch {
    return FIRST;
  }
}

function write(kept: Kept): void {
  try {
    localStorage.setItem(KEPT_KEY, JSON.stringify(kept));
  } catch {
    // Kept for this visit only.
  }
}

const idOf = (): string => Math.random().toString(36).slice(2, 10) || 'p';

export const useKept = create<State>((set, get) => {
  const keep = (next: Partial<Kept>) => {
    set(next);
    const { last, picks, columns } = get();
    write({ last, picks, columns });
  };
  return {
    ...FIRST,
    loaded: false,
    load: (views = VIEWS) => set({ ...read(views), loaded: true }),
    setLast: (last) => keep({ last }),
    save: (pick) => {
      const same = get().picks.find((p) => samePick(p, pick));
      if (same) return same.id;
      if (get().picks.length >= MOST_PICKS) return null;
      const id = idOf();
      keep({ picks: [...get().picks, { ...pick, id }] });
      return id;
    },
    remove: (id) => keep({ picks: get().picks.filter((p) => p.id !== id) }),
    setColumns: (columns) => keep({ columns }),
  };
});
