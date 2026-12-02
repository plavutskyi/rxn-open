import assert from "node:assert/strict";
import test from "node:test";

import { BOOK_DEFAULTS, BOOK_DEPTH, ROW_HEIGHTS, buildLadder, parseBbo, sanitizeBookSettings, withBbo, clustersSince, fitsGrouping, groupStep, groupingWire, groupingsAt, ladderPlace, ladderRow, mineOnLadder, parseBook, pnlAtRow, sortMarkers, stepDecimals } from "./book.ts";
import { TradeTape } from "./tape.ts";

const level = (px, sz, n = 1) => ({ px: String(px), sz: String(sz), n });
const message = (bids, asks, coin = "ETH") => ({ coin, time: 1_760_000_000_000, levels: [bids.map(([p, s]) => level(p, s)), asks.map(([p, s]) => level(p, s))] });

test("a book message reads best first on both sides, at most 20 levels, and a crossed one is refused", () => {
  const book = parseBook(message([[100, 1], [101, 2]], [[103, 1], [102, 4]]));
  assert.deepEqual(book.bids.map((l) => l.price), [101, 100]);
  assert.deepEqual(book.asks.map((l) => l.price), [102, 103]);
  const deep = parseBook(message(Array.from({ length: 30 }, (_, i) => [100 - i, 1]), [[101, 1]]));
  assert.equal(deep.bids.length, BOOK_DEPTH);
  assert.equal(parseBook(message([[102, 1]], [[101, 1]])), null);
  assert.equal(parseBook({ coin: "ETH", levels: [[]] }), null);
  assert.equal(parseBook(null), null);
  /* A level with no size or no price is not a level. */
  assert.equal(parseBook(message([[100, 0], [99, 1]], [])).bids.length, 1);
});

test("groupings: the venue's own step, then five figures ×1 ×2 ×5, four, three, two — never finer than the market's step", () => {
  /* ETH near 4 000, szDecimals 4: own step 0.1, five figures 0.1 (the same), ×2 0.2, ×5 0.5, four 1, three 10, two 100. */
  assert.deepEqual(groupingsAt(4012.3, 4).map((g) => [g.id, g.step]), [["full", 0.1], ["5x2", 0.2], ["5x5", 0.5], ["4", 1], ["3", 10], ["2", 100]]);
  /* BTC above 100 000, szDecimals 5: whole dollars are its own step; five figures — 10. */
  assert.deepEqual(groupingsAt(121_500, 5).map((g) => g.step), [1, 10, 20, 50, 100, 1000, 10000]);
  assert.deepEqual(groupingWire("5x5"), { nSigFigs: 5, mantissa: 5 });
  assert.deepEqual(groupingWire("3"), { nSigFigs: 3, mantissa: null });
  assert.deepEqual(groupingWire("full"), { nSigFigs: null, mantissa: null });
  assert.equal(groupStep(0.012345, "5", 0), 0.000001);
  assert.deepEqual(groupingsAt(null, 4), [{ id: "full", step: 0 }]);
  assert.equal(stepDecimals(0.1), 1);
  assert.equal(stepDecimals(0.000001), 6);
  assert.equal(stepDecimals(10), 0);
});

test("a message whose prices are off the grouping's step is not this grouping's", () => {
  const fine = parseBook(message([[4012.3, 1]], [[4012.4, 1]]));
  const coarse = parseBook(message([[4010, 1]], [[4020, 1]]));
  assert.equal(fitsGrouping(fine, "3", 4), false);
  assert.equal(fitsGrouping(coarse, "3", 4), true);
  assert.equal(fitsGrouping(fine, "full", 4), true);
});

test("the ladder: asks highest first, the spread, bids best first; depth summed out from the best price; big levels by the median", () => {
  const book = parseBook(message([[99, 1], [98, 1], [97, 50], [96, 1]], [[101, 2], [102, 1], [103, 1]]));
  const ladder = buildLadder(book, 5);
  assert.deepEqual(ladder.rows.map((r) => [r.kind, r.price]), [["ask", 103], ["ask", 102], ["ask", 101], ["spread", 100], ["bid", 99], ["bid", 98], ["bid", 97], ["bid", 96]]);
  assert.equal(ladder.spreadIndex, 3);
  assert.equal(ladder.spread, 2);
  assert.equal(ladder.rows[0].cum, 4);
  assert.equal(ladder.rows[7].cum, 53);
  assert.equal(ladder.maxCum, 53);
  assert.deepEqual(ladder.rows.filter((r) => r.big).map((r) => r.price), [97]);
  assert.equal(buildLadder(book, 0).rows.some((r) => r.big), false);
  assert.deepEqual(ladder.levels, { bids: 4, asks: 3 });
});

test("a price's place: between two levels in proportion, at a level on its row, past the last level off the ladder", () => {
  const ladder = buildLadder(parseBook(message([[99, 1], [98, 1]], [[101, 1], [102, 1]])));
  assert.equal(ladderPlace(ladder, 102, 1), 0.5);
  assert.equal(ladderPlace(ladder, 100, 1), 2.5);
  assert.equal(ladderPlace(ladder, 100.5, 1), 2);
  assert.equal(ladderPlace(ladder, 110, 1), "above");
  assert.equal(ladderPlace(ladder, 90, 1), "below");
  assert.equal(ladderRow(ladder, 98, 1), 4);
  /* Within a step past the last level: still on its row's edge. */
  assert.equal(ladderRow(ladder, 102.5, 1), 0);
});

test("the spread from the venue's own top at a coarser step; an order beside the spread on its side's best row", () => {
  const grouped = parseBook(message([[4010, 9], [4000, 9]], [[4020, 9], [4030, 9]]));
  const top = parseBbo({ coin: "ETH", time: grouped.time + 1, bbo: [level(4012.4, 1), level(4012.5, 2)] });
  const ladder = buildLadder(grouped, 5, top);
  assert.equal(ladder.bestBid, 4012.4);
  assert.equal(ladder.bestAsk, 4012.5);
  assert.ok(Math.abs(ladder.spread - 0.1) < 1e-9);
  const plain = buildLadder(parseBook(message([[99, 1]], [[102, 1]])));
  const mine = mineOnLadder(plain, [{ price: 100.4, side: "buy", size: 1 }, { price: 101.4, side: "sell", size: 1 }], 0);
  assert.deepEqual([...mine.rows.keys()].sort(), [0, 2]);
});

test("my orders: on the row of their level (a buy rounds down, a sell up at a coarser step), those beyond counted", () => {
  const ladder = buildLadder(parseBook(message([[4010, 1], [4000, 1]], [[4020, 1], [4030, 1]])));
  const mine = mineOnLadder(
    ladder,
    [
      { price: 4013.5, side: "buy", size: 0.5, oid: 11 },
      { price: 4011, side: "buy", size: 0.25, oid: 12 },
      { price: 4021, side: "sell", size: 1 },
      { price: 3000, side: "buy", size: 1 },
      { price: 5000, side: "sell", size: 1 },
    ],
    10,
  );
  /* Their ids ride along: a drag in «Mine» moves both, a click cancels both. */
  assert.deepEqual(mine.rows.get(3), { buy: 0.75, sell: 0, count: 2, oids: [11, 12] });
  assert.deepEqual(mine.rows.get(0), { buy: 0, sell: 1, count: 1, oids: [] });
  assert.equal(mine.above, 1);
  assert.equal(mine.below, 1);
});

test("PnL at a row: the whole position closed there after the closing fee and the funding paid", () => {
  assert.equal(pnlAtRow({ size: 2, entry: 100 }, 110, 0), 20);
  assert.equal(pnlAtRow({ size: 2, entry: 100, fundingPaid: 1.5 }, 110, 0), 18.5);
  assert.equal(pnlAtRow({ size: -1, entry: 100 }, 90, 0.001), 10 - 0.09);
  assert.equal(pnlAtRow(null, 110, 0), null);
});

test("clusters: bought and sold coins at each level of the step, within the window only", () => {
  const tape = new TradeTape();
  tape.add([
    { coin: "ETH", time: 1_000, price: 100.04, size: 1, side: "buy", id: 1 },
    { coin: "ETH", time: 2_000, price: 100.01, size: 2, side: "sell", id: 2 },
    { coin: "ETH", time: 3_000, price: 100.26, size: 3, side: "buy", id: 3 },
  ]);
  const all = clustersSince(tape.all(), 0, 0.1);
  assert.deepEqual(all.get(1000), { buy: 1, sell: 2 });
  assert.deepEqual(all.get(1002), { buy: 3, sell: 0 });
  /* Above the middle a trade lies in an ask's bucket (rounded up), at or below — in a bid's (rounded down). */
  const sided = clustersSince(tape.all(), 0, 0.1, 100.02);
  assert.deepEqual(sided.get(1001), { buy: 1, sell: 0 });
  assert.deepEqual(sided.get(1000), { buy: 0, sell: 2 });
  assert.deepEqual(sided.get(1003), { buy: 3, sell: 0 });
  const late = clustersSince(tape.all(), 2_500, 0.1);
  assert.equal(late.get(1000), undefined);
});

test("the top from bbo: newer best prices clear the levels they passed; an older top changes nothing", () => {
  const book = parseBook(message([[99, 1], [98, 1], [97, 1]], [[101, 1], [102, 1], [103, 1]]));
  const up = parseBbo({ coin: "ETH", time: book.time + 50, bbo: [level(100, 3), level(102, 5)] });
  const merged = withBbo(book, up, 1, false);
  assert.deepEqual(merged.bids.map((l) => [l.price, l.size]), [[100, 3], [99, 1], [98, 1], [97, 1]]);
  assert.deepEqual(merged.asks.map((l) => [l.price, l.size]), [[102, 5], [103, 1]]);
  const old = parseBbo({ coin: "ETH", time: book.time - 1, bbo: [level(90, 1), level(110, 1)] });
  assert.equal(withBbo(book, old, 1, false), book);
  assert.equal(parseBbo({ coin: "ETH", time: 1, bbo: [level(101, 1), level(100, 1)] }), null);
  /* At a coarser step the top clears what it passed and keeps the grouped level's own size. */
  const grouped = parseBook(message([[4010, 9], [4000, 9]], [[4020, 9], [4030, 9]]));
  const top = parseBbo({ coin: "ETH", time: grouped.time + 1, bbo: [level(4012.4, 1), level(4024.9, 2)] });
  const g = withBbo(grouped, top, 10, true);
  assert.deepEqual(g.bids.map((l) => [l.price, l.size]), [[4010, 9], [4000, 9]]);
  assert.deepEqual(g.asks.map((l) => [l.price, l.size]), [[4030, 9]]);
});

test("the top rounds with its own price's step across a power of ten", () => {
  /* Five figures: under 10 the step is 0.0001, from 10 it is 0.001. */
  const book = parseBook(message([[9.9997, 1], [9.9996, 1]], [[10.001, 1], [10.002, 1]]));
  const top = parseBbo({ coin: "ETH", time: book.time + 1, bbo: [level(9.99985, 2), level(10.0004, 3)] });
  const merged = withBbo(book, top, (price) => groupStep(price, "5", 0), true);
  assert.equal(merged.bids[0].price, 9.9998);
  assert.equal(merged.asks[0].price, 10.001);
});

test("settings kept by a browser are checked: unknown values take the default", () => {
  assert.deepEqual(sanitizeBookSettings(null), BOOK_DEFAULTS);
  const kept = sanitizeBookSettings({ columns: { cluster: true, mine: "yes", evil: true }, units: "usd", big: 7, rowHeight: 18, window: 60, center: false });
  assert.equal(kept.columns.cluster, true);
  assert.equal(kept.columns.mine, BOOK_DEFAULTS.columns.mine);
  assert.equal("evil" in kept.columns, false);
  assert.equal(kept.units, "usd");
  assert.equal(kept.big, BOOK_DEFAULTS.big);
  assert.equal(kept.rowHeight, 18);
  assert.equal(kept.window, 60);
  assert.equal(kept.center, false);
  assert.equal(sanitizeBookSettings({ center: "no" }).center, true);
});

test("row heights: dense, standard, roomy; a height kept before reads as the one that took its place", () => {
  assert.deepEqual([...ROW_HEIGHTS], [18, 22, 26]);
  assert.equal(sanitizeBookSettings({ rowHeight: 32 }).rowHeight, 26);
  assert.equal(sanitizeBookSettings({ rowHeight: 26 }).rowHeight, 26);
  assert.equal(sanitizeBookSettings({ rowHeight: 40 }).rowHeight, BOOK_DEFAULTS.rowHeight);
});

test("markers: the most urgent first, a marker without a price left out", () => {
  const sorted = sortMarkers([
    { kind: "mark", price: 100 },
    { kind: "liquidation", price: 80 },
    { kind: "tp", price: 120 },
    { kind: "oracle", price: 0 },
  ]);
  assert.deepEqual(sorted.map((m) => m.kind), ["liquidation", "tp", "mark"]);
});
