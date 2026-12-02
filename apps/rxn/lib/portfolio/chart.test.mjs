/** The account's chart — a scale of round figures, the line as steps, a pointer reading the value held. */

import { test } from "node:test";
import assert from "node:assert/strict";

import { pointAt, shapeOf, tickWord, ticksOf } from "./chart.ts";
import { examplePortfolio } from "./example.ts";

const BOX = { width: 640, height: 220, top: 10, bottom: 10, left: 0, right: 0 };

test("the scale: round steps covering the line, zero a tick whenever it is crossed", () => {
  assert.deepEqual(ticksOf(1_190, 1_262), [1_180, 1_200, 1_220, 1_240, 1_260, 1_280]);
  assert.deepEqual(ticksOf(-37.5, 12), [-40, -20, 0, 20]);
  assert.ok(ticksOf(-3.79, 0.4).includes(0));
  const flat = ticksOf(500, 500);
  assert.ok(flat[0] <= 500 && flat.at(-1) >= 500 && flat.length > 1, "a flat line still has a scale");
});

test("tick words: no cents once a step is a dollar, thousands and millions short, a PnL scale signed", () => {
  assert.equal(tickWord(1_200, [1_180, 1_200, 1_220]), "$1,200");
  assert.equal(tickWord(12_500, [10_000, 12_500, 15_000]), "$12.5K");
  assert.equal(tickWord(-20, [-40, -20, 0, 20], true), "−$20");
  assert.equal(tickWord(20, [-40, -20, 0, 20], true), "+$20");
  assert.equal(tickWord(0, [-40, -20, 0, 20], true), "$0");
  assert.equal(tickWord(2_000_000, [0, 1_000_000, 2_000_000]), "$2M");
  assert.equal(tickWord(0.5, [0, 0.5, 1]), "$0.5");
});

test("tick words never round off their line: every tick of a scale reads differently, zero reads $0", () => {
  const distinct = (lo, hi, sign = false) => {
    const ticks = ticksOf(lo, hi);
    const words = ticks.map((v) => tickWord(v, ticks, sign));
    assert.equal(new Set(words).size, words.length, `${lo}…${hi}: ${words.join(" | ")}`);
    return words;
  };
  assert.deepEqual(distinct(12_100, 13_300), ["$12.0K", "$12.5K", "$13.0K", "$13.5K"]);
  assert.deepEqual(tickWord(12_250, [12_000, 12_250, 12_500]), "$12.25K", "a quarter-thousand step keeps its two decimals");
  distinct(24_990, 25_070);
  distinct(10_000, 10_000);
  distinct(1_000_000, 1_000_000);
  distinct(-0.004, 0.003, true);
  const big = ticksOf(-2_000, 30_000);
  assert.equal(tickWord(0, big, true), "$0", "zero on a large scale is $0, not $0K");
  assert.equal(tickWord(-0, [-1, 0, 1], true), "$0");
});

test("steps, not slopes: a new account's line holds at $0 until its first deposit, then steps up — no diagonal from $0", () => {
  const day = 86_400_000;
  const shape = shapeOf([[0, 0], [30 * day, 1_250]], "value", BOX);
  // M x0 y(0) → L x1 y(0) → L x1 y(1250): flat, then straight up at the deposit's moment.
  const moves = shape.line.split(/[ML]/).filter(Boolean).map((p) => p.split(" ").map(Number));
  assert.equal(moves.length, 3);
  assert.equal(moves[0][1], moves[1][1], "held flat");
  assert.equal(moves[1][0], moves[2][0], "then a step, at one moment");
  assert.ok(shape.ticks.at(-1).value >= 1_250 && shape.ticks[0].value <= 0);
});

test("a PnL chart draws zero; a pointer reads the value held at its moment — the last of Hyperliquid's points before it", () => {
  const shape = shapeOf([[0, 0], [10, -30], [20, -50], [30, 25]], "pnl", BOX);
  assert.ok(shape.zero !== null && shape.zero > BOX.top && shape.zero < BOX.height - BOX.bottom, "zero inside: the loss below, the gain above");
  assert.equal(pointAt(shape, 0), 0);
  assert.equal(pointAt(shape, BOX.width * 0.5), 1, "halfway between the 2nd and 3rd moments: the 2nd's value, held");
  assert.equal(pointAt(shape, BOX.width * (20 / 30)), 2);
  assert.equal(pointAt(shape, BOX.width), 3);
  assert.equal(shapeOf([[0, 1]], "value", BOX), null, "one point is no line");
});

test("the example's 30 days: a losing stretch below zero and the climb above it, both on one chart", () => {
  const month = examplePortfolio(Date.parse("2026-11-11T12:00:00Z")).history.value.month;
  const shape = shapeOf(month.pnl, "pnl", BOX);
  assert.ok(month.pnl.some(([, v]) => v < 0) && month.pnl.some(([, v]) => v > 0));
  assert.ok(shape.points.some(([, y]) => y > shape.zero) && shape.points.some(([, y]) => y < shape.zero));
});
