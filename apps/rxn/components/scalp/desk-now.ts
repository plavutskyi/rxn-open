'use client';

import { create } from 'zustand';

/**
 * The desk of ladders as it stands now, across its windows (`RXN_DOM`): every ladder is a window of its own, so what the
 * desk shares lives here rather than in one block — which ladder the pointer is over (the desk's keys act on it and its
 * depth is read the oftenest), the desk's one line (what a key did, or why it waited) and the chart's market once it has
 * settled after a change (a key that opens waits that long). Pure but for the store. Relative imports only.
 */

/** How long the desk's line stays. */
export const DESK_SAID_MS = 4_000;

export type DeskNow = Readonly<{
  /** The market of the ladder under the pointer; null — none. */
  over: string | null;
  /** The desk's line; null — nothing to say. */
  said: string | null;
  /** The chart's market once it settled after a change; null — still settling. */
  settled: string | null;
}>;

let saidTimer: ReturnType<typeof setTimeout> | null = null;

export const useDeskNow = create<
  DeskNow & {
    setOver: (coin: string | null) => void;
    say: (line: string) => void;
    setSettled: (coin: string | null) => void;
  }
>((set, get) => ({
  over: null,
  said: null,
  settled: null,
  setOver: (coin) => {
    if (get().over !== coin) set({ over: coin });
  },
  say: (line) => {
    set({ said: line });
    if (saidTimer) clearTimeout(saidTimer);
    saidTimer = setTimeout(() => {
      saidTimer = null;
      set({ said: null });
    }, DESK_SAID_MS);
  },
  setSettled: (coin) => set({ settled: coin }),
}));
