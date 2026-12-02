/**
 * «Mine» as one list: the predictions a person holds on Hyperliquid (`held.ts`) and through AGG
 * (`held-agg.ts`), each row in the same figures — the event, the side, the shares, what a share cost on average and
 * fetches now, the worth and the result in dollars and in per cent — and whether it can be cashed out now or is held to
 * the result, and why (`engine/cash-out.ts`). A loss is a row like a gain. Markets AGG says are decided are apart.
 *
 * The sums are apart by source and never added together: Hyperliquid's worth is what a sale at the bid brings, fees out;
 * AGG's is its own price times the shares, before any fee — and, while AGG trades on paper (or its mode is not known),
 * made-up money, which is never added to real dollars. An AGG row says «Paper» then.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { aggSellable, cashOutParts, cashOutState, type CashOutHold } from '../../engine/cash-out.ts';
import type { AggHeld } from './held-agg.ts';
import type { HeldView } from './held.ts';

export type MineRow = Readonly<{
  key: string;
  source: 'hl' | 'agg';
  title: string;
  /** The side held, as its event names it. */
  side: string;
  /** Where it trades: Hyperliquid, or the venues AGG holds it on. */
  venues: readonly string[];
  /** The event on the tab; null where it is gone from the list. */
  eventId: string | null;
  shares: number;
  average: number | null;
  /** What a share fetches now: the best bid on Hyperliquid, AGG's price through AGG. */
  price: number | null;
  value: number | null;
  pnl: number | null;
  pnlPct: number | null;
  /** Null — it can be cashed out now; else why it is held to the result. */
  hold: CashOutHold | null;
  /** Made-up money: an AGG position while AGG trades on paper, or while its mode is not known. */
  paper: boolean;
  hl: HeldView | null;
  agg: AggHeld | null;
}>;

export type MineTotals = Readonly<{ value: number; pnl: number | null; pnlPct: number | null; count: number }>;

/** The sums of each source, never one sum: Hyperliquid's after the sale's fees, AGG's before any fee (and on paper, made up). */
export type MineSums = Readonly<{ hl: MineTotals; agg: MineTotals & Readonly<{ paper: boolean }> }>;

/**
 * A Hyperliquid row, held to the result where no part of it can be sold at the market now. `buyFee` — the deployment's
 * switch on RXN's outcome fee: which rate a sale pays (`engine/outcome-fee.ts`).
 */
export function hlRow(v: HeldView, buyFee = false): MineRow {
  const parts = cashOutParts({ free: v.free, total: v.shares, cost: v.cost, bids: v.bids, feeScale: v.feeScale, rides: true, buyFee });
  const state = cashOutState(parts);
  return {
    key: `hl:${v.coin}`,
    source: 'hl',
    title: v.title,
    side: v.sideLabel,
    venues: ['hyperliquid'],
    eventId: v.eventId,
    shares: v.shares,
    average: v.average,
    price: v.bid,
    value: v.value,
    pnl: v.pnl,
    pnlPct: v.pnlPct,
    hold: v.eventId === null ? (state.why ?? 'no-bid') : state.sells ? null : state.why,
    paper: false,
    hl: v,
    agg: null,
  };
}

/** An AGG row: held to the result where it is worth less than AGG's least order now, or AGG names no venue to sell on. */
export function aggRow(a: AggHeld, paper = true): MineRow {
  const hold: CashOutHold | null = a.outcomeId === null || a.price === null || a.price <= 0 ? 'no-bid' : aggSellable(a.sellable, a.price) ? null : 'below-least';
  return {
    key: `agg:${a.id}`,
    source: 'agg',
    title: a.question,
    side: a.side,
    venues: a.venues,
    eventId: a.eventId,
    shares: a.shares,
    average: a.average,
    price: a.price,
    value: a.value,
    pnl: a.pnl,
    pnlPct: a.pnlPct,
    hold,
    paper,
    hl: null,
    agg: a,
  };
}

/** The sum of some rows: what is known — a row with no bid adds no worth; the result in per cent against the cost of the rows that state both. */
export function totalsOf(rows: readonly MineRow[]): MineTotals {
  let value = 0;
  let pnl = 0;
  let cost = 0;
  let known = 0;
  for (const r of rows) {
    value += r.value ?? 0;
    if (r.pnl !== null && r.value !== null) {
      pnl += r.pnl;
      cost += r.value - r.pnl;
      known += 1;
    }
  }
  return { value, pnl: known > 0 ? pnl : null, pnlPct: known > 0 && cost > 0 ? pnl / cost : null, count: rows.length };
}

/**
 * Both sources in one list, the most worth first; AGG's decided markets apart (`settled`). `aggPaper` — AGG trades on
 * paper, or its mode is not known: its rows say so and its sum stays its own. The sums are each source's (`MineSums`).
 */
export function mineRows(hl: readonly HeldView[], agg: readonly AggHeld[], aggPaper = true, buyFee = false): Readonly<{ rows: readonly MineRow[]; settled: readonly AggHeld[]; sums: MineSums }> {
  const hlRows = hl.map((v) => hlRow(v, buyFee));
  const aggRows = agg.filter((a) => a.settled === null).map((a) => aggRow(a, aggPaper));
  const rows = [...hlRows, ...aggRows].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  return {
    rows,
    settled: agg.filter((a) => a.settled !== null),
    sums: { hl: totalsOf(hlRows), agg: { ...totalsOf(aggRows), paper: aggPaper } },
  };
}
