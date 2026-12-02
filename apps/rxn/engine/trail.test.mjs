import { test } from "node:test";
import assert from "node:assert/strict";

import { validTick } from "./intent.ts";
import {
  TRAIL_CLEAR,
  TRAIL_MAX_PCT,
  TRAIL_MIN_PCT,
  TRAIL_MOVE_EVERY_MS,
  TRAIL_MOVE_SHARE,
  TRAIL_MOVE_WEIGHT,
  TRAIL_PLACE_WEIGHT,
  TRAIL_WEIGHT_PER_MINUTE,
  trailBest,
  trailNext,
  trailPlace,
  trailProblem,
  trailWeight,
} from "./trail.ts";

const T0 = 1_800_000_000_000;
/** A long of 0.5 ETH, its stop 2 % behind the best price; the address with plenty of requests. */
const LONG = { side: "long", held: 0.5, stopSize: 0.5, pct: 2, best: 2_000, mark: 2_000, mid: 2_000, stop: null, activation: null, lastMoveAt: null, sent: [], now: T0, szDecimals: 4, requestsLeft: 5_000 };
const step = (patch) => trailNext({ ...LONG, ...patch });

test("the distance: 0.3 % to 50 %, on both sides of each bound", () => {
  assert.equal(trailProblem(TRAIL_MIN_PCT), null);
  assert.equal(trailProblem(TRAIL_MIN_PCT - 0.01), "PCT");
  assert.equal(trailProblem(TRAIL_MAX_PCT), null);
  assert.equal(trailProblem(TRAIL_MAX_PCT + 0.01), "PCT");
  assert.equal(trailProblem(null), "PCT");
  assert.ok(TRAIL_MIN_PCT / 100 > TRAIL_CLEAR, "the narrowest distance still stands clear of the price");
  assert.deepEqual(step({ pct: TRAIL_MIN_PCT - 0.01 }), { kind: "stop", code: "PCT" });
  assert.equal(step({ pct: TRAIL_MIN_PCT }).kind, "place");
});

test("the best price only ever improves: up for a long, down for a short", () => {
  assert.equal(trailBest("long", 2_000, 2_010), 2_010);
  assert.equal(trailBest("long", 2_000, 1_990), 2_000);
  assert.equal(trailBest("short", 2_000, 1_990), 1_990);
  assert.equal(trailBest("short", 2_000, 2_010), 2_000);
  assert.equal(trailBest("long", null, 2_000), 2_000);
  assert.equal(trailBest("long", 2_000, null), 2_000);
  assert.equal(trailBest("long", null, null), null);
});

test("where the stop stands: the distance from the best price, on the grid away from the price", () => {
  assert.equal(trailPlace("long", 2_000, 2, 4), 1_960);
  assert.equal(trailPlace("short", 2_000, 2, 4), 2_040);
  /* 2,301.37 × 0.985 = 2,266.84945 → 2,266.8 (down) for a long; × 1.015 = 2,335.89055 → 2,335.9 (up) for a short. */
  assert.equal(trailPlace("long", 2_301.37, 1.5, 4), 2_266.8);
  assert.equal(trailPlace("short", 2_301.37, 1.5, 4), 2_335.9);
  for (const [best, sz] of [
    [2_301.37, 4],
    [0.123456, 0],
    [101_234.5, 5],
    [17.333, 2],
  ]) {
    for (const pct of [0.3, 1, 7.5, 50]) {
      const down = trailPlace("long", best, pct, sz);
      const up = trailPlace("short", best, pct, sz);
      assert.ok(down <= best * (1 - pct / 100) + 1e-9 && up >= best * (1 + pct / 100) - 1e-9, `${best} ${pct}: ${down} ${up}`);
      assert.ok(validTick(String(down), sz) && validTick(String(up), sz));
    }
  }
  assert.equal(trailPlace("long", null, 2, 4), null);
  assert.equal(trailPlace("long", 2_000, 0, 4), null);
});

test("the first stop goes at once; a short's above the price", () => {
  assert.deepEqual(step({}), { kind: "place", trigger: 1_960 });
  assert.deepEqual(step({ side: "short" }), { kind: "place", trigger: 2_040 });
});

test("no position, no stop: the run is done", () => {
  assert.deepEqual(step({ side: null }), { kind: "done", code: "FLAT" });
  assert.deepEqual(step({ held: 0 }), { kind: "done", code: "FLAT" });
});

test("a move only once the stop gains a tenth of the distance — on both sides of it — and never loosened", () => {
  /* 2 % at the stop of 1,960 is 39.2: a move from it needs at least 3.92. */
  const least = 1_960 * 0.02 * TRAIL_MOVE_SHARE;
  assert.ok(Math.abs(least - 3.92) < 1e-9);
  /* Best 2,004.08 → 1,963.9 on the grid (a gain of 3.9): too small. Best 2,004.09 → 1,964 (a gain of 4). */
  assert.deepEqual(step({ stop: 1_960, best: 2_004.08, mark: 2_004, mid: 2_004 }), { kind: "wait", why: "SMALL" });
  assert.deepEqual(step({ stop: 1_960, best: 2_004.09, mark: 2_004, mid: 2_004 }), { kind: "move", trigger: 1_964, from: 1_960 });
  /* The price fell: the place now is lower than the stop — never moved down. */
  assert.deepEqual(step({ stop: 1_960, best: 1_990, mark: 1_985, mid: 1_985 }), { kind: "wait", why: "SMALL" });
  /* A short moves down only: from 2,040 at least 4.08 — 2,035.9 is 4.1 down, 2,036 only 4. */
  assert.deepEqual(step({ side: "short", stop: 2_040, best: 1_995.9, mark: 1_996, mid: 1_996 }), { kind: "move", trigger: 2_035.9, from: 2_040 });
  assert.deepEqual(step({ side: "short", stop: 2_040, best: 1_996, mark: 1_996, mid: 1_996 }), { kind: "wait", why: "SMALL" });
});

test("never nearer to the price than its room: the nearest place clear of the price instead, never a silent wait", () => {
  /* The best 2,100 → the place 2,058; the price came back to 2,062: 2,062 × 0.998 = 2,057.876 — the stop would sit inside.
     It goes to the nearest place clear of the price, on the grid below it: 2,057.8. */
  assert.deepEqual(step({ stop: 1_960, best: 2_100, mark: 2_062, mid: 2_062 }), { kind: "move", trigger: 2_057.8, from: 1_960 });
  /* At 2,063 the room is 2,058.874: the stop at 2,058 stands clear. */
  assert.deepEqual(step({ stop: 1_960, best: 2_100, mark: 2_063, mid: 2_063 }), { kind: "move", trigger: 2_058, from: 1_960 });
  /* The nearer of the mark and the middle counts. */
  assert.deepEqual(step({ stop: 1_960, best: 2_100, mark: 2_063, mid: 2_062 }), { kind: "move", trigger: 2_057.8, from: 1_960 });
  /* Clear of the price, the stop would gain too little: it waits, and says why — the price, not the distance. */
  assert.deepEqual(step({ stop: 2_055, best: 2_100, mark: 2_062, mid: 2_062 }), { kind: "wait", why: "NEAR" });
  /* A short's first stop: the place 2,040 from 2,000; the price back up at 2,036 — 2,036 × 1.002 = 2,040.072 is past it,
     so the first stop goes just clear above the price: 2,040.1. */
  assert.deepEqual(step({ side: "short", stop: null, best: 2_000, mark: 2_036, mid: 2_036 }), { kind: "place", trigger: 2_040.1 });
  assert.deepEqual(step({ side: "short", stop: null, best: 2_000, mark: 2_035.9, mid: 2_035.9 }), { kind: "place", trigger: 2_040 });
  /* A long's first stop with the price come back near its best: never above the room below the price. */
  assert.deepEqual(step({ stop: null, best: 2_000, pct: 0.3, mark: 1_997, mid: 1_997 }), { kind: "place", trigger: 1_993 });
});

test("the pace of moves: once in five seconds, on both sides of it", () => {
  const moving = { stop: 1_960, best: 2_100, mark: 2_100, mid: 2_100 };
  assert.deepEqual(step({ ...moving, lastMoveAt: T0 - TRAIL_MOVE_EVERY_MS + 1 }), { kind: "wait", why: "PACE" });
  assert.equal(step({ ...moving, lastMoveAt: T0 - TRAIL_MOVE_EVERY_MS }).kind, "move");
});

test("the minute's weight: six moves a minute, on both sides of it", () => {
  const moving = { stop: 1_960, best: 2_100, mark: 2_100, mid: 2_100 };
  const sent = (n, at = T0 - 30_000) => Array.from({ length: n }, () => at);
  assert.equal(trailWeight(sent(10), T0), 10);
  assert.equal(trailWeight(sent(10, T0 - 60_000), T0), 0, "older than a minute");
  assert.equal(step({ ...moving, sent: sent(TRAIL_WEIGHT_PER_MINUTE - TRAIL_MOVE_WEIGHT) }).kind, "move");
  assert.deepEqual(step({ ...moving, sent: sent(TRAIL_WEIGHT_PER_MINUTE - TRAIL_MOVE_WEIGHT + 1) }), { kind: "wait", why: "WEIGHT" });
  /* The first stop is one order: it fits where a move does not. */
  assert.equal(step({ sent: sent(TRAIL_WEIGHT_PER_MINUTE - TRAIL_PLACE_WEIGHT) }).kind, "place");
});

test("the address's requests above the reserve: on both sides of what a move costs", () => {
  const moving = { stop: 1_960, best: 2_100, mark: 2_100, mid: 2_100 };
  assert.equal(step({ ...moving, requestsLeft: TRAIL_MOVE_WEIGHT }).kind, "move");
  assert.deepEqual(step({ ...moving, requestsLeft: TRAIL_MOVE_WEIGHT - 1 }), { kind: "stop", code: "BUDGET" });
  assert.equal(step({ requestsLeft: TRAIL_PLACE_WEIGHT }).kind, "place");
  assert.deepEqual(step({ requestsLeft: 0 }), { kind: "stop", code: "BUDGET" });
  assert.deepEqual(step({ ...moving, requestsLeft: null }), { kind: "wait", why: "BUDGET_UNREAD" });
});

test("from an activation price: no stop until the best price reaches it", () => {
  assert.deepEqual(step({ activation: 2_050, best: 2_049.9 }), { kind: "wait", why: "ACTIVATION" });
  assert.deepEqual(step({ activation: 2_050, best: 2_050, mark: 2_050, mid: 2_050 }), { kind: "place", trigger: 2_009 });
  assert.deepEqual(step({ side: "short", activation: 1_950, best: 1_950.1 }), { kind: "wait", why: "ACTIVATION" });
  assert.equal(step({ side: "short", activation: 1_950, best: 1_950, mark: 1_950, mid: 1_950 }).kind, "place");
});

test("a stop that no longer covers the position is placed again at its size — never loosened by it", () => {
  /* The position grew from 0.5 to 0.8: the same place, the new size. */
  assert.deepEqual(step({ stop: 1_960, stopSize: 0.5, held: 0.8 }), { kind: "move", trigger: 1_960, from: 1_960 });
  /* A lot apart is another size; a float's hair is the same. */
  assert.equal(step({ stop: 1_960, stopSize: 0.5, held: 0.5001 }).kind, "move");
  assert.deepEqual(step({ stop: 1_960, stopSize: 0.5, held: 0.5000000001 }), { kind: "wait", why: "SMALL" });
  /* With a better place at hand it moves there. */
  assert.deepEqual(step({ stop: 1_960, stopSize: 0.5, held: 0.3, best: 2_050, mark: 2_050, mid: 2_050 }), { kind: "move", trigger: 2_009, from: 1_960 });
  /* The price fell: the resize keeps the stop where it stands. */
  assert.deepEqual(step({ stop: 1_960, stopSize: 0.5, held: 0.3, best: 2_000, mark: 1_970, mid: 1_970 }), { kind: "move", trigger: 1_960, from: 1_960 });
});

test("no price: it waits", () => {
  assert.deepEqual(step({ mark: null, mid: null }), { kind: "wait", why: "NO_PRICE" });
  assert.deepEqual(step({ best: null }), { kind: "wait", why: "NO_PRICE" });
});
