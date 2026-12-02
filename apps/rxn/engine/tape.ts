/**
 * The tape of Futures: a market's trades as the tab's
 * socket hears them, from the moment the page opened — newest first for the
 * tape, by time for the book's clusters and delta.
 *
 * Hyperliquid's `trades` stream repeats its latest trades on every subscribe
 * (the first message, and again after a reconnect), so a trade is kept once,
 * by its id. The id (`tid`) is a hash of the two orders, not a sequence: the
 * tape keeps the order trades arrived in and sorts by time alone (stably).
 * At most `TAPE_LIMIT` trades a market are kept: the oldest go.
 *
 * Pure: no DOM, no socket. Relative imports only: `node --test` imports this
 * module directly.
 */

import type { PerpTrade } from "./seconds.ts";

/** Enough for a quarter of an hour of a busy market; a bounded memory. */
export const TAPE_LIMIT = 20_000;

export class TradeTape {
  private list: PerpTrade[] = [];
  private readonly ids = new Set<number>();
  private readonly limit: number;
  /** When the first trade was heard: what «since the page opened» is for this market. */
  since: number | null = null;

  constructor(limit: number = TAPE_LIMIT) {
    this.limit = limit;
  }

  get size(): number {
    return this.list.length;
  }

  /** Adds trades; true when anything new came. */
  add(trades: readonly PerpTrade[]): boolean {
    let added = false;
    let sorted = true;
    for (const trade of trades) {
      if (this.ids.has(trade.id)) continue;
      this.ids.add(trade.id);
      const last = this.list.at(-1);
      if (last && trade.time < last.time) sorted = false;
      this.list.push(trade);
      added = true;
      if (this.since === null || trade.time < this.since) this.since = trade.time;
    }
    /* By time only — a stable sort keeps the venue's own order within a moment. */
    if (!sorted) this.list.sort((a, b) => a.time - b.time);
    if (this.list.length > this.limit) {
      for (const gone of this.list.splice(0, this.list.length - this.limit)) this.ids.delete(gone.id);
      this.since = this.list[0]?.time ?? null;
    }
    return added;
  }

  /** Oldest first — the order the book's clusters read. */
  all(): readonly PerpTrade[] {
    return this.list;
  }

  /** The newest trades, newest first, those worth at least `minUsd` only. */
  newest(limit: number, minUsd = 0): PerpTrade[] {
    const out: PerpTrade[] = [];
    for (let i = this.list.length - 1; i >= 0 && out.length < limit; i -= 1) {
      const trade = this.list[i];
      if (trade.price * trade.size >= minUsd) out.push(trade);
    }
    return out;
  }
}

/** A row of the tape: one trade, or the fills of one taker's order joined. */
export type TapeRow = PerpTrade & Readonly<{ fills: number; low: number; high: number }>;

/**
 * The newest rows, newest first: with `join`, the fills one order took from the book in one go — the same
 * transaction, side and moment — are one row (Bookmap, Tiger, Vataga do the same), its size their sum, its price
 * their average; a row worth less than `minUsd` is left out.
 */
export function tapeRows(tape: TradeTape, limit: number, minUsd = 0, join = true): TapeRow[] {
  const all = tape.all();
  const out: TapeRow[] = [];
  let i = all.length - 1;
  while (i >= 0 && out.length < limit) {
    /* One moment at a time, newest first; inside it, the fills of one taker order (hash and side) wherever they lie. */
    const time = all[i].time;
    let start = i;
    while (start > 0 && all[start - 1].time === time) start -= 1;
    const rows: { first: PerpTrade; size: number; notional: number; low: number; high: number; fills: number }[] = [];
    const byOrder = new Map<string, number>();
    for (let k = i; k >= start; k -= 1) {
      const trade = all[k];
      const key = join && trade.hash ? `${trade.hash}:${trade.side}` : null;
      const at = key ? byOrder.get(key) : undefined;
      if (at !== undefined) {
        const row = rows[at];
        row.size += trade.size;
        row.notional += trade.price * trade.size;
        row.low = Math.min(row.low, trade.price);
        row.high = Math.max(row.high, trade.price);
        row.fills += 1;
        continue;
      }
      if (key) byOrder.set(key, rows.length);
      rows.push({ first: trade, size: trade.size, notional: trade.price * trade.size, low: trade.price, high: trade.price, fills: 1 });
    }
    for (const row of rows) {
      if (out.length >= limit) break;
      if (row.notional < minUsd) continue;
      out.push({ ...row.first, size: row.size, price: row.notional / row.size, fills: row.fills, low: row.low, high: row.high });
    }
    i = start - 1;
  }
  return out;
}

/** The tape's filter: every trade, or those worth at least this many dollars. */
export const TAPE_FILTERS = [0, 1_000, 10_000, 100_000] as const;
export type TapeFilter = (typeof TAPE_FILTERS)[number];

export function isTapeFilter(value: unknown): value is TapeFilter {
  return typeof value === "number" && (TAPE_FILTERS as readonly number[]).includes(value);
}
