import type { ChartMark } from './contract.ts';

/** How many of the person's own fills stand on the chart at most: the newest. */
export const OWN_FILLS_MOST = 60;

type Fill = Readonly<{ coin: string; time: number; price: number; size: number; side: 'buy' | 'sell' }>;

/**
 * The person's own buys and sells on the chart (the gear's «My buys and sells on the chart»): a mark at each fill
 * of the market on screen — B or S and its size, the chart's own «mine» look. Pure.
 */
export function ownFillMarks(fills: readonly Fill[] | null, coin: string, most = OWN_FILLS_MOST): ChartMark[] {
  if (!fills) return [];
  const out: ChartMark[] = [];
  for (const fill of fills) {
    if (fill.coin !== coin || !(fill.price > 0) || !(fill.size > 0)) continue;
    out.push({ id: `fill-${fill.time}-${out.length}`, kind: 'trade', t: fill.time, price: String(fill.price), side: fill.side, label: `${fill.side === 'buy' ? 'B' : 'S'} ${fill.size}`, own: true });
  }
  return out.sort((a, b) => a.t - b.t).slice(-most);
}
