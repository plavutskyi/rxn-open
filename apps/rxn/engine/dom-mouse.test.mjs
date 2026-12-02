import assert from "node:assert/strict";
import test from "node:test";

import {
  DOM_BUDGET_RESERVE,
  DOM_BUDGET_WARN,
  DOM_CAP_DEFAULT,
  DOM_LIMIT_MS,
  DOM_MOUSE_DEFAULT,
  DOM_VOLUMES_USD,
  DOM_VOLUME_ACTIVE,
  domBudget,
  domCancel,
  domCapOf,
  domClick,
  domCoinVolumes,
  domDensity,
  domDensityAuto,
  domDensityOf,
  domDrop,
  domExit,
  domExitDrop,
  domFigures,
  domIntent,
  domMine,
  domMouseOf,
  domOrder,
  domRecheck,
  domRuler,
  domVolumeSize,
  domVolumesOf,
  domZone,
  isRepeat,
  pressKey,
} from "./dom.ts";

/**
 * The desk's two schools of the mouse, the keys held with a click, the working volumes, the ceiling of a click, the
 * address's requests and the ladder as an instrument — each rule at its edge, from both sides.
 */

/** ETH around 3,050 at a tenth's tick, a book 120 ms old. */
const BOOK = { bid: 3050.1, ask: 3050.2, ageMs: 120, limitMs: DOM_LIMIT_MS, live: true };
const ETH = 4;
const USD100 = { unit: "usd", amount: 100 };

const press = (over) => ({ mouse: "button", button: "left", column: null, price: 3049, shift: false, held: null, ...over });

test("the school a CScalp, MetaScalp or Tiger hand already has is the default; a kept school is read back, junk is not", () => {
  assert.equal(DOM_MOUSE_DEFAULT, "button");
  assert.equal(domMouseOf("button"), "button");
  assert.equal(domMouseOf("column"), "column");
  for (const junk of [null, undefined, "", "Button", 1, {}]) assert.equal(domMouseOf(junk), null, String(junk));
});

test("a row's zone: at the best ask and over it is above, at the best bid and under it is below, between is inside", () => {
  assert.equal(domZone(3050.2, BOOK), "above");
  assert.equal(domZone(3050.21, BOOK), "above");
  assert.equal(domZone(3050.19, BOOK), "inside");
  assert.equal(domZone(3050.11, BOOK), "inside");
  assert.equal(domZone(3050.1, BOOK), "below");
  assert.equal(domZone(3050.09, BOOK), "below");
  /* An empty side takes nothing. */
  assert.equal(domZone(9_999, { bid: 3050.1, ask: null }), "inside");
  assert.equal(domZone(1, { bid: null, ask: 3050.2 }), "inside");
});

test("button = side: the left button buys — under the best ask it rests, at the best ask and over it takes", () => {
  assert.deepEqual(domIntent(press({ price: 3050.19 }), BOOK), { act: "order", side: "buy", how: "limit", price: 3050.19 });
  assert.deepEqual(domIntent(press({ price: 3050.2 }), BOOK), { act: "order", side: "buy", how: "market", price: 3050.2 });
  assert.deepEqual(domIntent(press({ price: 3049 }), BOOK), { act: "order", side: "buy", how: "limit", price: 3049 });
  assert.deepEqual(domIntent(press({ price: 3060 }), BOOK), { act: "order", side: "buy", how: "market", price: 3060 });
  /* The column under the pointer does not matter in this school: the button picks the side. */
  assert.deepEqual(domIntent(press({ price: 3049, column: "sell" }), BOOK), { act: "order", side: "buy", how: "limit", price: 3049 });
});

test("button = side: the right button sells — over the best bid it rests, at the best bid and under it takes", () => {
  const right = (price) => domIntent(press({ button: "right", price }), BOOK);
  assert.deepEqual(right(3050.11), { act: "order", side: "sell", how: "limit", price: 3050.11 });
  assert.deepEqual(right(3050.1), { act: "order", side: "sell", how: "market", price: 3050.1 });
  assert.deepEqual(right(3051), { act: "order", side: "sell", how: "limit", price: 3051 });
  assert.deepEqual(right(3040), { act: "order", side: "sell", how: "market", price: 3040 });
  /* Shift changes nothing in this school. */
  assert.deepEqual(domIntent(press({ button: "right", price: 3051, shift: true }), BOOK), { act: "order", side: "sell", how: "limit", price: 3051 });
});

test("button = side: the wheel cancels both sides of the row; V makes either button a stop; C a take-profit or stop-loss", () => {
  assert.deepEqual(domIntent(press({ button: "middle", column: "buy" }), BOOK), { act: "cancel", side: null });
  assert.deepEqual(domIntent(press({ held: "stop", price: 3060 }), BOOK), { act: "order", side: "buy", how: "stop", price: 3060 });
  assert.deepEqual(domIntent(press({ held: "stop", button: "right", price: 3040 }), BOOK), { act: "order", side: "sell", how: "stop", price: 3040 });
  assert.deepEqual(domIntent(press({ held: "exit", price: 3060 }), BOOK), { act: "exit", price: 3060 });
  assert.deepEqual(domIntent(press({ held: "exit", button: "right", price: 3040 }), BOOK), { act: "exit", price: 3040 });
  /* The wheel cancels even with a key held. */
  assert.deepEqual(domIntent(press({ button: "middle", held: "stop" }), BOOK), { act: "cancel", side: null });
});

test("column = side: a click in a column is a post-only limit there, Shift at the market, V a stop; right and wheel cancel", () => {
  const col = (over) => domIntent(press({ mouse: "column", ...over }), BOOK);
  assert.deepEqual(col({ column: "buy", price: 3049 }), { act: "order", side: "buy", how: "limit", price: 3049 });
  assert.deepEqual(col({ column: "sell", price: 3051 }), { act: "order", side: "sell", how: "limit", price: 3051 });
  /* The zone does not turn a click into a take in this school: a crossing limit is refused later, by `domOrder`. */
  assert.deepEqual(col({ column: "buy", price: 3060 }), { act: "order", side: "buy", how: "limit", price: 3060 });
  assert.deepEqual(col({ column: "buy", price: 3060, shift: true }), { act: "order", side: "buy", how: "market", price: 3060 });
  assert.deepEqual(col({ column: "sell", price: 3040, held: "stop" }), { act: "order", side: "sell", how: "stop", price: 3040 });
  assert.deepEqual(col({ column: "buy", held: "exit", price: 3060 }), { act: "exit", price: 3060 });
  assert.deepEqual(col({ button: "right", column: "buy" }), { act: "cancel", side: "buy" });
  assert.deepEqual(col({ button: "right", column: null }), { act: "cancel", side: null });
  assert.deepEqual(col({ button: "middle", column: "sell" }), { act: "cancel", side: "sell" });
  assert.deepEqual(col({ column: null }), { act: "none" });
});

test("an order from a press: a limit that would take is refused, a market is counted at the best it meets", () => {
  const order = (over) => domOrder({ side: "buy", how: "limit", price: 3049.5, book: BOOK, volume: USD100, szDecimals: ETH, ...over });
  assert.deepEqual(order({}), { kind: "limit", side: "buy", price: 3049.5, size: "0.0327" });
  assert.deepEqual(order({ price: 3050.19 }), { kind: "limit", side: "buy", price: 3050.19, size: "0.0327" });
  assert.deepEqual(order({ price: 3050.2 }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(order({ side: "sell", price: 3050.11 }), { kind: "limit", side: "sell", price: 3050.11, size: "0.0327" });
  assert.deepEqual(order({ side: "sell", price: 3050.1 }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(order({ how: "market", price: 3060 }), { kind: "market", side: "buy", price: 3050.2, size: "0.0327" });
  assert.deepEqual(order({ how: "market", side: "sell", price: 3040 }), { kind: "market", side: "sell", price: 3050.1, size: "0.0327" });
  assert.deepEqual(order({ how: "market", book: { ...BOOK, ask: null } }), { kind: "refuse", reason: "NO_PRICE" });
});

test("a stop waits beyond the price: a buy stop strictly over the best ask, a sell stop strictly under the best bid", () => {
  const stop = (side, price) => domOrder({ side, how: "stop", price, book: BOOK, volume: USD100, szDecimals: ETH });
  assert.deepEqual(stop("buy", 3050.3), { kind: "stop", side: "buy", price: 3050.3, size: "0.0327" });
  assert.deepEqual(stop("buy", 3050.2), { kind: "refuse", reason: "STOP_SIDE" });
  assert.deepEqual(stop("buy", 3049), { kind: "refuse", reason: "STOP_SIDE" });
  assert.deepEqual(stop("sell", 3050), { kind: "stop", side: "sell", price: 3050, size: "0.0327" });
  assert.deepEqual(stop("sell", 3050.1), { kind: "refuse", reason: "STOP_SIDE" });
  assert.deepEqual(stop("sell", 3051), { kind: "refuse", reason: "STOP_SIDE" });
  /* No ask to wait over: no buy stop. */
  assert.deepEqual(domOrder({ side: "buy", how: "stop", price: 3060, book: { ...BOOK, ask: null }, volume: USD100, szDecimals: ETH }), { kind: "refuse", reason: "STOP_SIDE" });
});

test("an order from a press waits for the market's lot and a live, young book; once the requests are at the reserve, nothing opens", () => {
  const base = { side: "buy", how: "limit", price: 3049, book: BOOK, volume: USD100, szDecimals: ETH };
  assert.deepEqual(domOrder({ ...base, szDecimals: null }), { kind: "refuse", reason: "NO_MARKET" });
  assert.deepEqual(domOrder({ ...base, book: null }), { kind: "refuse", reason: "NO_BOOK" });
  assert.deepEqual(domOrder({ ...base, book: { ...BOOK, live: false } }), { kind: "refuse", reason: "NO_BOOK" });
  assert.equal(domOrder({ ...base, book: { ...BOOK, ageMs: DOM_LIMIT_MS } }).kind, "limit");
  assert.deepEqual(domOrder({ ...base, book: { ...BOOK, ageMs: DOM_LIMIT_MS + 1 } }), { kind: "refuse", reason: "STALE" });
  assert.equal(domOrder({ ...base, budget: { left: DOM_BUDGET_RESERVE + 1, tone: "low" } }).kind, "limit");
  assert.deepEqual(domOrder({ ...base, budget: { left: DOM_BUDGET_RESERVE, tone: "out" } }), { kind: "refuse", reason: "BUDGET" });
});

test("the ceiling of one click: at it the order goes, a cent over it nothing does", () => {
  const base = { side: "buy", how: "limit", book: BOOK, szDecimals: 2 };
  /* 1 coin at 100 is $100 exactly. */
  assert.equal(domOrder({ ...base, price: 100, volume: { unit: "coin", amount: 1 }, capUsd: 100 }).kind, "limit");
  assert.deepEqual(domOrder({ ...base, price: 100.01, volume: { unit: "coin", amount: 1 }, capUsd: 100 }), { kind: "refuse", reason: "CAP" });
  assert.equal(DOM_CAP_DEFAULT, 2_500);
  assert.equal(domCapOf("5000"), 5_000);
  assert.equal(domCapOf(10), 10);
  assert.equal(domCapOf(9), DOM_CAP_DEFAULT);
  assert.equal(domCapOf(1_000_001), DOM_CAP_DEFAULT);
  assert.equal(domCapOf("x"), DOM_CAP_DEFAULT);
});

test("working volumes: dollars or coins, cut to the lot, never under Hyperliquid's $10", () => {
  assert.deepEqual(DOM_VOLUMES_USD, [50, 100, 250, 500, 1_000]);
  assert.equal(DOM_VOLUMES_USD[DOM_VOLUME_ACTIVE], 100);
  assert.equal(domVolumeSize({ unit: "usd", amount: 100 }, 3050, ETH), "0.0327");
  assert.equal(domVolumeSize({ unit: "coin", amount: 0.12345 }, 3050, ETH), "0.1234");
  /* $10 at the edge: 0.0033 ETH at 3,050 is $10.07; 0.0032 is $9.76. */
  assert.equal(domVolumeSize({ unit: "coin", amount: 0.0033 }, 3050, ETH), "0.0033");
  assert.equal(domVolumeSize({ unit: "coin", amount: 0.0032 }, 3050, ETH), null);
  assert.equal(domVolumeSize({ unit: "usd", amount: 9 }, 3050, ETH), null);
  assert.equal(domVolumeSize({ unit: "coin", amount: 0 }, 3050, ETH), null);
  assert.deepEqual(domOrder({ side: "buy", how: "limit", price: 3049, book: BOOK, volume: { unit: "coin", amount: 0.003 }, szDecimals: ETH }), { kind: "refuse", reason: "MINIMUM" });
  /* Coins a device switches to: two figures, at least one lot. */
  assert.deepEqual(domCoinVolumes([50, 100, 250, 500, 1_000], 3050, ETH), [0.016, 0.032, 0.081, 0.16, 0.32]);
  assert.deepEqual(domCoinVolumes([50], 100_000, 5), [0.0005]);
  assert.deepEqual(domCoinVolumes([10], 100_000, 2), [0.01], "never under one lot");
  /* Kept volumes: five positive numbers, or the defaults. */
  assert.deepEqual(domVolumesOf([1, 2, 3, 4, 5]), [1, 2, 3, 4, 5]);
  assert.deepEqual(domVolumesOf([1, 2, 3, 4]), DOM_VOLUMES_USD);
  assert.deepEqual(domVolumesOf([1, 2, 3, 4, 0]), DOM_VOLUMES_USD);
  assert.deepEqual(domVolumesOf([1, 2, 3, 4, 2_000_000]), DOM_VOLUMES_USD);
  assert.deepEqual(domVolumesOf("junk"), DOM_VOLUMES_USD);
});

test("the address's requests: left is the cap and the reserve less what was used and sent since; low under the warning, out at the reserve", () => {
  assert.equal(domBudget(null), null);
  assert.deepEqual(domBudget({ cap: 10_000, used: 0 }), { left: 10_000, tone: "ok" });
  assert.deepEqual(domBudget({ cap: 10_000, used: 3_000, surplus: 500 }, 1_000), { left: 6_500, tone: "ok" });
  assert.deepEqual(domBudget({ cap: 10_000, used: 10_000 - DOM_BUDGET_WARN }), { left: DOM_BUDGET_WARN, tone: "ok" });
  assert.deepEqual(domBudget({ cap: 10_000, used: 10_000 - DOM_BUDGET_WARN + 1 }), { left: DOM_BUDGET_WARN - 1, tone: "low" });
  assert.deepEqual(domBudget({ cap: 10_000, used: 10_000 - DOM_BUDGET_RESERVE - 1 }), { left: DOM_BUDGET_RESERVE + 1, tone: "low" });
  assert.deepEqual(domBudget({ cap: 10_000, used: 10_000 - DOM_BUDGET_RESERVE }), { left: DOM_BUDGET_RESERVE, tone: "out" });
  assert.deepEqual(domBudget({ cap: 10_000, used: 12_000 }), { left: 0, tone: "out" });
  assert.deepEqual(domBudget({ cap: 10_000, used: 0 }, -5), { left: 10_000, tone: "ok" }, "a count never adds requests");
});

test("a move waits for a live book and stops at the reserve; a cancel takes limits and stops of the side", () => {
  const order = { oid: 7, side: "buy", price: 3049 };
  assert.deepEqual(domDrop({ order, to: 3048, book: BOOK, step: 0.1, budget: { left: 150, tone: "out" } }), { kind: "refuse", reason: "BUDGET" });
  assert.deepEqual(domDrop({ order, to: 3048, book: BOOK, step: 0.1, budget: { left: 1_500, tone: "low" } }), { kind: "move", oid: 7, price: 3048 });
  const mine = domMine(
    [
      { oid: 1, side: "buy", price: 3049, size: 0.1 },
      { oid: 2, side: "buy", price: 3049, size: 0.1, kind: "stop" },
      { oid: 3, side: "sell", price: 3049, size: 0.2, kind: "stop" },
    ],
    0.1,
  );
  const row = mine.get(30490);
  assert.deepEqual(row.buyOids, [1], "a stop is not a limit to drag");
  assert.deepEqual(row.stops, { buy: 0.1, sell: 0.2, buyOids: [2], sellOids: [3] });
  assert.deepEqual(domCancel(row, "buy"), [1, 2]);
  assert.deepEqual(domCancel(row, "sell"), [3]);
  assert.deepEqual(domCancel(row, null), [1, 2, 3]);
});

test("one gesture: a limit, an order at the market and a stop at the same row are three presses", () => {
  const limit = pressKey("buy", 3049, "limit");
  const market = pressKey("buy", 3049, "market");
  const stop = pressKey("buy", 3049, "stop");
  assert.equal(limit, pressKey("buy", 3049, false));
  assert.equal(market, pressKey("buy", 3049, true));
  assert.equal(new Set([limit, market, stop]).size, 3);
  assert.equal(isRepeat({ key: stop, at: 0 }, limit, 10), false);
  assert.equal(isRepeat({ key: stop, at: 0 }, stop, 10), true);
});

test("C and a click: over the price a long's take-profit and a short's stop; under it the other way; at the price nothing", () => {
  const long = { size: 1, entry: 3000, liquidation: 2700 };
  const short = { size: -1, entry: 3100, liquidation: 3400 };
  assert.deepEqual(domExit({ price: 3050.3, position: long, book: BOOK }), { kind: "exit", exit: "tp", price: 3050.3 });
  assert.deepEqual(domExit({ price: 3050.2, position: long, book: BOOK }), { kind: "refuse", reason: "AT_PRICE" });
  assert.deepEqual(domExit({ price: 3050.1, position: long, book: BOOK }), { kind: "refuse", reason: "AT_PRICE" });
  assert.deepEqual(domExit({ price: 3050, position: long, book: BOOK }), { kind: "exit", exit: "sl", price: 3050 });
  assert.deepEqual(domExit({ price: 3050.3, position: short, book: BOOK }), { kind: "exit", exit: "sl", price: 3050.3 });
  assert.deepEqual(domExit({ price: 3050, position: short, book: BOOK }), { kind: "exit", exit: "tp", price: 3050 });
  /* A stop at or past the liquidation would come too late. */
  assert.deepEqual(domExit({ price: 2700.1, position: long, book: BOOK }), { kind: "exit", exit: "sl", price: 2700.1 });
  assert.deepEqual(domExit({ price: 2700, position: long, book: BOOK }), { kind: "refuse", reason: "PAST_LIQUIDATION" });
  assert.deepEqual(domExit({ price: 3399.9, position: short, book: BOOK }), { kind: "exit", exit: "sl", price: 3399.9 });
  assert.deepEqual(domExit({ price: 3400, position: short, book: BOOK }), { kind: "refuse", reason: "PAST_LIQUIDATION" });
  /* No position, no book: nothing. An old book still says which side of the price a row is on. */
  assert.deepEqual(domExit({ price: 3060, position: null, book: BOOK }), { kind: "refuse", reason: "NO_POSITION" });
  assert.deepEqual(domExit({ price: 3060, position: { ...long, size: 0 }, book: BOOK }), { kind: "refuse", reason: "NO_POSITION" });
  assert.deepEqual(domExit({ price: 3060, position: long, book: null }), { kind: "refuse", reason: "NO_BOOK" });
  /* After a drop the price may have gone past the row: an old or dead book sets no take-profit and no stop-loss. */
  assert.deepEqual(domExit({ price: 3060, position: long, book: { ...BOOK, ageMs: 60_000 } }), { kind: "refuse", reason: "STALE" });
  assert.deepEqual(domExit({ price: 3060, position: long, book: { ...BOOK, live: false } }), { kind: "refuse", reason: "NO_BOOK" });
});

test("an exit dragged: moved on its side of the price; past the price, onto its own row or past the liquidation, not", () => {
  const long = { size: 1, entry: 3000, liquidation: 2700 };
  const tp = { kind: "tp", price: 3060 };
  const sl = { kind: "sl", price: 3000 };
  assert.deepEqual(domExitDrop({ exit: tp, to: 3070, position: long, book: BOOK, step: 0.1 }), { kind: "move", price: 3070 });
  assert.deepEqual(domExitDrop({ exit: tp, to: 3050.3, position: long, book: BOOK, step: 0.1 }), { kind: "move", price: 3050.3 });
  assert.deepEqual(domExitDrop({ exit: tp, to: 3050.2, position: long, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(domExitDrop({ exit: tp, to: 3040, position: long, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(domExitDrop({ exit: tp, to: 3060.04, position: long, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "SAME" });
  assert.deepEqual(domExitDrop({ exit: sl, to: 2900, position: long, book: BOOK, step: 0.1 }), { kind: "move", price: 2900 });
  assert.deepEqual(domExitDrop({ exit: sl, to: 3050.1, position: long, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(domExitDrop({ exit: sl, to: 2700, position: long, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "PAST_LIQUIDATION" });
  assert.deepEqual(domExitDrop({ exit: sl, to: 2900, position: null, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "NO_POSITION" });
});

test("a confirmation asks the book again: gone old, now crossing, or a stop now on the wrong side — refused", () => {
  const limit = { kind: "limit", side: "buy", price: 3050.1, size: "0.0327" };
  assert.equal(domRecheck(limit, BOOK), null);
  assert.equal(domRecheck(limit, { ...BOOK, ageMs: DOM_LIMIT_MS + 1 }), "STALE");
  assert.equal(domRecheck(limit, null), "NO_BOOK");
  assert.equal(domRecheck(limit, { ...BOOK, bid: 3049.9, ask: 3050.1 }), "CROSSES");
  const market = { kind: "market", side: "buy", price: 3050.2, size: "0.0327" };
  assert.equal(domRecheck(market, { ...BOOK, bid: 3060, ask: 3060.1 }), null, "a market order takes whatever the price");
  assert.equal(domRecheck(market, { ...BOOK, live: false }), "NO_BOOK");
  const stop = { kind: "stop", side: "buy", price: 3051, size: "0.0327" };
  assert.equal(domRecheck(stop, BOOK), null);
  assert.equal(domRecheck(stop, { ...BOOK, bid: 3050.9, ask: 3051 }), "STOP_SIDE");
  const sellStop = { kind: "stop", side: "sell", price: 3049, size: "0.0327" };
  assert.equal(domRecheck(sellStop, BOOK), null);
  assert.equal(domRecheck(sellStop, { ...BOOK, bid: 3049, ask: 3049.1 }), "STOP_SIDE");
});

test("the column school's click keeps its rules through the new order", () => {
  assert.deepEqual(domClick({ side: "buy", price: 3049.5, shift: false, book: BOOK, usd: 100, szDecimals: ETH }), { kind: "limit", side: "buy", price: 3049.5, size: "0.0327" });
  assert.deepEqual(domClick({ side: "buy", price: 3000, shift: true, book: BOOK, usd: 100, szDecimals: ETH }), { kind: "market", side: "buy", price: 3050.2, size: "0.0327" });
  assert.deepEqual(domClick({ side: "sell", price: 3050.1, shift: false, book: BOOK, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "CROSSES" });
});

test("the ruler: from the best ask at it and over it, from the best bid at it and under it, from the middle between", () => {
  const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-9, `${value} vs ${expected}`);
  const up = domRuler(3080.7, BOOK);
  near(up.delta, 30.5);
  near(up.pct, (30.5 / 3050.2) * 100);
  near(domRuler(3050.2, BOOK).delta, 0);
  const down = domRuler(3020, BOOK);
  near(down.delta, -30.1);
  near(down.pct, (-30.1 / 3050.1) * 100);
  near(domRuler(3050.1, BOOK).delta, 0);
  near(domRuler(3050.15, BOOK).delta, 0);
  near(domRuler(3060, { bid: null, ask: 3050 }).delta, 10);
  assert.equal(domRuler(0, BOOK), null);
  assert.equal(domRuler(3050, { bid: null, ask: null }), null);
});

test("densities: two thresholds in dollars, at each one it counts; a market starts from its own book", () => {
  const t = [100_000, 500_000];
  assert.equal(domDensity(99_999, t), 0);
  assert.equal(domDensity(100_000, t), 1);
  assert.equal(domDensity(499_999, t), 1);
  assert.equal(domDensity(500_000, t), 2);
  assert.equal(domDensity(null, t), 0);
  assert.equal(domDensity(1e9, null), 0);
  assert.deepEqual(domDensityAuto([10_000, 20_000, 30_000, 40_000, 50_000]), [100_000, 500_000]);
  assert.deepEqual(domDensityAuto([7_000, 7_000, 7_000]), [25_000, 100_000]);
  assert.equal(domDensityAuto([1, 2]), null);
  assert.deepEqual(domDensityOf([10, 20]), [10, 20]);
  assert.equal(domDensityOf([20, 10]), null);
  assert.equal(domDensityOf([0, 10]), null);
  assert.equal(domDensityOf("x"), null);
});

test("the foot of the ladder: P&L after the closing fee and funding, the same in percent of the entry's cost, the distance in ticks — the same for a short", () => {
  const long = { size: 2, entry: 3000, liquidation: 2700, fundingPaid: 1 };
  const at = domFigures(long, 3030, 0.00045, 0.1);
  const pnl = 60 - 2 * 3030 * 0.00045 - 1;
  assert.ok(Math.abs(at.pnl - pnl) < 1e-9);
  assert.ok(Math.abs(at.pct - (pnl / 6000) * 100) < 1e-9, "percent on the dollars' own count");
  assert.equal(at.points, 300);
  const short = domFigures({ size: -2, entry: 3000, liquidation: 3300 }, 3030, 0, 0.1);
  assert.equal(short.pnl, -60);
  assert.ok(Math.abs(short.pct + 1) < 1e-9);
  assert.equal(short.points, -300);
  assert.equal(domFigures(null, 3030, 0, 0.1), null);
  assert.equal(domFigures(long, 3030, 0, 0).points, null);
});

test("a key at the best price: a buy rests on the best bid, a sell on the best ask; an empty side has none", async () => {
  const { domBestPrice } = await import("./dom.ts");
  assert.equal(domBestPrice("buy", BOOK), 3050.1);
  assert.equal(domBestPrice("sell", BOOK), 3050.2);
  assert.equal(domBestPrice("buy", { bid: null, ask: 3050.2 }), null);
  assert.equal(domBestPrice("sell", null), null);
  /* Resting on the best price never crosses. */
  assert.equal(domOrder({ side: "buy", how: "limit", price: domBestPrice("buy", BOOK), book: BOOK, volume: USD100, szDecimals: ETH }).kind, "limit");
  assert.equal(domOrder({ side: "sell", how: "limit", price: domBestPrice("sell", BOOK), book: BOOK, volume: USD100, szDecimals: ETH }).kind, "limit");
});
