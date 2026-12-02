'use client';

import { useMemo } from 'react';
import { create } from 'zustand';
import { LEVERAGE } from '../docs';
import { useMarket } from '../market/store';
import { leverageOf as paperLeverageOf, usePracticeForm } from '../practice/form';
import { usePractice } from '../practice/store';

/**
 * What an order from a pro order book goes with, and what backs it — where the leverage is chosen, and the
 * sum an order opens: the leverage of a new position on the market, the market's own most, the dollars free to back an
 * order, and the person's word on liquidation above 20×.
 *
 * Nothing new is kept: the leverage is the ticket's own — the one every order of the desk already goes with — so a
 * choice made here is the terminal's choice too. Demo's is read here (`usePracticeForm`, `usePractice`). The live
 * ticket and account are trading code, which nothing outside it reads but through the door: the desk's live hand
 * (`components/trading/ProDomHand.tsx`) lends them here while it stands (`lendLiveTerms`), as it lends its orders and
 * its day. A position that stands keeps its own leverage; the choice is for the next one. Spot has no leverage: an
 * order ties up its whole worth.
 */
export type DeskTerms = Readonly<{
  /** The leverage a new position on the market opens with. */
  leverage: number;
  /** The market's own most. */
  max: number;
  /** A position stands on the market, at this leverage of its own; null — none. */
  heldAt: number | null;
  /** Dollars free to back a new order; null — not read (no wallet, or the account not read yet). */
  free: number | null;
  /** Above this the person's word on liquidation is asked once. */
  consentAbove: number;
  consent: boolean;
  set: (leverage: number) => void;
  agree: () => void;
}>;

/** What the live trading code lends the desk of its ticket and its account. */
export type LiveTerms = Readonly<{
  /** The ticket's leverage on a market, never above the market's own most. */
  leverageOf: (coin: string, maxLeverage: number) => number;
  /** A position's own leverage on a market; null — none stands. */
  heldAt: (coin: string) => number | null;
  free: number | null;
  consent: boolean;
  set: (leverage: number) => void;
  agree: () => void;
}>;

const useLive = create<{ live: LiveTerms | null }>(() => ({ live: null }));

/** The desk's live hand lends its terms while it stands, and takes them back (null) as it goes. */
export function lendLiveTerms(terms: LiveTerms | null): void {
  useLive.setState({ live: terms });
}

const whole = (value: number, most: number): number => Math.min(Math.max(1, most), Math.max(1, Math.round(value)));

/**
 * The terms of a perpetual in a mode; null for spot, for a market the venue's list has not named yet, and in Live while
 * no live hand stands (a build that does not trade, or the desk before the trading code has loaded).
 */
export function useDeskTerms(demo: boolean, coin: string, perp: boolean): DeskTerms | null {
  const asset = useMarket((st) => st.known[coin]);
  const paperForm = usePracticeForm((st) => st.form);
  const paperConsent = usePracticeForm((st) => st.consent);
  const paperFree = usePractice((st) => st.account.free);
  const paperHeld = usePractice((st) => st.books[coin]?.position?.leverage ?? null);
  const live = useLive((st) => st.live);
  return useMemo(() => {
    if (!perp || !asset) return null;
    const max = Math.max(1, Math.floor(asset.maxLeverage));
    if (demo) {
      return {
        leverage: paperLeverageOf(paperForm, { coin, szDecimals: asset.szDecimals, marketMax: asset.maxLeverage, onlyIsolated: asset.onlyIsolated }, null),
        max,
        heldAt: paperHeld !== null && Number(paperHeld) > 0 ? Number(paperHeld) : null,
        free: Number.isFinite(paperFree) ? paperFree : null,
        consentAbove: LEVERAGE.consentAbove,
        consent: paperConsent,
        set: (next) => usePracticeForm.getState().set({ leverage: whole(next, max) }),
        agree: () => usePracticeForm.getState().agree(),
      };
    }
    if (!live) return null;
    return {
      leverage: live.leverageOf(coin, asset.maxLeverage),
      max,
      heldAt: live.heldAt(coin),
      free: live.free,
      consentAbove: LEVERAGE.consentAbove,
      consent: live.consent,
      set: (next) => live.set(whole(next, max)),
      agree: live.agree,
    };
  }, [perp, asset, demo, coin, paperForm, paperHeld, paperFree, paperConsent, live]);
}
