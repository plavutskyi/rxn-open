import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { LADDER, LADDER_RXN_RATE, ladderCost, ladderSettleRate, ladderSpent, ladderSummary } from "../../engine/bots/ladder.ts";
import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf } from "./hip4.ts";
import { clearLadder, closePriceOf, ladderLastOf, daySpent, LADDER_HIGH, pickLadderMarket, topsFromMid, emptyLadder, LADDER_RESULT_TRIES, LADDER_STORE_KEY, ladderDay, ladderMarkets, ladderParams, ladderRungs, ladderView, previewLadder, readLadder, settleLadder, startLadder, stepLadder, stopLadder } from "./ladder.ts";
import { PAPER_MIN_USD, PAPER_TAKER_RATE, settleRate } from "./paper.ts";

// The ladder in Demo: the engine's bot on a short price question of Hyperliquid's recorded list (`fixtures/outcomes.json`
// — the venue's own shapes, an illustration, not live prices), with paper orders on a book written
// here. Nothing is read from a network and nothing is signed.

const FIX = JSON.parse(readFileSync(new URL("./fixtures/outcomes.json", import.meta.url), "utf8"));
const events = eventsOf(parseOutcomeMeta(FIX.outcomeMeta), parseOutcomeCtxs([{ universe: [] }, FIX.ctxs]), {}, templatesOf(FIX.outcomeTemplates));
/** «BTC above $110,000 on Nov 2, 06:00 UTC» — outcome 6297, its sides #62970 and #62971. */
const BTC = events.find((e) => e.id === "o6297");
const CLOSE = Date.UTC(2026, 10, 2, 6, 0);
const HOUR = 3_600_000;
const T0 = CLOSE - 2 * HOUR;
/** Yes at 43¢ / 44¢, with size; No is read off it. */
const book = (bid, ask, size = 500) => ({ yes: { bids: [{ price: bid, size }, { price: Math.round((bid - 0.01) * 100) / 100, size }], asks: [{ price: ask, size }] }, no: null });
const started = (budget = 200, now = T0, record = emptyLadder(now)) => startLadder(record, BTC, budget, now);
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);
/** The page open and looking: a look at the same book every five seconds, from one moment to another. */
const watch = (run, books, from, to) => {
  for (let now = from; now <= to; now += 5_000) run = stepLadder(run, books, now);
  return run;
};

test("the ladder stands only on Hyperliquid's short price questions with time left — the soonest first, never an AGG event", () => {
  assert.equal(BTC.closesAt, CLOSE);
  const list = ladderMarkets(events, T0);
  assert.ok(list.length >= 3, `${list.length} questions`);
  assert.equal(list[0].closesAt, Math.min(...list.map((e) => e.closesAt)));
  for (const e of list) {
    assert.equal(e.kind, "binary");
    assert.ok(e.subject.underlying && e.subject.target > 0 && e.closesAt > T0, e.id);
    assert.match(e.markets[0].yes.coin, /^#\d+0$/);
  }
  assert.ok(!list.some((e) => e.kind === "multi" || e.cls === "sports"));
  /* Two minutes before the close there is no room left for a ladder: its last minute and a minute to stand. */
  assert.ok(ladderMarkets(events, CLOSE - 3 * 60_000).some((e) => e.id === "o6297"));
  assert.ok(!ladderMarkets(events, CLOSE - 2 * 60_000).some((e) => e.id === "o6297"));
  assert.deepEqual(ladderMarkets(events, CLOSE + 1), ladderMarkets(events, CLOSE + 1).filter((e) => e.closesAt > CLOSE + 1));
  assert.deepEqual(ladderMarkets([{ ...BTC, id: "agg:abc" }], T0), []);
});

test("Demo's fees are the live ticket's: Hyperliquid's settlement rate as the practice ticket counts it, the venue's least order", () => {
  for (const scale of [0, 0.5, 1, 2, 10]) near(ladderSettleRate(scale), settleRate(scale));
  /* A scale the list does not say: the ladder reads it the dearer way, as the bots' rates do. */
  near(ladderSettleRate(null), settleRate(1));
  assert.equal(LADDER.takerRate, PAPER_TAKER_RATE);
  assert.equal(ladderParams({ yes: { coin: "#1" }, no: { coin: "#2" }, feeScale: null, budgetUsd: 100 }).orderUsd, PAPER_MIN_USD);
});

test("Start in Demo: one sum on one question — and why not, when it cannot start", () => {
  const { record, problem } = started(200);
  assert.equal(problem, null);
  const run = record.run;
  assert.deepEqual([run.event, run.yes.coin, run.no.coin, run.underlying, run.target, run.closesAt, run.budgetUsd], ["o6297", "#62970", "#62971", "BTC", 110_000, CLOSE, 200]);
  assert.deepEqual([run.resting, run.fills, run.placed, run.cancelled, run.stopped, run.ended], [[], [], 0, 0, false, null]);
  assert.deepEqual(ladderParams(run), { market: { yes: "#62970", no: "#62971", feeScale: BTC.markets[0].feeScale }, step: 0.01, low: 0.01, high: 0.99, orderUsd: 10, marketBudgetUsd: 200, dayBudgetUsd: 200, stopBeforeMs: 60_000, hold: "settlement" });
  assert.equal(started(20).problem, "BUDGET");
  /* A rung is whole shares — up to $10.89 — so $20.01 and $20.70 are not two rungs wherever the book stands; $21.79 is. */
  for (const budget of [20.01, 20.69, 20.7, 21.78]) assert.equal(started(budget).problem, "BUDGET", `$${budget}`);
  assert.equal(started(21.79).problem, null);
  assert.equal(started(0).problem, "BUDGET");
  assert.equal(started(Number.NaN).problem, "BUDGET");
  assert.equal(startLadder(emptyLadder(T0), null, 200, T0).problem, "NO_MARKET");
  assert.equal(startLadder(emptyLadder(T0), BTC, 200, CLOSE - 90_000).problem, "NO_MARKET", "too near the close");
  assert.equal(startLadder(emptyLadder(T0), events.find((e) => e.kind === "multi"), 200, T0).problem, "NO_MARKET");
  assert.equal(started(20).record.run, null);
});

test("a run on paper: the ladder stands on both sides, the market comes to it, the last minute clears it, the close settles it", () => {
  let run = started(200).record.run;
  /* The first look: nineteen rungs of about $10 within $200, on both sides, under the book. */
  run = stepLadder(run, book(0.43, 0.44), T0);
  assert.equal(run.resting.length, 19);
  assert.equal(run.placed, 19);
  assert.deepEqual(run.resting.slice(0, 2).map((o) => o.id), ["yes@0.43000", "no@0.56000"]);
  let view = ladderView(run, T0);
  assert.deepEqual([view.phase, view.restingCount, view.spentUsd], ["quoting", 19, 0]);
  assert.ok(view.restingUsd <= 200 && view.restingUsd > 190 && view.leftUsd < 10);
  /* Five seconds on, the same book: nothing is sent. */
  const same = stepLadder(run, book(0.43, 0.44), T0 + 5_000);
  assert.deepEqual([same.placed, same.cancelled, same.resting], [19, 0, run.resting]);
  /* Yes is sold down to 41¢: the rungs at 43¢, 42¢ and 41¢ fill at their own prices; the ladder follows the book down. */
  run = stepLadder(same, book(0.39, 0.41), T0 + 10_000);
  assert.deepEqual(run.fills.map((f) => [f.side, f.price, f.shares]), [["yes", 0.43, 24], ["yes", 0.42, 24], ["yes", 0.41, 25]]);
  near(ladderSpent(run.fills), (0.43 * 24 + 0.42 * 24 + 0.41 * 25) * (1 + LADDER_RXN_RATE));
  assert.ok(!run.resting.some((o) => o.side === "yes" && o.price > 0.39 + 1e-9), "no Yes rung is left over the new bid");
  /* No's book now bids 59¢ — but a No at 59¢ with the Yes bought at 43¢ would cost $1.02 a pair: No stays at 56¢ and under. */
  assert.equal(Math.max(...run.resting.filter((o) => o.side === "no").map((o) => o.price)), 0.56);
  /* Yes comes back to 45¢ and No is offered at 55¢: its rungs at 56¢ and 55¢ fill — pairs with the Yes at 43¢ for 99¢ and less. */
  run = stepLadder(run, { yes: null, no: { bids: [{ price: 0.54, size: 500 }], asks: [{ price: 0.55, size: 500 }] } }, T0 + 15_000);
  assert.deepEqual(run.fills.slice(3).map((f) => [f.side, f.price, f.shares]), [["no", 0.56, 18], ["no", 0.55, 19]]);
  assert.equal(ladderView(run, T0 + 15_000).summary.pairs, 37);
  view = ladderView(run, T0 + 15_000);
  assert.ok(view.spentUsd + view.restingUsd <= 200 + 1e-9, `the budget holds: $${view.spentUsd + view.restingUsd}`);
  assert.equal(view.summary.settled, null);
  /* The page stays open to the last minute: every order off then, nothing placed, whatever the book offers. */
  const before = run.resting.length;
  assert.ok(before > 0);
  run = watch(run, { yes: null, no: { bids: [{ price: 0.54, size: 500 }], asks: [{ price: 0.55, size: 500 }] } }, T0 + 20_000, CLOSE - 65_000);
  assert.deepEqual([run.resting.length, run.fills.length, run.away], [before, 5, null]);
  /* The book has not come to the orders left: the last minute takes them off, nothing more bought. */
  const quiet = { yes: null, no: { bids: [{ price: 0.54, size: 500 }], asks: [{ price: 0.55, size: 500 }] } };
  run = stepLadder(run, quiet, CLOSE - 60_000);
  assert.deepEqual([run.resting, run.fills.length, run.cancelled >= before], [[], 5, true]);
  assert.equal(ladderView(run, CLOSE - 60_000).phase, "closing");
  assert.deepEqual(stepLadder(run, book(0.2, 0.21), CLOSE - 30_000).resting, []);
  /* The close: BTC at 111,400 against 110,000 — Yes. 73 Yes shares pay $1 each less Hyperliquid's fee; the No shares pay nothing. */
  assert.equal(settleLadder(run, 111_400, CLOSE - 1).ended, null, "not before the close");
  run = settleLadder(run, 111_400, CLOSE + 5_000);
  assert.deepEqual(run.ended, { at: CLOSE + 5_000, result: "yes", price: 111_400 });
  view = ladderView(run, CLOSE + 5_000);
  assert.equal(view.phase, "settled");
  const s = view.summary;
  assert.deepEqual(s.shares.yes, 73);
  near(s.settled.payoutUsd, 73);
  /* The list does not say this question's fee scale: the dearer reading, never less than the practice ticket's. */
  assert.equal(BTC.markets[0].feeScale, null);
  near(s.settled.settleFeeUsd, 73 * ladderSettleRate(1));
  assert.ok(s.settled.settleFeeUsd >= 73 * settleRate(BTC.markets[0].feeScale));
  near(s.settled.netUsd, 73 - s.settled.settleFeeUsd - s.boughtUsd - s.rxnFeeUsd);
  near(s.rxnFeeUsd, s.boughtUsd * 0.0001);
  /* Settled, it stays as it is. */
  assert.equal(stepLadder(run, book(0.5, 0.51), CLOSE + 60_000), run);
  assert.equal(settleLadder(run, 100_000, CLOSE + 60_000), run);
});

test("the paper never spends over the sum — through a whole market of moving books", () => {
  let seed = 11;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (const budget of [21.79, 75, 300]) {
    let run = started(budget).record.run;
    let bid = 0.43;
    for (let now = T0; now < CLOSE; now += 5_000) {
      bid = Math.min(0.95, Math.max(0.03, Math.round((bid + (random() - 0.5) * 0.08) * 100) / 100));
      run = stepLadder(run, book(bid, Math.round((bid + 0.01) * 100) / 100, 40), now);
      const view = ladderView(run, now);
      assert.ok(view.spentUsd + view.restingUsd <= budget + 1e-6, `budget ${budget}: $${view.spentUsd + view.restingUsd}`);
      if (CLOSE - now <= 60_000) assert.deepEqual(run.resting, []);
    }
    assert.ok(run.fills.length > 0);
    assert.ok(ladderSpent(run.fills) <= budget + 1e-6);
  }
});

test("what the paper cannot know is not made up: no book — the look did not happen; the result at the level is unsaid", () => {
  let run = stepLadder(started(200).record.run, book(0.43, 0.44), T0);
  /* The socket is quiet: nothing read, nothing changed — not even the time of the last look. */
  const blind = stepLadder(run, { yes: null, no: null }, T0 + 5_000);
  assert.deepEqual([blind.resting, blind.placed, blind.cancelled, blind.lastAt, blind.away], [run.resting, 19, 0, T0, null]);
  /* Open to the last minute, the book a moment old: none is needed to take everything off. */
  run = watch(blind, book(0.43, 0.44), T0 + 10_000, CLOSE - 65_000);
  /* Unseen for longer than a book may be old, the orders are not taken off blind: they stood, and the book is waited for. */
  assert.equal(stepLadder(run, { yes: null, no: null }, CLOSE - 30_000).resting.length, 19);
  run = stepLadder(run, { yes: null, no: null }, CLOSE - 60_000);
  assert.deepEqual([run.resting, run.fills, run.away], [[], [], null]);
  /* The price at the close is not read: asked again, up to six times, then the run ends with no result — both branches stand. */
  for (let i = 1; i < LADDER_RESULT_TRIES; i += 1) {
    run = settleLadder(run, null, CLOSE + i * 5_000);
    assert.deepEqual([run.ended, run.tries], [null, i]);
    assert.equal(ladderView(run, CLOSE + i * 5_000).phase, "settling");
  }
  run = settleLadder(run, null, CLOSE + 60_000);
  assert.deepEqual(run.ended, { at: CLOSE + 60_000, result: null, price: null });
  assert.equal(ladderView(run, CLOSE + 60_000).summary.settled, null);
  /* Read, but within 0.1% of the level: the venue's own price may fall either side — unsaid. */
  const open = watch(stepLadder(started(200).record.run, book(0.43, 0.44), T0), book(0.43, 0.44), T0 + 5_000, CLOSE - 60_000);
  const tie = settleLadder(open, 110_040, CLOSE + 1);
  assert.deepEqual(tie.ended, { at: CLOSE + 1, result: null, price: 110_040 });
  assert.equal(settleLadder(open, 108_000, CLOSE + 1).ended.result, "no");
});

/* $200 on Yes at 60¢ / 61¢: ten Yes rungs from 60¢ to 51¢ — $102.39 of shares, $102.40 with RXN's fee — and nine No rungs from 39¢. */
const YES_RUNGS = [[0.6, 17], [0.59, 17], [0.58, 18], [0.57, 18], [0.56, 18], [0.55, 19], [0.54, 19], [0.53, 19], [0.52, 20], [0.51, 20]];
const standing = () => stepLadder(stepLadder(started(200).record.run, book(0.6, 0.61), T0), book(0.6, 0.61), T0 + 5_000);

test("orders stand while RXN is shut: an hour away, the market from 60¢ to 20¢ — every rung it crossed is bought at its own price, and the run says so", () => {
  let run = standing();
  assert.deepEqual(run.resting.filter((o) => o.side === "yes").map((o) => [o.price, o.shares]), YES_RUNGS);
  assert.equal(run.resting.length, 19);
  /* The page is opened again an hour later. Its first look has no book yet: nothing is decided on it, and the hour is not forgotten. */
  const back = T0 + HOUR;
  const first = stepLadder(run, { yes: null, no: null }, back - 5_000);
  assert.equal(first, run);
  /* The book: Yes at 20¢ / 21¢. Live, those ten orders stood on the venue as the price fell through them. */
  run = stepLadder(first, book(0.2, 0.21), back);
  assert.deepEqual(run.fills.map((f) => [f.side, f.price, f.shares, f.at]), YES_RUNGS.map(([price, shares]) => ["yes", price, shares, back]));
  assert.equal(ladderSpent(run.fills).toFixed(2), "102.40");
  assert.deepEqual(run.away, { from: T0 + 5_000, to: back, throughClose: false });
  const view = ladderView(run, back);
  /* What the screen is given to say: how long, how many, between which prices, for how much — and what it comes to if No wins. */
  assert.deepEqual([view.away.minutes, view.away.throughClose, view.away.count, view.away.high, view.away.low, view.away.spentUsd.toFixed(2)], [60, false, 10, 0.6, 0.51, "102.40"]);
  assert.equal(view.spentUsd.toFixed(2), "102.40");
  assert.equal(view.summary.ifNo.netUsd.toFixed(2), "-102.40");
  /* Looked at again five seconds on: the stretch away stays said, and nothing is bought twice. */
  const next = stepLadder(run, book(0.2, 0.21), back + 5_000);
  assert.deepEqual([next.fills.length, next.away], [10, run.away]);
  /* Away, and the market did not come to the orders: said as that — orders stood, none bought. */
  const calm = stepLadder(standing(), book(0.6, 0.61), back);
  assert.deepEqual([calm.fills, calm.away], [[], { from: T0 + 5_000, to: back, throughClose: false }]);
  assert.deepEqual([ladderView(calm, back).away.count, ladderView(calm, back).away.spentUsd, ladderView(calm, back).away.high], [0, 0, null]);
});

test("a tab out of sight is not RXN shut: looks a minute apart buy as any look does, and no stretch away is said", () => {
  let run = standing();
  /* Timers of a hidden tab run once a minute: the book is still read, only less often. */
  for (let minute = 1; minute <= 10; minute += 1) {
    run = stepLadder(run, book(0.6 - minute * 0.01, 0.61 - minute * 0.01), T0 + minute * 60_000);
    assert.equal(run.away, null, `minute ${minute}`);
    assert.equal(ladderView(run, T0 + minute * 60_000).away, null);
  }
  assert.ok(run.fills.length >= 9, `${run.fills.length} rungs bought on the way down, each on the look that saw it`);
  assert.ok(run.fills.every((f) => f.at > T0 && f.at <= T0 + 10 * 60_000));
});

test("shut through the close, nothing took the orders off: the side that lost is bought whole — and the run says the orders stood", () => {
  /* Shut from the start to half an hour after the close. BTC ended under the level: No. Every Yes order was in the way down. */
  const lost = settleLadder(standing(), 108_000, CLOSE + HOUR / 2);
  assert.deepEqual(lost.fills.map((f) => [f.side, f.price, f.shares]), YES_RUNGS.map(([price, shares]) => ["yes", price, shares]));
  assert.deepEqual([lost.resting, lost.ended.result, lost.away], [[], "no", { from: T0 + 5_000, to: CLOSE + HOUR / 2, throughClose: true }]);
  const view = ladderView(lost, CLOSE + HOUR / 2);
  assert.deepEqual([view.away.throughClose, view.away.count, view.away.high, view.away.low, view.away.spentUsd.toFixed(2)], [true, 10, 0.6, 0.51, "102.40"]);
  assert.equal(view.summary.settled.netUsd.toFixed(2), "-102.40");
  assert.equal(lost.cancelled, 9, "the nine No orders lapsed with the market");
  /* Ended over the level: Yes. The nine No orders were the ones in the way. */
  const won = settleLadder(standing(), 111_400, CLOSE + 1);
  assert.deepEqual([won.fills.length, won.fills.every((f) => f.side === "no"), won.away.throughClose], [9, true, true]);
  assert.ok(ladderView(won, CLOSE + 1).summary.settled.netUsd < -90);
  /* The result not read: nothing is made up — but the run still says the orders stood through the end. */
  let unread = standing();
  for (let i = 1; i <= LADDER_RESULT_TRIES; i += 1) unread = settleLadder(unread, null, CLOSE + i * 5_000);
  assert.deepEqual([unread.fills, unread.resting, unread.ended.result, unread.away.throughClose, ladderView(unread, CLOSE + 60_000).away.count], [[], [], null, true, 0]);
  /* Back inside the last minute: the orders stood until now. The book is waited for, says what they bought, and then they come off. */
  const late = stepLadder(standing(), { yes: null, no: null }, CLOSE - 30_000);
  assert.equal(late.resting.length, 19, "no book yet: nothing is taken off unseen");
  const seen = stepLadder(late, book(0.2, 0.21), CLOSE - 25_000);
  assert.deepEqual([seen.fills.length, seen.resting, seen.away], [10, [], { from: T0 + 5_000, to: CLOSE - 25_000, throughClose: false }]);
  /* Open all along, a quiet book at the last minute: nothing bought, the orders came off on time. */
  const open = stepLadder(watch(standing(), book(0.6, 0.61), T0 + 10_000, CLOSE - 65_000), book(0.6, 0.61), CLOSE - 60_000);
  assert.deepEqual([open.fills, open.resting, open.away], [[], [], null]);
});

test("the look that takes everything off in the last minute first counts what its book says the orders bought — five seconds after the last look too", () => {
  /* Open all along; five seconds before the last minute the book was at 60¢. At the last minute's look it is at 20¢: the Yes orders stood until this look, and the market came to them. */
  const last = watch(standing(), book(0.6, 0.61), T0 + 10_000, CLOSE - 65_000);
  assert.equal(last.lastAt, CLOSE - 65_000);
  const run = stepLadder(last, book(0.2, 0.21), CLOSE - 60_000);
  assert.deepEqual(run.fills.map((f) => [f.side, f.price, f.shares, f.at]), YES_RUNGS.map(([price, shares]) => ["yes", price, shares, CLOSE - 60_000]));
  assert.deepEqual([run.resting, run.away], [[], null], "then everything is off, and no stretch away is said");
  assert.equal(ladderView(run, CLOSE - 60_000).summary.ifNo.netUsd.toFixed(2), "-102.40", "the paper is not kinder than a live run: if No wins, the run is down what it bought");
  /* Every look in the last stretch after it: nothing rests, nothing more is bought. */
  assert.equal(stepLadder(run, book(0.1, 0.11), CLOSE - 55_000).fills.length, 10);
});

test("«Budget left» knows the day: $200, $150 taken by today's earlier runs — what may still be placed is under $10, not $159", () => {
  const record = { v: 1, run: null, day: { date: ladderDay(T0), spentUsd: 150 } };
  const run = stepLadder(startLadder(record, BTC, 200, T0).record.run, book(0.43, 0.44), T0);
  const view = ladderView(run, T0);
  assert.equal(run.dayElsewhereUsd, 150);
  assert.ok(view.restingUsd > 39 && view.restingUsd <= 50, `$${view.restingUsd} resting`);
  near(view.leftUsd, 50 - view.restingUsd);
  assert.ok(view.leftUsd < 10, `$${view.leftUsd} left`);
  /* With nothing taken earlier it is the sum less this run. */
  const fresh = ladderView(stepLadder(started(200).record.run, book(0.43, 0.44), T0), T0);
  near(fresh.leftUsd, 200 - fresh.restingUsd);
});

test("a market at 99¢: refused before the start with the reason, and a run on one waits — said as that, not as «waiting for a price»", () => {
  const dear = { yes: { bid: 0.99, ask: 0.991 }, no: null };
  assert.equal(LADDER_HIGH, 0.99);
  const preview = previewLadder(emptyLadder(T0), BTC, 200, dear, T0);
  assert.deepEqual([preview.problem, preview.rungs], ["ONE_SIDED", []]);
  assert.equal(previewLadder(emptyLadder(T0), BTC, 200, { yes: null, no: { bid: 0.009, ask: 0.01 } }, T0).problem, "ONE_SIDED", "only No read");
  /* A run whose market went to 99¢: its orders come off, it rests nothing, and its phase says why. */
  let run = stepLadder(started(200).record.run, book(0.43, 0.44), T0);
  assert.equal(run.resting.length, 19);
  run = stepLadder(run, { yes: { bids: [{ price: 0.99, size: 50 }], asks: [{ price: 0.991, size: 50 }] }, no: null }, T0 + 5_000);
  assert.deepEqual([run.resting, run.oneSided, ladderView(run, T0 + 5_000).phase], [[], true, "oneSided"]);
  /* Back under 99¢: the ladder stands again, and the phase is the usual one. */
  run = stepLadder(run, book(0.6, 0.61), T0 + 10_000);
  assert.deepEqual([run.resting.length > 0, run.oneSided, ladderView(run, T0 + 10_000).phase], [true, false, "quoting"]);
  /* Kept and read back. */
  const kept = { v: 1, run: { ...run, oneSided: true }, day: { date: "2026-11-02", spentUsd: 0 } };
  assert.equal(readLadder(JSON.stringify(kept), T0).run.oneSided, true);
});

test("the start offers the soonest market with room on both sides — the soonest is often at 99¢ already", () => {
  const list = ladderMarkets(events, T0);
  const [first, second] = list;
  const mids = new Map([[first.id, 0.995], [second.id, 0.6]]);
  const topsOf = (m) => topsFromMid(mids.get(list.find((e) => e.markets[0] === m)?.id) ?? 0.5);
  assert.equal(pickLadderMarket(list, null, topsOf).id, second.id, "the soonest is at 99.5¢: the next one is offered");
  assert.equal(pickLadderMarket(list, first.id, topsOf).id, first.id, "a market named stays named");
  assert.equal(pickLadderMarket(list, "gone", topsOf).id, second.id);
  assert.equal(pickLadderMarket(list, null, () => topsFromMid(0.999)).id, first.id, "none with room: the soonest, and the start says why");
  assert.equal(pickLadderMarket([], null, topsOf), null);
  assert.deepEqual(topsFromMid(null), { yes: null, no: null });
  assert.deepEqual(topsFromMid(0.4), { yes: { bid: 0.4, ask: 0.4 }, no: null });
});

test("a run that crosses midnight UTC counts what it bought after midnight to the new day", () => {
  const night = Date.UTC(2026, 10, 2, 23, 58);
  const morning = Date.UTC(2026, 10, 3, 0, 4);
  const run = { ...started(200, night).record.run, fills: [{ side: "yes", price: 0.5, shares: 20, at: night + 30_000 }, { side: "no", price: 0.4, shares: 25, at: morning - 60_000 }] };
  const record = clearLadder({ v: 1, run, day: { date: "2026-11-02", spentUsd: 30 } }, morning);
  assert.equal(record.day.date, "2026-11-03");
  near(record.day.spentUsd, ladderCost(0.4, 25), 1e-9);
  /* Cleared the same night: both fills and what the night had taken. */
  near(clearLadder({ v: 1, run: { ...run, fills: run.fills.slice(0, 1) }, day: { date: "2026-11-02", spentUsd: 30 } }, night + 60_000).day.spentUsd, 30 + ladderCost(0.5, 20), 1e-9);
});

test("Stop takes every paper order off; what was bought waits for settlement", () => {
  let run = stepLadder(started(200).record.run, book(0.43, 0.44), T0);
  run = stepLadder(run, book(0.41, 0.42), T0 + 5_000);
  const bought = run.fills.length;
  assert.ok(bought > 0 && run.resting.length > 0);
  const stopped = stopLadder(run, T0 + 6_000);
  assert.deepEqual([stopped.stopped, stopped.resting, stopped.cancelled], [true, [], run.cancelled + run.resting.length]);
  assert.equal(ladderView(stopped, T0 + 6_000).phase, "stopped");
  /* Stopped, it places nothing more — whatever the book does. */
  const later = stepLadder(stopped, book(0.1, 0.11), T0 + 11_000);
  assert.deepEqual([later.resting, later.placed, later.fills.length], [[], stopped.placed, bought]);
  assert.equal(stopLadder(later, T0 + 12_000), later);
  assert.equal(settleLadder(later, 111_000, CLOSE + 1).ended.result, "yes");
});

test("the day's budget: what earlier runs took today leaves less for the next — and tomorrow starts clean", () => {
  let { record } = started(100);
  let run = stepLadder(record.run, book(0.43, 0.44), T0);
  run = stepLadder(run, book(0.39, 0.4), T0 + 5_000);
  const spent = ladderSpent(run.fills);
  assert.ok(spent > 30 && spent < 60, `$${spent}`);
  run = watch(run, book(0.39, 0.4), T0 + 10_000, CLOSE - 60_000);
  record = clearLadder({ ...record, run: settleLadder(run, 111_000, CLOSE + 1) }, CLOSE + 2);
  assert.deepEqual([record.run, record.day.date], [null, "2026-11-02"]);
  near(record.day.spentUsd, spent);
  near(daySpent(record, CLOSE + 2), spent);
  /* The same day, another question, the same $100: only what is left of the day rests. */
  const ETH = events.find((e) => e.id === "o6298");
  const next = startLadder(record, { ...ETH, closesAt: CLOSE + 4 * HOUR }, 100, CLOSE + 10);
  assert.equal(next.problem, null);
  near(next.record.run.dayElsewhereUsd, spent);
  const second = stepLadder(next.record.run, { yes: { bids: [{ price: 0.36, size: 100 }], asks: [{ price: 0.37, size: 100 }] }, no: null }, CLOSE + 20);
  assert.ok(ladderView(second, CLOSE + 20).restingUsd <= 100 - spent + 1e-9);
  /* A sum the day has already taken: said, not started. */
  assert.equal(startLadder(record, { ...ETH, closesAt: CLOSE + 4 * HOUR }, 50, CLOSE + 10).problem, "DAY_SPENT");
  /* The next day counts from nothing. */
  assert.equal(daySpent(record, CLOSE + 24 * HOUR), 0);
  assert.equal(ladderDay(CLOSE), "2026-11-02");
  assert.equal(clearLadder(emptyLadder(T0), T0).run, null);
});

test("the last run that ended stays on the start: its fills by price, its result — the engine says what it came to, a loss as plainly as a gain", () => {
  let { record } = started(100);
  /* The book falls through Yes's rungs and stays down: Yes bought, No never — and No wins. */
  let run = stepLadder(record.run, book(0.43, 0.44), T0);
  run = stepLadder(run, book(0.36, 0.37), T0 + 5_000);
  run = watch(run, book(0.36, 0.37), T0 + 10_000, CLOSE - 60_000);
  const settled = settleLadder(run, 100_000, CLOSE + 1);
  assert.equal(settled.ended.result, "no");
  assert.equal(ladderLastOf(run), null, "a run still on is no last run");
  record = clearLadder({ ...record, run: settled }, CLOSE + 2);
  const last = record.last;
  assert.deepEqual([last.title, last.yes, last.no, last.result, last.endedAt], [BTC.title, "Yes", "No", "no", CLOSE + 1]);
  /* Summed by side and price — one entry a rung — and the same run to the engine. */
  assert.equal(new Set(last.fills.map((f) => `${f.side}@${f.price}`)).size, last.fills.length);
  const whole = ladderSummary(settled.fills, settled.feeScale, "no");
  const kept = ladderSummary(last.fills, last.feeScale, last.result);
  near(kept.settled.netUsd, whole.settled.netUsd);
  assert.ok(kept.settled.netUsd < 0, `a loss: ${kept.settled.netUsd}`);
  /* Kept in this browser: read back whole; a damaged last is dropped, the rest kept. */
  assert.deepEqual(readLadder(JSON.stringify(record), CLOSE + 3), record);
  for (const bad of [{ ...last, fills: [{ side: "maybe", price: 0.4, shares: 1 }] }, { ...last, endedAt: "x" }, { ...last, title: 4 }, "x"]) {
    const read = readLadder(JSON.stringify({ ...record, last: bad }), CLOSE + 3);
    assert.equal(read.last, undefined);
    assert.deepEqual(read.day, record.day);
  }
  /* A run discarded before its result leaves the last as it was; the next that ends takes its place. */
  const next = startLadder(record, { ...BTC, closesAt: CLOSE + 4 * HOUR }, 100, CLOSE + 10).record;
  const discarded = clearLadder({ ...next, run: stopLadder(next.run, CLOSE + 20) }, CLOSE + 30);
  assert.deepEqual(discarded.last, last);
  assert.equal(emptyLadder(T0).last, undefined);
});

test("the price at the close from the perp's minutes: the last minute that opened before it, nothing older, nothing later", () => {
  const minute = (t, c) => ({ t, T: t + 59_999, s: "BTC", i: "1m", o: "1", c: String(c), h: "1", l: "1", v: "1", n: 1 });
  assert.equal(closePriceOf([minute(CLOSE - 120_000, 110_900), minute(CLOSE - 60_000, 111_400), minute(CLOSE, 99_000)], CLOSE), 111_400);
  assert.equal(closePriceOf([minute(CLOSE - 120_000, 110_900)], CLOSE), 110_900);
  assert.equal(closePriceOf([minute(CLOSE - 10 * 60_000, 110_900)], CLOSE), null, "ten minutes old says nothing of the close");
  assert.equal(closePriceOf([minute(CLOSE, 99_000)], CLOSE), null);
  for (const body of [null, {}, [], [{ t: "x", c: "y" }], [minute(CLOSE - 60_000, 0)]]) assert.equal(closePriceOf(body, CLOSE), null);
});

test("this browser's record: kept whole, read back defensively — a damaged or foreign one is dropped", () => {
  assert.equal(LADDER_STORE_KEY, "rxn.practice.predictions.ladder.v1");
  let run = stepLadder(started(200).record.run, book(0.43, 0.44), T0);
  run = stepLadder(run, book(0.41, 0.42), T0 + 5_000);
  const record = { v: 1, run, day: { date: "2026-11-02", spentUsd: 12.5 } };
  assert.deepEqual(readLadder(JSON.stringify(record), T0), record);
  const ended = { ...record, run: settleLadder(run, 111_000, CLOSE + 1) };
  assert.deepEqual(readLadder(JSON.stringify(ended), CLOSE + 2), ended);
  const empty = emptyLadder(T0);
  for (const raw of [null, "", "{", "[]", "null", JSON.stringify({ v: 2, run }), JSON.stringify({ v: 1, run: { ...run, yes: { coin: "BTC", label: "Yes" } }, day: record.day }), JSON.stringify({ v: 1, run: { ...run, budgetUsd: 5 }, day: record.day }), JSON.stringify({ v: 1, run: { ...run, resting: [{ id: "x", side: "maybe", price: 0.4, shares: 10 }] }, day: record.day }), JSON.stringify({ v: 1, run: { ...run, fills: [{ side: "yes", price: 1.4, shares: 10, at: 1 }] }, day: record.day })]) {
    assert.equal(readLadder(raw, T0).run, null, String(raw).slice(0, 60));
  }
  assert.deepEqual(readLadder("{", T0), empty);
  assert.deepEqual(readLadder(JSON.stringify({ v: 1, run: null, day: { date: "today", spentUsd: -4 } }), T0), empty);
  near(ladderCost(0.43, 24), 0.43 * 24 * 1.0001);
});

test("before the start the screen shows the ladder a sum would stand as — and a run's rungs: what rests, what was bought", () => {
  const tops = { yes: { bid: 0.43, ask: 0.44 }, no: null };
  const preview = previewLadder(emptyLadder(T0), BTC, 200, tops, T0);
  assert.equal(preview.problem, null);
  assert.equal(preview.rungs.length, 19);
  assert.deepEqual(preview.rungs.slice(0, 2).map((o) => [o.side, o.price, o.shares]), [["yes", 0.43, 24], ["no", 0.56, 18]]);
  const nothing = { both: null, alone: null };
  assert.deepEqual(previewLadder(emptyLadder(T0), BTC, 5, tops, T0), { problem: "BUDGET", rungs: [], opening: nothing });
  assert.deepEqual(previewLadder(emptyLadder(T0), null, 200, tops, T0), { problem: "NO_MARKET", rungs: [], opening: nothing });
  assert.deepEqual(previewLadder(emptyLadder(T0), BTC, 200, { yes: null, no: null }, T0), { problem: null, rungs: [], opening: nothing }, "no price read yet: nothing to draw, nothing wrong");
  /* Both ways the first rungs can end, in dollars, before the start: 24 Yes at 43¢ and 18 No at 56¢ are not the same number of shares. */
  assert.ok(preview.opening.both.ifYesUsd > 3 && preview.opening.both.ifNoUsd < -2, JSON.stringify(preview.opening.both));
  assert.deepEqual([preview.opening.alone.side, preview.opening.alone.price, preview.opening.alone.ifYesUsd.toFixed(2)], ["no", 0.56, "-10.08"]);
  /* The least sum stands as one rung on each side — never one side alone. */
  assert.deepEqual(previewLadder(emptyLadder(T0), BTC, 21.79, tops, T0).rungs.map((o) => o.side), ["yes", "no"]);
  assert.deepEqual(previewLadder(emptyLadder(T0), BTC, 21.79, { yes: { bid: 0.41, ask: 0.42 }, no: { bid: 0.58, ask: 0.59 } }, T0).rungs.map((o) => [o.side, o.price, o.shares]), [["yes", 0.41, 25], ["no", 0.58, 18]]);
  /* A preview starts nothing. */
  const record = emptyLadder(T0);
  previewLadder(record, BTC, 200, tops, T0);
  assert.equal(record.run, null);
  let run = stepLadder(started(200).record.run, book(0.43, 0.44), T0);
  run = stepLadder(run, book(0.41, 0.42), T0 + 5_000);
  const rungs = ladderRungs(run);
  assert.deepEqual(rungs.yes.slice(0, 3), [{ price: 0.43, shares: 24, state: "bought" }, { price: 0.42, shares: 24, state: "bought" }, { price: 0.41, shares: 25, state: "resting" }]);
  assert.ok(rungs.no.every((r) => r.state === "resting") && rungs.no[0].price === 0.56, "No waits where a pair with the Yes bought still pays");
});
