import assert from "node:assert/strict";
import test from "node:test";

import { actionOf, ARENA, arenaTable, DAY_MS, dayOf, daysOf, feedOf, rowOf, seasonAt, seasonDays, seasonOf, sortinoOf, tableSummary } from "./arena.ts";

const M = 1_000_000;
const FIRST = Date.parse(`${ARENA.firstSeason}T00:00:00Z`);

/** A day of an agent, in dollars. */
const day = (iso, d = {}) => ({
  day: iso,
  fills: d.fills ?? 0,
  closes: d.closes ?? 0,
  netMicro: Math.round((d.net ?? 0) * M),
  feesMicro: Math.round((d.fees ?? 0) * M),
  fundingMicro: Math.round((d.funding ?? 0) * M),
  highMicro: Math.round((d.high ?? Math.max(0, d.net ?? 0)) * M),
  lowMicro: Math.round((d.low ?? Math.min(0, d.net ?? 0)) * M),
  drawdownMicro: Math.round((d.dd ?? Math.max(0, -(d.net ?? 0))) * M),
  budgetMicro: Math.round((d.budget ?? 100) * M),
  stops: d.stops ?? 0,
  liquidations: d.liq ?? 0,
  orders: d.orders ?? d.fills ?? 0,
});
const entry = (agent, days, o = {}) => ({ agent, league: o.league ?? "live", accounts: o.accounts ?? 2, unread: o.unread ?? 0, days, runners: o.runners ?? 2, exposure: o.exposure ?? 3, openMicro: o.open ?? 0, unvalued: o.unvalued ?? 0, left: o.left ?? 0 });

test("the season: four weeks from a Monday, the first on ARENA.firstSeason, each the moment the one before ends", () => {
  assert.equal(new Date(FIRST).getUTCDay(), 1, "a Monday");
  assert.equal(seasonAt(FIRST - 1), null, "nothing before season 1");
  const s1 = seasonAt(FIRST + 5 * DAY_MS + 3_600_000);
  assert.deepEqual(s1, { n: 1, from: FIRST, to: FIRST + 28 * DAY_MS, through: FIRST + 5 * DAY_MS + 3_600_000, day: 6, days: 28, ended: false });
  const s2 = seasonAt(FIRST + 28 * DAY_MS);
  assert.equal(s2.n, 2);
  assert.equal(s2.from, FIRST + 28 * DAY_MS);
  assert.equal(s2.day, 1);
  const over = seasonOf(1, FIRST + 40 * DAY_MS);
  assert.equal(over.ended, true);
  assert.equal(over.through, over.to, "an ended season is counted to its end");
  assert.equal(over.day, 28);
  assert.equal(seasonOf(3, FIRST), null, "a season that has not started");
  assert.equal(seasonOf(0, FIRST), null);
  assert.equal(seasonDays(s1).length, 6, "five whole days and today");
  assert.equal(seasonDays(over).length, 28);
  assert.equal(dayOf(FIRST), ARENA.firstSeason);
});

test("a row: net after fees and funding over the average budget at work; the fall carried across days; fills a day at work", () => {
  const r = rowOf(
    entry("a", [
      day("2026-11-02", { fills: 4, closes: 2, net: 12, fees: 3, funding: -1, high: 15, low: -2, dd: 4, budget: 100 }),
      day("2026-11-03", { fills: 6, closes: 3, net: -20, fees: 4, funding: 0.5, high: 1, low: -24, dd: 25, budget: 100, stops: 2 }),
      day("2026-11-04", { fills: 0, net: 0, budget: 200 }),
    ]),
  );
  assert.equal(r.netMicro, -8 * M);
  assert.equal(r.feesMicro, 7 * M);
  assert.equal(r.fundingMicro, -0.5 * M);
  assert.equal(r.fills, 10);
  assert.equal(r.closes, 5);
  assert.equal(r.daysAtWork, 3);
  assert.equal(r.daysTraded, 2);
  assert.equal(r.budgetMicro, Math.round((400 / 3) * M), "the average of 100, 100 and 200");
  assert.equal(r.returnBps, Math.round((-8 / (400 / 3)) * 10_000));
  // Top 15 on day one; day two starts at 12 and falls to 12 − 24 = −12: 27 from the top.
  assert.equal(r.drawdownMicro, 27 * M);
  assert.equal(r.fillsPerDay, 10 / 3);
  // Before fees the result was −8 + 7 = −1: fees seven times it.
  assert.equal(r.feeShareBps, 70_000);
  assert.equal(r.stops, 2);
  assert.equal(r.standing, "ranked");
  assert.equal(r.proof, "read");
});

test("a row with nothing: no budget, no result, no Sortino — never a zero that reads as a result", () => {
  const r = rowOf(entry("idle", [], { accounts: 0, runners: 0, exposure: null }));
  assert.equal(r.returnBps, null);
  assert.equal(r.drawdownBps, null);
  assert.equal(r.fillsPerDay, null);
  assert.equal(r.sortino, null);
  assert.equal(r.feeShareBps, 0);
  assert.equal(r.proof, "none");
  assert.equal(r.standing, "new");
  const feesOnly = rowOf(entry("fees", [day("2026-11-02", { fills: 2, net: -1, fees: 1, budget: 50 })]));
  assert.equal(feesOnly.feeShareBps, null, "no result before fees: no share");
});

test("Sortino: the mean over the losing days' spread, never under the floor — the quality table's rule", () => {
  assert.equal(sortinoOf([]), null);
  assert.equal(sortinoOf([0.02, 0.01]), 0.015 / ARENA.downsideFloor, "no losing day: the floor");
  const r = [0.05, -0.04, 0.03, -0.02];
  const mean = 0.02 / 4;
  const down = Math.sqrt((0.04 ** 2 + 0.02 ** 2) / 4);
  assert.ok(Math.abs(sortinoOf(r) - mean / down) < 1e-12);
  const row = rowOf(entry("s", [day("2026-11-02", { fills: 1, net: 5, budget: 100 }), day("2026-11-03", { fills: 1, net: -4, budget: 100 }), day("2026-11-04", { fills: 1, net: 3, budget: 50 })]));
  const rs = [0.05, -0.04, 0.06];
  assert.ok(Math.abs(row.sortino - sortinoOf(rs)) < 1e-12, "each day's net over that day's budget");
});

test("who is ranked: orders not fills, two runners, a budget worth the name, what a run held — partial stays ranked and says so", () => {
  const nine = rowOf(entry("nine", [day("2026-11-02", { fills: 40, orders: ARENA.minOrders - 1, net: 50 })]));
  assert.deepEqual([nine.standing, nine.why], ["new", "orders"], "forty fills of nine orders are nine orders");
  const enough = rowOf(entry("ten", [day("2026-11-02", { fills: ARENA.minOrders, net: 50 })]));
  assert.deepEqual([enough.standing, enough.why], ["ranked", null]);
  assert.deepEqual(rowOf(entry("one", [day("2026-11-02", { fills: 30, net: 50 })], { runners: 1 })).why, "runners");
  assert.deepEqual(rowOf(entry("tiny", [day("2026-11-02", { fills: 30, net: 50, budget: ARENA.minBudgetUsd - 1 })])).why, "budget");
  const over = rowOf(entry("lev", [day("2026-11-02", { fills: 40, net: 90 })], { exposure: ARENA.maxExposure + 0.1 }));
  assert.deepEqual([over.standing, over.why, over.place], ["over", "exposure", null]);
  assert.equal(rowOf(entry("nan", [day("2026-11-02", { fills: 40, net: 90 })], { exposure: Number.NaN })).standing, "over", "an exposure that is not a number is never under the ceiling");
  assert.equal(rowOf(entry("none", [day("2026-11-02", { fills: 40, net: 90 })], { exposure: null })).standing, "ranked", "held nothing: nothing over");
  const partial = rowOf(entry("p", [day("2026-11-02", { fills: 20, net: 1 })], { accounts: 4, unread: 1 }));
  assert.deepEqual([partial.standing, partial.proof, partial.unread], ["ranked", "partial", 1]);
  assert.equal(rowOf(entry("u", [day("2026-11-02", { fills: 20, net: 1 })], { unvalued: 1 })).proof, "partial", "an open part with no price");
});

test("what it still holds counts: the open part at the price now, in the result and in the fall", () => {
  const closed = rowOf(entry("c", [day("2026-11-02", { fills: 20, net: 30, high: 30, low: 0, dd: 0, budget: 100 })]));
  const holding = rowOf(entry("h", [day("2026-11-02", { fills: 20, net: 30, high: 30, low: 0, dd: 0, budget: 100 })], { open: -80 * M }));
  assert.equal(closed.netMicro, 30 * M);
  assert.equal(holding.netMicro, -50 * M);
  assert.equal(holding.openMicro, -80 * M);
  assert.equal(holding.returnBps, -5_000);
  assert.equal(holding.drawdownMicro, 80 * M, "from the top of 30 to −50");
  assert.ok(holding.sortino < closed.sortino);
});

test("days from hours: several accounts an hour add up; the top, bottom and fall run on hour by hour", () => {
  const H = 3_600_000;
  const t0 = Date.parse("2026-11-03T00:00:00Z");
  const hour = (at, o) => ({ at, fills: 1, closes: 0, orders: 1, netMicro: 0, feesMicro: 0, fundingMicro: 0, highMicro: 0, lowMicro: 0, stops: 0, liquidations: 0, ...o });
  const days = daysOf(
    [
      hour(t0 + H, { netMicro: 10 * M, highMicro: 12 * M, lowMicro: -1 * M }),
      hour(t0 + H, { netMicro: -4 * M, highMicro: 0, lowMicro: -5 * M, stops: 1 }),
      hour(t0 + 3 * H, { netMicro: -20 * M, highMicro: 1 * M, lowMicro: -22 * M, orders: 0 }),
      hour(t0 + DAY_MS + H, { netMicro: 5 * M, highMicro: 5 * M }),
    ],
    new Map([["2026-11-03", 100 * M], ["2026-11-04", 100 * M], ["2026-11-05", 50 * M]]),
    [t0, t0 + DAY_MS, t0 + 2 * DAY_MS],
  );
  assert.deepEqual(days.map((d) => d.day), ["2026-11-03", "2026-11-04", "2026-11-05"], "a day with a budget at work and no hour is a day at work");
  const [d1, d2, d3] = days;
  assert.deepEqual([d1.fills, d1.orders, d1.stops, d1.netMicro], [3, 2, 1, -14 * M]);
  // Hour one: tops 12 + 0, bottoms −1 − 5, net 6; hour three from 6: top 7, bottom −16, net −14.
  assert.deepEqual([d1.highMicro, d1.lowMicro, d1.drawdownMicro], [12 * M, -16 * M, 28 * M]);
  assert.deepEqual([d2.netMicro, d2.highMicro], [5 * M, 5 * M]);
  assert.deepEqual([d3.fills, d3.budgetMicro], [0, 50 * M]);
});

test("the table: ranked by result on the budget, losses with them; then too new, then over the ceiling; places only for the ranked", () => {
  const rows = arenaTable("live", [
    entry("loser", [day("2026-11-02", { fills: 12, net: -30, budget: 100 })]),
    entry("over", [day("2026-11-02", { fills: 90, net: 500, budget: 100 })], { exposure: 20 }),
    entry("fresh", [day("2026-11-02", { fills: 3, net: 80, budget: 100 })]),
    entry("winner", [day("2026-11-02", { fills: 30, net: 25, budget: 100 })]),
    entry("big", [day("2026-11-02", { fills: 11, net: 50, budget: 400 })]),
    entry("idle", [], { accounts: 0, runners: 0, exposure: null }),
  ]);
  assert.deepEqual(
    rows.map((r) => [r.agent, r.place, r.standing]),
    [
      ["winner", 1, "ranked"],
      ["big", 2, "ranked"],
      ["loser", 3, "ranked"],
      ["fresh", null, "new"],
      ["idle", null, "new"],
      ["over", null, "over"],
    ],
  );
  assert.deepEqual(tableSummary(rows), { ranked: 3, up: 2, down: 1, leader: "winner" });
  assert.deepEqual(tableSummary([]), { ranked: 0, up: 0, down: 0, leader: null });
});

test("the leagues are never mixed: a table refuses another league's entry, and the same agent twice", () => {
  assert.throws(() => arenaTable("live", [entry("a", []), entry("b", [], { league: "practice" })]), /never mixed/);
  assert.throws(() => arenaTable("practice", [entry("a", [])]), /never mixed/);
  assert.throws(() => arenaTable("both", []), /no league/);
  assert.throws(() => arenaTable("live", [entry("a", []), entry("a", [])]), /twice/);
  const practice = arenaTable("practice", [entry("paper", [day("2026-11-02", { fills: 30, net: 900 })], { league: "practice" })]);
  assert.equal(practice[0].league, "practice");
  assert.equal(practice[0].place, 1);
});

test("an action from the position before the order and what it traded", () => {
  const a = (start, delta, o = {}) => actionOf({ start, delta, close: false, protective: null, liquidation: false, closedPnlMicro: 0, ...o });
  assert.deepEqual(a(0, 1), { action: "open", long: true });
  assert.deepEqual(a(null, -2), { action: "open", long: false });
  assert.deepEqual(a(1, 1), { action: "add", long: true });
  assert.deepEqual(a(-1, -0.5), { action: "add", long: false });
  assert.deepEqual(a(2, -1), { action: "reduce", long: true });
  assert.deepEqual(a(2, -2), { action: "close", long: true });
  assert.deepEqual(a(-2, 2), { action: "close", long: false });
  assert.deepEqual(a(1, -3), { action: "flip", long: false });
  assert.deepEqual(a(2, -2, { protective: "exit", closedPnlMicro: -5 }), { action: "stop", long: true });
  assert.deepEqual(a(2, -2, { protective: "exit", closedPnlMicro: 5 }), { action: "take", long: true });
  assert.deepEqual(a(-2, 2, { protective: "guard", closedPnlMicro: 3 }), { action: "stop", long: false });
  assert.deepEqual(a(2, -2, { liquidation: true }), { action: "liquidation", long: true });
  assert.deepEqual(a(3, -1, { close: true }), { action: "reduce", long: true });
  assert.deepEqual(a(3, -3, { close: true }), { action: "close", long: true });
});

test("the feed: one line an order, its fills summed, the PnL of a close after fees in the agent's share, newest first, no account", () => {
  const base = { agent: "trend-rider", account: "0xAbC0000000000000000000000000000000000001", coin: "BTC", start: 0, pnlMicro: 0, feeMicro: 0, share: 1, close: false, protective: null, liquidation: false };
  const fills = [
    { ...base, order: "11", at: 1_000, side: "B", sz: 0.01, px: 100_000, feeMicro: 450_000 },
    { ...base, order: "11", at: 1_001, side: "B", sz: 0.01, px: 100_010, start: 0.01, feeMicro: 450_000 },
    { ...base, order: "12", at: 5_000, side: "A", sz: 0.02, px: 101_000, start: 0.02, pnlMicro: 19_800_000, feeMicro: 900_000, protective: "exit" },
    { ...base, agent: "other", order: "77", at: 3_000, side: "A", sz: 2, px: 10, start: 4, pnlMicro: -1_000_000, feeMicro: 5_000, share: 0.5, close: true },
    { ...base, order: "bad", at: 9_000, side: "B", sz: 0, px: 1 },
  ];
  const feed = feedOf(fills);
  assert.deepEqual(
    feed.map((e) => [e.agent, e.action, e.long, e.fills, e.notionalMicro, e.pnlMicro]),
    [
      ["trend-rider", "take", true, 1, 2_020_000_000, 18_900_000],
      ["other", "reduce", true, 1, 10_000_000, -1_005_000],
      ["trend-rider", "open", true, 2, 2_000_100_000, null],
    ],
  );
  assert.ok(feed.every((e) => !("account" in e)), "no line names an account");
  assert.ok(feed.every((e) => e.runs === 1));
  assert.equal(feedOf(fills, 1).length, 1);
});

test("the feed: the same step of one agent on one market in one minute, on several accounts, is one line with its runs", () => {
  const one = (account, at, o = {}) => ({ agent: "trend-rider", account, order: `${account}${at}`, at, coin: "BTC", side: "B", sz: 0.01, px: 100_000, start: 0, pnlMicro: 0, feeMicro: 0, share: 1, close: false, protective: null, liquidation: false, ...o });
  const feed = feedOf([one("0x1", 60_000), one("0x2", 61_000), one("0x3", 62_000, { side: "A" }), one("0x4", 125_000)]);
  assert.deepEqual(
    feed.map((e) => [e.action, e.long, e.runs, e.notionalMicro, e.at]),
    [
      ["open", true, 1, 1_000_000_000, 125_000],
      ["open", false, 1, 1_000_000_000, 62_000],
      ["open", true, 2, 2_000_000_000, 61_000],
    ],
  );
});
