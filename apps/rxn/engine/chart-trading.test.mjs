import assert from "node:assert/strict";
import test from "node:test";

import {
  breakevenPrice,
  chartLines,
  clickOrders,
  clickPlan,
  dropAt,
  fillMarks,
  firesAt,
  ladderOrders,
  pnlAt,
  priceStep,
  resizedOrder,
  sizeForValue,
  snapPrice,
  ticksBetween,
} from "./chart-trading.ts";
import { SPEED_GATE_MS, SpeedMeter, clickToAnswerMs, median } from "./speed.ts";

const BTC = { asset: 0, coin: "BTC", szDecimals: 5 };
const ETH = { asset: 1, coin: "ETH", szDecimals: 4 };

const order = (over) => ({
  oid: 1,
  cloid: null,
  coin: "BTC",
  side: "buy",
  type: "limit",
  limitPrice: 80_000,
  triggerPrice: null,
  triggerCondition: null,
  size: 0.01,
  originalSize: 0.01,
  reduceOnly: false,
  tif: "Gtc",
  positionTpsl: false,
  time: 1,
  ...over,
});

test("price steps follow Hyperliquid's rule: five significant figures, at most 6 − szDecimals decimals", () => {
  assert.equal(priceStep(83_071, 5), 1);
  assert.equal(priceStep(2_865.6, 4), 0.1);
  assert.equal(priceStep(1.2345, 0), 0.0001);
  assert.ok(Math.abs(priceStep(0.012345, 0) - 0.000001) < 1e-12);
  assert.equal(snapPrice(83_071.6, 5), 83_072);
  assert.equal(snapPrice(2_865.64, 4), 2_865.6);
  assert.equal(ticksBetween(2_865.6, 2_866.1, 4), 5);
});

test("breakeven moves the entry by a fee each way and by the funding paid — received funding moves it back", () => {
  const rate = 0.0007;
  const long = breakevenPrice({ size: 1, entry: 100, fundingPaid: 0 }, rate);
  assert.ok(Math.abs(pnlAt({ size: 1, entry: 100 }, long, 1, rate) - 100 * rate) < 1e-9, "closing at breakeven pays back the entry fee exactly");
  assert.ok(long > 100);
  assert.ok(breakevenPrice({ size: 1, entry: 100, fundingPaid: 1 }, rate) > long, "funding paid pushes a long's breakeven up");
  assert.ok(breakevenPrice({ size: 1, entry: 100, fundingPaid: -1 }, rate) < long, "funding received pulls it down");
  const short = breakevenPrice({ size: -2, entry: 100, fundingPaid: 0 }, rate);
  assert.ok(short < 100);
  assert.ok(Math.abs(pnlAt({ size: -2, entry: 100 }, short, 2, rate) - 2 * 100 * rate) < 1e-9);
  assert.equal(breakevenPrice({ size: 0, entry: 100, fundingPaid: 0 }, rate), null);
});

test("chart lines: the position, its liquidation and breakeven, each order of the market — never another market's", () => {
  const lines = chartLines({
    coin: "BTC",
    position: { size: 0.02, entry: 82_000, pnl: 12.5, liquidation: 70_000, fundingPaid: 0.4 },
    orders: [
      order({ oid: 1, type: "limit", side: "buy", limitPrice: 80_000 }),
      order({ oid: 2, type: "takeProfitMarket", side: "sell", reduceOnly: true, triggerPrice: 86_000, limitPrice: 77_400, size: 0, positionTpsl: true }),
      order({ oid: 3, type: "stopMarket", side: "sell", reduceOnly: true, triggerPrice: 79_000, limitPrice: 71_100, size: 0.01 }),
      order({ oid: 4, type: "stopMarket", side: "buy", reduceOnly: false, triggerPrice: 84_000, limitPrice: 92_400 }),
      order({ oid: 5, type: "trailing", side: "sell", reduceOnly: true, triggerPrice: 81_000 }),
      order({ oid: 6, coin: "ETH" }),
    ],
    exitRate: 0.0007,
  });
  const byId = Object.fromEntries(lines.map((line) => [line.id, line]));
  assert.deepEqual(Object.keys(byId).sort(), ["breakeven", "liquidation", "oid:1", "oid:2", "oid:3", "oid:4", "oid:5", "position"]);
  assert.equal(byId.position.draggable, false);
  assert.equal(byId.liquidation.draggable, false);
  assert.equal(byId["oid:2"].kind, "tp");
  assert.equal(byId["oid:2"].size, 0.02, "a whole-position TP saying size 0 is the position's size");
  assert.ok(byId["oid:2"].pnl > 0);
  assert.equal(byId["oid:3"].kind, "sl");
  assert.ok(byId["oid:3"].pnl < 0);
  assert.equal(byId["oid:4"].kind, "stop", "a stop that opens is an entry stop");
  assert.equal(byId["oid:4"].pnl, null);
  assert.equal(byId["oid:5"].draggable, false, "a trailing stop follows the price itself");
  assert.equal(byId["oid:1"].cancellable, true);
});

test("the ticket's draft: its entry, TP, SL and liquidation — dashed, a drag changes only the ticket", () => {
  const lines = chartLines({ coin: "BTC", position: null, orders: [], exitRate: 0.0007, draft: { type: "limit", side: "long", price: 80_000, tp: 84_000, sl: 78_000, liquidation: 60_000, size: 0.01 } });
  assert.deepEqual(lines.map((line) => [line.id, line.kind, line.side, line.draggable]), [
    ["draft:entry", "limit", "buy", true],
    ["draft:tp", "tp", "sell", true],
    ["draft:sl", "sl", "sell", true],
    ["draft:liquidation", "liquidation", "buy", false],
  ]);
  assert.ok(lines.every((line) => line.draft));
  assert.ok(lines[1].pnl > 0 && lines[2].pnl < 0);
  assert.deepEqual(chartLines({ coin: "BTC", position: null, orders: [], exitRate: 0, draft: { type: "market", side: "long", price: null, tp: null, sl: null, liquidation: null, size: 0 } }), []);
});

test("triggers fire by Hyperliquid's rule: a stop on the move to it, a take-profit on the move back", () => {
  assert.equal(firesAt("sl", "sell", 100, 99), true);
  assert.equal(firesAt("sl", "sell", 100, 101), false);
  assert.equal(firesAt("stop", "buy", 100, 101), true);
  assert.equal(firesAt("stop", "buy", 100, 99), false);
  assert.equal(firesAt("tp", "sell", 100, 101), true);
  assert.equal(firesAt("tp", "sell", 100, 99), false);
  assert.equal(firesAt("tp", "buy", 100, 99), true);
  assert.equal(firesAt("tp", "buy", 100, 101), false);
});

test("a drop: snapped to the step; a limit through the book, a trigger that fires and a stop past liquidation refused", () => {
  const ctx = { now: 82_000, szDecimals: 5, liquidation: 70_000, positionSide: "buy" };
  assert.deepEqual(dropAt({ kind: "limit", side: "buy", draft: false }, 80_500.4, ctx), { price: 80_500, problem: null });
  assert.equal(dropAt({ kind: "limit", side: "buy", draft: false }, 82_100, ctx).problem, "CROSSES");
  assert.equal(dropAt({ kind: "limit", side: "sell", draft: false }, 81_900, ctx).problem, "CROSSES");
  assert.equal(dropAt({ kind: "tp", side: "sell", draft: false }, 81_000, ctx).problem, "FIRES");
  assert.equal(dropAt({ kind: "sl", side: "sell", draft: false }, 83_000, ctx).problem, "FIRES");
  assert.equal(dropAt({ kind: "sl", side: "sell", draft: false }, 69_000, ctx).problem, "PAST_LIQUIDATION");
  assert.equal(dropAt({ kind: "sl", side: "sell", draft: false }, 75_000, ctx).problem, null);
  assert.equal(dropAt({ kind: "limit", side: "buy", draft: false }, 80_000, { ...ctx, now: null }).problem, "NO_PRICE");
});

test("a TP resized to a share of the position keeps its trigger and cloid-free shape", () => {
  const tp = order({ oid: 9, type: "takeProfitMarket", side: "sell", reduceOnly: true, triggerPrice: 86_000, limitPrice: 77_400, size: 0.02 });
  const half = resizedOrder(tp, BTC, 0.02, 0.5);
  assert.equal(half.size, "0.01");
  assert.equal(half.kind.trigger.triggerPx, "86000");
  assert.equal(half.reduceOnly, true);
  assert.equal(resizedOrder(tp, BTC, 0.02, 0), null);
  assert.equal(resizedOrder(order({}), BTC, 0.02, 0.5), null, "a limit has no share of a position");
});

test("«Auto»: left above sells with a limit, below buys; right places the stop the other way", () => {
  const base = { mode: "auto", alt: false, shift: false, now: 82_000, szDecimals: 5, position: null };
  assert.deepEqual(clickPlan({ ...base, button: "left", price: 83_000 }), { kind: "limit", side: "sell", price: 83_000 });
  assert.deepEqual(clickPlan({ ...base, button: "left", price: 81_000 }), { kind: "limit", side: "buy", price: 81_000 });
  assert.deepEqual(clickPlan({ ...base, button: "right", price: 83_000 }), { kind: "stop", side: "buy", price: 83_000 });
  assert.deepEqual(clickPlan({ ...base, button: "right", price: 81_000 }), { kind: "stop", side: "sell", price: 81_000 });
});

test("«Left buys / right sells»: the side by the button, the type by where the click is", () => {
  const base = { mode: "buySell", alt: false, shift: false, now: 82_000, szDecimals: 5, position: null };
  assert.equal(clickPlan({ ...base, button: "left", price: 81_000 }).kind, "limit");
  assert.equal(clickPlan({ ...base, button: "left", price: 83_000 }).kind, "stop");
  assert.equal(clickPlan({ ...base, button: "right", price: 83_000 }).kind, "limit");
  assert.equal(clickPlan({ ...base, button: "right", price: 81_000 }).kind, "stop");
  assert.equal(clickPlan({ ...base, button: "right", price: 81_000 }).side, "sell");
});

test("Alt + click — a take-profit, Shift + click — a stop-loss, only on the right side of the price and the liquidation", () => {
  const base = { mode: "auto", button: "left", now: 82_000, szDecimals: 5, position: { size: 0.02, liquidation: 70_000 } };
  assert.deepEqual(clickPlan({ ...base, alt: true, shift: false, price: 86_000 }), { kind: "tp", side: "sell", price: 86_000 });
  assert.deepEqual(clickPlan({ ...base, alt: true, shift: false, price: 80_000 }), { kind: "refuse", problem: "TP_SIDE" });
  assert.deepEqual(clickPlan({ ...base, alt: false, shift: true, price: 79_000 }), { kind: "sl", side: "sell", price: 79_000 });
  assert.deepEqual(clickPlan({ ...base, alt: false, shift: true, price: 69_000 }), { kind: "refuse", problem: "PAST_LIQUIDATION" });
  assert.deepEqual(clickPlan({ ...base, alt: false, shift: true, price: 83_000 }), { kind: "refuse", problem: "SL_SIDE" });
  assert.deepEqual(clickPlan({ ...base, position: null, alt: true, shift: false, price: 86_000 }), { kind: "refuse", problem: "NO_POSITION" });
  const short = { ...base, position: { size: -1, liquidation: 90_000 } };
  assert.deepEqual(clickPlan({ ...short, alt: true, shift: false, price: 80_000 }), { kind: "tp", side: "buy", price: 80_000 });
  assert.deepEqual(clickPlan({ ...short, alt: false, shift: true, price: 85_000 }), { kind: "sl", side: "buy", price: 85_000 });
});

test("a click's orders: a resting limit, a stop at the market, a TP on the whole position or a share of it", () => {
  const limit = clickOrders({ kind: "limit", side: "buy", price: 81_000 }, BTC, "0.001");
  assert.deepEqual(limit.orders[0].kind, { limit: { tif: "Gtc" } });
  assert.equal(limit.grouping, "na");
  const stop = clickOrders({ kind: "stop", side: "buy", price: 83_000 }, BTC, "0.001");
  assert.deepEqual(stop.orders[0].kind, { trigger: { isMarket: true, triggerPx: "83000", tpsl: "sl" } });
  assert.equal(stop.orders[0].price, "91300", "a triggered market order has Hyperliquid's 10 % room");
  const whole = clickOrders({ kind: "tp", side: "sell", price: 86_000 }, BTC, "0", { size: 0.02 });
  assert.equal(whole.grouping, "positionTpsl");
  assert.equal(whole.orders[0].size, "0.02");
  assert.equal(whole.orders[0].reduceOnly, true);
  const half = clickOrders({ kind: "sl", side: "sell", price: 79_000 }, BTC, "0", { size: 0.02 }, 0.5);
  assert.equal(half.grouping, "na");
  assert.equal(half.orders[0].size, "0.01");
  assert.equal(half.orders[0].kind.trigger.tpsl, "sl");
});

test("a value in dollars is coins cut to the lot, and nothing under Hyperliquid's $10", () => {
  assert.equal(sizeForValue(100, 82_000, 5), "0.00121");
  assert.equal(sizeForValue(9, 82_000, 5), null);
  assert.equal(sizeForValue(50, 2_000, 4), "0.025");
});

test("a ladder: rungs from the near end to the far, below the price buys, across it refused, each over $10", () => {
  const equal = ladderOrders({ from: 80_000, to: 81_000, count: 5, usd: 500, shape: "equal", now: 82_000 }, BTC);
  assert.equal(equal.problem, null);
  assert.equal(equal.side, "buy");
  assert.deepEqual(equal.orders.map((o) => o.price), ["81000", "80750", "80500", "80250", "80000"]);
  assert.ok(equal.orders.every((o) => o.isBuy && !o.reduceOnly && o.kind.limit.tif === "Gtc"));
  const growing = ladderOrders({ from: 83_000, to: 84_000, count: 3, usd: 600, shape: "growing", now: 82_000 }, BTC);
  assert.equal(growing.side, "sell");
  const sizes = growing.orders.map((o) => Number(o.size) * Number(o.price));
  assert.ok(sizes[0] < sizes[1] && sizes[1] < sizes[2], "growing away from the price");
  assert.equal(ladderOrders({ from: 81_000, to: 83_000, count: 3, usd: 600, shape: "equal", now: 82_000 }, BTC).problem, "CROSSES");
  assert.equal(ladderOrders({ from: 80_000, to: 81_000, count: 5, usd: 40, shape: "equal", now: 82_000 }, BTC).problem, "MINIMUM");
  assert.equal(ladderOrders({ from: 80_000, to: 81_000, count: 11, usd: 5_000, shape: "equal", now: 82_000 }, BTC).problem, "COUNT");
  assert.equal(ladderOrders({ from: 2_000, to: 2_000.2, count: 5, usd: 500, shape: "equal", now: 3_000 }, ETH).problem, "COUNT", "two rungs on one step");
});

test("fills as arrows: one per candle and side, the average price and both fees", () => {
  const fill = (time, side, price, size, fee = 0.1, builderFee = 0.02, coin = "BTC") => ({ coin, time, price, size, side, direction: "", fee, builderFee, closedPnl: 0, hash: "", orderId: 1, tradeId: time });
  const marks = fillMarks([fill(61_000, "buy", 100, 1), fill(119_000, "buy", 110, 1), fill(65_000, "sell", 105, 2), fill(130_000, "buy", 120, 1), fill(61_000, "buy", 1, 1, 0, 0, "ETH")], "BTC", 60);
  assert.deepEqual(marks.map((m) => [m.time, m.side, m.price, m.size, m.count]), [
    [60, "buy", 105, 2, 2],
    [60, "sell", 105, 2, 1],
    [120, "buy", 120, 1, 1],
  ]);
  assert.ok(Math.abs(marks[0].fee - 0.24) < 1e-9);
});

test("speed: the median of the last 20 answers, from the click — only what Hyperliquid answered", () => {
  const meter = new SpeedMeter(3);
  const at = (ms, settledBy = "answer", state = "confirmed") => ({ createdAt: 1_000, answeredAt: 1_000 + ms, settledBy, state });
  assert.equal(meter.record(at(200)), true);
  assert.equal(meter.record(at(9_000, "status")), false, "a silence the engine asked about is not the venue's speed");
  assert.equal(meter.record(at(90, "answer", "rejected")), false, "a refusal comes back before a block");
  meter.record(at(300));
  meter.record(at(250));
  meter.record(at(260));
  assert.equal(meter.count, 3);
  assert.equal(meter.median, 260);
  assert.equal(clickToAnswerMs({ createdAt: 5, answeredAt: null, settledBy: "answer", state: "confirmed" }), null);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(SPEED_GATE_MS, 500);
});

test("a trigger already past the mark is refused, by a drop, a click and the check before signing", async () => {
  const { planHolds } = await import("./chart-trading.ts");
  /* A long, the book's middle 100, the mark 99.5: a stop-loss at 99.8 would fire on the mark at once. */
  const ctx = { now: 100, mark: 99.5, szDecimals: 0, liquidation: 80, positionSide: "buy" };
  assert.equal(dropAt({ kind: "sl", side: "sell", draft: false }, 99.8, ctx).problem, "FIRES");
  assert.equal(dropAt({ kind: "sl", side: "sell", draft: false }, 99.4, ctx).problem, null);
  const base = { mode: "auto", button: "left", alt: false, shift: true, price: 99.8, now: 100, mark: 99.5, szDecimals: 0, position: { size: 1, liquidation: 80 } };
  assert.deepEqual(clickPlan(base), { kind: "refuse", problem: "SL_SIDE" });
  assert.equal(planHolds({ kind: "limit", side: "buy", price: 99 }, 100), true);
  assert.equal(planHolds({ kind: "limit", side: "buy", price: 99 }, 98.9), false, "the price fell through the limit since the hint");
  assert.equal(planHolds({ kind: "stop", side: "buy", price: 101 }, 100, 101.2), false, "the mark is already past the stop");
  assert.equal(planHolds({ kind: "tp", side: "sell", price: 110 }, 100, 100.1), true);
});

test("a click on the price itself places nothing; a share under one lot is no order", () => {
  const base = { mode: "auto", alt: false, shift: false, now: 82_000, szDecimals: 5, position: null };
  assert.deepEqual(clickPlan({ ...base, button: "right", price: 82_000 }), { kind: "refuse", problem: "AT_PRICE" });
  assert.deepEqual(clickPlan({ ...base, button: "left", price: 82_000 }), { kind: "refuse", problem: "AT_PRICE" });
  assert.equal(clickOrders({ kind: "tp", side: "sell", price: 90_000 }, BTC, "0", { size: 0.00001 }, 0.25).orders.length, 0);
});
