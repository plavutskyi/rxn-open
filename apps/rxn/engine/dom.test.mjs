import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  DOM_LIMIT_MS,
  DOM_REPEAT_MS,
  DOM_SIZE_DEFAULT,
  DOM_SIZES,
  bookRefusal,
  crosses,
  domCancel,
  domClick,
  domDrop,
  domMarks,
  domMine,
  domPnl,
  domSize,
  domSizeOf,
  isRepeat,
  pressKey,
  rowKey,
} from "./dom.ts";

/** ETH around 3,050 at a tenth's tick, a book 120 ms old. */
const BOOK = { bid: 3050.1, ask: 3050.2, ageMs: 120, limitMs: DOM_LIMIT_MS, live: true };
const ETH = 4;

test("a click on a side rests a post-only limit there, worth the ladder's size", () => {
  const buy = domClick({ side: "buy", price: 3049.5, shift: false, book: BOOK, usd: 100, szDecimals: ETH });
  assert.deepEqual(buy, { kind: "limit", side: "buy", price: 3049.5, size: "0.0327" });
  const sell = domClick({ side: "sell", price: 3051, shift: false, book: BOOK, usd: 250, szDecimals: ETH });
  assert.deepEqual(sell, { kind: "limit", side: "sell", price: 3051, size: "0.0819" });
  /* Joining the best bid or the best ask rests: it does not take. */
  assert.equal(domClick({ side: "buy", price: 3050.1, shift: false, book: BOOK, usd: 100, szDecimals: ETH }).kind, "limit");
  assert.equal(domClick({ side: "sell", price: 3050.2, shift: false, book: BOOK, usd: 100, szDecimals: ETH }).kind, "limit");
});

test("a limit that would take at once is refused: Shift is the way to take", () => {
  assert.deepEqual(domClick({ side: "buy", price: 3050.2, shift: false, book: BOOK, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(domClick({ side: "buy", price: 3060, shift: false, book: BOOK, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(domClick({ side: "sell", price: 3050.1, shift: false, book: BOOK, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "CROSSES" });
  assert.equal(crosses("buy", 3050.19, BOOK), false);
  assert.equal(crosses("sell", 3050.11, BOOK), false);
  /* An empty side never makes a limit take. */
  assert.equal(crosses("buy", 9999, { bid: 1, ask: null }), false);
});

test("Shift and a click is an order at the market, its size counted at the best price it meets", () => {
  const buy = domClick({ side: "buy", price: 3000, shift: true, book: BOOK, usd: 100, szDecimals: ETH });
  assert.deepEqual(buy, { kind: "market", side: "buy", price: 3050.2, size: "0.0327" });
  const sell = domClick({ side: "sell", price: 3100, shift: true, book: BOOK, usd: 100, szDecimals: ETH });
  assert.deepEqual(sell, { kind: "market", side: "sell", price: 3050.1, size: "0.0327" });
  assert.deepEqual(domClick({ side: "buy", price: 3000, shift: true, book: { ...BOOK, ask: null }, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "NO_PRICE" });
});

test("nothing is placed from a book that is not live or older than the limit for orders", () => {
  for (const shift of [false, true]) {
    assert.deepEqual(domClick({ side: "buy", price: 3049, shift, book: null, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "NO_BOOK" });
    assert.deepEqual(domClick({ side: "buy", price: 3049, shift, book: { ...BOOK, live: false }, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "NO_BOOK" });
    assert.deepEqual(domClick({ side: "buy", price: 3049, shift, book: { ...BOOK, ageMs: null }, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "NO_BOOK" });
    assert.deepEqual(domClick({ side: "buy", price: 3049, shift, book: { ...BOOK, ageMs: DOM_LIMIT_MS + 1 }, usd: 100, szDecimals: ETH }), { kind: "refuse", reason: "STALE" });
  }
  /* At the limit itself the book still counts. */
  assert.equal(bookRefusal({ ...BOOK, ageMs: DOM_LIMIT_MS }), null);
  assert.equal(DOM_LIMIT_MS, 1_000, "a second, as the desk's keys keep it");
});

test("a size under Hyperliquid's $10 once cut to the lot is refused", () => {
  assert.deepEqual(domClick({ side: "buy", price: 3049, shift: false, book: BOOK, usd: 5, szDecimals: ETH }), { kind: "refuse", reason: "MINIMUM" });
  /* $10.40 at 104 with whole coins is one coin: $104 is over the minimum; $10 at 3,049 with 2 decimals cuts to 0.00 — none. */
  assert.equal(domSize(10.4, 104, 0), null, "0.1 coin cut to 0 whole coins");
  assert.equal(domSize(10, 3049, 2), null);
  assert.equal(domSize(100, 3049, 2), "0.03");
  assert.equal(domSize(100, 0, 2), null);
  assert.equal(domSize(Number.NaN, 3049, 2), null);
});

test("a drag moves the person's order to the row it is let go on; a drop where it would take, or on its own row, does not", () => {
  const order = { oid: 7, side: "buy", price: 3049.5 };
  assert.deepEqual(domDrop({ order, to: 3048, book: BOOK, step: 0.1 }), { kind: "move", oid: 7, price: 3048 });
  assert.deepEqual(domDrop({ order, to: 3049.5, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "SAME" });
  assert.deepEqual(domDrop({ order, to: 3050.2, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(domDrop({ order: { oid: 8, side: "sell", price: 3052 }, to: 3050.1, book: BOOK, step: 0.1 }), { kind: "refuse", reason: "CROSSES" });
  assert.deepEqual(domDrop({ order, to: 3048, book: { ...BOOK, ageMs: 5_000 }, step: 0.1 }), { kind: "refuse", reason: "STALE" });
  /* At a coarser step a buy is drawn on the step under its price: a drop there is its own row, the step over it is not. */
  assert.deepEqual(domDrop({ order, to: 3049, book: BOOK, step: 1 }), { kind: "refuse", reason: "SAME" });
  assert.deepEqual(domDrop({ order, to: 3050, book: { ...BOOK, ask: 3051 }, step: 1 }), { kind: "move", oid: 7, price: 3050 });
});

test("one gesture is one order: the same row and side again too soon, or while its order flies, places nothing", () => {
  const key = pressKey("buy", 3049.5, false);
  assert.equal(isRepeat(null, key, 1_000), false);
  assert.equal(isRepeat({ key, at: 1_000 }, key, 1_000 + DOM_REPEAT_MS - 1), true, "a double click");
  assert.equal(isRepeat({ key, at: 1_000 }, key, 1_000 + DOM_REPEAT_MS), false, "a second deliberate click");
  assert.equal(isRepeat({ key, at: 1_000 }, pressKey("buy", 3049.4, false), 1_001), false, "another row is another order");
  assert.equal(isRepeat({ key, at: 1_000 }, pressKey("buy", 3049.5, true), 1_001), false, "a limit and the market are two gestures");
  assert.equal(isRepeat(null, key, 9_999, new Set([key])), true, "its order is still on its way");
  assert.equal(isRepeat({ key, at: 2_000 }, key, 1_000), false, "a clock that ran back is no repeat");
});

test("the person's resting limits stand on the row of their bucket: a buy on the step under, a sell on the step over", () => {
  const orders = [
    { oid: 1, side: "buy", price: 3049.5, size: 0.1 },
    { oid: 2, side: "buy", price: 3049.5, size: 0.2 },
    { oid: 3, side: "sell", price: 3051.3, size: 0.05 },
    { oid: 4, side: "buy", price: 3051.3, size: 0.01 },
    { oid: 5, side: "sell", price: 0, size: 1 },
  ];
  const fine = domMine(orders, 0.1);
  const at = (price, step) => fine.get(rowKey(price, step));
  assert.equal(at(3049.5, 0.1).buy.toFixed(4), "0.3000");
  assert.deepEqual(at(3049.5, 0.1).buyOids, [1, 2]);
  assert.deepEqual(at(3051.3, 0.1).sellOids, [3]);
  assert.deepEqual(at(3051.3, 0.1).buyOids, [4]);
  assert.equal(fine.size, 2, "an order at no price stands nowhere");
  const coarse = domMine(orders, 10);
  assert.deepEqual(coarse.get(rowKey(3040, 10)).buyOids, [1, 2], "3,049.5 at a step of 10 is the 3,040 row");
  assert.deepEqual(coarse.get(rowKey(3060, 10)).sellOids, [3], "3,051.3 sells on the 3,060 row");
  assert.deepEqual(coarse.get(rowKey(3050, 10)).buyOids, [4]);
});

test("a right click cancels the row's orders on its side, or both on the price itself", () => {
  const mine = { buy: 0.3, sell: 0.05, buyOids: [1, 2], sellOids: [3] };
  assert.deepEqual(domCancel(mine, "buy"), [1, 2]);
  assert.deepEqual(domCancel(mine, "sell"), [3]);
  assert.deepEqual(domCancel(mine, null), [1, 2, 3]);
  assert.deepEqual(domCancel(undefined, "buy"), []);
});

test("the position's prices stand on their rows, and closing it at a row says what it makes after the fee and funding", () => {
  const long = { size: 0.5, entry: 3000, liquidation: 2500, fundingPaid: 1.5 };
  const marks = domMarks(long, [{ kind: "tp", price: 3100 }, { kind: "sl", price: 2950 }], 0.1);
  assert.deepEqual(marks.get(rowKey(3000, 0.1)), ["entry"]);
  assert.deepEqual(marks.get(rowKey(2500, 0.1)), ["liquidation"]);
  assert.deepEqual(marks.get(rowKey(3100, 0.1)), ["tp"]);
  assert.deepEqual(marks.get(rowKey(2950, 0.1)), ["sl"]);
  assert.equal(domMarks({ ...long, size: 0 }, [], 0.1).size, 0, "no position, no entry");
  /* 0.5 × (3,100 − 3,000) = 50, less 0.5 × 3,100 × 0.00045 = 0.6975, less 1.5 of funding. */
  assert.equal(domPnl(long, 3100, 0.00045).toFixed(4), "47.8025");
  const short = { size: -0.5, entry: 3000, liquidation: 3500, fundingPaid: -1 };
  assert.equal(domPnl(short, 2900, 0).toFixed(2), "51.00", "received funding adds");
  assert.equal(domPnl(null, 3000, 0), null);
  assert.equal(domPnl({ ...long, entry: null }, 3000, 0), null);
});

test("the ladder's size: one it offers, or a typed one in whole dollars from $10; anything else is the default", () => {
  assert.ok(DOM_SIZES.includes(DOM_SIZE_DEFAULT));
  assert.equal(domSizeOf(250), 250);
  assert.equal(domSizeOf("1000"), 1000);
  assert.equal(domSizeOf(42.4), 42);
  assert.equal(domSizeOf(9), DOM_SIZE_DEFAULT);
  assert.equal(domSizeOf(5_000_000), DOM_SIZE_DEFAULT);
  assert.equal(domSizeOf("x"), DOM_SIZE_DEFAULT);
  assert.equal(domSizeOf(null), DOM_SIZE_DEFAULT);
});

test("the ladder's rules import Hyperliquid's market rules alone: the page reaches nothing of signing through them", () => {
  const source = readFileSync(new URL("./dom.ts", import.meta.url), "utf8");
  const imports = [...source.matchAll(/^import[^"']*["']([^"']+)["']/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ["./market.ts"]);
});
