'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { SPOT_TRADE } from '../network.ts';
import { useSpotPair } from './store.ts';

/**
 * Which market the ticket trades: the perp, or its spot pair beside it — «Perp · Spot» over the ticket, kept on
 * this device. Only in a build that names `RXN_SPOT_TRADE=on` and only for a perp whose spot the terminal pairs
 * (`pairs.ts`); a market with none, practice, and a build without the flag are the perp's ticket alone, as before.
 */

const KEY = 'rxn.ticket.spot.v1';

type State = { on: boolean; set: (on: boolean) => void; load: () => void };

export const useSpotTicket = create<State>((set) => ({
  on: false,
  set: (on) => {
    set({ on });
    try {
      if (on) localStorage.setItem(KEY, '1');
      else localStorage.removeItem(KEY);
    } catch {
      /* A browser that keeps nothing still switches, for this visit. */
    }
  },
  load: () => {
    try {
      set({ on: localStorage.getItem(KEY) === '1' });
    } catch {
      /* Nothing kept: the perp. */
    }
  },
}));

let loaded = false;

/** Whether the ticket offers the spot of this market at all: the build names it, it is not practice, the perp has a pair. */
export function useSpotOffered(coin: string, practice: boolean): boolean {
  const pair = useSpotPair(coin);
  useEffect(() => {
    if (!SPOT_TRADE || loaded) return;
    loaded = true;
    useSpotTicket.getState().load();
  }, []);
  return SPOT_TRADE && !practice && pair !== null;
}

/** Whether the ticket trades this market's spot now: offered, and chosen on this device. */
export function useSpotChosen(coin: string, practice: boolean): boolean {
  const offered = useSpotOffered(coin, practice);
  const on = useSpotTicket((st) => st.on);
  return offered && on;
}
