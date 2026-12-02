import { takers, usdOf, type Trade } from '../chart/hyperliquid.ts';

/**
 * The tape: a market's newest taker orders, newest first — the fills one order took from the book in one go joined, as
 * the big trades on the chart join them — each with its dollars and whether it is big by the market's own threshold
 * (`perps-chart/market.ts`, the same the chart rings). Pure: tested by `tape.test.mjs`.
 */

export type TapeRow = Trade & Readonly<{ usd: number; big: boolean }>;

/** Fills kept per market for the tape: enough for its rows once joined. */
export const TAPE_FILLS = 600;

export function tapeRows(fills: readonly Trade[], thresholdUsd: number | null, most: number): TapeRow[] {
  const orders = takers(fills);
  const out: TapeRow[] = [];
  for (let i = orders.length - 1; i >= 0 && out.length < most; i -= 1) {
    const order = orders[i]!;
    const usd = usdOf(order);
    out.push({ ...order, usd, big: thresholdUsd !== null && usd >= thresholdUsd });
  }
  return out;
}

/** Fills heard, kept in order and once each, the newest `TAPE_FILLS`. */
export function keepFills(kept: readonly Trade[], fresh: readonly Trade[]): Trade[] {
  if (!fresh.length) return [...kept];
  const ids = new Set(kept.map((t) => t.id));
  const all = [...kept, ...fresh.filter((t) => !ids.has(t.id))].sort((a, b) => a.t - b.t || a.id - b.id);
  return all.slice(-TAPE_FILLS);
}

/** A trade's time on the tape: `14:05:09`, the device's own clock. */
export function clockOf(ms: number): string {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}
