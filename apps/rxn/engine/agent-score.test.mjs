import { test } from "node:test";
import assert from "node:assert/strict";

import { ceilingAt, dailyReturns, drawdownOf, holdOf, scoreOf, sortinoScore, sortinoWith, SCORE, wholeDays } from "./agent-score.ts";

/**
 * An agent of RXN's is judged beside just holding the same coins, by its result for the risk it took, and
 * withdraws itself at its drawdown ceiling.
 */

const H = 3_600_000;
const DAY = 24 * H;
const T0 = Date.UTC(2026, 10, 13);

test("just holding: the budget split equally over the coins at the first open, one buying fee, marked at each close", () => {
  const bars = {
    BTC: [{ t: T0 - H, o: 1, h: 1, l: 1, c: 1 }, { t: T0, o: 100, h: 101, l: 99, c: 100 }, { t: T0 + H, o: 100, h: 111, l: 99, c: 110 }],
    ETH: [{ t: T0, o: 10, h: 10, l: 10, c: 10 }, { t: T0 + H, o: 10, h: 10, l: 8, c: 8 }],
  };
  const hold = holdOf({ bars, frameMs: H, from: T0, budgetUsd: 200, takerRate: 0.001, marks: [T0, T0 + H, T0 + 2 * H] });
  // $100 in BTC at 100 and $100 in ETH at 10, each less 0.1 %: then +10 % and −20 %.
  const btc = (100 * 0.999) / 100;
  const eth = (100 * 0.999) / 10;
  assert.ok(Math.abs(hold.curve[0][1] - (btc * 100 + eth * 10 - 200)) < 1e-9, "at the start: only the fee");
  assert.ok(Math.abs(hold.netUsd - (btc * 110 + eth * 8 - 200)) < 1e-9);
  assert.equal(hold.returnBps, Math.round((hold.netUsd / 200) * 10_000));
  assert.ok(hold.drawdownUsd > 0);
  assert.equal(holdOf({ bars: { BTC: bars.BTC.slice(0, 1) }, frameMs: H, from: T0, budgetUsd: 100, takerRate: 0, marks: [T0] }), null, "no candle after the start: nothing to hold");
});

test("the result for the risk: Sortino of daily results, its spread never under the floor, none under a week", () => {
  assert.equal(sortinoWith([]), null);
  assert.equal(sortinoWith([0.01, 0.01]), 0.01 / SCORE.downsideFloor, "no losing day: divided by the floor, never infinite");
  const smooth = sortinoWith([0.002, -0.001, 0.002, -0.001]);
  const wild = sortinoWith([0.02, -0.019, 0.02, -0.019]);
  assert.ok(smooth > wild, "the same mean with smaller losing days scores higher");
  const curve = (days, step) => [[T0, 0], ...Array.from({ length: days * 24 }, (_, i) => [T0 + (i + 1) * H, step * (i + 1)])];
  assert.equal(scoreOf(curve(6, 0.01), 100), null, "six days: no score yet");
  assert.ok(scoreOf(curve(7, 0.01), 100) > 0);
  const rets = dailyReturns(curve(3, 0.01), 100);
  assert.equal(rets.length, 3);
  for (const r of rets) assert.ok(Math.abs(r - 0.0024) < 1e-9, "each day's net over the budget");
  assert.equal(wholeDays(T0, T0 + 3 * DAY - 1), 2);
});

test("the drawdown ceiling: the first close that far under the high, the start counted as one; the deepest fall", () => {
  const curve = [[0, 0], [1, 5], [2, -2], [3, 4], [4, -6], [5, -7]];
  assert.equal(drawdownOf(curve), 12);
  assert.equal(ceilingAt(curve, 7), 2, "5 → −2: seven under its high");
  assert.equal(ceilingAt(curve, 11), 4);
  assert.equal(ceilingAt(curve, 13), -1);
  assert.equal(ceilingAt(curve, 0), -1, "no ceiling, none hit");
});

test("below zero the table's score never rewards a wider fall: −0.7 % with small losing days stands above −2.5 % with big ones", () => {
  // Daily results on the budget, 24 days each, like Range Keeper and Steady Stack in the preview of the Demo league.
  const curveOf = (days) => {
    const out = [[T0, 0]];
    let v = 0;
    days.forEach((r, i) => out.push([T0 + (i + 1) * DAY, (v += r * 100)]));
    return out;
  };
  const calm = curveOf(Array.from({ length: 24 }, (_, i) => (i % 2 ? -0.0012 : 0.0006)));
  const wild = curveOf(Array.from({ length: 24 }, (_, i) => (i % 2 ? -0.012 : 0.0099)));
  assert.ok(calm.at(-1)[1] > wild.at(-1)[1], "the calm one lost less");
  assert.ok(sortinoScore(wild, 100) > sortinoScore(calm, 100), "plain Sortino ranks the wild one higher — the flaw");
  assert.ok(scoreOf(calm, 100) > scoreOf(wild, 100), "the table's score does not");
  // At or above zero the two are the same Sortino.
  const up = curveOf(Array.from({ length: 10 }, (_, i) => (i % 3 ? 0.002 : -0.001)));
  assert.ok(Math.abs(scoreOf(up, 100) - sortinoScore(up, 100)) < 1e-12);
  assert.ok(scoreOf(up, 100) > 0 && scoreOf(calm, 100) < 0, "every gain above every loss");
});
