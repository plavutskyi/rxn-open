/**
 * Second candles: 1s, 5s and 15s built from the market's
 * trades as the tab's socket hears them, from the moment the page opened.
 *
 * Hyperliquid has no candle finer than a minute — `candleSnapshot` refuses
 * `1s` (checked 10.10) — and `recentTrades` gives only the last few trades, so
 * there is no deeper second history to read: a second chart starts empty and
 * fills as the market trades. A second with no trade has no candle, as on
 * every terminal that draws candles from trades.
 *
 * The trades of one market are kept as one-second buckets, at most an hour of
 * them (`SECOND_LIMIT`): a 5s or 15s candle is the buckets of its span folded
 * together, so switching period never loses what was heard. A trade heard
 * twice — the socket's first message repeats the latest trades, and again
 * after a reconnect — is counted once, by Hyperliquid's trade id.
 *
 * Pure: no DOM, no socket — the page feeds it what the tab's one socket says.
 * Relative imports only: `node --test` imports this module directly.
 */

import type { PerpCandle } from "./info.ts";

export const SECOND_FRAMES = ["1s", "5s", "15s"] as const;
export type SecondFrame = (typeof SECOND_FRAMES)[number];

export const SECOND_SPAN: Readonly<Record<SecondFrame, number>> = { "1s": 1, "5s": 5, "15s": 15 };

export function isSecondFrame(value: unknown): value is SecondFrame {
  return typeof value === "string" && (SECOND_FRAMES as readonly string[]).includes(value);
}

/** An hour of one-second buckets per market: enough for any second chart, and a bounded memory. */
export const SECOND_LIMIT = 3_600;
/* Trade ids remembered to drop a repeat: well past what one reconnect's snapshot repeats. */
const SEEN_LIMIT = 4_096;

/** `hash` — the taker's transaction: the fills of one order taken from the book share it (absent or all zeros — unknown). */
export type PerpTrade = Readonly<{ coin: string; time: number; price: number; size: number; side: "buy" | "sell"; id: number; hash?: string }>;

const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** The socket's `trades` message: a list of `{ coin, side, px, sz, time, tid }`. What is not a trade is left out. */
export function parseTrades(body: unknown): readonly PerpTrade[] {
  if (!Array.isArray(body)) return [];
  const out: PerpTrade[] = [];
  for (const raw of body) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const time = num(row.time);
    const price = num(row.px);
    const size = num(row.sz);
    const id = num(row.tid);
    if (typeof row.coin !== "string" || time === null || price === null || price <= 0 || size === null || size <= 0 || id === null) continue;
    const hash = typeof row.hash === "string" && /^0x[0-9a-f]{64}$/i.test(row.hash) && !/^0x0+$/.test(row.hash) ? row.hash.toLowerCase() : undefined;
    out.push({ coin: row.coin, time, price, size, side: row.side === "B" ? "buy" : "sell", id, ...(hash ? { hash } : {}) });
  }
  return out;
}

type Bucket = { time: number; open: number; high: number; low: number; close: number; volume: number; openAt: number; closeAt: number };

/** One market's second buckets, as trades arrive — in any order, each counted once. */
export class SecondCandles {
  private readonly buckets = new Map<number, Bucket>();
  private readonly seen = new Set<number>();
  private readonly seenRing: number[] = new Array(SEEN_LIMIT);
  private seenAt = 0;
  /** The first second this market was heard from — what «since the page opened» means for it. */
  since: number | null = null;

  private readonly limit: number;

  constructor(limit: number = SECOND_LIMIT) {
    this.limit = limit;
  }

  /** Adds trades; true when anything changed the candles. */
  add(trades: readonly PerpTrade[]): boolean {
    let changed = false;
    for (const trade of trades) {
      if (this.seen.has(trade.id)) continue;
      this.remember(trade.id);
      const second = Math.floor(trade.time / 1000);
      const bucket = this.buckets.get(second);
      if (!bucket) {
        this.buckets.set(second, { time: second, open: trade.price, high: trade.price, low: trade.price, close: trade.price, volume: trade.price * trade.size, openAt: trade.time, closeAt: trade.time });
      } else {
        /* Trades of one second may come out of order: the open is the earliest, the close the latest. */
        if (trade.time < bucket.openAt) {
          bucket.open = trade.price;
          bucket.openAt = trade.time;
        }
        if (trade.time >= bucket.closeAt) {
          bucket.close = trade.price;
          bucket.closeAt = trade.time;
        }
        bucket.high = Math.max(bucket.high, trade.price);
        bucket.low = Math.min(bucket.low, trade.price);
        bucket.volume += trade.price * trade.size;
      }
      if (this.since === null || second < this.since) this.since = second;
      changed = true;
    }
    if (this.buckets.size > this.limit) {
      const keys = [...this.buckets.keys()].sort((a, b) => a - b);
      for (const key of keys.slice(0, keys.length - this.limit)) this.buckets.delete(key);
    }
    return changed;
  }

  private remember(id: number): void {
    const slot = this.seenAt % SEEN_LIMIT;
    const old = this.seenRing[slot];
    if (old !== undefined) this.seen.delete(old);
    this.seenRing[slot] = id;
    this.seenAt += 1;
    this.seen.add(id);
  }

  /** The candles of a span in seconds (1, 5, 15), oldest first; time in seconds, volume in dollars — as `parseCandle`. */
  candles(span: number): readonly PerpCandle[] {
    const keys = [...this.buckets.keys()].sort((a, b) => a - b);
    const out: PerpCandle[] = [];
    let current: { time: number; open: number; high: number; low: number; close: number; volume: number } | null = null;
    for (const key of keys) {
      const bucket = this.buckets.get(key) as Bucket;
      const start = key - (((key % span) + span) % span);
      if (!current || current.time !== start) {
        if (current) out.push(current);
        current = { time: start, open: bucket.open, high: bucket.high, low: bucket.low, close: bucket.close, volume: bucket.volume };
      } else {
        current.high = Math.max(current.high, bucket.high);
        current.low = Math.min(current.low, bucket.low);
        current.close = bucket.close;
        current.volume += bucket.volume;
      }
    }
    if (current) out.push(current);
    return out;
  }

  get size(): number {
    return this.buckets.size;
  }
}
