import assert from "node:assert/strict";
import test from "node:test";

import {
  FRESH_LIMIT_MS,
  GROUPS,
  NO_TRACK,
  QUICK_SIZES,
  bookRefusal,
  cancelOids,
  clickPlan,
  clickSide,
  rowChip,
  stopMovePlan,
  SIZE_ASK_USD,
  closePlan,
  SIGNAL_DEFAULT,
  densityCalls,
  densityRows,
  densityThreshold,
  distance,
  dragPnlPreview,
  fineKey,
  freshness,
  groupSide,
  isGroup,
  maxDecimals,
  mineRows,
  movePlan,
  nextGroup,
  nextQuick,
  positionResult,
  priceDecimals,
  priceOnTick,
  priceText,
  quickOf,
  reversePlan,
  rowOf,
  rowOfFine,
  rowPrice,
  rowText,
  sizeAt,
  stepAt,
  stepSize,
  stopPlan,
  tickAt,
  trackDensities,
  tradedRows,
  validPrice,
} from "./prodom.ts";

const LIVE = { state: "live", ageMs: 200 };
/** ETH perp around 3,050 at a tenth's tick. */
const ETH = { kind: "perp", szDecimals: 4 };
const BOOK = { bid: 3050.1, ask: 3050.2, fresh: LIVE };
const USD100 = { value: 100, unit: "usd" };

test("prices: a perpetual's 6 − szDecimals decimals, spot's 8 − szDecimals, five significant figures", () => {
  assert.equal(maxDecimals("perp", 4), 2);
  assert.equal(maxDecimals("spot", 4), 4);
  assert.equal(maxDecimals("perp", 7), 0);
  /* ETH perp at 3,050: five figures leave one decimal. */
  assert.equal(priceDecimals(3050.12, "perp", 4), 1);
  assert.equal(tickAt(3050.12, "perp", 4), 0.1);
  /* BTC at 100k: whole numbers only. */
  assert.equal(tickAt(101_234.5, "perp", 5), 1);
  /* A coin at 0.0123 with szDecimals 0: perp 6 decimals, spot 7 (five figures). */
  assert.equal(priceDecimals(0.0123456, "perp", 0), 6);
  assert.equal(priceDecimals(0.0123456, "spot", 0), 6);
  assert.equal(priceDecimals(0.00123456, "perp", 0), 6);
  assert.equal(priceDecimals(0.00123456, "spot", 0), 7);
  /* HYPE spot (szDecimals 2) at 0.5: 6 decimals allowed, five figures give 5; the perp's rule would allow 4. */
  assert.equal(priceDecimals(0.51234, "spot", 2), 5);
  assert.equal(priceDecimals(0.51234, "perp", 2), 4);
  assert.equal(tickAt(0.0001, "perp", 4), 0.01, "a lot of four leaves a perp two decimals whatever the figures");
});

test("prices: on the grid down, up and near, the tick changing across a power of ten", () => {
  assert.equal(priceOnTick(3050.17, "perp", 4, "down"), 3050.1);
  assert.equal(priceOnTick(3050.11, "perp", 4, "up"), 3050.2);
  assert.equal(priceOnTick(3050.15, "perp", 4, "near"), 3050.2);
  /* 9,999.96 up crosses to 10,000 where the tick is 1. */
  assert.equal(priceOnTick(9999.96, "perp", 3, "up"), 10_000);
  assert.equal(priceOnTick(10_000.4, "perp", 3, "down"), 10_000);
  assert.equal(priceText(3050.1, "perp", 4), "3050.1");
  assert.equal(priceText(3050, "perp", 4), "3050");
  assert.equal(priceText(0.001234567, "spot", 0, "down"), "0.0012345");
  assert.equal(priceText(0.001234567, "perp", 0, "down"), "0.001234");
  assert.throws(() => priceText(0, "perp", 4));
});

test("prices: what Hyperliquid takes for each kind of market", () => {
  assert.equal(validPrice("3050.1", "perp", 4), true);
  assert.equal(validPrice("3050.12", "perp", 4), false, "six figures");
  assert.equal(validPrice("123456", "perp", 5), true, "a whole number always");
  assert.equal(validPrice("0.0012345", "spot", 0), true);
  assert.equal(validPrice("0.0012345", "perp", 0), false, "seven decimals over a perp's six");
  assert.equal(validPrice("0.51234", "spot", 2), true);
  assert.equal(validPrice("0.51234", "perp", 2), false);
  assert.equal(validPrice("1e-5", "spot", 0), false);
  assert.equal(validPrice("-1", "spot", 0), false);
});

test("the step: the tick times a grouping, exact rows and back", () => {
  assert.deepEqual([...GROUPS], [1, 2, 5, 10, 25]);
  assert.equal(isGroup(5), true);
  assert.equal(isGroup(3), false);
  assert.equal(nextGroup(1, 1), 2);
  assert.equal(nextGroup(25, 1), 25);
  assert.equal(nextGroup(1, -1), 1);
  assert.equal(nextGroup(10, -1), 5);
  const step = stepAt(3050.12, "perp", 4, 5);
  assert.deepEqual(step, { units: 5, decimals: 1 });
  assert.equal(stepSize(step), 0.5);
  assert.equal(rowOf(3050.12, step), 6100);
  assert.equal(rowPrice(6100, step), 3050);
  assert.equal(rowText(6101, step), "3050.5");
  /* A bid groups down, an ask up — the venue's way; no side rounds. */
  assert.equal(rowOf(3050.4, step, "buy"), 6100);
  assert.equal(rowOf(3050.1, step, "sell"), 6101);
  assert.equal(rowOf(3050.5, step, "sell"), 6101, "a price on the step stands on its own row");
  assert.equal(rowOf(3050.5, step, "buy"), 6101);
  /* ×25 at a thousandth's tick: 0.025 a row; float noise does not move a price off its row. */
  const fine = stepAt(12.3456, "perp", 2, 25);
  assert.equal(stepSize(fine), 0.025);
  assert.equal(rowOf(0.1 + 0.2 + 12, fine, "buy"), 492);
  assert.equal(rowOf(12.3 - 1e-12, fine, "sell"), 492);
  assert.equal(stepAt(0, "perp", 4, 1), null);
});

test("the book grouped by row: bids down, asks up, sizes added", () => {
  const step = { units: 5, decimals: 1 };
  const bids = groupSide([{ price: 3050.1, size: 1 }, { price: 3050.0, size: 2 }, { price: 3049.9, size: 4 }, { price: 0, size: 9 }], step, "buy");
  assert.deepEqual([...bids], [[6100, 3], [6099, 4]]);
  const asks = groupSide([{ price: 3050.2, size: 1 }, { price: 3050.5, size: 2 }, { price: 3050.6, size: 3 }], step, "sell");
  assert.deepEqual([...asks], [[6101, 3], [6102, 3]]);
});

test("a stop, stop-loss or take-profit dragged moves: the same exit on the new row — never cancelled by the drag", () => {
  const step = { units: 10, decimals: 1 };
  const book = { bid: 3050, ask: 3051, fresh: LIVE };
  const sl = { side: "sell", kind: "sl", trigger: 3040, size: 0.5, reduceOnly: true };
  assert.deepEqual(stopMovePlan({ stop: sl, to: 3045, step, book, market: ETH }), { kind: "stop", side: "sell", trigger: "3045", size: "0.5", usd: 1522.5, reduceOnly: true, exit: "sl" }, "the stop-loss follows the drop: same side, coins, reduce-only");
  assert.deepEqual(stopMovePlan({ stop: sl, to: 3040, step, book, market: ETH }), { kind: "refuse", reason: "SAME" }, "dropped on its own row: nothing to do");
  assert.deepEqual(stopMovePlan({ stop: sl, to: 3055, step, book, market: ETH }), { kind: "refuse", reason: "AT_MARKET" }, "past the bid it would fire at once: the old one stays");
  const buyStop = { side: "buy", kind: "stop", trigger: 3060, size: 0.2, reduceOnly: false };
  assert.equal(stopMovePlan({ stop: buyStop, to: 3070, step, book, market: ETH }).trigger, "3070");
  /* Take-profit drag: sell TP moves above ask, buy TP moves below bid; crossing market refuses. */
  const longTp = { side: "sell", kind: "tp", trigger: 3080, size: 0.5, reduceOnly: true };
  assert.deepEqual(stopMovePlan({ stop: longTp, to: 3100, step, book, market: ETH }), { kind: "stop", side: "sell", trigger: "3100", size: "0.5", usd: 1550, reduceOnly: true, exit: "tp" });
  assert.deepEqual(stopMovePlan({ stop: longTp, to: 3045, step, book, market: ETH }), { kind: "refuse", reason: "AT_MARKET" });
  const shortTp = { side: "buy", kind: "tp", trigger: 3020, size: 0.5, reduceOnly: true };
  assert.deepEqual(stopMovePlan({ stop: shortTp, to: 3010, step, book, market: ETH }), { kind: "stop", side: "buy", trigger: "3010", size: "0.5", usd: 1505, reduceOnly: true, exit: "tp" });
  assert.deepEqual(stopMovePlan({ stop: shortTp, to: 3055, step, book, market: ETH }), { kind: "refuse", reason: "AT_MARKET" });
  assert.deepEqual(stopMovePlan({ stop: sl, to: 3045, step, book: { ...book, fresh: { state: "down", ageMs: 5 } }, market: ETH }), { kind: "refuse", reason: "DOWN" });
  assert.deepEqual(stopMovePlan({ stop: sl, to: 3045, step, book, market: { kind: "spot", szDecimals: 2 } }), { kind: "refuse", reason: "SPOT_STOP" });
  assert.equal(SIZE_ASK_USD, 10_000, "a working size past $10,000 asks again");
  /* Live PnL drag preview for long and short. */
  const pLong = dragPnlPreview({ positionSize: 2, entryPrice: 100, targetPrice: 105 });
  assert.deepEqual(pLong, { usd: 10, pct: 5 });
  const pShort = dragPnlPreview({ positionSize: -2, entryPrice: 100, targetPrice: 95 });
  assert.deepEqual(pShort, { usd: 10, pct: 5 });
  assert.equal(dragPnlPreview({ positionSize: 0, entryPrice: 100, targetPrice: 105 }), null);
});

test("a chip in the orders' margin acts on itself alone: a limit click never takes the stop beside it, a stop chip never places an order", () => {
  const sl = { oid: 9, kind: "sl", side: "sell" };
  /* A: a long with its stop-loss and a buy limit on one row — the chip is the buy; pressing it is about the buy alone. */
  const both = rowChip({ buy: 0.5, sell: 0, buyOids: [3, 4], sellOids: [] }, [sl]);
  assert.deepEqual(both, { kind: "limit", side: "buy", oids: [3, 4], more: true });
  assert.equal(both.oids.includes(9), false, "the stop-loss stays");
  /* B: only a stop on the row — the chip is that stop; a press cancels it and places nothing. */
  assert.deepEqual(rowChip(undefined, [sl]), { kind: "stop", stop: sl, more: false });
  assert.deepEqual(rowChip({ buy: 0, sell: 0, buyOids: [], sellOids: [] }, [sl, { oid: 10, kind: "tp", side: "sell" }]), { kind: "stop", stop: sl, more: true });
  assert.deepEqual(rowChip({ buy: 0, sell: 1, buyOids: [], sellOids: [7] }, []), { kind: "limit", side: "sell", oids: [7], more: false });
  assert.equal(rowChip(undefined, []), null);
  /* A right press on a row takes its limits on both sides and no stop. */
  assert.deepEqual(cancelOids({ buy: 1, sell: 1, buyOids: [1], sellOids: [2] }, null), [1, 2]);
});

test("the side of a press: under the ask a buy, over the bid a sale; the spread by the middle", () => {
  const top = { bid: 100, ask: 101 };
  assert.equal(clickSide(99, top, "book"), "buy", "at or under the bid buys");
  assert.equal(clickSide(100, top, "price"), "buy");
  assert.equal(clickSide(101, top, "orders"), "sell", "at or over the ask sells");
  assert.equal(clickSide(102, top, "price"), "sell");
  assert.equal(clickSide(100.3, top, "book"), "buy", "in the spread: the nearer side, whatever the column");
  assert.equal(clickSide(100.3, top, "orders"), "buy");
  assert.equal(clickSide(100.7, top, "volume"), "sell");
  assert.equal(clickSide(100.5, top, "price"), null, "the middle itself has no side");
  assert.equal(clickSide(3050.15, { bid: 3050.1, ask: 3050.2 }, "price"), null, "the middle within a float's noise");
  assert.equal(clickSide(105, { bid: 100, ask: null }, "price"), "sell", "no asks: over the bid sells");
  assert.equal(clickSide(95, { bid: null, ask: 101 }, "price"), "buy", "no bids: under the ask buys");
  assert.equal(clickSide(100, { bid: null, ask: null }, "price"), null);
});

test("freshness: the socket's life and the subscription's last word, never a still top", () => {
  assert.deepEqual(freshness({ socketUp: true, lastAt: null, now: 10 }), { state: "none", ageMs: null });
  assert.deepEqual(freshness({ socketUp: true, lastAt: 1_000, now: 6_000 }), { state: "live", ageMs: 5_000 }, "a quiet market's book re-sent every few seconds is live");
  assert.equal(freshness({ socketUp: true, lastAt: 0, now: FRESH_LIMIT_MS }).state, "live");
  assert.equal(freshness({ socketUp: true, lastAt: 0, now: FRESH_LIMIT_MS + 1 }).state, "stale");
  assert.equal(freshness({ socketUp: false, lastAt: 1_000, now: 1_100 }).state, "down", "a dropped socket knows nothing, however recent its last word");
  assert.equal(freshness({ socketUp: true, lastAt: 0, now: 2_000, limitMs: 1_000 }).state, "stale");
  assert.equal(bookRefusal(null), "NO_BOOK");
  assert.equal(bookRefusal({ bid: 1, ask: 2, fresh: { state: "down", ageMs: 5 } }), "DOWN");
  assert.equal(bookRefusal({ bid: 1, ask: 2, fresh: { state: "stale", ageMs: 20_000 } }), "STALE");
  assert.equal(bookRefusal(BOOK), null);
});

test("size: dollars or coins, cut to the lot, never under $10", () => {
  assert.deepEqual(sizeAt({ value: 100, unit: "usd" }, 3050, 4), { size: "0.0327", usd: 0.0327 * 3050 });
  assert.deepEqual(sizeAt({ value: 0.5, unit: "coin" }, 3050, 4), { size: "0.5", usd: 1525 });
  assert.equal(sizeAt({ value: 9, unit: "usd" }, 3050, 4), null, "under $10");
  assert.equal(sizeAt({ value: 10, unit: "usd" }, 3, 0), null, "three coins at $3 is $9 once cut to whole coins");
  assert.deepEqual(sizeAt({ value: 12, unit: "usd" }, 3, 0), { size: "4", usd: 12 });
  assert.equal(sizeAt({ value: 0.00001, unit: "coin" }, 3050, 4), null, "under one lot");
  assert.equal(sizeAt(USD100, 0, 4), null);
  assert.equal(nextQuick(0, 1), 1);
  assert.equal(nextQuick(4, 1), 4);
  assert.equal(nextQuick(0, -3), 0);
  assert.equal(nextQuick(2, -0.2), 1);
  assert.equal(QUICK_SIZES.length, 5);
  assert.deepEqual(quickOf({ value: 250, unit: "usd" }), { value: 250, unit: "usd" });
  assert.deepEqual(quickOf({ value: 0.1, unit: "coin" }), { value: 0.1, unit: "coin" });
  assert.equal(quickOf({ value: 2_000_000, unit: "usd" }), null);
  assert.equal(quickOf({ value: -1, unit: "usd" }), null);
  assert.equal(quickOf({ value: 5, unit: "eur" }), null);
  assert.equal(quickOf("5"), null);
});

test("a press: a post-only limit on the side it means, never across the book; Shift at the market", () => {
  const buy = clickPlan({ price: 3049.5, column: "book", shift: false, book: BOOK, quick: USD100, market: ETH });
  assert.deepEqual(buy, { kind: "limit", side: "buy", price: "3049.5", size: "0.0327", usd: 0.0327 * 3049.5 });
  const sell = clickPlan({ price: 3051, column: "book", shift: false, book: BOOK, quick: USD100, market: ETH });
  assert.equal(sell.kind, "limit");
  assert.equal(sell.side, "sell");
  assert.equal(sell.price, "3051");
  /* A grouped row under the bid: the row's price, rounded down to the tick. */
  const grouped = clickPlan({ price: 3049.99999, column: "price", shift: false, book: BOOK, quick: USD100, market: ETH });
  assert.equal(grouped.price, "3049.9");
  /* At the market: the other side's best counts the size. */
  const market = clickPlan({ price: 3049, column: "book", shift: true, book: BOOK, quick: USD100, market: ETH });
  assert.deepEqual(market, { kind: "market", side: "buy", price: 3050.2, size: "0.0327", usd: 0.0327 * 3050.2, reduceOnly: false });
  const marketSell = clickPlan({ price: 3060, column: "book", shift: true, book: BOOK, quick: USD100, market: ETH });
  assert.equal(marketSell.side, "sell");
  assert.equal(marketSell.price, 3050.1);
});

test("a press is refused from a book that is not fresh, on the spread's middle, under the minimum", () => {
  const at = (book, price = 3049.5, quick = USD100, column = "book") => clickPlan({ price, column, shift: false, book, quick, market: ETH });
  assert.deepEqual(at(null), { kind: "refuse", reason: "NO_BOOK" });
  assert.deepEqual(at({ ...BOOK, fresh: { state: "down", ageMs: 50 } }), { kind: "refuse", reason: "DOWN" });
  assert.deepEqual(at({ ...BOOK, fresh: { state: "stale", ageMs: 30_000 } }), { kind: "refuse", reason: "STALE" });
  assert.deepEqual(at({ bid: 100, ask: 102, fresh: LIVE }, 101, USD100, "price"), { kind: "refuse", reason: "NO_SIDE" });
  assert.deepEqual(at(BOOK, 3049.5, { value: 5, unit: "usd" }), { kind: "refuse", reason: "MINIMUM" });
  assert.deepEqual(at({ bid: null, ask: null, fresh: LIVE }), { kind: "refuse", reason: "NO_BOOK" });
  assert.deepEqual(clickPlan({ price: 1, column: "book", shift: true, book: { bid: 1, ask: null, fresh: LIVE }, quick: USD100, market: ETH }), { kind: "refuse", reason: "NO_PRICE" });
});

test("spot and perp of the same coin: the same press, each market's own grid", () => {
  /* A coin at 0.0012345 with szDecimals 0: spot keeps seven decimals, the perp six. */
  const book = { bid: 0.0012340, ask: 0.0012350, fresh: LIVE };
  const spot = clickPlan({ price: 0.0012339, column: "book", shift: false, book, quick: { value: 20, unit: "usd" }, market: { kind: "spot", szDecimals: 0 } });
  assert.equal(spot.kind, "limit");
  assert.equal(spot.price, "0.0012339");
  const perp = clickPlan({ price: 0.0012339, column: "book", shift: false, book, quick: { value: 20, unit: "usd" }, market: { kind: "perp", szDecimals: 0 } });
  assert.equal(perp.price, "0.001233", "the perp's grid rounds a buy down to six decimals");
  assert.equal(validPrice(spot.price, "spot", 0), true);
  assert.equal(validPrice(perp.price, "perp", 0), true);
});

test("a stop: over the ask a buy, under the bid a sale; against the position the whole of it, reduce-only", () => {
  const flat = stopPlan({ price: 3060, book: BOOK, quick: USD100, market: ETH, position: null });
  assert.deepEqual(flat, { kind: "stop", side: "buy", trigger: "3060", size: "0.0326", usd: 0.0326 * 3060, reduceOnly: false });
  const long = { size: 0.5, entry: 3000, liquidation: 2500 };
  const loss = stopPlan({ price: 3040, book: BOOK, quick: USD100, market: ETH, position: long });
  assert.deepEqual(loss, { kind: "stop", side: "sell", trigger: "3040", size: "0.5", usd: 0.5 * 3040, reduceOnly: true });
  const add = stopPlan({ price: 3060, book: BOOK, quick: USD100, market: ETH, position: long });
  assert.equal(add.reduceOnly, false, "a buy stop over a long adds to it: the quick size");
  assert.deepEqual(stopPlan({ price: 3050.15, book: BOOK, quick: USD100, market: ETH, position: null }), { kind: "refuse", reason: "AT_MARKET" });
  assert.deepEqual(stopPlan({ price: 3050.2, book: BOOK, quick: USD100, market: ETH, position: null }), { kind: "refuse", reason: "AT_MARKET" }, "at the ask it would fire at once");
  assert.deepEqual(stopPlan({ price: 3060, book: BOOK, quick: USD100, market: { kind: "spot", szDecimals: 4 }, position: null }), { kind: "refuse", reason: "SPOT_STOP" });
  assert.deepEqual(stopPlan({ price: 3060, book: { ...BOOK, fresh: { state: "stale", ageMs: 20_000 } }, quick: USD100, market: ETH, position: null }), { kind: "refuse", reason: "STALE" });
});

test("a drag moves the person's order to another row, never across the book", () => {
  const step = { units: 1, decimals: 1 };
  const order = { oid: 7, side: "buy", price: 3049.5 };
  assert.deepEqual(movePlan({ order, to: 3048.7, step, book: BOOK, market: ETH }), { kind: "move", oid: 7, price: "3048.7" });
  assert.deepEqual(movePlan({ order, to: 3049.5, step, book: BOOK, market: ETH }), { kind: "refuse", reason: "SAME" });
  assert.deepEqual(movePlan({ order, to: 3050.3, step, book: BOOK, market: ETH }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(movePlan({ order: { oid: 8, side: "sell", price: 3052 }, to: 3050.1, step, book: BOOK, market: ETH }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(movePlan({ order, to: 3048, step, book: { ...BOOK, fresh: { state: "down", ageMs: 1 } }, market: ETH }), { kind: "refuse", reason: "DOWN" });
  /* At ×5 a drop inside the order's own row does nothing. */
  assert.deepEqual(movePlan({ order, to: 3049.9, step: { units: 5, decimals: 1 }, book: BOOK, market: ETH }), { kind: "refuse", reason: "SAME" });
});

test("Close and Reverse: the whole position at the market, reverse twice the coins and perps only", () => {
  const long = { size: 0.5, entry: 3000, liquidation: 2500 };
  assert.deepEqual(closePlan(long, BOOK, ETH), { kind: "market", side: "sell", price: 3050.1, size: "0.5", usd: 0.5 * 3050.1, reduceOnly: true });
  const short = { size: -0.25, entry: 3100, liquidation: 3500 };
  assert.equal(closePlan(short, BOOK, ETH).side, "buy");
  assert.equal(closePlan(long, { ...BOOK, fresh: { state: "stale", ageMs: 30_000 } }, ETH).kind, "market", "a way out is never held by an old book");
  assert.deepEqual(closePlan(null, BOOK, ETH), { kind: "refuse", reason: "NO_POSITION" });
  assert.deepEqual(reversePlan(long, BOOK, ETH), { kind: "market", side: "sell", price: 3050.1, size: "1", usd: 3050.1, reduceOnly: false });
  assert.deepEqual(reversePlan(long, BOOK, { kind: "spot", szDecimals: 4 }), { kind: "refuse", reason: "SPOT_REVERSE" });
  assert.deepEqual(reversePlan(long, { ...BOOK, fresh: { state: "stale", ageMs: 30_000 } }, ETH), { kind: "refuse", reason: "STALE" });
  /* Twice a tiny position is still under Hyperliquid's $10: refused here, never sent to be refused. */
  assert.deepEqual(reversePlan({ size: 0.0015, entry: 3000, liquidation: null }, BOOK, ETH), { kind: "refuse", reason: "MINIMUM" });
  assert.equal(reversePlan({ size: 0.002, entry: 3000, liquidation: null }, BOOK, ETH).kind, "market", "0.004 at 3050.1 is $12.2");
});

test("the position's result: ticks and dollars after the closing fee, at the price it would close at", () => {
  const long = { size: 1, entry: 3000, liquidation: null, fundingPaid: 1 };
  const result = positionResult(long, { bid: 3010, ask: 3010.1 }, 0.1, 0.00045);
  assert.equal(result.ticks, 100);
  assert.equal(result.at, 3010);
  assert.ok(Math.abs(result.usd - (10 - 3010 * 0.00045 - 1)) < 1e-9);
  const short = positionResult({ size: -2, entry: 3000, liquidation: null }, { bid: 2990, ask: 2990.5 }, 0.1, 0);
  assert.equal(short.ticks, 95);
  assert.ok(Math.abs(short.usd - 19) < 1e-9);
  const losing = positionResult({ size: 1, entry: 3000, liquidation: null }, { bid: 2999, ask: 2999.1 }, 0.1, 0.00045);
  assert.equal(losing.ticks, -10);
  assert.ok(losing.usd < 0, "a loss is said as a loss");
  assert.equal(positionResult(null, BOOK, 0.1, 0), null);
});

test("densities: a fixed dollar threshold or a multiple of the average level", () => {
  const levels = [{ price: 100, size: 1 }, { price: 99, size: 1 }, { price: 98, size: 10 }];
  assert.equal(densityThreshold(levels, { mode: "usd", usd: 500 }), 500);
  const avg = densityThreshold(levels, { mode: "avg", times: 2 });
  assert.ok(Math.abs(avg - ((100 + 99 + 980) / 3) * 2) < 1e-9);
  assert.equal(densityThreshold([], { mode: "avg", times: 2 }), null);
  assert.equal(densityThreshold(levels, { mode: "usd", usd: 0 }), null);
  const step = { units: 1, decimals: 0 };
  const rows = new Map([[100, 1], [99, 1], [98, 10]]);
  assert.deepEqual([...densityRows(rows, step, avg)], [98]);
  assert.deepEqual([...densityRows(rows, step, null)], []);
});

test("densities appear and go with a hold against flicker", () => {
  let out = trackDensities(NO_TRACK, new Set([98]), 0, 600);
  assert.deepEqual(out.appeared, [], "not yet: it has to stand");
  out = trackDensities(out.track, new Set([98]), 700, 600);
  assert.deepEqual(out.appeared, [98]);
  out = trackDensities(out.track, new Set(), 800, 600);
  assert.deepEqual(out.gone, [], "away a moment is not gone");
  out = trackDensities(out.track, new Set([98]), 900, 600);
  assert.deepEqual(out.appeared, [], "back within the hold: no second sound");
  out = trackDensities(out.track, new Set(), 1_000, 600);
  out = trackDensities(out.track, new Set(), 1_700, 600);
  assert.deepEqual(out.gone, [98]);
  out = trackDensities(out.track, new Set([5]), 1_800, 600);
  assert.deepEqual(out.appeared, []);
});

test("prints: kept by fine key, regrouped at any step — a buy up, a sale down", () => {
  assert.equal(fineKey(3050.1, 2), 305010);
  assert.equal(fineKey(0.1 + 0.2, 2), 30);
  const step = { units: 5, decimals: 1 };
  assert.equal(rowOfFine(305010, 2, step, "buy"), 6101);
  assert.equal(rowOfFine(305010, 2, step, "sell"), 6100);
  assert.equal(rowOfFine(305000, 2, step, "buy"), 6100);
  const fine = new Map([[305010, { buy: 1, sell: 0.5 }], [305020, { buy: 2, sell: 0 }], [304990, { buy: 0, sell: 3 }]]);
  const rows = tradedRows(fine, 2, step);
  assert.deepEqual(rows.get(6101), { buy: 3, sell: 0 });
  assert.deepEqual(rows.get(6100), { buy: 0, sell: 0.5 });
  assert.deepEqual(rows.get(6099), { buy: 0, sell: 3 }, "a sale at 3049.9 stands on the half-dollar row under it");
});

test("the person's orders by row and what a right press cancels", () => {
  const step = { units: 5, decimals: 1 };
  const rows = mineRows([{ oid: 1, side: "buy", price: 3049.9, size: 0.1 }, { oid: 2, side: "buy", price: 3049.6, size: 0.2 }, { oid: 3, side: "sell", price: 3050.1, size: 0.3 }, { oid: 4, side: "sell", price: 0, size: 1 }], step);
  assert.deepEqual(rows.get(6099), { buy: 0.30000000000000004, sell: 0, buyOids: [1, 2], sellOids: [] });
  assert.deepEqual(rows.get(6101), { buy: 0, sell: 0.3, buyOids: [], sellOids: [3] });
  assert.deepEqual(cancelOids(rows.get(6099), "buy"), [1, 2]);
  assert.deepEqual(cancelOids(rows.get(6099), "sell"), []);
  assert.deepEqual(cancelOids({ buy: 1, sell: 1, buyOids: [1], sellOids: [2] }, null), [1, 2]);
  assert.deepEqual(cancelOids(undefined, "buy"), []);
});

test("the distance from the market: percent and ticks", () => {
  assert.deepEqual(distance(3080.5, 3050, 0.1), { pct: (30.5 / 3050) * 100, ticks: 305 });
  assert.equal(distance(3000, 3050, 0.1).ticks, -500);
  assert.equal(distance(3000, null, 0.1), null);
});

test("a stop (the middle button), an order at the market (Shift) and a limit are three gestures with three keys", async () => {
  const { isRepeat, pressKey } = await import("./dom.ts");
  const stop = pressKey("buy", 3050.5, "stop");
  const market = pressKey("buy", 3050.5, "market");
  const limit = pressKey("buy", 3050.5, "limit");
  assert.equal(new Set([stop, market, limit]).size, 3);
  /* A stop in flight never holds back the Shift order on the same side, nor the other way round. */
  assert.equal(isRepeat(null, market, 0, new Set([stop])), false);
  assert.equal(isRepeat(null, stop, 0, new Set([market])), false);
  /* Two limits at two prices are two orders: the second never waits for the first. */
  assert.equal(isRepeat(null, pressKey("buy", 3050.4, "limit"), 0, new Set([limit])), false);
  assert.equal(isRepeat(null, limit, 0, new Set([limit])), true, "the same press while it flies is one order");
});

test("the signal of a large order: a density just come, worth the signal's dollars, near the price — the largest first", () => {
  const step = { units: 1, decimals: 1 };
  /* ETH at 3,050.15: a bid row of 3,049.0 (key 30490) worth $305k, an ask row 3,060.0 worth $61k, a far bid 2,900.0. */
  const bids = new Map([[30490, 100], [29000, 1_000]]);
  const asks = new Map([[30600, 20]]);
  const base = { appeared: [30490, 30600, 29000], bids, asks, step, mid: 3050.15, threshold: 50_000 };
  const calls = densityCalls({ ...base, signal: SIGNAL_DEFAULT });
  assert.deepEqual(calls.map((c) => [c.key, c.side]), [[30490, "buy"], [30600, "sell"]], "the far bid is past 1% of the price");
  assert.ok(Math.abs(calls[0].usd - 304_900) < 1e-6);
  assert.ok(calls[1].pct < 1);
  /* The person's own dollars: only the large one. */
  assert.deepEqual(densityCalls({ ...base, signal: { on: true, usd: 100_000, withinPct: 1 } }).map((c) => c.key), [30490]);
  /* Wider: the far bid too. */
  assert.equal(densityCalls({ ...base, signal: { on: true, usd: null, withinPct: 5 } }).length, 3);
  /* Off, no middle, no threshold: nothing. */
  assert.deepEqual(densityCalls({ ...base, signal: { ...SIGNAL_DEFAULT, on: false } }), []);
  assert.deepEqual(densityCalls({ ...base, mid: null, signal: SIGNAL_DEFAULT }), []);
  assert.deepEqual(densityCalls({ ...base, threshold: null, signal: SIGNAL_DEFAULT }), []);
  /* A row gone before its call: no side, no call. */
  assert.deepEqual(densityCalls({ ...base, appeared: [31000], signal: SIGNAL_DEFAULT }), []);
});
