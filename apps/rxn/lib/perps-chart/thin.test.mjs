import { test } from "node:test";
import assert from "node:assert/strict";

import { appendStep } from "./ease.ts";
import { MODE_DWELL_MS, THIN_VOLUME_USD, fillsIn, looksLively, looksThin, modeStep, movesIn, openingMode } from "./thin.ts";

const busy = { dayVolumeUsd: 13_500_000, movesPerMinute: 90, fillsPerFive: 40 };
const quiet = { dayVolumeUsd: 13_500_000, movesPerMinute: 1, fillsPerFive: 0 };
const tail = { dayVolumeUsd: 40_000, movesPerMinute: 30, fillsPerFive: 1 };

test("a long-tail market opens on candles; a busy one and an unknown one on the line", () => {
  assert.equal(openingMode(40_000), "candles");
  assert.equal(openingMode(THIN_VOLUME_USD - 1), "candles");
  assert.equal(openingMode(13_500_000), "ticks");
  assert.equal(openingMode(null), "ticks");
});

test("thin is a thin day, or a mark that barely moves with almost no fills", () => {
  assert.equal(looksThin(tail), true);
  assert.equal(looksThin(quiet), true);
  assert.equal(looksThin(busy), false);
  assert.equal(looksThin({ dayVolumeUsd: 13_500_000, movesPerMinute: 2, fillsPerFive: 5 }), false);
});

test("lively needs more than not-thin: the hysteresis keeps the chart from flickering", () => {
  const between = { dayVolumeUsd: 13_500_000, movesPerMinute: 5, fillsPerFive: 2 };
  assert.equal(looksThin(between), false);
  assert.equal(looksLively(between), false);
  assert.equal(looksLively(busy), true);
  assert.equal(looksLively({ ...busy, dayVolumeUsd: 250_000 }), false);
});

test("the switch waits for the new state to hold the dwell, either way", () => {
  let s = { mode: "ticks", pendingSince: null };
  s = modeStep(s, quiet, 0);
  assert.deepEqual(s, { mode: "ticks", pendingSince: 0 });
  s = modeStep(s, quiet, MODE_DWELL_MS - 1);
  assert.equal(s.mode, "ticks");
  s = modeStep(s, quiet, MODE_DWELL_MS);
  assert.deepEqual(s, { mode: "candles", pendingSince: null });
  s = modeStep(s, busy, MODE_DWELL_MS + 1);
  s = modeStep(s, busy, MODE_DWELL_MS * 2 + 1);
  assert.equal(s.mode, "ticks");
});

test("a lull shorter than the dwell does not switch a busy market", () => {
  let s = { mode: "ticks", pendingSince: null };
  s = modeStep(s, quiet, 0);
  s = modeStep(s, busy, 5_000);
  assert.deepEqual(s, { mode: "ticks", pendingSince: null });
  s = modeStep(s, quiet, 10_000);
  s = modeStep(s, quiet, 10_000 + MODE_DWELL_MS - 1);
  assert.equal(s.mode, "ticks");
});

test("moves and fills are counted in their windows", () => {
  let steps = [];
  for (let i = 0; i < 20; i += 1) steps = appendStep(steps, i * 5_000, 100 + (i % 2));
  assert.equal(movesIn(steps, 95_000), 12);
  const fills = [10_000, 220_000, 250_000, 319_000].map((t, i) => ({ id: String(i), t, price: 1, usd: 1, side: null }));
  assert.equal(fillsIn(fills, 320_000), 3);
});
