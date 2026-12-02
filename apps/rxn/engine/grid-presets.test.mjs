// The premium grid: the ready grids centred on the price and as wide as the price moved, a test ranked against
// its worst drop, profit per grid after fees, a thin grid, and the least investment whose every order is Hyperliquid's $10.
import assert from "node:assert/strict";
import test from "node:test";

import { gridOrderUsd } from "./bot-board.ts";
import { GRID_PRESET_IDS, GRID_PRESETS, gridMinInvestment, gridPresets, gridStepRange, gridTestScore, gridThin, horizonMove, presetRange, PRESET_COVER, SCORE_FLOOR } from "./grid-presets.ts";

const H = 3_600_000;
const D = 24 * H;
const END = Date.UTC(2026, 10, 18);

/** `days` of hourly candles ending at END: a fall from `from` to `to` with a wobble of `wobble` on it. */
function candles(days, { from = 83_000, to = 64_000, wobble = 0.006 } = {}) {
  const n = days * 24;
  return Array.from({ length: n }, (_, i) => {
    const c = (from + ((to - from) * i) / (n - 1)) * (1 + wobble * Math.sin(i * 1.7) + wobble * 0.6 * Math.sin(i / 3));
    return { t: END - (n - i) * H, o: c, h: c * 1.002, l: c * 0.998, c };
  });
}

test("how far the price moves over a period: the deviation of its log returns times the root of its candles", () => {
  /* Alternating ±1 %: every return ±ln(1.01) around a mean of about nought. */
  const closes = Array.from({ length: 201 }, (_, i) => (i % 2 ? 101 : 100));
  const move = horizonMove(closes, 100);
  const one = Math.log(1.01);
  assert.ok(Math.abs(move - one * Math.sqrt(200 / 199) * 10) < 1e-3, `${move}`);
  assert.equal(horizonMove([100, 101], 10), null, "two closes are one return: no deviation");
  assert.equal(horizonMove([100, 0, 101, 102], 0), null);
  assert.equal(horizonMove(Array(10).fill(100), 24), 0, "a still market moves nothing");
});

test("a ready grid stands around the price — in its middle — even after a fall, and the same candles give the same grid", () => {
  const bars = candles(90);
  const price = bars.at(-1).c;
  const presets = gridPresets({ bars, step: H, price, makerRate: 0.00025 });
  for (const id of GRID_PRESET_IDS) {
    const p = presets[id];
    assert.ok(p, id);
    assert.equal(p.to, END, `${id} ends where the candles end`);
    assert.equal(p.from, END - GRID_PRESETS[id].days * D, `${id} starts its own period back`);
    assert.ok(p.lower < price && price < p.upper, `${id}: the price inside`);
    assert.ok(Math.abs((p.lower + p.upper) / 2 / price - 1) < 1e-12, `${id}: the price in the middle, not at the bottom of the fall`);
    assert.ok(p.lines >= 3 && p.lines <= 41);
    const step = (p.upper - p.lower) / (p.lines - 1) / p.lower;
    assert.ok(step >= GRID_PRESETS[id].minStep - 1e-9, `${id}: every step at least its least step`);
  }
  assert.deepEqual(gridPresets({ bars, step: H, price, makerRate: 0.00025 }), presets, "deterministic");
  /* Read from its own period alone: the closes since `from`. */
  const own = presetRange({ closes: bars.filter((b) => b.t >= presets.month.from).map((b) => b.c), price, makerRate: 0.00025, rules: GRID_PRESETS.month, steps: 30 * 24 });
  assert.deepEqual({ lower: presets.month.lower, upper: presets.month.upper, lines: presets.month.lines }, own);
});

test("wider the longer the period and the wilder the price; never narrower or wider than its bounds", () => {
  const bars = candles(90);
  const price = bars.at(-1).c;
  const p = gridPresets({ bars, step: H, price, makerRate: 0.00025 });
  const width = (g) => (g.upper - g.lower) / price;
  assert.ok(width(p.week) < width(p.month) && width(p.month) < width(p.quarter), `${width(p.week)} ${width(p.month)} ${width(p.quarter)}`);
  const wild = gridPresets({ bars: candles(90, { wobble: 0.012 }), step: H, price, makerRate: 0.00025 });
  assert.ok(width(wild.month) > width(p.month), "a wilder month, a wider range");
  const still = gridPresets({ bars: candles(90, { from: 64_000, to: 64_000, wobble: 0 }), step: H, price: 64_000, makerRate: 0.00025 });
  for (const id of GRID_PRESET_IDS) assert.ok(Math.abs((still[id].upper - still[id].lower) / 64_000 - GRID_PRESETS[id].minWidth) < 1e-9, `${id}: a still market, the least width`);
  const storm = gridPresets({ bars: candles(90, { wobble: 0.2 }), step: H, price, makerRate: 0.00025 });
  for (const id of GRID_PRESET_IDS) assert.ok(Math.abs(width(storm[id]) - GRID_PRESETS[id].maxWidth) < 1e-9, `${id}: a storm, the most width`);
  /* Dear fees: the step widens, so fewer lines. */
  assert.ok(gridPresets({ bars, step: H, price, makerRate: 0.003 }).week.lines < p.week.lines);
});

test("a young market: a period its candles do not cover has no ready grid — never a guess", () => {
  const bars = candles(20);
  const presets = gridPresets({ bars, step: H, price: bars.at(-1).c, makerRate: 0.00025 });
  assert.ok(presets.week);
  assert.equal(presets.month, null);
  assert.equal(presets.quarter, null);
  /* Just under the cover a period asks for: none; at it: one. */
  const need = Math.ceil(7 * 24 * PRESET_COVER);
  assert.equal(gridPresets({ bars: candles(7).slice(-(need - 1)), step: H, price: 64_000, makerRate: 0 }).week, null);
  assert.ok(gridPresets({ bars: candles(7).slice(-need), step: H, price: 64_000, makerRate: 0 }).week);
  assert.deepEqual(gridPresets({ bars: [], step: H, price: 1, makerRate: 0 }), { week: null, month: null, quarter: null });
  assert.equal(gridPresets({ bars, step: H, price: 0, makerRate: 0 }).week, null, "no price, no range");
});

test("a test ranked by its result over its worst drop: more for the same fall, a shallower fall for the same loss", () => {
  assert.ok(gridTestScore({ result: 0.05, drop: -0.02 }) > gridTestScore({ result: 0.05, drop: -0.1 }));
  assert.ok(gridTestScore({ result: 0.08, drop: -0.04 }) > gridTestScore({ result: 0.05, drop: -0.04 }));
  assert.ok(gridTestScore({ result: -0.05, drop: -0.03 }) > gridTestScore({ result: -0.05, drop: -0.06 }), "the same loss with a shallower fall ranks higher");
  assert.ok(gridTestScore({ result: -0.02, drop: -0.05 }) > gridTestScore({ result: -0.04, drop: -0.05 }), "a smaller loss for the same fall ranks higher");
  assert.ok(gridTestScore({ result: 0.001, drop: -0.3 }) > gridTestScore({ result: -0.001, drop: -0.001 }), "any gain above any loss");
  assert.equal(gridTestScore({ result: 0.004, drop: 0 }), 0.004 / SCORE_FLOOR, "a fall under the floor counts as the floor");
});

test("profit per grid after both fees: the lowest and the highest step; equal-$ lines thin at the top, equal-% alike", () => {
  /* 100 → 101 makes 1 and pays 0.025 % of 201: 0.94975 % of the buy. */
  const one = gridStepRange([100, 101], 0.00025);
  assert.ok(Math.abs(one.min - 0.0094975) < 1e-12 && one.min === one.max);
  const arithmetic = gridStepRange([100, 110, 120, 130], 0);
  assert.ok(Math.abs(arithmetic.max - 0.1) < 1e-12 && Math.abs(arithmetic.min - 10 / 120) < 1e-12, "the top step the thinnest");
  const geometric = gridStepRange([100, 110, 121, 133.1], 0);
  assert.ok(Math.abs(geometric.max - geometric.min) < 1e-12, "equal steps in percent");
  assert.equal(gridStepRange([100], 0.0002), null);
  assert.equal(gridStepRange([0, 1], 0.0002), null);
});

test("thin: a step that keeps less than twice its fees after them", () => {
  /* 0.1 % gross pays 0.05 %: keeps 0.05 % — under twice the fees. */
  assert.equal(gridThin([100, 100.1], 0.00025), true);
  /* 1 % gross keeps ≈ 0.95 %: well over. */
  assert.equal(gridThin([100, 101], 0.00025), false);
  /* Around the line: 0.15 % gross pays a hair over 0.05 %, keeps a hair under 0.1 % — thin; 0.16 % keeps ≈ 0.11 % — not. */
  assert.equal(gridThin([100, 100.15], 0.00025), true);
  assert.equal(gridThin([100, 100.16], 0.00025), false);
  assert.equal(gridThin([100], 0.00025), false, "no grid, nothing thin");
});

test("the minimum: the least investment whose every order is $10, as the investment is laid out into dollars an order", () => {
  const ladders = [
    [61_000, 61_250, 61_500, 61_750, 62_000, 62_250],
    [0.95, 0.97, 0.99, 1.01, 1.03],
    [21.4, 22.1, 22.8, 23.5, 24.2, 24.9, 25.6, 26.3],
  ];
  for (const lines of ladders)
    for (const side of ["long", "short"])
      for (const leverage of [1, 3, 10])
        for (const szDecimals of [0, 2, 5]) {
          const min = gridMinInvestment({ side, lines, leverage, szDecimals });
          assert.ok(min > 0);
          const at = gridOrderUsd({ side, lines, investmentUsd: min, leverage, szDecimals });
          assert.ok(at >= 10 - 1e-9, `${side} ${leverage}× sz${szDecimals} ${lines[0]}: ${min} → $${at} an order`);
          const under = gridOrderUsd({ side, lines, investmentUsd: min - 0.01, leverage, szDecimals });
          assert.ok(under < 10, `${side} ${leverage}× sz${szDecimals} ${lines[0]}: a cent under the minimum is under $10 (${under})`);
        }
  /* Leverage divides it; a short grid opens on the upper lines, so it asks a little more. */
  const lines = ladders[0];
  const one = gridMinInvestment({ side: "long", lines, leverage: 1, szDecimals: 5 });
  assert.ok(Math.abs(gridMinInvestment({ side: "long", lines, leverage: 5, szDecimals: 5 }) - one / 5) < 0.011);
  assert.ok(gridMinInvestment({ side: "short", lines, leverage: 1, szDecimals: 5 }) > one);
  assert.equal(gridMinInvestment({ side: "long", lines: [100], leverage: 1, szDecimals: 2 }), null);
});
