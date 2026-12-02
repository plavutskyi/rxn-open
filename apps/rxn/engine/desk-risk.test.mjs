import assert from "node:assert/strict";
import test from "node:test";

import { DESK_RISK_OFF, DESK_SENT_MS, deskAction, deskActionCheck, deskAskOf, deskDay, deskOpenResult, liveSpotDay, priceAtStart, spotDayResult, deskOrder, deskOrderId, deskOrderOf, deskResting, deskRestingIds, restingBeyond, deskRiskCheck, deskRiskOf, deskRiskSet, deskRiskState, deskRoom, deskTrades, mergeSpotFills, openResult, parseSpotFills, perpDayFills, positionAfter, spotDayFills, twapAhead } from "./desk-risk.ts";

const DAY = 86_400_000;
/* Noon UTC on a day, a device at UTC: the day began at midnight and ends at the next. */
const NOON = Date.UTC(2026, 10, 22, 12, 0, 0);
const MIDNIGHT = Date.UTC(2026, 10, 22, 0, 0, 0);

const fill = (time, order, result, trade = true) => ({ time, order, result, trade });

test("limits as a device kept them: each positive in its range, or none", () => {
  assert.deepEqual(deskRiskOf(null), DESK_RISK_OFF);
  assert.deepEqual(deskRiskOf({ dayLossUsd: 250, tradesPerDay: 30, maxPositionUsd: 5_000 }), { dayLossUsd: 250, tradesPerDay: 30, maxPositionUsd: 5_000 });
  /* Broken, zero or negative — no limit; past an end — that end, never none. */
  assert.deepEqual(deskRiskOf({ dayLossUsd: "250", tradesPerDay: 0, maxPositionUsd: -1 }), DESK_RISK_OFF);
  assert.deepEqual(deskRiskOf({ dayLossUsd: 0.2, tradesPerDay: 12.6, maxPositionUsd: 3 }), { dayLossUsd: 1, tradesPerDay: 13, maxPositionUsd: 10 });
  assert.deepEqual(deskRiskOf({ dayLossUsd: 1e12, tradesPerDay: 1e9 }), { dayLossUsd: 100_000_000, tradesPerDay: 10_000, maxPositionUsd: null });
  assert.equal(deskRiskSet(DESK_RISK_OFF), false);
  assert.equal(deskRiskSet({ ...DESK_RISK_OFF, tradesPerDay: 5 }), true);
});

test("the day: closed results less fees since midnight, the open result on top, one trade an order", () => {
  const fills = [
    fill(MIDNIGHT - 1, 1, -500), // yesterday: not today's
    fill(MIDNIGHT + 1_000, 7, -40),
    fill(MIDNIGHT + 2_000, 7, -2), // the same order, a second fill: one trade
    fill(MIDNIGHT + 3_000, "a1", 15),
    fill(MIDNIGHT + 4_000, null, -1), // no order of its own: a trade of its own
    fill(MIDNIGHT + 5_000, null, -3, false), // funding: in the result, never a trade
  ];
  const day = deskDay(fills, MIDNIGHT, -20);
  assert.equal(day.closed, -31);
  assert.equal(day.open, -20);
  assert.equal(day.result, -51);
  assert.equal(day.trades, 3);
  assert.deepEqual(deskDay([], MIDNIGHT, Number.NaN), { closed: 0, open: 0, result: 0, trades: 0 });
});

test("the day's loss reached: the desk opens nothing until the next local midnight", () => {
  const limits = { ...DESK_RISK_OFF, dayLossUsd: 100 };
  const under = deskRiskState(limits, { closed: -60, open: -39, result: -99, trades: 4 }, NOON, 0);
  assert.equal(under.block, null);
  assert.equal(under.lossLeft, 1);
  assert.equal(under.resetsAt, MIDNIGHT + DAY);
  const at = deskRiskState(limits, { closed: -60, open: -40, result: -100, trades: 4 }, NOON, 0);
  assert.equal(at.block, "DAY_LOSS");
  assert.equal(at.lossLeft, 0);
  /* Kyiv in winter (UTC+2, offset −120): the day ends at 22:00 UTC. */
  assert.equal(deskRiskState(limits, at.day, NOON, -120).resetsAt, Date.UTC(2026, 10, 22, 22, 0, 0));
});

test("trades a day: the order that reaches the limit goes, the next does not", () => {
  const limits = { ...DESK_RISK_OFF, tradesPerDay: 3 };
  assert.equal(deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 2 }, NOON, 0).block, null);
  assert.equal(deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 2 }, NOON, 0).tradesLeft, 1);
  const done = deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 3 }, NOON, 0);
  assert.equal(done.block, "TRADES");
  assert.equal(done.tradesLeft, 0);
});

test("not read is not zero: a day's limit with the day unread opens nothing; the size limit alone needs no day", () => {
  assert.equal(deskRiskState({ ...DESK_RISK_OFF, dayLossUsd: 50 }, null, NOON, 0).block, "UNREAD");
  assert.equal(deskRiskState({ ...DESK_RISK_OFF, tradesPerDay: 5 }, null, NOON, 0).block, "UNREAD");
  assert.equal(deskRiskState({ ...DESK_RISK_OFF, maxPositionUsd: 1_000 }, null, NOON, 0).block, null);
  assert.equal(deskRiskState(DESK_RISK_OFF, null, NOON, 0).block, null);
});

test("only the way out at a limit: a reduce-only order goes, an order that opens does not", () => {
  const limits = { ...DESK_RISK_OFF, dayLossUsd: 100 };
  const hit = deskRiskState(limits, { closed: -100, open: 0, result: -100, trades: 1 }, NOON, 0);
  const close = { side: "sell", size: 1, price: 100, reduceOnly: true, position: 1, resting: 0 };
  assert.equal(deskRiskCheck(limits, hit, close), null);
  /* Reverse opens the other side: not a way out. */
  assert.equal(deskRiskCheck(limits, hit, { ...close, size: 2, reduceOnly: false }), "DAY_LOSS");
  assert.equal(deskRiskCheck(limits, hit, { side: "buy", size: 0.1, price: 100, reduceOnly: false, position: 0, resting: 0 }), "DAY_LOSS");
  const unread = deskRiskState({ ...DESK_RISK_OFF, tradesPerDay: 2 }, null, NOON, 0);
  assert.equal(deskRiskCheck({ ...DESK_RISK_OFF, tradesPerDay: 2 }, unread, { ...close, reduceOnly: false }), "UNREAD");
  assert.equal(deskRiskCheck({ ...DESK_RISK_OFF, tradesPerDay: 2 }, unread, close), null);
});

test("the largest position counts the resting orders of the same side as filled", () => {
  const limits = { ...DESK_RISK_OFF, maxPositionUsd: 5_000 };
  const state = deskRiskState(limits, null, NOON, 0);
  const buy = (size, position = 0, resting = 0) => ({ side: "buy", size, price: 1_000, reduceOnly: false, position, resting });
  assert.equal(deskRiskCheck(limits, state, buy(5)), null, "exactly the limit");
  assert.equal(deskRiskCheck(limits, state, buy(5.01)), "MAX_SIZE");
  assert.equal(deskRiskCheck(limits, state, buy(1, 2, 2)), null, "2 held + 2 resting + 1 = $5,000");
  assert.equal(deskRiskCheck(limits, state, buy(1, 2, 3)), "MAX_SIZE", "ten limits of $1,000 under $5,000: the sixth does not go");
  assert.equal(positionAfter(buy(1, 2, 3)), 6);
});

test("an order that brings the position down, or turns it over to no more, goes; one that turns it over past the limit does not", () => {
  const limits = { ...DESK_RISK_OFF, maxPositionUsd: 5_000 };
  const state = deskRiskState(limits, null, NOON, 0);
  const sell = (size, position) => ({ side: "sell", size, price: 1_000, reduceOnly: false, position, resting: 0 });
  /* Long 8 (over a limit set later): selling 3 brings it to 5 — down, so it goes. */
  assert.equal(deskRiskCheck(limits, state, sell(3, 8)), null);
  /* Long 4 reversed: sell 8 leaves short 4 — no more than it was. */
  assert.equal(deskRiskCheck(limits, state, sell(8, 4)), null);
  /* Long 4, sell 10: short 6 — larger than it was, and over. */
  assert.equal(deskRiskCheck(limits, state, sell(10, 4)), "MAX_SIZE");
});

test("the room an order has before the largest position stops it", () => {
  const limits = { ...DESK_RISK_OFF, maxPositionUsd: 5_000 };
  assert.equal(deskRoom(DESK_RISK_OFF, { side: "buy", price: 1_000, position: 0, resting: 0 }), null);
  assert.equal(deskRoom(limits, { side: "buy", price: 1_000, position: 1, resting: 1 }), 3);
  assert.equal(deskRoom(limits, { side: "buy", price: 1_000, position: -2, resting: 0 }), 7);
  assert.equal(deskRoom(limits, { side: "sell", price: 1_000, position: 6, resting: 0 }), 11);
  assert.equal(deskRoom(limits, { side: "buy", price: 1_000, position: 6, resting: 0 }), 0);
});

/* ------------------------------------------------------------------ every order that may still be a trade -- */

const NONE = { orders: [], stops: [], position: null };

test("trades a day counts every order that may still fill: nine of ten done, five post-only clicks — one goes, four do not", () => {
  const limits = { ...DESK_RISK_OFF, tradesPerDay: 10 };
  const filled = 9;
  let resting = 0;
  const sent = [];
  let went = 0;
  for (let i = 0; i < 5; i += 1) {
    const now = NOON + i * 200;
    const state = deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: deskTrades(filled, resting, sent, now) }, now, 0);
    if (deskRiskCheck(limits, state, { side: "buy", size: 0.01, price: 100_000, reduceOnly: false, position: 0, resting: 0 }) !== null) continue;
    /* It goes: on its way from now, counted with what the desk counted then. */
    sent.push({ at: now, base: deskTrades(filled, resting, sent, now) });
    went += 1;
  }
  assert.equal(went, 1, "the old rule counted filled orders only: all five went, and fourteen filled");
  /* The account shows it resting: counted there, once. */
  resting = 1;
  assert.equal(deskTrades(filled, resting, sent, NOON + 1_000), 10);
  /* It filled: a trade of the day, still once. */
  assert.equal(deskTrades(10, 0, sent, NOON + 2_000), 10);
  /* The venue refused it: counted no longer than the window. */
  assert.equal(deskTrades(9, 0, sent, NOON + DESK_SENT_MS + 1), 9);
});

test("the orders that may still be trades: every resting limit and trigger that opens, never a take-profit or a stop-loss", () => {
  const btc = { orders: [{ side: "buy", size: 1 }, { side: "sell", size: 2 }], stops: [{ side: "sell", size: 1, reduceOnly: true }, { side: "buy", size: 1, reduceOnly: false }], position: { size: 1 } };
  const eth = { orders: [{ side: "buy", size: 3 }], stops: [{ side: "buy", size: 3, reduceOnly: true }], position: null };
  assert.equal(deskResting([btc, eth, NONE]), 4, "three limits and the stop that opens; the stop-losses are the way out");
  assert.equal(deskResting([]), 0);
  /* A market order on its way to the other side, then its fill read: once. */
  assert.equal(deskTrades(3, 4, [{ at: NOON, base: 7 }], NOON + 500), 8);
  assert.equal(deskTrades(4, 4, [{ at: NOON, base: 7 }], NOON + 3_000), 8);
});

test("a plan weighed on its market: its price, a spot sale only reduces, the resting orders of its side — limits and triggers that open", () => {
  const holding = { orders: [{ side: "buy", size: 0.5 }, { side: "sell", size: 9 }], stops: [{ side: "buy", size: 0.25, reduceOnly: false }, { side: "buy", size: 4, reduceOnly: true }], position: { size: 1.5 } };
  assert.deepEqual(deskAskOf({ kind: "limit", side: "buy", price: "100.5", size: "2", usd: 201 }), { side: "buy", size: 2, price: 100.5, reduceOnly: false });
  assert.deepEqual(deskAskOf({ kind: "market", side: "sell", price: 99, size: "1", usd: 99, reduceOnly: true }), { side: "sell", size: 1, price: 99, reduceOnly: true });
  assert.deepEqual(deskAskOf({ kind: "stop", side: "buy", trigger: "110", size: "1", usd: 110, reduceOnly: false }), { side: "buy", size: 1, price: 110, reduceOnly: false });
  assert.deepEqual(deskOrderOf({ kind: "limit", side: "buy", price: "100", size: "2", usd: 200 }, "perp", holding), { side: "buy", size: 2, price: 100, reduceOnly: false, position: 1.5, resting: 0.75 });
  assert.equal(deskOrderOf({ kind: "limit", side: "sell", price: "100", size: "2", usd: 200 }, "spot", holding).reduceOnly, true, "spot has no shorts");
  assert.equal(deskOrderOf({ kind: "limit", side: "sell", price: "100", size: "2", usd: 200 }, "perp", holding).reduceOnly, false);
  assert.deepEqual(deskOrder({ side: "sell", size: 1, price: 100, reduceOnly: false }, "perp", NONE), { side: "sell", size: 1, price: 100, reduceOnly: false, position: 0, resting: 0 });
});

test("the live day: a perpetual's fill closes less both fees; the open result sums what is known", () => {
  assert.deepEqual(perpDayFills([{ coin: "BTC", time: NOON, orderId: 7, closedPnl: 12, fee: 0.4, builderFee: 0.1 }]), [{ time: NOON, order: "perp:BTC#7", result: 11.5, trade: true, closes: true }]);
  assert.equal(perpDayFills([{ coin: "BTC", time: NOON, orderId: 8, closedPnl: 0, fee: 0.4, builderFee: 0.1 }])[0].closes, false, "an opening fill is its fee alone: not a closed trade");
  assert.equal(openResult([3, -5, null, undefined, Number.NaN]), -2);
  /* Perps unrealised, and spot's day on top. */
  assert.equal(deskOpenResult([4, -1], 10), 13);
  assert.equal(deskOpenResult([null, undefined, 2], Number.NaN), 2, "a result not known counts as none");
});

/* ------------------------------------------------------------------ spot's day, from its start -- */

const coin = (start, coins, bid, more = {}) => ({ coin: "@107", coins, bid, start, ...more });

test("spot counts from the day's start: a bag up $2 000 since it was bought does not hide today's loss of $500", () => {
  const limits = { ...DESK_RISK_OFF, dayLossUsd: 500 };
  /* Ten HYPE bought long ago at $10 ($100 in all); $250 at midnight, $200 now. */
  const spot = spotDayResult([coin(250, 10, 200)], []);
  assert.deepEqual(spot, { result: -500, unread: [] });
  assert.equal(deskRiskState(limits, deskDay([], MIDNIGHT, deskOpenResult([0], spot.result)), NOON, 0).block, "DAY_LOSS");
  /* The old sum, from what the coins cost: +$1 900 open — the day's limit of $500 reached only after $2 400 more. */
  const fromCost = 10 * 200 - 100;
  assert.equal(deskRiskState(limits, deskDay([], MIDNIGHT, fromCost), NOON, 0).block, null, "the old rule: the bag's old gain hid today's loss");
});

test("a coin given for nothing (its cost zero) counts from the day's start too", () => {
  /* An airdrop worth $3 000 at midnight, $2 400 now: −$600 today, whatever it cost. */
  assert.deepEqual(spotDayResult([coin(300, 10, 240)], []), { result: -600, unread: [] });
});

test("a bag down $600 since long ago does not stop the desk every day: flat today is flat", () => {
  const limits = { ...DESK_RISK_OFF, dayLossUsd: 500 };
  /* Bought at $100, $40 since yesterday and now. */
  const spot = spotDayResult([coin(40, 10, 40)], []);
  assert.equal(spot.result, 0);
  assert.equal(deskRiskState(limits, deskDay([], MIDNIGHT, deskOpenResult([], spot.result)), NOON, 0).block, null);
  /* The old sum, from what the coins cost: −$600 — the desk stopped at the start of every day. */
  assert.equal(deskRiskState(limits, deskDay([], MIDNIGHT, 10 * 40 - 1_000), NOON, 0).block, "DAY_LOSS", "the old rule");
});

test("today's buys at what they cost, sales at what they fetched, the coins held at the start at their price then", () => {
  /* Held 3 at midnight at $100; bought 2 at $105 (fee $0.2), sold 1 at $110 (fee $0.1); 4 held now, bid $90. */
  const trades = [
    { coin: "@107", side: "buy", size: 2, price: 105, fee: 0.2 },
    { coin: "@107", side: "sell", size: 1, price: 110, fee: 0.1 },
  ];
  const { result, unread } = spotDayResult([coin(100, 4, 90)], trades);
  assert.deepEqual(unread, []);
  /* 4 × 90 − 3 × 100 − 210 + 110 − 0.3 */
  assert.ok(Math.abs(result - -40.3) < 1e-9, String(result));
  /* Sold out today: held at the start, none now — the start still counts. */
  assert.ok(Math.abs(spotDayResult([{ coin: "@107", coins: 0, bid: null, start: 100 }], [{ coin: "@107", side: "sell", size: 2, price: 95, fee: 0 }]).result - -10) < 1e-9);
  /* No book shows a bid: the pair's price now stands for it. */
  assert.equal(spotDayResult([coin(100, 1, null, { price: 80 })], []).result, -20);
});

test("not read is not zero: a coin held at midnight whose price then is not known, or held now with no price read", () => {
  assert.deepEqual(spotDayResult([coin(null, 10, 50)], []).unread, ["@107"]);
  assert.deepEqual(spotDayResult([coin(100, 10, null, { stale: true })], []).unread, ["@107"]);
  /* Bought today only: no start needed. */
  assert.deepEqual(spotDayResult([coin(null, 2, 50)], [{ coin: "@107", side: "buy", size: 2, price: 55, fee: 0 }]), { result: -10, unread: [] });
});

test("a pair's price at the day's start: the candle that opens then, else the close of the last before it", () => {
  const candles = [
    { t: MIDNIGHT - 30 * 60_000, o: 10, c: 11 },
    { t: MIDNIGHT - 15 * 60_000, o: 11, c: 12 },
    { t: MIDNIGHT, o: 12.5, c: 13 },
  ];
  assert.equal(priceAtStart(candles, MIDNIGHT), 12.5);
  assert.equal(priceAtStart(candles.slice(0, 2), MIDNIGHT), 12, "no trade at midnight: the last price before it");
  assert.equal(priceAtStart([{ t: MIDNIGHT + 60_000, o: 9, c: 9 }], MIDNIGHT), null, "only after it");
  assert.equal(priceAtStart([], MIDNIGHT), null);
});

/* ------------------------------------------------------------------ an action of many orders -- */

test("an action is every order it places: a scale of twenty rungs under a limit of ten trades is refused whole", () => {
  const limits = { ...DESK_RISK_OFF, tradesPerDay: 10 };
  const state = deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 0 }, NOON, 0);
  const rungs = Array.from({ length: 20 }, (_, i) => ({ market: "perp:BTC", kind: "perp", side: "buy", size: 0.001, price: 100_000 - i * 10, reduceOnly: false }));
  const scale = deskAction(rungs, () => NONE);
  assert.equal(scale.trades, 20);
  assert.equal(deskActionCheck(limits, state, scale), "TRADES", "the old gate weighed the scale as one order: it went, and twenty could fill");
  /* Ten rungs at none of ten: they go; at one of ten, not. */
  assert.equal(deskActionCheck(limits, state, deskAction(rungs.slice(0, 10), () => NONE)), null);
  const one = deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 1 }, NOON, 0);
  assert.equal(deskActionCheck(limits, one, deskAction(rungs.slice(0, 10), () => NONE)), "TRADES");
  /* One order: the rule as before — the order that reaches the limit goes, the next does not. */
  const nine = deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 9 }, NOON, 0);
  assert.equal(deskActionCheck(limits, nine, deskAction(rungs.slice(0, 1), () => NONE)), null);
  const ten = deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 10 }, NOON, 0);
  assert.equal(deskActionCheck(limits, ten, deskAction(rungs.slice(0, 1), () => NONE)), "TRADES");
  /* An action not weighed by its orders (an outcome's share) is one trade. */
  assert.equal(deskActionCheck(limits, ten, { orders: [], trades: 0 }), "TRADES");
  assert.equal(deskActionCheck(limits, nine, { orders: [], trades: 0 }), null);
});

test("a TWAP is each of its slices: five minutes are ten trades, refused whole at five of ten", () => {
  const limits = { ...DESK_RISK_OFF, tradesPerDay: 10 };
  const twap = deskAction([{ market: "perp:ETH", kind: "perp", side: "sell", size: 1, price: 3_000, reduceOnly: false, count: 10 }], () => NONE);
  assert.equal(twap.trades, 10);
  assert.equal(deskActionCheck(limits, deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 0 }, NOON, 0), twap), null);
  assert.equal(deskActionCheck(limits, deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 5 }, NOON, 0), twap), "TRADES");
  /* A TWAP that only reduces is the way out: no trade, always goes. */
  const out = deskAction([{ market: "perp:ETH", kind: "perp", side: "sell", size: 1, price: 3_000, reduceOnly: true, count: 10 }], () => NONE);
  assert.deepEqual(out, { orders: [], trades: 0 });
});

test("a TWAP that runs counts the slices it has still to send", () => {
  const start = NOON;
  const twap = { startedAt: start, minutes: 5, reduceOnly: false, running: true, live: true };
  assert.equal(twapAhead([twap], start), 10);
  /* Two slices sent, the second a moment ago: only the first is surely among the fills read. */
  assert.equal(twapAhead([twap], start + 30_500), 9);
  assert.equal(twapAhead([twap], start + 5 * 60_000), 0);
  assert.equal(twapAhead([{ ...twap, running: false }], start + 60_000), 10, "waiting for its trigger: every slice ahead");
  assert.equal(twapAhead([{ ...twap, live: false }], start), 0, "ended");
  assert.equal(twapAhead([{ ...twap, reduceOnly: true }], start), 0, "the way out");
});

test("a grid's batch weighs each side of the market together, and each order that opens is a trade", () => {
  const limits = { ...DESK_RISK_OFF, maxPositionUsd: 1_000, tradesPerDay: 100 };
  const state = deskRiskState(limits, { closed: 0, open: 0, result: 0, trades: 0 }, NOON, 0);
  /* Four buys of 0.3 at $1 000 and below: 1.2 coins at the highest price, $1 200 — over the $1 000. */
  const buys = [1_000, 990, 980, 970].map((price) => ({ market: "perp:SOL", kind: "perp", side: "buy", size: 0.3, price, reduceOnly: false }));
  const sells = [1_010, 1_020].map((price) => ({ market: "perp:SOL", kind: "perp", side: "sell", size: 0.3, price, reduceOnly: false }));
  const batch = deskAction([...buys, ...sells, { market: "perp:SOL", kind: "perp", side: "sell", size: 0.3, price: 1_030, reduceOnly: true }], () => NONE);
  assert.equal(batch.trades, 6);
  assert.equal(batch.orders.length, 2);
  assert.deepEqual(batch.orders.find((o) => o.side === "buy"), { side: "buy", size: 1.2, price: 1_000, reduceOnly: false, position: 0, resting: 0 });
  assert.equal(deskActionCheck(limits, state, batch), "MAX_SIZE", "each buy alone is $300; the four together are $1 200");
  assert.equal(deskActionCheck(limits, state, deskAction([...buys.slice(0, 3), ...sells], () => NONE)), null);
  /* A spot sale only reduces: no trade. */
  assert.equal(deskAction([{ market: "spot:@107", kind: "spot", side: "sell", size: 1, price: 40, reduceOnly: false }], () => NONE).trades, 0);
});

test("an action on its way counts each of its orders until the account shows them", () => {
  assert.equal(deskTrades(0, 0, [{ at: NOON, base: 0, n: 20 }], NOON + 100), 20);
  /* The account shows the twenty resting: counted there, once. */
  assert.equal(deskTrades(0, 20, [{ at: NOON, base: 0, n: 20 }], NOON + 1_000), 20);
  assert.equal(deskTrades(0, 0, [{ at: NOON, base: 3 }], NOON + 100), 4, "one when not said");
  assert.equal(deskTrades(0, 0, [{ at: NOON, base: 0, n: 20 }], NOON + DESK_SENT_MS + 1), 0);
});

const SPOT_ROWS = [
  { coin: "@107", px: "40.0", sz: "1.0", side: "B", time: MIDNIGHT + 1_000, closedPnl: "0.0", fee: "0.0004", feeToken: "HYPE", oid: 11, tid: 1 },
  { coin: "@107", px: "42.0", sz: "1.0", side: "A", time: MIDNIGHT + 2_000, closedPnl: "2.0", fee: "0.03", feeToken: "USDC", oid: 12, tid: 2 },
  { coin: "PURR/USDC", px: "0.2", sz: "100", side: "A", time: MIDNIGHT + 3_000, closedPnl: "-1.0", fee: "0.01", feeToken: "USDC", oid: 13, tid: 3 },
  { coin: "BTC", px: "97000", sz: "0.01", side: "B", time: MIDNIGHT + 4_000, closedPnl: "0", fee: "0.3", feeToken: "USDC", oid: 14, tid: 4 },
  { coin: "xyz:TSLA", px: "300", sz: "1", side: "B", time: MIDNIGHT + 5_000, closedPnl: "0", fee: "0.1", feeToken: "USDC", oid: 15, tid: 5 },
  { coin: "#1230", px: "0.5", sz: "10", side: "B", time: MIDNIGHT + 6_000, closedPnl: "0", fee: "0", feeToken: "USDH", oid: 16, tid: 6 },
];
const PAIRS = { "@107": { base: "HYPE", quote: "USDC" }, "PURR/USDC": { base: "PURR", quote: "USDC" }, "@200": { base: "FOO", quote: "HYPE" } };

test("spot's fills: the pairs alone of a fills answer — never a perpetual, a HIP-3 market or an outcome", () => {
  const fills = parseSpotFills(SPOT_ROWS);
  assert.deepEqual(fills.map((f) => f.coin), ["@107", "@107", "PURR/USDC"]);
  assert.deepEqual(fills[0], { coin: "@107", time: MIDNIGHT + 1_000, price: 40, size: 1, side: "buy", closedPnl: 0, fee: 0.0004, feeToken: "HYPE", orderId: 11, tradeId: 1 });
  assert.equal(parseSpotFills({ error: 1 }), null);
  /* Kept and read again: each once, newest first. */
  const merged = mergeSpotFills(fills, parseSpotFills([SPOT_ROWS[2], { ...SPOT_ROWS[2], tid: 9, time: MIDNIGHT + 9_000 }]));
  assert.deepEqual(merged.map((f) => f.tradeId), [9, 3, 2, 1]);
});

test("spot counts in the live day: each fill a trade with no result of its own; spot's day takes it, fees in dollars", () => {
  const day = spotDayFills(parseSpotFills(SPOT_ROWS), (coin) => PAIRS[coin] ?? null, MIDNIGHT);
  assert.deepEqual(day.foreign, []);
  assert.deepEqual(day.fills.map((f) => f.order), ["spot:@107#11", "spot:@107#12", "spot:PURR/USDC#13"]);
  assert.deepEqual(day.fills.map((f) => f.result), [0, 0, 0], "their result is in spot's day, once");
  assert.ok(Math.abs(day.trades[0].fee - 0.016) < 1e-12, "a buy's 0.0004 HYPE fee at $40");
  assert.deepEqual(day.trades.map((t) => [t.coin, t.side, t.size, t.price]), [["@107", "buy", 1, 40], ["@107", "sell", 1, 42], ["PURR/USDC", "sell", 100, 0.2]]);
  /* Counted with the perpetuals: three trades more. */
  const whole = deskDay([...perpDayFills([{ coin: "BTC", time: MIDNIGHT + 10, orderId: 1, closedPnl: -5, fee: 1, builderFee: 0 }]), ...day.fills], MIDNIGHT, 0);
  assert.equal(whole.trades, 4, "the old rule left every spot fill out: one trade");
  assert.equal(whole.result, -6);
});

test("a spot fill of the day that cannot be said in dollars leaves the day unread; yesterday's never does", () => {
  const odd = { coin: "@200", time: MIDNIGHT + 1, price: 2, size: 1, side: "buy", closedPnl: 0, fee: 0.001, feeToken: "FOO", orderId: 1, tradeId: 1 };
  assert.deepEqual(spotDayFills([odd], (coin) => PAIRS[coin] ?? null, MIDNIGHT).foreign, ["@200"], "quoted in HYPE");
  assert.deepEqual(spotDayFills([{ ...odd, coin: "@999" }], (coin) => PAIRS[coin] ?? null, MIDNIGHT).foreign, ["@999"], "a pair not known");
  assert.deepEqual(spotDayFills([{ ...odd, coin: "@107", feeToken: "PURR" }], (coin) => PAIRS[coin] ?? null, MIDNIGHT).foreign, ["@107"], "a fee in a third token");
  assert.deepEqual(spotDayFills([{ ...odd, time: MIDNIGHT - 1 }], (coin) => PAIRS[coin] ?? null, MIDNIGHT), { fills: [], trades: [], foreign: [] });
});

test("an order filled in part today and resting still is one trade, not two: the day and the holdings name it alike", () => {
  const holdings = {
    "perp:BTC": { orders: [{ side: "sell", size: 0.0018, oid: 41 }, { side: "buy", size: 0.002, oid: 42 }], stops: [{ side: "sell", size: 1, reduceOnly: true, oid: 43 }], position: { size: -0.0005 } },
    "spot:@142": { orders: [{ side: "buy", size: 1 }], stops: [], position: null },
  };
  assert.deepEqual(deskRestingIds(holdings), ["perp:BTC#41", "perp:BTC#42", "spot:@142#?0"]);
  /* Order 41 sold 0.0005 of its 0.0023 at noon and rests with the rest. */
  const fills = [{ time: NOON, order: deskOrderId("perp:BTC", 41), result: 0, trade: true }];
  const day = deskDay(fills, MIDNIGHT, 0);
  const resting = restingBeyond(deskRestingIds(holdings), fills, MIDNIGHT);
  assert.equal(resting, 2, "41 counted with its fill; 42 and the spot order resting");
  assert.equal(deskTrades(day.trades, resting, [], NOON), 3, "the first rule counted 41 twice: four");
  /* Yesterday's fill of an order resting today: the order is today's resting one. */
  assert.equal(restingBeyond(["perp:BTC#41"], [{ time: MIDNIGHT - 1, order: "perp:BTC#41", result: 0, trade: true }], MIDNIGHT), 1);
});

test("the live account's spot for its day: each token once, by a dollar pair, the canonical first; dollars are money", () => {
  const pairs = [
    { coin: "@200", baseToken: 150, quote: "USDH", mid: 49, canonical: false },
    { coin: "@107", baseToken: 150, quote: "USDC", mid: 50, canonical: true },
    { coin: "@300", baseToken: 151, quote: "HYPE", mid: 2 },
    { coin: "@400", baseToken: 0, base: "USDC", quote: "USDT0", mid: 1 },
    { coin: "@401", baseToken: 160, base: "USDH", quote: "USDC", mid: 1 },
    { coin: "@500", baseToken: 170, base: "PURR", quote: "USDC", mid: 0.2 },
  ];
  const bids = { "@107": 48 };
  const starts = { "@107": 52, "@500": 0.25 };
  const { coins, trades } = liveSpotDay(
    [
      { token: 0, coin: "USDC", total: 900 },
      { token: 150, coin: "HYPE", total: 10 },
      { token: 151, coin: "FOO", total: 5 },
      { token: 160, coin: "USDH", total: 40 },
    ],
    pairs,
    /* HYPE bought today through its USDH pair; PURR sold out today. */
    [{ coin: "@200", side: "buy", size: 2, price: 49, fee: 0 }, { coin: "@500", side: "sell", size: 100, price: 0.22, fee: 0 }],
    { bidOf: (c) => bids[c] ?? null, priceOf: (c) => ({ "@500": 0.21, "@107": 50 })[c] ?? null, startOf: (c) => starts[c] ?? null },
  );
  assert.deepEqual(coins, [
    { coin: "@107", coins: 10, bid: 48, price: 50, start: 52 },
    { coin: "@500", coins: 0, bid: null, price: 0.21, start: 0.25 },
  ]);
  assert.deepEqual(trades.map((t) => t.coin), ["@107", "@500"], "said under the token's one pair");
  /* HYPE: 10 × 48 − 8 × 52 − 98 = −34; PURR: −100 × 0.25 + 22 = −3. */
  assert.deepEqual(spotDayResult(coins, trades), { result: -37, unread: [] });
});
