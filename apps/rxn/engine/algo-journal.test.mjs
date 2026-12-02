import assert from "node:assert/strict";
import test from "node:test";

import { CHILDREN_KEPT, RUN_LOST_MS, RUNS_KEPT, TAG_GRACE_MS, endRun, paperEstimate, interruptRun, keepRun, resumeRun, runCsv, runFact, runFacts, runOf, runOfOrder, runStateNow, withChild } from "./algo-journal.ts";
import { TWAP_SLICE_MS, twapDue, twapSlice, twapSlices } from "./twap-slices.ts";

const OWNER = "0x1111111111111111111111111111111111111111";
const NOW = Date.parse("2026-11-07T12:00:00Z");
const CHASE = "0x72786e6368617365";
const cloid = (n, tag = CHASE) => `${tag}${String(n).padStart(14, "0")}00`;

/** A chase of 0.01 BTC from a middle of 100 000, worst 101 000, as the observer writes it down. */
const run = (over = {}) => ({
  v: 1,
  id: "chase-1",
  kind: "chase",
  place: "live",
  account: OWNER,
  coin: "BTC",
  side: "long",
  at: NOW - 120_000,
  plan: { coins: 0.01, usd: null, worst: 101_000, mid: 100_000, minutes: null, takeAfterMs: null, rungs: null, estimate: { average: 101_000, taken: 0, slippageBps: 100, exchangeBps: 1.5, rxnBps: 1 } },
  children: [
    { id: cloid(1), at: NOW - 119_000, price: 99_990, coins: 0.01, how: "rest" },
    { id: cloid(2), at: NOW - 90_000, price: 100_010, coins: 0.006, how: "rest" },
  ],
  tag: `cloid:${CHASE}`,
  page: true,
  state: "running",
  endedAt: null,
  alive: NOW - 2_000,
  interruptions: 0,
  end: null,
  words: null,
  own: null,
  ...over,
});

/** A fill as the receipts read it. */
const fill = (over = {}) => ({ key: cloid(1), coin: "BTC", time: NOW - 100_000, price: 99_990, size: 0.004, side: "buy", fee: 0.059994, builderFee: 0.039996, closedPnl: 0, crossed: false, by: "algo", ...over });

test("a run read back from the device: whole, or dropped", () => {
  assert.deepEqual(runOf(run()), run());
  assert.equal(runOf({ ...run(), v: 2 }), null);
  assert.equal(runOf({ ...run(), kind: "pov" }), null, "an algorithm the journal does not know");
  assert.equal(runOf({ ...run(), place: "practice" }), null, "practice has no account");
  assert.equal(runOf({ ...run(), place: "practice", account: null, tag: "market:BTC" })?.place, "practice");
  assert.equal(runOf({ ...run(), tag: "cloid:<script>" }), null, "a tag of another shape");
  assert.equal(runOf({ ...run(), plan: { ...run().plan, mid: -1 } }), null);
  assert.equal(runOf({ ...run(), plan: { ...run().plan, estimate: { ...run().plan.estimate, rxnBps: -1 } } }), null, "RXN's rate is never below zero");
  assert.equal(runOf({ ...run(), children: [{ id: "x y", at: 1, price: null, coins: null, how: "rest" }] }), null);
  assert.equal(runOf({ ...run(), children: Array.from({ length: CHILDREN_KEPT + 1 }, (_, i) => ({ id: `c${i}`, at: 1, price: null, coins: null, how: "rest" })) }), null);
  assert.equal(runOf({ ...run(), own: { coins: 1, fills: -1, fees: 0 } }), null);
  assert.equal(runOf({ ...run(), words: "Stopped:\nbudget" }), null, "one line only");
  assert.equal(runOf({ ...run(), words: "Зупинено: бюджет запитів вичерпано" })?.words, "Зупинено: бюджет запитів вичерпано");
});

test("kept: the same id replaced, the newest only, none older than ninety days", () => {
  const a = run({ id: "a", at: NOW - 1_000 });
  const b = run({ id: "b", at: NOW - 2_000 });
  const kept = keepRun(keepRun([], a, NOW), b, NOW);
  assert.deepEqual(kept.map((r) => r.id), ["a", "b"]);
  assert.equal(keepRun(kept, { ...a, state: "done" }, NOW).find((r) => r.id === "a").state, "done");
  assert.deepEqual(keepRun(kept, run({ id: "old", at: NOW - 91 * 86_400_000 }), NOW).map((r) => r.id), ["a", "b"]);
  let many = [];
  for (let i = 0; i < RUNS_KEPT + 5; i += 1) many = keepRun(many, run({ id: `r${i}`, at: NOW - i }), NOW);
  assert.equal(many.length, RUNS_KEPT);
});

test("a child once; an end once; an interrupted run stays interrupted", () => {
  const r = run();
  assert.equal(withChild(r, r.children[0]), r);
  assert.equal(withChild(r, { id: cloid(3), at: NOW, price: 1, coins: 1, how: "take" }).children.length, 3);
  const sent = withChild(r, { id: cloid(4), at: NOW, price: null, coins: null, how: "rest" });
  assert.equal(withChild(sent, { id: cloid(4), at: NOW + 5, price: 100_001, coins: null, how: "rest" }).children[2].price, 100_001, "its price, once it rests");
  const done = endRun(r, "done", "FILLED", NOW);
  assert.equal(done.state, "done");
  assert.equal(endRun(done, "stopped", "HAND", NOW + 1), done, "ended once");
  const cut = interruptRun(r, NOW + 60_000);
  assert.equal(cut.state, "interrupted");
  assert.equal(cut.interruptions, 1);
  assert.equal(interruptRun(cut, NOW + 70_000), cut, "said once");
  assert.equal(endRun(cut, "done", "FILLED", NOW + 80_000).state, "interrupted", "an order that filled after the page closed does not make it done");
  const back = resumeRun(cut, NOW + 90_000);
  assert.equal(back.state, "running");
  assert.equal(back.interruptions, 1, "its interruption remembered");
  assert.equal(endRun(back, "done", "FILLED", NOW + 100_000).state, "done");
});

test("a run in the page not heard of is interrupted before the device says so; one on the venue never", () => {
  assert.equal(runStateNow(run(), NOW), "running");
  assert.equal(runStateNow(run({ alive: NOW - RUN_LOST_MS - 1 }), NOW), "interrupted");
  assert.equal(runStateNow(run({ alive: NOW - RUN_LOST_MS - 1, page: false, kind: "twap" }), NOW), "running", "Hyperliquid's TWAP runs on the venue");
  assert.equal(runStateNow(run({ alive: NOW - RUN_LOST_MS - 1, state: "done", endedAt: NOW - 50_000 }), NOW), "done");
});

test("the fact: the child orders' fills by cloid, maker and taker, the average against the middle at the start", () => {
  const fills = [
    fill(),
    fill({ time: NOW - 95_000, size: 0.002 }),
    fill({ key: cloid(2), time: NOW - 80_000, price: 100_010, size: 0.004, crossed: false, fee: 0.0600, builderFee: 0.0400 }),
    /* another market, another order of the person's own: not the run's */
    fill({ key: "oid:BTC:5", by: null, size: 1 }),
    fill({ coin: "ETH", key: cloid(9) }),
  ];
  const f = runFact(run(), fills, NOW);
  assert.equal(f.fact.fills, 3);
  assert.ok(Math.abs(f.fact.coins - 0.01) < 1e-12);
  assert.equal(f.maker, 1, "every fill rested");
  assert.equal(f.moves, 1, "a second order that rests is one move");
  assert.equal(f.children[0].fills, 2);
  assert.ok(Math.abs(f.children[0].coins - 0.006) < 1e-12);
  /* average (0.006 × 99 990 + 0.004 × 100 010) / 0.01 = 99 998: 2 cheaper than the middle, 0.2 bps */
  assert.ok(Math.abs(f.fact.average - 99_998) < 1e-6);
  assert.ok(Math.abs(f.vsMid.bps - -0.2) < 1e-9);
  assert.ok(Math.abs(f.vsMid.usd - -0.02) < 1e-9);
  assert.equal(f.done, 1);
  /* promised at its worst price: 100 bps slippage + 1.5 + 1 on $1 000 = $10.25; came: −$0.02 + fees $0.25 */
  assert.ok(Math.abs(f.promised.allInUsd - 10.25) < 1e-9);
  /* came: −$0.02 against the middle, Hyperliquid 0.179988 and RXN 0.119992 as the fills paid */
  assert.ok(Math.abs(f.came.allInUsd - (-0.02 + 0.179988 + 0.119992)) < 1e-9);
  assert.ok(f.diff.usd < 0, "a chase the ticket counted at its worst price came cheaper");
  assert.equal(f.check.match, true, "the children's fills are the venue's by the chase's tag");
  assert.equal(f.check.venue.fills, 3);
});

test("the check: a fill of the chase's tag in its window that is not among its children is said", () => {
  const fills = [fill(), fill({ key: cloid(7), time: NOW - 60_000, size: 0.001 })];
  const f = runFact(run(), fills, NOW);
  assert.equal(f.check.match, false);
  assert.equal(f.check.mine.fills, 1);
  assert.equal(f.check.venue.fills, 2);
});

test("the tag counts until the next chase there: an older run does not take a newer one's fills", () => {
  const older = run();
  const newer = run({ id: "chase-2", at: NOW - 30_000, children: [{ id: cloid(5), at: NOW - 29_000, price: 100_000, coins: 0.01, how: "rest" }] });
  const fills = [fill(), fill({ key: cloid(5), time: NOW - 20_000, size: 0.01 })];
  const facts = runFacts({ runs: [older, newer], fills, place: "live", account: OWNER.toUpperCase().replace("0X", "0x"), now: NOW });
  assert.deepEqual(facts.map((f) => f.run.id), ["chase-2", "chase-1"]);
  assert.ok(facts.every((f) => f.check.match === true));
  assert.equal(runFacts({ runs: [older], fills, place: "practice", now: NOW }).length, 0, "practice holds no live run");
});

test("a TWAP by its slices' key; a sell's average against the middle; nothing filled yet", () => {
  const twap = run({ id: "twap-1", kind: "twap", side: "short", page: false, children: [{ id: "twap:BTC:42", at: NOW - 120_000, price: null, coins: 0.02, how: "take" }], tag: "key:twap:BTC:42", plan: { ...run().plan, coins: 0.02, worst: null, minutes: 5, estimate: { average: 99_990, taken: 1, slippageBps: 1, exchangeBps: 4.5, rxnBps: 0 } } });
  const fills = [fill({ key: "twap:BTC:42", side: "sell", price: 99_950, size: 0.01, crossed: true, builderFee: 0 })];
  const f = runFact(twap, fills, NOW);
  assert.equal(f.done, 0.5);
  assert.equal(f.maker, 0, "slices take");
  assert.ok(Math.abs(f.vsMid.bps - 5) < 1e-9, "a sell 50 under the middle is 5 bps dearer");
  assert.equal(f.check.marked, null, "a TWAP's key is its own orders' id: no mark apart to check");
  assert.equal(f.check.match, null, "running: checked against Hyperliquid's own count once it ends");
  const none = runFact(twap, [], NOW);
  assert.equal(none.fact, null);
  assert.equal(none.done, 0);
  assert.equal(none.vsMid, null);
});

test("practice: every fill on the market while the run held it, its own orders' after; an exit is not the run's", () => {
  const p = run({ place: "practice", account: null, tag: "market:BTC", state: "stopped", endedAt: NOW - 50_000, children: [{ id: "p|t|BTC|0|paper-1", at: NOW - 119_000, price: 99_990, coins: 0.01, how: "rest" }] });
  const fills = [
    fill({ key: "p|t|BTC|0|paper-1" }),
    fill({ key: "p|t|BTC|0|paper-1", time: NOW - 10_000, size: 0.001 }),
    fill({ key: "line:BTC:1", by: "exit", time: NOW - 70_000 }),
  ];
  assert.equal(runFact(p, fills, NOW).check.match, true);
  const stray = runFact(p, [...fills, fill({ key: "p|t|BTC|0|paper-9", by: null, time: NOW - 60_000 })], NOW);
  assert.equal(stray.check.match, false, "a fill on its market while it ran that is not its own");
});

test("a bot that names no orders: the venue's fills on its market, checked against its own count", () => {
  const bot = run({ kind: "dca", place: "practice", account: null, side: null, children: [], tag: "market:BTC", page: false, plan: { coins: null, usd: 600, worst: null, mid: 100_000, minutes: null, takeAfterMs: null, rungs: null, estimate: null }, own: { coins: null, fills: 2, fees: 0.2 } });
  const fills = [fill({ by: null, key: "p|t|BTC|0|paper-4" }), fill({ by: null, key: "p|t|BTC|0|paper-5", time: NOW - 90_000 })];
  const f = runFact(bot, fills, NOW);
  assert.equal(f.fact.fills, 2);
  assert.equal(f.vsMid, null, "both ways: no average against the middle");
  assert.equal(f.check.mine.from, "own");
  assert.equal(f.check.match, true);
  assert.equal(runFact({ ...bot, own: { coins: null, fills: 3, fees: 0.2 } }, fills, NOW).check.match, false);
  assert.equal(runFact(bot, [...fills, fill({ by: "exit", key: "line:BTC:3", time: NOW - 80_000 })], NOW).check.venue.fills, 3, "a bot's stop on its own market is its own");
  assert.equal(runFact({ ...bot, own: { coins: null, fills: 3, fees: 0.2 } }, fills, NOW, [bot], NOW - 110_000).check.match, null, "older than the fills read: not checked");
});

test("an order's run: by its child, by a TWAP's key, by a scale's operation", () => {
  const scale = run({ id: "scale-1", kind: "scale", tag: "cloid:0x72786e7363616c65aabbccddeeff00", children: [] });
  const twap = run({ id: "twap-1", kind: "twap", tag: "key:twap:BTC:42", children: [] });
  const runs = [run(), scale, twap];
  assert.equal(runOfOrder(runs, cloid(2), "BTC", NOW).id, "chase-1");
  assert.equal(runOfOrder(runs, "twap:BTC:42", "BTC", NOW).id, "twap-1");
  assert.equal(runOfOrder(runs, "0x72786e7363616c65aabbccddeeff0003", "BTC", NOW).id, "scale-1");
  assert.equal(runOfOrder(runs, "oid:BTC:5", "BTC", NOW), null);
});

test("the CSV: the run's fills, oldest first, every cell plain", () => {
  const csv = runCsv(run(), [fill({ time: NOW - 50_000 }), fill(), fill({ key: "oid:BTC:5" })]);
  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^time_utc,run,algorithm,market,order,maker,side,price,size,fee_hyperliquid_usdc,fee_rxn_usdc$/);
  assert.ok(lines[1].startsWith(new Date(NOW - 100_000).toISOString()));
  assert.ok(lines[1].includes(",yes,buy,99990,0.004,"));
});

test("a TWAP's slices as Hyperliquid cuts them: every 30 s, caught up three at most, the last takes the rest", () => {
  assert.equal(twapSlices(5), 10);
  assert.equal(twapSlices(0), 0);
  assert.equal(twapDue(NOW, 0, NOW), true, "the first at once");
  assert.equal(twapDue(NOW, 1, NOW + TWAP_SLICE_MS - 1), false);
  assert.equal(twapDue(NOW, 1, NOW + TWAP_SLICE_MS), true);
  assert.equal(twapSlice({ total: 1, filled: 0, slices: 10, made: 0, szDecimals: 4 }), 0.1);
  /* nothing filled for four slices: the fifth catches up — three slices' worth at most */
  assert.equal(twapSlice({ total: 1, filled: 0, slices: 10, made: 4, szDecimals: 4 }), 0.1666);
  assert.equal(twapSlice({ total: 1, filled: 0, slices: 10, made: 8, szDecimals: 4 }), 0.3, "three slices' worth at most");
  assert.equal(twapSlice({ total: 1, filled: 0.55, slices: 10, made: 9, szDecimals: 4 }), 0.45, "the last takes what is left");
  assert.equal(twapSlice({ total: 1, filled: 1, slices: 10, made: 9, szDecimals: 4 }), 0);
});

test("practice's plan as the live ticket counts it: a chase at its worst price, a TWAP as a market order with no RXN fee", () => {
  const rates = { taker: 0.00045, maker: 0.00015, rxnTaker: 0.0002, rxnMaker: 0.0001 };
  const rest = paperEstimate({ kind: "chase", side: "long", mid: 100_000, worst: 101_000, take: false, slippageBps: null, rates });
  assert.equal(rest.average, 101_000);
  assert.equal(rest.taken, 0);
  assert.ok(Math.abs(rest.slippageBps - 100) < 1e-9);
  assert.ok(Math.abs(rest.exchangeBps - 1.5 * 1.01) < 1e-9);
  assert.ok(Math.abs(rest.rxnBps - 1 * 1.01) < 1e-9, "RXN's algorithm rate on what rests");
  const take = paperEstimate({ kind: "chase", side: "short", mid: 100_000, worst: 99_000, take: true, slippageBps: null, rates });
  assert.equal(take.taken, 1);
  assert.ok(Math.abs(take.rxnBps - 2 * 0.99) < 1e-9, "with «take», all of it at the taker's");
  const twap = paperEstimate({ kind: "twap", side: "short", mid: 100_000, worst: null, take: false, slippageBps: 3, rates });
  assert.equal(twap.rxnBps, 0, "a TWAP carries no RXN fee");
  assert.equal(twap.average, 100_000 * (1 - 3 / 10_000));
  assert.equal(paperEstimate({ kind: "chase", side: "long", mid: 0, worst: 1, take: false, slippageBps: null, rates }), null);
});

test("a ladder's nearest rung alone filled, at its own price: as planned — not dearer than the ladder's average", () => {
  const op = "0x72786e7363616c65aabbccddeeff00";
  const scale = run({ id: "scale-1", kind: "scale", page: false, tag: `cloid:${op}`, plan: { coins: 0.03, usd: null, worst: 99_000, mid: 100_000, minutes: null, takeAfterMs: null, rungs: 3, estimate: { average: 98_000, taken: 0, slippageBps: 0, exchangeBps: 1.47, rxnBps: 0.98 } }, children: [99_000, 98_000, 97_000].map((price, i) => ({ id: `${op}0${i}`, at: NOW - 100_000, price, coins: 0.01, how: "rest" })) });
  const f = runFact(scale, [fill({ key: `${op}00`, price: 99_000, size: 0.01, fee: 0.1485, builderFee: 0.099 })], NOW);
  assert.equal(f.planned, 99_000, "the filled rung's own price");
  assert.ok(Math.abs(f.diff.bps) < 0.1, `as planned, give or take the fees: ${f.diff.bps}`);
  assert.ok(f.vsMid.bps < 0, "and 100 bps under the middle at the start, said apart");
});

test("a TWAP's slices against Hyperliquid's own executed size: equal, or said as not", () => {
  const twap = run({ id: "twap-1", kind: "twap", side: "short", page: false, state: "done", endedAt: NOW - 1_000, children: [{ id: "twap:BTC:42", at: NOW - 120_000, price: null, coins: 0.02, how: "take" }], tag: "key:twap:BTC:42", plan: { ...run().plan, coins: 0.02, worst: null, minutes: 5 } });
  const slices = [fill({ key: "twap:BTC:42", side: "sell", size: 0.01, crossed: true }), fill({ key: "twap:BTC:42", side: "sell", size: 0.01, crossed: true, time: NOW - 60_000 })];
  const same = runFact({ ...twap, own: { coins: 0.02, fills: null, fees: null } }, slices, NOW);
  assert.deepEqual([same.check.counted, same.check.countedSame, same.check.match], [0.02, true, true]);
  const short = runFact({ ...twap, own: { coins: 0.02, fills: null, fees: null } }, slices.slice(0, 1), NOW);
  assert.deepEqual([short.check.countedSame, short.check.match], [false, false], "a slice's fill not read, or lost: said");
  assert.equal(runFact({ ...twap, own: null }, slices, NOW).check.match, null, "Hyperliquid's history not read: nothing to check against");
});

test("a chase whose rest went at the market without its mark: its orders' fills fall short of its own count — said, not «=»", () => {
  /* 0.1 BTC: 0.06 rested and filled under its mark, 0.04 «take» went with a random cloid */
  const chase = run({ state: "done", endedAt: NOW - 10_000, plan: { ...run().plan, coins: 0.1 }, own: { coins: 0.1, fills: null, fees: null } });
  const fills = [fill({ size: 0.03 }), fill({ key: cloid(2), size: 0.03, time: NOW - 80_000 }), fill({ key: "0xabcdefabcdefabcdefabcdefabcdef00", by: null, size: 0.04, crossed: true, time: NOW - 11_000 })];
  const f = runFact(chase, fills, NOW);
  assert.equal(f.check.marked, true, "its marked orders are all in the journal");
  assert.equal(f.check.counted, 0.1);
  assert.equal(f.check.countedSame, false);
  assert.equal(f.check.match, false, "never «=» while the take is missing");
  assert.equal(runFact({ ...chase, state: "running", endedAt: null, alive: NOW - 1_000 }, fills, NOW).check.match, true, "running: its count may lag its fills — checked at its end");
});

test("a chase's mark counts to a minute past its end: a later chase of another device or an agent is never its own", () => {
  const ended = run({ state: "done", endedAt: NOW - 100_000 });
  const fills = [fill(), fill({ key: cloid(2), time: NOW - 100_000 + TAG_GRACE_MS + 1_000, size: 0.006 }), fill({ key: cloid(8), time: NOW - 100_000 + TAG_GRACE_MS + 5_000, size: 0.5 })];
  const f = runFact(ended, fills, NOW);
  assert.equal(f.check.venue.fills, 2, "its own late order counts; another device's chase after its window does not");
  assert.equal(f.check.match, true);
  assert.equal(runOfOrder([ended], cloid(8), "BTC", NOW - 100_000 + TAG_GRACE_MS + 5_000), null, "«Open its run» never opens another's");
  assert.equal(runOfOrder([ended], cloid(2), "BTC", NOW).id, "chase-1", "its own order, by its child");
});

test("a grid with more orders than the journal keeps: its fact by its own mark, checked against its own count", () => {
  const tag = "0x72786e67726964a1b2c3";
  const children = Array.from({ length: CHILDREN_KEPT }, (_, i) => ({ id: `${tag}${String(i).padStart(10, "0")}00`, at: NOW - 100_000 + i, price: 100_000, coins: 0.001, how: "rest" }));
  const grid = run({ id: "grid-1", kind: "grid", page: false, tag: `cloid:${tag}`, children, own: { coins: null, fills: 3, fees: null } });
  const older = `${tag}99999999990000`.slice(0, 34);
  const fills = [fill({ key: children[0].id, size: 0.001 }), fill({ key: children[1].id, size: 0.001 }), fill({ key: older, size: 0.001 })];
  const f = runFact(grid, fills, NOW);
  assert.equal(f.fact.fills, 3, "its first orders, let go from the journal, still count by its mark");
  assert.equal(f.check.mine.from, "own");
  assert.equal(f.check.match, true);
});

test("a chase that ended with its order left resting: a fill of that order an hour on is its child, not a «≠» against its count", () => {
  /* 0.1 BTC: 0.095 filled by its end, the rest (under $10) left resting — it filled an hour later */
  const chase = run({ state: "done", endedAt: NOW - 3_600_000, alive: NOW - 3_600_000, at: NOW - 3_700_000, plan: { ...run().plan, coins: 0.1 }, own: { coins: 0.095, fills: null, fees: null }, children: [{ id: cloid(1), at: NOW - 3_700_000, price: 99_990, coins: 0.1, how: "rest" }] });
  const fills = [fill({ size: 0.095, time: NOW - 3_650_000 }), fill({ size: 0.005, time: NOW - 60_000 })];
  const f = runFact(chase, fills, NOW);
  assert.ok(Math.abs(f.fact.coins - 0.1) < 1e-12, "its fact has the late fill: it is its own order's");
  assert.equal(f.check.countedSame, true, "its count is set beside its fills up to its end");
  assert.equal(f.check.match, true);
  /* interrupted: up to its last word and a minute */
  const cut = run({ state: "interrupted", endedAt: null, alive: NOW - 3_600_000, at: NOW - 3_700_000, interruptions: 1, own: { coins: 0.095, fills: null, fees: null }, children: chase.children });
  assert.equal(runFact(cut, fills, NOW).check.countedSame, true);
  assert.equal(runFact({ ...chase, own: { coins: 0.09, fills: null, fees: null } }, fills, NOW).check.countedSame, false, "a count its fills to its end do not make is still said");
});

test("a chase whose rest was taken under its own mark: 0.06 rested, 0.04 taken — the whole of it, 60 % maker, the check equal", () => {
  const chase = run({
    state: "done",
    endedAt: NOW - 10_000,
    plan: { ...run().plan, coins: 0.1 },
    own: { coins: 0.1, fills: null, fees: null },
    children: [
      { id: cloid(1), at: NOW - 119_000, price: 99_990, coins: null, how: "rest" },
      { id: cloid(2), at: NOW - 12_000, price: null, coins: null, how: "take" },
    ],
  });
  const fills = [fill({ size: 0.06, crossed: false }), fill({ key: cloid(2), size: 0.04, price: 100_020, crossed: true, time: NOW - 11_500, fee: 0.18, builderFee: 0.08 })];
  const f = runFact(chase, fills, NOW);
  assert.ok(Math.abs(f.fact.coins - 0.1) < 1e-12, "the take's fill is the run's: 0.1 of 0.1");
  assert.equal(f.done, 1);
  assert.ok(Math.abs(f.maker - 0.6) < 1e-12, "60 % rested as a maker, 40 % took");
  assert.equal(f.check.marked, true, "the take carries the chase's tag: its fill is the venue's by the mark too");
  assert.equal(f.check.countedSame, true);
  assert.equal(f.check.match, true);
  assert.equal(f.moves, 0, "the take is no move");
  assert.ok(Math.abs(f.fact.exchangeUsd + f.fact.rxnUsd - (0.059994 + 0.039996 + 0.18 + 0.08)) < 1e-9, "every fee, the take's too");
});
