import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { trendSignal } from "./bots/trend.ts";
import { dailyOf, regimeDays, regimeOf, regimeOfDays, REGIME } from "./regime.ts";
import { adxOf, breakoutOf, closedBars, closeMean, crossOf, TREND_FRAME_MS, TREND_FRAMES, TREND_PERIOD, TREND_RULE, trendAll, trendBars, trendFrames, trendOf, wayOfSide } from "./trend.ts";
import { AGENTS, allRuns, hourly, MARKETS, PATHS } from "./fixtures/trend-rider.mjs";

/**
 * One trend for the whole product: the lights, the plan's checks and RXN's trend agents read the same numbers
 * the same way. The agents' actions on fixed candles are what they were before the reading moved here, to the size.
 */

const H = 3_600_000;
const T0 = Date.UTC(2026, 0, 1);

/** Candles closing along `closes`, one a frame, each a small range around its move. */
const bars = (closes, frame = H, t0 = T0) => closes.map((c, i) => {
  const o = i ? closes[i - 1] : c;
  return { t: t0 + i * frame, o, h: Math.max(o, c) * 1.001, l: Math.min(o, c) * 0.999, c };
});
/** Equal to the last bit or two: the paths are sines and powers, and platforms' Math may differ there by an ulp. */
function near(a, b, at) {
  if (typeof a === "number" && typeof b === "number") return assert.ok(Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)), `${at}: ${a} vs ${b}`);
  if (Array.isArray(a) && Array.isArray(b)) {
    assert.equal(a.length, b.length, `${at}: length`);
    return a.forEach((v, i) => near(v, b[i], `${at}[${i}]`));
  }
  assert.deepEqual(a, b, at);
}
const line = (n, from, step) => Array.from({ length: n }, (_, i) => from + step * i);

test("Trend Rider and Breakout Scout take exactly the actions they took before the trend moved into trend.ts", () => {
  const kept = JSON.parse(readFileSync(new URL("./fixtures/trend-rider-actions.json", import.meta.url), "utf8"));
  const now = allRuns();
  assert.deepEqual(Object.keys(now), Object.keys(kept.runs), "the same runs");
  let actions = 0;
  for (const [key, run] of Object.entries(now)) {
    near(run.actions, kept.runs[key].actions, `${key}: the same orders, fills, sizes and prices`);
    assert.deepEqual(run.regimes, kept.runs[key].regimes, `${key}: the same regime on every candle, the same entries held back`);
    actions += run.actions.length;
  }
  assert.ok(actions > 3_000, `${actions} actions compared`);
  // Every path that trends traded both ways somewhere; the range traded nothing.
  const enters = (key) => kept.runs[key].actions.filter((a) => a[1] === "market" && a[4] === "ENTER").map((a) => a[2]);
  for (const agent of Object.keys(AGENTS)) for (const m of MARKETS) {
    assert.ok(enters(`${agent}|${m.coin}|fall`).every((s) => s === "sell") && enters(`${agent}|${m.coin}|fall`).length > 0, `${agent} ${m.coin}: shorts the fall`);
    assert.ok(enters(`${agent}|${m.coin}|rise`).every((s) => s === "buy") && enters(`${agent}|${m.coin}|rise`).length > 0, `${agent} ${m.coin}: buys the rise`);
    assert.equal(enters(`${agent}|${m.coin}|range`).length, 0, `${agent} ${m.coin}: nothing in a range`);
  }
});

test("the regime the agents trade with is trend.ts on daily candles: flat there is a range here", () => {
  const rule = { adx: 20, days: 50 };
  for (const path of Object.keys(PATHS)) {
    const hours = hourly(PATHS[path].map((s) => s * 80_000), 7);
    const days = dailyOf(hours, H);
    for (let n = 30; n <= days.length; n += 7) {
      const read = trendOf(days.slice(0, n), { adx: rule.adx, closes: rule.days });
      const regime = regimeOfDays(days.slice(0, n), rule);
      assert.equal(regime, read === null ? null : read.way === "flat" ? "range" : read.way, `${path}, ${n} days`);
    }
  }
  assert.equal(regimeOf(hourly(PATHS.fall.map((s) => s * 80_000), 7), H, rule), "down");
  assert.equal(regimeOf(hourly(PATHS.range.map((s) => s * 80_000), 7), H, rule), "range");
  assert.equal(regimeDays(rule), trendBars({ adx: 20, closes: 50 }));
  assert.equal(REGIME.period, TREND_PERIOD);
  assert.deepEqual(TREND_RULE, { adx: rule.adx, closes: rule.days }, "the lights' rule is the agents' regime");
});

test("trend: up, down or flat — at the ADX's edge and the mean's, and no reading with one candle too few", () => {
  const need = trendBars(TREND_RULE);
  assert.equal(need, 51, "50 closes and one more; the ADX's 29 fit inside");
  assert.equal(trendBars({ adx: 20, closes: 20 }), 2 * TREND_PERIOD + 2, "the ADX's two smoothings, when the mean needs fewer");
  const up = bars(line(need, 100, 1));
  assert.equal(trendOf(up.slice(1)), null, "one candle short: no reading, never flat");
  const read = trendOf(up);
  assert.equal(read.way, "up");
  assert.ok(read.adx > 90, `a straight line trends hard: ${read.adx}`);
  assert.equal(read.close, up.at(-1).c);
  assert.equal(read.mean, closeMean(up, 50));
  assert.equal(read.at, up.at(-1).t);
  assert.equal(trendOf(bars(line(need, 200, -1))).way, "down");

  // The ADX edge: at the rule's ADX it trends, a hair under it it is flat.
  const adx = adxOf(up);
  assert.equal(trendOf(up, { adx, closes: 50 }).way, "up", "at the ADX: a trend");
  assert.equal(trendOf(up, { adx: adx + 1e-9, closes: 50 }).way, "flat", "under it: sideways");

  // The mean's edge: a last close exactly on the mean of its 50 is flat, whatever the ADX (101…149 add up to 49 × 125).
  const flat = trendOf(bars([...line(50, 100, 1), 125]), { adx: 0, closes: 50 });
  assert.equal(flat.close, flat.mean);
  assert.equal(flat.way, "flat");
  assert.equal(flat.streak, 0);
});

test("trend: the streak counts the candles in a row on the trend's side of their own mean", () => {
  const rise = line(60, 100, 1);
  // Three last closes under their means after a long rise: «down for the third candle».
  const turned = [...rise, 120, 115, 110];
  const read = trendOf(bars(turned), { adx: 0, closes: 50 });
  assert.equal(read.way, "down");
  assert.equal(read.streak, 3);
  const straight = trendOf(bars(line(80, 100, 1)), { adx: 0, closes: 50 });
  assert.equal(straight.streak, 80 - 50 + 1, "every candle with 50 closes behind it");
});

test("the three lights: closed candles only, an old read is no read, and all three must agree", () => {
  const now = T0 + 400 * H;
  const of = (frame, closes) => bars(closes, TREND_FRAME_MS[frame], now - closes.length * TREND_FRAME_MS[frame]);
  const falling = (n) => line(n, 200, -1);
  const board = trendFrames({ "1h": of("1h", falling(60)), "4h": of("4h", falling(60)), "1d": of("1d", falling(60)) }, now);
  for (const f of TREND_FRAMES) assert.equal(board[f].way, "down", f);
  assert.equal(trendAll(board), "down");

  // The candle still running is left out: its close is not a close yet.
  const running = [...of("1h", falling(60)), { t: now, o: 141, h: 400, l: 140, c: 400 }];
  assert.equal(closedBars(running, H, now).length, 60);
  assert.equal(trendFrames({ "1h": running }, now)["1h"].way, "down", "a spike in the running hour moves nothing");
  assert.equal(trendFrames({ "1h": running }, now + H)["1h"].close, 400, "once it closed, it counts");

  // Read too long ago: the newest closed candle is missing — no reading.
  const old = of("1h", falling(60));
  assert.equal(trendFrames({ "1h": old }, now + H - 1)["1h"].way, "down", "the newest closed hour is there");
  assert.equal(trendFrames({ "1h": old }, now + H)["1h"], null, "an hour later it is missing: not read");

  // No candles, or one frame different: no agreement.
  const mixed = trendFrames({ "1h": of("1h", line(60, 100, 1)), "4h": of("4h", falling(60)), "1d": of("1d", falling(60)) }, now);
  assert.equal(mixed["1h"].way, "up");
  assert.equal(trendAll(mixed), null);
  assert.equal(trendAll(trendFrames({ "4h": of("4h", falling(60)), "1d": of("1d", falling(60)) }, now)), null, "a frame not read is no agreement");
  assert.deepEqual([wayOfSide("long"), wayOfSide("short")], ["up", "down"]);
});

test("the cross and the breakout are the trend agents' own signal, candle for candle", () => {
  const flat = Array.from({ length: 21 }, (_, i) => ({ t: i * H, o: 100, h: 101, l: 99, c: 100 }));
  assert.equal(breakoutOf(flat, 20), null);
  assert.equal(breakoutOf([...flat, { t: 22 * H, o: 100, h: 103, l: 100, c: 102 }], 20), "up");
  assert.equal(breakoutOf([...flat, { t: 22 * H, o: 100, h: 100, l: 97, c: 98 }], 20), "down");
  assert.equal(breakoutOf([...flat, { t: 22 * H, o: 100, h: 101, l: 99, c: 101 }], 20), null, "at the high is not out of the range");
  assert.equal(breakoutOf(flat.slice(0, 21), 20), null, "n + 2 candles needed");

  const v = [...line(30, 130, -1), ...line(10, 101, 3)];
  let seen = null;
  for (let n = 23; n <= v.length; n += 1) {
    const way = crossOf(bars(v.slice(0, n)), 21);
    if (way) {
      seen = way;
      break;
    }
  }
  assert.equal(seen, "up", "the fast mean crossed over the slow after the turn");
  assert.equal(crossOf(bars(line(22, 100, 1)), 21), null, "slow + 2 candles needed");

  // The bot's signal is these two, mapped to its sides, on every candle of a path.
  const hours = hourly(PATHS.turn.map((s) => s * 3_000), 11);
  for (let n = 10; n < 600; n += 1) {
    const some = hours.slice(0, n);
    const b = breakoutOf(some, 20);
    const c = crossOf(some, 60);
    assert.equal(trendSignal({ mode: "breakout", lookback: 20 }, some), b === "up" ? "long" : b === "down" ? "short" : null);
    assert.equal(trendSignal({ mode: "cross", lookback: 60 }, some), c === "up" ? "long" : c === "down" ? "short" : null);
  }
});
