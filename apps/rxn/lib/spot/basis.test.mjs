import { test } from "node:test";
import assert from "node:assert/strict";

import { basisHistory, basisOf, formatBasisPct, formatBps, median, mergeDay, nextSignal, rangeOf, referenceOf, SIGNAL, SIGNAL_OFF } from "./basis.ts";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("the basis is the perp minus its spot, in bps and percent of the spot; none without both prices", () => {
  const b = basisOf(77_440, 77_400);
  near(b.usd, 40);
  near(b.bps, (40 / 77_400) * 10_000);
  near(b.pct, b.bps / 100);
  near(basisOf(3_500, 3_507).bps, (-7 / 3_507) * 10_000);
  for (const [perp, spot] of [[null, 1], [1, null], [0, 1], [1, 0], [Number.NaN, 1], [1, Infinity], [undefined, 1]]) assert.equal(basisOf(perp, spot), null, `${perp} / ${spot}`);
});

test("the basis on screen: bps with a sign and a tenth, whole past a hundred; percent with three decimals under a tenth", () => {
  assert.equal(formatBps(4.26), "+4.3 bps");
  assert.equal(formatBps(-12.04), "−12.0 bps");
  assert.equal(formatBps(-153.4), "−153 bps");
  assert.equal(formatBps(0.04), "0.0 bps");
  assert.equal(formatBps(-0.04), "0.0 bps");
  assert.equal(formatBps(Number.NaN), "—");
  assert.equal(formatBasisPct(0.0426), "+0.043%");
  assert.equal(formatBasisPct(-1.204), "−1.20%");
  assert.equal(formatBasisPct(0.0001), "0.000%");
});

test("the history: the closes of the candles both markets have, matched by their open; one market's alone is left out", () => {
  const perp = [
    { t: 3, c: 103 },
    { t: 1, c: 101 },
    { t: 2, c: 102 },
    { t: 4, c: 104 },
    { t: 2, c: 999 },
  ];
  const spot = [
    { t: 1, c: 100 },
    { t: 2, c: 101 },
    { t: 4, c: 0 },
    { t: 5, c: 105 },
  ];
  const day = basisHistory(perp, spot);
  assert.deepEqual(day.map((p) => p.t), [1, 2], "a candle only one market has, or a broken one, never filled");
  near(day[0].bps, 100);
  near(day[1].bps, (1 / 101) * 10_000, 1e-9);
  assert.deepEqual(basisHistory([], spot), []);
  assert.deepEqual(basisHistory(perp, []), []);
});

test("the day kept up: only the newest candles read again — the same candle replaced, the oldest past a day let go", () => {
  const kept = [1, 2, 3].map((t) => ({ t, bps: t }));
  assert.deepEqual(mergeDay(kept, [{ t: 3, bps: 30 }, { t: 4, bps: 4 }], 3), [{ t: 2, bps: 2 }, { t: 3, bps: 30 }, { t: 4, bps: 4 }]);
  assert.deepEqual(mergeDay([], [{ t: 1, bps: 1 }]), [{ t: 1, bps: 1 }]);
  assert.equal(mergeDay(Array.from({ length: SIGNAL.bars + 5 }, (_, t) => ({ t, bps: 0 })), []).length, SIGNAL.bars);
});

test("where the basis usually stands: its median over the day; none with too little history", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.equal(median([]), null);
  const day = Array.from({ length: SIGNAL.minBars }, (_, i) => ({ t: i, bps: i % 2 ? 6 : 8 }));
  assert.equal(referenceOf(day), 7);
  assert.equal(referenceOf(day.slice(1)), null, "fewer candles than a median needs: no usual to leave");
  assert.equal(referenceOf([]), null);
  assert.deepEqual(rangeOf([{ t: 0, bps: 2 }], 5, 30, 15), { low: -10, high: 30 }, "the strip holds the day, the band, zero and now");
  assert.deepEqual(rangeOf([{ t: 0, bps: 2 }], null, 30, 15), { low: 0, high: 30 }, "no band without a usual");
});

test("the signal: on once the basis stays past the threshold from its median for the hold, off once back within the clearance", () => {
  const rules = { bps: 15, holdMs: 3_000, clearBps: 10, minBars: 24 };
  let s = nextSignal(SIGNAL_OFF, 16, 0, rules);
  assert.deepEqual(s, { on: false, outSince: 0 }, "out, not yet for long");
  s = nextSignal(s, -18, 2_000, rules);
  assert.equal(s.on, false);
  s = nextSignal(s, 17, 3_000, rules);
  assert.deepEqual(s, { on: true, outSince: 0 }, "out for the whole hold, on either side");
  s = nextSignal(s, 11, 4_000, rules);
  assert.equal(s.on, true, "between the clearance and the threshold it stays on: no blinking at the edge");
  s = nextSignal(s, 9, 5_000, rules);
  assert.deepEqual(s, SIGNAL_OFF, "back within the clearance");
  assert.deepEqual(nextSignal({ on: false, outSince: 0 }, 14, 9_000, rules), SIGNAL_OFF, "a dip back inside starts the hold again");
  assert.deepEqual(nextSignal({ on: true, outSince: 0 }, null, 9_000, rules), SIGNAL_OFF, "no basis, no signal");
  assert.equal(SIGNAL.bps > SIGNAL.clearBps, true, "the config keeps a clearance under the threshold");
});
