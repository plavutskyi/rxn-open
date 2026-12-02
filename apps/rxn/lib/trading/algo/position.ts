/**
 * Working a position: TP and SL in parts (a ladder), the stop at breakeven, and the shares a position is cut by.
 *
 * - **A ladder** is reduce-only triggers that close their share of the position at the market once they fire, sent in one
 *   action under the exits' id (`tools/exits.ts`): set again, the new ladder stands before the old one of that kind goes,
 *   by the rule of as a TP or SL on the whole position does. The shares add up to the whole position: the last
 *   rung takes what the lot cut left on the others.
 * - **Breakeven** is a stop-loss where closing gives back what the trade paid: the entry moved by both fees — the one paid
 *   to open at the taker rate (the dearer reading) and the one the stop pays to close — rounded away from a loss.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { IntentOrder } from '../../../engine/intent.ts';
import { wirePrice, wireSize } from '../../../engine/market.ts';
import { triggerLimit, type TicketMarket } from '../../../engine/ticket.ts';

/** The shares a position is cut by from its row. */
export const REDUCE_SHARES = [0.25, 0.5, 0.75] as const;
/** At most this many rungs in a ladder. */
export const LADDER_MAX = 5;

export type LadderRung = Readonly<{ price: number; share: number }>;
export type LadderProblem = 'EMPTY' | 'LADDER_SHARE' | 'TP_SIDE' | 'SL_SIDE' | 'SIZE';

/** A ladder's triggers on a position of this size (above zero — long), or why not; `now` — the prices it must not fire at. */
export function ladderOrders(market: TicketMarket, positionSize: number, kind: 'tp' | 'sl', rungs: readonly LadderRung[], now: readonly number[]): Readonly<{ orders: readonly IntentOrder[]; problem: LadderProblem | null }> {
  const none = (problem: LadderProblem) => ({ orders: [] as const, problem });
  if (rungs.length === 0 || rungs.length > LADDER_MAX || positionSize === 0) return none('EMPTY');
  const shares = rungs.reduce((sum, r) => sum + r.share, 0);
  if (rungs.some((r) => !(r.share > 0)) || Math.abs(shares - 1) > 1e-6) return none('LADDER_SHARE');
  const long = positionSize > 0;
  /* A TP above a long (below a short), a stop below it — on the wrong side of any price now it fires at once. */
  for (const r of rungs) {
    if (!(r.price > 0)) return none(kind === 'tp' ? 'TP_SIDE' : 'SL_SIDE');
    const wrong = now.some((p) => (kind === 'tp' ? (long ? r.price <= p : r.price >= p) : long ? r.price >= p : r.price <= p));
    if (wrong) return none(kind === 'tp' ? 'TP_SIDE' : 'SL_SIDE');
  }
  const lot = 10 ** market.szDecimals;
  const lots = Math.floor(Math.abs(positionSize) * lot + 1e-9);
  const parts = rungs.map((r) => Math.floor(lots * r.share + 1e-9));
  parts[parts.length - 1]! += lots - parts.reduce((a, b) => a + b, 0);
  if (parts.some((p) => p <= 0)) return none('SIZE');
  const isBuy = !long;
  const orders = rungs.map((r, at) => ({
    asset: market.asset,
    coin: market.coin,
    szDecimals: market.szDecimals,
    isBuy,
    price: triggerLimit(r.price, isBuy, market.szDecimals),
    size: wireSize(parts[at]! / lot, market.szDecimals),
    reduceOnly: true,
    kind: { trigger: { isMarket: true, triggerPx: wirePrice(r.price, market.szDecimals), tpsl: kind } },
  }));
  return { orders, problem: null };
}

/**
 * The stop-loss at breakeven: the entry moved by the fee paid to open and the fee the stop pays to close (`rate` — the
 * taker rate with RXN's on top, as fractions), on a market of this lot; null without an entry.
 */
export function breakevenPrice(long: boolean, entry: number | null, rate: number, szDecimals: number): number | null {
  if (entry === null || !(entry > 0) || !(rate >= 0)) return null;
  const raw = long ? entry * (1 + 2 * rate) : entry * (1 - 2 * rate);
  const price = Number(wirePrice(raw, szDecimals));
  /* Five significant figures may round towards a loss: one step further keeps it whole. */
  /* A hair of the float's error is no loss: within a billionth it stands. */
  const tolerance = raw * 1e-9;
  if (long ? price >= raw - tolerance : price <= raw + tolerance) return price;
  const step = Math.max(10 ** (Math.floor(Math.log10(price)) - 4), 10 ** -Math.max(0, 6 - szDecimals));
  return Number(wirePrice(long ? price + step : price - step, szDecimals));
}
