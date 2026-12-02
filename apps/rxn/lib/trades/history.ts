import { FRAME_MS, HISTORY_INTERVAL, type ClusterFrame } from '../../engine/cluster.ts';
import type { Bar } from '../chart/contract.ts';
import { parseCandles } from '../chart/hyperliquid.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';

/**
 * The footprint's past: the venue's own candles of the coin for the stretch before the page heard any trade — open,
 * high, low, close and volume, never the prices inside them, which no public answer gives. Only from a minute up:
 * Hyperliquid has no candle under a minute. Read once for every window that asks within a minute.
 */

export type HistoryCandle = Readonly<{ start: number; open: number; high: number; low: number; close: number; volume: number | null; trades: number | null }>;

/** How many of the venue's candles a footprint reads back. */
export const HISTORY_CANDLES = 240;
const FRESH_MS = 60_000;

/** The venue's bars as the footprint draws them, oldest first. */
export function historyOf(bars: readonly Bar[]): HistoryCandle[] {
  return bars.map((bar) => ({
    start: bar.t,
    open: Number(bar.o),
    high: Number(bar.h),
    low: Number(bar.l),
    close: Number(bar.c),
    volume: bar.v === null ? null : Number(bar.v),
    trades: bar.trades,
  }));
}

const reads = new Map<string, { at: number; read: Promise<readonly HistoryCandle[]> }>();

/** The coin's last candles on a frame that has the venue's own; none for 15 s and 30 s, or when the venue does not answer. */
export function readHistory(coin: string, frame: ClusterFrame, now: number = Date.now()): Promise<readonly HistoryCandle[]> {
  const interval = HISTORY_INTERVAL[frame];
  if (!interval) return Promise.resolve([]);
  const key = `${coin}:${interval}`;
  const kept = reads.get(key);
  if (kept && now - kept.at < FRESH_MS) return kept.read;
  const span = FRAME_MS[frame] * HISTORY_CANDLES;
  const read = (async () => {
    const res = await hlFetch(INFO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval, startTime: now - span, endTime: now } }),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    return historyOf(parseCandles(await res.json()));
  })().catch(() => {
    reads.delete(key);
    return [] as readonly HistoryCandle[];
  });
  reads.set(key, { at: now, read });
  return read;
}
