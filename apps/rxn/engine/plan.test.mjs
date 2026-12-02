import { test } from "node:test";
import assert from "node:assert/strict";

import { DAY_LIMIT_NONE, dayTally } from "./day-limit.ts";
import { draftMandate, mandateProblem } from "./mandate.ts";
import {
  alignmentOf,
  cleanNote,
  entriesOfTrades,
  guardExitsOf,
  lossPerCoin,
  makePlan,
  nightAhead,
  nightCheck,
  nightsOf,
  notedEntry,
  PLAN,
  PLAN_CHECK_CODES,
  planBreaks,
  planChecks,
  planEntry,
  reentryCheck,
  replayedEntry,
  RULES_DEFAULT,
  rulesCheck,
  rulesMandate,
  rulesSet,
  sameRules,
  sanitizePlanEntry,
  sanitizeRules,
  tighterRules,
  topUpCheck,
  tradeRisk,
  trendCheck,
  weekBounds,
  weekMirror,
  weekStanding,
  weekTally,
} from "./plan.ts";

/**
 * A plan in three lines, the person's own rules, four checks that warn and never refuse, a journal entry for
 * each trade and the week's mirror. Every check at its edges.
 */

const H = 3_600_000;
const DAY = 24 * H;
/** Wednesday 11 Nov 2026, 12:00 UTC. */
const WED = Date.UTC(2026, 10, 11, 12);
const MON = Date.UTC(2026, 10, 9);
const TAKER = 0.00045 + 0.0002;

const fill = (time, closedPnl, o = {}) => ({ coin: "BTC", time, price: 100_000, size: 0.001, side: "sell", direction: "Close Long", fee: 0, builderFee: 0, closedPnl, startPosition: 0.001, hash: `0x${time.toString(16)}`, orderId: time, tradeId: time, ...o });
const deposit = (time, usdc) => ({ time, hash: null, type: "deposit", via: "arbitrum", usdc, fee: null, counterparty: null });
const read = (way, adx = 30) => ({ way, adx, close: 100, mean: 101, streak: 3, at: 0 });
const board = (h1, h4, d1) => ({ "1h": h1 === null ? null : read(h1), "4h": h4 === null ? null : read(h4), "1d": d1 === null ? null : read(d1) });
const guardFill = (time, o = {}) => ({ key: `0x72786e6775617264${time.toString(16).padStart(14, "0")}00`, coin: "BTC", time, price: 99_000, size: 0.0002, side: "sell", fee: 0.01, builderFee: 0.004, closedPnl: -0.9, crossed: true, by: "guard", ...o });

const rules = (o = {}) => sanitizeRules({ weeklyBudgetUsd: 20, ...o });
const weekOf = (r, result = 0, now = WED, offset = 0) => {
  const { since, until } = weekBounds(now, offset);
  return weekStanding(r, { since, until, result, closed: result, fees: 0, funding: 0, volume: 0, orders: 0 }, now, offset);
};

/* ---------------------------------------------------------------- rules -- */

test("my rules: nothing set is as before — no budget, plan only off, the trend said; a form's junk is «not set»", () => {
  assert.deepEqual(sanitizeRules({}), RULES_DEFAULT);
  assert.deepEqual(sanitizeRules(null), RULES_DEFAULT);
  assert.equal(RULES_DEFAULT.planOnly, false, "plan only is the person's choice, off by default");
  assert.equal(RULES_DEFAULT.warnAgainstTrend, true);
  assert.equal(rulesSet(RULES_DEFAULT), false);
  assert.deepEqual(RULES_DEFAULT.dayLimit, DAY_LIMIT_NONE, "the day limit is the account's own, as it is");

  const r = sanitizeRules({ weeklyBudgetUsd: "20", riskPerTradeUsd: 50, planOnly: true, warnAgainstTrend: false, pauseAfterGuardHours: 500, dayLimit: { lossUsd: 5, leverage: 3 } });
  assert.equal(r.weeklyBudgetUsd, 20);
  assert.equal(r.riskPerTradeUsd, 20, "a trade never risks more than the week");
  assert.equal(r.planOnly, true);
  assert.equal(r.warnAgainstTrend, false);
  assert.equal(r.pauseAfterGuardHours, PLAN.pauseMaxHours);
  assert.deepEqual(r.dayLimit, { lossUsd: 5, volumeUsd: null, leverage: 3 });
  assert.equal(rulesSet(r), true);
  for (const junk of [0, -5, "", "abc", Number.NaN, null]) assert.equal(sanitizeRules({ weeklyBudgetUsd: junk }).weeklyBudgetUsd, null, `${junk}: not set`);
  assert.equal(sanitizeRules({ weeklyBudgetUsd: 1e12 }).weeklyBudgetUsd, PLAN.budgetMax, "past the end: the end, never «none»");
  assert.equal(sanitizeRules({ weeklyBudgetUsd: 0.001 }).weeklyBudgetUsd, 0.01);
  assert.equal(sanitizeRules({ pauseAfterGuardHours: 0.4 }).pauseAfterGuardHours, 1);
  assert.equal(sanitizeRules({ planOnly: "yes" }).planOnly, false, "only a true turns it on");
});

test("my rules: a trade's risk is the person's, else a twentieth of the week — $1 of $20", () => {
  assert.equal(tradeRisk(rules()), 1);
  assert.equal(tradeRisk(rules({ riskPerTradeUsd: 2.5 })), 2.5);
  assert.equal(tradeRisk(RULES_DEFAULT), null);
  assert.equal(tradeRisk(sanitizeRules({ riskPerTradeUsd: 3 })), 3, "a risk without a budget");
  assert.equal(tradeRisk(rules({ weeklyBudgetUsd: 0.1 })), 0.01, "never under a cent");
});

test("my rules: stricter holds at once, looser waits; the trend warning changes at once", () => {
  const kept = rules({ riskPerTradeUsd: 1, pauseAfterGuardHours: 2, dayLimit: { lossUsd: 5 } });
  const looser = sanitizeRules({ weeklyBudgetUsd: 100, riskPerTradeUsd: 5, pauseAfterGuardHours: 1, dayLimit: {}, warnAgainstTrend: false });
  const now = tighterRules(kept, looser);
  assert.equal(now.weeklyBudgetUsd, 20);
  assert.equal(now.riskPerTradeUsd, 1);
  assert.equal(now.pauseAfterGuardHours, 2);
  assert.equal(now.dayLimit.lossUsd, 5);
  assert.equal(now.warnAgainstTrend, false);
  assert.equal(tighterRules(rules({ planOnly: true }), rules()).planOnly, true, "plan only, once on, holds to the week's end");
  const stricter = tighterRules(kept, rules({ weeklyBudgetUsd: 10, riskPerTradeUsd: 0.5 }));
  assert.equal(stricter.weeklyBudgetUsd, 10);
  assert.equal(stricter.riskPerTradeUsd, 0.5);
  assert.equal(sameRules(kept, sanitizeRules(JSON.parse(JSON.stringify(kept)))), true);
  assert.equal(sameRules(kept, looser), false);
});

test("my rules in a bot's mandate: the week's loss left is its loss limit, the same names, and the engine takes it", () => {
  assert.equal(rulesMandate(RULES_DEFAULT), null, "no budget: a mandate needs a loss limit");
  const r = rules({ riskPerTradeUsd: 1, dayLimit: { lossUsd: 8, leverage: 5 } });
  const week = weekOf(r, -4);
  const m = rulesMandate(r, week);
  assert.deepEqual(m, { maxLossUsd: 16, riskPerTradeUsd: 1, dailyLossUsd: 8, validUntil: week.until, leverageCap: 5 });
  assert.deepEqual(rulesMandate(r), { maxLossUsd: 20, riskPerTradeUsd: 1, dailyLossUsd: 8, leverageCap: 5 }, "no week read: the whole budget");
  const tight = rulesMandate(rules({ riskPerTradeUsd: 5, dayLimit: { lossUsd: 8 } }), weekOf(r, -17.5));
  assert.deepEqual([tight.maxLossUsd, tight.riskPerTradeUsd, tight.dailyLossUsd], [2.5, 2.5, 2.5], "nothing above what the week has left");
  assert.equal(rulesMandate(r, weekOf(r, -20)), null, "the week spent: a run with nothing to lose is none");
  assert.equal(rulesMandate(r, weekStanding(r, null, WED, 0)), null, "the week not read: never the whole budget on a count of nothing");

  const { leverageCap, ...limits } = m;
  const mandate = draftMandate({
    account: "0x00000000000000000000000000000000000000a1",
    agent: "0x00000000000000000000000000000000000000b2",
    network: "testnet",
    chainId: 421614,
    runId: "0x0123456789abcdef",
    strategy: { id: "trend", version: 1, paramsHash: `0x${"ab".repeat(32)}` },
    stopLine: null,
    markets: ["BTC"],
    now: WED,
    keyValidUntil: WED + 30 * DAY,
    ...limits,
    maxLeverage: Math.min(leverageCap ?? 3, 3),
  });
  assert.equal(mandateProblem(mandate), null, JSON.stringify(mandateProblem(mandate)));
  assert.equal(mandate.maxLossUsd, 16);
  assert.equal(mandate.riskPerTradeUsd, 1);
  assert.equal(mandate.dailyLossUsd, 8);
  assert.equal(mandate.validUntil, week.until, "it ends with the week");
});

test("my rules carry the safety catch: kept, compared and tightened as every rule, and into a bot's mandate", () => {
  assert.deepEqual(RULES_DEFAULT.safety, { tradesPerDay: null, lossStreak: null, streakPauseHours: 1, strict: false }, "none unless set");
  const r = rules({ safety: { tradesPerDay: "4", lossStreak: 3, streakPauseHours: 4, strict: true } });
  assert.deepEqual(r.safety, { tradesPerDay: 4, lossStreak: 3, streakPauseHours: 4, strict: true });
  assert.equal(rulesSet(sanitizeRules({ safety: { strict: true } })), true, "strict alone restrains");
  assert.equal(sameRules(r, sanitizeRules(JSON.parse(JSON.stringify(r)))), true);
  assert.equal(sameRules(r, rules()), false);
  const loose = tighterRules(r, rules());
  assert.deepEqual(loose.safety, r.safety, "turned off: it waits for Monday");
  assert.deepEqual(tighterRules(rules(), r).safety, r.safety, "turned on: at once");
  assert.deepEqual(rulesMandate(r), { maxLossUsd: 20, riskPerTradeUsd: 1, leverageCap: null, tradesPerDay: 4, lossStreak: 3, streakPauseHours: 4, strict: true }, "the run keeps them as the hand does");
});

/* ----------------------------------------------------------------- week -- */

test("the week: local Monday midnight to the next, at its edges, and where the clocks change", () => {
  assert.deepEqual(weekBounds(WED, 0), { since: MON, until: MON + 7 * DAY });
  assert.deepEqual(weekBounds(MON, 0), { since: MON, until: MON + 7 * DAY }, "Monday's first moment is the week's");
  assert.deepEqual(weekBounds(MON - 1, 0), { since: MON - 7 * DAY, until: MON }, "Sunday's last is the week before");
  assert.deepEqual(weekBounds(MON + 7 * DAY - 1, 0).since, MON);
  // Kyiv, UTC+2 (the device says −120): its Monday begins on Sunday at 22:00 UTC.
  assert.deepEqual(weekBounds(WED, -120), { since: MON - 2 * H, until: MON + 7 * DAY - 2 * H });
  assert.equal(weekBounds(MON - 2 * H - 1, -120).until, MON - 2 * H);
  // Kyiv's clocks go forward on Sunday 29 Mar 2026: that week has 167 hours.
  const kyiv = (t) => (t < Date.UTC(2026, 2, 29, 1) ? -120 : -180);
  const spring = weekBounds(Date.UTC(2026, 2, 26, 12), kyiv);
  assert.equal(spring.since, Date.UTC(2026, 2, 22, 22));
  assert.equal(spring.until, Date.UTC(2026, 2, 29, 21));
  assert.equal((spring.until - spring.since) / H, 167);
});

test("the week's standing: not read is not zero, a tally of another week says nothing, the budget spent to the cent", () => {
  const r = rules();
  assert.deepEqual(weekStanding(RULES_DEFAULT, null, WED, 0), { since: MON, until: MON + 7 * DAY, set: false, read: true, budgetUsd: null, resultUsd: null, lossLeftUsd: null, reached: false });
  assert.equal(weekStanding(r, null, WED, 0).read, false);
  const lastWeek = { since: MON - 7 * DAY, until: MON, result: 0, closed: 0, fees: 0, funding: 0, volume: 0, orders: 0 };
  assert.equal(weekStanding(r, lastWeek, WED, 0).read, false, "last week's count is not this week's");
  assert.equal(weekOf(r, -19.99).reached, false);
  assert.equal(weekOf(r, -19.99).lossLeftUsd.toFixed(2), "0.01");
  assert.equal(weekOf(r, -20).reached, true);
  assert.equal(weekOf(r, -20).lossLeftUsd, 0);
  assert.equal(weekOf(r, 5).lossLeftUsd, 25, "a week that made money may lose what it made too");

  // The week's count is the day's over seven days: closed results less both fees, plus funding, read once.
  const fills = [fill(MON - 1, -100), fill(MON, -3, { fee: 0.5 }), fill(WED, -2, { builderFee: 0.25 }), fill(WED, -2, { builderFee: 0.25 }), fill(MON + 7 * DAY, -100)];
  const funding = [{ time: MON + H, coin: "BTC", usdc: -0.25, size: 0.001, rate: 0.0001 }];
  const tally = weekTally(fills, funding, WED, 0);
  assert.equal(tally.result, -3 - 0.5 - 2 - 0.25 - 0.25);
  assert.equal(weekStanding(r, tally, WED, 0).lossLeftUsd, 20 - 6);
  // …and the day's own count did not change by being shared.
  assert.equal(dayTally(fills, funding, WED, 0).result, -2.25);
});

/* ----------------------------------------------------------------- plan -- */

const btc = (o = {}) => ({ coin: "BTC", szDecimals: 5, side: "long", why: "trend", price: 100_000, guard: 74_000, takerRate: TAKER, rules: rules(), week: weekOf(rules()), now: WED, ...o });

test("the plan's size: what loses the trade's risk at the stop with both fees and slippage, cut to the lot", () => {
  const { plan, problem } = makePlan(btc({ stop: 98_000, target: 104_000, note: "  breakout   of the range  " }));
  assert.equal(problem, null);
  const perCoin = lossPerCoin(100_000, 98_000, TAKER);
  assert.equal(perCoin, 2_000 + 198_000 * (TAKER + PLAN.slippage));
  assert.equal(plan.size, 0.00042, "1 / 2 326.7 = 0.000429…, cut to the lot");
  assert.equal(plan.lot, 0.00001);
  assert.ok(plan.riskUsd <= 1 && plan.riskUsd > 0.97, `risk ${plan.riskUsd}`);
  assert.equal(plan.notionalUsd, 0.00042 * 100_000);
  assert.equal(plan.rewardUsd, 0.00042 * (4_000 - 204_000 * (TAKER + PLAN.slippage)));
  assert.equal(plan.stopFrom, "own");
  assert.equal(plan.note, "breakout of the range");
  assert.equal(plan.budgetUsd, 20);
  assert.equal(plan.budgetLeftUsd, 20);
  assert.equal(plan.madeAt, WED);
});

test("the plan's stop: the Guard's unless the person sets one; the nearer of the two when the person's is past the Guard", () => {
  const byGuard = makePlan(btc({ riskUsd: 5 }));
  assert.equal(byGuard.problem, null);
  assert.equal(byGuard.plan.stop, 74_000);
  assert.equal(byGuard.plan.stopFrom, "guard");
  const past = makePlan(btc({ stop: 70_000, riskUsd: 5 }));
  assert.equal(past.guardFirst, true, "the Guard fires first");
  assert.equal(past.plan.stop, 74_000);
  assert.equal(past.plan.stopFrom, "guard");
  const short = makePlan(btc({ side: "short", guard: 126_000, stop: 130_000, riskUsd: 5 }));
  assert.equal(short.plan.stop, 126_000, "a short's nearer is the lower");
  assert.equal(makePlan(btc({ guard: null })).problem, "NO_STOP");
  assert.equal(makePlan(btc({ guard: 100_500 })).problem, "NO_STOP", "a Guard on the wrong side cannot stand");
  for (const stop of [100_000, 100_001]) assert.equal(makePlan(btc({ stop })).problem, "STOP_SIDE", `${stop}: a long's stop under the price`);
  assert.equal(makePlan(btc({ side: "short", guard: 126_000, stop: 99_999 })).problem, "STOP_SIDE");
  for (const target of [100_000, 99_000]) assert.equal(makePlan(btc({ stop: 98_000, target })).problem, "TARGET_SIDE");
  assert.equal(makePlan(btc({ why: "hunch" })).problem, "WHY");
  for (const price of [0, Number.NaN, -1]) assert.equal(makePlan(btc({ price })).problem, "NO_PRICE");
});

test("the plan's size at Hyperliquid's $10: an order of exactly $10 is one; a lot less is none, and says what $10 would risk", () => {
  const perCoin = lossPerCoin(100_000, 98_000, TAKER);
  const exact = makePlan(btc({ stop: 98_000, riskUsd: 0.0001 * perCoin }));
  assert.equal(exact.problem, null);
  assert.equal(exact.plan.size, 0.0001);
  assert.equal(exact.plan.notionalUsd, 10);
  const under = makePlan(btc({ stop: 98_000, riskUsd: 0.0001 * perCoin * 0.999 }));
  assert.equal(under.problem, "BELOW_MINIMUM");
  assert.equal(under.plan, null, "never sized up past the risk");
  assert.equal(under.minRiskUsd, 0.0001 * perCoin);

  // $1 of a $20 week at the Guard of a 3× long (26 % away): no BTC order — the smallest risks $2.63.
  const atGuard = makePlan(btc());
  assert.equal(atGuard.problem, "BELOW_MINIMUM");
  assert.equal(atGuard.riskAllowedUsd, 1);
  assert.equal(atGuard.minRiskUsd.toFixed(2), "2.63");

  const capped = makePlan(btc({ stop: 99_900, riskUsd: 10, maxNotionalUsd: 50 }));
  assert.equal(capped.plan.size, 0.0005, "never above what the margin buys");
});

test("the plan within the week: no budget and no risk said — none; unread — none; spent — none; what is left caps it", () => {
  assert.equal(makePlan(btc({ rules: RULES_DEFAULT, week: weekOf(RULES_DEFAULT) })).problem, "NO_BUDGET");
  const free = makePlan(btc({ rules: RULES_DEFAULT, week: weekOf(RULES_DEFAULT), stop: 98_000, riskUsd: 1 }));
  assert.equal(free.problem, null, "a risk said for this trade needs no budget");
  assert.equal(free.plan.budgetUsd, null);
  assert.equal(free.plan.budgetLeftUsd, null);
  assert.equal(makePlan(btc({ week: weekStanding(rules(), null, WED, 0) })).problem, "WEEK_UNREAD");
  assert.equal(makePlan(btc({ week: weekOf(rules(), -20) })).problem, "WEEK_SPENT");
  const left = makePlan(btc({ stop: 98_000, week: weekOf(rules(), -19.5), riskUsd: 5 }));
  assert.equal(left.riskAllowedUsd, 0.5, "never more than the week has left, whatever was asked");
  assert.equal(makePlan(btc({ stop: 98_000, rules: rules({ riskPerTradeUsd: 1 }), riskUsd: 5 })).riskAllowedUsd, 1, "nor more than the person's own rule");
  assert.equal(makePlan(btc({ stop: 98_000, rules: rules({ riskPerTradeUsd: 1 }), riskUsd: 0.4 })).riskAllowedUsd, 0.4, "less is the person's to choose");
  assert.ok(left.plan.riskUsd <= 0.5);
});

test("the person's line: one line, trimmed, at most 140 characters", () => {
  assert.equal(cleanNote("  a\n b\t c "), "a b c");
  assert.equal(cleanNote("   "), null);
  assert.equal(cleanNote(42), null);
  assert.equal([...cleanNote("я".repeat(200))].length, PLAN.noteMax);
});

/* --------------------------------------------------------------- checks -- */

test("against the trend: only all three frames the other way, each of them read", () => {
  assert.deepEqual(trendCheck("long", board("down", "down", "down")).ways, { "1h": "down", "4h": "down", "1d": "down" });
  assert.equal(trendCheck("long", board("down", "down", "down")).code, "AGAINST_TREND");
  assert.equal(trendCheck("short", board("up", "up", "up")).side, "short");
  assert.equal(trendCheck("long", board("down", "down", "flat")), null, "a flat frame is not against");
  assert.equal(trendCheck("long", board("up", "down", "down")), null);
  assert.equal(trendCheck("long", board(null, "down", "down")), null, "a frame not read is not against");
  assert.equal(trendCheck("long", board("up", "up", "up")), null);
  assert.equal(trendCheck("short", board("down", "down", "down")), null);
  assert.deepEqual(trendCheck("long", board("down", "down", "down")).adx, { "1h": 30, "4h": 30, "1d": 30 });
});

test("re-entry after the Guard: twice in six hours, at the window's very edge, the same market and side only", () => {
  const now = WED;
  const exits = (ats, o = {}) => ats.map((at) => ({ coin: "BTC", side: "long", at, netUsd: -1, ...o }));
  const at = reentryCheck("BTC", "long", exits([now - 6 * H, now - H]), now);
  assert.deepEqual(at, { code: "REENTRY_AFTER_GUARD", coin: "BTC", side: "long", exits: 2, hours: 6, firstAt: now - 6 * H, lastAt: now - H, netUsd: -2 });
  assert.equal(reentryCheck("BTC", "long", exits([now - 6 * H - 1, now - H]), now), null, "one ms past six hours: once");
  assert.equal(reentryCheck("BTC", "long", exits([now - H]), now), null, "once is not a pattern");
  assert.equal(reentryCheck("BTC", "short", exits([now - 2 * H, now - H]), now), null, "the other side");
  assert.equal(reentryCheck("ETH", "long", exits([now - 2 * H, now - H]), now), null, "the other market");
  assert.equal(reentryCheck("BTC", "long", exits([now - H, now + 1]), now), null, "a close after now is not before this entry");
  assert.equal(reentryCheck("BTC", "long", exits([now - 3 * H, now - 2 * H, now - H]), now).exits, 3);
});

test("the Guard's closes from receipts: one an order, a sell closes a long, net after both fees", () => {
  const exits = guardExitsOf([guardFill(WED), guardFill(WED, { time: WED + 5, closedPnl: -0.1, fee: 0.001, builderFee: 0 }), guardFill(WED + H, { side: "buy" }), guardFill(WED + 2 * H, { by: "exit" }), guardFill(WED + 3 * H, { by: null })]);
  assert.equal(exits.length, 2);
  const { netUsd, ...first } = exits[0];
  assert.deepEqual(first, { coin: "BTC", side: "long", at: WED });
  assert.ok(Math.abs(netUsd - (-0.9 - 0.014 - 0.1 - 0.001)) < 1e-12, `${netUsd}`);
  assert.equal(exits[1].side, "short");
});

test("a top-up after the limit: deposits once the day had lost its limit, at the edge, and one about to be made", () => {
  const limit = { lossUsd: 5, volumeUsd: null, leverage: null };
  const day = Date.UTC(2026, 10, 11);
  const fills = [fill(day + 10 * H, -4.99, { fee: 0.01 })];
  const base = { limit, fills, funding: [], now: day + 20 * H, offset: 0 };
  assert.equal(topUpCheck({ ...base, ledger: [deposit(day + 9 * H, 50)] }), null, "money in before the loss is not a top-up after it");
  const after = topUpCheck({ ...base, ledger: [deposit(day + 9 * H, 50), deposit(day + 11 * H, 20), deposit(day + 12 * H, 5), { ...deposit(day + 13 * H, 100), type: "withdraw" }] });
  assert.deepEqual(after, { code: "TOPUP_AFTER_LIMIT", lossLimitUsd: 5, dayResultUsd: -5, deposits: 2, depositsUsd: 25, pendingUsd: 0, resetsAt: day + DAY });
  assert.equal(topUpCheck({ ...base, ledger: [deposit(day + 10 * H, 20)] }), null, "a deposit at the loss's own moment came before it");
  assert.equal(topUpCheck({ ...base, ledger: [deposit(day + 10 * H + 1, 20)] }).deposits, 1, "a ms after it");
  assert.equal(topUpCheck({ ...base, ledger: [], pendingUsd: 30 }).pendingUsd, 30, "about to add money to a day that hit its limit");
  assert.equal(topUpCheck({ ...base, ledger: [], pendingUsd: 30, fills: [fill(day + 10 * H, -4.98, { fee: 0.01 })] }), null, "a cent short of the limit");
  assert.equal(topUpCheck({ ...base, ledger: [deposit(day - H, 20)], pendingUsd: 0 }), null, "yesterday's money");
  assert.equal(topUpCheck({ ...base, limit: DAY_LIMIT_NONE, ledger: [deposit(day + 11 * H, 20)], pendingUsd: 30 }), null, "no loss limit, nothing to have reached");
  assert.equal(topUpCheck({ ...base, limit: { lossUsd: null, volumeUsd: 10, leverage: null }, ledger: [deposit(day + 11 * H, 20)] }), null, "a volume limit is not a loss");
});

/** Hourly candles from `from` to `to`, flat at 100, with `dips` — a night's low or high where asked. */
function hoursOf(from, to, marks = {}) {
  const out = [];
  for (let t = from; t < to; t += H) {
    const m = marks[t] ?? {};
    out.push({ t, o: 100, h: m.h ?? 100.2, l: m.l ?? 99.8, c: 100 });
  }
  return out;
}

test("the night ahead: from four hours before 22:00 local to 08:00, and none earlier in the day", () => {
  const day = Date.UTC(2026, 10, 11);
  const input = { side: "long", price: 100, size: 1, guard: 92, stop: null, fundingHourly: 0.0000125, hours: [], offset: 0 };
  assert.equal(nightCheck({ ...input, now: day + 18 * H - 1 }), null, "a ms more than four hours before");
  const evening = nightCheck({ ...input, now: day + 18 * H });
  assert.deepEqual([evening.from, evening.until, evening.hours], [day + 22 * H, day + DAY + 8 * H, 10]);
  const late = nightCheck({ ...input, now: day + 23 * H });
  assert.deepEqual([late.from, late.until, late.hours], [day + 23 * H, day + DAY + 8 * H, 9], "inside it: from now");
  assert.equal(nightCheck({ ...input, now: day + 8 * H }), null, "08:00 is morning");
  assert.equal(nightCheck({ ...input, now: day + 8 * H - 60_000 }).hours, 1 / 60);
  // Kyiv, UTC+2: its 22:00 is 20:00 UTC.
  assert.deepEqual(nightAhead(day + 16 * H, -120), { from: day + 20 * H, until: day + DAY + 6 * H });
  assert.equal(nightCheck({ ...input, now: day + 16 * H, offset: -120 }).hours, 10);
  // Half-hour zones keep the hour of their own clock: India, UTC+5:30.
  assert.deepEqual(nightAhead(day + 12 * H, -330), { from: day + 16 * H + 30 * 60_000, until: day + DAY + 2 * H + 30 * 60_000 });
});

test("the night: its exit, the night's funding, the worst night of thirty — and whether it would have reached the exit", () => {
  const day0 = Date.UTC(2026, 9, 10);
  const now = day0 + 31 * DAY + 18 * H;
  // One night, 15 nights ago, falls 10 % at 03:00; another rises 6 % at 01:00.
  const dip = day0 + 16 * DAY + 3 * H;
  const pop = day0 + 20 * DAY + H;
  const hours = hoursOf(day0, now, { [dip]: { l: 90 }, [pop]: { h: 106 } });
  assert.equal(nightsOf(hours, now, 0).length, 30, "thirty whole nights");
  const input = { side: "long", price: 100, size: 2, guard: 92, stop: null, fundingHourly: 0.0000125, hours, now, offset: 0 };
  const long = nightCheck(input);
  assert.equal(long.code, "OVERNIGHT");
  assert.ok(Math.abs(long.worstShare - 0.1) < 1e-12, `${long.worstShare}`);
  assert.equal(long.worstAt, day0 + 15 * DAY + 22 * H, "the night it was: its first hour");
  assert.equal(long.widestShare, long.worstShare);
  assert.equal(long.guardShare, 0.08);
  assert.deepEqual([long.exitBy, long.exitShare, long.exitLossUsd], ["guard", 0.08, 16]);
  assert.equal(long.fundingUsd, 200 * 0.0000125 * 10, "a long pays a positive rate");
  assert.equal(long.reachesExit, true, "a 10 % night would have reached a Guard 8 % away");
  assert.equal(nightCheck({ ...input, guard: 90 }).reachesExit, true, "exactly at it");
  assert.equal(nightCheck({ ...input, guard: 89.9 }).reachesExit, false);
  const withStop = nightCheck({ ...input, stop: 95 });
  assert.deepEqual([withStop.exitBy, withStop.exitShare], ["stop", 0.05], "the person's stop is nearer: it fires first");
  const short = nightCheck({ ...input, side: "short", guard: 108 });
  assert.ok(Math.abs(short.worstShare - 0.06) < 1e-12, "a short's worst night is the rise");
  assert.equal(short.fundingUsd, -200 * 0.0000125 * 10, "a short receives it");
  assert.equal(short.reachesExit, false);
  const blind = nightCheck({ ...input, hours: [], guard: null, fundingHourly: null });
  assert.deepEqual([blind.nights, blind.worstShare, blind.exitBy, blind.fundingUsd, blind.reachesExit], [0, null, null, null, false], "not read is said as not read");
  // A night with an hour missing is not a whole night.
  const gap = hours.filter((b) => b.t !== day0 + 5 * DAY + 2 * H);
  assert.equal(nightsOf(gap, now, 0).length, 30, "one hour less is still a night where the clocks change");
  const gaps = gap.filter((b) => b.t !== day0 + 5 * DAY + 3 * H);
  assert.equal(nightsOf(gaps, now, 0).length, 29, "two missing: that night is not read");
});

test("every check at once, in one order; against the trend only while the rules say so", () => {
  const day = Date.UTC(2026, 10, 11);
  const now = day + 23 * H;
  const exits = [{ coin: "BTC", side: "long", at: now - 3 * H, netUsd: -1 }, { coin: "BTC", side: "long", at: now - 2 * H, netUsd: -1 }];
  const input = {
    rules: rules({ dayLimit: { lossUsd: 5 } }),
    coin: "BTC",
    side: "long",
    board: board("down", "down", "down"),
    exits,
    topUp: { fills: [fill(day + 10 * H, -6)], funding: [], ledger: [deposit(day + 22 * H, 20)], offset: 0 },
    night: { price: 100, size: 1, guard: 92, stop: null, fundingHourly: 0.0000125, hours: [], offset: 0 },
    now,
  };
  assert.deepEqual(planChecks(input).map((c) => c.code), PLAN_CHECK_CODES);
  assert.deepEqual(planChecks({ ...input, rules: rules({ warnAgainstTrend: false, dayLimit: { lossUsd: 5 } }) }).map((c) => c.code), ["REENTRY_AFTER_GUARD", "TOPUP_AFTER_LIMIT", "OVERNIGHT"]);
  assert.deepEqual(planChecks({ ...input, board: board("up", "up", "up"), exits: [], topUp: null, night: null }), []);
});

/* ------------------------------------------------------------ the rules -- */

test("the rules' verdict: nothing set — everything goes; a way out always goes; each rule at its edge", () => {
  const plan = makePlan(btc({ stop: 98_000 })).plan;
  const action = { opens: true, coin: "BTC", side: "long", size: plan.size };
  const base = { rules: RULES_DEFAULT, action, plan: null, day: null, week: weekOf(RULES_DEFAULT), exits: [], now: WED };
  assert.deepEqual(rulesCheck(base), { ok: true, problem: null, resetsAt: null }, "as before");
  const spent = weekOf(rules(), -20);
  assert.equal(rulesCheck({ ...base, rules: rules(), week: spent, action: { ...action, opens: false } }).ok, true, "a close goes whatever the week");
  assert.deepEqual(rulesCheck({ ...base, rules: rules(), week: spent }), { ok: false, problem: "WEEK_BUDGET", resetsAt: spent.until });
  assert.equal(rulesCheck({ ...base, rules: rules(), week: weekOf(rules(), -19.99) }).ok, true);
  assert.equal(rulesCheck({ ...base, rules: rules(), week: weekStanding(rules(), null, WED, 0) }).problem, "WEEK_UNREAD");

  // The day limit is the account's own check, first.
  const dayRules = sanitizeRules({ dayLimit: { lossUsd: 5 } });
  const today = dayTally([fill(WED - H, -5)], [], WED, 0);
  assert.equal(rulesCheck({ ...base, rules: dayRules, day: today }).problem, "DAY_LOSS");
  assert.equal(rulesCheck({ ...base, rules: dayRules, day: null }).problem, "DAY_UNREAD");

  // The pause after the Guard: four hours on its market, to the ms.
  const paused = sanitizeRules({ pauseAfterGuardHours: 4 });
  const exit = (at, coin = "BTC") => [{ coin, side: "long", at, netUsd: -1 }];
  assert.deepEqual(rulesCheck({ ...base, rules: paused, exits: exit(WED - 4 * H + 1) }), { ok: false, problem: "GUARD_PAUSE", resetsAt: WED + 1 });
  assert.equal(rulesCheck({ ...base, rules: paused, exits: exit(WED - 4 * H) }).ok, true, "four hours on, it goes");
  assert.equal(rulesCheck({ ...base, rules: paused, exits: exit(WED - H, "ETH") }).ok, true, "another market");
  assert.equal(rulesCheck({ ...base, rules: paused, exits: [...exit(WED - 3 * H), { coin: "BTC", side: "short", at: WED - H, netUsd: -1 }] }).resetsAt, WED + 3 * H, "the latest close of the market, either side");

  // Plan only: a plan of this market and side, and no larger than it.
  const only = sanitizeRules({ planOnly: true });
  assert.equal(rulesCheck({ ...base, rules: only }).problem, "PLAN_REQUIRED");
  assert.equal(rulesCheck({ ...base, rules: only, plan, action: { ...action, side: "short" } }).problem, "PLAN_REQUIRED");
  assert.equal(rulesCheck({ ...base, rules: only, plan, action: { ...action, coin: "ETH" } }).problem, "PLAN_REQUIRED");
  assert.equal(rulesCheck({ ...base, rules: only, plan }).ok, true);
  assert.equal(rulesCheck({ ...base, rules: only, plan, action: { ...action, size: plan.size + plan.lot / 2 } }).ok, true, "within half a lot");
  assert.equal(rulesCheck({ ...base, rules: only, plan, action: { ...action, size: plan.size + plan.lot } }).problem, "PLAN_SIZE");
  assert.equal(rulesCheck({ ...base, plan: null }).ok, true, "plan only off: no plan needed");
});

/* ---------------------------------------------------------- the journal -- */

test("a journal entry: the plan and the market at the entry; headlines and checks kept clean; the person's line later", () => {
  const plan = makePlan(btc({ stop: 98_000 })).plan;
  const b = board("down", "down", "up");
  const e = planEntry({ coin: "BTC", side: "long", at: WED, plan, price: 100_010, fundingHourly: 0.0000125, board: b, news: ["n:1", "n:2", "n:1", "bad id!", "n:3", "n:4"], replay: "r_abc", checks: [{ code: "OVERNIGHT" }, "AGAINST_TREND"] });
  assert.equal(e.id, `BTC:long:${WED}`);
  assert.deepEqual(e.news, ["n:1", "n:2", "n:3"], "three at most, each once, only ids");
  assert.deepEqual(e.checks, ["AGAINST_TREND", "OVERNIGHT"], "in the checks' own order");
  assert.deepEqual(e.trend, { "1h": { way: "down", adx: 30 }, "4h": { way: "down", adx: 30 }, "1d": { way: "up", adx: 30 } });
  assert.equal(e.plan, plan);
  assert.equal(e.note, null);
  assert.equal(planEntry({ coin: "ETH", side: "long", at: WED, plan, price: 3_000, fundingHourly: null, board: b }).plan, null, "another market's plan is not this trade's");
  assert.equal(planEntry({ coin: "BTC", side: "long", at: WED, plan: null, price: 1, fundingHourly: Number.NaN, board: board(null, null, null) }).fundingHourly, null);
  const noted = notedEntry(e, "  closed early: news  ");
  assert.equal(noted.note, "closed early: news");
  assert.equal(notedEntry(noted, "").note, null);
  assert.equal(replayedEntry(e, "r_new").replay, "r_new");
  assert.equal(replayedEntry(e, "no spaces please").replay, null);

  // Read back from the device: the same entry; half an entry is none.
  assert.deepEqual(sanitizePlanEntry(JSON.parse(JSON.stringify(noted))), noted);
  assert.equal(sanitizePlanEntry({ ...noted, coin: "B T C" }), null);
  assert.equal(sanitizePlanEntry({ ...noted, plan: { ...plan, why: "hunch" } }), null);
  assert.equal(sanitizePlanEntry({ ...noted, plan: { ...plan, stopFrom: "wish" } }), null);
  assert.equal(sanitizePlanEntry("{}"), null);
  const odd = sanitizePlanEntry({ ...JSON.parse(JSON.stringify(e)), news: ["n:9", 4, "n:8"], checks: ["NOPE", "OVERNIGHT"], trend: { "1h": { way: "sideways", adx: 1 } } });
  assert.deepEqual([odd.news, odd.checks, odd.trend["1h"], odd.trend["4h"]], [["n:9", "n:8"], ["OVERNIGHT"], null, null]);
});

/* ----------------------------------------------------------- the mirror -- */

const trade = (id, openedAt, closedAt, net, o = {}) => ({ id, coin: "BTC", side: "long", openedAt, closedAt, partial: false, size: 0.0001, entryPrice: 100_000, exitPrice: 99_000, fills: 2, feeHyperliquid: 0, feeRyntra: 0, funding: 0, closedPnl: net, net, entries: [], ...o });

test("a plan kept or broken: grown past its size, or lost more than one and a half times its risk", () => {
  const plan = { ...makePlan(btc({ stop: 98_000 })).plan };
  assert.deepEqual(planBreaks(plan, { size: plan.size, net: -plan.riskUsd }), []);
  assert.deepEqual(planBreaks(plan, { size: plan.size + plan.lot / 2, net: -plan.riskUsd * PLAN.brokenLoss }), [], "at both edges: kept");
  assert.deepEqual(planBreaks(plan, { size: plan.size + plan.lot, net: 0 }), ["ADDED"]);
  assert.deepEqual(planBreaks(plan, { size: plan.size, net: -plan.riskUsd * PLAN.brokenLoss - 0.001 }), ["LOSS_OVER_RISK"]);
  assert.deepEqual(planBreaks(plan, { size: plan.size * 3, net: -plan.riskUsd * 3 }), ["ADDED", "LOSS_OVER_RISK"]);
});

test("the mirror's entries: a trade's own, within five minutes of its opening, each once", () => {
  const e = (at, side = "long") => planEntry({ coin: "BTC", side, at, plan: null, price: 1, fundingHourly: null, board: board(null, null, null) });
  const t = [trade("a", WED, WED + H, 1), trade("b", WED + 2 * H, WED + 3 * H, 1)];
  const m = entriesOfTrades(t, [e(WED + PLAN.matchMs), e(WED + 2 * H + PLAN.matchMs + 1), e(WED + 2 * H, "short")]);
  assert.equal(m.get("a").at, WED + PLAN.matchMs, "five minutes on: its own");
  assert.equal(m.has("b"), false, "a ms past, or the other side: none");
  const twice = entriesOfTrades([trade("a", WED, null, 0), trade("c", WED + 60_000, null, 0)], [e(WED + 30_000)]);
  assert.equal(twice.size, 1, "one entry, one trade");
});

test("how a trade stood to the trend: all three with it, all three against, mixed, not read", () => {
  const t = (a, b, c) => ({ "1h": a && { way: a, adx: 30 }, "4h": b && { way: b, adx: 30 }, "1d": c && { way: c, adx: 30 } });
  assert.equal(alignmentOf("long", t("up", "up", "up")), "with");
  assert.equal(alignmentOf("long", t("down", "down", "down")), "against");
  assert.equal(alignmentOf("short", t("down", "down", "down")), "with");
  assert.equal(alignmentOf("long", t("up", "down", "up")), "mixed");
  assert.equal(alignmentOf("long", t("down", "down", "flat")), "mixed");
  assert.equal(alignmentOf("long", t("up", "up", null)), "unread");
});

test("the week's mirror: with the trend and against it, plans kept and broken, re-entries after the Guard — counts and nets", () => {
  const plan = makePlan(btc({ stop: 98_000 })).plan;
  const at = (d, h) => MON + d * DAY + h * H;
  const entry = (t, trend, p = plan) => planEntry({ coin: "BTC", side: "long", at: t, plan: p, price: 100_000, fundingHourly: 0.0000125, board: trend });
  const down = board("down", "down", "down");
  const up = board("up", "up", "up");
  const trades = [
    trade("with-kept", at(0, 10), at(0, 14), 2.5),
    trade("against-kept", at(1, 9), at(1, 11), -plan.riskUsd),
    trade("against-broken", at(1, 13), at(1, 20), -3, { size: plan.size * 2 }),
    trade("unplanned", at(2, 1), at(2, 2), -0.5),
    trade("last-week", at(-1, 10), at(-1, 12), -10),
    trade("closes-next-week", at(6, 23), at(7, 1), 4),
    trade("still-open", at(3, 10), null, 0),
  ];
  const entries = [entry(at(0, 10), up), entry(at(1, 9), down), entry(at(1, 13) + 60_000, down), entry(at(2, 1), board("up", "down", "up"), null)];
  // The Guard closed BTC longs twice before the broken one: at 11:00 and 12:30 that Tuesday.
  const exits = [{ coin: "BTC", side: "long", at: at(1, 11), netUsd: -1 }, { coin: "BTC", side: "long", at: at(1, 12.5), netUsd: -1 }];
  const m = weekMirror({ entries, trades, exits, now: WED, offset: 0 });
  assert.deepEqual([m.since, m.until], [MON, MON + 7 * DAY]);
  assert.deepEqual(m.closed, { count: 4, netUsd: 2.5 - plan.riskUsd - 3 - 0.5 });
  assert.equal(m.open, 1);
  assert.deepEqual(m.trend.with, { count: 1, netUsd: 2.5 });
  assert.deepEqual(m.trend.against, { count: 2, netUsd: -plan.riskUsd - 3 });
  assert.deepEqual(m.trend.mixed, { count: 1, netUsd: -0.5 });
  assert.deepEqual(m.trend.unread, { count: 0, netUsd: 0 });
  assert.deepEqual(m.kept, { count: 2, netUsd: 2.5 - plan.riskUsd });
  assert.deepEqual(m.broken, { count: 1, netUsd: -3 });
  assert.deepEqual(m.unplanned, { count: 1, netUsd: -0.5 });
  assert.deepEqual(m.breaks, { ADDED: 1, LOSS_OVER_RISK: 1 });
  assert.deepEqual(m.afterGuard, { count: 1, netUsd: -3 }, "the one opened after two Guard closes");
  const empty = weekMirror({ entries: [], trades: [], exits: [], now: WED, offset: 0 });
  assert.deepEqual([empty.closed, empty.kept, empty.afterGuard], [{ count: 0, netUsd: 0 }, { count: 0, netUsd: 0 }, { count: 0, netUsd: 0 }]);
});

/* -------------------------------------------------------------- a story -- */

test("the story behind it: a $20 week, BTC down on every frame, the Guard twice, money added at night", () => {
  const day = Date.UTC(2026, 10, 12);
  const offset = 0;
  const r = sanitizeRules({ weeklyBudgetUsd: 20, dayLimit: { lossUsd: 10 } });
  const exitsFills = [guardFill(day + 19 * H, { closedPnl: -4.5 }), guardFill(day + 21.5 * H, { closedPnl: -5.6 })];
  const exits = guardExitsOf(exitsFills);
  const lost = exitsFills.map((f) => fill(f.time, f.closedPnl, { fee: f.fee, builderFee: f.builderFee }));
  const now = day + 23 * H;
  const week = weekStanding(r, weekTally(lost, [], now, offset), now, offset);
  assert.ok(week.lossLeftUsd < 10, `the week has ${week.lossLeftUsd.toFixed(2)} of $20 left`);

  // The third long: the plan at the Guard's line cannot be made with what a trade may risk…
  const third = makePlan({ coin: "BTC", szDecimals: 5, side: "long", why: "other", price: 70_000, guard: 51_800, takerRate: TAKER, rules: r, week, now });
  assert.equal(third.problem, "BELOW_MINIMUM");
  // …and every warning stands beside the buttons.
  const checks = planChecks({
    rules: r,
    coin: "BTC",
    side: "long",
    board: board("down", "down", "down"),
    exits,
    topUp: { fills: lost, funding: [], ledger: [deposit(now - 30 * 60_000, 20)], offset },
    night: { price: 70_000, size: 0.0002, guard: 51_800, stop: null, fundingHourly: 0.0000125, hours: [], offset },
    now,
  });
  assert.deepEqual(checks.map((c) => c.code), ["AGAINST_TREND", "REENTRY_AFTER_GUARD", "TOPUP_AFTER_LIMIT", "OVERNIGHT"]);
  // None of them refuses: with no «plan only» and the day limit already reached, it is the day limit that holds.
  const verdict = rulesCheck({ rules: r, action: { opens: true, coin: "BTC", side: "long", size: 0.0002 }, plan: null, day: dayTally(lost, [], now, offset), week, exits, now });
  assert.equal(verdict.problem, "DAY_LOSS");
  assert.equal(verdict.resetsAt, day + DAY);
});
