/**
 * What a click on a desk chart does: nothing («View»), a post-only limit there, or an order at the market. The
 * mode is never kept with the window: a chart opens in «View» every time — after a reload as on the first visit — and
 * goes back to it when Demo turns to Live, so a click never trades real money on a mode chosen for paper or forgotten
 * since yesterday.
 */
export type ChartTradeMode = 'off' | 'limit' | 'market';

/** The mode every chart opens in, whatever it was left in. */
export const CHART_OPENS: ChartTradeMode = 'off';

/** The mode once Demo or Live is switched: on the way to Live, «View»; on the way to Demo, as it was. */
export const modeAcross = (mode: ChartTradeMode, wasDemo: boolean, demo: boolean): ChartTradeMode => (wasDemo && !demo ? CHART_OPENS : mode);

/**
 * Whether a press on the chart lands on its candles: inside the candles' pane, left of its price scale. A click on the
 * scale (to reset its zoom) or past the candles is never an order. `plot` — the candles' pane, in the page's pixels.
 */
export function onCandles(x: number, y: number, plot: Readonly<{ left: number; top: number; width: number; height: number }> | null): boolean {
  if (!plot || !(plot.width > 0) || !(plot.height > 0)) return false;
  return x >= plot.left && x <= plot.left + plot.width && y >= plot.top && y <= plot.top + plot.height;
}
