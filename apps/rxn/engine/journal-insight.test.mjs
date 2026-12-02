import { test } from "node:test";
import assert from "node:assert/strict";

import {
  addedToLoser,
  afterLossIds,
  breakMap,
  breakSummary,
  CSV_HEAD,
  filterSet,
  filterTrades,
  INSIGHT,
  insightCuts,
  insightRulesOf,
  insightWeeks,
  journalCsv,
  localHourOf,
  localWeekdayOf,
  moneyLeaks,
  NO_FILTER,
  NO_RULES,
  sizeUsdOf,
  trendAlignment,
} from "./journal-insight.ts";
import { dayBounds } from "./day-limit.ts";
import { LOSS_OVER_RISK } from "./journal-book.ts";
import { RULES_DEFAULT, weekBounds } from "./plan.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/* Monday 2026-11-23, 00:00 UTC; the device in UTC unless a test says otherwise. */
const MON = Date.UTC(2026, 10, 23);
const UTC = 0;
/* Kyiv in winter: two hours ahead — `getTimezoneOffset` says −120. */
const KYIV = -120;

let seq = 0;
/** A closed trade: opened at `at`, held `held` ms, `net` after costs; the rest plain unless given. */
function trade(at, net, over = {}) {
  seq += 1;
  const held = over.held ?? 10 * MIN;
  return {
    id: over.id ?? `t${seq}`,
    coin: over.coin ?? "BTC",
    side: over.side ?? "long",
    openedAt: at,
    closedAt: at + held,
    net,
    price: over.price ?? net + 1,
    fees: over.fees ?? 1,
    feeApp: over.feeApp === undefined ? 0.25 : over.feeApp,
    funding: over.funding ?? 0,
    funded: over.funded ?? true,
    peak: over.peak ?? 0.01,
    entry: over.entry ?? 50_000,
    exit: over.exit ?? 50_100,
    end: over.end ?? "close",
    plan: over.plan ?? null,
    levels: over.levels ?? [],
    fills: over.fills ?? [],
    tags: over.tags ?? [],
    trend: over.trend ?? null,
  };
}

test("the local hour and weekday of the open follow the device's offset", () => {
  /* Sunday 23:30 UTC is Monday 01:30 in Kyiv. */
  const at = MON - 30 * MIN;
  assert.equal(localHourOf(at, UTC), 23);
  assert.equal(localWeekdayOf(at, UTC), 7);
  assert.equal(localHourOf(at, KYIV), 1);
  assert.equal(localWeekdayOf(at, KYIV), 1);
  assert.equal(localWeekdayOf(at, () => KYIV), 1);
});

test("insightCuts: by market, side, hour, weekday, how long and how large — each a count, the share in profit, the result", () => {
  const trades = [
    trade(MON + 9 * HOUR, 10, { coin: "ETH", side: "short", held: 30_000 }),
    trade(MON + 9 * HOUR + 5 * MIN, -4, { coin: "ETH", held: 3 * MIN, peak: 1, entry: 3_000 }),
    trade(MON + DAY + 14 * HOUR, -6, { held: 2 * HOUR, peak: 0.2, entry: 50_000 }),
    trade(MON + 2 * DAY + 14 * HOUR, 2, { held: 2 * DAY }),
  ];
  const c = insightCuts(trades, UTC);
  assert.equal(c.count, 4);
  assert.equal(c.net, 2);
  assert.equal(c.perTrade, 0.5);
  assert.deepEqual(
    c.coin.map((x) => [x.key, x.count, x.net, x.winShare]),
    [
      ["BTC", 2, -4, 0.5],
      ["ETH", 2, 6, 0.5],
    ],
  );
  assert.deepEqual(c.side.map((x) => [x.key, x.count, x.net]), [["long", 3, -8], ["short", 1, 10]]);
  assert.equal(c.hour.length, 24);
  assert.deepEqual([c.hour[9].count, c.hour[9].net, c.hour[14].count, c.hour[14].net, c.hour[0].count], [2, 6, 2, -4, 0]);
  assert.equal(c.weekday.length, 7);
  assert.deepEqual(c.weekday.map((d) => d.count), [2, 1, 1, 0, 0, 0, 0]);
  /* Under a minute; 1–5 min; 1–4 h; past a day. */
  assert.deepEqual(c.length.map((x) => [x.from, x.to, x.count]), [[0, MIN, 1], [MIN, 5 * MIN, 1], [HOUR, 4 * HOUR, 1], [DAY, null, 1]]);
  /* $500 (0.01 × 50 000) twice; $3 000; $10 000. */
  assert.deepEqual(c.size.map((x) => [x.from, x.to, x.count]), [[500, 1_000, 2], [1_000, 5_000, 1], [10_000, 50_000, 1]]);
});

test("insightCuts: the longest runs, how long profits and losses were held, the costs apart and their share of the price's result", () => {
  const t = [1, 2, -1, -1, -1, 3, 0, 4].map((net, i) => trade(MON + i * HOUR, net, { held: (i + 1) * MIN, price: net + 1, fees: 1, feeApp: 0.2, funding: i === 7 ? 0.5 : 0 }));
  const c = insightCuts(t, UTC);
  assert.deepEqual(c.runs, { wins: 2, losses: 3 });
  /* Profits held 1, 2, 6, 8 min — the median 4; losses 3, 4, 5 — 4. */
  assert.deepEqual(c.held, { win: 4 * MIN, loss: 4 * MIN });
  /* Price 7 + 8 = 15; fees 8, of which the app's 1.6; funding +0.5; costs 7.5 — half of what the price gave. */
  assert.deepEqual(c.costs, { price: 15, venue: 6.4, app: 1.6, funding: 0.5, total: 7.5, share: 0.5 });
  /* Demo: no app fee known; a price result at or under zero: no share. */
  const demo = insightCuts([trade(MON, -2, { price: -1, fees: 1, feeApp: null })], UTC);
  assert.equal(demo.costs.app, null);
  assert.equal(demo.costs.venue, 1);
  assert.equal(demo.costs.share, null);
  /* How many trades' funding was read whole: the rest count it as 0, and the page says how many. */
  assert.equal(c.fundingRead, 8);
  const part = insightCuts([trade(MON, 1), trade(MON + HOUR, 2, { funded: false }), trade(MON + 2 * HOUR, 3, { funded: false })], UTC);
  assert.deepEqual([part.fundingRead, part.count], [1, 3]);
});

test("insightCuts: the reasons — a trade counted under each it was marked with, the most marked first", () => {
  const c = insightCuts([trade(MON, 3, { tags: ["breakout", "target"] }), trade(MON + HOUR, -2, { tags: ["breakout", "fear"] }), trade(MON + 2 * HOUR, 1)], UTC);
  assert.deepEqual(c.tag.map((x) => [x.key, x.count, x.net]), [["breakout", 2, 1], ["fear", 1, -2], ["target", 1, 3]]);
});

test("addedToLoser: an add under a long's average or over a short's — not an add in profit, not a re-entry after flat", () => {
  const f = (t, side, sz, px) => ({ t, side, sz, px, fee: 0 });
  assert.equal(addedToLoser({ fills: [f(1, "buy", 1, 100), f(2, "buy", 1, 98), f(3, "sell", 2, 101)] }), true);
  assert.equal(addedToLoser({ fills: [f(1, "buy", 1, 100), f(2, "buy", 1, 102), f(3, "sell", 2, 103)] }), false);
  assert.equal(addedToLoser({ fills: [f(1, "sell", 1, 100), f(2, "sell", 1, 101), f(3, "buy", 2, 99)] }), true);
  assert.equal(addedToLoser({ fills: [f(1, "sell", 1, 100), f(2, "sell", 1, 99), f(3, "buy", 2, 98)] }), false);
  assert.equal(addedToLoser({ fills: [f(1, "buy", 1, 100), f(2, "sell", 1, 99)] }), false);
  /* Order does not matter: the fills are read by time. */
  assert.equal(addedToLoser({ fills: [f(3, "sell", 2, 101), f(2, "buy", 1, 98), f(1, "buy", 1, 100)] }), true);
});

test("afterLossIds: opened within 15 minutes of a losing trade's close, on any market", () => {
  const a = trade(MON, -5, { held: 10 * MIN, id: "a" });
  const b = trade(MON + 20 * MIN, 3, { coin: "ETH", id: "b" }); // 10 min after a's close
  const c = trade(MON + 31 * MIN, -1, { id: "c" }); // after b, a profit: 1 min after b's close, 21 after a's
  const d = trade(MON + 41 * MIN + 30_000, 2, { id: "d" }); // c closed at 41 min: 30 s after
  const e = trade(MON + 2 * HOUR, 1, { id: "e" });
  assert.deepEqual([...afterLossIds([a, b, c, d, e])].sort(), ["b", "d"]);
  assert.equal(INSIGHT.afterLossMs, 15 * MIN);
});

/* Forty trades over three weeks: right after a loss the person loses; on Fridays too; DOGE too. */
function account() {
  const out = [];
  for (let i = 0; i < 40; i += 1) {
    const day = Math.floor(i / 2);
    const at = MON - 14 * DAY + day * DAY + (i % 2 ? 15 : 10) * HOUR;
    const friday = localWeekdayOf(at, UTC) === 5;
    const coin = i % 8 === 3 ? "DOGE" : i % 3 ? "BTC" : "ETH";
    const net = friday ? -9 : coin === "DOGE" ? -5 : i % 4 === 0 ? -3 : 6;
    out.push(trade(at, net, { coin, id: `a${i}`, held: 20 * MIN }));
  }
  /* Five quick trades each opened two minutes after one of the losses above: all lose. */
  const losses = out.filter((t) => t.net < 0).slice(0, 5);
  for (const [k, l] of losses.entries()) out.push(trade(l.closedAt + 2 * MIN, -7, { coin: "SOL", id: `r${k}`, held: 3 * MIN }));
  return out;
}

test("moneyLeaks: under 30 trades it names nothing and says how many more it needs", () => {
  const few = account().slice(0, 12);
  const l = moneyLeaks(few, UTC);
  assert.deepEqual([l.count, l.from, l.need, l.leaks.length], [12, 30, 18, 0]);
});

test("moneyLeaks: one costliest group of each kind — how, when, what — by dollars, each with the result without it and its worst trades", () => {
  const all = account();
  const l = moneyLeaks(all, UTC);
  assert.equal(l.need, 0);
  const total = all.reduce((a, t) => a + t.net, 0);
  assert.equal(l.leaks.length, 3);
  for (let i = 1; i < l.leaks.length; i += 1) assert.ok(l.leaks[i - 1].net <= l.leaks[i].net, "ordered by dollars");
  for (const x of l.leaks) {
    assert.ok(x.net < 0 && x.count >= INSIGHT.groupLeast && x.count < all.length);
    assert.equal(x.winShare, Number((x.wins / x.count).toFixed(4)));
    assert.equal(x.without, Number((total - x.net).toFixed(2)));
    assert.ok(x.examples.length <= INSIGHT.examples && x.examples.length > 0);
    const nets = x.examples.map((id) => all.find((t) => t.id === id).net);
    assert.deepEqual(nets, [...nets].sort((a, b) => a - b), "the costliest first");
  }
  const by = Object.fromEntries(l.leaks.map((x) => [x.group, x]));
  assert.equal(by.how.kind, "afterLoss");
  assert.equal(by.when.kind, "weekday");
  assert.equal(by.when.key, "5");
  assert.equal(by.what.kind, "coin");
  /* SOL lost the most per trade, but each of its trades is one right after a loss too: both may be named, in their own kinds. */
  assert.ok(["SOL", "DOGE"].includes(by.what.key));
});

test("moneyLeaks: a group of every trade, of fewer than five, in profit, or no worse than the whole is never named", () => {
  /* Thirty losing BTC trades at the same hour: BTC and that hour are all of them — nothing to set them against. */
  const same = Array.from({ length: 30 }, (_, i) => trade(MON + i * DAY + 9 * HOUR, -1, { id: `s${i}` }));
  const quiet = moneyLeaks(same, UTC);
  assert.equal(quiet.leaks.filter((x) => x.kind === "coin" || x.kind === "hour").length, 0);
  /* Four costly ETH trades among 30: too few to name. */
  const four = [...Array.from({ length: 26 }, (_, i) => trade(MON + i * HOUR, 2, { id: `p${i}` })), ...Array.from({ length: 4 }, (_, i) => trade(MON + (30 + i) * HOUR, -50, { coin: "ETH", id: `e${i}` }))];
  assert.equal(moneyLeaks(four, UTC).leaks.some((x) => x.key === "ETH"), false);
});

test("moneyLeaks: «without a plan» only where the person uses plans; «larger than usual» — past twice the median size", () => {
  const plan = { size: 0.01, lot: 0.001, riskUsd: 10 };
  const planned = Array.from({ length: 20 }, (_, i) => trade(MON + i * HOUR, 3, { plan, id: `w${i}` }));
  const bare = Array.from({ length: 12 }, (_, i) => trade(MON + (20 + i) * HOUR, -4, { id: `n${i}` }));
  const l = moneyLeaks([...planned, ...bare], UTC);
  assert.equal(l.leaks.find((x) => x.group === "how")?.kind, "noPlan");
  const none = moneyLeaks(bare.concat(Array.from({ length: 20 }, (_, i) => trade(MON + (40 + i) * HOUR, 3, { id: `x${i}` }))), UTC);
  assert.notEqual(none.leaks.find((x) => x.group === "how")?.kind, "noPlan");
  /* Twenty-five trades of $500, six of $5 000 that lose. */
  const usual = Array.from({ length: 25 }, (_, i) => trade(MON + i * HOUR, 2, { id: `u${i}` }));
  const big = Array.from({ length: 6 }, (_, i) => trade(MON + (30 + i) * HOUR, -8, { peak: 0.1, id: `b${i}` }));
  assert.equal(sizeUsdOf(big[0]), 5_000);
  assert.equal(moneyLeaks([...usual, ...big], UTC).leaks.find((x) => x.group === "how")?.kind, "bigger");
});

test("breakMap: the plan — grown past its size, a loss past its risk; the stop moved further", () => {
  const plan = { size: 0.01, lot: 0.001, riskUsd: 10 };
  const grown = trade(MON, 5, { plan, peak: 0.02, id: "grown" });
  const lost = trade(MON + HOUR, -10 * LOSS_OVER_RISK - 0.01, { plan, id: "lost" });
  const atRisk = trade(MON + 2 * HOUR, -12, { plan, id: "atRisk" });
  const moved = trade(MON + 3 * HOUR, -3, { id: "moved", levels: [{ kind: "stop", px: 99, from: MON + 3 * HOUR, to: MON + 3 * HOUR + MIN }, { kind: "stop", px: 97, from: MON + 3 * HOUR + MIN, to: MON + 4 * HOUR }] });
  const m = breakMap([grown, lost, atRisk, moved], NO_RULES, UTC);
  assert.deepEqual(Object.fromEntries(m), { grown: ["PLAN_ADDED"], lost: ["PLAN_LOSS"], moved: ["STOP_FURTHER"] });
});

test("breakMap: the rules as they stand — one trade's risk, the day's and the week's loss spent before the open, «plan only»", () => {
  const rules = { riskUsd: 5, dayLossUsd: 10, weekLossUsd: 30, planOnly: true };
  const plan = { size: 1, lot: 0.1, riskUsd: 100 };
  const a = trade(MON + 9 * HOUR, -8, { plan, id: "a" }); // past 1.5 × $5
  const b = trade(MON + 10 * HOUR, -3, { plan, id: "b" }); // the day at −11 once it closes
  const c = trade(MON + 11 * HOUR, 2, { plan, id: "c" }); // opened with the day already at −11
  const d = trade(MON + DAY + 9 * HOUR, -20, { plan, id: "d", held: HOUR }); // a new day; past the risk; the week at −29 then −…
  const e = trade(MON + DAY + 11 * HOUR, -1, { plan, id: "e" }); // the week at −29: under 30 — the day's −20 past 10
  const f = trade(MON + DAY + 12 * HOUR, -1, { plan, id: "f" }); // the week at −30
  const g = trade(MON + 7 * DAY + 9 * HOUR, 4, { id: "g" }); // the next week, no plan
  const m = breakMap([a, b, c, d, e, f, g], rules, UTC);
  assert.deepEqual(m.get("a"), ["RULE_RISK"]);
  assert.equal(m.has("b"), false);
  assert.deepEqual(m.get("c"), ["RULE_DAY"]);
  assert.deepEqual(m.get("d"), ["RULE_RISK"]);
  assert.deepEqual(m.get("e"), ["RULE_DAY"]);
  assert.deepEqual(m.get("f"), ["RULE_DAY", "RULE_WEEK"]);
  assert.deepEqual(m.get("g"), ["RULE_PLAN_ONLY"]);
  /* Without the rules, none of these. */
  assert.equal(breakMap([a, b, c, d, e, f, g], NO_RULES, UTC).size, 0);
});

test("insightRulesOf: «My rules» as the journal measures by them — the trade's risk by the rules, the day's loss, the week's budget, «plan only»", () => {
  assert.deepEqual(insightRulesOf(RULES_DEFAULT), NO_RULES);
  const r = insightRulesOf({ ...RULES_DEFAULT, weeklyBudgetUsd: 200, dayLimit: { ...RULES_DEFAULT.dayLimit, lossUsd: 50 }, planOnly: true });
  assert.deepEqual(r, { riskUsd: 10, dayLossUsd: 50, weekLossUsd: 200, planOnly: true });
});

test("breakSummary: what the breaking trades made, the result without them, each code; nothing to measure — said so", () => {
  const plan = { size: 0.01, lot: 0.001, riskUsd: 10 };
  const t = [trade(MON, 5, { plan, peak: 0.02, id: "x" }), trade(MON + HOUR, -20, { plan, id: "y" }), trade(MON + 2 * HOUR, 7, { plan, id: "z" })];
  const m = breakMap(t, NO_RULES, UTC);
  const s = breakSummary(t, m, NO_RULES);
  assert.equal(s.measured, true);
  assert.deepEqual([s.count, s.net, s.without], [2, -15, 7]);
  assert.deepEqual(s.kept, { count: 1, net: 7 });
  assert.deepEqual(s.byCode.PLAN_ADDED, { count: 1, net: 5 });
  assert.deepEqual(s.byCode.PLAN_LOSS, { count: 1, net: -20 });
  assert.deepEqual(s.examples, ["y", "x"]);
  const bare = [trade(MON, 1), trade(MON + HOUR, -1)];
  assert.equal(breakSummary(bare, breakMap(bare, NO_RULES, UTC), NO_RULES).measured, false);
  assert.equal(breakSummary(bare, new Map(), { ...NO_RULES, riskUsd: 5 }).measured, true);
});

test("breakSummary: each code's sum is added whole and rounded once — 3 000 trades at −$1.0049 make −$3 014.70, not −$3 000", () => {
  const plan = { size: 1, lot: 0.1, riskUsd: 0.5 };
  const t = Array.from({ length: 3_000 }, (_, i) => trade(MON + i * MIN, -1.0049, { plan, id: `l${i}`, held: 30_000 }));
  const s = breakSummary(t, breakMap(t, NO_RULES, UTC), NO_RULES);
  assert.equal(s.count, 3_000);
  assert.deepEqual(s.byCode.PLAN_LOSS, { count: 3_000, net: -3014.7 });
  assert.equal(s.byCode.PLAN_LOSS.net, s.net, "a code every trade broke makes what they all made");
});

/** What the day and the week had lost when each trade opened, added trade by trade for each: the measure `breakMap` keeps. */
function breaksOneByOne(trades, rules, offset) {
  const closed = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  const before = (since, at) => closed.reduce((a, t) => (t.closedAt >= since && t.closedAt <= at ? a + t.net : a), 0);
  const out = new Map();
  for (const t of closed) {
    const codes = [];
    if (rules.dayLossUsd !== null && before(dayBounds(t.openedAt, offset).since, t.openedAt) <= -rules.dayLossUsd + 1e-9) codes.push("RULE_DAY");
    if (rules.weekLossUsd !== null && before(weekBounds(t.openedAt, offset).since, t.openedAt) <= -rules.weekLossUsd + 1e-9) codes.push("RULE_WEEK");
    if (codes.length) out.set(t.id, codes);
  }
  return out;
}

/** Trades over months, several a day, some overlapping, in profit and in loss; the same each run. */
function manyTrades(n) {
  let x = 7;
  const rand = () => ((x = (x * 48_271) % 2_147_483_647) / 2_147_483_647);
  const out = [];
  let at = Date.UTC(2026, 2, 1);
  for (let i = 0; i < n; i += 1) {
    at += Math.floor(rand() * 3 * HOUR);
    out.push(trade(at, Math.round((rand() * 30 - 17) * 100) / 100, { id: `m${i}`, held: Math.floor(rand() * 6 * HOUR) }));
  }
  return out;
}

test("breakMap: the day's and the week's loss by each open — the same as adding trade by trade, across a change of the clocks", () => {
  const rules = { ...NO_RULES, dayLossUsd: 40, weekLossUsd: 120 };
  /* Kyiv: summer time from 29 Mar to 25 Oct 2026. */
  const kyiv = (at) => (at >= Date.UTC(2026, 2, 29, 1) && at < Date.UTC(2026, 9, 25, 1) ? -180 : -120);
  const trades = manyTrades(2_500);
  const fast = breakMap(trades, rules, kyiv);
  assert.ok(fast.size > 100, `the case breaks rules often enough to tell: ${fast.size}`);
  assert.deepEqual(fast, breaksOneByOne(trades, rules, kyiv));
  assert.deepEqual(breakMap(trades, rules, UTC), breaksOneByOne(trades, rules, UTC));
});

test("breakMap: 10 000 trades with the day's and the week's limit in under 100 ms", () => {
  const rules = { ...NO_RULES, riskUsd: 10, dayLossUsd: 40, weekLossUsd: 120, planOnly: true };
  const kyiv = (at) => (at >= Date.UTC(2026, 2, 29, 1) && at < Date.UTC(2026, 9, 25, 1) ? -180 : -120);
  const trades = manyTrades(10_000);
  breakMap(trades.slice(0, 200), rules, kyiv);
  const t0 = performance.now();
  const m = breakMap(trades, rules, kyiv);
  const took = performance.now() - t0;
  assert.equal(m.size, 10_000, "«plan only» and no plan: every trade broke something");
  assert.ok(took < 100, `${took.toFixed(1)} ms`);
});

test("trendAlignment: with it on all three frames, against it on all three, mixed, or not read", () => {
  assert.equal(trendAlignment("long", { "1h": "up", "4h": "up", "1d": "up" }), "with");
  assert.equal(trendAlignment("short", { "1h": "up", "4h": "up", "1d": "up" }), "against");
  assert.equal(trendAlignment("long", { "1h": "up", "4h": "flat", "1d": "up" }), "mixed");
  assert.equal(trendAlignment("long", { "1h": "up", "4h": null, "1d": "up" }), "unread");
  assert.equal(trendAlignment("long", null), "unread");
});

test("insightWeeks: each week the newest first, set against the week before only where that one was read whole; its days and its mirror", () => {
  const plan = { size: 0.01, lot: 0.001, riskUsd: 10 };
  const up = { "1h": "up", "4h": "up", "1d": "up" };
  const t = [
    trade(MON - 7 * DAY + 3 * DAY, 4, { id: "p1" }), // the week before: +4
    trade(MON + 9 * HOUR, 6, { plan, trend: up, id: "w1" }),
    trade(MON + 10 * HOUR, -20, { plan, trend: up, side: "short", id: "w2" }),
    trade(MON + 2 * DAY, 1, { id: "w3" }),
  ];
  const m = breakMap(t, NO_RULES, UTC);
  const weeks = insightWeeks(t, UTC, MON - 7 * DAY, m);
  assert.equal(weeks.length, 2);
  const [now, before] = weeks;
  assert.deepEqual([now.since, now.count, now.wins, now.net, now.breaks, now.vsPrev, now.part], [MON, 3, 2, -13, 1, -17, false]);
  assert.equal(now.winShare, 0.6667);
  assert.deepEqual([before.net, before.vsPrev, before.part], [4, null, false]);
  assert.deepEqual(now.withTrend, { count: 1, net: 6 });
  assert.deepEqual(now.againstTrend, { count: 1, net: -20 });
  assert.deepEqual(now.planKept, { count: 1, net: 6 });
  assert.deepEqual(now.planBroken, { count: 1, net: -20 });
  assert.deepEqual(now.days.map((d) => [d.day, d.count, d.net, d.breaks]), [["2026-11-25", 1, 1, 0], ["2026-11-23", 2, -14, 1]]);
  /* The period began mid-week: that week is a part, compared with nothing; the next is compared with it as read. */
  const mid = insightWeeks(t, UTC, MON - 2 * DAY, m);
  assert.deepEqual([mid[1].part, mid[1].vsPrev, mid[0].vsPrev], [true, null, null]);
  /* A week read whole with nothing in it: the next is set against zero. */
  const gap = insightWeeks(t.slice(1), UTC, MON - 7 * DAY, m);
  assert.equal(gap[0].vsPrev, -13);
});

test("filterTrades: by market, side, result, plan, reason and rules kept or broken; no filter — the same list", () => {
  const plan = { size: 0.01, lot: 0.001, riskUsd: 10 };
  const t = [trade(MON, 3, { coin: "ETH", id: "a", tags: ["news"] }), trade(MON + HOUR, -2, { side: "short", id: "b", plan }), trade(MON + 2 * HOUR, 0, { id: "c" })];
  const ids = (f, m) => filterTrades(t, { ...NO_FILTER, ...f }, m).map((x) => x.id);
  assert.equal(filterTrades(t, NO_FILTER), t);
  assert.equal(filterSet(NO_FILTER), false);
  assert.equal(filterSet({ ...NO_FILTER, coin: "BTC" }), true);
  assert.deepEqual(ids({ coin: "ETH" }), ["a"]);
  assert.deepEqual(ids({ side: "short" }), ["b"]);
  assert.deepEqual(ids({ result: "win" }), ["a"]);
  assert.deepEqual(ids({ result: "loss" }), ["b"]);
  assert.deepEqual(ids({ plan: "with" }), ["b"]);
  assert.deepEqual(ids({ plan: "without" }), ["a", "c"]);
  assert.deepEqual(ids({ tag: "news" }), ["a"]);
  const m = new Map([["b", ["PLAN_LOSS"]]]);
  assert.deepEqual(ids({ rules: "broken" }, m), ["b"]);
  assert.deepEqual(ids({ rules: "kept" }, m), ["a", "c"]);
  assert.deepEqual(ids({ coin: "BTC", side: "long" }), ["c"]);
});

test("journalCsv: one line a trade — UTC and local time with its offset, both fees and the funding apart, R where the risk is known; a typed word never runs as a formula", () => {
  const plan = { size: 0.01, lot: 0.001, riskUsd: 4 };
  const a = trade(Date.UTC(2026, 10, 23, 22, 30, 5), -6.123456, { id: "a", coin: "xyz:NVDA", side: "short", held: 90_000, price: -5, fees: 1.2, feeApp: 0.2, funding: 0.0765, plan, tags: ["breakout", '=HYPERLINK("x")', "a, b"], end: "stop", entry: 182.4, exit: 183.1, peak: 12 });
  const b = trade(Date.UTC(2026, 10, 24, 1, 0), 2, { id: "b", feeApp: null, funded: false, funding: 0 });
  const csv = journalCsv([a, b], KYIV, new Map([["a", ["PLAN_LOSS", "STOP_FURTHER"]]]));
  const lines = csv.trimEnd().split("\n");
  assert.equal(lines[0], CSV_HEAD.join(","));
  assert.equal(lines.length, 3);
  assert.ok(csv.endsWith("\n"));
  const cells = lines[1].split(",").slice(0, 22);
  const row = Object.fromEntries(CSV_HEAD.slice(0, 22).map((h, i) => [h, cells[i]]));
  assert.equal(row.market, "xyz:NVDA");
  assert.equal(row.opened_utc, "2026-11-23T22:30:05Z");
  assert.equal(row.opened_local, "2026-11-24 00:30:05+02:00");
  assert.equal(row.held_seconds, "90");
  assert.equal(row.size_usd, "2188.8");
  assert.equal(row.result_before_costs_usdc, "-5");
  assert.equal(row.fee_hyperliquid_usdc, "1");
  assert.equal(row.fee_app_usdc, "0.2");
  assert.equal(row.funding_usdc, "0.0765");
  assert.equal(row.funding_read, "yes");
  assert.equal(row.result_after_costs_usdc, "-6.1235");
  assert.equal(row.risk_usdc, "4");
  assert.equal(row.r, "-1.53");
  assert.equal(row.exit_by, "stop");
  assert.equal(row.rules_broken, "PLAN_LOSS | STOP_FURTHER");
  /* The reasons: one quoted cell, apart by « | », each formula made a word. */
  assert.ok(lines[1].endsWith(`,"breakout | '=HYPERLINK(""x"") | a, b"`), lines[1]);
  /* Demo: no app fee; funding not read — empty, and said. */
  const b2 = lines[2].split(",");
  assert.equal(b2[CSV_HEAD.indexOf("fee_app_usdc")], "");
  assert.equal(b2[CSV_HEAD.indexOf("funding_usdc")], "");
  assert.equal(b2[CSV_HEAD.indexOf("funding_read")], "no");
  assert.equal(b2[CSV_HEAD.indexOf("r")], "");
  /* A word that starts like a formula, alone in its cell. */
  const c = journalCsv([trade(MON, 1, { id: "c", tags: ["=1+1"] })], UTC);
  assert.ok(c.trimEnd().endsWith(",'=1+1"));
});

test("journalCsv: every reason guarded on its own — a formula after another reason, after spaces, or split off by a list's «;» never runs", () => {
  const last = (tags) => journalCsv([trade(MON, 1, { id: "c", tags })], UTC).trimEnd().split("\n")[1];
  /* Where a spreadsheet splits by «;», «ok;=1+1» was two cells and the second one ran. */
  assert.ok(last(["ok", "=1+1"]).endsWith(",ok | '=1+1"), last(["ok", "=1+1"]));
  assert.ok(last(["ok", "+SUM(A1)", "-2", "@x"]).endsWith(",ok | '+SUM(A1) | '-2 | '@x"));
  assert.ok(last(["ok", " =1+1"]).endsWith(",ok | ' =1+1"));
  assert.ok(last(["ok", "\t=1"]).endsWith(",ok | '\t=1"));
  /* One word that holds a «;» is quoted whole: no spreadsheet splits it. */
  assert.ok(last(["ok;=1+1"]).endsWith(',"ok;=1+1"'));
  /* No «;» left anywhere a spreadsheet could split a line, but inside quotes. */
  const csv = journalCsv([trade(MON, 1, { id: "c", tags: ["a", "=b"] })], UTC, new Map([["c", ["RULE_DAY", "RULE_WEEK"]]]));
  assert.doesNotMatch(csv.replace(/"[^"]*"/g, ""), /;/);
});

test("journalCsv: the local time carries its offset — the hour that comes twice where the clocks go back reads apart", () => {
  /* Kyiv, 25 Oct 2026: 04:00 summer time becomes 03:00 winter time at 01:00 UTC. */
  const kyiv = (at) => (at < Date.UTC(2026, 9, 25, 1) ? -180 : -120);
  const first = trade(Date.UTC(2026, 9, 25, 0, 30), 1, { id: "first", held: MIN });
  const second = trade(Date.UTC(2026, 9, 25, 1, 30), 1, { id: "second", held: MIN });
  const lines = journalCsv([first, second], kyiv).trimEnd().split("\n").slice(1);
  const at = CSV_HEAD.indexOf("opened_local");
  assert.equal(lines[0].split(",")[at], "2026-10-25 03:30:00+03:00");
  assert.equal(lines[1].split(",")[at], "2026-10-25 03:30:00+02:00");
  /* West of UTC, and UTC itself. */
  assert.equal(journalCsv([first], 300).trimEnd().split("\n")[1].split(",")[at], "2026-10-24 19:30:00-05:00");
  assert.equal(journalCsv([first], UTC).trimEnd().split("\n")[1].split(",")[at], "2026-10-25 00:30:00+00:00");
});
