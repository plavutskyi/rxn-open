import { test } from "node:test";
import assert from "node:assert/strict";

import { EASE_MS, appendStep, easeOut, easeToward, nextOffset, pathOf, trimSteps, valueAt } from "./ease.ts";

test("the head glides between 120 and 180 ms, fast out and soft in", () => {
  assert.ok(EASE_MS >= 120 && EASE_MS <= 180);
  assert.equal(easeOut(0), 0);
  assert.equal(easeOut(1), 1);
  assert.ok(easeOut(0.5) > 0.5, "more than half way at half time");
  assert.equal(easeOut(-1), 0);
  assert.equal(easeOut(2), 1);
});

test("a step glides from the old price to the new one and holds", () => {
  let steps = appendStep([], 1_000, 100);
  steps = appendStep(steps, 2_000, 110);
  assert.equal(valueAt(steps, 500), 100);
  assert.equal(valueAt(steps, 1_999), 100);
  assert.equal(valueAt(steps, 2_000), 100);
  const mid = valueAt(steps, 2_000 + EASE_MS / 2);
  assert.ok(mid > 105 && mid < 110);
  assert.equal(valueAt(steps, 2_000 + EASE_MS), 110);
  assert.equal(valueAt(steps, 9_000), 110);
  assert.equal(valueAt([], 1), null);
});

test("the glide is monotone: the line never overshoots or wobbles", () => {
  const steps = appendStep(appendStep([], 0, 100), 1_000, 101);
  let last = -Infinity;
  for (let t = 1_000; t <= 1_000 + EASE_MS; t += 5) {
    const v = valueAt(steps, t);
    assert.ok(v >= last && v <= 101);
    last = v;
  }
});

test("a new price mid-glide starts from where the line is, so it never jumps", () => {
  let steps = appendStep([], 0, 100);
  steps = appendStep(steps, 1_000, 110);
  const at = 1_000 + EASE_MS / 3;
  const before = valueAt(steps, at - 0.001);
  steps = appendStep(steps, at, 90);
  assert.ok(Math.abs(valueAt(steps, at) - before) < 0.01);
  assert.equal(valueAt(steps, at + EASE_MS), 90);
});

test("the same price adds no step; a late read never rewrites the past", () => {
  let steps = appendStep([], 1_000, 100);
  assert.equal(appendStep(steps, 2_000, 100), steps);
  steps = appendStep(steps, 3_000, 101);
  steps = appendStep(steps, 2_500, 102);
  assert.equal(steps.at(-1).t, 3_000);
  assert.equal(valueAt(steps, 2_900), 100);
});

test("the stroked path is flat on each level and eased on each glide, ending at the head", () => {
  const steps = appendStep(appendStep([], 0, 100), 1_000, 104);
  const path = pathOf(steps, 500, 2_000, EASE_MS, 4);
  assert.deepEqual(path[0], [500, 100]);
  assert.deepEqual(path[1], [1_000, 100]);
  assert.equal(path.at(-1)[0], 2_000);
  assert.equal(path.at(-1)[1], 104);
  for (let i = 1; i < path.length; i += 1) assert.ok(path[i][0] >= path[i - 1][0]);
  // A head inside a glide ends where the glide is.
  const partial = pathOf(steps, 500, 1_000 + EASE_MS / 2, EASE_MS, 4);
  assert.equal(partial.at(-1)[1], valueAt(steps, 1_000 + EASE_MS / 2));
});

test("no glide in the still mode: the line steps at once", () => {
  const steps = appendStep(appendStep([], 0, 100, 0), 1_000, 104, 0);
  assert.equal(valueAt(steps, 1_000, 0), 104);
});

test("old steps go, but the level the line holds at the left edge stays", () => {
  let steps = [];
  for (let i = 0; i < 10; i += 1) steps = appendStep(steps, i * 1_000, 100 + i);
  const kept = trimSteps(steps, 5_500);
  assert.equal(kept[0].t, 5_000);
  assert.equal(valueAt(kept, 5_600), valueAt(steps, 5_600));
});

test("the range breathes toward its target and gets there", () => {
  let v = 100;
  for (let i = 0; i < 120; i += 1) v = easeToward(v, 110, 16);
  assert.ok(Math.abs(v - 110) < 0.01);
  assert.equal(easeToward(100, 110, 0), 100);
  assert.equal(easeToward(NaN, 110, 16), 110);
});

test("the browser's offset to the server takes the quickest answer and drifts slowly", () => {
  let o = nextOffset(null, 10_000, 9_000);
  assert.equal(o, 1_000);
  o = nextOffset(o, 20_000, 18_800);
  assert.equal(o, 1_000 + 200 * 0.02);
  o = nextOffset(o, 30_000, 29_200);
  assert.equal(o, 800);
});
