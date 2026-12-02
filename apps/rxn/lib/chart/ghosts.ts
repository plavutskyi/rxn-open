import { compactUsd } from '../perps-chart/tape.ts';
import type { ChartMark } from './contract.ts';
import { takers, usdOf, type Trade } from './hyperliquid.ts';

/**
 * The «ghosts» of big trades over the candles: the market's taker orders at or over its own threshold (a thousandth of
 * its day, `perps-chart/market.ts`), handed to the core chart as its own trade marks — the core places each at its
 * time and price through the engine's scale; RXN only dresses them (`components/chart/chart.module.css`). Someone
 * else's trades are marks and nothing more: no order, no line. Pure: tested by `ghosts.test.mjs`.
 */

/** Ghosts on the candles at once, the newest ones. */
export const GHOSTS_MOST = 40;

export function ghostMarks(trades: readonly Trade[], thresholdUsd: number, most = GHOSTS_MOST): ChartMark[] {
  const out: ChartMark[] = [];
  const orders = takers(trades);
  for (let i = orders.length - 1; i >= 0 && out.length < most; i -= 1) {
    const order = orders[i]!;
    const usd = usdOf(order);
    if (usd < thresholdUsd) continue;
    out.push({ id: `ghost-${order.id}`, kind: 'trade', t: order.t, price: order.px, side: order.side, label: compactUsd(usd), own: false });
  }
  return out.reverse();
}
