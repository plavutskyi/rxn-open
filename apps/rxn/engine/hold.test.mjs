import { test } from "node:test";
import assert from "node:assert/strict";

import { dayBounds, tallyBetween } from "./day-limit.ts";
import {
  entryOfPlan,
  HOLD,
  HOLD_START,
  holdCancel,
  holdClosed,
  holdEntered,
  holdLeverage,
  holdMatches,
  holdOf,
  holdOrderProblem,
  holdRisk,
  holdSizeAt,
  holdStep,
  holdTerms,
  planHoldable,
  trendAgrees,
} from "./hold.ts";
import { BOT_IDS, BOT_RULES, MANDATE, mandateProblem, orderProblem, orderRiskUsd, paramsHash, runUsage } from "./mandate.ts";
import { hostProblem, PAPER_HOSTS, PILOT_HOSTS } from "./pilot.ts";
import { lossPerCoin, makePlan, sanitizeRules, tradeRisk, weekStanding } from "./plan.ts";

/**
 * «Hold this plan for me»: a plan becomes a bot's mandate inside the person's own rules, and the bot does that
 * plan and nothing past it. A test for each edge: the rules, the week, the leverage, the market, the entry's condition,
 * the stop, the take, the size, the risk, once.
 */

const H = 3_600_000;
/** Wednesday 11 Nov 2026, 12:00 UTC. */
const WED = Date.UTC(2026, 10, 11, 12);
const TAKER = 0.00045 + 0.00005;
const ACCOUNT = "0x00000000000000000000000000000000000000a1";
const AGENT = "0x00000000000000000000000000000000000000b2";
const RUN = "0x0123456789abcdef";

const rules = (o = {}) => sanitizeRules({ weeklyBudgetUsd: 20, ...o });
const tally = (now, result = 0) => {
  const { since, until } = { since: Date.UTC(2026, 10, 9), until: Date.UTC(2026, 10, 16) };
  return { since, until, result, closed: result, fees: 0, funding: 0, volume: 0, orders: 0 };
};
const weekOf = (r, result = 0, now = WED) => weekStanding(r, tally(now, result), now, 0);
const today = (now = WED, result = 0) => ({ ...tallyBetween([], [], dayBounds(now, 0).since, dayBounds(now, 0).until), result });
const read = (way) => ({ way, adx: 30, close: 100, mean: 101, streak: 3, at: 0 });
const board = (h1, h4, d1 = "flat") => ({ "1h": h1 === null ? null : read(h1), "4h": h4 === null ? null : read(h4), "1d": read(d1) });

/** A long BTC plan from the engine itself: $1 of risk at a stop 1 % under 100 000, a take 2 % over. */
function planOf(o = {}) {
  const r = o.rules ?? rules();
  const res = makePlan({ coin: "BTC", szDecimals: 5, side: "long", why: "level", price: 100_000, stop: 99_000, guard: null, target: 102_000, takerRate: TAKER, rules: r, week: weekOf(r), now: WED, ...o.plan });
  assert.ok(res.plan, `plan: ${res.problem}`);
  return res.plan;
}

function input(o = {}) {
  const r = o.rules ?? rules();
  return {
    plan: o.planValue ?? planOf({ rules: r }),
    szDecimals: 5,
    rules: r,
    week: o.week ?? weekOf(r),
    day: "day" in o ? o.day : today(),
    exits: o.exits ?? [],
    price: 100_000,
    takerRate: TAKER,
    marketMaxLeverage: 40,
    freeUsd: 1_000,
    fundingHourly: 0.0000125,
    account: ACCOUNT,
    agent: AGENT,
    network: "testnet",
    chainId: 421614,
    runId: RUN,
    keyValidUntil: WED + 30 * 24 * H,
    runs: [],
    revoked: new Set(),
    accountValueUsd: 1_000,
    now: WED,
    ...o.input,
  };
}

const ok = (res) => {
  assert.equal(res.ok, true, `refused: ${res.problem} ${res.mandate?.code ?? ""} ${res.mandate?.words ?? ""}`);
  return res;
};

test("the plan bot is one of the engine's bots: one market, its stop line, 1× to 3×, Demo's tab; live nowhere yet", () => {
  assert.ok(BOT_IDS.includes("plan"));
  assert.deepEqual(BOT_RULES.plan, { leverage: 1, maxLeverage: 3, ordersPerHour: 6, needsStopLine: true, dexes: false, markets: 1, reduceOnly: false });
  assert.deepEqual(PILOT_HOSTS.plan, [], "real money: no live executor runs it yet, so no host opens it");
  assert.equal(hostProblem("plan", "desktop", ["BTC"]), "HOST", "not even the desktop app");
  assert.equal(hostProblem("plan", "tab", ["BTC"]), "HOST");
  assert.deepEqual(PAPER_HOSTS.plan, ["tab", "desktop"], "Demo: the tab");
  assert.equal(hostProblem("plan", "tab", ["BTC"], "paper"), null);
});

test("a plan becomes a mandate: the plan's market, stop, risk; the week's budget bounds the loss; the lowest leverage", () => {
  const plan = planOf();
  const res = ok(holdOf(input()));
  const { params, mandate, risk } = res;
  assert.equal(mandateProblem(mandate), null);
  assert.equal(mandate.strategy.id, "plan");
  assert.equal(mandate.strategy.paramsHash, paramsHash(params));
  assert.ok(holdMatches(params, mandate));
  assert.deepEqual(mandate.markets, ["BTC"]);
  assert.equal(mandate.stopLine, 99_000, "the plan's stop is the stop line");
  assert.equal(params.size, plan.size);
  assert.equal(params.riskUsd, plan.riskUsd);
  assert.ok(mandate.riskPerTradeUsd >= plan.riskUsd - 1e-9 && mandate.riskPerTradeUsd <= 1, "one trade: the plan's risk, within the rule's $1");
  assert.ok(risk.usd <= mandate.maxLossUsd + 1e-9, "the worst case fits the loss limit");
  assert.ok(mandate.maxLossUsd <= 20, "the loss limit fits the week's budget");
  assert.ok(Math.abs(risk.gap - 99_000 * plan.size * MANDATE.gapBps / 10_000) < 1e-9, "a gap past the stop is counted");
  assert.equal(params.leverage, 1, "the lowest leverage the money backs");
  assert.equal(mandate.maxLeverage, 1);
  assert.equal(mandate.leverageConfirmed, false);
  assert.deepEqual(params.entry, { kind: "now" }, "a plan on a level enters at once");
  assert.equal(params.entryUntil, WED + HOLD.entryMs);
  assert.equal(params.holdUntil, Date.UTC(2026, 10, 16), "it holds to the week's end, the week its budget is for");
  assert.equal(mandate.validUntil, params.holdUntil);
  const terms = holdTerms(params, mandate);
  assert.equal(terms.riskUsd, plan.riskUsd);
  assert.equal(terms.stop, 99_000);
});

test("a plan made on the trend enters when the trend agrees; any other reason at once", () => {
  assert.deepEqual(entryOfPlan("trend"), { kind: "trend" });
  for (const why of ["level", "news", "other"]) assert.deepEqual(entryOfPlan(why), { kind: "now" });
  const plan = planOf({ plan: { why: "trend" } });
  assert.deepEqual(ok(holdOf(input({ planValue: plan }))).params.entry, { kind: "trend" });
  assert.equal(trendAgrees("long", board("up", "up", "down")), true, "1h and 4h up: a long agrees (the day may differ)");
  assert.equal(trendAgrees("long", board("up", "flat")), false);
  assert.equal(trendAgrees("short", board("down", "down")), true);
  assert.equal(trendAgrees("long", board(null, "up")), false, "not read is not agreeing");
  assert.equal(trendAgrees("long", null), false);
});

test("the rules hold the start as they hold an order: the day's limit, the week's budget, the pause after the Guard", () => {
  const r = rules({ dayLimit: { lossUsd: 5 } });
  assert.equal(holdOf(input({ rules: r, day: today(WED, -5) })).problem, "DAY_LOSS");
  assert.equal(holdOf(input({ rules: r, day: null })).problem, "DAY_UNREAD", "not read is not zero");
  const spent = rules();
  assert.equal(holdOf(input({ rules: spent, week: weekOf(spent, -20) })).problem, "WEEK_BUDGET");
  assert.equal(holdOf(input({ rules: spent, week: weekStanding(spent, null, WED, 0) })).problem, "WEEK_UNREAD");
  const paused = rules({ pauseAfterGuardHours: 4 });
  const held = holdOf(input({ rules: paused, exits: [{ coin: "BTC", side: "long", at: WED - H, netUsd: -1 }] }));
  assert.equal(held.problem, "GUARD_PAUSE");
  assert.equal(held.resetsAt, WED + 3 * H);
});

test("a plan riskier than the rules now allow is refused; the worst case past what the week has left too", () => {
  const plan = planOf();
  assert.equal(holdOf(input({ rules: rules({ riskPerTradeUsd: 0.5 }), planValue: plan })).problem, "RISK", "the rule was made stricter since the plan");
  /* $0.90 of the week left: the plan's $1 and a gap past its stop do not fit. */
  const r = rules();
  assert.equal(holdOf(input({ rules: r, week: weekOf(r, -19.1), planValue: plan })).problem, "WEEK_LEFT");
  /* No budget, no risk rule: the plan alone bounds it. */
  const none = sanitizeRules({});
  const free = makePlan({ coin: "BTC", szDecimals: 5, side: "long", why: "news", price: 100_000, stop: 99_000, guard: null, takerRate: TAKER, rules: none, week: weekStanding(none, null, WED, 0), riskUsd: 3, now: WED }).plan;
  const res = ok(holdOf(input({ rules: none, week: weekStanding(none, null, WED, 0), planValue: free })));
  assert.equal(res.params.holdUntil, WED + HOLD.holdMs, "no budget: the mandate's own length");
  assert.ok(res.mandate.maxLossUsd >= res.risk.usd - 1e-9);
});

test("a tight stop: the worst case fits what the week has left, the position does not — NOTIONAL, never the gap's words", () => {
  const r = rules();
  /* $1 of risk at a stop 0.5 % and 0.2 % under BTC, and 0.2 % over ETH for a short: a large position for the risk. */
  const tight = [
    planOf({ plan: { stop: 99_500, target: null } }),
    planOf({ plan: { stop: 99_800, target: null } }),
    makePlan({ coin: "ETH", szDecimals: 4, side: "short", why: "level", price: 3_000, stop: 3_006, guard: null, target: null, takerRate: TAKER, rules: r, week: weekOf(r), now: WED }).plan,
  ];
  for (const plan of tight) {
    const at = { price: plan.price };
    const full = ok(holdOf(input({ planValue: plan, input: at })));
    const worst = full.risk.usd;
    const twentieth = full.risk.notional / MANDATE.notionalPerLoss;
    assert.ok(twentieth > worst + 1, `${plan.coin} ${plan.stop}: a twentieth of the position (${twentieth}) above the worst case (${worst})`);
    assert.ok(full.mandate.maxLossUsd >= twentieth - 0.01, "the loss limit holds the position's twentieth");
    const left = (worst + twentieth) / 2;
    assert.equal(holdOf(input({ planValue: plan, week: weekOf(r, left - 20), input: at })).problem, "NOTIONAL", "the gap fits: the size is what is too large");
    assert.equal(holdOf(input({ planValue: plan, week: weekOf(r, worst - 0.05 - 20), input: at })).problem, "WEEK_LEFT", "the worst case itself does not fit");
    assert.equal(ok(holdOf(input({ planValue: plan, week: weekOf(r, twentieth + 0.05 - 20), input: at }))).ok, true, "a twentieth left: it holds");
  }
  /* 0.5 % under BTC: a worst case near $3.74 and a twentieth of $6.25 — $5 left is the size's refusal, not the gap's. */
  assert.equal(holdOf(input({ planValue: tight[0], week: weekOf(r, -15) })).problem, "NOTIONAL");
  /* 0.2 %: a worst case near $5.40 — $5 left is the gap's; $8 left is the size's (a twentieth of $10). */
  assert.equal(holdOf(input({ planValue: tight[1], week: weekOf(r, -15) })).problem, "WEEK_LEFT");
  assert.equal(holdOf(input({ planValue: tight[1], week: weekOf(r, -12) })).problem, "NOTIONAL");
});

test("only Hyperliquid's own perps; a plan at its stop already, or one not whole, is no plan to hold", () => {
  const plan = planOf();
  assert.equal(holdOf(input({ planValue: { ...plan, coin: "xyz:TSLA" } })).problem, "MARKET");
  assert.equal(holdOf(input({ planValue: { ...plan, coin: "*" } })).problem, "MARKET");
  assert.equal(holdOf(input({ input: { price: 99_000 } })).problem, "PRICE", "the price at the stop: wrong before it starts");
  assert.equal(holdOf(input({ input: { price: null } })).problem, "PRICE");
  assert.equal(holdOf(input({ planValue: { ...plan, size: 0 } })).problem, "PLAN");
  assert.equal(holdOf(input({ planValue: { ...plan, target: 99_500 } })).problem, "PLAN", "a take under a long's price");
  assert.equal(holdOf(input({ planValue: { ...plan, stop: 100_500 } })).problem, "PLAN", "a stop over a long's price");
  assert.equal(planHoldable(plan), true);
  assert.equal(holdOf(input({ input: { fundingHourly: null } })).problem, "FUNDING", "funding not read: the worst case is not counted on nothing");
  assert.equal(holdOf(input({ input: { entry: { kind: "price", price: 98_500 } } })).problem, "PLAN", "an entry price beyond the stop");
});

test("the leverage: the lowest the money backs, never past 3×, the market's or the daily limit's; the Guard beyond the stop", () => {
  const plan = planOf();
  /* $1 000 free backs a position of about $160 at 1×. */
  assert.equal(ok(holdOf(input())).params.leverage, 1);
  const two = ok(holdOf(input({ input: { freeUsd: plan.notionalUsd / 1.5 } })));
  assert.equal(two.params.leverage, 2, "the free money backs it at 2×");
  assert.equal(two.mandate.leverageConfirmed, true, "above 1× the line says it and the tap says yes");
  assert.equal(holdOf(input({ input: { freeUsd: plan.notionalUsd / 3.5 } })).problem, "MARGIN", "3× is the ceiling");
  assert.equal(holdOf(input({ rules: rules({ dayLimit: { leverage: 1 } }), input: { freeUsd: plan.notionalUsd / 1.5 } })).problem, "MARGIN", "the daily limit's leverage is a ceiling too");
  /* A stop 30 % away: at 3× the Guard (80 % of the way to the liquidation) stands before it. */
  const far = holdLeverage({ side: "long", price: 100, stop: 70, size: 1, notional: 100, freeUsd: 40, marketMax: 40, cap: 3 });
  assert.deepEqual(far, { leverage: null, problem: "GUARD" });
  assert.deepEqual(holdLeverage({ side: "long", price: 100, stop: 70, size: 1, notional: 100, freeUsd: 200, marketMax: 40, cap: 3 }), { leverage: 1, problem: null }, "1× never liquidates a long");
  assert.deepEqual(holdLeverage({ side: "short", price: 100, stop: 110, size: 1, notional: 100, freeUsd: 40, marketMax: 40, cap: 3 }), { leverage: 3, problem: null });
  /* A short at 1× is liquidated near 197.5: the Guard at about 178 — a stop at 130 stands before it, one at 185 does not. */
  assert.deepEqual(holdLeverage({ side: "short", price: 100, stop: 130, size: 1, notional: 100, freeUsd: 1_000, marketMax: 40, cap: 3 }), { leverage: 1, problem: null });
  assert.deepEqual(holdLeverage({ side: "short", price: 100, stop: 185, size: 1, notional: 100, freeUsd: 1_000, marketMax: 40, cap: 3 }), { leverage: null, problem: "GUARD" });
});

test("the mandate's own start: the run id taken, the account too small for every run together", () => {
  const first = ok(holdOf(input()));
  assert.equal(holdOf(input({ input: { runs: [{ mandate: first.mandate }] } })).mandate?.code, "RUN_TAKEN");
  assert.equal(holdOf(input({ input: { accountValueUsd: 1 } })).mandate?.code, "KEY_LOSS");
  assert.equal(holdOf(input({ input: { personOnMarket: true } })).mandate?.code, "PERSON", "the person's own position on the market: one market, one run");
});

test("the worst case: the plan's risk, a gap past the stop, the funding against it; a short may hold up to its stop's worth", () => {
  const r = holdRisk({ side: "long", planPrice: 100, stop: 99, size: 2, riskUsd: 2.5, fundingHourly: 0.0001, hours: 10 });
  assert.equal(r.toStop, 2);
  assert.ok(Math.abs(r.fees - 0.5) < 1e-12);
  assert.ok(Math.abs(r.gap - 99 * 2 * 0.02) < 1e-12);
  assert.ok(Math.abs(r.funding - 0.0001 * 10 * 200 * 1.5) < 1e-12);
  assert.ok(Math.abs(r.usd - (2.5 + r.gap + r.funding)) < 1e-12);
  assert.equal(holdRisk({ side: "long", planPrice: 100, stop: 99, size: 2, riskUsd: 2.5, fundingHourly: -0.0001, hours: 10 }).funding, 0, "funding paid to a long is never counted as a gain");
  assert.equal(holdRisk({ side: "short", planPrice: 100, stop: 103, size: 1, riskUsd: 3.5, fundingHourly: 0, hours: 1 }).notional, 103);
});

test("the size at the entry: the plan's, or less where the stop stands farther — never more, never past the stop", () => {
  const p = { side: "long", stop: 99_000, size: 0.0006, riskUsd: 1, takerRate: TAKER, szDecimals: 5 };
  assert.equal(holdSizeAt(p, 99_500), 0.0006, "closer to the stop: the plan's size, a smaller risk");
  const higher = holdSizeAt(p, 101_000);
  assert.ok(higher < 0.0006 && higher * lossPerCoin(101_000, 99_000, TAKER) <= 1 + 1e-9, "farther: smaller, never past the risk");
  assert.equal(holdSizeAt(p, 99_000), 0);
  assert.equal(holdSizeAt(p, 98_000), 0);
});

/* ---------------------------------------------------------------- run -- */

const go = { ok: true, problem: null, resetsAt: null };
function params(o = {}) {
  return ok(holdOf(input(o))).params;
}
const see = (o = {}) => ({ now: WED + 60_000, price: 100_000, board: null, position: 0, stopOn: false, takeOn: false, verdict: go, pending: false, ...o });

test("waiting: it enters once at once — the plan's stop and take with the entry, sized at the price", () => {
  const p = params();
  const step = holdStep(p, HOLD_START, see());
  assert.equal(step.wait, null);
  assert.deepEqual(step.actions, [{ kind: "enter", side: "long", size: holdSizeAt(p, 100_000), price: 100_000, stop: 99_000, take: 102_000 }]);
  assert.equal(step.state.phase, "waiting", "the entry is not the bot's until it fills");
  assert.equal(holdStep(p, HOLD_START, see({ pending: true })).wait, "SENT", "never twice while one is on its way");
});

test("waiting: the plan's condition, the take passed, the market not flat, the rules, the $10 — each a reason to wait", () => {
  const trend = params({ planValue: planOf({ plan: { why: "trend" } }) });
  assert.equal(holdStep(trend, HOLD_START, see({ board: board("up", "down") })).wait, "TREND");
  assert.equal(holdStep(trend, HOLD_START, see()).wait, "READ", "the lights not read: it waits, it never guesses");
  assert.equal(holdStep(trend, HOLD_START, see({ board: board("up", "up") })).actions[0]?.kind, "enter");
  const p = params();
  assert.equal(holdStep(p, HOLD_START, see({ price: 102_000 })).wait, "TAKE", "no room left to the take");
  assert.equal(holdStep(p, HOLD_START, see({ position: 0.001 })).wait, "FLAT", "someone else holds this market");
  assert.equal(holdStep(p, HOLD_START, see({ verdict: { ok: false, problem: "DAY_LOSS", resetsAt: null } })).wait, "RULES");
  assert.equal(holdStep(p, HOLD_START, see({ price: null })).wait, "READ");
  /* Far above the plan's price the risk buys under $10. */
  assert.equal(holdStep({ ...p, target: null }, HOLD_START, see({ price: 1_000_000 })).wait, "MINIMUM");
  const at = params({ input: { entry: { kind: "price", price: 99_500 } } });
  assert.equal(holdStep(at, HOLD_START, see()).wait, "PRICE", "a long at a price enters at or under it");
  assert.equal(holdStep(at, HOLD_START, see({ price: 99_400 })).actions[0]?.kind, "enter");
});

test("waiting: the price at the stop ends it with nothing opened; no entry in time ends it", () => {
  const p = params();
  const wrong = holdStep(p, HOLD_START, see({ price: 99_000 }));
  assert.equal(wrong.state.end, "WRONG");
  assert.equal(wrong.state.entered, null);
  assert.deepEqual(wrong.actions, [{ kind: "end", why: "WRONG" }]);
  assert.equal(holdStep(p, HOLD_START, see({ now: p.entryUntil })).state.end, "PASSED");
});

test("holding: the stop and take put back where they went, a close past the stop or the take, never an addition", () => {
  const p = params();
  const held = holdEntered(HOLD_START, { price: 100_000, size: 0.0006, at: WED });
  assert.equal(held.phase, "holding");
  const on = { position: 0.0006, stopOn: true, takeOn: true };
  assert.deepEqual(holdStep(p, held, see(on)).actions, []);
  assert.deepEqual(holdStep(p, held, see({ ...on, stopOn: false })).actions, [{ kind: "exits", stop: 99_000, take: 102_000 }]);
  assert.deepEqual(holdStep(p, held, see({ ...on, takeOn: false })).actions, [{ kind: "exits", stop: 99_000, take: 102_000 }]);
  assert.deepEqual(holdStep(p, held, see({ ...on, price: 98_900 })).actions, [{ kind: "exit", why: "WRONG" }], "past «where I'm wrong»: out");
  assert.deepEqual(holdStep(p, held, see({ ...on, price: 102_100 })).actions, [{ kind: "exit", why: "DONE" }]);
  assert.equal(holdStep(p, held, see({ ...on, position: 0.0012 })).state.end, "CHANGED", "added outside the bot: the plan is no longer its own");
  assert.equal(holdStep(p, held, see({ ...on, position: -0.0006 })).state.end, "CHANGED", "turned");
  assert.equal(holdStep(p, held, see({ ...on, position: 0 })).state.end, "CLOSED");
  assert.equal(holdStep(p, held, see({ ...on, now: p.holdUntil })).state.end, "EXPIRED");
  assert.equal(holdStep(p, held, see({ ...on, pending: true })).wait, "SENT");
  assert.equal(holdEntered(held, { price: 1, size: 1, at: WED }), held, "an entry is seen once");
});

test("the end as it came: the take done, the stop wrong, the Guard, a liquidation, by hand; cancel at any time", () => {
  const held = holdEntered(HOLD_START, { price: 100_000, size: 0.0006, at: WED });
  assert.equal(holdClosed(held, "take", WED).end, "DONE");
  assert.equal(holdClosed(held, "stop", WED).end, "WRONG");
  assert.equal(holdClosed(held, "guard", WED).end, "GUARD");
  assert.equal(holdClosed(held, "liquidation", WED).end, "LIQUIDATED");
  assert.equal(holdClosed(held, "hand", WED).end, "CLOSED");
  assert.equal(holdClosed(held, { own: "DONE" }, WED).end, "DONE");
  assert.equal(holdClosed(HOLD_START, "stop", WED), HOLD_START, "nothing held: nothing closed");
  const cancelled = holdCancel(HOLD_START, WED);
  assert.equal(cancelled.end, "CANCELLED");
  assert.equal(holdStep(params(), cancelled, see()).actions.length, 0, "over: it does nothing more");
  assert.equal(holdCancel(cancelled, WED + 1), cancelled);
});

/* ------------------------------------------------------------- orders -- */

test("every order the bot sends is asked: once, its side, its size, its stop, its risk, its leverage — a way out always goes", () => {
  const res = ok(holdOf(input()));
  const { params: p, mandate: m } = res;
  const usage = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, [], WED);
  const size = holdSizeAt(p, 100_000);
  const order = { coin: "BTC", side: "buy", price: 100_000, size, leverage: p.leverage, reduces: false, stop: 99_000, exitRate: TAKER };
  const ask = (o, s = HOLD_START) => holdOrderProblem(p, m, s, { ...order, ...o }, usage, WED, new Set())?.code ?? null;
  assert.equal(ask({}), null, "the plan's own entry goes");
  assert.ok(orderRiskUsd(100_000, 99_000, size, TAKER) <= p.riskUsd + 1e-9);
  assert.equal(ask({ side: "sell" }), "STOP_SIDE", "a sell over a long's stop line is beyond it");
  assert.equal(ask({ size: p.size * 2 }), "PER_TRADE", "the mandate's own per-trade risk catches twice the size first");
  assert.equal(ask({ size: p.size + 0.00001, price: 99_500 }), "NOTIONAL", "past the plan's size: the mandate's notional catches a long's first");
  assert.equal(ask({ stop: 98_000 }), "PER_TRADE", "a stop farther away: more than one trade may risk");
  assert.equal(ask({ stop: 99_500 }), "PLAN_STOP", "a nearer stop is still not the plan's");
  assert.equal(ask({ leverage: 2 }), "LEVERAGE");
  assert.equal(ask({ coin: "ETH" }), "MARKET");
  const held = holdEntered(HOLD_START, { price: 100_000, size, at: WED });
  assert.equal(ask({}, held), "PLAN_ONCE", "it enters once: never adds, never again");
  assert.equal(ask({ reduces: true, side: "sell", stop: null }, held), null, "a way out goes");
  assert.equal(holdOrderProblem(p, m, HOLD_START, order, usage, m.validUntil, new Set())?.code, "ENDED", "past its time: nothing opens");
  assert.equal(holdOrderProblem(p, m, HOLD_START, order, usage, WED, new Set([`${ACCOUNT}:${RUN}`]))?.code, "REVOKED");
  assert.equal(holdOrderProblem({ ...p, size: p.size * 2 }, m, HOLD_START, order, usage, WED, new Set())?.code, "PLAN", "parameters other than the signed ones");
});

/** Ask a held plan's orders as its signer would: the mandate's usage at the start, nothing revoked. */
function asker(res) {
  const usage = runUsage(res.mandate, [], { riskUsd: 0, notionalUsd: 0 }, [], WED);
  return (order, now = WED, s = HOLD_START) => holdOrderProblem(res.params, res.mandate, s, order, usage, now, new Set())?.code ?? null;
}

test("a long's entry is asked against the plan's take, its entry window and its price — a way out still goes", () => {
  const res = ok(holdOf(input()));
  const { params: p, mandate: m } = res;
  const ask = asker(res);
  const buy = (price, o = {}) => ({ coin: "BTC", side: "buy", price, size: holdSizeAt(p, price), leverage: p.leverage, reduces: false, stop: 99_000, exitRate: TAKER, ...o });
  const usage = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, [], WED);
  /* The take: 102 000. */
  assert.equal(ask(buy(101_900)), null, "under the take: it goes");
  assert.equal(orderProblem(m, buy(103_000), usage, WED, new Set()), null, "the mandate alone lets an entry past the take through");
  assert.equal(ask(buy(103_000)), "PLAN_TAKE", "past the take: nothing left to take");
  assert.equal(ask(buy(102_000)), "PLAN_TAKE", "at the take: the same");
  /* The entry window: 24 hours, as `holdStep` ends the wait. */
  assert.equal(ask(buy(100_000), p.entryUntil - 1), null);
  assert.equal(holdStep(p, HOLD_START, see({ now: p.entryUntil })).state.end, "PASSED");
  assert.equal(ask(buy(100_000), p.entryUntil), "PLAN_TIME", "the window closed: nothing opens");
  assert.ok(WED + 30 * H < m.validUntil, "30 hours on, the mandate still stands");
  assert.equal(orderProblem(m, buy(100_000), usage, WED + 30 * H, new Set()), null);
  assert.equal(ask(buy(100_000), WED + 30 * H), "PLAN_TIME", "the plan's entry does not");
  /* At a price: a long at 99 500 or under. */
  const at = ok(holdOf(input({ input: { entry: { kind: "price", price: 99_500 } } })));
  const askAt = asker(at);
  assert.equal(askAt(buy(99_500)), null, "at the price");
  assert.equal(askAt(buy(99_400)), null, "under it");
  assert.equal(askAt(buy(100_000)), "PLAN_PRICE", "over it: the condition is not met");
  assert.equal(holdStep(at.params, HOLD_START, see()).wait, "PRICE", "the runner waits at the same price");
  /* A way out: the stop, the take, «where I'm wrong», the plan handed back — at any price, after the window. */
  const held = holdEntered(HOLD_START, { price: 100_000, size: holdSizeAt(p, 100_000), at: WED });
  const out = (price, trigger = false) => ({ coin: "BTC", side: "sell", price, size: held.entered.size, leverage: p.leverage, reduces: true, stop: trigger ? price : null, exitRate: TAKER });
  for (const price of [98_000, 99_000, 102_000, 103_000]) {
    assert.equal(ask(out(price), WED + 30 * H, held), null, `out at ${price}, past the window: it goes`);
    assert.equal(ask(out(price, true), WED + 30 * H, held), null, `a stop or a take put back at ${price}: it goes`);
    assert.equal(askAt(out(price), WED + 30 * H, holdCancel(held, WED + H)), null, `handed back at ${price}: a way out still goes`);
  }
});

test("a short's entry is asked the same, mirrored: over the take, before the window closes, at or over its price", () => {
  const r = rules();
  const plan = makePlan({ coin: "ETH", szDecimals: 4, side: "short", why: "level", price: 3_000, stop: 3_060, guard: null, target: 2_900, takerRate: TAKER, rules: r, week: weekOf(r), now: WED }).plan;
  const res = ok(holdOf(input({ planValue: plan, input: { price: 3_000 } })));
  const { params: p, mandate: m } = res;
  const ask = asker(res);
  const sell = (price, o = {}) => ({ coin: "ETH", side: "sell", price, size: holdSizeAt(p, price), leverage: p.leverage, reduces: false, stop: 3_060, exitRate: TAKER, ...o });
  const usage = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, [], WED);
  /* The take: 2 900. */
  assert.equal(ask(sell(2_910)), null, "over the take: it goes");
  assert.equal(orderProblem(m, sell(2_850), usage, WED, new Set()), null, "the mandate alone lets an entry past the take through");
  assert.equal(ask(sell(2_850)), "PLAN_TAKE", "under a short's take: nothing left to take");
  assert.equal(ask(sell(2_900)), "PLAN_TAKE", "at it: the same");
  /* The entry window. */
  assert.equal(ask(sell(3_000), p.entryUntil - 1), null);
  assert.equal(ask(sell(3_000), p.entryUntil), "PLAN_TIME");
  assert.equal(ask(sell(3_000), WED + 30 * H), "PLAN_TIME");
  /* At a price: a short at 3 020 or over. */
  const at = ok(holdOf(input({ planValue: plan, input: { price: 3_000, entry: { kind: "price", price: 3_020 } } })));
  const askAt = asker(at);
  assert.equal(askAt(sell(3_020)), null, "at the price");
  assert.equal(askAt(sell(3_030)), null, "over it");
  assert.equal(askAt(sell(3_000)), "PLAN_PRICE", "under it: the condition is not met");
  assert.equal(holdStep(at.params, HOLD_START, see({ price: 3_000 })).wait, "PRICE", "the runner waits at the same price");
  /* A way out goes at any price, after the window, handed back too. */
  const held = holdEntered(HOLD_START, { price: 3_000, size: p.size, at: WED });
  const out = (price, trigger = false) => ({ coin: "ETH", side: "buy", price, size: p.size, leverage: p.leverage, reduces: true, stop: trigger ? price : null, exitRate: TAKER });
  for (const price of [3_100, 3_060, 2_900, 2_850]) {
    assert.equal(ask(out(price), WED + 30 * H, held), null, `out at ${price}: it goes`);
    assert.equal(ask(out(price, true), WED + 30 * H, held), null, `a stop or a take put back at ${price}: it goes`);
    assert.equal(askAt(out(price), WED + 30 * H, holdCancel(held, WED + H)), null, `handed back at ${price}: it goes`);
  }
});

test("a short plan: its stop above, its take below, the same edges mirrored", () => {
  const r = rules();
  const plan = makePlan({ coin: "ETH", szDecimals: 4, side: "short", why: "trend", price: 3_000, stop: 3_060, guard: null, target: 2_900, takerRate: TAKER, rules: r, week: weekOf(r), now: WED }).plan;
  const res = ok(holdOf(input({ planValue: plan, input: { price: 3_000 } })));
  const p = res.params;
  assert.deepEqual(p.entry, { kind: "trend" });
  assert.equal(res.mandate.stopLine, 3_060);
  assert.equal(holdStep(p, HOLD_START, see({ price: 3_000, board: board("down", "down") })).actions[0]?.side, "short");
  assert.equal(holdStep(p, HOLD_START, see({ price: 3_060 })).state.end, "WRONG");
  assert.equal(holdStep(p, HOLD_START, see({ price: 2_900, board: board("down", "down") })).wait, "TAKE");
  const held = holdEntered(HOLD_START, { price: 3_000, size: p.size, at: WED });
  assert.deepEqual(holdStep(p, held, see({ price: 3_061, position: -p.size, stopOn: true, takeOn: true })).actions, [{ kind: "exit", why: "WRONG" }]);
  assert.equal(holdStep(p, held, see({ price: 3_000, position: p.size, stopOn: true, takeOn: true })).state.end, "CHANGED");
  /* A short may hold up to its stop's worth: one lot past the plan's size fits the mandate — the plan refuses it. */
  const m = res.mandate;
  const usage = runUsage(m, [], { riskUsd: 0, notionalUsd: 0 }, [], WED);
  const order = { coin: "ETH", side: "sell", price: 3_000, size: p.size + 0.0001, leverage: p.leverage, reduces: false, stop: 3_060, exitRate: TAKER };
  const lower = { ...order, price: 2_990 };
  const why = holdOrderProblem(p, m, HOLD_START, lower, usage, WED, new Set())?.code;
  assert.ok(why === "PLAN_SIZE" || why === "PER_TRADE", `past the plan's size: ${why}`);
  assert.equal(holdOrderProblem({ ...p, riskUsd: 100 }, { ...m, riskPerTradeUsd: m.maxLossUsd, strategy: { ...m.strategy, paramsHash: paramsHash({ ...p, riskUsd: 100 }) } }, HOLD_START, order, usage, WED, new Set())?.code, "PLAN_SIZE", "within every risk, still past the plan's size");
});

test("20 000 random plans: a hold never risks more than the plan, nor the plan more than the rules, nor the loss limit more than the week left", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  let held = 0;
  for (let i = 0; i < 20_000; i += 1) {
    const budget = 5 + rnd() * 500;
    const r = rules({ weeklyBudgetUsd: budget, riskPerTradeUsd: rnd() < 0.5 ? null : 0.5 + rnd() * 20 });
    const week = weekOf(r, -rnd() * budget * 0.9);
    const price = 10 + rnd() * 100_000;
    const side = rnd() < 0.5 ? "long" : "short";
    const away = 0.002 + rnd() * 0.25;
    const stop = side === "long" ? price * (1 - away) : price * (1 + away);
    const made = makePlan({ coin: "BTC", szDecimals: 5, side, why: "other", price, stop, guard: null, takerRate: TAKER, rules: r, week, now: WED });
    if (!made.plan) continue;
    const res = holdOf(input({ rules: r, week, planValue: made.plan, input: { price, freeUsd: rnd() * 100_000, accountValueUsd: 1e9 } }));
    if (!res.ok) continue;
    held += 1;
    const { params: p, mandate: m, risk } = res;
    assert.equal(mandateProblem(m), null);
    assert.ok(p.riskUsd <= tradeRisk(r) + 1e-9, `risk ${p.riskUsd} rule ${tradeRisk(r)}`);
    assert.ok(m.maxLossUsd <= week.lossLeftUsd + 1e-6, "the loss limit inside what the week has left");
    assert.ok(risk.usd <= m.maxLossUsd + 1e-9);
    for (const at of [0.95, 1, 1.05]) {
      const q = price * at;
      if (side === "long" ? q <= p.stop : q >= p.stop) continue;
      const size = holdSizeAt(p, q);
      assert.ok(size <= p.size + 1e-12);
      if (size > 0) assert.ok(size * lossPerCoin(q, p.stop, TAKER) <= p.riskUsd + 1e-9, "at any entry price, never past the plan's risk");
    }
  }
  assert.ok(held > 1_000, `enough plans held to mean something: ${held}`);
});
