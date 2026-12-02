/**
 * The account's History: one row per order, as Hyperliquid's own «aggregate by time» shows it — the partial
 * fills of one order add up, the price is their average by size — and each row says who closed it when the person did
 * not: «Closed by Guard» (an order whose id carries the Guard's tag, `rxnguard`) or «Liquidated» (Hyperliquid's
 * `liquidation.liquidatedUser` is this account). The fill's id and its liquidation are read off `userFills` itself: the
 * engine's fill keeps neither.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { PerpFill } from '../../engine/info.ts';
import { isGuardCloid } from './tools/guard.ts';

/** A fill as the account reads it: whether this account was the one liquidated, and whether the Guard's order made it. */
export type HistoryFill = PerpFill & Readonly<{ liquidated: boolean; guard?: boolean; cloid?: string | null }>;

/** Who closed a row when the person did not. */
export type HistoryMark = 'guard' | 'liquidation' | null;

export type HistoryPart = Readonly<{ id: string; price: number; size: number }>;

export type HistoryRow = HistoryFill &
  Readonly<{
    /** Every fill in the row, as Hyperliquid listed them: its id (`orderId:tradeId:time`), price and size. */
    parts: readonly HistoryPart[];
    mark: HistoryMark;
  }>;

/** A fill's own id: what tells one fill from another (some carry a zero hash). */
export function historyFillId(f: Pick<PerpFill, 'orderId' | 'tradeId' | 'time'>): string {
  return `${f.orderId}:${f.tradeId}:${f.time}`;
}

/** The fills of `userFills` that a Guard's order made, by the fill's id. */
export function guardFillIds(body: unknown): ReadonlySet<string> {
  const out = new Set<string>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    const f = raw as { oid?: unknown; tid?: unknown; time?: unknown; cloid?: unknown } | null;
    if (f && typeof f.cloid === 'string' && isGuardCloid(f.cloid)) out.add(historyFillId({ orderId: Number(f.oid), tradeId: Number(f.tid), time: Number(f.time) }));
  }
  return out;
}

/** A row's mark: a liquidation over the Guard, should a fill ever say both. */
const markOf = (f: HistoryFill): HistoryMark => (f.liquidated ? 'liquidation' : f.guard ? 'guard' : null);
const partOf = (f: HistoryFill): HistoryPart => ({ id: historyFillId(f), price: f.price, size: f.size });

/**
 * One row per order, newest first: sizes, fees and the result add up, the price is the average by size, the time is the
 * last fill's. An order that flips a position (its fills «Close Long», then «Open Short») is still one row: its side says
 * what it did. A liquidation has no order of the person's — Hyperliquid's own order id groups it the same way.
 */
export function historyRows(fills: readonly HistoryFill[]): readonly HistoryRow[] {
  const rows = new Map<string, HistoryRow>();
  for (const fill of fills) {
    const key = `${fill.coin}:${fill.orderId}`;
    const seen = rows.get(key);
    if (!seen) {
      rows.set(key, { ...fill, parts: [partOf(fill)], mark: markOf(fill) });
      continue;
    }
    const size = seen.size + fill.size;
    const liquidated = seen.liquidated || fill.liquidated;
    const guard = seen.guard === true || fill.guard === true;
    rows.set(key, {
      ...seen,
      time: Math.max(seen.time, fill.time),
      size,
      price: size > 0 ? (seen.price * seen.size + fill.price * fill.size) / size : seen.price,
      fee: seen.fee + fill.fee,
      builderFee: seen.builderFee + fill.builderFee,
      closedPnl: seen.closedPnl + fill.closedPnl,
      liquidated,
      guard,
      parts: [...seen.parts, partOf(fill)],
      mark: liquidated ? 'liquidation' : guard ? 'guard' : null,
    });
  }
  return [...rows.values()].sort((a, b) => b.time - a.time);
}

/** The position a closing row closed, as a person says it: «long» when it sold, «short» when it bought. */
export function closedSide(row: Pick<PerpFill, 'side'>): 'long' | 'short' {
  return row.side === 'sell' ? 'long' : 'short';
}

/**
 * The Guard's closes to say: its orders with a fill at or after `since` (when the page began to watch this account) that
 * were not said yet, each as the whole order — every fill of it the page holds, also one read earlier. A Guard that
 * fired before the page opened is in History and never said.
 */
export function newGuardCloses(since: number, said: ReadonlySet<number>, fills: readonly HistoryFill[]): readonly HistoryRow[] {
  const orders = new Set(fills.filter((f) => f.guard === true && f.time >= since && !said.has(f.orderId)).map((f) => f.orderId));
  return orders.size ? historyRows(fills.filter((f) => f.guard === true && orders.has(f.orderId))) : [];
}
