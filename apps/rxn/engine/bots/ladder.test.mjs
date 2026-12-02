import assert from "node:assert/strict";
import { test } from "node:test";
import { BOT_TENTHS } from "../bot-rates.ts";
import { MIN_ORDER_USD } from "../market.ts";
import * as engine from "./ladder.ts";
import {
  LADDER,
  LADDER_RXN_RATE,
  ladderCost,
  ladderFromBudget,
  ladderBooks,
  ladderKey,
  ladderMinBudget,
  ladderPairCap,
  ladderPaperFills,
  ladderPlan,
  ladderProblem,
  ladderRestingUsd,
  ladderResultOf,
  ladderSettleRate,
  ladderShares,
  ladderSpent,
  ladderSummary,
  ladderTops,
} from "./ladder.ts";

const MARKET = { yes: "#62970", no: "#62971", feeScale: 1 };
const ladder = (over = {}) => ({ ...ladderFromBudget(MARKET, 200), ...over });
const HOUR = 3_600_000;
/** A book of Yes at 48¢ / 50¢: No is its mirror, 50¢ / 52¢. */
const TOPS = { yes: { bid: 0.48, ask: 0.5 }, no: { bid: 0.5, ask: 0.52 } };
const input = (over = {}) => ({ tops: TOPS, resting: [], fills: [], dayElsewhereUsd: 0, msToClose: HOUR, settled: false, ...over });
/** The plan's orders as the venue would hold them: each placed order resting under its key. */
const rest = (plan, before = []) => [...before.filter((o) => !plan.cancel.some((c) => c.id === o.id)), ...plan.place.map((o) => ({ id: o.key, side: o.side, price: o.price, shares: o.shares }))];
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

test("the ladder's rates are the engine's: RXN's 1 bp on a bot's post-only order, Hyperliquid's settlement fee by the deployer's scale", () => {
  assert.equal(LADDER_RXN_RATE, BOT_TENTHS.passive / 100_000);
  assert.equal(LADDER_RXN_RATE, 0.0001);
  near(ladderSettleRate(0), 0.0007);
  near(ladderSettleRate(1), 0.0014);
  near(ladderSettleRate(2), 0.0028);
  assert.ok(ladderPairCap(1) < 1 - 0.0014 && ladderPairCap(1) > 0.998);
});

test("one sum sets a ladder: every cent from 1¢ to 99¢, the venue's least order a rung, everything off a minute before the close", () => {
  const p = ladderFromBudget(MARKET, 200);
  assert.deepEqual(p, { market: MARKET, step: 0.01, low: 0.01, high: 0.99, orderUsd: MIN_ORDER_USD, marketBudgetUsd: 200, dayBudgetUsd: 200, stopBeforeMs: 60_000, hold: "settlement" });
  assert.equal(ladderProblem(p), null);
  assert.equal(ladderProblem(ladderFromBudget(MARKET, ladderMinBudget())), null);
  assert.equal(ladderProblem(ladderFromBudget(MARKET, 20)), "BUDGET", "a rung on each side and RXN's fee do not fit $20");
});

test("a rung costs its dollars or more, and the least budget holds the dearest rung twice: $21.79, not $20.01", () => {
  /* Whole shares, raised to the share: $10 at 99¢ is 11 shares — $10.89, the dearest rung of a ladder on every cent. */
  assert.equal(ladderShares(10, 0.99), 11);
  let dearest = 0;
  for (let cents = 1; cents <= 99; cents += 1) dearest = Math.max(dearest, ladderCost(cents / 100, ladderShares(10, cents / 100)));
  near(dearest, 10.89 * 1.0001);
  near(engine.ladderRungMaxUsd(ladderFromBudget(MARKET, 200)), 10.89 * 1.0001);
  assert.equal(ladderMinBudget(), 21.79);
  assert.equal(ladderMinBudget(ladder({ orderUsd: 25 })), Math.ceil(2 * engine.ladderRungMaxUsd(ladder({ orderUsd: 25 })) * 100) / 100);
  for (const budget of [20.01, 20.69, 20.7, 21.78]) assert.equal(ladderProblem(ladderFromBudget(MARKET, budget)), "BUDGET", `$${budget}`);
  assert.equal(ladderProblem(ladderFromBudget(MARKET, 21.79)), null);
  /* With the least budget a rung stands on each side wherever the book is — every cent of it. */
  for (let cents = 2; cents <= 98; cents += 1) {
    const bid = cents / 100;
    const plan = ladderPlan(ladderFromBudget({ ...MARKET, feeScale: 0 }, ladderMinBudget()), input({ tops: { yes: { bid, ask: Math.round((bid + 0.01) * 100) / 100 }, no: null } }));
    assert.deepEqual(plan.place.map((o) => o.side).sort(), ["no", "yes"], `Yes at ${cents}¢: ${plan.place.map((o) => o.key)}`);
    assert.ok(plan.restingUsd <= ladderMinBudget() + 1e-9);
  }
});

test("two sides or none — the book of Yes 41¢/42¢, No 58¢/59¢: a sum that holds one rung and not both rests nothing", () => {
  /* Yes 25 × 41¢ = $10.25 and No 18 × 58¢ = $10.44: $20.69 and RXN's fee — $20.692069. */
  const BOOK = { yes: { bid: 0.41, ask: 0.42 }, no: { bid: 0.58, ask: 0.59 } };
  near(ladderCost(0.41, ladderShares(10, 0.41)) + ladderCost(0.58, ladderShares(10, 0.58)), 20.69 * 1.0001);
  const market = { ...MARKET, feeScale: 0 };
  /* As a budget: none of the three is a ladder's — nothing is placed, least of all one side. */
  for (const budget of [20.01, 20.69, 20.7]) {
    const plan = ladderPlan(ladderFromBudget(market, budget), input({ tops: BOOK }));
    assert.deepEqual([plan.place, plan.phase], [[], "waiting"], `$${budget}: ${plan.place.map((o) => o.key)}`);
  }
  /* As what the day has left of a $200 budget: $20.01 and $20.69 hold one rung and not the pair — nothing rests; $20.70 holds both. */
  for (const room of [20.01, 20.69]) {
    const plan = ladderPlan(ladderFromBudget(market, 200), input({ tops: BOOK, dayElsewhereUsd: 200 - room }));
    assert.deepEqual([plan.place, plan.phase, plan.restingUsd], [[], "waiting", 0], `$${room} left: ${plan.place.map((o) => o.key)}`);
    /* A rung left resting from before comes off rather than stand alone. */
    const alone = ladderPlan(ladderFromBudget(market, 200), input({ tops: BOOK, dayElsewhereUsd: 200 - room, resting: [{ id: "y", side: "yes", price: 0.41, shares: 25 }] }));
    assert.deepEqual([alone.place, alone.cancel], [[], [{ id: "y", why: "BUDGET" }]]);
  }
  const both = ladderPlan(ladderFromBudget(market, 200), input({ tops: BOOK, dayElsewhereUsd: 200 - 20.7 }));
  assert.deepEqual(both.place.map((o) => [o.key, o.shares]), [["yes@0.41000", 25], ["no@0.58000", 18]]);
  near(both.restingUsd, 20.69 * 1.0001);
  /* Once a side is bought, the other side alone is the pair's second half — it stands. */
  const half = ladderPlan(ladderFromBudget(market, 200), input({ tops: BOOK, dayElsewhereUsd: 200 - 20.7, fills: [{ side: "yes", price: 0.41, shares: 25 }] }));
  assert.deepEqual(half.place.map((o) => o.key), ["no@0.58000"]);
});

test("two sides or none at every look: Yes at 99¢ and over leaves No no room — nothing rests on either side, and what rested comes off", () => {
  /* Yes 99¢ / 99.1¢: No's bid is 0.9¢, under the ladder's lowest cent. The old ladder stood 19 Yes rungs, 99¢ down to 81¢, and no No. */
  for (const tops of [{ yes: { bid: 0.99, ask: 0.991 }, no: { bid: 0.009, ask: 0.01 } }, { yes: { bid: 0.995, ask: 0.999 }, no: null }, { yes: { bid: 0.99, ask: 0.991 }, no: null }]) {
    const plan = ladderPlan(ladder(), input({ tops }));
    assert.deepEqual([plan.phase, plan.wait, plan.place, plan.restingUsd], ["waiting", "ONE_SIDED", [], 0], JSON.stringify(tops));
    assert.equal(engine.ladderRoom(ladder(), tops).both, false);
    assert.equal(engine.ladderRoom(ladder(), tops).no, 0);
  }
  /* The same book the other way round: No at 99¢ and over, Yes with no room. */
  assert.equal(ladderPlan(ladder(), input({ tops: { yes: { bid: 0.005, ask: 0.009 }, no: null } })).wait, "ONE_SIDED");
  /* A cent of room on the other side is a ladder: Yes 98.5¢ / 99¢ leaves No a rung at 1¢. */
  const edge = ladderPlan(ladder(), input({ tops: { yes: { bid: 0.985, ask: 0.99 }, no: null } }));
  assert.deepEqual([edge.phase, edge.wait], ["quoting", null]);
  assert.ok(edge.place.some((o) => o.side === "no" && o.price === 0.01) && edge.place.some((o) => o.side === "yes"));
  assert.equal(engine.ladderRoom(ladder(), { yes: { bid: 0.985, ask: 0.99 }, no: null }).both, true);
  /* Orders resting from before, the market gone to 99¢: they all come off, as ONE_SIDED. */
  const before = [{ id: "y", side: "yes", price: 0.9, shares: 12 }, { id: "n", side: "no", price: 0.05, shares: 200 }];
  const gone = ladderPlan(ladder(), input({ tops: { yes: { bid: 0.99, ask: 0.991 }, no: null }, resting: before }));
  assert.deepEqual([gone.place, gone.cancel], [[], [{ id: "y", why: "ONE_SIDED" }, { id: "n", why: "ONE_SIDED" }]]);
  /* Mid-run: the dearest Yes bought at 99¢ leaves No no rung a pair still pays for — the Yes rungs do not go on alone. */
  const late = ladderPlan(ladder(), input({ tops: { yes: { bid: 0.5, ask: 0.51 }, no: null }, fills: [{ side: "yes", price: 0.99, shares: 11 }] }));
  assert.deepEqual([late.wait, late.place], ["ONE_SIDED", []]);
  /* No price on either side: waiting for one, said as that. */
  assert.equal(ladderPlan(ladder(), input({ tops: { yes: null, no: null } })).wait, "NO_PRICE");
  assert.equal(ladderPlan(ladder(), input()).wait, null);
});

/** Each side's dollars as the run holds them: bought and resting, fees in. */
const sideUsd = (fills, resting, side) => ladderSpent(fills.filter((f) => f.side === side)) + resting.filter((o) => o.side === side).reduce((s, o) => s + ladderCost(o.price, o.shares), 0);

test("sides even in dollars: Yes 98¢ / 99¢ gives No one rung at 1¢ — Yes rests one rung beside it, not $188 against $10", () => {
  const BOOK = { yes: { bid: 0.98, ask: 0.99 }, no: null };
  const ahead = engine.ladderRungMaxUsd(ladder());
  /* Before anything is bought: one Yes rung and the one No rung. */
  const first = ladderPlan(ladder(), input({ tops: BOOK }));
  assert.deepEqual(first.place.map((o) => o.key), ["yes@0.98000", "no@0.01000"]);
  assert.ok(sideUsd([], rest(first), "yes") <= sideUsd([], rest(first), "no") + ahead + 1e-9);
  /* The No rung at 1¢ fills, and the book comes back to 98¢ / 99¢: No has no rung left to place — Yes stays one rung, not eighteen. */
  const fills = [{ side: "no", price: 0.01, shares: 1000 }];
  const after = ladderPlan(ladder(), input({ tops: BOOK, fills }));
  assert.deepEqual(after.place.map((o) => o.key), ["yes@0.98000"]);
  assert.ok(after.restingUsd < 11, `$${after.restingUsd} resting`);
  /* Yes rungs resting from before, past the balance, come off — as BALANCE. */
  const before = [0.98, 0.97, 0.96, 0.95].map((price) => ({ id: `y${price}`, side: "yes", price, shares: ladderShares(10, price) }));
  const trimmed = ladderPlan(ladder(), input({ tops: BOOK, fills, resting: before }));
  assert.deepEqual([trimmed.place, trimmed.cancel], [[], before.slice(1).map((o) => ({ id: o.id, why: "BALANCE" }))]);
  /* A book with room on both sides is a ladder as before: Yes and No in turn, each side within a rung of the other. */
  const even = ladderPlan(ladder(), input());
  assert.equal(even.place.length, 19);
  assert.ok(Math.abs(sideUsd([], rest(even), "yes") - sideUsd([], rest(even), "no")) <= ahead + 1e-9);
});

test("a budget run through a whole market keeps the sides within a rung: a side rests nothing while it is more than a rung ahead", () => {
  let seed = 23;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const p = ladder({ marketBudgetUsd: 300, dayBudgetUsd: 300 });
  const ahead = engine.ladderRungMaxUsd(p);
  let resting = [];
  const fills = [];
  let bid = 0.9;
  for (let tick = 0; tick < 400; tick += 1) {
    bid = Math.min(0.985, Math.max(0.015, Math.round((bid + (random() - 0.5) * 0.06) * 1000) / 1000));
    const yes = { bid, ask: Math.round((bid + 0.005) * 1000) / 1000 };
    const asks = { yes: random() < 0.3 ? [{ price: Math.max(0.01, yes.bid - 0.02), size: 2000 }] : [], no: random() < 0.3 ? [{ price: Math.max(0.01, 1 - yes.ask - 0.02), size: 2000 }] : [] };
    const paper = ladderPaperFills(resting, asks);
    fills.push(...paper.fills);
    resting = rest(ladderPlan(p, input({ tops: { yes, no: null }, resting: paper.resting, fills, msToClose: (400 - tick) * 5_000 })), paper.resting);
    for (const side of ["yes", "no"]) {
      const other = side === "yes" ? "no" : "yes";
      if (resting.some((o) => o.side === side)) assert.ok(sideUsd(fills, resting, side) <= sideUsd(fills, resting, other) + ahead + 1e-6, `tick ${tick}: ${side} $${sideUsd(fills, resting, side)} against $${sideUsd(fills, resting, other)}`);
    }
  }
  assert.ok(fills.length > 0);
});

test("one side not read is no reason to stand alone: the side read says the other's price, and at 99¢ nothing rests", () => {
  /* Only No's book came in: No at 0.9¢ / 1¢ — Yes is 99¢ / 99.1¢ on the merged book. */
  const noOnly = ladderPlan(ladder(), input({ tops: { yes: null, no: { bid: 0.009, ask: 0.01 } } }));
  assert.deepEqual([noOnly.wait, noOnly.place], ["ONE_SIDED", []]);
  /* Only Yes's book, at 99¢ / 99.1¢: the same. */
  assert.deepEqual(ladderPlan(ladder(), input({ tops: { yes: { bid: 0.99, ask: 0.991 }, no: null } })).place, []);
  /* A side read with no bid at all and no ask: taken from the other, as ever — and a ladder where both have room. */
  const half = ladderPlan(ladder(), input({ tops: { yes: { bid: 0.48, ask: 0.5 }, no: { bid: null, ask: null } } }));
  assert.ok(half.place.some((o) => o.side === "no") && half.place.some((o) => o.side === "yes"));
});

test("a pair is a promise a share, not a run: equal dollars are unequal shares — both outcomes in dollars, and what a 99¢ rung risks", () => {
  const market = { ...MARKET, feeScale: 0 };
  const plan = ladderPlan(ladderFromBudget(market, 200), input({ tops: { yes: { bid: 0.41, ask: 0.42 }, no: { bid: 0.58, ask: 0.59 } } }));
  const opening = engine.ladderOpening(plan.place, 0);
  /* One rung each side, 25 Yes at 41¢ and 18 No at 58¢, $20.69: Yes pays 25, No pays 18. */
  assert.equal(opening.both.ifYesUsd.toFixed(2), "4.29");
  assert.equal(opening.both.ifNoUsd.toFixed(2), "-2.70");
  const s = ladderSummary([{ side: "yes", price: 0.41, shares: 25 }, { side: "no", price: 0.58, shares: 18 }], 0, null);
  near(opening.both.ifYesUsd, s.ifYes.netUsd);
  near(opening.both.ifNoUsd, s.ifNo.netUsd);
  assert.equal(s.pairs, 18, "eighteen pairs — and seven Yes shares over, which is where the two results part");
  /* Only the dearer first rung fills: No at 58¢ — all it cost if Yes wins. */
  assert.deepEqual([opening.alone.side, opening.alone.price, opening.alone.ifYesUsd.toFixed(2), opening.alone.ifNoUsd.toFixed(2)], ["no", 0.58, "-10.44", "7.55"]);
  /* A rung at 99¢ is 11 shares, $10.89 — ten cents if it wins, all of it if it does not (the ladder places none there: two sides or none). */
  const risk = engine.ladderOpening([{ key: "yes@0.99000", side: "yes", coin: MARKET.yes, price: 0.99, shares: ladderShares(10, 0.99), usd: ladderCost(0.99, 11) }], 0).alone;
  assert.deepEqual([risk.side, risk.price, risk.ifYesUsd.toFixed(2), risk.ifNoUsd.toFixed(2)], ["yes", 0.99, "0.10", "-10.89"]);
  assert.deepEqual(engine.ladderOpening([], 0), { both: null, alone: null });
});

test("a fee scale the list does not say is read the dearer way, as the bots' rates read it", () => {
  for (const unknown of [null, undefined, Number.NaN, -1, "1"]) near(ladderSettleRate(unknown), ladderSettleRate(1));
  near(ladderSettleRate(null), 0.0014);
  assert.ok(ladderSettleRate(null) > ladderSettleRate(0));
  assert.ok(ladderPairCap(null) < ladderPairCap(0), "and a pair may cost less for it, never more");
  near(ladderSummary([{ side: "yes", price: 0.5, shares: 100 }], null, "yes").settled.settleFeeUsd, 0.14);
});

test("what the budget still holds knows the day: $200 a market, $150 taken elsewhere today, $40.95 resting — $9.05, not $159.05", () => {
  const p = ladderFromBudget(MARKET, 200);
  near(engine.ladderLeft(p, { spentUsd: 0, restingUsd: 40.95, dayElsewhereUsd: 150 }), 9.05);
  near(engine.ladderLeft(p, { spentUsd: 0, restingUsd: 40.95, dayElsewhereUsd: 0 }), 159.05);
  near(engine.ladderLeft(p, { spentUsd: 30, restingUsd: 10, dayElsewhereUsd: 150 }), 10);
  assert.equal(engine.ladderLeft(p, { spentUsd: 120, restingUsd: 90, dayElsewhereUsd: 0 }), 0);
  assert.equal(engine.ladderLeft(p, { spentUsd: 0, restingUsd: 0, dayElsewhereUsd: 500 }), 0);
  /* The plan says the same: what it may still place, by the tighter of the two budgets. */
  const plan = ladderPlan(p, input({ dayElsewhereUsd: 150 }));
  near(plan.leftUsd, 50 - plan.restingUsd);
  assert.ok(plan.leftUsd < 10.5 && plan.restingUsd > 39, `$${plan.leftUsd} left, $${plan.restingUsd} resting`);
  near(ladderPlan(p, input({ dayElsewhereUsd: 150, msToClose: 30_000 })).leftUsd, 50);
});

test("orders that stood through the close with nobody to take them off: the side that lost is bought whole, the side that won is not counted", () => {
  const resting = [{ id: "y60", side: "yes", price: 0.6, shares: 17 }, { id: "y59", side: "yes", price: 0.59, shares: 17 }, { id: "n39", side: "no", price: 0.39, shares: 26 }];
  assert.deepEqual(engine.ladderCloseFills(resting, "no"), [{ id: "y60", side: "yes", price: 0.6, shares: 17 }, { id: "y59", side: "yes", price: 0.59, shares: 17 }]);
  assert.deepEqual(engine.ladderCloseFills(resting, "yes"), [{ id: "n39", side: "no", price: 0.39, shares: 26 }]);
  assert.deepEqual(engine.ladderCloseFills(resting, null), [], "no result read: nothing is made up");
  assert.deepEqual(engine.ladderCloseFills([], "no"), []);
  /* All of it lost: what those shares cost is what the run is down. */
  const lost = engine.ladderCloseFills(resting, "no");
  near(ladderSummary(lost, 1, "no").settled.netUsd, -ladderSpent(lost));
});

test("a ladder that cannot run says why", () => {
  assert.equal(ladderProblem(ladder({ step: 0 })), "STEP");
  assert.equal(ladderProblem(ladder({ step: 0.000001 })), "STEP", "under the venue's tick");
  assert.equal(ladderProblem(ladder({ step: 0.000015 })), "STEP", "off the venue's tick");
  assert.equal(ladderProblem(ladder({ low: 0 })), "BOUNDS");
  assert.equal(ladderProblem(ladder({ high: 1 })), "BOUNDS");
  assert.equal(ladderProblem(ladder({ low: 0.6, high: 0.4 })), "BOUNDS");
  assert.equal(ladderProblem(ladder({ step: 0.001 })), "TOO_MANY", "981 rungs a side");
  assert.equal(ladderProblem(ladder({ orderUsd: 9.99 })), "BELOW_MINIMUM");
  assert.equal(ladderProblem(ladder({ marketBudgetUsd: 15 })), "BUDGET");
  assert.equal(ladderProblem(ladder({ dayBudgetUsd: 100 })), "DAY_BUDGET", "the day holds less than the market");
  assert.equal(ladderProblem(ladder({ stopBeforeMs: 30_000 })), "STOP_BEFORE", "less than a minute before the close");
  /* A ladder that cannot run rests nothing, and takes off what rests. */
  const plan = ladderPlan(ladder({ orderUsd: 5 }), input({ resting: [{ id: "a", side: "yes", price: 0.48, shares: 21 }] }));
  assert.deepEqual([plan.phase, plan.place, plan.cancel], ["waiting", [], [{ id: "a", why: "STOPPED" }]]);
});

test("a rung is whole shares worth at least its dollars; its cost carries RXN's fee", () => {
  assert.equal(ladderShares(10, 0.5), 20);
  assert.equal(ladderShares(10, 0.48), 21);
  assert.equal(ladderShares(10, 0.01), 1000);
  assert.equal(ladderShares(10, 0), 0);
  near(ladderCost(0.48, 21), 0.48 * 21 * 1.0001);
  for (let cents = 1; cents <= 99; cents += 1) assert.ok(ladderShares(10, cents / 100) * (cents / 100) >= MIN_ORDER_USD - 1e-9, `${cents}¢`);
});

test("the ladder stands on both sides: from each side's best bid down, a step apart, Yes and No in turn", () => {
  const plan = ladderPlan(ladder(), input());
  assert.equal(plan.phase, "quoting");
  assert.deepEqual(plan.cancel, []);
  const yes = plan.place.filter((o) => o.side === "yes");
  const no = plan.place.filter((o) => o.side === "no");
  assert.ok(yes.length >= 9 && no.length >= 9, `${yes.length} Yes, ${no.length} No`);
  assert.ok(Math.abs(yes.length - no.length) <= 1, "the budget is shared in turn");
  assert.deepEqual(yes.slice(0, 3).map((o) => o.price), [0.48, 0.47, 0.46]);
  assert.deepEqual(no.slice(0, 3).map((o) => o.price), [0.5, 0.49, 0.48]);
  assert.deepEqual(plan.place.slice(0, 4).map((o) => o.key), ["yes@0.48000", "no@0.50000", "yes@0.47000", "no@0.49000"]);
  for (const o of plan.place) {
    assert.equal(o.coin, o.side === "yes" ? MARKET.yes : MARKET.no);
    assert.ok(Number.isInteger(o.shares) && o.shares * o.price >= MIN_ORDER_USD - 1e-9, `${o.key}: the venue's least order`);
    assert.ok(o.price <= TOPS[o.side].bid + 1e-12 && o.price < TOPS[o.side].ask, `${o.key} rests at its bid or under, never across`);
    near(o.usd, ladderCost(o.price, o.shares));
  }
});

test("the ladder's bounds hold: no rung under its lowest price or over its highest", () => {
  const plan = ladderPlan(ladder({ low: 0.45, high: 0.49, marketBudgetUsd: 1000, dayBudgetUsd: 1000 }), input());
  assert.deepEqual(plan.place.filter((o) => o.side === "yes").map((o) => o.price), [0.48, 0.47, 0.46, 0.45]);
  assert.deepEqual(plan.place.filter((o) => o.side === "no").map((o) => o.price), [0.49, 0.48, 0.47, 0.46, 0.45], "the No bid of 50¢ is over the ladder's highest price");
});

test("one side read is enough: Yes and No are one merged book", () => {
  assert.deepEqual(ladderTops({ yes: { bid: 0.48, ask: 0.5 }, no: null }), { yes: { bid: 0.48, ask: 0.5 }, no: { bid: 0.5, ask: 0.52 } });
  assert.deepEqual(ladderTops({ yes: null, no: { bid: 0.5, ask: 0.52 } }), { yes: { bid: 0.48, ask: 0.5 }, no: { bid: 0.5, ask: 0.52 } });
  assert.deepEqual(ladderPlan(ladder(), input({ tops: { yes: TOPS.yes, no: null } })).place, ladderPlan(ladder(), input()).place);
  /* No bid on a side: its rungs start a step under its ask. No price at all: nothing rests. */
  const oneWay = ladderPlan(ladder(), input({ tops: { yes: { bid: null, ask: 0.3 }, no: null } }));
  assert.equal(oneWay.place.find((o) => o.side === "yes").price, 0.29);
  assert.equal(oneWay.place.find((o) => o.side === "no").price, 0.7, "No's bid is Yes's ask turned over");
  const blind = ladderPlan(ladder(), input({ tops: { yes: null, no: null }, resting: [{ id: "a", side: "yes", price: 0.4, shares: 25 }] }));
  assert.deepEqual([blind.phase, blind.place, blind.cancel], ["waiting", [], [{ id: "a", why: "MOVED" }]]);
});

test("a Yes and a No both bought never lock in a loss: the highest rungs together cost less than a pair pays after fees", () => {
  for (const [bid, ask] of [[0.48, 0.5], [0.5, 0.51], [0.499, 0.5], [0.02, 0.97], [0.98, 0.99], [0.5, 0.50001]]) {
    for (const step of [0.01, 0.005]) {
      const plan = ladderPlan(ladder({ step, low: 0.005, high: 0.995, marketBudgetUsd: 5000, dayBudgetUsd: 5000 }), input({ tops: { yes: { bid, ask }, no: null } }));
      const top = (side) => Math.max(...plan.place.filter((o) => o.side === side).map((o) => o.price));
      assert.ok(top("yes") + top("no") <= ladderPairCap(MARKET.feeScale) + 1e-9, `${bid}/${ask} step ${step}: ${top("yes")} + ${top("no")}`);
      const pair = ladderSummary([{ side: "yes", price: top("yes"), shares: 100 }, { side: "no", price: top("no"), shares: 100 }], MARKET.feeScale, "yes");
      assert.ok(pair.ifYes.netUsd > 0 && pair.ifNo.netUsd > 0, `${bid}/${ask}: a pair's net ${pair.ifYes.netUsd}`);
    }
  }
  /* Two books read a moment apart may cross: Yes bid 60¢ beside No bid 45¢ would pay $1.05 for a pair — the dearer rung goes. */
  const crossed = ladderPlan(ladder(), input({ tops: { yes: { bid: 0.6, ask: 0.62 }, no: { bid: 0.45, ask: 0.47 } } }));
  const top = (side) => Math.max(...crossed.place.filter((o) => o.side === side).map((o) => o.price));
  assert.ok(top("yes") + top("no") <= ladderPairCap(1), `${top("yes")} + ${top("no")}`);
});

test("a pair never locks in a loss across a run: a side's rungs stay under what a pair with the dearest share of the other side still pays", () => {
  const p = ladder({ marketBudgetUsd: 1000, dayBudgetUsd: 1000 });
  /* Yes fell and its rungs at 48¢ and 47¢ filled. No's book bid is now 53¢ — but a No at 53¢ with the Yes at 48¢ costs $1.01. */
  const fills = [{ side: "yes", price: 0.48, shares: 21 }, { side: "yes", price: 0.47, shares: 22 }];
  const plan = ladderPlan(p, input({ tops: { yes: { bid: 0.45, ask: 0.47 }, no: null }, fills }));
  const no = plan.place.filter((o) => o.side === "no").map((o) => o.price);
  assert.equal(Math.max(...no), 0.51, "0.48 + 0.51 = 0.99: the dearest No a pair still pays for");
  assert.equal(Math.max(...plan.place.filter((o) => o.side === "yes").map((o) => o.price)), 0.45, "Yes follows its book down as before");
  /* A No rung resting above that from before the fills comes off. */
  const before = ladderPlan(p, input({ tops: { yes: { bid: 0.45, ask: 0.47 }, no: null }, fills, resting: [{ id: "old", side: "no", price: 0.53, shares: 19 }] }));
  assert.ok(before.cancel.some((c) => c.id === "old" && c.why === "MOVED"));
  /* The other way round: No bought at 60¢ keeps Yes at 39¢ and under, whatever its book bids. */
  const yes = ladderPlan(p, input({ tops: { yes: { bid: 0.45, ask: 0.47 }, no: null }, fills: [{ side: "no", price: 0.6, shares: 17 }] })).place.filter((o) => o.side === "yes");
  assert.equal(Math.max(...yes.map((o) => o.price)), 0.39);
  /* Through a whole market of swings: every Yes bought with every No bought costs less than a pair pays after fees. */
  let seed = 3;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let resting = [];
  const bought = [];
  let bid = 0.5;
  for (let tick = 0; tick < 600; tick += 1) {
    bid = Math.min(0.9, Math.max(0.1, Math.round((bid + (random() - 0.5) * 0.08) * 100) / 100));
    const yesTop = { bid, ask: Math.round((bid + 0.01) * 100) / 100 };
    const paper = ladderPaperFills(resting, { yes: [{ price: yesTop.ask, size: 400 }], no: [{ price: Math.round((1 - bid) * 100) / 100, size: 400 }] });
    bought.push(...paper.fills);
    resting = rest(ladderPlan(p, input({ tops: { yes: yesTop, no: null }, resting: paper.resting, fills: bought, msToClose: HOUR })), paper.resting);
  }
  const dearest = (side) => Math.max(...bought.filter((f) => f.side === side).map((f) => f.price));
  assert.ok(bought.some((f) => f.side === "yes") && bought.some((f) => f.side === "no"), "both sides filled");
  assert.ok(dearest("yes") + dearest("no") <= ladderPairCap(MARKET.feeScale) + 1e-9, `${dearest("yes")} + ${dearest("no")}`);
  const pair = ladderSummary([{ side: "yes", price: dearest("yes"), shares: 1 }, { side: "no", price: dearest("no"), shares: 1 }], MARKET.feeScale, null);
  assert.ok(pair.ifYes.netUsd > 0 && pair.ifNo.netUsd > 0, "the dearest pair still nets above zero");
});

test("it never passes the budget: what it bought and what rests, fees in — for the market and for the day", () => {
  for (const budget of [21.79, 25, 50, 99.99, 200, 1000, 5000]) {
    for (const spent of [0, 10, 40]) {
      const fills = spent > 0 ? [{ side: "yes", price: 0.4, shares: spent / 0.4 }] : [];
      const plan = ladderPlan(ladder({ marketBudgetUsd: budget, dayBudgetUsd: budget }), input({ fills }));
      near(plan.spentUsd, ladderSpent(fills));
      near(plan.restingUsd, plan.place.reduce((s, o) => s + o.usd, 0));
      assert.ok(plan.spentUsd + plan.restingUsd <= budget + 1e-9 || plan.place.length === 0, `budget ${budget}, spent ${spent}: ${plan.spentUsd + plan.restingUsd}`);
      near(plan.leftUsd, Math.max(0, budget - plan.spentUsd - plan.restingUsd));
    }
  }
  /* The day's other markets took $170 of $200: this market, budget $200, rests at most $30. */
  const day = ladderPlan(ladder(), input({ dayElsewhereUsd: 170 }));
  assert.ok(day.restingUsd <= 30 + 1e-9 && day.place.length === 2, `${day.place.length} rungs, $${day.restingUsd}`);
  assert.deepEqual(ladderPlan(ladder(), input({ dayElsewhereUsd: 200 })).place, [], "the day is spent");
  /* Orders resting from before count too: nothing is added over the budget, and those past it come off, furthest first. */
  const all = rest(ladderPlan(ladder({ marketBudgetUsd: 1000, dayBudgetUsd: 1000 }), input()));
  const tight = ladderPlan(ladder({ marketBudgetUsd: 50, dayBudgetUsd: 50 }), input({ resting: all }));
  assert.deepEqual(tight.place, []);
  assert.ok(tight.restingUsd <= 50 && tight.cancel.length === all.length - 4 && tight.cancel.every((c) => c.why === "BUDGET"));
  assert.deepEqual(rest(tight, all).map((o) => `${o.side}@${o.price}`), ["yes@0.48", "no@0.5", "yes@0.47", "no@0.49"]);
});

test("a budget run through a whole market: random books, fills and re-quotes never spend a cent over it", () => {
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (const budget of [21.79, 60, 200]) {
    const p = ladder({ marketBudgetUsd: budget, dayBudgetUsd: budget });
    let resting = [];
    const fills = [];
    let bid = 0.5;
    for (let tick = 0; tick < 400; tick += 1) {
      bid = Math.min(0.97, Math.max(0.02, Math.round((bid + (random() - 0.5) * 0.06) * 100) / 100));
      const yes = { bid, ask: Math.round((bid + 0.01) * 100) / 100 };
      /* The offers fall through the ladder now and then: whatever rests at or over them fills. */
      const asks = { yes: random() < 0.3 ? [{ price: Math.max(0.01, yes.bid - 0.02), size: 500 }] : [], no: random() < 0.3 ? [{ price: Math.max(0.01, 1 - yes.ask - 0.02), size: 500 }] : [] };
      const paper = ladderPaperFills(resting, asks);
      fills.push(...paper.fills);
      resting = paper.resting;
      const plan = ladderPlan(p, input({ tops: { yes, no: null }, resting, fills, msToClose: (400 - tick) * 5_000 }));
      resting = rest(plan, resting);
      const out = ladderSpent(fills) + resting.reduce((s, o) => s + ladderCost(o.price, o.shares), 0);
      assert.ok(out <= budget + 1e-6, `budget ${budget}, tick ${tick}: $${out}`);
      assert.equal(new Set(resting.map((o) => ladderKey(o.side, o.price))).size, resting.length, "one order a rung");
    }
    assert.ok(ladderSpent(fills) <= budget + 1e-6);
    assert.ok(fills.length > 0, "the walk filled something");
  }
});

test("a re-quote never doubles an order: the same book asks for nothing, a moved book moves only what moved", () => {
  const p = ladder();
  const first = ladderPlan(p, input());
  const standing = rest(first);
  /* Asked again with its orders resting: nothing to do. */
  const again = ladderPlan(p, input({ resting: standing }));
  assert.deepEqual([again.place, again.cancel], [[], []]);
  near(again.restingUsd, first.restingUsd);
  /* Asked again before the venue shows them: the same keys, so the caller places none of them twice. */
  assert.deepEqual(ladderPlan(p, input()).place.map((o) => o.key), first.place.map((o) => o.key));
  assert.equal(new Set(first.place.map((o) => o.key)).size, first.place.length);
  /* The bid steps up a cent: each side's ladder moves one rung — Yes up (a rung on top, its furthest off for the budget), No down. */
  const moved = ladderPlan(p, input({ tops: { yes: { bid: 0.49, ask: 0.51 }, no: null }, resting: standing }));
  assert.deepEqual(moved.place.map((o) => o.key), ["yes@0.49000", "no@0.41000"]);
  assert.deepEqual(moved.cancel, [{ id: "no@0.50000", why: "MOVED" }, { id: "yes@0.39000", why: "BUDGET" }], "No's rung at 50¢ is over its new bid of 49¢");
  const after = rest(moved, standing);
  assert.equal(new Set(after.map((o) => ladderKey(o.side, o.price))).size, after.length);
  assert.deepEqual(ladderPlan(p, input({ tops: { yes: { bid: 0.49, ask: 0.51 }, no: null }, resting: after })).place, []);
  /* Two orders on one rung (a venue's answer lost and sent again): the second comes off. */
  const twice = ladderPlan(p, input({ resting: [...standing, { id: "copy", side: "yes", price: 0.48, shares: 21 }] }));
  assert.deepEqual([twice.place, twice.cancel], [[], [{ id: "copy", why: "DUPLICATE" }]]);
});

test("each rung buys once: a rung filled is not put back, a rung part filled keeps only its rest", () => {
  const p = ladder();
  const standing = rest(ladderPlan(p, input()));
  const top = standing.find((o) => o.id === "yes@0.48000");
  /* Filled whole: gone from the venue, and not asked for again. */
  const fills = [{ side: "yes", price: 0.48, shares: top.shares }];
  const plan = ladderPlan(p, input({ resting: standing.filter((o) => o !== top), fills }));
  assert.ok(!plan.place.some((o) => o.key === "yes@0.48000"));
  near(plan.spentUsd, ladderCost(0.48, top.shares));
  /* Part filled: its order rests with what is left, and is kept as it is. */
  const part = ladderPlan(p, input({ resting: standing.map((o) => (o === top ? { ...o, shares: 6 } : o)), fills: [{ side: "yes", price: 0.48, shares: top.shares - 6 }] }));
  assert.deepEqual(part.place.filter((o) => o.side === "yes" && o.price === 0.48), []);
  assert.ok(!part.cancel.some((c) => c.id === top.id));
  /* Its rest is under the venue's least order: taken off, it is not placed anew. */
  const gone = ladderPlan(p, input({ fills: [{ side: "yes", price: 0.48, shares: top.shares - 6 }] }));
  assert.ok(!gone.place.some((o) => o.key === "yes@0.48000"));
});

test("nothing new in the last minute: everything comes off before the close and nothing is placed", () => {
  const p = ladder();
  const standing = rest(ladderPlan(p, input()));
  assert.equal(ladderPlan(p, input({ msToClose: 60_001, resting: standing })).phase, "quoting");
  for (const msToClose of [60_000, 59_999, 30_000, 1]) {
    const plan = ladderPlan(p, input({ msToClose, resting: standing }));
    assert.equal(plan.phase, "closing", String(msToClose));
    assert.deepEqual(plan.place, []);
    assert.deepEqual(plan.cancel, standing.map((o) => ({ id: o.id, why: "CLOSING" })));
    assert.equal(plan.restingUsd, 0);
    assert.deepEqual(ladderPlan(p, input({ msToClose })).place, [], "and nothing is placed on an empty ladder either");
  }
  /* Its own stretch, longer than a minute. */
  assert.equal(ladderPlan(ladder({ stopBeforeMs: 5 * 60_000 }), input({ msToClose: 4 * 60_000 })).phase, "closing");
  /* A market that names no time has no last minute to keep clear of: the ladder does not stand on it. */
  const timeless = ladderPlan(p, input({ msToClose: null, resting: standing }));
  assert.deepEqual([timeless.phase, timeless.place.length, timeless.cancel.length], ["waiting", 0, standing.length]);
});

test("after settlement nothing is left: no order rests, none is placed, and every share has paid or expired", () => {
  const p = ladder();
  const standing = rest(ladderPlan(p, input()));
  const fills = [{ side: "yes", price: 0.48, shares: 21 }, { side: "no", price: 0.5, shares: 20 }, { side: "no", price: 0.49, shares: 21 }];
  for (const end of [{ settled: true }, { msToClose: 0 }, { msToClose: -5_000 }, { settled: true, msToClose: HOUR }]) {
    const plan = ladderPlan(p, input({ ...end, resting: standing, fills }));
    assert.equal(plan.phase, "settled");
    assert.deepEqual(plan.place, []);
    assert.deepEqual(plan.cancel, standing.map((o) => ({ id: o.id, why: "SETTLED" })));
    assert.deepEqual(rest(plan, standing), []);
    assert.equal(plan.restingUsd, 0);
  }
  /* The shares: 21 Yes and 41 No, bought for $30.37. Yes wins — 21 pay $1 less Hyperliquid's 0.14%; No wins — 41 do. */
  const bought = 0.48 * 21 + 0.5 * 20 + 0.49 * 21;
  const yes = ladderSummary(fills, 1, "yes");
  assert.deepEqual(yes.shares, { yes: 21, no: 41 });
  assert.equal(yes.pairs, 21);
  near(yes.boughtUsd, bought);
  near(yes.rxnFeeUsd, bought * 0.0001);
  near(yes.settled.payoutUsd, 21);
  near(yes.settled.settleFeeUsd, 21 * 0.0014);
  near(yes.settled.netUsd, 21 - 21 * 0.0014 - bought - bought * 0.0001);
  assert.ok(yes.settled.netUsd < 0, "the side that filled more lost: said as it is");
  const no = ladderSummary(fills, 1, "no");
  near(no.settled.netUsd, 41 * (1 - 0.0014) - bought * 1.0001);
  assert.ok(no.settled.netUsd > 0);
  near(no.settled.feesUsd, bought * 0.0001 + 41 * 0.0014);
  /* Not known yet: both branches, neither claimed. */
  const open = ladderSummary(fills, 1, null);
  assert.equal(open.settled, null);
  assert.deepEqual([open.ifYes, open.ifNo], [yes.ifYes, no.ifNo]);
  /* Nothing bought: nothing paid, nothing owed. */
  assert.deepEqual(ladderSummary([], 1, "yes").settled, { payoutUsd: 0, settleFeeUsd: 0, feesUsd: 0, netUsd: 0 });
});

test("paper fills by the book alone: an order fills when its side is offered at its price or lower, for the shares offered, at its own price", () => {
  const resting = [
    { id: "y48", side: "yes", price: 0.48, shares: 21 },
    { id: "y47", side: "yes", price: 0.47, shares: 22 },
    { id: "n50", side: "no", price: 0.5, shares: 20 },
  ];
  /* The offer stands above every rung: nothing fills. */
  assert.deepEqual(ladderPaperFills(resting, { yes: [{ price: 0.5, size: 900 }], no: [{ price: 0.52, size: 900 }] }), { fills: [], resting });
  /* Yes is offered at 48¢ for 30 shares: the 48¢ rung fills whole; the 47¢ rung is under the offer. */
  let out = ladderPaperFills(resting, { yes: [{ price: 0.48, size: 30 }, { price: 0.5, size: 900 }], no: [] });
  assert.deepEqual(out.fills, [{ id: "y48", side: "yes", price: 0.48, shares: 21 }]);
  assert.deepEqual(out.resting.map((o) => o.id), ["y47", "n50"]);
  /* Offered at 46¢ for 30: the dearest rung takes its 21 first, the next what is left — each at its own price, never the offer's. */
  out = ladderPaperFills(resting, { yes: [{ price: 0.46, size: 30 }], no: [] });
  assert.deepEqual(out.fills, [{ id: "y48", side: "yes", price: 0.48, shares: 21 }, { id: "y47", side: "yes", price: 0.47, shares: 9 }]);
  assert.deepEqual(out.resting, [{ id: "y47", side: "yes", price: 0.47, shares: 13 }, resting[2]]);
  /* Each side by its own book; fractions of a share are not shares. */
  out = ladderPaperFills(resting, { yes: [], no: [{ price: 0.5, size: 7.9 }] });
  assert.deepEqual(out.fills, [{ id: "n50", side: "no", price: 0.5, shares: 7 }]);
  assert.equal(out.resting.find((o) => o.id === "n50").shares, 13);
});

test("a Demo result is read off the underlying's price at the close — and not said where the price is at the level", () => {
  assert.equal(ladderResultOf(110_500, 110_000), "yes");
  assert.equal(ladderResultOf(109_000, 110_000), "no");
  assert.equal(ladderResultOf(110_050, 110_000), null, "within 0.1% of the level: the venue's own price may fall either side");
  assert.equal(ladderResultOf(109_950, 110_000), null);
  assert.equal(ladderResultOf(null, 110_000), null);
  assert.equal(ladderResultOf(110_500, null), null);
  assert.equal(LADDER.resultBand, 0.001);
});

test("the books as the paper reads them: a side not read is its other side turned over", () => {
  const yes = { bids: [{ price: 0.48, size: 300 }, { price: 0.47, size: 100 }], asks: [{ price: 0.5, size: 200 }] };
  const both = ladderBooks({ yes, no: { bids: [{ price: 0.5, size: 200 }], asks: [{ price: 0.52, size: 300 }] } });
  assert.deepEqual(both.tops, { yes: { bid: 0.48, ask: 0.5 }, no: { bid: 0.5, ask: 0.52 } });
  assert.deepEqual(both.asks, { yes: [{ price: 0.5, size: 200 }], no: [{ price: 0.52, size: 300 }] });
  const one = ladderBooks({ yes, no: null });
  assert.deepEqual(one.tops, { yes: { bid: 0.48, ask: 0.5 }, no: null });
  assert.deepEqual(one.asks.no, [{ price: 0.52, size: 300 }, { price: 0.53, size: 100 }], "Yes's bids are No's offers");
  assert.deepEqual(ladderBooks({ yes: null, no: null }), { asks: { yes: [], no: [] }, tops: { yes: null, no: null } });
  near(ladderRestingUsd([{ id: "a", side: "yes", price: 0.48, shares: 21 }, { id: "b", side: "no", price: 0.5, shares: 20 }]), (0.48 * 21 + 0.5 * 20) * 1.0001);
});
