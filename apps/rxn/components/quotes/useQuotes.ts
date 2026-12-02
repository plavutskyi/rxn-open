'use client';

import { useEffect, useMemo } from 'react';
import { HOUR_MS, movePct, type Quote } from '@/engine/screen';
import { pulseOf, startPulse, usePulse } from '@/lib/desklink/feed';
import { catalogOf, type Catalog } from '@/lib/desklink/link';
import { quotesFrom } from '@/lib/desklink/quotes';
import { useFavourites } from '@/lib/market/favourites';
import { useDeskMarks } from '@/lib/desklink/marks';
import { listedHolds, type ListedHolds } from '@/lib/spot/listed';
import { useSpot } from '@/lib/spot/store';
import { useScreenRows } from '../markets/useRows';

/** How far a spot pair's price an hour ago may stand from exactly an hour ago in the desk's memory. */
const HOUR_SLACK_MS = 5 * 60_000;

/**
 * Every market of the venue as the desk's windows list it: the screener's rows of every dex (their hour, open
 * interest, leverage, listing — once a second) and every listed spot pair, named as people call the coin — its price
 * live beside a perp, and every pair's while a list shows spot (`useLiveSpot`) — its hour from the desk's own memory
 * once it has watched that long. With the catalog the link resolves tickers by.
 */
export function useQuotes(): Readonly<{ quotes: readonly Quote[]; catalog: Catalog }> {
  const { rows } = useScreenRows();
  const read = useSpot((st) => st.read);
  const pairs = useSpot((st) => st.pairs);
  // The live middles of the pairs a list shows (the spot store keeps them once a second while asked): over the list's.
  const listMids = useSpot((st) => st.listMids);
  const tick = usePulse((st) => st.tick);
  useEffect(() => startPulse(), []);
  return useMemo(() => {
    const spot = useSpot.getState();
    const now = Date.now();
    const hour: Record<string, number | null> = {};
    if (read) {
      const pulse = pulseOf();
      for (const m of read.markets) hour[m.coin] = movePct(pulse.priceAt(m.coin, now - HOUR_MS, HOUR_SLACK_MS), spot.mids[m.coin] ?? m.mid ?? m.mark);
    }
    const quotes = quotesFrom(rows, { read, pairs, mids: { ...listMids, ...spot.mids }, hour });
    return { quotes, catalog: catalogOf(quotes) };
    // `tick` is the clock the spot pairs' hour is read by.
  }, [rows, read, pairs, listMids, tick]);
}

/** The stars of the desk: a perp's — the site's own — and a spot pair's. */
export function useStars(): Readonly<{ stars: ReadonlySet<string>; toggle: (q: Pick<Quote, 'coin' | 'kind'>) => void }> {
  const perps = useFavourites((st) => st.coins);
  const spot = useDeskMarks((st) => st.spotStars);
  useEffect(() => {
    useFavourites.getState().load();
    useDeskMarks.getState().load();
  }, []);
  const stars = useMemo(() => new Set([...perps, ...spot]), [perps, spot]);
  return {
    stars,
    toggle: (q) => (q.kind === 'spot' ? useDeskMarks.getState().toggleSpot(q.coin) : useFavourites.getState().toggle(q.coin)),
  };
}

/** The page's lists of spot pairs kept live: each quotes window holds its own, the store keeps them all. */
let pageLists: ListedHolds | null = null;
const lists = (): ListedHolds => (pageLists ??= listedHolds((coins) => useSpot.getState().setListed(coins)));

/**
 * While a list shows spot pairs, their live middles are kept (once a second, the spot store's own pace); the rest of the
 * time only the pairs beside a perp move live, the others with each read of the spot list. Two lists on a page each hold
 * their own: closing one leaves the other's pairs live.
 */
export function useLiveSpot(on: boolean, quotes: readonly Quote[]): void {
  const coins = useMemo(
    () =>
      quotes
        .filter((q) => q.kind === 'spot')
        .map((q) => q.coin)
        .join(','),
    [quotes],
  );
  useEffect(() => {
    if (!on || !coins) return;
    return lists().hold(new Set(coins.split(',')));
  }, [on, coins]);
}
