import { create } from 'zustand';

/**
 * Which list the Journal shows — the orders' receipts or the algorithms' runs, and on rxn.gg/portfolio the
 * person's own trades where the build has the trader journal (`RXN_JOURNAL`: then it opens on them) — and which
 * run stands open: a receipt of an algorithm's order opens its run from there. For this visit only.
 */
export type JournalTab = 'orders' | 'runs' | 'trades';

type State = Readonly<{
  tab: JournalTab;
  open: string | null;
  set(tab: JournalTab): void;
  toggle(runId: string): void;
  show(runId: string): void;
}>;

export const useJournalView = create<State>((set, get) => ({
  tab: process.env.NEXT_PUBLIC_RXN_JOURNAL === 'on' ? 'trades' : 'orders',
  open: null,
  set: (tab) => set({ tab }),
  toggle: (runId) => set({ open: get().open === runId ? null : runId }),
  show: (runId) => set({ tab: 'runs', open: runId }),
}));
