'use client';

import { useEffect, useState } from 'react';
import { analyzeBookWalls, type BookAnalysis } from '@/engine/screener-pro';
import { groupingWire, parseBook, type Book, type GroupingId } from '@/lib/book/book';
import { chartSocket } from '@/lib/chart/socket';
import { wideGrouping } from '@/lib/levels/book';

/**
 * Live order-book wall inspector for ONE selected coin in Screener v2.
 * Subscribes solely via the shared WebSocket (`l2Book`) — zero REST info-API weight — and automatically chooses a
 * wider grouping on dense markets (BTC/ETH/SOL) so 20 levels cover ~1–2% around price where real liquidity walls sit.
 * Releases immediately on coin change or unmount.
 */
export function useInspectBook(
  coin: string | null,
  price: number | null,
  szDecimals: number,
  avgVol5mUsd: number | null,
  dayVolumeUsd: number,
): Readonly<{ book: BookAnalysis | null; grouping: GroupingId; loading: boolean }> {
  const [rawBook, setRawBook] = useState<Book | null>(null);
  const wide = price && price > 0 ? wideGrouping(price, szDecimals) : null;
  const grouping: GroupingId = wide ? wide.id : 'full';

  useEffect(() => {
    setRawBook(null);
    if (!coin || typeof window === 'undefined') return;
    const { nSigFigs, mantissa } = groupingWire(grouping);
    const release = chartSocket().hold({ type: 'l2Book', coin, nSigFigs, mantissa }, (data) => {
      const parsed = parseBook(data);
      if (parsed && parsed.coin === coin) setRawBook(parsed);
    });
    return () => release();
  }, [coin, grouping]);

  const analysis = rawBook ? analyzeBookWalls(rawBook.bids, rawBook.asks, avgVol5mUsd, dayVolumeUsd, 4) : null;
  return { book: analysis, grouping, loading: coin !== null && rawBook === null };
}
