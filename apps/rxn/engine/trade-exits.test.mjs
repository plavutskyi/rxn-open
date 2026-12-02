import { test } from "node:test";
import assert from "node:assert/strict";

import { dcaStopProblem, fillOf, partsOf, shareOfPosition, targetParts, tradeFits, tradeHeld, watchStep } from "./trade-exits.ts";
import { dcaLadder, targetShares } from "./ticket-switches.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("an order's fill is its own: fills of its id or its client id, never a position that grew by another order", () => {
  const fills = [
    { orderId: 7, cloid: "0xAB01", price: 100, size: 0.2 },
    { orderId: 7, cloid: "0xab01", price: 102, size: 0.2 },
    /* Another order on the same market — a bot's, a key's, a click on the chart: never this order's. */
    { orderId: 8, cloid: null, price: 99, size: 5 },
    { orderId: 9, cloid: "0xab01", price: 101, size: 0.1 },
  ];
  const mine = fillOf(fills, { oid: 7, cloid: "0xab01" });
  close(mine.coins, 0.5);
  close(mine.average, (0.2 * 100 + 0.2 * 102 + 0.1 * 101) / 0.5);
  assert.deepEqual(fillOf(fills, { oid: 42, cloid: null }), { coins: 0, average: null }, "an order that filled nothing");
  assert.deepEqual(fillOf(null, { oid: 7, cloid: null }), { coins: 0, average: null }, "fills not read: nothing yet");
  /* A market order's answer says what it filled before the fills are read; once read, they speak. */
  assert.deepEqual(fillOf([], { oid: 7, cloid: null }, { coins: 0.3, average: 100 }), { coins: 0.3, average: 100 });
  close(fillOf(fills, { oid: 7, cloid: null }, { coins: 0.1, average: 50 }).coins, 0.4);
});

test("targets close parts of the trade's own coins, cut to lots as the ladder of exits cuts them", () => {
  assert.deepEqual(partsOf(0.5, [0.5, 0.5], 3), [0.25, 0.25]);
  assert.deepEqual(partsOf(1, targetShares(3), 2), [0.33, 0.33, 0.34], "the last takes what the cut left");
  assert.equal(partsOf(0.01, [0.5, 0.5], 2), null, "a part of no lot is no target");
  assert.equal(partsOf(1, [0.5, 0.4], 2), null, "shares that are not a whole");
  const parts = targetParts("long", 100, [{ price: 104, share: 0.5 }, { price: 110, share: 0.5 }], 0.5, 3);
  assert.deepEqual(
    parts.map((p) => p.coins),
    [0.25, 0.25],
  );
  close(parts[0].pnl, 4 * 0.25);
  close(parts[1].pnl, 10 * 0.25);
  const short = targetParts("short", 100, [{ price: 96, share: 1 }], 2, 0);
  assert.equal(short[0].coins, 2);
  close(short[0].pnl, 8);
  assert.equal(targetParts("long", 100, [{ price: 104, share: 1 }], null, 3), null);
});

test("with DCA orders the stop stands past the furthest of them, or it is no stop for them", () => {
  /* The default switches: a long at 100, SL −2 %, three DCA orders every 2 % — the last at 94. */
  const ladder = dcaLadder({ side: "long", entry: 100, coins: 1, count: 3, stepPct: 2, multiplier: 1.5, szDecimals: 2 });
  assert.equal(ladder.to, 94);
  assert.equal(dcaStopProblem("long", 98, ladder.to), "DCA_STOP", "SL −2 % would close the entry and leave the orders below it bare");
  assert.equal(dcaStopProblem("long", 94, ladder.to), "DCA_STOP", "at the last order is not past it");
  assert.equal(dcaStopProblem("long", 93.5, ladder.to), null);
  assert.equal(dcaStopProblem("short", 106.5, 106), null);
  assert.equal(dcaStopProblem("short", 105, 106), "DCA_STOP");
  assert.equal(dcaStopProblem("long", null, 94), null, "no stop switched on: nothing to stand past");
});

test("the whole trade fits the free margin, or the entry does not go", () => {
  assert.equal(tradeFits(100, [40, 60]), true);
  assert.equal(tradeFits(100, [40, 60.01]), false, "the entry alone fits, the DCA orders on top do not");
  assert.equal(tradeFits(null, [1]), null);
  assert.equal(tradeFits(100, [40, null]), null, "a part not counted is not a yes");
});

test("reduce-only shares are of the position, never of the balance", () => {
  assert.equal(shareOfPosition(-0.8, 50, 3), 0.4);
  assert.equal(shareOfPosition(0.7, 100, 3), 0.7, "100 % is the whole position");
  assert.equal(shareOfPosition(0.007, 5, 3), null, "a share under one lot");
  assert.equal(shareOfPosition(0, 50, 3), null);
  assert.equal(shareOfPosition(null, 50, 3), null);
});

const plan = (patch = {}) => ({ side: "long", size: 1, szDecimals: 3, targets: null, trailing: null, breakeven: null, sl: null, tp: null, dca: false, covered: false, targetsPlaced: false, trailingPlaced: false, moved: false, stopSeen: false, ...patch });
const view = (patch = {}) => ({ entry: "ended", filled: { coins: 1, average: 100 }, held: 1, stale: false, position: 1, mark: 100, stop: false, tpLeg: false, ...patch });

test("the watch never takes a position that grew by something else for this order filled", () => {
  const p = plan({ targets: [{ price: 104, share: 0.5 }, { price: 110, share: 0.5 }], trailing: 1.5, breakeven: 1, sl: 95, stop: true });
  /* The limit still rests, nothing of it filled — and the position grew by 3 from a market order, a bot, a key. */
  assert.deepEqual(watchStep(p, view({ entry: "open", filled: { coins: 0, average: null }, held: null, position: 3 })), { kind: "wait" });
  /* Cancelled with nothing filled: the watch ends — no targets, no trailing, no breakeven on someone else's position. */
  assert.deepEqual(watchStep(p, view({ filled: { coins: 0, average: null }, held: null, position: 3 })), { kind: "end", cancelDca: false });
  /* Not known this moment: nothing. */
  assert.deepEqual(watchStep(p, view({ entry: "unknown" })), { kind: "wait" });
  assert.deepEqual(watchStep(p, view({ position: null })), { kind: "wait" });
});

test("what waits is placed for what of the order's own fill is held, once it ended — never more than the position holds", () => {
  const p = plan({ targets: [{ price: 104, share: 0.5 }, { price: 110, share: 0.5 }], trailing: 1.5 });
  assert.deepEqual(watchStep(p, view({ position: 4 })), { kind: "place", coins: 1, targets: p.targets, trailing: 1.5 }, "the position is 4, the trade 1");
  assert.deepEqual(watchStep(p, view({ entry: "open", filled: { coins: 0.4, average: 100 }, held: 0.4, position: 0.4 })), { kind: "wait" }, "a part filled while the rest rests: its bracket rides, nothing yet");
  assert.equal(watchStep(p, view({ filled: { coins: 0.4, average: 100 }, held: 0.4, position: 0.4 })).coins, 0.4, "cancelled after a part: placed for the part");
  assert.equal(watchStep(p, view({ held: 0.6, position: 0.6 })).coins, 0.6, "a part closed by hand since: no more than is held");
  assert.deepEqual(watchStep({ ...p, targetsPlaced: true }, view()), { kind: "place", coins: 1, targets: null, trailing: 1.5 }, "the targets went, the trailing stop did not yet: only it");
  assert.deepEqual(watchStep({ ...p, targetsPlaced: true, trailingPlaced: true }, view()), { kind: "end", cancelDca: false }, "placed, nothing more to wait for");
});

test("the watch ends once this order's fill is no longer held — however the position stands by then", () => {
  const p = plan({ targets: [{ price: 104, share: 0.5 }, { price: 110, share: 0.5 }], trailing: 1.5, dca: true });
  /* The limit filled and its own stop closed the trade while the page was shut; a bot opened the same side since. */
  assert.deepEqual(watchStep(p, view({ held: 0, position: 2, stale: true })), { kind: "end", cancelDca: true }, "the trade closed: nothing set on the new position");
  assert.deepEqual(watchStep(p, view({ held: 0, position: 2 })), { kind: "end", cancelDca: true }, "however fresh the fill");
  /* The order only reduced a short: its fill was never a long held. */
  assert.deepEqual(watchStep(p, view({ held: 0, position: -3 })), { kind: "end", cancelDca: true });
  /* The fills do not show the order's fill yet: a moment after it, that is a read behind; a while after, nothing is set. */
  assert.deepEqual(watchStep(p, view({ held: null })), { kind: "wait" });
  assert.deepEqual(watchStep(p, view({ held: null, stale: true })), { kind: "end", cancelDca: true, unread: true });
  /* Held by the fills, the position not on its side: a read behind a moment after, the trade gone a while after. */
  assert.deepEqual(watchStep(p, view({ position: 0 })), { kind: "wait" });
  assert.deepEqual(watchStep(p, view({ position: 0, stale: true })), { kind: "end", cancelDca: true });
});

test("a partly filled entry taken off takes its bracket with it: this trade's own stop and take are put back for the part", () => {
  const p = plan({ sl: 95, tp: 110, stopSeen: true });
  const part = { filled: { coins: 0.4, average: 100 }, held: 0.4, position: 0.4 };
  assert.deepEqual(watchStep(p, view(part)), { kind: "cover", coins: 0.4, sl: 95, tp: 110 });
  assert.deepEqual(watchStep(p, view({ ...part, stop: true })), { kind: "cover", coins: 0.4, sl: null, tp: 110 });
  assert.deepEqual(watchStep(p, view({ ...part, stop: true, tpLeg: true })), { kind: "end", cancelDca: false }, "both still stand");
  assert.deepEqual(watchStep(p, view({ stop: false })), { kind: "end", cancelDca: false }, "filled whole: the bracket is the venue's, nothing to put back");
});

test("breakeven moves this trade's stop at this trade's average — never one the trade no longer has", () => {
  const p = plan({ breakeven: 1, sl: 95, stopSeen: true });
  assert.deepEqual(watchStep(p, view({ filled: { coins: 1, average: 100 }, mark: 100.5, stop: true, position: 5 })), { kind: "wait" }, "the position's entry may be anything: the trade's own is 100");
  assert.deepEqual(watchStep(p, view({ filled: { coins: 1, average: 100 }, mark: 101, stop: true, position: 5 })), { kind: "breakeven", entry: 100 });
  assert.deepEqual(watchStep(p, view({ mark: 101, stop: false })), { kind: "end", cancelDca: false }, "the stop fired or the person took it off: not put back");
  assert.deepEqual(watchStep({ ...p, stopSeen: false }, view({ mark: 101, stop: false })), { kind: "wait" }, "not listed yet: waits");
  assert.deepEqual(watchStep({ ...p, moved: true }, view({ mark: 101, stop: true })), { kind: "end", cancelDca: false });
  const short = plan({ side: "short", breakeven: 2, sl: 105, stopSeen: true });
  assert.deepEqual(watchStep(short, view({ position: -1, mark: 98, stop: true })), { kind: "breakeven", entry: 100 });
});

test("a trade with DCA orders takes them off once its entry ended with nothing, or once it closed", () => {
  const p = plan({ dca: true, sl: 93, tp: 104 });
  assert.deepEqual(watchStep(p, view({ filled: { coins: 0, average: null }, held: null, position: 0 })), { kind: "end", cancelDca: true }, "the entry cancelled: its DCA orders do not stay");
  assert.deepEqual(watchStep(p, view()), { kind: "wait" }, "filled and held: watched until it closes");
  assert.deepEqual(watchStep(p, view({ held: 0, position: 0 })), { kind: "end", cancelDca: true }, "the take-profit closed it: what is left of the DCA goes");
  assert.deepEqual(watchStep(p, view({ position: 0 })), { kind: "wait" }, "the position not read since the fill: no cancel on a read behind");
  assert.deepEqual(watchStep(p, view({ held: 0, position: -2 })), { kind: "end", cancelDca: true }, "turned the other way");
  assert.deepEqual(watchStep(p, view({ held: 0, position: 5 })), { kind: "end", cancelDca: true }, "on top of a position of the same side: its own take closed the trade, the rest of the position is not it");
});

/** A fill as the keeper hands it to the engine: when, its side, coins, the position it started from, its role. */
const f = (time, side, size, startPosition, role = "other") => ({ time, side, size, startPosition, role });

test("what of a trade is held: its order's fill and DCA orders add, its exits take, no position since holds more", () => {
  /* A long limit of 1 filled into nothing held: the trade is 1. */
  assert.equal(tradeHeld([f(10, "buy", 1, 0, "entry")], "long", 3), 1);
  /* Filled in two parts, a DCA order added 1.5: 2.5. */
  assert.equal(tradeHeld([f(10, "buy", 0.4, 0, "entry"), f(11, "buy", 0.6, 0.4, "entry"), f(20, "buy", 1.5, 1, "add")], "long", 3), 2.5);
  /* Closed by hand by half since: what the position holds now is the most of it held. */
  assert.equal(tradeHeld([f(10, "buy", 1, 0, "entry"), f(30, "sell", 0.5, 1, "other")], "long", 3), 0.5);
  /* On top of a long of 4: another order adds 2 — never this trade's. */
  assert.equal(tradeHeld([f(10, "buy", 1, 4, "entry"), f(30, "buy", 2, 5, "other")], "long", 3), 1);
  /* Fills older than the order's own are not its trade. */
  assert.equal(tradeHeld([f(1, "buy", 3, 0, "other"), f(10, "buy", 1, 3, "entry")], "long", 3), 1);
  /* Nothing of the order in the fills read: not known. */
  assert.equal(tradeHeld([f(1, "buy", 3, 0, "other")], "long", 3), null);
  assert.equal(tradeHeld([f(10, "buy", 1, null, "entry")], "long", 3), null, "a fill that does not say where the position stood");
});

test("a trade closed while the page was shut is never the position opened after it", () => {
  /* The limit filled, its own stop closed it, and a one-click long opened the same side again. */
  const closed = [f(10, "buy", 1, 0, "entry"), f(20, "sell", 1, 1, "exit"), f(30, "buy", 2, 0, "other")];
  assert.equal(tradeHeld(closed, "long", 3), 0);
  /* Closed by hand or by the Guard (not its own exit): the same. */
  assert.equal(tradeHeld([f(10, "buy", 1, 0, "entry"), f(20, "sell", 1, 1, "other"), f(30, "buy", 2, 0, "other")], "long", 3), 0);
  /* On top of a long of 5: its own take-profit closed this trade's 1 — the long of 5 left is not it. */
  assert.equal(tradeHeld([f(10, "buy", 1, 5, "entry"), f(20, "sell", 1, 6, "exit")], "long", 3), 0);
  /* A long order that only reduced a short of 3: no long of it was ever held. */
  assert.equal(tradeHeld([f(10, "buy", 1, -3, "entry")], "long", 3), 0);
  /* … and one that turned a short of 0.5 into a long holds what went past it. */
  assert.equal(tradeHeld([f(10, "buy", 1, -0.5, "entry")], "long", 3), 0.5);
  /* A short the same way. */
  assert.equal(tradeHeld([f(10, "sell", 2, 0, "entry"), f(20, "buy", 2, -2, "exit"), f(30, "sell", 1, 0, "other")], "short", 3), 0);
  /* A DCA order that filled after the trade closed does not bring it back. */
  assert.equal(tradeHeld([f(10, "buy", 1, 0, "entry"), f(20, "sell", 1, 1, "exit"), f(30, "buy", 1.5, 0, "add")], "long", 3), 0);
});

test("fills at one moment are taken in the order the position went through them, whatever order they are listed in", () => {
  /* One market order sweeping two levels, listed newest first as Hyperliquid lists them, at one millisecond. */
  assert.equal(tradeHeld([f(10, "buy", 0.3, 0.7, "entry"), f(10, "buy", 0.7, 0, "entry")], "long", 3), 1);
  /* A close by hand in the same moment as the entry's last part: the position goes 0 → 0.5 → 0 → 0.5 (another's). */
  assert.equal(tradeHeld([f(10, "buy", 0.5, 0, "entry"), f(10, "buy", 0.5, 0, "other"), f(10, "sell", 0.5, 0.5, "other")], "long", 3), 0);
});

test("a size written in the shared form becomes the ticket's amount: margin at the leverage, risk over the stop's distance", async () => {
  const { valueOfMargin, coinsForRisk } = await import("./trade-exits.ts");
  assert.equal(valueOfMargin(25, 10), 250);
  assert.equal(valueOfMargin(25, 2.7), 50, "a leverage is whole");
  assert.equal(valueOfMargin(0, 10), null);
  assert.equal(coinsForRisk(20, 100, 98, 3), 10);
  assert.equal(coinsForRisk(20, 100, 103, 2), 6.66);
  assert.equal(coinsForRisk(20, 100, 100, 2), null, "no distance, no size");
  assert.equal(coinsForRisk(20, 100, null, 2), null);
});

test("the keeper's fills read as one trade: its order, its bracket and DCA orders, its own exits — by id, then by side", async () => {
  const { tradeFillsOf } = await import("./trade-exits.ts");
  const { legCloid } = await import("./intent.ts");
  const op = "0x1234567890abcdef1234567890abcd00";
  const dcaOp = "0x22222222222222222222222222222200";
  const target = "0x33333333333333333333333333333300";
  const ids = { coin: "BTC", side: "long", oid: 7, cloid: legCloid(op, 0), dca: [dcaOp], exits: [target] };
  const fill = (time, side, size, startPosition, orderId, cloid = null, coin = "BTC") => ({ coin, time, side, size, startPosition, orderId, cloid });
  const read = tradeFillsOf(ids, [
    fill(10, "buy", 1, 0, 7),
    fill(11, "buy", 1, 1, 9, legCloid(dcaOp, 0)),
    fill(12, "sell", 1, 2, 10, legCloid(op, 2)),
    fill(13, "sell", 0.5, 1, 11, legCloid(target, 1)),
    fill(14, "buy", 3, 0.5, 12, "0x99999999999999999999999999999900"),
    fill(15, "buy", 1, 0, 13, null, "ETH"),
  ]);
  assert.deepEqual(read.map((f) => f.role), ["entry", "add", "exit", "exit", "other"]);
  /* The trade: 1 + 1 DCA − 1 stop − 0.5 target = 0.5 held, the 3 another order added never its. */
  assert.equal(tradeHeld(read, "long", 3), 0.5);
  /* Its order known by the client id alone (Hyperliquid's id not read yet). */
  assert.equal(tradeFillsOf({ ...ids, oid: null }, [fill(10, "buy", 1, 0, 7, legCloid(op, 0).toUpperCase())])[0].role, "entry");
});
