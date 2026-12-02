'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { rowsOf, type MarketRow } from '@/lib/market/markets';
import { useAllMarkets, useMarket } from '@/lib/market/store';
import { holdScreener, marketHistory, useScreener, type ScreenerHold } from '@/lib/screener/feed';
import { screenRowsOf, type ScreenRow } from '@/lib/screener/screen';
import { useAway } from '../away';

/** How often the lists of markets take the newest prices: every mid moves many times a second, a list reads once. */
const LIST_EVERY_MS = 1_000;
/** How many rows from a screener's top have their hour read first. */
const FIRST_ROWS = 40;

/**
 * Every market of every dex as a row, with the newest figures once a second and at once when a dex's list changes; a
 * list kept unseen holds still.
 */
export function useMarketRows(): MarketRow[] {
  const assets = useAllMarkets();
  const notes = useMarket((st) => st.notes);
  const dexList = useMarket((st) => st.dexList);
  const away = useAway();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (away) return;
    const timer = setInterval(() => setTick((n) => n + 1), LIST_EVERY_MS);
    return () => clearInterval(timer);
  }, [away]);
  // `tick` is the clock the newest figures are read by.
  return useMemo(() => {
    const { ctx, mids } = useMarket.getState();
    // A line under another's name says its venue beside it, as the venue names itself (`twinsOf`).
    return rowsOf(assets, ctx, mids, notes, (dex) => (dex ? dexList.find((d) => d.name === dex)?.fullName?.trim() || dex : 'Hyperliquid'));
  }, [assets, notes, dexList, tick]);
}

/** The screener's rows — the move over the hour, the change of open interest, the listing — once a second. */
export function useScreenRows(): Readonly<{ rows: ScreenRow[]; oiWindow: number }> {
  const base = useMarketRows();
  const listings = useScreener((st) => st.listings);
  return useMemo(() => screenRowsOf(base, useMarket.getState().ctx, marketHistory(), listings, Date.now()), [base, listings]);
}

/** A screener on screen: the venue's candles fill in what the page has not seen — the rows at its top, or in New the listings, first. */
export function useScreenerReads(shown: readonly ScreenRow[], listings: boolean): void {
  const away = useAway();
  const hold = useRef<ScreenerHold | null>(null);
  useEffect(() => {
    if (away) return;
    const held = holdScreener();
    hold.current = held;
    return () => {
      held.release();
      hold.current = null;
    };
  }, [away]);
  const first = shown
    .slice(0, FIRST_ROWS)
    .map((r) => r.coin)
    .join(',');
  useEffect(() => {
    hold.current?.want(first ? first.split(',') : [], listings);
  }, [first, away, listings]);
}
