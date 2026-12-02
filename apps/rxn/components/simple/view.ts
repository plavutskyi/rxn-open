'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { SIMPLE as START } from '../../engine/simple.ts';
import { SIMPLE } from '@/lib/network';
import { practiceOpens } from '@/lib/practice/rules';

/**
 * Which ticket a person sees: the simple one — one amount, two buttons — or the professional one, a tap away
 * either way and remembered on this device. Simple first: a person new to the desk meets it, a professional taps «Pro»
 * once. Only in a build that names `RXN_SIMPLE=on` (`lib/network.ts`); without it, the professional ticket alone, as before.
 * The amount typed in the simple ticket is its own, live and in practice alike; it opens at `SIMPLE.start` and goes
 * back to it after an order.
 */

export type TicketView = 'simple' | 'pro';

const KEY = 'rxn.ticket.view';

type State = {
  view: TicketView;
  amount: string;
  set: (view: TicketView) => void;
  setAmount: (amount: string) => void;
  load: () => void;
};

export const useTicketView = create<State>((set) => ({
  view: 'simple',
  amount: String(START.start),
  set: (view) => {
    set({ view });
    try {
      localStorage.setItem(KEY, view);
    } catch {
      /* A browser that keeps nothing still switches, for this visit. */
    }
  },
  setAmount: (amount) => set({ amount }),
  load: () => {
    try {
      const kept = localStorage.getItem(KEY);
      if (kept === 'simple' || kept === 'pro') set({ view: kept });
    } catch {
      /* Nothing kept: simple. */
    }
  },
}));

let loaded = false;

/**
 * A ticket filled from a link (`components/trading/Root.tsx`): its fields are the professional ticket's, and so is
 * the line that says where they came from — shown for this visit; the choice kept on this device stays as it was.
 */
export function showProForLink(): void {
  if (!SIMPLE) return;
  loaded = true;
  useTicketView.setState({ view: 'pro' });
}

/**
 * Whether the simple ticket stands for this market now: the build offers it, the person has not chosen Pro, and — in
 * practice — the market is one practice opens (Hyperliquid's own perps).
 */
export function useSimpleShown(coin: string, practice: boolean): boolean {
  const view = useTicketView((st) => st.view);
  useEffect(() => {
    if (!SIMPLE || loaded) return;
    loaded = true;
    useTicketView.getState().load();
  }, []);
  return SIMPLE && view === 'simple' && (!practice || practiceOpens(coin));
}

/** What a typed amount is: digits and one point, a comma read as the point. */
export function typingAmount(raw: string): string {
  const plain = raw.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const at = plain.indexOf('.');
  return at < 0 ? plain : `${plain.slice(0, at + 1)}${plain.slice(at + 1).replace(/\./g, '')}`.slice(0, 12);
}
