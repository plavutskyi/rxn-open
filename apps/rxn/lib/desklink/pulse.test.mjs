import assert from "node:assert/strict";
import test from "node:test";

import { KEEP_MS, PRINTS_KEEP_MS, Prints, Pulse } from "./pulse.ts";
import { windowVolume } from "../../engine/screen.ts";

test("the pulse: a day noted when it says a new figure, at the moment it came; a price every 15 s at most", () => {
  const p = new Pulse();
  p.note("BTC", 0, 100, 1_000);
  p.note("BTC", 5_000, 101, 1_000);
  // The same day again is no new reading; a price within 15 s is not kept.
  assert.deepEqual(p.readings("BTC"), [[0, 1_000]]);
  assert.equal(p.priceAt("BTC", 5_000, 10_000), 100);
  // A price later never moves the day's reading.
  p.note("BTC", 16_000, 102, null);
  p.note("BTC", 20_000, null, 1_100);
  assert.deepEqual(p.readings("BTC"), [[0, 1_000], [20_000, 1_100]]);
  assert.equal(p.priceAt("BTC", 16_000, 1), 102);
  // An older reading after a newer one is no reading.
  p.note("BTC", 10_000, null, 900);
  assert.deepEqual(p.readings("BTC"), [[0, 1_000], [20_000, 1_100]]);
  // Nothing known: nothing noted.
  p.note("ETH", 0, null, null);
  p.note("ETH", 0, -1, Number.NaN);
  assert.deepEqual(p.coins(), ["BTC"]);
});

test("the pulse keeps an hour and a quarter; the price nearest a moment within a slack", () => {
  const p = new Pulse();
  for (let t = 0; t <= 2 * 3_600_000; t += 60_000) p.note("SOL", t, 100 + t / 60_000, 1e6 + t);
  const readings = p.readings("SOL");
  assert.ok(readings[0][0] >= 2 * 3_600_000 - KEEP_MS);
  assert.equal(p.priceAt("SOL", 2 * 3_600_000 - 3_600_000, 30_000), 160);
  assert.equal(p.priceAt("SOL", 0, 30_000), null);
  // The day's readings feed a window: a minute that gained $5k on a $1.44M day is $6k — prices noted between them or not.
  const q = new Pulse();
  q.note("X", 0, 1, 1_440_000);
  q.note("X", 20_000, 1.01, null);
  q.note("X", 40_000, 1.02, null);
  q.note("X", 60_000, 1, 1_445_000);
  assert.equal(windowVolume(q.readings("X"), 60_000, 60_000), 6_000);
});

test("prints: only a market heard; each once, in time order; the last 20 minutes; since when it was heard", () => {
  const prints = new Prints();
  const t = (id, time, size = 1) => ({ coin: "BTC", time, price: 100, size, side: "buy", id });
  prints.add("BTC", [t(1, 1_000)], 1_000);
  assert.equal(prints.list("BTC").length, 0, "not heard yet");
  prints.start("BTC", 500);
  prints.start("BTC", 900);
  assert.equal(prints.heardFrom("BTC"), 500);
  prints.add("BTC", [t(2, 2_000), t(1, 1_000), t(2, 2_000), { ...t(3, 3_000), coin: "ETH" }, t(4, 4_000, 0)], 5_000);
  assert.deepEqual(prints.list("BTC").map((p) => p.id), [1, 2]);
  prints.add("BTC", [t(5, PRINTS_KEEP_MS + 1_500)], PRINTS_KEEP_MS + 1_500);
  assert.deepEqual(prints.list("BTC").map((p) => p.id), [2, 5]);
  // A dropped trade heard again later stays dropped by time.
  prints.add("BTC", [t(1, 1_000)], PRINTS_KEEP_MS + 1_600);
  assert.deepEqual(prints.list("BTC").map((p) => p.id), [2, 5]);
  assert.deepEqual(prints.since(2_001).map((p) => p.id), [5]);
  prints.stop("BTC");
  assert.equal(prints.heardFrom("BTC"), null);
  assert.equal(prints.list("BTC").length, 0);
});
