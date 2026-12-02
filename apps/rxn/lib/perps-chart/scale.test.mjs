import { test } from "node:test";
import assert from "node:assert/strict";

import { DOMAIN_PAD, dragToPrice, gridPrices, placeLevel, priceToY, snapToTick, spreadLabels, stageBounds, targetDomain, timeToX, withLevels, yToPrice } from "./scale.ts";

const box = { left: 0, right: 400, top: 40, bottom: 240 };

test("the range holds every drawn price with air above and under it", () => {
  const d = targetDomain([100, 104, 102]);
  assert.ok(d.lo < 100 && d.hi > 104);
  assert.ok(Math.abs(d.lo - (100 - 4 * DOMAIN_PAD)) < 1e-9);
  assert.ok(Math.abs(d.hi - (104 + 4 * DOMAIN_PAD)) < 1e-9);
  // Junk is no price; nothing is no range.
  assert.equal(targetDomain([NaN, -1, 0]), null);
});

test("a flat market keeps a minimum height instead of blowing a cent up to the whole chart", () => {
  const d = targetDomain([187.4, 187.4]);
  assert.ok(d.hi - d.lo >= 187.4 * 0.0006);
  assert.ok(d.lo < 187.4 && d.hi > 187.4);
});

test("price and height are each other's inverse, top is high", () => {
  const d = { lo: 100, hi: 200 };
  assert.equal(priceToY(200, d, box), 40);
  assert.equal(priceToY(100, d, box), 240);
  assert.equal(priceToY(150, d, box), 140);
  for (const p of [101.5, 133.3, 199]) assert.ok(Math.abs(yToPrice(priceToY(p, d, box), d, box) - p) < 1e-9);
});

test("now stands at the right edge and the span runs to the left edge", () => {
  assert.equal(timeToX(10_000, 10_000, 2_000, box), 400);
  assert.equal(timeToX(8_000, 10_000, 2_000, box), 0);
  assert.equal(timeToX(9_000, 10_000, 2_000, box), 200);
});

test("a level close to the mark widens the range; a far one is pointed at from the edge", () => {
  const d = { lo: 99, hi: 101 };
  const near = withLevels(d, [101.8, 94.5], 100);
  assert.ok(near.hi > 101.8 && near.lo < 94.5);
  const far = withLevels(d, [150, 60, 107], 100);
  assert.deepEqual(far, d);
  assert.deepEqual(placeLevel(150, far, box), { y: box.top, off: "above" });
  assert.deepEqual(placeLevel(60, far, box), { y: box.bottom, off: "below" });
  assert.equal(placeLevel(100, far, box).off, null);
});

test("gridlines are round prices inside the range", () => {
  const lines = gridPrices({ lo: 187.13, hi: 188.91 });
  assert.ok(lines.length >= 3 && lines.length <= 5);
  for (const p of lines) {
    assert.ok(p >= 187.13 && p <= 188.91);
    assert.ok(Math.abs(p * 2 - Math.round(p * 2)) < 1e-9, `${p} is on a half dollar`);
  }
});

test("a price snaps to the market's step", () => {
  assert.equal(snapToTick(187.437, 0.01), 187.44);
  assert.equal(snapToTick(0.0001234, 0.000001), 0.000123);
  assert.equal(snapToTick(187.437, null), 187.437);
});

test("a long takes profit above the mark and stops between the mark and its liquidation; a short the other way", () => {
  assert.deepEqual(stageBounds("long", "tp", 100, 80, 0.01), { min: 100.01, max: Infinity });
  assert.deepEqual(stageBounds("long", "sl", 100, 80, 0.01), { min: 80.01, max: 99.99 });
  assert.deepEqual(stageBounds("short", "tp", 100, 120, 0.01), { min: 0.01, max: 99.99 });
  assert.deepEqual(stageBounds("short", "sl", 100, 120, 0.01), { min: 100.01, max: 119.99 });
});

test("dragging maps the finger's height to a snapped price on the right side of the mark", () => {
  const d = { lo: 90, hi: 110 };
  const stage = { side: "long", kind: "tp", mark: 100, liquidation: 80, tickUsd: 0.05 };
  // A quarter from the top: 105, on the step.
  assert.equal(dragToPrice(90, d, box, stage), 105);
  assert.equal(dragToPrice(91.3, d, box, stage), 104.85);
  // Dragged under the mark, a take profit stays one step above it.
  assert.equal(dragToPrice(220, d, box, stage), 100.05);
  // Past the plot's edge the price stops at the edge.
  assert.equal(dragToPrice(-500, d, box, stage), 110);
  // A long's stop is held above its liquidation and below the mark.
  const sl = { ...stage, kind: "sl", liquidation: 95 };
  assert.equal(dragToPrice(240, d, box, sl), 95.05);
  assert.equal(dragToPrice(40, d, box, sl), 99.95);
});

test("a step that rounds across a bound gives the next step inside it", () => {
  const d = { lo: 90, hi: 110 };
  // Mark off the step: min 100.013 rounds to 100.01 — under the bound — so the next step up.
  const stage = { side: "long", kind: "tp", mark: 100.003, liquidation: null, tickUsd: 0.01 };
  assert.equal(dragToPrice(239, d, box, stage), 100.02);
});

test("a grabbed line moves by the finger's travel, so it never jumps under the finger", () => {
  const d = { lo: 90, hi: 110 };
  const stage = { side: "long", kind: "tp", mark: 100, liquidation: 80, tickUsd: 0.05 };
  // Taken by its pointer at the top edge while it stands at 130, far off the chart: no move, no jump.
  assert.equal(dragToPrice(40, d, box, stage, { y: 40, price: 130 }), 130);
  // Twenty pixels down is two dollars here.
  assert.equal(dragToPrice(60, d, box, stage, { y: 40, price: 130 }), 128);
  // The bounds still hold.
  assert.equal(dragToPrice(400, d, box, stage, { y: 40, price: 101 }), 100.05);
});

test("level chips are pushed apart, inside the plot, as near their lines as that allows", () => {
  assert.deepEqual(spreadLabels([100, 200], 26, 0, 300), [100, 200]);
  assert.deepEqual(spreadLabels([200, 190], 26, 0, 300), [216, 190]);
  // Crowded at the foot: pushed up from the bottom.
  assert.deepEqual(spreadLabels([290, 295, 300], 26, 0, 300), [248, 274, 300]);
  // Past the top: held at the top.
  assert.deepEqual(spreadLabels([-50], 26, 10, 300), [10]);
});
