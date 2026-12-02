'use client';

import { useEffect, useMemo, useState } from 'react';
import type { GroupingId } from '@/lib/book/book';
import { hearBook, showBook, type BookView } from '@/lib/book/feed';
import { keepFills, TAPE_FILLS } from '@/lib/book/tape';
import { chartFeed } from '@/lib/chart/feed';
import type { Trade } from '@/lib/chart/hyperliquid';
import { changePct } from '@/lib/market/hyperliquid';
import { bookFresh, type BookFresh } from '@/lib/spot/fresh';
import { keptHere } from '@/lib/spot/kept';
import { listOf, type ListedPair } from '@/lib/spot/list';
import { useSpot } from '@/lib/spot/store';

/**
 * What the spot market page reads live: its pairs and their prices, the pair's book and trades through the
 * page's one feed (`chartFeed`, the terminal's own socket and reads), and whether the screen is a desk or a phone.
 */

/** How often a busy book or tape is drawn at most: the top moves every block, the eye needs far less. */
const DRAW_EVERY_MS = 100;

/** Calls `draw` at most once every `DRAW_EVERY_MS` with the newest value; returns the push and the stop. */
function throttle<T>(draw: (value: T) => void): [(value: T) => void, () => void] {
  let latest: T;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = 0;
  const flush = () => {
    timer = null;
    last = Date.now();
    draw(latest);
  };
  const push = (value: T) => {
    latest = value;
    if (timer === null) timer = setTimeout(flush, Math.max(0, DRAW_EVERY_MS - (Date.now() - last)));
  };
  return [push, () => void (timer !== null && clearTimeout(timer))];
}

/** The desk from this width up; under it, the phone's version. */
export const DESK_FROM = 1024;

/** Whether the screen is at least `from` px wide; null before the page knows (the first draw in the browser). */
function useAtLeast(from: number): boolean | null {
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const query = window.matchMedia(`(min-width: ${from}px)`);
    const read = () => setWide(query.matches);
    read();
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, [from]);
  return wide;
}

/** True on a desk, false on a phone, null before the page knows (the first draw in the browser). */
export function useWide(): boolean | null {
  return useAtLeast(DESK_FROM);
}


/** How long the list waits for the perps' prices to pair Unit's tokens before it lists them by their own names. */
const PAIRING_WAIT_MS = 4_000;

const NO_PAIRS: readonly ListedPair[] = [];

/**
 * The listed pairs (`lib/spot/list.ts`), and the page's list told to the spot store so their middles are kept. The list
 * waits a moment for the perps' prices, so UBTC is never listed as itself and then renamed BTC under the person's eyes.
 *
 * Until the venue's list has come, the list this device kept last time stands in its place (`lib/spot/kept.ts`): the
 * page names its pair and draws at once. `live` — whether the list is the venue's own of this visit; a kept one cannot
 * say that a pair it does not hold is not listed.
 */
export function useListed(): Readonly<{ list: readonly ListedPair[]; live: boolean }> {
  const read = useSpot((st) => st.read);
  const pairs = useSpot((st) => st.pairs);
  const [waited, setWaited] = useState(false);
  /* Read after the first draw: the server drew the page without it, and the browser's first draw is the server's. */
  const [kept, setKept] = useState<readonly ListedPair[]>(NO_PAIRS);
  useEffect(() => {
    setKept(keptHere()?.list ?? NO_PAIRS);
    const timer = setTimeout(() => setWaited(true), PAIRING_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const ready = pairs.size > 0 || waited;
  const own = useMemo(() => (read && ready ? listOf(read, pairs) : NO_PAIRS), [read, pairs, ready]);
  const live = read !== null && ready;
  const list = live ? own : kept;
  useEffect(() => {
    useSpot.getState().setListed(new Set(list.map((p) => p.coin)));
  }, [list]);
  useEffect(() => () => useSpot.getState().setListed(new Set()), []);
  return useMemo(() => ({ list, live }), [list, live]);
}

/** A pair's price now: its live middle, the list's until the first one comes. */
export function usePairPrice(pair: ListedPair | null): number | null {
  const listed = useSpot((st) => (pair ? st.listMids[pair.coin] : undefined));
  const paired = useSpot((st) => (pair ? st.mids[pair.coin] : undefined));
  return pair ? (paired ?? listed ?? pair.mid) : null;
}

/** Every listed pair's price and day's move now, for the list: live middles where they came, the list's where not. */
export function useListFigures(): Readonly<{ price: (pair: ListedPair) => number | null; change: (pair: ListedPair) => number | null }> {
  const listMids = useSpot((st) => st.listMids);
  const mids = useSpot((st) => st.mids);
  return useMemo(() => {
    const price = (pair: ListedPair) => mids[pair.coin] ?? listMids[pair.coin] ?? pair.mid;
    const change = (pair: ListedPair) => {
      const px = price(pair);
      return px !== null && pair.prevDay !== null ? changePct(px, pair.prevDay) : pair.change;
    };
    return { price, change };
  }, [listMids, mids]);
}

/**
 * A pair's book at a grouping; null until its first message. Drawn in a ladder (`drawn`), the page reads it as soon as
 * its top moves off the whole book (`showBook`), as the terminal's book does; held by a ticket behind the ladder, it is
 * read only as a book behind one (`hearBook`) — a ticket counts from the socket's book, never from the ladder's pace of
 * reads — and both hear the moments it is drawn again with nothing new (the socket down).
 */
export function usePairBook(coin: string | null, grouping: GroupingId, drawn = true): BookView | null {
  const [view, setView] = useState<BookView | null>(null);
  useEffect(() => {
    if (!coin) return;
    const [push, stop] = throttle<BookView>(setView);
    const feed = chartFeed();
    const again = () => {
      const now = feed.peekBook?.(coin, grouping);
      if (now) push(now);
    };
    const unshow = drawn ? showBook(coin, grouping, again) : hearBook(coin, grouping, again);
    const release = feed.holdBook(coin, grouping, push);
    return () => {
      release();
      unshow();
      stop();
    };
  }, [coin, grouping, drawn]);
  return view && view.coin === coin && view.grouping === grouping ? view : null;
}

/**
 * The pair's book as a ticket may use it now (`bookFresh`), looked at again the moment it would turn stale with nothing
 * more heard: a socket that stops speaking without going down still turns the ticket off.
 */
export function useBookFresh(view: BookView | null): BookFresh {
  const [, look] = useState(0);
  const fresh = bookFresh(view, Date.now());
  const staleAt = fresh.staleAt;
  useEffect(() => {
    if (staleAt === null) return;
    const timer = setTimeout(() => look((n) => n + 1), Math.max(0, staleAt - Date.now()));
    return () => clearTimeout(timer);
  }, [staleAt]);
  return fresh;
}

/** A pair's newest trades: the venue's last ones first — a quiet pair's tape is not empty — then as they come. */
export function usePairTrades(coin: string | null): readonly Trade[] {
  const [fills, setFills] = useState<Readonly<{ coin: string | null; list: readonly Trade[] }>>({ coin, list: [] });
  useEffect(() => {
    if (!coin) return;
    let kept: Trade[] = [];
    let on = true;
    const [push, stop] = throttle<Trade[]>((list) => setFills({ coin, list }));
    const take = (trades: readonly Trade[]) => {
      if (!on) return;
      kept = keepFills(kept, trades.length > TAPE_FILLS ? trades.slice(-TAPE_FILLS) : trades);
      push(kept);
    };
    const feed = chartFeed();
    feed.recentTrades(coin).then(take, () => {});
    const release = feed.holdTrades(coin, take);
    return () => {
      on = false;
      release();
      stop();
    };
  }, [coin]);
  return fills.coin === coin ? fills.list : [];
}

/** The best prices of a book as the venue holds it now. */
export function topOf(view: BookView | null): Readonly<{ bid: number | null; ask: number | null }> {
  return { bid: view?.book.bids[0]?.price ?? null, ask: view?.book.asks[0]?.price ?? null };
}
