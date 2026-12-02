'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale } from '@/i18n/client';
import { LOCALE_INFO } from '@/i18n/config';
import { figure } from '@/lib/bar/display';
import { isShort, topOverDepth, type Book } from '@/lib/book/book';
import type { Instrument } from '@/lib/chart/contract';
import { chartFeed } from '@/lib/chart/feed';
import { useMarket } from '@/lib/market/store';
import type { PracticeMarket } from '@/lib/practice/form';
import { usePractice } from '@/lib/practice/store';
import { useAway } from '../away';

/** How often the ticket takes the book for a market order's slippage. */
const BOOK_EVERY_MS = 500;

/** The chart's instrument as its source names it: the ticket's lot and step, the liquidation's maths. */
export function usePracticeInstrument(coin: string): Instrument | null {
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  useEffect(() => {
    let on = true;
    chartFeed()
      .source.instrument(coin)
      .then((found) => on && setInstrument(found))
      .catch(() => on && setInstrument(null));
    return () => {
      on = false;
    };
  }, [coin]);
  return instrument?.id === coin ? instrument : null;
}

/** The market as practice reads it from the venue's list: its lot, its own maximum leverage, isolated only or not. */
export function usePracticeMarket(coin: string): PracticeMarket | null {
  const asset = useMarket((st) => st.known[coin]);
  return useMemo(() => (asset ? { coin, szDecimals: asset.szDecimals, marketMax: asset.maxLeverage, onlyIsolated: asset.onlyIsolated } : null), [asset, coin]);
}

/** The price an order is counted at now: the replay's last price on a replay of this market, else the middle (else the mark). */
export function usePriceNow(coin: string): number | null {
  const replay = usePractice((st) => (st.replay?.coin === coin ? st.replay : null));
  const live = useMarket((st) => st.ctx[coin]?.midPx ?? st.ctx[coin]?.markPx ?? st.mids[coin] ?? null);
  return replay ? replay.price : live;
}

/**
 * The market's full book, twice a second at most: a market order's slippage is the book walked for its size. A book a
 * fast top has left short (`isShort`) gives its top over the last whole one's depth (`topOverDepth`), as the live
 * ticket's does: the best prices of now, and no level not known to be there.
 */
export function usePracticeBook(coin: string, on: boolean): Book | null {
  const [book, setBook] = useState<Book | null>(null);
  const away = useAway();
  useEffect(() => {
    if (away || !on) return;
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let latest: Book | null = null;
    let whole: Book | null = null;
    const release = chartFeed().holdBook(coin, 'full', (view) => {
      if (!isShort(view.book)) whole = view.book;
      latest = whole && isShort(view.book) ? topOverDepth(whole, view.book) : view.book;
      const wait = BOOK_EVERY_MS - (Date.now() - last);
      if (wait <= 0) {
        last = Date.now();
        setBook(latest);
      } else
        timer ??= setTimeout(() => {
          timer = null;
          last = Date.now();
          setBook(latest);
        }, wait);
    });
    return () => {
      release();
      if (timer) clearTimeout(timer);
    };
  }, [coin, away, on]);
  return book?.coin === coin ? book : null;
}

/**
 * The language a moment is written in: the terminal's English writes the day first («2 Nov, 23:44:49»), as British English
 * does; every other language its own way.
 */
export function useMomentIntl(): string {
  const locale = useLocale();
  return locale === 'en' ? 'en-GB' : LOCALE_INFO[locale].intl;
}

/** Money as the account shows it: «$10,240.12», «−$31.05». */
export function usd(value: number, signed = false): string {
  // The sign is the cents' own: a loss of a tenth of a cent is «$0.00», never «−$0.00».
  const cents = Math.round(value * 100);
  const sign = cents < 0 ? '−' : signed && cents > 0 ? '+' : '';
  return figure(`${sign}$${Math.abs(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
}
