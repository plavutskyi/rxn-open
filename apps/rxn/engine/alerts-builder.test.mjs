import assert from "node:assert/strict";
import test from "node:test";

import {
  BALANCE_FRESH,
  BALANCE_LINES,
  DAY_MS,
  HOUR_MS,
  LADDER_RUNGS,
  LLAMA_FRESH,
  LLAMA_HOURS,
  accountStep,
  balanceLevel,
  balanceStep,
  dayOf,
  ladderDue,
  ladderOf,
  llamaDue,
  llamaStep,
  rewardsOnTime,
  silentStreak,
} from "./alerts-builder.ts";
import { BUILDER_MINIMUM_USD, builderPaidIn, builderReady } from "./config.ts";

/* Monday 9 November 2026, 12:00 UTC. */
const T0 = Date.UTC(2026, 10, 9, 12, 0, 0);
const MIN = 60_000;

/** Runs reads through the watch: [at, value] → what each said. */
function run(reads, state = BALANCE_FRESH) {
  const said = [];
  for (const [at, value] of reads) {
    const step = balanceStep(state, value, at);
    state = step.state;
    said.push(step.say ? `${step.say.kind}${step.say.again ? " again" : ""}` : null);
  }
  return { said, state };
}

test("the balance lines: Hyperliquid's 100 USDC from the engine's config, a warning below 110, an alarm below 102", () => {
  assert.equal(BALANCE_LINES.paidFrom, BUILDER_MINIMUM_USD);
  assert.equal(BUILDER_MINIMUM_USD, 100);
  assert.equal(balanceLevel(500), "ok");
  assert.equal(balanceLevel(110), "ok");
  assert.equal(balanceLevel(109.99), "warn");
  assert.equal(balanceLevel(102), "warn");
  assert.equal(balanceLevel(101.99), "alarm");
  assert.equal(balanceLevel(101.33), "alarm", "the account on 10.11");
  assert.equal(balanceLevel(99.5), "alarm");
  assert.equal(balanceLevel(0), "alarm");
});

test("the account of 10.11 (101.33): an alarm at once, then once every six hours while it stays", () => {
  const first = balanceStep(BALANCE_FRESH, 101.33, T0);
  assert.deepEqual(first.say, { kind: "alarm", value: 101.33, paid: true, again: false, room: 101.33 - 100 });
  const { said } = run(
    [
      [T0 + 5 * MIN, 101.33],
      [T0 + 5 * HOUR_MS + 55 * MIN, 101.33],
      [T0 + 6 * HOUR_MS, 101.33],
      [T0 + 6 * HOUR_MS + 5 * MIN, 101.33],
      [T0 + 12 * HOUR_MS, 101.33],
    ],
    first.state,
  );
  assert.deepEqual(said, [null, null, "alarm again", null, "alarm again"]);
});

test("below 100 the alarm says Hyperliquid does not pay", () => {
  const { say } = balanceStep(BALANCE_FRESH, 99.5, T0);
  assert.equal(say.kind, "alarm");
  assert.equal(say.paid, false);
  assert.ok(say.room < 0);
});

test("a warning, an alarm that does not wait for it, and a warning held while an alarm stands", () => {
  const { said } = run([
    [T0, 108],
    [T0 + 10 * MIN, 101],
    [T0 + 20 * MIN, 105],
    [T0 + 6 * HOUR_MS + 10 * MIN, 105],
    [T0 + 6 * HOUR_MS + 20 * MIN, 101],
  ]);
  assert.deepEqual(said, ["warn", "alarm", null, "warn again", "alarm again"]);
});

test("back once at 111, and the next fall is told at once", () => {
  const { said } = run([
    [T0, 101],
    [T0 + 30 * MIN, 150],
    [T0 + 35 * MIN, 150],
    [T0 + 40 * MIN, 108],
  ]);
  assert.deepEqual(said, ["alarm", "back", null, "warn"]);
});

test("an account at the line: no «back» between 110 and 111, and no word twice in six hours", () => {
  const { said } = run([
    [T0, 109.9],
    [T0 + 5 * MIN, 110.5],
    [T0 + 10 * MIN, 109.9],
    [T0 + 15 * MIN, 110.5],
    [T0 + 20 * MIN, 109.9],
  ]);
  assert.deepEqual(said, ["warn", null, null, null, null]);
  /* Back and below by turns: «back» at most once in six hours, so the words that clear never come back every few minutes. */
  const flap = run([
    [T0, 108],
    [T0 + 5 * MIN, 112],
    [T0 + 10 * MIN, 108],
    [T0 + 15 * MIN, 112],
    [T0 + 20 * MIN, 108],
    [T0 + 6 * HOUR_MS + 10 * MIN, 112],
  ]);
  assert.deepEqual(flap.said, ["warn", "back", "warn", null, null, "back"]);
});

test("nothing told while the account is healthy; a value that is not a number changes nothing", () => {
  assert.deepEqual(run([[T0, 250], [T0 + HOUR_MS, 110], [T0 + 2 * HOUR_MS, 111]]).said, [null, null, null]);
  const step = balanceStep(BALANCE_FRESH, Number.NaN, T0);
  assert.equal(step.say, null);
  assert.equal(step.state, BALANCE_FRESH);
});

/* --------------------------------------------------------------- mode -- */

/** Runs reads of the account through the watch: [at, value, mode, spot] → what each said. */
function runAccount(reads, state = BALANCE_FRESH) {
  const said = [];
  for (const [at, value, mode, spot] of reads) {
    const step = accountStep(state, { value, mode, spot }, at);
    state = step.state;
    said.push(step.say ? `${step.say.kind}${step.say.again ? " again" : ""}${step.say.modeBack ? " (mode)" : ""}` : null);
  }
  return { said, state };
}

test("the account's mode is read as the engine's own check reads it: only the standard one is paid", async () => {
  const fakeInfo = (mode) => async (body) => (body.type === "clearinghouseState" ? { marginSummary: { accountValue: "500" }, withdrawable: "500", assetPositions: [] } : mode);
  for (const mode of ["default", "disabled", "unifiedAccount", "portfolioMargin", "dexAbstraction", "somethingNew"]) {
    assert.equal(builderPaidIn(mode), (await builderReady(fakeInfo(mode), "0x9999999999999999999999999999999999999999")) === "ACTIVE", mode);
  }
  assert.equal(builderPaidIn("default"), true);
  assert.equal(builderPaidIn("unifiedAccount"), false);
});

test("in the standard mode the value decides, as before", () => {
  for (const mode of ["default", "disabled"]) {
    assert.deepEqual(accountStep(BALANCE_FRESH, { value: 101.33, mode }, T0), balanceStep(BALANCE_FRESH, 101.33, T0));
    assert.deepEqual(accountStep(BALANCE_FRESH, { value: 250, mode }, T0), { state: BALANCE_FRESH, say: null });
  }
});

test("a unified account: its USDC in spot, its perps at 0 — the word is the mode, never «top up», then every six hours", () => {
  const first = accountStep(BALANCE_FRESH, { value: 0, mode: "unifiedAccount", spot: 150 }, T0);
  assert.deepEqual(first.say, { kind: "mode", value: 0, paid: false, again: false, room: -100, mode: "unifiedAccount", spot: 150 });
  assert.equal(first.state.alarmAt, 0, "no balance alarm: the money is there");
  const { said } = runAccount(
    [
      [T0 + 5 * MIN, 0, "unifiedAccount", 150],
      [T0 + 6 * HOUR_MS, 0, "unifiedAccount", 150],
      [T0 + 6 * HOUR_MS + 5 * MIN, 0, "portfolioMargin", null],
    ],
    first.state,
  );
  assert.deepEqual(said, [null, "mode again", null]);
  /* Spot not read: the mode is still told — it alone stops the fee; the spot is null, never a 0. */
  assert.equal(accountStep(BALANCE_FRESH, { value: 0, mode: "portfolioMargin" }, T0).say?.spot, null);
  /* The discontinued dex abstraction is not standard either (`builderReady`). */
  assert.equal(accountStep(BALANCE_FRESH, { value: 500, mode: "dexAbstraction" }, T0).say?.kind, "mode");
});

test("an account read without its mode tells nothing", () => {
  for (const mode of [undefined, null, 42, {}]) {
    const step = accountStep(BALANCE_FRESH, { value: 0, mode }, T0);
    assert.equal(step.say, null, String(mode));
    assert.equal(step.state, BALANCE_FRESH);
  }
  assert.equal(accountStep(BALANCE_FRESH, { value: Number.NaN, mode: "default" }, T0).say, null);
});

test("back in the standard mode: «back» says so once, and the next change of mode is told at once", () => {
  const { said, state } = runAccount([
    [T0, 0, "unifiedAccount", 150],
    [T0 + 30 * MIN, 150, "default"],
    [T0 + 35 * MIN, 150, "default"],
    [T0 + 40 * MIN, 0, "unifiedAccount", 150],
  ]);
  assert.deepEqual(said, ["mode", "back (mode)", null, "mode"]);
  assert.ok(state.open);
  /* Back in the standard mode below the lines: the balance's own word, at once. */
  assert.deepEqual(runAccount([[T0, 0, "unifiedAccount", 150], [T0 + 5 * MIN, 101, "default"]]).said, ["mode", "alarm"]);
  /* A record kept before the mode was read (no `modeAt`) reads as none told. */
  const old = { warnAt: 0, alarmAt: 0, backAt: 0, open: false };
  assert.equal(accountStep(old, { value: 0, mode: "unifiedAccount" }, T0).say?.again, false);
  assert.equal(balanceStep({ ...old, alarmAt: T0, open: true }, 150, T0 + HOUR_MS).say?.modeBack, undefined);
});

/* ------------------------------------------------------------ DefiLlama -- */

const day = (n) => Date.UTC(2026, 10, 1 + n, 0, 0, 0);
const at = (n, hours, minutes = 0) => day(n) + hours * HOUR_MS + minutes * MIN;

/** One day: Hyperliquid's running total at 00:10, DefiLlama's figure at 06:00. */
function dayOfReads(state, n, rewards, llama) {
  let s = llamaStep(state, { rewards }, at(n, 0, 10));
  const r = llamaStep(s.state, { llama }, at(n, 6));
  return { state: r.state, say: s.say ?? r.say };
}

test("DefiLlama silent two days in a row while the builder is paid: the signal, once a day while it lasts, then «heard»", () => {
  let state = LLAMA_FRESH;
  const said = [];
  const days = [
    [0.5, 0.2],
    [0.8, 0],
    [1.1, null],
    [1.4, 0],
    [1.4, 0],
    [1.7, 0.3],
  ];
  days.forEach(([rewards, llama], n) => {
    const r = dayOfReads(state, n, rewards, llama);
    state = r.state;
    said.push(r.say);
  });
  assert.equal(said[0], null);
  assert.equal(said[1], null, "one silent day is not the signal");
  assert.equal(said[2].kind, "silent");
  assert.equal(said[2].days, 2);
  assert.ok(Math.abs(said[2].paid - 0.6) < 1e-9, "paid over the two silent days, by Hyperliquid's count");
  assert.equal(said[3].kind, "silent");
  assert.equal(said[3].days, 3);
  assert.equal(said[4], null, "a day the builder was not paid is no silence");
  assert.deepEqual(said[5], { kind: "heard", llama: 0.3, day: dayOf(day(5)) });
  assert.equal(state.toldOn, null);
  assert.ok(state.days.length <= LLAMA_HOURS.keep);
});

test("no signal while the builder is not paid, when DefiLlama counts, or when a day was not read", () => {
  let state = LLAMA_FRESH;
  const said = [];
  for (const [n, rewards, llama] of [
    [0, 1, 0],
    [1, 1, 0],
    [2, 1, null],
    [3, 1, 0],
  ]) {
    const r = dayOfReads(state, n, rewards, llama);
    state = r.state;
    said.push(r.say);
  }
  assert.deepEqual(said, [null, null, null, null], "builderRewards did not grow");
  /* Paid and counted. */
  state = LLAMA_FRESH;
  for (const [n, rewards, llama] of [
    [0, 1, 0.1],
    [1, 2, 0.4],
    [2, 3, 0.5],
  ]) {
    const r = dayOfReads(state, n, rewards, llama);
    assert.equal(r.say, null);
    state = r.state;
  }
  /* A day DefiLlama did not answer at all breaks the streak: unknown is not silent. */
  state = LLAMA_FRESH;
  state = dayOfReads(state, 0, 1, 0.1).state;
  state = dayOfReads(state, 1, 2, 0).state;
  state = llamaStep(state, { rewards: 3 }, at(2, 0, 10)).state;
  state = llamaStep(state, { llama: "failed" }, at(2, 6)).state;
  assert.equal(silentStreak(state.days, dayOf(day(2))), 0);
  const fourth = dayOfReads(state, 3, 4, 0);
  assert.equal(fourth.say, null, "day 3 silent, day 2 unknown: one in a row");
});

test("a total read in its day's first two hours still closes a whole day; the sum is told", () => {
  assert.equal(LLAMA_HOURS.rewardsLateMs, 2 * HOUR_MS);
  let state = LLAMA_FRESH;
  state = dayOfReads(state, 0, 1, 0.1).state;
  state = dayOfReads(state, 1, 2, 0).state;
  /* Day 2: Hyperliquid did not answer at 00:10 and 00:40; DefiLlama's empty figure, then the total at 01:40. */
  state = llamaStep(state, { rewards: "failed" }, at(2, 0, 10)).state;
  state = llamaStep(state, { rewards: "failed" }, at(2, 0, 40)).state;
  const ontime = llamaStep(state, { rewards: 3 }, at(2, 1, 40));
  assert.equal(ontime.say, null, "DefiLlama's day is not read yet");
  assert.ok(rewardsOnTime(ontime.state.days.at(-1)));
  const told = llamaStep(ontime.state, { llama: 0 }, at(2, 6));
  assert.equal(told.say?.kind, "silent");
  assert.equal(told.say?.days, 2);
  assert.equal(told.say?.paid, 2, "the two silent days' sum: whole days");
  /* Told once that day. */
  assert.equal(llamaStep(told.state, { rewards: 3 }, at(2, 8)).say, null);
});

test("a total read late in its day: its growth proves nothing of the day before, and a sum from it is «not a whole day», never a figure", () => {
  let state = LLAMA_FRESH;
  state = dayOfReads(state, 0, 1, 0.1).state;
  state = dayOfReads(state, 1, 2, 0).state;
  /* Day 2: the reads failed all morning; DefiLlama's empty figure at 06:00, the total only at 14:00. */
  state = llamaStep(state, { rewards: "failed" }, at(2, 0, 10)).state;
  state = llamaStep(state, { llama: 0 }, at(2, 6)).state;
  const late = llamaStep(state, { rewards: 3 }, at(2, 14));
  assert.equal(late.say, null, "what grew up to 14:00 may be of day 2 itself: day 1 is not shown silent");
  assert.equal(rewardsOnTime(late.state.days.at(-1)), false);
  assert.equal(silentStreak(late.state.days, dayOf(day(2))), 0);
  state = late.state;
  /* Day 3 on time: what grew after 14:00 grew in day 2 — a silent day, but one in a row. */
  const third = dayOfReads(state, 3, 4, 0);
  assert.equal(third.say, null);
  assert.equal(silentStreak(third.state.days, dayOf(day(3))), 1);
  /* Day 4 on time: two in a row, and the first one's start was read at 14:00 — no sum. */
  const fourth = dayOfReads(third.state, 4, 5, 0);
  assert.equal(fourth.say?.kind, "silent");
  assert.equal(fourth.say?.days, 2);
  assert.equal(fourth.say?.paid, null);
  assert.equal(fourth.say?.startAt, at(2, 14));
  /* A day kept without the time of its read is not on time. */
  assert.equal(rewardsOnTime({ day: dayOf(day(0)), rewards: 1 }), false);
  assert.equal(rewardsOnTime({ day: dayOf(day(0)), rewards: null, rewardsAt: at(0, 0, 10) }), false);
  assert.equal(rewardsOnTime({ day: dayOf(day(0)), rewards: 1, rewardsAt: at(0, 2) }), true);
  assert.equal(rewardsOnTime({ day: dayOf(day(0)), rewards: 1, rewardsAt: at(0, 2) + 1 }), false);
});

test("which reads are due: the total from 00:10, DefiLlama from 06:00, a failed one again after 30 minutes", () => {
  assert.deepEqual(llamaDue(LLAMA_FRESH, at(0, 0, 5)), { rewards: false, llama: false });
  assert.deepEqual(llamaDue(LLAMA_FRESH, at(0, 0, 10)), { rewards: true, llama: false });
  assert.deepEqual(llamaDue(LLAMA_FRESH, at(0, 6)), { rewards: true, llama: true });
  let state = llamaStep(LLAMA_FRESH, { rewards: 1 }, at(0, 0, 10)).state;
  assert.deepEqual(llamaDue(state, at(0, 6)), { rewards: false, llama: true });
  state = llamaStep(state, { llama: "failed" }, at(0, 6)).state;
  assert.deepEqual(llamaDue(state, at(0, 6, 29)), { rewards: false, llama: false });
  assert.deepEqual(llamaDue(state, at(0, 6, 30)), { rewards: false, llama: true });
  state = llamaStep(state, { llama: null }, at(0, 6, 30)).state;
  assert.deepEqual(llamaDue(state, at(0, 23)), { rewards: false, llama: false }, "read and empty is read");
  assert.deepEqual(llamaDue(state, at(1, 0, 10)), { rewards: true, llama: false }, "a new day");
  assert.equal(DAY_MS, 24 * HOUR_MS);
});

/* -------------------------------------------------------------- ladder -- */

/** A made-up ladder of 149 builders, RXN №100 by 30 days. The measured figures stay out of the code: this file goes into the open copy. */
function madeUpLadder() {
  const rows = [];
  const named = { 10: ["Builder Ten", 200_000], 20: ["Builder Twenty", 60_000], 30: ["Builder Thirty", 18_000], 40: ["Builder Forty", 6_000], 50: ["Builder Fifty", 3_000] };
  /* The others between their neighbours, so the order holds: each band below the rung above it. */
  const between = (place) =>
    place < 10 ? 300_000 + (10 - place) * 10_000 : place < 20 ? 60_000 + (20 - place) * 15_000 : place < 30 ? 18_000 + (30 - place) * 4_000 : place < 40 ? 6_000 + (40 - place) * 1_200 : place < 50 ? 3_000 + (50 - place) * 300 : place < 100 ? 12 + (100 - place) * 60 : 11.9 - (place - 100) * 0.07;
  for (let place = 1; place <= 149; place++) {
    if (place === 100) continue;
    const [name, d30] = named[place] ?? [`Builder ${place}`, between(place)];
    rows.push({ id: `b${place}`, name, d1: place % 7 === 0 ? null : d30 / 30, d7: d30 / 4, d30 });
  }
  rows.push({ id: "rxn", name: "RXN", d1: 1, d7: 5, d30: 20 });
  return rows;
}

test("a ladder: RXN №100 of 149 by 30 days; the rungs top-50 · 30 · 20 · 10", () => {
  const { places, rungs } = ladderOf(madeUpLadder(), "rxn");
  const d30 = places.find((p) => p.window === "d30");
  assert.deepEqual(d30, { window: "d30", place: 100, of: 149, revenue: 20 });
  assert.deepEqual([...LADDER_RUNGS], [50, 30, 20, 10]);
  assert.deepEqual(rungs, [
    { place: 50, revenue: 3_000, name: "Builder Fifty" },
    { place: 30, revenue: 18_000, name: "Builder Thirty" },
    { place: 20, revenue: 60_000, name: "Builder Twenty" },
    { place: 10, revenue: 200_000, name: "Builder Ten" },
  ]);
  const d1 = places.find((p) => p.window === "d1");
  assert.equal(d1.of, 149 - Math.floor(149 / 7) + (100 % 7 === 0 ? 1 : 0), "a builder without a day's figure is not in the day's ladder");
});

test("ladder rules: ties share a place, a 0 is a figure, a missing figure is not, RXN without a figure has no place", () => {
  const rows = [
    { id: "a", name: "A", d1: 5, d7: 5, d30: 5 },
    { id: "b", name: "B", d1: 5, d7: 5, d30: 5 },
    { id: "rxn", name: "RXN", d1: 5, d7: 0, d30: null },
    { id: "c", name: "C", d1: 1, d7: null, d30: -3 },
  ];
  const { places, rungs } = ladderOf(rows, "rxn");
  assert.deepEqual(places, [
    { window: "d1", place: 1, of: 4, revenue: 5 },
    { window: "d7", place: 3, of: 3, revenue: 0 },
    { window: "d30", place: null, of: 2, revenue: null },
  ]);
  assert.equal(rungs.every((r) => r.revenue === null && r.name === null), true, "fewer builders than any rung");
  assert.deepEqual(ladderOf(rows, "nobody").places.map((p) => p.place), [null, null, null]);
});

test("the weekly line: Mondays, read from 07:50 UTC, told from 08:00, given up at 12:00", () => {
  const monday = Date.UTC(2026, 10, 16);
  assert.equal(new Date(monday).getUTCDay(), 1);
  assert.equal(ladderDue(monday + 7 * HOUR_MS + 49 * MIN).read, false);
  assert.deepEqual(ladderDue(monday + 7 * HOUR_MS + 50 * MIN), { monday: "2026-11-16", read: true, tell: false, late: false });
  assert.deepEqual(ladderDue(monday + 8 * HOUR_MS), { monday: "2026-11-16", read: true, tell: true, late: false });
  assert.deepEqual(ladderDue(monday + 12 * HOUR_MS), { monday: "2026-11-16", read: false, tell: true, late: true });
  assert.equal(ladderDue(monday + DAY_MS + 8 * HOUR_MS), null, "Tuesday");
  assert.equal(ladderDue(monday - 6 * DAY_MS + 8 * HOUR_MS), null, "the Tuesday before");
});

/* --------------------------------------------------------------- */

test("readStep: six hours unread — told once; again once a day; read whole again — told once", async () => {
  const { readStep, READ_LINES } = await import("./alerts-builder.ts");
  const H = 3_600_000;
  const t0 = Date.UTC(2026, 10, 12, 0, 0);
  let step = readStep(undefined, false, t0);
  assert.deepEqual(step.state, { okAt: t0, toldAt: 0 }, "a watch switched on is given the same six hours");
  assert.equal(step.say, null);
  step = readStep(step.state, null, t0 + 6 * H - 1);
  assert.equal(step.say, null);
  step = readStep(step.state, false, t0 + 6 * H);
  assert.deepEqual(step.say, { kind: "unread", sinceMs: 6 * H, again: false, okAt: t0 });
  assert.equal(readStep(step.state, false, t0 + 29 * H).say, null, "not again within the day");
  const again = readStep(step.state, null, t0 + 6 * H + READ_LINES.againMs);
  assert.equal(again.say.kind, "unread");
  assert.equal(again.say.again, true);
  const back = readStep(again.state, true, t0 + 31 * H);
  assert.deepEqual(back.say, { kind: "read", sinceMs: 31 * H });
  assert.deepEqual(back.state, { okAt: t0 + 31 * H, toldAt: 0 });
  assert.equal(readStep(back.state, true, t0 + 32 * H).say, null, "a good read after a good read says nothing");
  assert.equal(readStep({ okAt: t0, toldAt: 0 }, true, t0 + 5 * H).say, null, "a short gap is no news");
});

test("a day paid less than a cent proves no silence: DefiLlama may round cents away", async () => {
  const { LLAMA_HOURS, silentDay } = await import("./alerts-builder.ts");
  assert.equal(LLAMA_HOURS.minPaidUsd, 0.01);
  const at = (day, h = 0) => Date.parse(`${day}T00:10:00Z`) + h * 3_600_000;
  const days = (paid) => [
    { day: "2026-11-11", rewards: 1, rewardsAt: at("2026-11-11") },
    { day: "2026-11-12", rewards: 1 + paid, rewardsAt: at("2026-11-12"), llama: 0 },
  ];
  assert.equal(silentDay(days(0.004), "2026-11-12"), false);
  assert.equal(silentDay(days(0.01), "2026-11-12"), true);
  assert.equal(silentDay(days(0.6), "2026-11-12"), true);
  assert.equal(silentDay([days(0.6)[0], { ...days(0.6)[1], llama: 0.0043 }], "2026-11-12"), false, "cents on DefiLlama are heard");
});
