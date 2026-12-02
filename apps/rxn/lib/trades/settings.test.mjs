import assert from "node:assert/strict";
import test from "node:test";

import { BUY_COLOR, CLUSTER_DEFAULTS, SELL_COLOR, TAPE_DEFAULTS, clusterSettings, tapeSettings } from "./settings.ts";

test("a tape window's settings: whatever comes back reads as settings it can draw with", () => {
  assert.deepEqual(tapeSettings(undefined), TAPE_DEFAULTS);
  assert.deepEqual(tapeSettings("nonsense"), TAPE_DEFAULTS);
  assert.equal(TAPE_DEFAULTS.buy, BUY_COLOR);
  assert.equal(TAPE_DEFAULTS.sell, SELL_COLOR);
  const s = tapeSettings({ minUsd: 5_000, bigUsd: 250_000, join: "burst", joinMs: 250, units: "coin", list: false, listWidth: 9_999, span: 1, bubble: "l", trace: false, buy: "#00FF00", sell: "red" });
  /* The colours are the desk's one language: a layout's own are read as the desk's. */
  assert.deepEqual(s, { ...TAPE_DEFAULTS, minUsd: 5_000, bigUsd: 250_000, join: "burst", joinMs: 250, units: "coin", list: false, listWidth: 360, span: 5, bubble: "l", trace: false });
  assert.equal(tapeSettings({ minUsd: -5 }).minUsd, 0);
  assert.equal(tapeSettings({ minUsd: Number.NaN }).minUsd, 0);
  assert.equal(tapeSettings({ join: "all" }).join, "order");
  assert.equal(tapeSettings({ joinMs: 7 }).joinMs, 100);
});

test("a footprint window's settings: frame, grouping, mode, ratio, zoom and colours within their bounds", () => {
  assert.deepEqual(clusterSettings(null), CLUSTER_DEFAULTS);
  const s = clusterSettings({ frame: "15s", group: 25, mode: "delta", ratio: 2.54, minImbalance: 3, profile: false, history: false, units: "usd", colWidth: 2, rowHeight: 400, buy: "#123abc", sell: "#ABCDEF" });
  assert.deepEqual(s, { frame: "15s", group: 25, mode: "delta", ratio: 2.5, minImbalance: 3, profile: false, history: false, units: "usd", colWidth: 12, rowHeight: 40, buy: BUY_COLOR, sell: SELL_COLOR });
  assert.equal(CLUSTER_DEFAULTS.units, "usd", "the footprint counts in dollars by default, as the order book does");
  assert.equal(clusterSettings({ group: 0 }).group, 0, "fitted to the candles");
  assert.equal(clusterSettings({ group: 3 }).group, CLUSTER_DEFAULTS.group);
  assert.equal(clusterSettings({ frame: "2m" }).frame, "1m");
  assert.equal(clusterSettings({ mode: "heat" }).mode, "bidask");
  assert.equal(clusterSettings({ ratio: 0.5 }).ratio, 1.1);
  assert.equal(clusterSettings({ ratio: 50 }).ratio, 10);
});
