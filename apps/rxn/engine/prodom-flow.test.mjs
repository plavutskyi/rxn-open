import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_PULL_STACK,
  EMPTY_WALLS,
  detectImbalances,
  formatWallAge,
  projectCandleProfile,
  pushHeatmapSlice,
  trackPullStack,
  updateWallTracker,
} from "./prodom-flow.ts";

const STEP = { units: 1, decimals: 0 };

test("Pull & Stack tracks liquidity additions (+) and removals (-) with decay", () => {
  let state = EMPTY_PULL_STACK;
  const bids1 = new Map([[100, 10], [99, 20]]);
  const asks1 = new Map([[101, 15], [102, 5]]);
  state = trackPullStack(state, bids1, asks1, 1_000);
  assert.equal(state.events.size, 0, "first snapshot establishes baseline");

  /* Stack +15 on bid 100, pull -10 on ask 101 */
  const bids2 = new Map([[100, 25], [99, 20]]);
  const asks2 = new Map([[101, 5], [102, 5]]);
  state = trackPullStack(state, bids2, asks2, 1_500);
  assert.equal(state.events.get(100)?.delta, 15);
  assert.equal(state.events.get(100)?.side, "buy");
  assert.equal(state.events.get(101)?.delta, -10);
  assert.equal(state.events.get(101)?.side, "sell");
  assert.equal(state.events.has(99), false);

  /* After decay window, stale flashes expire */
  state = trackPullStack(state, bids2, asks2, 5_000, 2_500);
  assert.equal(state.events.size, 0);
});

test("Wall tracker measures lifetime, peak size, and eating progress %", () => {
  const bids1 = new Map([[100, 2_000]]); // $200,000 wall
  const asks1 = new Map([[101, 100]]);
  const r1 = updateWallTracker(EMPTY_WALLS, bids1, asks1, STEP, 100_000, 10_000);
  assert.equal(r1.info.get(100)?.ageMs, 0);
  assert.equal(r1.info.get(100)?.eatenPct, 0);
  assert.equal(r1.info.has(101), false);

  /* 42 seconds later, wall is 60% eaten down to 800 coins ($80k — still tracked while being eaten!) */
  const bids2 = new Map([[100, 800]]);
  const r2 = updateWallTracker(r1.tracker, bids2, asks1, STEP, 100_000, 52_000);
  const w = r2.info.get(100);
  assert.ok(w);
  assert.equal(w.ageMs, 42_000);
  assert.equal(w.peakSize, 2_000);
  assert.equal(w.eatenPct, 60);
  assert.equal(formatWallAge(w.ageMs), "42s");
  assert.equal(formatWallAge(185_000), "3m");
  assert.equal(formatWallAge(7_200_000), "2h");
});

test("Diagonal footprint imbalance flags >= 3x buy/sell dominance", () => {
  const rows = new Map([
    [100, { buy: 10, sell: 120 }], // sell 120 vs buy at 101 (30) -> 4x sell imbalance
    [101, { buy: 30, sell: 20 }],
    [102, { buy: 90, sell: 5 }], // buy 90 vs sell at 101 (20) -> 4.5x buy imbalance
  ]);
  const imb = detectImbalances(rows, 3, 10);
  assert.equal(imb.get(100), "sell");
  assert.equal(imb.has(101), false);
  assert.equal(imb.get(102), "buy");
});

test("Historical OHLCV candle profile strictly conserves volume across price buckets", () => {
  const profile = projectCandleProfile({ start: 0, open: 100, high: 112, low: 98, close: 110, volume: 500 }, 1, 20);
  assert.ok(profile.size >= 10, "spreads volume across candle range");
  let sum = 0;
  let buySum = 0;
  for (const cell of profile.values()) {
    sum += cell.buy + cell.sell;
    buySum += cell.buy;
  }
  assert.ok(Math.abs(sum - 500) < 1e-6, "total volume strictly conserved");
  assert.ok(buySum > 250, "bullish close biases net delta positive");
});

test("Heatmap history appends slices on cadence and caps length", () => {
  let h = pushHeatmapSlice([], new Map([[100, 5]]), new Map([[101, 4]]), 1_000, 500, 3);
  assert.equal(h.length, 1);
  h = pushHeatmapSlice(h, new Map([[100, 6]]), new Map([[101, 4]]), 1_200, 500, 3);
  assert.equal(h.length, 1, "throttled inside sampleMs");
  h = pushHeatmapSlice(h, new Map([[100, 7]]), new Map([[101, 4]]), 1_600, 500, 3);
  h = pushHeatmapSlice(h, new Map([[100, 8]]), new Map([[101, 4]]), 2_200, 500, 3);
  h = pushHeatmapSlice(h, new Map([[100, 9]]), new Map([[101, 4]]), 2_800, 500, 3);
  assert.equal(h.length, 3, "bounded to maxSlices");
  assert.equal(h[2]?.bids.get(100), 9);
});
