import { test } from "node:test";
import assert from "node:assert/strict";

import { MIN_ORDER_USD } from "./market.ts";
import { validLot, validTick } from "./intent.ts";
import {
  runLoss,
  SLICE_BAND_MAX_BPS,
  SLICE_BAND_MIN_BPS,
  SLICE_CATCH_UP,
  SLICE_DURATION_MAX_MS,
  SLICE_DURATION_MIN_MS,
  SLICE_PARTS_MAX,
  SLICE_PARTS_MIN,
  SLICE_STEP_MAX_MS,
  SLICE_STEP_MIN_MS,
  sliceCount,
  sliceDue,
  sliceFilled,
  sliceLimit,
  sliceNext,
  slicePlan,
  sliceProgress,
  sliceSize,
} from "./slices.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const T0 = 1_800_000_000_000;
/** Ten children of 0.01 BTC each over five minutes, one every 30 s, within 0.3 % of a $100,000 middle. */
const BASE = { side: "long", total: 0.1, durationMs: 300_000, stepMs: 30_000, bandBps: 30, mid: 100_000, szDecimals: 5, startAt: T0 };

test("five minutes in steps of 30 s are ten children: the first at once, each the same lots, the last what the lots left", () => {
  const plan = slicePlan(BASE);
  assert.equal(plan.problem, null);
  assert.equal(plan.children.length, 10);
  assert.deepEqual(
    plan.children.map((c) => c.at - T0),
    [0, 30_000, 60_000, 90_000, 120_000, 150_000, 180_000, 210_000, 240_000, 270_000],
  );
  assert.ok(plan.children.every((c) => c.size === 0.01));
  assert.equal(plan.lastAt, T0 + 270_000);
  close(plan.children.reduce((sum, c) => sum + c.size, 0), 0.1);

  /* 0.10007 BTC over three children: 3335 lots each, the last 3337 — and nothing past the lot. */
  const odd = slicePlan({ ...BASE, total: 0.100075, durationMs: 90_000 });
  assert.equal(odd.problem, null);
  assert.equal(odd.total, 0.10007);
  close(odd.dust, 0.000005);
  assert.deepEqual(
    odd.children.map((c) => c.size),
    [0.03335, 0.03335, 0.03337],
  );
});

test("sliceCount: whole steps only", () => {
  assert.equal(sliceCount(300_000, 30_000), 10);
  assert.equal(sliceCount(299_999, 30_000), 9);
  assert.equal(sliceCount(300_000, 0), 0);
  assert.equal(sliceCount(Number.NaN, 30_000), 0);
});

test("each bound of the plan, on both sides of it", () => {
  const problem = (patch) => slicePlan({ ...BASE, ...patch }).problem;
  /* The duration: a minute to a day. A step of 10 s keeps a minute at six children. */
  assert.equal(problem({ durationMs: SLICE_DURATION_MIN_MS, stepMs: 10_000 }), null);
  assert.equal(problem({ durationMs: SLICE_DURATION_MIN_MS - 1, stepMs: 10_000 }), "DURATION");
  assert.equal(problem({ durationMs: SLICE_DURATION_MAX_MS, stepMs: 3_600_000, total: 1 }), null);
  assert.equal(problem({ durationMs: SLICE_DURATION_MAX_MS + 1, stepMs: 3_600_000, total: 1 }), "DURATION");
  /* The step: 10 s to an hour. */
  assert.equal(problem({ stepMs: SLICE_STEP_MIN_MS }), null);
  assert.equal(problem({ stepMs: SLICE_STEP_MIN_MS - 1 }), "STEP");
  assert.equal(problem({ durationMs: 2 * SLICE_STEP_MAX_MS, stepMs: SLICE_STEP_MAX_MS }), null);
  assert.equal(problem({ durationMs: 2 * SLICE_STEP_MAX_MS + 2, stepMs: SLICE_STEP_MAX_MS + 1 }), "STEP");
  /* The children: two to 240. */
  assert.equal(problem({ durationMs: 60_000, stepMs: 30_000 }), null, "two children");
  assert.equal(problem({ durationMs: 60_000, stepMs: 30_001 }), "PARTS", "one child is no TWAP");
  assert.equal(SLICE_PARTS_MIN, 2);
  assert.equal(problem({ durationMs: SLICE_PARTS_MAX * 10_000, stepMs: 10_000, total: 1 }), null);
  assert.equal(problem({ durationMs: (SLICE_PARTS_MAX + 1) * 10_000, stepMs: 10_000, total: 1 }), "PARTS");
  /* The band: 1 bp to 3 %. */
  assert.equal(problem({ bandBps: SLICE_BAND_MIN_BPS }), null);
  assert.equal(problem({ bandBps: SLICE_BAND_MIN_BPS - 0.01 }), "BAND");
  assert.equal(problem({ bandBps: SLICE_BAND_MAX_BPS }), null);
  assert.equal(problem({ bandBps: SLICE_BAND_MAX_BPS + 0.01 }), "BAND");
  /* The loss limit: none, or above zero. */
  assert.equal(problem({ maxLossUsd: null }), null);
  assert.equal(problem({ maxLossUsd: 0.01 }), null);
  assert.equal(problem({ maxLossUsd: 0 }), "LOSS");
  assert.equal(problem({ maxLossUsd: -5 }), "LOSS");
  /* The size and the price. */
  assert.equal(problem({ total: 0 }), "NO_AMOUNT");
  assert.equal(problem({ total: 0.000009 }), "NO_AMOUNT", "under a lot");
  assert.equal(problem({ mid: null }), "NO_PRICE");
  assert.equal(problem({ mid: 0 }), "NO_PRICE");
});

test("each child is worth $10 at least — on both sides of it — but where the run only reduces", () => {
  /* $10.00 a child: 0.0001 BTC at $100,000. */
  assert.equal(slicePlan({ ...BASE, total: 0.001 }).problem, null);
  assert.equal(slicePlan({ ...BASE, total: 0.001 }).each * 100_000, MIN_ORDER_USD);
  /* A lot less: 9 lots a child — $9. */
  assert.equal(slicePlan({ ...BASE, total: 0.00099 }).problem, "BELOW_MINIMUM");
  /* More children than lots. */
  assert.equal(slicePlan({ ...BASE, total: 0.00009, reduceOnly: true }).problem, "BELOW_MINIMUM");
  /* Reduce-only: a child of $9 closes a part of a position — Hyperliquid takes it. */
  const closing = slicePlan({ ...BASE, total: 0.00099, reduceOnly: true });
  assert.equal(closing.problem, null);
  assert.equal(closing.maxLossUsd, null, "a run that only reduces has no loss limit");
  assert.equal(slicePlan({ ...BASE, reduceOnly: true, maxLossUsd: 0 }).problem, null, "a loss limit there is not asked about");
});

test("the price limit is the band from the middle, on the price grid towards the middle — never past the band", () => {
  /* 30 bps over $100,000 is $100,300 exactly; under, $99,700. */
  assert.equal(sliceLimit("long", 100_000, 30, 5), 100_300);
  assert.equal(sliceLimit("short", 100_000, 30, 5), 99_700);
  /* ETH at 2,301.37, 1 bp: 2,301.60013… → 2,301.6 for a buy (down); 2,301.13986… → 2,301.2 for a sell (up). */
  assert.equal(sliceLimit("long", 2_301.37, 1, 4), 2_301.6);
  assert.equal(sliceLimit("short", 2_301.37, 1, 4), 2_301.2);
  for (const [mid, sz] of [
    [2_301.37, 4],
    [0.123456, 0],
    [17.3333, 2],
    [99.9995, 2],
    [100_000.5, 5],
  ]) {
    for (const bps of [1, 7, 30, 300]) {
      const buy = sliceLimit("long", mid, bps, sz);
      const sell = sliceLimit("short", mid, bps, sz);
      assert.ok(buy <= mid * (1 + bps / 10_000) + 1e-9, `buy ${buy} within ${bps} bps of ${mid}`);
      assert.ok(sell >= mid * (1 - bps / 10_000) - 1e-9, `sell ${sell} within ${bps} bps of ${mid}`);
      assert.ok(validTick(String(buy), sz) && validTick(String(sell), sz), `on Hyperliquid's grid: ${buy}, ${sell}`);
    }
  }
  assert.equal(sliceLimit("long", null, 30, 5), null);
  assert.equal(sliceLimit("long", 100, 0, 5), null);
});

test("what a child did not fill is carried to the next ones, at most three children's worth; the last takes what is left", () => {
  const plan = slicePlan(BASE);
  assert.equal(sliceSize(plan, 0, 0), 0.01);
  assert.equal(sliceSize(plan, 0.03, 3), 0.01, "on time");
  /* Three children missed: 0.1 over the seven left is 0.01428… */
  assert.equal(sliceSize(plan, 0, 3), 0.01428);
  /* Far behind: never past three children's worth at once. */
  assert.equal(sliceSize(plan, 0, 8), 0.01 * SLICE_CATCH_UP);
  /* The last takes what is left, but never past three children's worth either: the rest is said, never sent at once. */
  assert.equal(sliceSize(plan, 0.08, 9), 0.02);
  assert.equal(sliceSize(plan, 0.02, 9), 0.01 * SLICE_CATCH_UP);
  /* Two children whose time passed together: their share of what is left, as one child. */
  assert.equal(sliceSize(plan, 0.01, 1, 2), 0.02);
  assert.equal(sliceSize(plan, 0.01, 1, 5), 0.01 * SLICE_CATCH_UP, "five at once: still three children's worth");
  assert.equal(sliceSize(plan, 0.1, 5), 0, "filled");
  assert.equal(sliceSize(plan, 0.0999999, 5), 0, "less than a lot left");
});

test("a run step by step: waits for its time, sends each child within its band, ends filled", () => {
  const plan = slicePlan(BASE);
  const now = (patch) => sliceNext({ plan, filled: 0, made: 0, averagePrice: null, feesUsd: 0, mid: 100_000, now: T0, ...patch });
  assert.deepEqual(now({}), { kind: "send", index: 0, covers: 1, size: "0.01", limit: "100300" });
  assert.deepEqual(now({ made: 1, filled: 0.01, now: T0 + 29_999 }), { kind: "wait" }, "a millisecond before its time");
  assert.deepEqual(now({ made: 1, filled: 0.01, now: T0 + 30_000 }), { kind: "send", index: 1, covers: 1, size: "0.01", limit: "100300" }, "on its time");
  assert.deepEqual(now({ made: 1, filled: 0.01, now: T0 + 30_000, mid: 101_000 }), { kind: "send", index: 1, covers: 1, size: "0.01", limit: "101303" }, "the limit follows the middle when it goes");
  assert.deepEqual(now({ made: 1, filled: 0.01, now: T0 + 30_000, mid: null }), { kind: "hold" }, "due, but no price");
  assert.deepEqual(now({ made: 10, filled: 0.1, now: T0 + 300_000 }), { kind: "done", code: "FILLED" });
  assert.deepEqual(now({ made: 4, filled: 0.1 }), { kind: "done", code: "FILLED" }, "filled early by catching up");
  const end = now({ made: 10, filled: 0.07, now: T0 + 300_000 });
  assert.equal(end.kind, "end");
  assert.equal(end.code, "PART");
  close(end.left, 0.03);
  const sell = slicePlan({ ...BASE, side: "short" });
  assert.deepEqual(sliceNext({ plan: sell, filled: 0, made: 0, averagePrice: null, feesUsd: 0, mid: 100_000, now: T0 }), { kind: "send", index: 0, covers: 1, size: "0.01", limit: "99700" });
});

test("a child under $10 is passed over and caught up by the next; under $10 at the last, the rest is said", () => {
  /* $10 a child at $100,000; the middle falls to $99,999: a child of 0.0001 is $9.9999. */
  const plan = slicePlan({ ...BASE, total: 0.001 });
  assert.equal(plan.problem, null);
  const step = (patch) => sliceNext({ plan, filled: 0, made: 0, averagePrice: null, feesUsd: 0, mid: 99_999, now: T0 + (patch.made ?? 0) * 30_000, ...patch });
  assert.deepEqual(step({ made: 3, filled: 0.0003 }), { kind: "skip", index: 3 });
  assert.deepEqual(step({ made: 3, filled: 0.0003, mid: 100_000 }).kind, "send", "at $10.00 it goes");
  /* Passed over, the next ones carry it: 70 lots over the six left is 11 lots a child, $11. */
  assert.deepEqual(step({ made: 4, filled: 0.0003 }), { kind: "send", index: 4, covers: 1, size: "0.00011", limit: "100298" });
  const short = step({ made: 9, filled: 0.0009 });
  assert.equal(short.kind, "end");
  assert.equal(short.code, "SHORT");
  close(short.left, 0.0001);
  /* Reduce-only: under $10 goes all the same. */
  const closing = slicePlan({ ...BASE, total: 0.001, reduceOnly: true });
  assert.equal(sliceNext({ plan: closing, filled: 0.0009, made: 9, averagePrice: 100_000, feesUsd: 0, mid: 99_999, now: T0 + 300_000 }).kind, "send");
});

test("the loss limit, on both sides of it: the run stops once what it filled is worth that much less, fees in", () => {
  const plan = slicePlan({ ...BASE, maxLossUsd: 50 });
  /* 0.05 BTC bought at $100,000 average, $2.25 of fees. At $99,000 the loss is $50 + $2.25. */
  const at = (mid, filled = 0.05, fees = 2.25) => sliceNext({ plan, filled, made: 5, averagePrice: 100_000, feesUsd: fees, mid, now: T0 + 150_000 });
  /* $47.75 down at the middle, $2.25 fees: exactly $50. */
  const stop = at(99_045);
  assert.equal(stop.kind, "stop");
  assert.equal(stop.code, "LOSS");
  close(stop.loss, 50);
  assert.equal(at(99_045.02).kind, "send", "a cent under the limit goes on");
  assert.equal(at(99_000).kind, "stop");
  assert.equal(at(101_000).kind, "send", "ahead: no loss at all");
  assert.equal(at(50_000, 0).kind, "send", "nothing filled yet: nothing lost");
  /* A short loses when the price rises. */
  const short = slicePlan({ ...BASE, side: "short", maxLossUsd: 50 });
  assert.equal(sliceNext({ plan: short, filled: 0.05, made: 5, averagePrice: 100_000, feesUsd: 2.25, mid: 100_955, now: T0 + 150_000 }).kind, "stop");
  assert.equal(sliceNext({ plan: short, filled: 0.05, made: 5, averagePrice: 100_000, feesUsd: 2.25, mid: 100_954.9, now: T0 + 150_000 }).kind, "send");
  /* Without a limit, nothing stops it. */
  assert.equal(sliceNext({ plan: slicePlan(BASE), filled: 0.05, made: 5, averagePrice: 100_000, feesUsd: 2.25, mid: 10_000, now: T0 + 150_000 }).kind, "send");
});

test("runLoss and sliceFilled: the arithmetic of what filled", () => {
  close(runLoss("long", 0.05, 100_000, 99_000, 2.25), 52.25);
  assert.equal(runLoss("long", 0.05, 100_000, 102_000, 2.25), 0);
  close(runLoss("short", 0.05, 100_000, 101_000, 0), 50);
  assert.equal(runLoss("long", 0, 100_000, 90_000, 5), 0);
  assert.equal(runLoss("long", 1, null, 90_000, 5), 0);
  const filled = sliceFilled([
    { price: 100_000, size: 0.01, fee: 0.65 },
    { price: 100_200, size: 0.02, fee: 1.3 },
    { price: 100_100, size: 0, fee: 9 },
  ]);
  close(filled.coins, 0.03);
  close(filled.averagePrice, (1_000 + 2_004) / 0.03);
  close(filled.feesUsd, 1.95);
  assert.equal(filled.unpriced, 0);
  assert.deepEqual(sliceFilled([]), { coins: 0, averagePrice: null, feesUsd: 0, unpriced: 0 });
  /* A fill whose price the venue did not say (the answer lost, the order found by its id) still counts its coins —
     valued at its limit while no fill says better — and never leaves them to be bought again. */
  const lost = sliceFilled([
    { price: 100_000, size: 0.01, fee: 0 },
    { price: null, size: 0.01, fee: 0, bound: 100_300 },
    { price: Number.NaN, size: 0.01, fee: 0 },
  ]);
  close(lost.coins, 0.03);
  close(lost.unpriced, 0.02);
  close(lost.averagePrice, (1_000 + 1_003) / 0.02);
});

test("progress: the share filled, the children sent of all, what is left", () => {
  const plan = slicePlan(BASE);
  const part = sliceProgress(plan, 0.04, 4);
  close(part.share, 0.4);
  assert.deepEqual({ ...part, share: 0.4 }, { share: 0.4, made: 4, children: 10, left: 0.06 });
  assert.deepEqual(sliceProgress(plan, 0.1, 12), { share: 1, made: 10, children: 10, left: 0 });
});

test("every child the plan sends is an order Hyperliquid takes: a valid lot and tick", () => {
  for (const [mid, sz, total] of [
    [100_000, 5, 0.37],
    [2_301.37, 4, 3.3333],
    [0.4321, 0, 9_999],
    [17.33, 2, 123.45],
  ]) {
    const plan = slicePlan({ ...BASE, mid, szDecimals: sz, total, durationMs: 600_000 });
    assert.equal(plan.problem, null, `${mid}`);
    let filled = 0;
    for (let made = 0; made < plan.children.length; made += 1) {
      const step = sliceNext({ plan, filled, made, averagePrice: mid, feesUsd: 0, mid, now: plan.children[made].at });
      assert.equal(step.kind, "send");
      assert.ok(validLot(step.size, sz), step.size);
      assert.ok(validTick(step.limit, sz), step.limit);
      filled += Number(step.size);
    }
    close(filled, plan.total, 10 ** -sz / 2);
  }
});

test("a run that fell behind sends one child of the due ones' worth, never a burst: 55 s without a price at 10 s steps", () => {
  /* Twelve children of 0.01 BTC every 10 s; the first went, then no price for 55 s. */
  const plan = slicePlan({ ...BASE, total: 0.12, durationMs: 120_000, stepMs: 10_000 });
  assert.equal(plan.children.length, 12);
  assert.equal(sliceDue(plan, 1, T0 + 9_999), 0);
  assert.equal(sliceDue(plan, 1, T0 + 55_000), 5, "children 1 to 5 are due");
  const back = sliceNext({ plan, filled: 0.01, made: 1, averagePrice: 100_000, feesUsd: 0, mid: 100_000, now: T0 + 55_000 });
  /* One child for the five: their share of what is left, within three children's worth — the run has made six. */
  assert.deepEqual(back, { kind: "send", index: 5, covers: 5, size: "0.03", limit: "100300" });
  /* Right after it, nothing more is due until child 6's own time: no second order in the same seconds. */
  assert.deepEqual(sliceNext({ plan, filled: 0.04, made: 6, averagePrice: 100_000, feesUsd: 0, mid: 100_000, now: T0 + 55_500 }), { kind: "wait" });
  assert.equal(sliceNext({ plan, filled: 0.04, made: 6, averagePrice: 100_000, feesUsd: 0, mid: 100_000, now: T0 + 60_000 }).kind, "send");
});

test("the last child has a cap too: what it cannot take is said, never sent at once", () => {
  const plan = slicePlan(BASE);
  /* Nine children found nothing; the last may take three children's worth, and the run ends with the rest said. */
  const last = sliceNext({ plan, filled: 0, made: 9, averagePrice: null, feesUsd: 0, mid: 100_000, now: T0 + 270_000 });
  assert.deepEqual(last, { kind: "send", index: 9, covers: 1, size: "0.03", limit: "100300" });
  const end = sliceNext({ plan, filled: 0.03, made: 10, averagePrice: 100_000, feesUsd: 0, mid: 100_000, now: T0 + 300_000 });
  assert.equal(end.kind, "end");
  assert.equal(end.code, "PART");
  close(end.left, 0.07);
});

test("fewer lots left than children: a lot a child, and «filled» only once none is left — four lots on five children", () => {
  /* Five children of a reduce-only run, four lots of it left: a lot each for four of them, the fifth never needed. */
  const plan = { ...slicePlan({ ...BASE, total: 0.00005, reduceOnly: true, durationMs: 150_000, stepMs: 30_000 }), total: 0.00004 };
  assert.equal(plan.children.length, 5);
  assert.equal(sliceSize(plan, 0, 0), 0.00001, "a lot, never zero while lots are left");
  let filled = 0;
  let made = 0;
  const steps = [];
  for (let at = T0; at <= T0 + 200_000; at += 30_000) {
    const step = sliceNext({ plan, filled, made, averagePrice: 100_000, feesUsd: 0, mid: 100_000, now: at });
    steps.push(step.kind === "send" ? step.size : step.kind === "done" ? step.code : step.kind);
    if (step.kind !== "send") break;
    filled += Number(step.size);
    made = step.index + 1;
  }
  assert.deepEqual(steps, ["0.00001", "0.00001", "0.00001", "0.00001", "FILLED"]);
  close(filled, 0.00004);
  /* And a step that would size nothing with lots left says the rest, never «filled». */
  const none = sliceNext({ plan: { ...plan, each: 0 }, filled: 0, made: 0, averagePrice: null, feesUsd: 0, mid: 100_000, now: T0 });
  assert.notEqual(none.kind === "done" && none.code, "FILLED");
});
