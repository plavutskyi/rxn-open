// The grid leads its own range — the far end moves it after a pause, the stop's side closes
// first and moves only from what is left of the loss, a day caps the moves. The grid's lines are the app's; here a
// stand-in of the same shape lays them (`lib/trading/algo/grid.ts` is held to the same by its own tests).
import assert from "node:assert/strict";
import test from "node:test";

import { GRID_RANGE, followStart, followTerms, followWorst, gridFollow, lossLeft, movesInDay, nextRange, parseFollow, rangeAround } from "./grid-range.ts";
import { gridEntries } from "./mandate.ts";

const MIN = 60_000;
const H = 60 * MIN;
const RATES = { maker: 0.00025, taker: 0.00065 };

/** A grid's plan as the app lays it: equal-$ lines on whole dollars, one size raised to the lot at the lowest line, a step past each end. */
function planOf(side, lower, upper, lines, perOrderUsd, cap = null, szDecimals = 4) {
  const out = [];
  for (let i = 0; i < lines; i += 1) out.push(Math.round(lower + ((upper - lower) * i) / (lines - 1)));
  const lot = 10 ** szDecimals;
  const size = Math.ceil((perOrderUsd / out[0]) * lot - 1e-9) / lot;
  const slots = lines - 1;
  const step = out[1] - out[0];
  return { side, lines: out, size, cap: cap === null ? size * slots : Math.min(cap, size * slots), szDecimals, stopBelow: out[0] - step, stopAbove: out[slots] + (out[slots] - out[slots - 1]) };
}
const rulesFor = (side, lines = 11, perOrderUsd = 20) => ({ plan: ({ lower, upper, cap }, price) => (price < lower || price > upper ? null : planOf(side, lower, upper, lines, perOrderUsd, cap)) });

/** A long grid 1 900 … 2 100, eleven lines, $20 an order; the loss ceiling $50. */
const PLAN = planOf("long", 1_900, 2_100, 11, 20);
const TERMS = followTerms(PLAN, { spacing: "arithmetic", perOrderUsd: 20, maxLoss: 50, rates: RATES });
const RULES = rulesFor("long");
const tick = (now, price, over = {}) => ({ now, price, net: 0, held: 0, resting: 0, ...over });
const step = (state, t, plan = PLAN, terms = TERMS, rules = RULES) => gridFollow({ terms, state, plan, tick: t, rules });

test("the terms keep the first range's width, its orders at most and the loss ceiling; the engine's pause and day unless named", () => {
  assert.equal(TERMS.width, 200 / 4_000);
  assert.equal(TERMS.slots, 10, "every slot, no cap of the person's");
  assert.equal(TERMS.maxLoss, 50);
  assert.equal(TERMS.perOrderUsd, 20, "the same dollars an order, every range");
  assert.equal(TERMS.pauseMs, GRID_RANGE.pauseMs);
  assert.equal(TERMS.perDay, GRID_RANGE.perDay);
  const capped = followTerms(planOf("long", 1_900, 2_100, 11, 20, 0.04), { spacing: "geometric", perOrderUsd: 20, maxLoss: 10, rates: RATES, pauseMs: 60_000, perDay: 3 });
  assert.equal(capped.slots, 3, "a cap of 0.04 coins holds three orders of 0.0106");
  assert.deepEqual([capped.pauseMs, capped.perDay, capped.spacing], [60_000, 3, "geometric"]);
});

test("the range around a new price keeps its width: equal dollars either side, or the same ratio of its ends", () => {
  const r = rangeAround(2_400, TERMS, 4);
  assert.deepEqual(r, { lower: 2_280, upper: 2_520 });
  assert.ok(Math.abs((r.upper - r.lower) / (r.upper + r.lower) - TERMS.width) < 1e-9);
  const g = rangeAround(2_400, { ...TERMS, spacing: "geometric" }, 4);
  assert.ok(Math.abs(g.upper / g.lower - 2_100 / 1_900) < 1e-4, "the same ratio of the ends");
  assert.ok(Math.abs(Math.sqrt(g.upper * g.lower) - 2_400) < 0.5, "the price at their geometric middle");
});

test("inside the range the grid trades on; a poke past the far end that comes back is no exit", () => {
  let st = followStart();
  let r = step(st, tick(0, 2_000));
  assert.deepEqual(r.action, { kind: "stay" });
  r = step(r.state, tick(MIN, PLAN.stopAbove + 5));
  assert.deepEqual(r.action, { kind: "wait", why: "PAUSE", until: MIN + GRID_RANGE.pauseMs });
  assert.equal(r.state.outside, MIN);
  st = step(r.state, tick(5 * MIN, 2_110)).state;
  assert.equal(st.outside, null, "back inside: the clock starts over");
  r = step(st, tick(6 * MIN, PLAN.stopAbove + 5));
  assert.equal(r.action.kind, "wait");
  assert.equal(r.action.until, 6 * MIN + GRID_RANGE.pauseMs, "counted from the second exit, not the first");
});

test("past the far end for the pause, the range moves around the price: the same width, orders and loss ceiling", () => {
  let r = step(followStart(), tick(0, 2_400));
  assert.equal(r.action.kind, "wait");
  r = step(r.state, tick(GRID_RANGE.pauseMs, 2_400));
  assert.equal(r.action.kind, "move");
  const { plan, move } = r.action;
  assert.deepEqual([plan.lines[0], plan.lines.at(-1), plan.lines.length], [2_280, 2_520, 11]);
  assert.equal(plan.cap, plan.size * 10, "every slot again: the same orders at most");
  assert.ok(Math.abs(plan.size * plan.lines[0] - 20) < 0.25, "the same dollars an order");
  assert.deepEqual(move, { at: GRID_RANGE.pauseMs, way: "up", stopped: false, from: { lower: 1_900, upper: 2_100 }, to: { lower: 2_280, upper: 2_520 }, lossLeft: 50, orders: 10, of: 10, share: 1 });
  assert.deepEqual(r.state, { outside: null, closing: null, stopped: null, flat: null, lost: null, moves: [move], count: 1 });
});

test("a move with something still held or resting clears the way first: every order off, the rest closed, then the range", () => {
  let r = step(followStart(), tick(0, 2_400, { held: 0.01 }));
  r = step(r.state, tick(GRID_RANGE.pauseMs, 2_400, { held: 0.01 }));
  assert.deepEqual(r.action, { kind: "close", why: "MOVE" });
  assert.equal(r.state.closing, GRID_RANGE.pauseMs);
  r = step(r.state, tick(GRID_RANGE.pauseMs + 2_000, 2_390, { held: 0, resting: 2 }));
  assert.deepEqual(r.action, { kind: "close", why: "MOVE" }, "an order still resting: still clearing");
  r = step(r.state, tick(GRID_RANGE.pauseMs + 4_000, 2_395, { held: 0, resting: 0 }));
  assert.equal(r.action.kind, "move");
  assert.equal(r.action.move.stopped, false);
});

test("at the stop's side the stop goes at once — before any pause — and the new range waits for the pause, from what is left", () => {
  let r = step(followStart(), tick(0, PLAN.stopBelow - 1, { held: 0.1, net: -12 }));
  assert.deepEqual(r.action, { kind: "close", why: "STOP" });
  assert.deepEqual([r.state.stopped, r.state.closing], [0, 0]);
  r = step(r.state, tick(2_000, 1_870, { held: 0.1, net: -12 }));
  assert.deepEqual(r.action, { kind: "close", why: "STOP" }, "still held: closing");
  r = step(r.state, tick(4_000, 1_865, { held: 0, resting: 0, net: -20 }));
  assert.deepEqual(r.action, { kind: "wait", why: "PAUSE", until: GRID_RANGE.pauseMs });
  r = step(r.state, tick(GRID_RANGE.pauseMs, 1_850, { held: 0, resting: 0, net: -20 }));
  assert.equal(r.action.kind, "move");
  const { plan, move } = r.action;
  assert.equal(move.way, "down");
  assert.equal(move.stopped, true);
  assert.equal(move.lossLeft, 30, "$50 less the $20 the grid is down");
  const worst = followWorst(plan, Math.round(plan.cap / plan.size), RATES);
  assert.ok(worst <= 30, `its worst case ${worst} fits what is left`);
  assert.equal(move.share, 1, "a whole range fits $30 here");
});

test("after a stop with little left, the new range holds fewer orders — cut until its worst case fits the leftover", () => {
  const terms = { ...TERMS, maxLoss: 25 };
  let r = step(followStart(), tick(0, PLAN.stopBelow - 1, { held: 0.1, net: -18 }), PLAN, terms);
  r = step(r.state, tick(GRID_RANGE.pauseMs, 1_850, { held: 0, resting: 0, net: -18 }), PLAN, terms);
  assert.equal(r.action.kind, "move");
  const { plan, move } = r.action;
  const n = Math.round(plan.cap / plan.size);
  assert.ok(n < 10 && n > 0, `cut to ${n} orders`);
  assert.equal(move.share, n / 10);
  assert.deepEqual([move.orders, move.of], [n, 10], "the row says how many of the budget's orders");
  assert.ok(followWorst(plan, n, RATES) <= 7 + 1e-9, "its worst within the $7 left");
  assert.ok(followWorst({ ...plan, cap: plan.size * (n + 1) }, n + 1, RATES) > 7, "one order more would not fit");
});

test("a stop that leaves nothing of the loss ceiling ends the grid; too little for one order ends it too", () => {
  let r = step(followStart(), tick(0, PLAN.stopBelow - 1, { held: 0.1, net: -40 }));
  r = step(r.state, tick(GRID_RANGE.pauseMs, 1_850, { held: 0, resting: 0, net: -50 }));
  assert.deepEqual(r.action, { kind: "end", why: "LOSS" });
  r = step(followStart(), tick(0, PLAN.stopBelow - 1, { held: 0.1, net: -40 }));
  r = step(r.state, tick(GRID_RANGE.pauseMs, 1_850, { held: 0, resting: 0, net: -49.9 }));
  assert.deepEqual(r.action, { kind: "end", why: "SPENT" }, "ten cents left: no order's worst case fits");
});

test("a day caps the moves: at the cap the grid waits until the oldest of the day leaves it — the stop still goes at once", () => {
  const terms = { ...TERMS, perDay: 2 };
  let plan = PLAN;
  let st = followStart();
  let now = 0;
  const up = () => {
    const price = plan.stopAbove + 10;
    let r = step(st, tick(now, price), plan, terms);
    now += terms.pauseMs;
    r = step(r.state, tick(now, price), plan, terms);
    return r;
  };
  for (let i = 0; i < 2; i += 1) {
    const r = up();
    assert.equal(r.action.kind, "move", `move ${i + 1}`);
    plan = r.action.plan;
    st = r.state;
    now += H;
  }
  const first = st.moves[0].at;
  const r = up();
  assert.deepEqual(r.action, { kind: "wait", why: "DAY", until: first + GRID_RANGE.dayMs });
  assert.equal(movesInDay(r.state, now).length, 2);
  const stop = step(r.state, tick(now + MIN, plan.stopBelow - 1, { held: 0.05 }), plan, terms);
  assert.deepEqual(stop.action, { kind: "close", why: "STOP" }, "at the cap the stop still goes");
  const later = step(r.state, tick(first + GRID_RANGE.dayMs, plan.stopAbove + 10), plan, terms);
  assert.equal(later.action.kind, "move", "the day freed a move");
  assert.equal(later.state.count, 3);
});

test("a short grid mirrors it: it moves down at its far end and stops above", () => {
  const plan = planOf("short", 1_900, 2_100, 11, 20);
  const terms = followTerms(plan, { spacing: "arithmetic", perOrderUsd: 20, maxLoss: 50, rates: RATES });
  const rules = rulesFor("short");
  let r = step(followStart(), tick(0, 1_600), plan, terms, rules);
  r = step(r.state, tick(terms.pauseMs, 1_600), plan, terms, rules);
  assert.equal(r.action.kind, "move");
  assert.deepEqual([r.action.move.way, r.action.move.stopped, r.action.plan.side], ["down", false, "short"]);
  r = step(followStart(), tick(0, plan.stopAbove + 1, { held: 0.1 }), plan, terms, rules);
  assert.deepEqual(r.action, { kind: "close", why: "STOP" });
  r = step(r.state, tick(terms.pauseMs, 2_300, { held: 0, resting: 0, net: -5 }), plan, terms, rules);
  assert.deepEqual([r.action.kind, r.action.move.way, r.action.move.stopped], ["move", "up", true]);
});

test("on history the stop reads the candle's extreme: a wick through the stop line closes, a close past the far end only waits", () => {
  const r = step(followStart(), tick(0, 1_905, { low: PLAN.stopBelow - 2, high: 1_910 }));
  assert.deepEqual(r.action, { kind: "close", why: "STOP" });
  const far = step(followStart(), tick(0, 2_050, { high: PLAN.stopAbove + 50, low: 2_040 }));
  assert.deepEqual(far.action, { kind: "stay" }, "a wick over the far end with the close inside: no exit");
});

test("a move's close that meets the stop's side turns into the stop: the new range then only from what is left", () => {
  let r = step(followStart(), tick(0, 2_400, { held: 0.01 }));
  r = step(r.state, tick(GRID_RANGE.pauseMs, 2_400, { held: 0.01 }));
  assert.deepEqual(r.action, { kind: "close", why: "MOVE" });
  r = step(r.state, tick(GRID_RANGE.pauseMs + 1_000, PLAN.stopBelow - 1, { held: 0.01 }));
  assert.deepEqual(r.action, { kind: "close", why: "STOP" });
  assert.equal(r.state.stopped, GRID_RANGE.pauseMs + 1_000);
});

test("no range fits around the price (the app's arithmetic refuses it): the grid ends and says so", () => {
  const none = { plan: () => null };
  let r = step(followStart(), tick(0, 2_400), PLAN, TERMS, none);
  r = step(r.state, tick(GRID_RANGE.pauseMs, 2_400), PLAN, TERMS, none);
  assert.deepEqual(r.action, { kind: "end", why: "NO_RANGE" });
  assert.equal(nextRange({ terms: TERMS, plan: PLAN, price: 2_400, left: 50, rules: none }).why, "NO_RANGE");
});

test("an unknown price moves nothing; the loss left is the ceiling less what the grid is down, never below zero", () => {
  assert.deepEqual(step(followStart(), tick(0, null)).action, { kind: "stay" });
  assert.deepEqual([lossLeft(50, 10), lossLeft(50, -20), lossLeft(50, -80)], [50, 30, 0]);
});

test("the moves kept are the last fifty, oldest first, and the count says them all", () => {
  let st = followStart();
  let plan = PLAN;
  let now = 0;
  const terms = { ...TERMS, perDay: 1_000 };
  for (let i = 0; i < 55; i += 1) {
    const price = plan.stopAbove + 10;
    let r = step(st, tick(now, price), plan, terms);
    now += terms.pauseMs;
    r = step(r.state, tick(now, price), plan, terms);
    assert.equal(r.action.kind, "move");
    plan = r.action.plan;
    st = r.state;
  }
  assert.equal(st.count, 55);
  assert.equal(st.moves.length, GRID_RANGE.kept);
  assert.ok(st.moves.every((m, i) => i === 0 || m.at > st.moves[i - 1].at));
});

test("what the browser keeps of a follow comes back whole, and anything else is not taken for one", () => {
  let r = step(followStart(), tick(0, 2_400));
  r = step(r.state, tick(GRID_RANGE.pauseMs, 2_400));
  const kept = JSON.parse(JSON.stringify({ terms: TERMS, state: r.state }));
  assert.deepEqual(parseFollow(kept), { terms: TERMS, state: r.state });
  assert.equal(parseFollow(null), null);
  assert.equal(parseFollow({ terms: { ...TERMS, side: "both" }, state: r.state }), null);
  assert.equal(parseFollow({ terms: TERMS, state: { ...r.state, moves: [{ at: 1 }] } }), null);
  assert.equal(parseFollow({ terms: { ...TERMS, width: -1 }, state: r.state }), null);
});

/* ----------------------------------------------------------------------------- the hard cases ------ */

/** BTC: a long grid 98 000 … 102 000, eleven lines, $20 an order, the loss ceiling $10. */
const BTC = planOf("long", 98_000, 102_000, 11, 20, null, 5);
const BTC_RULES = { plan: ({ lower, upper, cap }, price) => (price < lower || price > upper ? null : planOf("long", lower, upper, 11, 20, cap, 5)) };
const BTC_TERMS = followTerms(BTC, { spacing: "arithmetic", perOrderUsd: 20, maxLoss: 10, rates: RATES });
const btc = (state, t, plan = BTC) => gridFollow({ terms: BTC_TERMS, state, plan, tick: t, rules: BTC_RULES });
const ordersOf = (plan) => Math.round(plan.cap / plan.size);

test("every move is cut to what is left of the loss — a stop, a cut range, then an exit at its far end: still cut", () => {
  assert.ok(followWorst(BTC, 10, RATES) <= 10, "the first range fits the $10 ceiling");
  /* The stop: what it held closed, $8 of the $10 gone. */
  let r = btc(followStart(), tick(0, BTC.stopBelow - 10, { held: 0.002, net: -6 }));
  assert.deepEqual(r.action, { kind: "close", why: "STOP" });
  r = btc(r.state, tick(GRID_RANGE.pauseMs, 97_000, { net: -8 }));
  assert.equal(r.action.kind, "move");
  const cut = r.action.plan;
  const n = ordersOf(cut);
  assert.ok(n < 10, `the range after the stop is cut: ${n} of 10`);
  assert.ok(followWorst(cut, n, RATES) <= 2 + 1e-9, "its worst within the $2 left");
  /* The price then leaves that range at its far end and stays: the next range moves up — and is still cut. */
  const up = cut.stopAbove + 50;
  r = btc(r.state, tick(GRID_RANGE.pauseMs + H, up, { net: -8 }), cut);
  assert.equal(r.action.kind, "wait");
  r = btc(r.state, tick(GRID_RANGE.pauseMs * 2 + H, up, { net: -8 }), cut);
  assert.equal(r.action.kind, "move");
  const next = r.action.plan;
  const m = ordersOf(next);
  assert.equal(r.action.move.stopped, false, "a move at the far end, no stop");
  assert.ok(m <= n, `still cut: ${m} orders, not the whole ${10}`);
  assert.ok(followWorst(next, m, RATES) <= 2 + 1e-9, `its worst ${followWorst(next, m, RATES)} within the $2 left`);
  assert.equal(r.action.move.share, m / 10);
});

test("a far end with too little of the loss left ends the grid too — SPENT, and NO_RANGE, as after a stop", () => {
  let r = btc(followStart(), tick(0, 103_000, { net: -9.99 }));
  r = btc(r.state, tick(GRID_RANGE.pauseMs, 103_000, { net: -9.99 }));
  assert.deepEqual(r.action, { kind: "end", why: "SPENT" }, "a cent left: no order’s worst case fits");
  assert.equal(nextRange({ terms: BTC_TERMS, plan: BTC, price: 103_000, left: 0.01, rules: BTC_RULES }).why, "SPENT");
  assert.equal(nextRange({ terms: BTC_TERMS, plan: BTC, price: 103_000, left: 10, rules: { plan: () => null } }).why, "NO_RANGE");
});

test("flat after its own close, a position that comes after is not the grid's — it ends OUTSIDE and closes nothing", () => {
  let r = step(followStart(), tick(0, PLAN.stopBelow - 1, { held: 0.1, net: -12 }));
  assert.deepEqual(r.action, { kind: "close", why: "STOP" });
  r = step(r.state, tick(2_000, 1_870, { net: -20 }));
  assert.deepEqual(r.action, { kind: "wait", why: "PAUSE", until: GRID_RANGE.pauseMs });
  assert.equal(r.state.flat, 2_000, "the moment it was flat is kept on the grid");
  /* A minute later the person opens 0.05 by hand on the same market. */
  const after = step(r.state, tick(60_000, 1_870, { held: 0.05, own: 0, net: -20 }));
  assert.deepEqual(after.action, { kind: "end", why: "OUTSIDE" }, "never «close»: it is not the grid's position");
  /* The same once a move cleared the way and the day holds the new range back. */
  const terms = { ...TERMS, perDay: 1 };
  let m = step(followStart(), tick(0, 2_400), PLAN, terms);
  m = step(m.state, tick(GRID_RANGE.pauseMs, 2_400), PLAN, terms);
  assert.equal(m.action.kind, "move");
  const plan = m.action.plan;
  m = step(m.state, tick(GRID_RANGE.pauseMs + H, plan.stopAbove + 10, { resting: 3 }), plan, terms);
  m = step(m.state, tick(GRID_RANGE.pauseMs * 2 + H, plan.stopAbove + 10, { resting: 3 }), plan, terms);
  assert.deepEqual(m.action.kind, "wait", "the day’s cap");
  m = step({ ...m.state, closing: GRID_RANGE.pauseMs * 2 + H }, tick(GRID_RANGE.pauseMs * 2 + H + 2_000, plan.stopAbove + 10), plan, terms);
  assert.equal(m.action.why, "DAY");
  assert.notEqual(m.state.flat, null);
  m = step(m.state, tick(GRID_RANGE.pauseMs * 2 + H + 60_000, plan.stopAbove + 10, { held: 0.05 }), plan, terms);
  assert.deepEqual(m.action, { kind: "end", why: "OUTSIDE" });
});

test("a move waits for the grid's own slots to be flat — its close counted — not only for the account's read", () => {
  let r = step(followStart(), tick(0, 2_400, { held: 0.01, own: 0.01 }));
  r = step(r.state, tick(GRID_RANGE.pauseMs, 2_400, { held: 0.01, own: 0.01 }));
  assert.deepEqual(r.action, { kind: "close", why: "MOVE" });
  r = step(r.state, tick(GRID_RANGE.pauseMs + 2_000, 2_400, { held: 0, own: 0.01 }));
  assert.deepEqual(r.action, { kind: "close", why: "MOVE" }, "the account reads flat, its slots still hold: no move yet");
  assert.equal(r.state.flat, null, "and not flat");
  r = step(r.state, tick(GRID_RANGE.pauseMs + 4_000, 2_400, { held: 0, own: null }));
  assert.deepEqual(r.action, { kind: "close", why: "MOVE" }, "its fills not read since: no move on a guess");
  r = step(r.state, tick(GRID_RANGE.pauseMs + 6_000, 2_400, { held: 0, own: 0 }));
  assert.equal(r.action.kind, "move");
});

test("a grid that leads its range closes what it holds at its loss limit inside the range too — then it ends LOSS", () => {
  let r = step(followStart(), tick(0, 1_950, { held: 0.05, own: 0.05, resting: 3, net: -50 }));
  assert.deepEqual(r.action, { kind: "close", why: "LOSS" });
  assert.notEqual(r.state.lost, null);
  r = step(r.state, tick(2_000, 1_950, { held: 0.05, own: 0.05, net: -50.5 }));
  assert.deepEqual(r.action, { kind: "close", why: "LOSS" }, "still held: closing");
  r = step(r.state, tick(4_000, 1_955, { held: 0, own: 0, net: -49.5 }));
  assert.deepEqual(r.action, { kind: "end", why: "LOSS" }, "closed: it ends, even a little back over the line");
});

test("the worst case of a new range counts a day of funding against its position", () => {
  const dry = followWorst(PLAN, 10, RATES);
  const wet = followWorst(PLAN, 10, RATES, 0.0001);
  const notional = gridEntries(PLAN).reduce((s, e) => s + e.price * e.size, 0);
  assert.ok(Math.abs(wet - dry - 0.0001 * GRID_RANGE.fundingHours * notional * 1.5) < 1e-9, `${wet} against ${dry}`);
  assert.equal(followWorst(PLAN, 10, RATES, -0.0001), dry, "funding a long receives is no cost");
  const r = nextRange({ terms: { ...TERMS, maxLoss: 12 }, plan: PLAN, price: 2_000, left: 12, rules: RULES, funding: 0.001 });
  assert.ok(r.ok && r.orders < nextRange({ terms: { ...TERMS, maxLoss: 12 }, plan: PLAN, price: 2_000, left: 12, rules: RULES }).orders, "dear funding cuts the range");
});

test("a follow kept before `flat` and `lost` were kept reads back with neither", () => {
  const kept = JSON.parse(JSON.stringify({ terms: TERMS, state: followStart() }));
  delete kept.state.flat;
  delete kept.state.lost;
  assert.deepEqual(parseFollow(kept)?.state, followStart());
  assert.equal(parseFollow({ terms: TERMS, state: { ...followStart(), flat: "now" } }), null);
});

test("a close of its own counted at nothing, nothing resting: a position on its market is someone else's at once — it ends OUTSIDE and closes none of it", () => {
  /* The stop: the grid's 0.0105 closed and counted from Hyperliquid's answer; the account, read after it, holds 0.05 the person opened. */
  let r = step(followStart(), tick(0, PLAN.stopBelow - 1, { held: 0.0105, own: 0.0105, net: -1 }));
  assert.deepEqual(r.action, { kind: "close", why: "STOP" });
  const after = step(r.state, tick(2_000, PLAN.stopBelow - 1, { held: 0.05, own: 0, net: -1.2 }));
  assert.deepEqual(after.action, { kind: "end", why: "OUTSIDE" }, "never another close: none of it is the grid's");
  /* Its own slots not known (`own` null), or an order of it still resting: nothing is decided on a guess — it closes on. */
  assert.deepEqual(step(r.state, tick(2_000, PLAN.stopBelow - 1, { held: 0.05, own: null, net: -1.2 })).action, { kind: "close", why: "STOP" });
  assert.deepEqual(step(r.state, tick(2_000, PLAN.stopBelow - 1, { held: 0.05, own: 0, resting: 1, net: -1.2 })).action, { kind: "close", why: "STOP" });
  /* The same on a move's close at the far end. */
  let m = step(followStart(), tick(0, 2_400, { held: 0.01, own: 0.01 }));
  m = step(m.state, tick(GRID_RANGE.pauseMs, 2_400, { held: 0.01, own: 0.01 }));
  assert.deepEqual(m.action, { kind: "close", why: "MOVE" });
  m = step(m.state, tick(GRID_RANGE.pauseMs + 2_000, 2_400, { held: 0.03, own: 0 }));
  assert.deepEqual(m.action, { kind: "end", why: "OUTSIDE" });
});

test("a close whose fills are not read yet is not over: no new range until they are — its fees and result counted first", () => {
  let r = step(followStart(), tick(0, PLAN.stopBelow - 1, { held: 0.0105, own: 0.0105, net: -1 }));
  r = step(r.state, tick(2_000, 1_870, { held: 0, own: 0, net: -1, settled: false }));
  assert.deepEqual(r.action, { kind: "wait", why: "PAUSE", until: GRID_RANGE.pauseMs }, "flat: the pause, as before");
  assert.equal(r.state.flat, 2_000);
  r = step(r.state, tick(GRID_RANGE.pauseMs + 1_000, 1_870, { held: 0, own: 0, net: -1, settled: false }));
  assert.deepEqual(r.action, { kind: "close", why: "STOP" }, "the pause over, its close still unread: no range yet");
  assert.equal(r.state.count, 0);
  r = step(r.state, tick(GRID_RANGE.pauseMs + 3_000, 1_870, { held: 0, own: 0, net: -1.03, settled: true }));
  assert.equal(r.action.kind, "move");
  assert.ok(Math.abs(r.action.move.lossLeft - (50 - 1.03)) < 1e-9, "from what is left once its fees are read");
  /* The far end of a grid that holds nothing moves only on a read that counts its last close too. */
  const out = step(followStart(), tick(0, 2_400));
  assert.deepEqual(step(out.state, tick(GRID_RANGE.pauseMs, 2_400, { own: 0, settled: false })).action, { kind: "close", why: "MOVE" });
  assert.equal(step(out.state, tick(GRID_RANGE.pauseMs, 2_400, { own: 0, settled: true })).action.kind, "move");
});

/*
 * A grid has no leverage ceiling of its own. At 40× on a market of 40× its position, the price running down
 * through the range 1 900 … 2 100, is liquidated after its first two buys (2 080 and 2 060) at ≈2 043.8 — long before its
 * stop at 1 880: that stop never fires, and the worst of a new range is what those two orders put up, their fees to open
 * in and the funding — never the way to a stop it cannot reach, nor the margin of orders that never fill.
 */
test("high leverage: liquidated on the way through the range — the worst of a new range is the margin of the orders filled by then", () => {
  const lever = { leverage: 40, maxLeverage: 40 };
  const terms = followTerms(PLAN, { spacing: "arithmetic", perOrderUsd: 20, maxLoss: 50, rates: RATES, ...lever });
  assert.deepEqual([terms.leverage, terms.maxLeverage], [40, 40], "the terms keep the leverage and the market's maximum");
  const entries = gridEntries(PLAN);
  const notional = entries.reduce((s, e) => s + e.price * e.size, 0);
  /* The first two buys, counted by hand: their margin at 40×, their average entry, where what they hold meets the
     maintenance margin (half the initial at 40×) — 2 043.8, above the third buy at 2 040. */
  const two = entries.slice(0, 2);
  assert.deepEqual(two.map((e) => e.price), [2_080, 2_060]);
  const twoValue = two.reduce((s, e) => s + e.price * e.size, 0);
  const twoSize = two.reduce((s, e) => s + e.size, 0);
  const at = (twoValue - twoValue / 40) / (twoSize * (1 - 1 / 80));
  assert.ok(at > 2_040 && at < 2_060, `liquidated at ${at}, between the second buy and the third`);
  const toStop = followWorst(PLAN, 10, RATES);
  const honest = followWorst(PLAN, 10, RATES, 0, lever);
  assert.ok(Math.abs(honest - (twoValue / 40 + twoValue * RATES.maker)) < 1e-9, `the margin of the two orders and their fees to open in: ${honest}`);
  assert.ok(honest < toStop, "a stop past the liquidation is never reached: its way is no worst");
  assert.ok(honest < notional / 40, "nor the margin of orders that never fill");
  /* With a day's funding the margin's worst counts it too. */
  const wet = followWorst(PLAN, 10, RATES, 0.0001, lever);
  assert.ok(Math.abs(wet - honest - 0.0001 * GRID_RANGE.fundingHours * notional * 1.5) < 1e-9);
  /* At 2× the liquidation is far past the stop: the worst is the way to the stop, as before. */
  assert.equal(followWorst(PLAN, 10, RATES, 0, { leverage: 2, maxLeverage: 40 }), toStop);
  /* After a stop with $5 of loss left, the new range is cut until its worst fits — and it holds. */
  const r = nextRange({ terms: { ...terms, maxLoss: 50 }, plan: PLAN, price: 1_850, left: 5, rules: RULES });
  assert.ok(r.ok, "a range fits");
  const worst = followWorst(r.plan, r.orders, RATES, 0, lever);
  assert.ok(worst <= 5 + 1e-9, `its worst ${worst} within the $5 left`);
  /* With $0.50 left even its first order's margin does not fit: no range. */
  const none = nextRange({ terms: { ...terms, maxLoss: 50 }, plan: PLAN, price: 1_850, left: 0.5, rules: RULES });
  assert.equal(none.ok, false);
  const stepped = gridFollow({ terms: { ...terms, maxLoss: 50 }, state: followStart(), plan: PLAN, tick: tick(0, 1_870, { held: 0.1, net: -40 }), rules: RULES });
  assert.deepEqual(stepped.action, { kind: "close", why: "STOP" }, "the stop's side still closes at once");
});

test("a follow keeps its leverage when kept; one kept before it, or with a figure that is none, reads back without", () => {
  const terms = followTerms(PLAN, { spacing: "arithmetic", perOrderUsd: 20, maxLoss: 50, rates: RATES, leverage: 20, maxLeverage: 40 });
  const kept = JSON.parse(JSON.stringify({ terms, state: followStart() }));
  assert.deepEqual(parseFollow(kept)?.terms, terms);
  assert.equal("leverage" in parseFollow({ terms: TERMS, state: followStart() }).terms, false);
  const broken = parseFollow({ terms: { ...terms, leverage: "20" }, state: followStart() }).terms;
  assert.deepEqual(["leverage" in broken, "maxLeverage" in broken], [false, false], "both or neither");
  assert.equal("leverage" in followTerms(PLAN, { spacing: "arithmetic", perOrderUsd: 20, maxLoss: 50, rates: RATES, leverage: 0, maxLeverage: 40 }), false);
});

/*
 * Every way through the range, not only the one the position grows the most on. A short grid at 10× on a
 * market of 25×, ETH 2 720 … 3 680 with the price at 3 200: its way from the bottom line is liquidated after 4 sells
 * and loses the least; the way up from the price holds five dearer sells and loses the most. A new range's worst is that
 * one — counted from the price the range is laid around.
 */
test("a short grid's worst from the price: the way up from it, not the way from the bottom line — and a new range is cut to fit it", () => {
  const short = planOf("short", 2_720, 3_680, 11, 20);
  assert.equal(short.size, 0.0074);
  const lever = { leverage: 10, maxLeverage: 25 };
  const fromPrice = followWorst(short, 10, RATES, 0, lever, 3_200);
  const anyLine = followWorst(short, 10, RATES, 0, lever);
  /* The way up from 3 200: five sells 3 200 … 3 584, liquidated before the sixth — their margin and their fees to open in. */
  const five = [3_200, 3_296, 3_392, 3_488, 3_584].reduce((s, p) => s + p * 0.0074, 0);
  assert.ok(Math.abs(fromPrice - (five / 10 + five * RATES.maker)) < 1e-9, `the five sells over the price: ${fromPrice}`);
  assert.equal(fromPrice.toFixed(2), "12.58");
  /* From the bottom line it would have been four sells 2 816 … 3 104: less. */
  const four = [2_816, 2_912, 3_008, 3_104].reduce((s, p) => s + p * 0.0074, 0);
  assert.ok(fromPrice > four / 10 + four * RATES.maker + 3);
  /* Without the price every line starts a way — the sells over the price too: never less. */
  assert.ok(anyLine >= fromPrice);
  /* A new range laid around 3 200 with $10 of loss left: cut until the worst from the price fits. */
  const terms = followTerms(short, { spacing: "arithmetic", perOrderUsd: 20, maxLoss: 50, rates: RATES, ...lever });
  const r = nextRange({ terms, plan: short, price: 3_200, left: 10, rules: rulesFor("short") });
  assert.ok(r.ok, "a range fits");
  assert.ok(r.orders < 10, `cut to ${r.orders} orders`);
  assert.ok(followWorst(r.plan, r.orders, RATES, 0, lever, 3_200) <= 10 + 1e-9);
  assert.ok(followWorst({ ...r.plan, cap: r.plan.size * (r.orders + 1) }, r.orders + 1, RATES, 0, lever, 3_200) > 10, "one order more would not fit");
});
