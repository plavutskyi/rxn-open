import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { CHART_OPENS, modeAcross, onCandles } from "./chart.ts";

/**
 * A desk chart's trading mode and where a click trades.
 *
 * - The mode was kept in the window's settings: after a reload, and after Demo → Live, a chart still said «Click =
 *   market», and the next click on the candles traded real money. Now it opens in «View» every time and goes back to it
 *   on the way to Live.
 * - A click on the price scale — to reset its zoom — placed or asked an order: the core gives a price there too. Now only
 *   a click on the candles' pane trades.
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("a chart opens in View whatever it was left in, and goes back to it on the way to Live — never on the way to Demo", () => {
  assert.equal(CHART_OPENS, "off");
  assert.equal(modeAcross("market", true, false), "off", "Demo → Live: the old rule kept «Click = market»");
  assert.equal(modeAcross("limit", true, false), "off");
  assert.equal(modeAcross("market", false, true), "market", "Live → Demo: as it was");
  assert.equal(modeAcross("limit", false, false), "limit", "nothing switched");
  assert.equal(modeAcross("off", true, true), "off");
});

test("the chart's mode lives with this visit alone: never read from the window's settings, never written to them", () => {
  const chart = read("../../components/workspace/windows/ChartTrade.tsx");
  assert.doesNotMatch(chart, /settings\.trade/, "the old rule: `modeOf(settings.trade)` brought the mode back after a reload");
  assert.doesNotMatch(chart, /trade: next/);
  assert.match(chart, /const \[mode, setModeNow\] = useState<ChartTradeMode>\(CHART_OPENS\);/);
  /* The mode switched from is read before the updater runs: read inside it, the ref already said Live, and the chart stayed
     «Click = limit» on the way to Live (seen in the browser, not in the rule). */
  assert.match(chart, /const was = wasDemo\.current;\n    wasDemo\.current = demo;\n    setModeNow\(\(now\) => modeAcross\(now, was, demo\)\);/);
  assert.doesNotMatch(chart, /modeAcross\(now, wasDemo\.current, demo\)/);
});

test("a click trades on the candles alone: the price scale beside them, the time scale under them and past them never", () => {
  /* The candles' pane at 10–810 × 40–440 in the page; the price scale to its right. */
  const plot = { left: 10, top: 40, width: 800, height: 400 };
  assert.equal(onCandles(400, 200, plot), true);
  assert.equal(onCandles(10, 40, plot), true, "its edges are its own");
  assert.equal(onCandles(830, 200, plot), false, "the price scale: the old rule traded here");
  assert.equal(onCandles(400, 460, plot), false, "the time scale");
  assert.equal(onCandles(5, 200, plot), false);
  assert.equal(onCandles(400, 200, null), false, "no pane laid out yet: nothing trades");
  assert.equal(onCandles(400, 200, { ...plot, width: 0 }), false);
});

test("the chart asks where its candles are before a press may become an order", () => {
  const chart = read("../../components/workspace/windows/ChartTrade.tsx");
  assert.match(chart, /if \(!onCandles\(event\.clientX, event\.clientY, candlesRect\(event\.target as HTMLElement\)\)\) return;/);
});
