import type { Bar } from './contract.ts';
import { decimalOf, type Trade } from './hyperliquid.ts';

/**
 * Second bars — 1s, 5s and 15s — built from a market's trades as the socket hears them, from the moment the chart
 * opened: Hyperliquid has no candle finer than a minute and no deeper history of trades to read. A second with no trade
 * has no bar. The trades are kept as one-second buckets, at most an hour of them; a 5s or 15s bar folds the buckets of
 * its span, so switching interval never loses what was heard. A trade heard twice (the socket repeats the newest trades
 * when it opens, and again after a drop) counts once, by its id. Pure: tested by `seconds.test.mjs`.
 */

/** An hour of one-second buckets. */
export const SECOND_LIMIT = 3_600;
const SEEN_LIMIT = 4_096;

type Bucket = { t: number; o: string; oAt: number; h: string; l: string; c: string; cAt: number; size: number; usd: number; trades: number };

export class SecondBars {
  private readonly buckets = new Map<number, Bucket>();
  private readonly seen = new Set<number>();
  private readonly ring: number[] = [];
  private readonly limit: number;
  private readonly sizeDecimals: number;

  constructor(sizeDecimals: number, limit = SECOND_LIMIT) {
    this.sizeDecimals = sizeDecimals;
    this.limit = limit;
  }

  /** Adds trades in any order; true when a bar changed. */
  add(trades: readonly Trade[]): boolean {
    let changed = false;
    for (const trade of trades) {
      if (this.seen.has(trade.id)) continue;
      this.remember(trade.id);
      const t = Math.floor(trade.t / 1000) * 1000;
      const b = this.buckets.get(t);
      if (!b) {
        this.buckets.set(t, { t, o: trade.px, oAt: trade.t, h: trade.px, l: trade.px, c: trade.px, cAt: trade.t, size: trade.size, usd: trade.size * trade.price, trades: 1 });
      } else {
        // Trades of one second may come out of order: the open is the earliest, the close the latest.
        if (trade.t < b.oAt) [b.o, b.oAt] = [trade.px, trade.t];
        if (trade.t >= b.cAt) [b.c, b.cAt] = [trade.px, trade.t];
        if (trade.price > Number(b.h)) b.h = trade.px;
        if (trade.price < Number(b.l)) b.l = trade.px;
        b.size += trade.size;
        b.usd += trade.size * trade.price;
        b.trades += 1;
      }
      changed = true;
    }
    if (this.buckets.size > this.limit) {
      const keys = [...this.buckets.keys()].sort((a, b) => a - b);
      for (const key of keys.slice(0, keys.length - this.limit)) this.buckets.delete(key);
    }
    return changed;
  }

  private remember(id: number): void {
    this.seen.add(id);
    this.ring.push(id);
    if (this.ring.length > SEEN_LIMIT) this.seen.delete(this.ring.shift() as number);
  }

  /** The bars of a span in seconds, oldest first. */
  bars(span: number): Bar[] {
    const ms = Math.max(1, Math.floor(span)) * 1000;
    const out: Bar[] = [];
    let cur: Bucket | null = null;
    const push = (b: Bucket) => out.push({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: decimalOf(b.size, this.sizeDecimals), turnover: decimalOf(b.usd, 2), trades: b.trades });
    for (const key of [...this.buckets.keys()].sort((a, b) => a - b)) {
      const b = this.buckets.get(key) as Bucket;
      const start = key - (((key % ms) + ms) % ms);
      if (!cur || cur.t !== start) {
        if (cur) push(cur);
        cur = { ...b, t: start };
      } else {
        if (Number(b.h) > Number(cur.h)) cur.h = b.h;
        if (Number(b.l) < Number(cur.l)) cur.l = b.l;
        cur.c = b.c;
        cur.size += b.size;
        cur.usd += b.usd;
        cur.trades += b.trades;
      }
    }
    if (cur) push(cur);
    return out;
  }

  get size(): number {
    return this.buckets.size;
  }
}
