import assert from "node:assert/strict";
import test from "node:test";

import { BUBBLE_RADIUS, autoBig, clockText, compactSize, compactUsd, niceCeil, niceFloor, priceText, priceTicks, radiusOf, timeTicks } from "./bubbles.ts";

test("a circle's area grows with its dollars, a big trade is at least half way, and no circle passes the largest", () => {
  const [lo, hi] = BUBBLE_RADIUS.m;
  assert.equal(radiusOf(0, 100_000), lo);
  const r1 = radiusOf(10_000, 100_000);
  const r4 = radiusOf(40_000, 100_000);
  assert.ok(Math.abs((r4 - lo) / (r1 - lo) - 2) < 1e-9, "four times the dollars, twice the width");
  assert.ok(radiusOf(100_000, 100_000) >= lo + (hi - lo) / 2);
  assert.equal(radiusOf(400_000, 100_000), hi);
  assert.equal(radiusOf(5_000_000, 100_000), hi);
  assert.ok(radiusOf(1_000, 1_000, "l") > radiusOf(1_000, 1_000, "s"));
});

test("the market's own big trade: the top 3 % of its trades, rounded down, never under $1 000", () => {
  assert.equal(autoBig([1, 2, 3]), null, "too few trades to tell");
  const busy = Array.from({ length: 1_000 }, (_, i) => (i < 970 ? 2_000 + i * 10 : 180_000 + i));
  assert.equal(autoBig(busy), 100_000);
  const quiet = Array.from({ length: 100 }, (_, i) => 10 + i * 5);
  assert.equal(autoBig(quiet), 1_000);
  assert.deepEqual([niceFloor(7_300), niceFloor(2_000), niceFloor(1_999), niceFloor(0)], [5_000, 2_000, 1_000, 0]);
  assert.deepEqual([niceCeil(7_300), niceCeil(2_000), niceCeil(0.03)], [10_000, 2_000, 0.05]);
});

test("axes: round moments and round prices, never more than asked", () => {
  const from = 1_793_661_003_000;
  const ticks = timeTicks(from, from + 60_000, 6);
  assert.ok(ticks.length <= 6 && ticks.length >= 5);
  assert.ok(ticks.every((t) => t % 10_000 === 0));
  assert.deepEqual(timeTicks(from, from, 5), []);
  const p = priceTicks(76_803.2, 76_841.7, 5);
  assert.equal(p.step, 10);
  assert.deepEqual(p.ticks, [76_810, 76_820, 76_830, 76_840]);
  const small = priceTicks(0.004101, 0.004139, 4);
  assert.equal(small.step, 0.00001);
  assert.deepEqual(small.ticks, [0.00411, 0.00412, 0.00413]);
});

test("short writing for a canvas: sums, sizes, prices and the clock", () => {
  assert.deepEqual([950, 12_400, 1_250_000, 3_100_000_000, -42_000].map(compactUsd), ["$950", "$12.4K", "$1.25M", "$3.1B", "-$42K"]);
  assert.deepEqual([0.0123, 1.25, 125.4, 12_500, 1_200_000, 0.000045678].map(compactSize), ["0.0123", "1.25", "125", "12.5K", "1.2M", "0.0000457"]);
  assert.equal(compactSize(0), "0");
  assert.equal(priceText(76_816, 0), "76816");
  assert.equal(priceText(0.0041, 6), "0.004100");
  assert.match(clockText(Date.now()), /^\d{2}:\d{2}:\d{2}$/);
  assert.match(clockText(Date.now(), false), /^\d{2}:\d{2}$/);
});
