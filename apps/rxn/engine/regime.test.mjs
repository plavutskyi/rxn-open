import { test } from "node:test";
import assert from "node:assert/strict";

import { adxOf, dailyOf, dailyRangeShare, regimeDays, regimeOf, regimeOfDays, regimeProblem, regimeReader, REGIME } from "./regime.ts";

/**
 * The market's regime: trending up, trending down or sideways, read on whole UTC days built from the candles a
 * bot already has. A trend bot opens only the regime's way and nothing in a range; a grid arms only in a range.
 */

const H = 3_600_000;
const DAY = 24 * H;
const T0 = Date.UTC(2026, 5, 1);

/** Hourly candles along a daily path: each day's 24 candles drift from its open to its close, with a little wobble. */
function hourly(daily, wobble = 0.004) {
  const out = [];
  daily.forEach((close, d) => {
    const open = d ? daily[d - 1] : close;
    for (let h = 0; h < 24; h += 1) {
      const o = open + ((close - open) * h) / 24;
      const c = open + ((close - open) * (h + 1)) / 24;
      out.push({ t: T0 + d * DAY + h * H, o, h: Math.max(o, c) * (1 + wobble), l: Math.min(o, c) * (1 - wobble), c });
    }
  });
  return out;
}

const up = Array.from({ length: 90 }, (_, i) => 100 * 1.01 ** i);
const down = Array.from({ length: 90 }, (_, i) => 100 * 0.99 ** i);
const sideways = Array.from({ length: 90 }, (_, i) => 100 + 1.5 * Math.sin(i / 1.3));

test("whole UTC days only: a day still running is not a day yet", () => {
  const bars = hourly(up.slice(0, 3));
  const days = dailyOf(bars, H);
  assert.equal(days.length, 3);
  assert.equal(days[0].t, T0);
  assert.equal(days[1].o, bars[24].o);
  assert.equal(days[1].c, bars[47].c);
  assert.equal(days[1].h, Math.max(...bars.slice(24, 48).map((b) => b.h)));
  assert.equal(dailyOf(bars.slice(0, 60), H).length, 2, "the third day has 12 of its 24 candles: left out");
  assert.equal(dailyOf(bars.filter((_, i) => i % 4 === 0).map((b, i, all) => ({ ...b, c: bars[i * 4 + 3].c })), 4 * H).length, 3, "four-hour candles make the same days");
});

test("a steady rise is an uptrend, a steady fall a downtrend, a wave that goes nowhere a range", () => {
  const rule = { adx: 20, days: 50 };
  assert.equal(regimeOf(hourly(up), H, rule), "up");
  assert.equal(regimeOf(hourly(down), H, rule), "down");
  assert.equal(regimeOf(hourly(sideways), H, rule), "range");
  const adxUp = adxOf(dailyOf(hourly(up), H));
  const adxSide = adxOf(dailyOf(hourly(sideways), H));
  assert.ok(adxUp > 40 && adxSide < 20, `ADX ${adxUp.toFixed(1)} in the trend, ${adxSide.toFixed(1)} sideways`);
});

test("too little history says no regime — a bot waits as in a range — and the rule's bounds hold", () => {
  const rule = { adx: 20, days: 50 };
  assert.equal(regimeDays(rule), 51);
  assert.equal(regimeOfDays(dailyOf(hourly(up.slice(0, 50)), H), rule), null);
  assert.equal(regimeOfDays(dailyOf(hourly(up.slice(0, 51)), H), rule), "up");
  assert.equal(regimeDays({ adx: 20, days: 20 }), 2 * REGIME.period + 2, "the ADX's two smoothings, when the direction needs fewer days");
  assert.equal(regimeProblem(rule), null);
  assert.equal(regimeProblem({ adx: 50, days: 50 }), "ADX");
  assert.equal(regimeProblem({ adx: 20, days: 5 }), "DAYS");
  assert.equal(adxOf([]), null);
});

test("the reader builds the days once a day: the same answer all day, the next one when a day closes", () => {
  const bars = hourly([...down.slice(0, 60), ...up.slice(0, 30).map((v) => v * down[59] / 100)]);
  const reader = regimeReader(H, { adx: 20, days: 50 });
  const seen = [];
  for (let i = 1; i <= bars.length; i += 1) seen.push(reader.read(bars.slice(0, i)).regime);
  for (let i = 0; i < bars.length; i += 1) {
    const sameDay = i > 0 && Math.floor((bars[i].t + H) / DAY) === Math.floor((bars[i - 1].t + H) / DAY);
    if (sameDay) assert.equal(seen[i], seen[i - 1], `no change inside a day (${i})`);
    assert.equal(seen[i], regimeOf(bars.slice(0, i + 1), H, { adx: 20, days: 50 }), `the reader says what a fresh read says (${i})`);
  }
  assert.ok(seen.includes("down"));
  const share = dailyRangeShare(dailyOf(hourly(sideways), H));
  assert.ok(share > 0 && share < 0.1, `a day's range ${share}`);
});
