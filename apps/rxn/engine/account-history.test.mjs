import { test } from "node:test";
import assert from "node:assert/strict";

import { drawdownOf, everUsed, parseHistory, stepsOf, summaryOf, volumeOf } from "./account-history.ts";

/* `portfolio` as Hyperliquid's info API answers it (mainnet shape, 2026-11-03), cut to a few points. */
const win = (value, pnl, vlm) => ({ accountValueHistory: value, pnlHistory: pnl, vlm });
const PORTFOLIO = [
  ["day", win([[1000, "100.0"], [2000, "110.5"]], [[1000, "0.0"], [2000, "10.5"]], "5000.25")],
  ["week", win([[500, "80.0"], [2000, "110.5"]], [[500, "0.0"], [2000, "30.5"]], "20000.0")],
  ["month", win([[100, "120.0"], [700, "90.0"], [1500, "70.0"], [2000, "110.5"]], [[100, "0.0"], [700, "-30.0"], [1500, "-50.0"], [2000, "-9.5"]], "90000.0")],
  ["allTime", win([[1, "0.0"], [2000, "110.5"]], [[1, "0.0"], [2000, "12.0"]], "100000.0")],
  ["perpMonth", win([[1000, "1.0"]], [[1000, "0.0"]], "85000.0")],
];

test("history: the whole account's four windows; the perps-only ones are not read", () => {
  const h = parseHistory(PORTFOLIO);
  assert.ok(h);
  assert.equal(h.month.volume, 90_000, "the whole account's volume, not perpMonth's");
  assert.equal(parseHistory(PORTFOLIO.slice(0, 3)), null, "a window missing is no history");
  assert.equal(parseHistory([["day", win([[1, "x"]], [], "0")]]), null, "a broken point is no history");
});

test("summary: the period's PnL is the change of Hyperliquid's PnL line; its deepest fall from a high, a loss as plain as a gain", () => {
  const h = parseHistory(PORTFOLIO);
  const m = summaryOf(h, "month");
  assert.equal(m.value, 110.5, "value now: the day's newest point");
  assert.equal(m.pnl, -9.5);
  assert.equal(m.pnlPct, -9.5 / 120);
  assert.equal(m.volume, 90_000);
  assert.equal(m.drawdown, 50, "0 → −50 is the deepest fall from a high");
  assert.equal(summaryOf(h, "week").drawdown, 0, "a line that only rose has no drawdown");
  assert.equal(everUsed(h), true);
});

test("volume: one figure of a period, straight from the answer — what the value card and the fee meter both say", () => {
  assert.equal(volumeOf(PORTFOLIO, "month"), summaryOf(parseHistory(PORTFOLIO), "month").volume);
  assert.equal(volumeOf(PORTFOLIO, "day"), 5000.25);
  assert.equal(volumeOf(null, "month"), null, "unread is no volume, never zero");
});

test("drawdown: from the high before each point, never from one after it", () => {
  assert.equal(drawdownOf([]), 0);
  assert.equal(drawdownOf([[1, -5], [2, -20], [3, 40], [4, 10]]), 30);
  assert.equal(drawdownOf([[1, 10], [2, 5], [3, 30]]), 5);
});

test("steps: a value is held until Hyperliquid's next moment — no slope between two points it never saw", () => {
  assert.deepEqual(stepsOf([[0, 0], [10, 100], [20, 100], [30, 50]]), [[0, 0], [10, 0], [10, 100], [20, 100], [30, 100], [30, 50]]);
  assert.deepEqual(stepsOf([[0, 5]]), [[0, 5]]);
  // A new account's all-time line: zero, then the first deposit — a step up, never a diagonal from $0.
  const steps = stepsOf([[0, 0], [86_400_000 * 30, 1250]]);
  assert.deepEqual(steps[1], [86_400_000 * 30, 0]);
});
