import { test } from "node:test";
import assert from "node:assert/strict";

import { at, chanceY, followDomain, invert, racerDomain, scale } from "./scale.ts";
import { HEAD_MAX_MS, HEAD_MIN_MS, MAX_HZ, POOL_SPRING, easeOutCubic, headMs, pulse, reducedDue, retarget, springSettled, springStep, tween, tweenAt, tweenDone } from "./motion.ts";
import { FIGURE_SPACE, MINUS, countdown, compactUsd, percent, priceDigits, signedUsd, tabularWidth, usd } from "./format.ts";
import { THIN_SPREAD, bandOf, cleanPoints, placeEnds, readingOf, spanOf } from "./river.ts";

// The predictions chart kit in RXN: the river of chances, its maths copied as it is —
// scales, easing, the thin-market rule — checked without a browser.

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test("scales: a value to its pixel and back, a Y axis running upwards, a flat domain in the middle", () => {
  const x = scale(0, 100, 10, 210);
  assert.equal(at(x, 0), 10);
  assert.equal(at(x, 50), 110);
  assert.equal(invert(x, 110), 50);
  const y = scale(0, 1, 300, 20);
  assert.equal(at(y, 1), 20, "the top of the range is the top of the chart");
  assert.equal(at(y, 0.25), 230);
  assert.equal(at(scale(5, 5, 0, 100), 99), 50);
  assert.equal(chanceY(0.5, 0, 200), 100);
  assert.equal(chanceY(1.4, 0, 200), 0, "the river's axis is fixed: a chance past 100 % is held at the top");
  assert.equal(chanceY(-1, 0, 200), 200);
});

test("the racer's frame holds every price and the target, with air, and never thinner than its floor", () => {
  const d = racerDomain([100, 101, 99.5], 100.2, 0.001, 0);
  assert.deepEqual(d, { lo: 99.5, hi: 101 });
  const far = racerDomain([120, 121], 100, 0.001, 0);
  assert.equal(far.lo, 100, "the price to beat stays on screen however far the price runs");
  // A quiet round: a cent on a $67k coin does not become a cliff.
  const quiet = racerDomain([67_000, 67_000.01], 67_000, 0.001, 0);
  near(quiet.hi - quiet.lo, 67, 1e-6);
  const aired = racerDomain([90, 110], 100, 0.001, 0.1);
  assert.deepEqual(aired, { lo: 88, hi: 112 });
  assert.equal(racerDomain([], null), null);
  assert.deepEqual(racerDomain([], 50, 0.01, 0), { lo: 49.75, hi: 50.25 }, "the target alone still frames the empty chart");
});

test("the frame follows a new one at the same speed at any frame rate", () => {
  const from = { lo: 0, hi: 10 };
  const to = { lo: 10, hi: 20 };
  assert.deepEqual(followDomain(null, to, 16), to, "a first frame lands at once");
  // Two half-steps make one whole step: frame-rate independent.
  const one = followDomain(from, to, 32, 140);
  const two = followDomain(followDomain(from, to, 16, 140), to, 16, 140);
  near(one.lo, two.lo, 1e-9);
  near(followDomain(from, to, 140, 140).lo, 10 * (1 - Math.exp(-1)));
  assert.deepEqual(followDomain(from, to, 10_000), to, "after a long pause it snaps");
});

test("the head eases to each tick within 120–180 ms and a burst never snaps it back", () => {
  assert.equal(headMs(), 150);
  assert.equal(headMs(40), HEAD_MIN_MS);
  assert.equal(headMs(900), HEAD_MAX_MS);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(2), 1);
  assert.ok(easeOutCubic(0.5) > 0.5, "fast out, soft landing");
  const t = tween(100, 110, 1_000);
  assert.equal(t.ms, 150);
  assert.equal(tweenAt(t, 1_000), 100);
  assert.equal(tweenAt(t, 1_150), 110);
  assert.equal(tweenAt(t, 5_000), 110);
  assert.ok(tweenAt(t, 1_075) > 105);
  assert.equal(tweenDone(t, 1_149), false);
  assert.equal(tweenDone(t, 1_150), true);
  // A new tick halfway: it starts from where the head is, not from the old target.
  const mid = tweenAt(t, 1_075);
  const r = retarget(t, 120, 1_075);
  assert.equal(r.from, mid);
  assert.equal(r.to, 120);
  assert.equal(retarget(null, 7, 0).from, 7, "a first tick is drawn where it is");
  // Monotone along the way: no wobble between two ticks.
  let last = -Infinity;
  for (let ms = 0; ms <= 150; ms += 5) {
    const v = tweenAt(t, 1_000 + ms);
    assert.ok(v >= last);
    last = v;
  }
});

test("the pool spring lands in about 250 ms with barely any overshoot, at 60 fps or 20", () => {
  for (const dt of [1000 / 60, 50]) {
    let s = { x: 0.5, v: 0 };
    let t = 0;
    let peak = 0.5;
    while (t < 250) {
      s = springStep(s, 0.7, dt, POOL_SPRING);
      t += dt;
      peak = Math.max(peak, s.x);
    }
    assert.ok(Math.abs(s.x - 0.7) < 0.01, `at ${dt.toFixed(1)} ms frames it is within a point after 250 ms (${s.x})`);
    assert.ok(peak - 0.7 < 0.01, "overshoot under a point");
    for (let i = 0; i < 60; i += 1) s = springStep(s, 0.7, dt);
    assert.ok(springSettled(s, 0.7));
  }
  assert.deepEqual(springStep({ x: 1, v: 0 }, 1, 16), { x: 1, v: 0 }, "a spring at rest stays at rest");
});

test("nothing pulses faster than 3 Hz, and reduced motion draws once a second", () => {
  assert.equal(MAX_HZ, 3);
  // A 10 Hz ask is held at 3 Hz: its period is a third of a second.
  near(pulse(0, 10), 0);
  near(pulse(1000 / 6, 10), 1, 1e-9);
  near(pulse(1000 / 3, 10), 0, 1e-9);
  assert.equal(pulse(123, 0), 0);
  assert.equal(reducedDue(0, null), true);
  assert.equal(reducedDue(999, 0), false);
  assert.equal(reducedDue(1000, 999), true);
  let draws = 0;
  let last = null;
  for (let now = 0; now < 5000; now += 16) {
    if (reducedDue(now, last)) {
      draws += 1;
      last = now;
    }
  }
  assert.equal(draws, 5);
});

test("numbers keep their slots: percent, countdown, prices, a true minus", () => {
  assert.equal(percent(0.62), `${FIGURE_SPACE}62%`);
  assert.equal(percent(0.07), `${FIGURE_SPACE}${FIGURE_SPACE}7%`);
  assert.equal(percent(1), "100%");
  assert.equal(percent(0.001), `${FIGURE_SPACE}${FIGURE_SPACE}1%`, "a side that can still win never reads 0 %");
  assert.equal(percent(0.998), `${FIGURE_SPACE}99%`, "nor 100 %");
  for (const p of [0, 0.05, 0.5, 0.999, 1]) assert.equal([...percent(p)].length, 4);
  assert.equal(countdown(247_000), "04:07");
  assert.equal(countdown(246_001), "04:07", "a countdown rounds up: 0:00 is the bell");
  assert.equal(countdown(-5), "00:00");
  assert.equal(countdown(3_847_000), "1:04:07");
  assert.equal(usd(67_420.5, "en"), "$67,420.50");
  assert.equal(usd(67_420.5, "uk"), "67 420,50 $");
  assert.equal(usd(0.004512, "en"), "$0.004512");
  assert.equal(priceDigits(0.5), 4);
  assert.equal(signedUsd(-3.1, "en", 2), `${MINUS}$3.10`);
  assert.equal(signedUsd(12.4, "en", 2), "+$12.40");
  assert.equal(signedUsd(0, "en", 2), "±$0.00");
  assert.equal(compactUsd(12_400, "en"), "$12.4K");
  assert.equal(compactUsd(840, "en"), "$840");
  assert.equal(compactUsd(1_250_000, "uk"), "1,3 млн $");
  // Two strings of the same shape have the same width, whatever the digits.
  const measure = (ch) => ({ ":": 3, "$": 7, ",": 2, ".": 2 })[ch] ?? 9;
  assert.equal(tabularWidth("01:11", 8, measure), tabularWidth("59:58", 8, measure));
  assert.equal(tabularWidth("$1,111.11", 8, measure), tabularWidth("$9,898.08", 8, measure));
});


test("the thin-market rule: a spread over the threshold reads «Thin market», never a percent", () => {
  assert.equal(THIN_SPREAD, 0.1);
  const pts = [{ t: 1, p: 0.4 }, { t: 2, p: 0.45 }];
  assert.deepEqual(readingOf({ id: "y", label: "Yes", points: pts, bid: 0.6, ask: 0.64 }), { kind: "chance", p: 0.62 });
  const thin = readingOf({ id: "y", label: "Yes", points: pts, bid: 0.3, ask: 0.55 });
  assert.equal(thin.kind, "thin");
  near(thin.spread, 0.25);
  assert.equal(readingOf({ id: "y", label: "Yes", points: pts, bid: 0.45, ask: 0.55 }).kind, "chance", "exactly at the threshold is still a market");
  assert.equal(readingOf({ id: "y", label: "Yes", points: pts, bid: 0.3, ask: 0.55 }, 0.3).kind, "chance", "the threshold is the caller's");
  assert.equal(readingOf({ id: "y", label: "Yes", points: pts, bid: 0.5 }).kind, "thin", "one side of the book only");
  assert.deepEqual(readingOf({ id: "y", label: "Yes", points: pts }), { kind: "chance", p: 0.45 }, "no book: the last trade");
  assert.deepEqual(readingOf({ id: "y", label: "Yes", points: [] }), { kind: "none" }, "nothing: nothing, never an estimate");
  assert.deepEqual(cleanPoints([{ t: 2, p: 0.5 }, { t: 1, p: 1.2 }, { t: 1, p: 0.3 }]), [{ t: 1, p: 0.3 }, { t: 2, p: 0.5 }]);
  assert.deepEqual(bandOf({ t: 1, p: 0.5, bid: 0.45, ask: 0.6 }), { lo: 0.45, hi: 0.6 });
  assert.deepEqual(bandOf({ t: 1, p: 0.5 }), { lo: 0.5, hi: 0.5 });
  assert.deepEqual(spanOf([{ id: "a", label: "A", points: [{ t: 5, p: 0.1 }] }, { id: "b", label: "B", points: [{ t: 9, p: 0.1 }] }]), { t0: 5, t1: 9 });
  assert.equal(spanOf([{ id: "a", label: "A", points: [{ t: 5, p: 0.1 }] }]), null);
});

test("an event's page frames its lines — air of five points, tens, never under 20 points tall", async () => {
  const { chanceFrame } = await import("./river.ts");
  const line = (ps) => ({ id: String(ps[0]), label: "x", points: ps.map((p, i) => ({ t: i, p })) });
  assert.deepEqual(chanceFrame([line([0.14, 0.22]), line([0.13, 0.17])]), { lo: 0, hi: 0.3 });
  assert.deepEqual(chanceFrame([line([0.62, 0.71])]), { lo: 0.5, hi: 0.8 });
  assert.deepEqual(chanceFrame([line([0.5, 0.5])]), { lo: 0.4, hi: 0.6 });
  assert.deepEqual(chanceFrame([line([0.01, 0.99])]), { lo: 0, hi: 1 });
  assert.deepEqual(chanceFrame([]), { lo: 0, hi: 1 }, "nothing drawn: the whole axis");
});

test("the readings at the ends stay inside the frame: a crowd at the foot never lifts the top one out of it", () => {
  /* A league winner: one line high, three packed at the bottom (the case that cut «Arsenal 73%» off at the top). */
  const placed = placeEnds([53, 214, 226, 231], 24, 226, 38);
  assert.ok(placed[0] >= 24, `top stays in: ${placed[0]}`);
  assert.ok(placed.at(-1) <= 226);
  for (let i = 1; i < placed.length; i += 1) assert.ok(placed[i] - placed[i - 1] >= 38 - 1e-9, `apart: ${placed}`);
  assert.equal(placed[0], 53, "the top one stands at its own line when there is room");
  /* More readings than the frame holds 38 apart: they share it evenly, still inside. */
  const tight = placeEnds([30, 40, 50, 60, 70, 80], 24, 126, 38);
  assert.deepEqual(tight.map((y) => Math.round(y * 10) / 10), [24, 44.4, 64.8, 85.2, 105.6, 126]);
  /* One reading, or none. */
  assert.deepEqual(placeEnds([5], 24, 126, 38), [24]);
  assert.deepEqual(placeEnds([], 24, 126, 38), []);
});
