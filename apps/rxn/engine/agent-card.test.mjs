import { test } from "node:test";
import assert from "node:assert/strict";

import { CARD, riskOf, sinceOf, weeklyCurve, windowOf, windowTrades } from "./agent-card.ts";

/**
 * An agent's card in a few figures: the last 30 days of its curve over its budget, the deepest fall inside them,
 * its trades in them, and its risk in one word — a loss said as plainly as a gain.
 */

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 1);
const at = (d) => T0 + d * DAY;

test("a record longer than the window: the result from the window's start, the fall inside it only", () => {
  // Down 100 early (outside the window), then up from 50 to 120, a fall to 90, and 110 at the end.
  const curve = [[at(0), 0], [at(5), -100], [at(10), 50], [at(20), 120], [at(30), 90], [at(40), 110]];
  const w = windowOf(curve, 1_000);
  assert.equal(w.full, true);
  assert.equal(w.from, at(10));
  assert.equal(w.through, at(40));
  assert.equal(w.days, 30);
  assert.equal(w.netUsd, 60);
  assert.equal(w.returnBps, 600);
  assert.equal(w.drawdownUsd, 30, "120 → 90 inside the window; the −100 before it is not counted");
  assert.equal(w.drawdownBps, 300);
  // The window's own curve starts from zero at its starting mark (day 10, net 50).
  assert.deepEqual(w.points, [[at(10), 0], [at(20), 70], [at(30), 40], [at(40), 60]]);
  // Just holding over the same window, from zero at its own mark at or before the window's start.
  assert.deepEqual(sinceOf([[at(0), 0], [at(9), 10], [at(25), 30], [at(40), 5]], w.from), [[at(9), 0], [at(25), 20], [at(40), -5]]);
});

test("a record shorter than the window is read whole and says so; a loss is a negative result", () => {
  const curve = [[at(0), 0], [at(1), 20], [at(2), -40], [at(4), -25]];
  const w = windowOf(curve, 500);
  assert.equal(w.full, false);
  assert.equal(w.from, at(0));
  assert.equal(w.days, 4);
  assert.equal(w.netUsd, -25);
  assert.equal(w.returnBps, -500);
  assert.equal(w.drawdownUsd, 60, "from the top of 20 to −40");
  assert.equal(w.drawdownBps, 1_200);
  assert.deepEqual(w.points, curve, "a record from zero stays as it is");
});

test("no window without two marks or a budget", () => {
  assert.equal(windowOf([], 100), null);
  assert.equal(windowOf([[at(0), 0]], 100), null);
  assert.equal(windowOf([[at(0), 0], [at(1), 5]], 0), null);
  assert.equal(windowOf([[at(0), 0], [at(1), 5]], 100, 0), null);
  assert.equal(CARD.days, 30);
});

test("trades in the window: the whole count for a short record; kept lines only when they reach its start", () => {
  const short = { full: false, from: at(0) };
  assert.equal(windowTrades(short, 17, [], false), 17);
  const full = { full: true, from: at(10) };
  // Kept lines reach back before the window: count those inside it.
  assert.equal(windowTrades(full, 40, [at(5), at(11), at(12), at(30)], false), 3);
  // Kept lines all inside the window, and not every line kept: unknown.
  assert.equal(windowTrades(full, 40, [at(11), at(12)], false), null);
  // Every line kept: count those inside, even with none before.
  assert.equal(windowTrades(full, 2, [at(11), at(12)], true), 2);
  assert.equal(windowTrades(full, 0, [], true), 0);
});

test("risk in one word: the higher of the leverage band and the deepest-fall band", () => {
  assert.equal(riskOf({ maxLeverage: 2, drawdownBps: 100 }), "low");
  assert.equal(riskOf({ maxLeverage: 3, drawdownBps: 100 }), "medium");
  assert.equal(riskOf({ maxLeverage: 2, drawdownBps: 600 }), "medium");
  assert.equal(riskOf({ maxLeverage: 5, drawdownBps: 1_499 }), "medium");
  assert.equal(riskOf({ maxLeverage: 6, drawdownBps: 0 }), "high");
  assert.equal(riskOf({ maxLeverage: 1, drawdownBps: 1_500 }), "high");
  assert.equal(riskOf({ maxLeverage: 2, drawdownBps: null }), "low", "no record yet: the leverage alone");
});

test("a live record's curve: zero at the first week's start, the net summed at each week's end", () => {
  assert.deepEqual(weeklyCurve([]), []);
  assert.deepEqual(weeklyCurve([[at(0), at(7), 12.5], [at(7), at(14), -20], [at(14), at(21), 3]]), [[at(0), 0], [at(7), 12.5], [at(14), -7.5], [at(21), -4.5]]);
});
