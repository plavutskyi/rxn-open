'use client';

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { hlFetch } from '@/lib/market/info';
import { HL } from '@/lib/network';
import { createPathTrend } from '@/lib/path/trend';
import { close, parsePath, PATH_FRESH, PATH_KEY, pathShown, pathWords, serializePath, stepNow, withFacts, type PathFacts, type PathState, type PathStep } from '@/lib/path/path';
import { keptMe, useMe } from '@/lib/points/me';
import type { TrendBoard } from '../../engine/trend.ts';
import { usePracticeBots } from '@/lib/practice/bot-store';
import { usePracticeGrid } from '@/lib/practice/grid-store';
import type { LedgerEntry } from '@/lib/practice/ledger';
import { usePractice } from '@/lib/practice/store';
import { paperExitsOf } from '../practice/PracticeExits';
import { pathFirst } from '../Visit';

/**
 * The newcomer's path as the page holds it: what this browser kept (`lib/path/path.ts`, Demo's own key), the
 * steps the page sees taken in Demo, and what the funnel hears — the path seen, each step done, finished or closed —
 * once a browser (`components/Visit.tsx` `pathFirst`).
 */

function read(): PathState {
  try {
    return parsePath(localStorage.getItem(PATH_KEY));
  } catch {
    return PATH_FRESH;
  }
}

type Store = Readonly<{
  state: PathState;
  /** What «Keep the plan» said, and the step it stands on; null — nothing. Of this visit only. */
  said: Readonly<{ words: string; step: PathStep | null }> | null;
  /** The path's next state, kept in this browser; false — it holds for this visit only, the browser kept nothing. */
  put: (next: PathState) => boolean;
  say: (words: string | null) => void;
}>;

export const usePathStore = create<Store>((set, get) => ({
  state: typeof window === 'undefined' ? PATH_FRESH : read(),
  said: null,
  put(next) {
    const before = get().state;
    if (next === before) return true;
    set({ state: next });
    let stored = false;
    try {
      localStorage.setItem(PATH_KEY, serializePath(next));
      stored = true;
    } catch {
      /* A browser that keeps nothing walks the path for this visit. */
    }
    pathFirst(pathWords(before, next, false));
    return stored;
  },
  say(words) {
    set({ said: words === null ? null : { words, step: stepNow(get().state) } });
  },
}));

/** A fill that took something off a position: a close, a stop or a take, or any fill with a result. */
const reduced = (e: LedgerEntry) => e.what === 'close' || e.what === 'take_profit' || e.what === 'stop_loss' || (e.what !== 'funding' && e.what !== 'rejected' && e.what !== 'liquidation' && Number(e.realised) !== 0);

/** What the page sees in Demo now: a trade made, a stop on a position, a position closed in part or whole, a bot or a grid. */
export function usePathFacts(): PathFacts {
  const traded = usePractice((st) => st.ledger.some((e) => e.what !== 'funding' && e.what !== 'rejected') || Object.values(st.books).some((b) => b.position !== null));
  const stop = usePractice((st) => st.ledger.some((e) => e.what === 'stop_loss') || Object.values(st.books).some((b) => b.position !== null && paperExitsOf(b).sl !== ''));
  const closed = usePractice((st) => st.ledger.some(reduced));
  const bots = usePracticeBots((st) => Object.keys(st.bots).length > 0);
  const grids = usePracticeGrid((st) => Object.keys(st.grids).length > 0);
  return { traded, stop, closed, bot: bots || grids };
}

/** A wallet connected here now, or before on this device: not a newcomer here. */
export function useAccountHere(): boolean {
  const me = useMe((st) => st.address);
  const [kept] = useState(() => keptMe() !== null);
  return me !== null || kept;
}

/**
 * The path now: its state, the step shown, whether it stands. The steps the page sees taken are marked as they happen,
 * while it stands; the first time it stands, the funnel hears it once.
 */
export function usePathNow(): Readonly<{ state: PathState; step: PathStep | null; shown: boolean; put: (next: PathState) => boolean; close: () => void }> {
  const state = usePathStore((st) => st.state);
  const put = usePathStore((st) => st.put);
  const practice = usePractice((st) => st.on && st.ready && st.replay === null);
  const account = useAccountHere();
  const facts = usePathFacts();
  const shown = pathShown(state, { practice, account });
  useEffect(() => {
    if (!shown) return;
    const next = withFacts(usePathStore.getState().state, facts);
    usePathStore.getState().put(next);
  }, [shown, facts.traded, facts.stop, facts.closed, facts.bot]);
  useEffect(() => {
    if (shown) pathFirst(['seen']);
  }, [shown]);
  return { state, step: stepNow(state), shown, put, close: () => void put(close(usePathStore.getState().state)) };
}

/** The trend's candles for the plan's lights: Hyperliquid's public lists, read by the engine's rule (`lib/path/trend.ts`). */
const trendReader = createPathTrend(async (body) => {
  const response = await hlFetch(HL.info, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`hyperliquid info ${response.status}`);
  return response.json();
});

/** A market's three lights, read at once and again while in sight — kept a few minutes, so a light moves only with new candles. */
export function usePathTrend(coin: string): TrendBoard | null {
  const [read, setRead] = useState<TrendBoard | null>(null);
  useEffect(() => {
    let live = true;
    setRead(null);
    const go = () =>
      void trendReader
        .read(coin)
        .then((r) => live && setRead(r))
        .catch(() => undefined);
    go();
    const id = window.setInterval(go, 60_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [coin]);
  return read;
}
