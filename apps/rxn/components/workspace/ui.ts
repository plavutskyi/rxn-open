import type { DockviewApi } from 'dockview-react';
import { create } from 'zustand';

/**
 * What the desk shows over its windows in this page: the one menu open, where it opens, and a line for a
 * moment. Never kept, never sent to another page.
 */

import type { InstrumentKind } from '@/lib/workspace/contract';

export type Menu =
  /** A window's market search; `ticker` — typed on the desk: the coin's perp and spot books and charts open with it. */
  | Readonly<{ kind: 'market'; window: string; x: number; y: number; text: string; ticker?: boolean; initialKind?: InstrumentKind }>
  | Readonly<{ kind: 'link'; window: string; x: number; y: number }>
  | Readonly<{ kind: 'tab'; window: string; x: number; y: number }>
  | Readonly<{ kind: 'split'; window: string; x: number; y: number }>
  | Readonly<{ kind: 'add'; x: number; y: number; near: string | null }>
  | Readonly<{ kind: 'layouts' | 'settings' | 'pageAdd' | 'popouts' | 'theme' | 'tools'; x: number; y: number }>;

type Ui = {
  menu: Menu | null;
  note: string | null;
  open: (menu: Menu) => void;
  close: () => void;
  say: (note: string) => void;
};

let noteTimer: ReturnType<typeof setTimeout> | null = null;

export const useUi = create<Ui>((set) => ({
  menu: null,
  note: null,
  open: (menu) => set({ menu }),
  close: () => set({ menu: null }),
  say: (note) => {
    if (noteTimer) clearTimeout(noteTimer);
    set({ note });
    noteTimer = setTimeout(() => set({ note: null }), 5_000);
  },
}));

/** A menu's place under the element that opened it. */
export const below = (el: Element | null, alignEnd = false): { x: number; y: number } => {
  const r = el?.getBoundingClientRect();
  if (!r) return { x: 80, y: 80 };
  return { x: alignEnd ? r.right : r.left, y: r.bottom + 4 };
};

/** The layout library's handle of this page's board, for the desk's keys. */
let board: DockviewApi | null = null;
export const setBoard = (api: DockviewApi | null) => {
  board = api;
};
export const boardApi = (): DockviewApi | null => board;
