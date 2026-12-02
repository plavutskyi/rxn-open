import { useEffect, useState } from 'react';
import { volatility1hOf, type CandleBar, type Volatility1h } from '../../engine/volatility.ts';
import { INFO_URL } from './hyperliquid.ts';
import { hlFetch } from './info.ts';

/**
 * Lightweight 60s cached 1H realized volatility reader for the desk header (`Header.tsx`).
 * Fetches a single 12-bar 5m `candleSnapshot` per active coin at most once a minute and deduplicates concurrent reads.
 */

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { at: number; value: Volatility1h | null }>();
const inflight = new Map<string, Promise<Volatility1h | null>>();

async function fetchVol1h(coin: string): Promise<Volatility1h | null> {
  const now = Date.now();
  const hit = cache.get(coin);
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.value;
  const pending = inflight.get(coin);
  if (pending) return pending;

  const work = (async () => {
    try {
      const endTime = Date.now();
      const startTime = endTime - 70 * 60_000;
      const res = await hlFetch(INFO_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '5m', startTime, endTime } }),
      });
      if (!res.ok) return null;
      const raw = (await res.json()) as Array<{ h?: string | number; l?: string | number; c?: string | number }> | null;
      if (!Array.isArray(raw)) return null;
      const bars: CandleBar[] = raw.map((r) => ({ h: Number(r.h), l: Number(r.l), c: Number(r.c) }));
      const val = volatility1hOf(bars);
      cache.set(coin, { at: Date.now(), value: val });
      return val;
    } catch {
      return null;
    } finally {
      inflight.delete(coin);
    }
  })();

  inflight.set(coin, work);
  return work;
}

export function useVolatility1h(coin: string): Volatility1h | null {
  const [vol, setVol] = useState<Volatility1h | null>(() => {
    const hit = cache.get(coin);
    return hit && Date.now() - hit.at < CACHE_TTL_MS ? hit.value : null;
  });

  useEffect(() => {
    let alive = true;
    const hit = cache.get(coin);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      setVol(hit.value);
    } else {
      setVol(null);
    }
    const load = () => {
      void fetchVol1h(coin).then((v) => {
        if (alive) setVol(v);
      });
    };
    load();
    const timer = setInterval(load, CACHE_TTL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [coin]);

  return vol;
}
