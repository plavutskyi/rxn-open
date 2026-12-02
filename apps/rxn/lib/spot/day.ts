'use client';

import { useEffect, useState } from 'react';
import { parseCandles } from '../chart/hyperliquid.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';
import { dayRangeOf } from './list.ts';

/**
 * The day's high and low of the pair on screen: Hyperliquid's spot list gives a pair's price and its price a day
 * ago but not its range, so the pair's hourly candles of the last day are read — once on a new pair, then once a minute
 * while the page is seen — and the price now widens them as it moves.
 */

const EVERY_MS = 60_000;
const HOUR_MS = 3_600_000;

type Candle = Readonly<{ t: number; h: number; l: number }>;

/** The day's range of a pair, with its price now; null until its candles are read. */
export function useDayRange(coin: string | null, price: number | null): Readonly<{ high: number; low: number }> | null {
  const [day, setDay] = useState<Readonly<{ coin: string; candles: readonly Candle[] }> | null>(null);
  useEffect(() => {
    if (!coin) return;
    let live = true;
    const read = async () => {
      if (document.hidden) return;
      const now = Date.now();
      try {
        const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: now - 25 * HOUR_MS, endTime: now } }), cache: 'no-store' });
        if (!res.ok) return;
        const candles = parseCandles(await res.json()).map((bar) => ({ t: bar.t, h: Number(bar.h), l: Number(bar.l) }));
        if (live) setDay({ coin, candles });
      } catch {
        /* The next round asks again; the header shows what it has. */
      }
    };
    void read();
    const timer = setInterval(read, EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [coin]);
  if (!coin || day?.coin !== coin) return null;
  return dayRangeOf(day.candles, Date.now(), price);
}
