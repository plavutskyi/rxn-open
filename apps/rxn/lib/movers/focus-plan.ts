import { create } from 'zustand';
import {
  MAX_FOCUS,
  parseFocusPlan,
  removeFocusItem,
  upsertFocusItem,
  type FocusBias,
  type FocusItem,
  type FocusSetup,
} from '../../engine/screener-pro.ts';

/**
 * Today's Focus Plan: the 1–5 coins a trader picks for today's session — each with a bias
 * (Long / Short / Watch), setup tag, optional 1-line trigger/invalidation note, and reference price at pin time.
 * Stored locally on this device; instant and zero network latency.
 */

export const FOCUS_PLAN_KEY = 'rxn.screener.focus.v1';
const FOCUS_PLAN_AT_KEY = 'rxn.screener.focus.at.v1';

type State = Readonly<{
  items: readonly FocusItem[];
  loaded: boolean;
  revision: number;
  updatedAt: number;
  load: () => void;
  toggleQuick: (coin: string, refPrice: number | null) => 'added' | 'removed' | 'full';
  upsert: (item: Readonly<{ coin: string; bias: FocusBias; setup: FocusSetup; note: string; refPrice: number | null }>) => boolean;
  remove: (coin: string) => void;
  clear: () => void;
  applyRemote: (items: readonly FocusItem[], updatedAt: number) => void;
}>;

function readStorage(): { items: FocusItem[]; updatedAt: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(FOCUS_PLAN_KEY) ?? 'null') as unknown;
    const items = parseFocusPlan(raw);
    const rawAt = Number(localStorage.getItem(FOCUS_PLAN_AT_KEY) ?? '0');
    const maxItemAt = items.reduce((m, it) => Math.max(m, it.addedAt || 0), 0);
    const updatedAt = Number.isFinite(rawAt) && rawAt > 0 ? Math.floor(rawAt) : maxItemAt;
    return { items, updatedAt };
  } catch {
    return { items: [], updatedAt: 0 };
  }
}

function writeStorage(items: readonly FocusItem[], updatedAt: number): void {
  try {
    localStorage.setItem(FOCUS_PLAN_KEY, JSON.stringify(items));
    localStorage.setItem(FOCUS_PLAN_AT_KEY, String(updatedAt));
  } catch {
    // Session-only fallback when storage is unavailable.
  }
}

export const useFocusPlan = create<State>((set, get) => {
  const commit = (items: readonly FocusItem[]) => {
    const now = Date.now();
    set((s) => ({ items, updatedAt: now, revision: s.revision + 1 }));
    writeStorage(items, now);
  };
  return {
    items: [],
    loaded: false,
    revision: 0,
    updatedAt: 0,
    load: () => {
      if (get().loaded) return;
      const { items, updatedAt } = readStorage();
      set({ items, updatedAt, loaded: true });
    },
    toggleQuick: (coin, refPrice) => {
      const cur = get().items;
      if (cur.some((i) => i.coin === coin)) {
        commit(removeFocusItem(cur, coin));
        return 'removed';
      }
      if (cur.length >= MAX_FOCUS) return 'full';
      const res = upsertFocusItem(cur, { coin, bias: 'watch', setup: 'breakout', note: '', addedAt: Date.now(), refPrice });
      if (res.full) return 'full';
      commit(res.items);
      return 'added';
    },
    upsert: ({ coin, bias, setup, note, refPrice }) => {
      const cur = get().items;
      const prev = cur.find((i) => i.coin === coin);
      const res = upsertFocusItem(cur, {
        coin,
        bias,
        setup,
        note,
        addedAt: prev?.addedAt ?? Date.now(),
        refPrice: prev?.refPrice ?? refPrice,
      });
      if (res.full) return false;
      commit(res.items);
      return true;
    },
    remove: (coin) => commit(removeFocusItem(get().items, coin)),
    clear: () => commit([]),
    applyRemote: (items, updatedAt) => {
      const clean = parseFocusPlan(items);
      set({ items: clean, updatedAt, loaded: true });
      writeStorage(clean, updatedAt);
    },
  };
});
