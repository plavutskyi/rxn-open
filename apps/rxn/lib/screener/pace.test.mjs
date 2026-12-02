import { test } from "node:test";
import assert from "node:assert/strict";

import { Pace } from "./pace.ts";

test("a few reads go at once, then a steady number a minute", () => {
  let now = 0;
  const pace = new Pace(24, 3, () => now);
  assert.deepEqual([pace.take(), pace.take(), pace.take()], [0, 0, 0]);
  assert.equal(pace.take(), 2_500, "the fourth waits for its turn: 24 a minute is one every 2.5 s");
  now += 2_500;
  assert.equal(pace.take(), 0);
  now += 60_000;
  assert.deepEqual([pace.take(), pace.take(), pace.take(), pace.take() > 0], [0, 0, 0, true], "no more than the few at once are saved up");
});

test("a busy answer holds every read for a while, with nothing saved up meanwhile", () => {
  let now = 0;
  const pace = new Pace(24, 8, () => now);
  pace.hold(30_000);
  assert.equal(pace.take(), 30_000);
  now += 30_000;
  assert.ok(pace.take() > 0, "the hold leaves nothing saved");
  now += 2_500;
  assert.equal(pace.take(), 0);
});

test("drained, a pace saves nothing up: a page taking over the reads starts on its turn, not with a burst", () => {
  let now = 0;
  const pace = new Pace(30, 10, () => now);
  now += 120_000;
  pace.drain();
  assert.equal(pace.take(), 2_000);
  now += 2_000;
  assert.equal(pace.take(), 0);
});

test("drained during a busy hold, a pace saves nothing up over the rest of the hold", () => {
  let now = 0;
  const pace = new Pace(30, 10, () => now);
  pace.hold(30_000);
  now += 1_000;
  pace.drain();
  now += 29_000;
  assert.equal(pace.take(), 2_000, "the hold's end starts with nothing saved");
});
