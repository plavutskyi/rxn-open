import assert from "node:assert/strict";
import test from "node:test";

import { FRESH_STATE, stepRule } from "./alerts.ts";
import {
  CAPACITY,
  DEFAULT_WATCHES,
  FUNDING,
  MARKS_KEEP_MS,
  QUIET_DEFAULT,
  SIGNAL_AT,
  URGENT,
  crossing,
  fundingCost,
  fundingSteps,
  hoursOf,
  monitorPace,
  moveOver,
  moveRules,
  quietFor,
  silentNow,
  stalledNow,
  withMark,
  zoneOf,
} from "./alerts-monitor.ts";

const T0 = Date.UTC(2026, 10, 6, 12, 0, 0);
const MIN = 60_000;

test("three watches on every open position, and what is urgent", () => {
  assert.deepEqual([...DEFAULT_WATCHES], ["liquidation", "funding", "guard"]);
  for (const kind of ["liquidation", "liquidated", "guard", "stalled"]) assert.ok(URGENT.has(kind), kind);
  for (const kind of ["funding", "price", "move", "event", "listing"]) assert.ok(!URGENT.has(kind), kind);
});

test("quiet at night in the person's zone: the urgent still sound", () => {
  const kyiv = quietFor("Europe/Kyiv");
  assert.deepEqual(kyiv, { from: QUIET_DEFAULT.from, to: QUIET_DEFAULT.to, zone: "Europe/Kyiv" });
  /* 22:30 UTC on 6.11 is 00:30 in Kyiv. */
  const night = Date.UTC(2026, 10, 6, 22, 30);
  const day = Date.UTC(2026, 10, 6, 12, 0);
  assert.equal(silentNow("funding", kyiv, night), true);
  assert.equal(silentNow("move", kyiv, night), true);
  assert.equal(silentNow("guard", kyiv, night), false);
  assert.equal(silentNow("liquidation", kyiv, night), false);
  assert.equal(silentNow("stalled", kyiv, night), false);
  assert.equal(silentNow("funding", kyiv, day), false);
  assert.equal(silentNow("funding", null, night), false, "quiet off");
  assert.equal(quietFor(null).zone, "UTC");
  assert.equal(quietFor("Mars/Olympus").zone, "UTC");
});

test("zones and hours as people write them", () => {
  assert.equal(zoneOf("America/New_York"), "America/New_York");
  assert.equal(zoneOf("UTC"), "UTC");
  assert.equal(zoneOf("Nowhere/Land"), null);
  assert.equal(zoneOf("<script>"), null);
  assert.equal(zoneOf(42), null);
  assert.deepEqual(hoursOf("23-7", "UTC"), { from: 1380, to: 420, zone: "UTC" });
  assert.deepEqual(hoursOf("22:30–06:15", "Europe/Kyiv"), { from: 1350, to: 375, zone: "Europe/Kyiv" });
  assert.deepEqual(hoursOf("0-24", "UTC"), null, "begins where it ends");
  assert.equal(hoursOf("25-7", "UTC"), null);
  assert.equal(hoursOf("23-7", "Nowhere/Land"), null);
  assert.equal(hoursOf("tonight", "UTC"), null);
});

test("funding against a position: once past the line, again only after it fell under the re-arm", () => {
  assert.equal(fundingCost("long", 0.0002), 0.0002);
  assert.equal(fundingCost("short", 0.0002), -0.0002);
  assert.deepEqual(crossing(true, 0.0001, 0.0001, 0.00005), { fire: true, armed: false });
  assert.deepEqual(crossing(false, 0.00007, 0.0001, 0.00005), { fire: false, armed: false });
  assert.deepEqual(crossing(false, 0.00004, 0.0001, 0.00005), { fire: false, armed: true });
  assert.deepEqual(crossing(true, null, 0.0001, 0.00005), { fire: false, armed: true });

  const long = [{ coin: "BTC", side: "long" }];
  let said = {};
  const step = (rate) => {
    const r = fundingSteps(long, () => rate, said);
    said = r.said;
    return r.tell.length;
  };
  /* 0.012 %/h against the long: said; still high or easing to 0.007 %: quiet; under 0.005 %: re-armed; back up: said. */
  assert.deepEqual([step(0.00012), step(0.00015), step(0.00007), step(null), step(0.00004), step(0.0001)], [1, 0, 0, 0, 0, 1]);
  /* Paid, not paying: a short on positive funding is never told. */
  assert.equal(fundingSteps([{ coin: "BTC", side: "short" }], () => 0.001, {}).tell.length, 0);
  /* The position turned: what was said for the long does not cover the short. */
  const turned = fundingSteps([{ coin: "BTC", side: "short" }], () => -0.0002, { BTC: "long" });
  assert.deepEqual(turned.tell, [{ coin: "BTC", side: "short", rate: -0.0002 }]);
  /* Closed: forgotten. */
  assert.deepEqual(fundingSteps([], () => 0.001, { BTC: "long" }).said, {});
  assert.equal(FUNDING.high, 0.0001);
});

test("marks: one a tick, the last hour and a bit; a move over minutes reads the window's far end", () => {
  let series = [];
  for (let i = 0; i <= 20; i++) series = withMark(series, T0 + i * MIN + (i % 3) * 2_000, 100 + i);
  assert.equal(series.length, 21);
  /* Not after the last, or not a price: not added. */
  assert.equal(withMark(series, T0, 1).length, 21);
  assert.equal(withMark(series, T0 + 30 * MIN, 0).length, 21);
  const now = T0 + 20 * MIN + 5_000;
  /* 15 min: from 105 to 120. */
  assert.ok(Math.abs(moveOver(series, 15, now) - 15 / 105) < 1e-12);
  assert.ok(Math.abs(moveOver(series, 1, now) - 1 / 119) < 1e-12);
  /* Not that far back. */
  assert.equal(moveOver(series, 30, now), null);
  /* The latest is stale. */
  assert.equal(moveOver(series, 5, now + 5 * MIN), null);
  /* A gap in the marks is not a window. */
  const gap = [[T0, 100], [T0 + 30 * MIN, 110]];
  assert.equal(moveOver(gap, 15, T0 + 30 * MIN), null);
  /* Kept no longer than the longest window and a bit. */
  let long = [];
  for (let i = 0; i <= 120; i++) long = withMark(long, T0 + i * MIN, 100);
  assert.ok(long[0][0] > T0 + 120 * MIN - MARKS_KEEP_MS);
  assert.ok(moveOver(long, 60, T0 + 120 * MIN) === 0);
});

test("a move watch is alerts rules, one a direction: a rise and the fall after it are two news", () => {
  const watch = { id: "mv01", coin: "ETH", size: 0.02, minutes: 15, way: "both", createdAt: T0 };
  const rules = moveRules(watch);
  assert.deepEqual(rules.map((r) => r.id), ["mv01u", "mv01d"]);
  assert.deepEqual(rules.map((r) => r.groups[0][0].value), [0.02, -0.02]);
  assert.equal(rules[0].cooldownSeconds, 900);
  assert.deepEqual(moveRules({ ...watch, way: "down" }).map((r) => r.id), ["mv01d"]);
  assert.deepEqual(moveRules({ ...watch, minutes: 90 }), []);
  assert.deepEqual(moveRules({ ...watch, id: "x" }), [], "an id the rules do not take");
  const states = new Map(rules.map((r) => [r.id, FRESH_STATE]));
  const fired = [];
  [0.001, 0.025, 0.03, -0.021, -0.022, 0.0, 0.021].forEach((move, i) => {
    const world = { now: T0 + i * 10 * MIN, market: () => null, book: () => null, account: () => null, happened: () => [], moved: () => move };
    for (const rule of rules) {
      const step = stepRule(rule, states.get(rule.id), world);
      states.set(rule.id, step.state);
      if (step.fire) fired.push(`${i}${rule.id.slice(-1)}`);
    }
  });
  /* Up 2.5 %: told. Still up: quiet. Down 2.1 %: told. Still down: quiet. Flat, then up again: told. */
  assert.deepEqual(fired, ["1u", "3d", "6u"]);
});

test("a bot that missed its step is stalled after its period, not before; one with no order left was stopped", () => {
  const older = T0 - 30 * MIN;
  assert.equal(stalledNow({ dueSince: T0, steppedAt: older }, T0 + 4 * MIN), false);
  assert.equal(stalledNow({ dueSince: T0, steppedAt: older }, T0 + 5 * MIN), true);
  assert.equal(stalledNow({ dueSince: T0, steppedAt: T0 + MIN }, T0 + 10 * MIN), false, "it stepped");
  assert.equal(stalledNow({ dueSince: T0, steppedAt: null }, T0 + 10 * MIN), false, "no order rests: stopped by its owner");
});

test("pace: about 250 accounts with positions a minute from one address; the operator is told at 150; past that, slower", () => {
  assert.equal(CAPACITY, 250);
  assert.equal(SIGNAL_AT, 150);
  assert.deepEqual(monitorPace(0), { everyMs: MIN, state: "ok" });
  assert.deepEqual(monitorPace(149), { everyMs: MIN, state: "ok" });
  assert.deepEqual(monitorPace(150), { everyMs: MIN, state: "signal" });
  assert.deepEqual(monitorPace(250), { everyMs: MIN, state: "signal" });
  assert.deepEqual(monitorPace(251), { everyMs: 2 * MIN, state: "slow" });
  assert.deepEqual(monitorPace(800), { everyMs: 5 * MIN, state: "slow" });
  assert.deepEqual(monitorPace(5_000), { everyMs: 5 * MIN, state: "slow" });
});
