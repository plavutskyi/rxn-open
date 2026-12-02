'use client';

import { useEffect, useMemo, useState } from 'react';
import { isShort, topOverDepth, type Book } from '@/lib/book/book';
import { chartFeed } from '@/lib/chart/feed';
import { useMarket } from '@/lib/market/store';
import { bookOrRead } from '@/lib/spot/fresh';
import { dexOfCoin } from '../../engine/dexes.ts';
import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { accountFor, accountValueOf, builderStanding, liveMarket, useTrading } from '@/lib/trading/store';
import { builderRides, orderTenthsOn } from '@/lib/trading/tools/tools';
import { hyperliquidRateOn } from '@/lib/trading/tools/quote';
import type { DexAccount, PerpAccount, TradeMarket } from '@/lib/trading/account';
import { useT } from '@/i18n/client';
import { speakLimit, speakRules, speakTrade, type TradeT } from '@/lib/trading/words';
import { speakShares } from '@/lib/trading/shares-words';
import { useAway } from '../away';

/**
 * The terminal's words in the page's language: `useT('trade')`, handed to the trading code too — what the stores
 * say after a step (`lib/trading/words.ts` `say`) is said in the same language from the first draw.
 */
export function useTradeT(): TradeT {
  const t = useT('trade');
  speakTrade(t);
  /* The day limit's refusals are said through `problemWords` too: in the same language from the first draw. */
  speakLimit(useT('limit'));
  /* What Hyperliquid's own rules did to an order rides on the same line: in the same language too. */
  speakRules(useT('venueRules'));
  /* An order held for RXN's fee shares is said on the same line: in the same language too. */
  speakShares(useT('subBuilders'));
  return t;
}

/** How often the ticket takes the book for its quote: the eye and the cost guard need far less than every block. */
const BOOK_EVERY_MS = 500;

/**
 * A market's full book for the ticket's quote — the price impact of opening and of closing its size — from the page's
 * one socket, as the book block reads it; null until the first message, and while the page is away. A book a fast top
 * has left short (`isShort`) gives its top over the last whole one's depth (`topOverDepth`): the best prices of now,
 * and no level that is not known to be there.
 */
export function useLiveBook(coin: string): Book | null {
  const [book, setBook] = useState<Book | null>(null);
  const away = useAway();
  useEffect(() => {
    if (away) return;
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
  }, [coin, away]);
  return book?.coin === coin ? book : null;
}

/**
 * The book a terminal spot ticket's order takes with it at the moment it goes — after a confirmation too, never the one
 * of the press: the page's own while the venue keeps speaking of it, with how long ago it did; otherwise none, and the
 * trade tools read the venue's book of now (`bookOrRead`).
 */
export function spotBookNow(coin: string): ReturnType<typeof bookOrRead> {
  let view = null;
  try {
    view = chartFeed().peekBook?.(coin, 'full') ?? null;
  } catch {
    view = null;
  }
  return bookOrRead(view, Date.now());
}

/**
 * The market as an order names it — its id and lot from the venue's list, on a HIP-3 dex its growth mode — with the live
 * market data's prices on it. A HIP-3 market starts the page reading its dex: its markets, its account and its orders.
 */
export function useTradeMarket(coin: string): TradeMarket | null {
  const markets = useTrading((st) => st.markets);
  const ctx = useMarket((st) => st.ctx[coin]);
  useEffect(() => useTrading.getState().watch(dexOfCoin(coin)), [coin]);
  const listed = markets?.find((m) => m.coin === coin) ?? null;
  return useMemo(() => (listed ? liveMarket(listed, ctx) : null), [listed, ctx]);
}

/**
 * The account's value as the page says it, the one figure for «Account value» wherever it stands — the account window
 * (`AccountFacts`), the simple ticket's foot on the desk and a phone's Me (`PhoneMoney`): every dex
 * as one, a unified account's token counted once, and spot at its prices — a standard account's USDC after a sale is its
 * money too (`accountValueOf`, `engine/account-worth.ts`). Never one dex's: a person sees one value of the account.
 */
export function useAccountValue(): number | null {
  return useTrading(accountValueOf);
}

/** The account of the dex a coin trades on: its own margin, positions and free dollars (a HIP-3 dex keeps its own). */
export function useDexAccount(coin: string): DexAccount | null {
  return useTrading((st) => accountFor(st.accounts, coin));
}

/**
 * The taker's rate on a market for this account, a fraction: Hyperliquid's there (a HIP-3 market's share and growth
 * mode) and RXN's while the builder's fee rides — what an order at the market pays, and what «after fees» counts with.
 */
export function takerRateOn(market: TradeMarket | null, profile: ReturnType<typeof useTrading.getState>['profile'], config: ReturnType<typeof useTrading.getState>['config']): number {
  const base = profile?.takerRate ?? HYPERLIQUID_BASE_TAKER_RATE;
  if (!market) return base;
  const rides = builderRides(builderStanding(config, profile));
  return hyperliquidRateOn(base, market) + (rides ? orderTenthsOn(market) / 100_000 : 0);
}
