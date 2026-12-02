import assert from "node:assert/strict";
import test from "node:test";

import { BOOK_DEPTH, DEEP_GROUPINGS, deepBook, deepGrouping, deepSide, deepStep, deepWire, fullSide, isDeepGrouping, isDeepMessage, rowGrouping, tailGrouping } from "./book-depth.ts";

/* BTC near 97,123: a perpetual of five lot decimals — a whole dollar is its tick. */
const BTC = { kind: "perp", szDecimals: 5 };
const lvl = (price, size = 1) => ({ price, size });
const range = (from, count, by) => Array.from({ length: count }, (_, i) => lvl(from + i * by));

test("the groupings coarser than the tick, as the socket asks for them", () => {
  assert.deepEqual([...DEEP_GROUPINGS], ["5", "5x2", "5x5", "4", "3", "2"]);
  assert.deepEqual(deepWire("4"), { nSigFigs: 4, mantissa: null });
  assert.deepEqual(deepWire("5x5"), { nSigFigs: 5, mantissa: 5 });
  assert.equal(isDeepGrouping("full"), false);
  assert.equal(isDeepGrouping("3"), true);
});

test("a grouping's step: its significant figures at the price, never finer than the tick", () => {
  assert.equal(deepStep(97_123, "5", BTC.kind, BTC.szDecimals), 1);
  assert.equal(deepStep(97_123, "5x2", BTC.kind, BTC.szDecimals), 2);
  assert.equal(deepStep(97_123, "5x5", BTC.kind, BTC.szDecimals), 5);
  assert.equal(deepStep(97_123, "4", BTC.kind, BTC.szDecimals), 10);
  assert.equal(deepStep(97_123, "3", BTC.kind, BTC.szDecimals), 100);
  assert.equal(deepStep(97_123, "2", BTC.kind, BTC.szDecimals), 1_000);
  /* A spot pair at 0.5, no lot decimals: eight price decimals, five figures — a tick of 0.00001. */
  assert.equal(deepStep(0.5, "5", "spot", 0), 0.00001);
  assert.equal(deepStep(0.5, "4", "spot", 0), 0.0001);
  assert.equal(deepStep(0, "4", "spot", 0), 0);
});

test("which grouping a book asks for: the finest whose twenty levels reach as far as it shows", () => {
  /* Twenty ticks reach $20: a book that shows ±$10 needs no other book. */
  assert.equal(deepGrouping({ price: 97_123, reach: 10, ...BTC }), null);
  assert.equal(deepGrouping({ price: 97_123, reach: 20, ...BTC }), null);
  assert.equal(deepGrouping({ price: 97_123, reach: 40, ...BTC }), "5x2");
  assert.equal(deepGrouping({ price: 97_123, reach: 80, ...BTC }), "5x5");
  assert.equal(deepGrouping({ price: 97_123, reach: 150, ...BTC }), "4");
  assert.equal(deepGrouping({ price: 97_123, reach: 1_500, ...BTC }), "3");
  /* Further than any grouping reaches: the coarsest there is. */
  assert.equal(deepGrouping({ price: 97_123, reach: 1e9, ...BTC }), "2");
  assert.equal(deepGrouping({ price: 0, reach: 80, ...BTC }), null);
  assert.equal(deepGrouping({ price: 97_123, reach: 0, ...BTC }), null);
});

test("a ladder's rows: the venue's own grouping of the row's step, so every row is a level it gives", () => {
  /* Rows of one tick: nothing of the venue's is finer — the finest grouping that reaches what the rows show. */
  assert.equal(rowGrouping({ price: 97_123, rowStep: 1, reach: 18, ...BTC }), null, "twenty ticks already reach");
  assert.equal(rowGrouping({ price: 97_123, rowStep: 1, reach: 40, ...BTC }), "5x2");
  assert.equal(rowGrouping({ price: 97_123, rowStep: 1, reach: 47, ...BTC }), "5x5");
  /* Rows of 2, 5 and 10 ticks: the grouping of that very step, however far the rows reach — twenty real rows a side. */
  assert.equal(rowGrouping({ price: 97_123, rowStep: 2, reach: 500, ...BTC }), "5x2");
  assert.equal(rowGrouping({ price: 97_123, rowStep: 5, reach: 500, ...BTC }), "5x5");
  assert.equal(rowGrouping({ price: 97_123, rowStep: 10, reach: 5_000, ...BTC }), "4");
  /* Rows of 25 ticks: the venue has no such step. Five fits a row five times — taken while its twenty levels reach… */
  assert.equal(rowGrouping({ price: 97_123, rowStep: 25, reach: 100, ...BTC }), "5x5");
  /* …and past that, the finest that reaches: its levels stand over several rows. */
  assert.equal(rowGrouping({ price: 97_123, rowStep: 25, reach: 600, ...BTC }), "3");
  assert.equal(rowGrouping({ price: 0, rowStep: 1, reach: 40, ...BTC }), null);
  assert.equal(rowGrouping({ price: 97_123, rowStep: 0, reach: 40, ...BTC }), null);
});

test("a grouped message has every price on its step and a spread no less than the step; the own book has neither", () => {
  const grouped = { bids: [lvl(97_120), lvl(97_110), lvl(97_100)], asks: [lvl(97_130), lvl(97_140)] };
  assert.equal(isDeepMessage(grouped, "4", BTC.kind, BTC.szDecimals), true);
  const own = { bids: [lvl(97_123), lvl(97_122)], asks: [lvl(97_124), lvl(97_125)] };
  assert.equal(isDeepMessage(own, "4", BTC.kind, BTC.szDecimals), false);
  /* Round prices but a one-dollar spread: the own book of a quiet moment, not a grouped one. */
  const round = { bids: [lvl(97_120)], asks: [lvl(97_121)] };
  assert.equal(isDeepMessage(round, "5x5", BTC.kind, BTC.szDecimals), false);
  assert.equal(isDeepMessage({ bids: [], asks: [] }, "4", BTC.kind, BTC.szDecimals), false);
  /* A coarser grouping's message is on this step too — the step alone does not tell them apart. */
  assert.equal(isDeepMessage({ bids: [lvl(97_100)], asks: [lvl(97_200)] }, "4", BTC.kind, BTC.szDecimals), true);
});

test("a short side of the own book is the whole side: nothing is laid past it", () => {
  const own = range(97_123, BOOK_DEPTH - 1, -1);
  assert.equal(fullSide(own), false);
  assert.deepEqual(deepSide(own, [lvl(97_000, 5)], "bid", "4", BTC.kind, BTC.szDecimals), []);
});

test("bids: the coarse levels wholly past the own book as they are, the one holding its last level with only the rest", () => {
  /* The own book: 97,123 down to 97,104, a coin a level. */
  const own = range(97_123, BOOK_DEPTH, -1);
  assert.equal(fullSide(own), true);
  const deep = [lvl(97_120, 4), lvl(97_110, 10), lvl(97_100, 8), lvl(97_090, 5), lvl(97_080, 7)];
  /* 97,100 holds 97,100 … 97,109: the own book counted 97,104 … 97,109 (6), so 2 lie past it. */
  assert.deepEqual(deepSide(own, deep, "bid", "4", BTC.kind, BTC.szDecimals), [lvl(97_100, 2), lvl(97_090, 5), lvl(97_080, 7)]);
});

test("asks: the same on the other side, rounded up as the venue rounds them", () => {
  const own = range(97_124, BOOK_DEPTH, 1); // 97,124 … 97,143
  const deep = [lvl(97_130, 7), lvl(97_140, 10), lvl(97_150, 5), lvl(97_160, 4)];
  /* 97,150 holds 97,141 … 97,150: the own book counted 97,141 … 97,143 (3), so 2 lie past it. */
  assert.deepEqual(deepSide(own, deep, "ask", "4", BTC.kind, BTC.szDecimals), [lvl(97_150, 2), lvl(97_160, 4)]);
});

test("nothing counted twice: a coarse level the own book already holds whole adds nothing", () => {
  const own = range(97_123, BOOK_DEPTH, -1);
  /* 97,100 counted whole by the own book's 6 levels there (a deep message a moment older): nothing left past it. */
  assert.deepEqual(deepSide(own, [lvl(97_100, 6)], "bid", "4", BTC.kind, BTC.szDecimals), []);
});

test("both sides at once", () => {
  const book = deepBook({ bids: range(97_123, BOOK_DEPTH, -1), asks: range(97_124, 5, 1) }, { bids: [lvl(97_090, 3)], asks: [lvl(97_200, 9)] }, "4", BTC.kind, BTC.szDecimals);
  assert.deepEqual(book, { bids: [lvl(97_090, 3)], asks: [] });
});

test("a full 20-level side trimmed below 20 by a newer bbo (cut: true) still lays deep levels past its edge", () => {
  /* Fast move trimmed 3 top bids off a 20-level BTC book: only 17 remain, yet cut=true preserves full deep liquidity. */
  const trimmedBids = range(97_120, 17, -1); // 97,120 down to 97,104
  assert.equal(fullSide(trimmedBids), false);
  const deep = [lvl(97_120, 4), lvl(97_100, 8), lvl(97_090, 5), lvl(97_080, 7)];
  assert.deepEqual(deepSide(trimmedBids, deep, "bid", "4", BTC.kind, BTC.szDecimals, true), [lvl(97_100, 2), lvl(97_090, 5), lvl(97_080, 7)]);
  const book = deepBook(
    { bids: trimmedBids, asks: range(97_124, 5, 1) },
    { bids: [lvl(97_090, 5)], asks: [lvl(97_200, 9)] },
    "4",
    BTC.kind,
    BTC.szDecimals,
    { bids: true, asks: false },
  );
  assert.deepEqual(book, { bids: [lvl(97_090, 5)], asks: [] });
});

test("tailGrouping picks the finest coarser grouping past primary when primary falls short of reach", () => {
  /* Primary 5x5 ($5 step -> $100 reach) covers $80 without a tail, but needs 4 ($10 -> $200) for $180 and 3 ($100) for $500. */
  assert.equal(tailGrouping({ price: 97_123, primary: "5x5", reach: 80, ...BTC }), null);
  assert.equal(tailGrouping({ price: 97_123, primary: "5x5", reach: 180, ...BTC }), "4");
  assert.equal(tailGrouping({ price: 97_123, primary: "5x5", reach: 500, ...BTC }), "3");
  assert.equal(tailGrouping({ price: 97_123, primary: "4", reach: 400, ...BTC }), "3");
  assert.equal(tailGrouping({ price: 97_123, primary: "2", reach: 1e9, ...BTC }), null);
});
