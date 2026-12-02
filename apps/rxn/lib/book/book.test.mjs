import { test } from "node:test";
import assert from "node:assert/strict";

import { readFileSync } from "node:fs";

import { ageOf, bidShare, BOOK_DEPTH, GONE_AFTER_MS, usdSize, fitsGrouping, groupingsAt, groupingWire, groupStep, isShort, ladderInUsd, ladderOf, markOld, OLD_AFTER_MS, parseBbo, parseBook, passedWith, priceStep, shownBook, stepDecimals, TOP_REACH_STEPS, withBbo } from "./book.ts";

const level = (px, sz, n = 1) => ({ px: String(px), sz: String(sz), n });
// A `l2Book` message as the socket sent it for BTC on 31.10 (prices and sizes shortened).
const BTC = { coin: "BTC", time: 1_000, levels: [[level(77_480, 5.66, 24), level(77_479, 1.2), level(77_478, 0.5)], [level(77_481, 2.054), level(77_482, 5.951), level(77_483, 1.669)]] };

test("a book message becomes the bids best first and the asks best first; anything else, or a crossed book, is no book", () => {
  const book = parseBook(BTC);
  assert.deepEqual(book.bids.map((l) => l.price), [77_480, 77_479, 77_478]);
  assert.deepEqual(book.asks.map((l) => l.price), [77_481, 77_482, 77_483]);
  assert.deepEqual(book.bids[0], { price: 77_480, size: 5.66, orders: 24 });
  assert.equal(parseBook({ coin: "BTC", time: 1, levels: [[level(10, 1)], [level(9, 1)]] }), null, "crossed");
  assert.equal(parseBook({ coin: "BTC", levels: [[]] }), null);
  assert.equal(parseBook(null), null);
  const deep = parseBook({ coin: "X", time: 1, levels: [Array.from({ length: 30 }, (_, i) => level(100 - i, 1)), []] });
  assert.equal(deep.bids.length, BOOK_DEPTH, "never more than the venue's twenty a side");
  assert.equal(parseBook({ coin: "X", time: 1, levels: [[level(10, 0), level(9, -1), { px: "x", sz: "1" }], []] }).bids.length, 0);
});

test("the best bid and ask of every block lie over the last whole book: a level they passed is gone, the top level is theirs", () => {
  const book = parseBook(BTC);
  const top = parseBbo({ coin: "BTC", time: 2_000, bbo: [level(77_479, 3), level(77_481, 1)] });
  const merged = withBbo(book, top, 1, false);
  assert.deepEqual(merged.bids.map((l) => [l.price, l.size]), [[77_479, 3], [77_478, 0.5]], "77,480 was taken");
  assert.deepEqual(merged.asks[0], { price: 77_481, size: 1, orders: 1 });
  assert.equal(merged.time, 2_000);
  assert.equal(withBbo(book, { ...top, time: 500 }, 1, false), book, "an older top changes nothing");
  assert.equal(withBbo(book, { ...top, coin: "ETH" }, 1, false), book);
  assert.equal(parseBbo({ coin: "BTC", time: 1, bbo: [level(10, 1), level(9, 1)] }), null, "crossed");
  assert.deepEqual(parseBbo({ coin: "io:OAI", time: 1, bbo: [null, level(1_369.5, 1.677, 2)] }), { coin: "io:OAI", time: 1, bid: null, ask: { price: 1_369.5, size: 1.677, orders: 2 } });
});

test("the groupings: the venue's own step, then coarser ones by significant figures; the same step is one choice", () => {
  assert.equal(priceStep(77_480, 5), 1);
  assert.equal(priceStep(399.07, 2), 0.01);
  assert.equal(priceStep(1_369.2, 3), 0.1);
  assert.deepEqual(groupingWire("full"), { nSigFigs: null, mantissa: null });
  assert.deepEqual(groupingWire("5x2"), { nSigFigs: 5, mantissa: 2 });
  assert.deepEqual(groupingWire("3"), { nSigFigs: 3, mantissa: null });
  assert.deepEqual(groupingsAt(77_480, 5).map((g) => g.step), [1, 2, 5, 10, 100, 1_000]);
  assert.deepEqual(groupingsAt(77_480, 5).map((g) => g.id), ["full", "5x2", "5x5", "4", "3", "2"], "five figures is the venue's own step at this price");
  assert.equal(groupStep(399.07, "4", 2), 0.1);
  assert.deepEqual(groupingsAt(null, 5), [{ id: "full", step: 0 }]);
  assert.equal(stepDecimals(1), 0);
  assert.equal(stepDecimals(0.1), 1);
  assert.equal(stepDecimals(0.001), 3);
});

test("a book of another grouping does not fit this one: what tells the messages of two groupings apart", () => {
  const fine = parseBook({ coin: "BTC", time: 1, levels: [[level(77_481, 1)], [level(77_483, 1)]] });
  const coarse = parseBook({ coin: "BTC", time: 1, levels: [[level(77_470, 1)], [level(77_480, 1)]] });
  assert.equal(fitsGrouping(fine, "4", 5), false);
  assert.equal(fitsGrouping(coarse, "4", 5), true);
  assert.equal(fitsGrouping(fine, "full", 5), true);
});

test("the ladder shows as many levels as fit, the farthest ask on top, the spread and the depth the bars measure against", () => {
  const book = parseBook(BTC);
  const ladder = ladderOf(book, 2);
  assert.deepEqual(ladder.asks.map((r) => r.price), [77_482, 77_481], "the best ask last, right on the spread");
  assert.deepEqual(ladder.bids.map((r) => r.price), [77_480, 77_479]);
  assert.deepEqual(ladder.asks.map((r) => Number(r.cum.toFixed(3))), [8.005, 2.054]);
  assert.equal(ladder.maxCum, Math.max(2.054 + 5.951, 5.66 + 1.2));
  assert.equal(ladder.spread, 1);
  assert.equal(ladder.mid, 77_480.5);
  assert.equal(ladder.spreadShare, 1 / 77_480.5);
  const top = { coin: "BTC", time: 5_000, bid: { price: 77_480, size: 1, orders: 1 }, ask: { price: 77_480.5, size: 1, orders: 1 } };
  assert.equal(ladderOf(book, 2, top).spread, 0.5, "the venue's own best prices, when newer");
  assert.equal(ladderOf(book, 2, { ...top, time: 10 }).spread, 1, "an older top is not taken");
  // At a coarse step the book is buckets and keeps coming while the top stands still: the top is taken whatever its time
  // when it lies in the best buckets; one that does not gives no spread rather than a bucket's width.
  const grouped = parseBook({ coin: "BTC", time: 9_000, levels: [[level(77_470, 30), level(77_460, 40)], [level(77_480, 20), level(77_490, 25)]] });
  const step = () => 10;
  const still = { coin: "BTC", time: 1_000, bid: { price: 77_476, size: 1, orders: 1 }, ask: { price: 77_477, size: 1, orders: 1 } };
  const real = ladderOf(grouped, 2, still, step);
  assert.deepEqual([real.bestBid, real.bestAsk, real.spread, real.mid], [77_476, 77_477, 1, 77_476.5]);
  const off = ladderOf(grouped, 2, { ...still, bid: { price: 77_490, size: 1, orders: 1 }, ask: { price: 77_491, size: 1, orders: 1 } }, step);
  assert.deepEqual([off.spread, off.mid], [null, null], "no spread and no middle: a bucket's middle is no price");
  assert.equal(ladderOf(grouped, 2, null, step).spread, null);
  const empty = ladderOf(parseBook({ coin: "X", time: 1, levels: [[], []] }), 5);
  assert.deepEqual([empty.asks.length, empty.bids.length, empty.spread, empty.maxCum], [0, 0, null, 0]);
});

// The socket as it spoke for BTC on 3.11.2026: two whole books 2.7 s apart and every top between them (`fixtures/btc-socket.json`).
const SOCKET = JSON.parse(readFileSync(new URL("./fixtures/btc-socket.json", import.meta.url), "utf8"));

test("a top of the recorded socket within the book's reach keeps the side's depth: no hole after the top, the levels behind it kept", () => {
  const book = parseBook(SOCKET.l2Book[0]);
  assert.equal(book.bids.length, BOOK_DEPTH);
  for (const raw of SOCKET.bbo) {
    const merged = withBbo(book, parseBbo(raw), 1, false);
    for (const side of [merged.bids, merged.asks]) {
      const gaps = side.slice(1).map((l, i) => Math.abs(l.price - side[i].price));
      assert.ok(Math.max(...gaps) <= 1 + TOP_REACH_STEPS, `no hole after the top at ${raw.time}`);
    }
    assert.ok(merged.bids.length >= BOOK_DEPTH - 3 && merged.asks.length >= BOOK_DEPTH - 3);
  }
});

test("a fast move: the top runs 27 past the whole book — each side is the top alone and waits for the next book, never old levels behind a hole", () => {
  // A book read late: the depth five seconds old, the top 27 dollars lower.
  const book = parseBook(SOCKET.l2Book[0]);
  const bestBid = book.bids[0].price;
  const fell = { coin: "BTC", time: book.time + 4_000, bid: { price: bestBid - 27, size: 5.959, orders: 9 }, ask: { price: bestBid - 26, size: 4.374, orders: 3 } };
  const merged = withBbo(book, fell, 1, false);
  assert.deepEqual(merged.bids.map((l) => l.price), [bestBid - 27]);
  assert.deepEqual(merged.asks.map((l) => l.price), [bestBid - 26], "the asks five seconds old are not kept behind the new best");
  assert.deepEqual(merged.partial, { bids: true, asks: true });
  const ladder = ladderOf(merged, 11, fell);
  assert.deepEqual([ladder.bids.length, ladder.waitBids, ladder.asks.length, ladder.waitAsks], [1, 10, 1, 10], "the rest of each side drawn as waiting");
  assert.equal(ladder.spread, 1);
  // The next whole book takes both sides whole.
  const next = parseBook({ ...SOCKET.l2Book[1], time: fell.time + 1 });
  const fresh = ladderOf(withBbo(next, fell, 1, false), 11, fell);
  assert.deepEqual([fresh.waitBids, fresh.waitAsks], [0, 0]);
  assert.equal(fresh.bids.length, 11);
});

test("a rise within the depth: the asks it took are gone, the rest kept; the bids gain the top; only the short side waits, and only for rows it cannot fill", () => {
  const book = parseBook(SOCKET.l2Book[0]);
  const bestAsk = book.asks[0].price;
  const rose = { coin: "BTC", time: book.time + 1_000, bid: { price: bestAsk + 4, size: 1, orders: 1 }, ask: { price: bestAsk + 5, size: 1, orders: 1 } };
  const merged = withBbo(book, rose, 1, false);
  // The bid jumped five steps over its old best: what lay between was never read.
  assert.deepEqual(merged.bids.map((l) => l.price), [bestAsk + 4]);
  assert.equal(merged.partial.bids, true);
  assert.equal(merged.asks[0].price, bestAsk + 5);
  assert.ok(merged.asks.slice(1).every((l) => l.price > bestAsk + 5));
  assert.equal(merged.partial.asks, true);
  const ladder = ladderOf(merged, 11, rose);
  assert.equal(ladder.waitAsks, 0, "fifteen asks left fill eleven rows");
  assert.equal(ladder.waitBids, 10);
  // One step up is within reach: the old bids stay under the new best, the side is whole.
  const tick = { ...rose, bid: { price: book.bids[0].price + 1, size: 1, orders: 1 }, ask: { price: bestAsk + 1, size: 1, orders: 1 } };
  const near = withBbo(book, tick, 1, false);
  assert.equal(near.bids.length, BOOK_DEPTH);
  assert.equal(near.partial?.bids ?? false, false);
});

test("a thin market's side a top cut waits only for the levels it had: five levels, five rows, never a column of waiting rows", () => {
  const thin = parseBook({ coin: "xyz:NVDA", time: 1, levels: [[203.2, 203.1, 203.0, 202.9, 202.8].map((p) => level(p, 10)), [203.3, 203.4].map((p) => level(p, 10))] });
  const top = parseBbo({ coin: "xyz:NVDA", time: 2, bbo: [level(203.1, 4), level(203.3, 10)] });
  const merged = withBbo(thin, top, 0.01, false);
  assert.equal(merged.partial.bids, true, "203.2 was taken");
  const ladder = ladderOf(merged, 11, top);
  assert.deepEqual([ladder.bids.length, ladder.waitBids], [4, 1], "four left of five: one row waits, not seven");
});

test("pricing over a short side: the top of now over the last whole depth — no level past the top, nothing invented between", async () => {
  const { topOverDepth } = await import("./book.ts");
  const whole = parseBook(SOCKET.l2Book[0]);
  const best = whole.bids[0].price;
  const now = withBbo(whole, { coin: "BTC", time: whole.time + 4_000, bid: { price: best + 9, size: 0.5, orders: 1 }, ask: { price: best + 10, size: 0.2, orders: 1 } }, 1, false);
  const priced = topOverDepth(whole, now);
  assert.equal(priced.bids[0].price, best + 9, "the chase starts at the best bid of now");
  assert.equal(priced.asks[0].price, best + 10);
  assert.ok(priced.asks.slice(1).every((l) => l.price > best + 10) && priced.bids.slice(1).every((l) => l.price < best + 9));
  assert.ok(priced.asks.length > 5, "the asks the top did not pass are kept for the walk");
});

test("a thin market's trade that takes one level is not a short book: no read, no ticket left without it", async () => {
  const { isShort } = await import("./book.ts");
  const thin = parseBook({ coin: "xyz:NVDA", time: 1, levels: [[203.2, 203.1, 203.0, 202.9, 202.8].map((p) => level(p, 10)), [203.3, 203.4].map((p) => level(p, 10))] });
  assert.equal(isShort(withBbo(thin, parseBbo({ coin: "xyz:NVDA", time: 2, bbo: [level(203.1, 4), level(203.3, 10)] }), 0.01, false)), false);
  assert.equal(isShort(withBbo(thin, parseBbo({ coin: "xyz:NVDA", time: 2, bbo: [level(203.6, 4), level(203.7, 10)] }), 0.01, false)), true, "a top far past both sides is");
});

test("in dollars, each level is its size times its price, summed from the best price out; the bars measure the deeper side", () => {
  const ladder = ladderOf(parseBook(BTC), 3);
  const usd = ladderInUsd(ladder);
  assert.deepEqual(usd.asks.map((r) => r.price), [77_483, 77_482, 77_481], "the asks keep their order, highest first");
  assert.equal(usd.asks[2].size, 2.054 * 77_481);
  assert.equal(usd.asks[0].cum, 2.054 * 77_481 + 5.951 * 77_482 + 1.669 * 77_483);
  assert.equal(usd.bids[1].cum, 5.66 * 77_480 + 1.2 * 77_479);
  assert.equal(usd.maxCum, Math.max(usd.asks[0].cum, usd.bids[2].cum));
  assert.deepEqual([usd.bestBid, usd.bestAsk, usd.spread], [ladder.bestBid, ladder.bestAsk, ladder.spread], "the prices are the coin ladder's");
});

test("the bids' share of the depth shown, in dollars; none while a side is empty", () => {
  const ladder = ladderOf(parseBook(BTC), 3);
  const bids = 5.66 * 77_480 + 1.2 * 77_479 + 0.5 * 77_478;
  const asks = 2.054 * 77_481 + 5.951 * 77_482 + 1.669 * 77_483;
  assert.ok(Math.abs(bidShare(ladder) - bids / (bids + asks)) < 1e-12);
  assert.equal(bidShare({ ...ladder, asks: [] }), null);
});

test("dollars in a size column: cents under ten dollars, whole dollars, then K and M — never «0» for a few cents", () => {
  assert.equal(usdSize(0.42), "0.42", "under fifty cents is no zero");
  assert.equal(usdSize(9.87), "9.87");
  assert.equal(usdSize(9_876.4), "9,876");
  assert.equal(usdSize(12_345), "12.3K");
  assert.equal(usdSize(2_345_678), "2.35M");
  assert.equal(usdSize(-1), "—");
});

test("dollars follow the page's number format and «Compact numbers», as every figure of RXN", async () => {
  const { setDisplay } = await import("../bar/display.ts");
  try {
    setDisplay({ numbers: "1.234,56", compact: false });
    assert.equal(usdSize(9_876.4), "9.876", "the person's own grouping");
    assert.equal(usdSize(0.42), "0,42");
    assert.equal(usdSize(2_345_678), "2.345.678", "no K or M with compact numbers off");
  } finally {
    setDisplay({ numbers: "1,234.56", compact: true });
  }
});

// ---------- the ladder keeps both sides full ----------

/**
 * A fall as the socket gives it: the whole book of 3.11 (`fixtures/btc-socket.json`), ten tops one way — each a step or
 * two under the last, or still, ten steps in all, with the sizes of that minute's own tops — then the next whole book,
 * the first one's sizes ten steps lower. One frame a message, as a block draws it.
 */
function recordedFall() {
  const first = parseBook(SOCKET.l2Book[0]);
  const bid0 = first.bids[0].price;
  const ask0 = first.asks[0].price;
  const moves = [1, 2, 1, 1, 0, 2, 1, 0, 1, 1];
  let down = 0;
  const tops = moves.map((move, i) => {
    down += move;
    const raw = SOCKET.bbo[i];
    return parseBbo({ ...raw, bbo: [{ ...raw.bbo[0], px: String(bid0 - down) }, { ...raw.bbo[1], px: String(ask0 - down) }] });
  });
  const lower = (side) => side.map((l) => ({ ...l, px: String(Number(l.px) - down) }));
  const last = parseBook({ ...SOCKET.l2Book[1], time: tops.at(-1).time + 1, levels: SOCKET.l2Book[1].levels.map(lower) });
  return { first, tops, last, down };
}

/** Rows a side as the blocks draw BTC: the desk at 1440 × 900, the phone's panel at rest (three to six), and raised. */
const LADDERS = [10, 4, 6];

test("whole book → ten tops one way → whole book: every frame both sides fill the ladder, the spread is never negative, a level the price passed is gone", () => {
  const { first, tops, last, down } = recordedFall();
  assert.equal(down, 10);
  const frames = [
    { whole: first, top: null },
    ...tops.map((top) => ({ whole: first, top })),
    { whole: last, top: tops.at(-1) },
  ];
  let cut = 0;
  for (const [i, { whole, top }] of frames.entries()) {
    const shown = shownBook(whole, top, 1, false);
    assert.equal(shown.partial, undefined, `frame ${i}: the ladder's book never waits`);
    for (const rows of LADDERS) {
      const ladder = ladderOf(shown, rows, top);
      assert.deepEqual([ladder.bids.length, ladder.asks.length, ladder.waitBids, ladder.waitAsks], [rows, rows, 0, 0], `frame ${i}, ${rows} rows: both sides full`);
      assert.ok(ladder.spread > 0, `frame ${i}: the spread is not negative`);
      assert.ok(ladder.bids.at(-1).price < ladder.bids[0].price && ladder.asks[0].price > ladder.asks.at(-1).price, "best first on each side, the farthest out last");
      assert.ok(ladder.bids[0].price < ladder.asks.at(-1).price, `frame ${i}: never crossed`);
    }
    if (top && whole === first) {
      // The best level is the top's own; a level the price went through is gone.
      assert.deepEqual(shown.bids[0], top.bid);
      assert.deepEqual(shown.asks[0], top.ask);
      const passed = first.bids.filter((l) => l.price > top.bid.price).map((l) => l.price);
      assert.ok(passed.every((p) => !shown.bids.some((l) => l.price === p)), `frame ${i}: no bid the price went through`);
      // The asks the top did not reach stay in their place.
      assert.deepEqual(shown.asks.slice(1).map((l) => l.price), first.asks.slice(0, BOOK_DEPTH - 1).map((l) => l.price));
      // An order's price is still what is known: past the reach the asks are the top alone, and the ticket reads that side short.
      const known = withBbo(first, top, 1, false);
      if (first.asks[0].price - top.ask.price > TOP_REACH_STEPS) {
        cut += 1;
        assert.deepEqual([known.asks.length, isShort(known)], [1, true]);
      }
    }
  }
  assert.equal(cut, 9, "nine of the ten tops left the old ladder one ask and waiting rows");
  // The next whole book, older than the last top by nothing: taken whole.
  const after = shownBook(last, { ...tops.at(-1), time: last.time - 1 }, 1, false);
  assert.equal(after, last);
  assert.deepEqual([after.bids.length, after.asks.length], [BOOK_DEPTH, BOOK_DEPTH]);
});

test("the phone's book draws the same frames: the bids on the left and the asks on the right fill its rows", () => {
  const { first, tops } = recordedFall();
  for (const top of tops) {
    for (const rows of [1, 4, 6]) {
      const ladder = ladderOf(shownBook(first, top, 1, false), rows, top);
      // `PhoneBook` draws the bids best first and the asks best first, side by side.
      const asks = [...ladder.asks].reverse();
      assert.equal(ladder.bids.length, rows);
      assert.equal(asks.length, rows);
      assert.ok(ladder.bids[0].price < asks[0].price);
    }
  }
});

test("a top that ran through every level of a side shows what is known — the top — never waiting rows; the far side keeps its levels", () => {
  const book = parseBook(SOCKET.l2Book[0]);
  const bestBid = book.bids[0].price;
  const fell = { coin: "BTC", time: book.time + 4_000, bid: { price: bestBid - 27, size: 5.959, orders: 9 }, ask: { price: bestBid - 26, size: 4.374, orders: 3 } };
  const shown = shownBook(book, fell, 1, false);
  assert.deepEqual(shown.bids.map((l) => l.price), [bestBid - 27], "every bid of the whole book was passed");
  assert.equal(shown.asks.length, BOOK_DEPTH, "the asks the fall moved away from stay");
  assert.equal(shown.asks[0].price, bestBid - 26);
  const ladder = ladderOf(shown, 10, fell);
  assert.deepEqual([ladder.waitBids, ladder.waitAsks], [0, 0]);
  assert.equal(ladder.spread, 1);
});

test("at a coarser step the top's bucket keeps the whole book's size, the buckets it did not pass stay, the next bucket opens with the top", () => {
  const grouped = parseBook({ coin: "BTC", time: 1, levels: [[77_470, 77_460, 77_450, 77_440].map((p) => level(p, 10)), [77_480, 77_490, 77_500, 77_510].map((p) => level(p, 10))] });
  const step = () => 10;
  const within = shownBook(grouped, parseBbo({ coin: "BTC", time: 2, bbo: [level(77_476, 1), level(77_477, 1)] }), step, true);
  assert.deepEqual(within.bids.map((l) => [l.price, l.size]), [[77_470, 10], [77_460, 10], [77_450, 10], [77_440, 10]], "the same buckets: a bucket holds more than its best price");
  assert.deepEqual(within.asks.map((l) => l.price), [77_480, 77_490, 77_500, 77_510]);
  const fell = shownBook(grouped, parseBbo({ coin: "BTC", time: 2, bbo: [level(77_443, 2), level(77_444, 3)] }), step, true);
  assert.deepEqual(fell.bids.map((l) => [l.price, l.size]), [[77_440, 10]], "the bids above the top are gone; its bucket keeps its size");
  assert.deepEqual(fell.asks.map((l) => [l.price, l.size]), [[77_450, 3], [77_480, 10], [77_490, 10], [77_500, 10], [77_510, 10]], "a new bucket opens with the top's size, the old asks stay");
  assert.equal(shownBook(grouped, parseBbo({ coin: "BTC", time: 0, bbo: [level(77_443, 2), level(77_444, 3)] }), step, true), grouped, "an older top changes nothing");
});

test("up, then back — a level a best price went through is gone though the price came back: never its old size; at a coarser step, its bucket too", () => {
  const whole = parseBook({ coin: "BTC", time: 1, levels: [[100, 99, 98, 97, 96].map((p) => level(p, 1)), [101, 102, 103, 104, 105, 106].map((p) => level(p, 5))] });
  const up = parseBbo({ coin: "BTC", time: 2, bbo: [level(103, 1), level(104, 2)] });
  const back = parseBbo({ coin: "BTC", time: 3, bbo: [level(100, 1), level(101, 9)] });
  const passed = passedWith(passedWith(null, up), back);
  assert.deepEqual(passed, { bid: 100, ask: 104 });
  const shown = shownBook(whole, back, 1, false, passed);
  assert.deepEqual(shown.asks.map((l) => [l.price, l.size]), [[101, 9], [104, 5], [105, 5], [106, 5]], "102 and 103 were taken on the way up: not drawn with the sizes the whole book had; 104, where the best ask stood, was not");
  assert.deepEqual(shown.bids.map((l) => l.price), [100, 99, 98, 97, 96], "the bids: the price only came back to them");
  // Without what the tops passed, 102, 103 and 104 came back as they were.
  assert.deepEqual(shownBook(whole, back, 1, false).asks.map((l) => l.price), [101, 102, 103, 104, 105, 106]);
  // Down, then back: the same for the bids.
  const down = parseBbo({ coin: "BTC", time: 2, bbo: [level(97, 1), level(98, 1)] });
  const bids = shownBook(whole, back, 1, false, passedWith(null, down)).bids.map((l) => l.price);
  assert.deepEqual(bids, [100, 97, 96], "98 and 99 were gone through; 97, where the best bid stood, was not");
  // A step of 2: the top went up to the bucket of 104; back at 101 the bucket 102 opens with the top, 104 — where the best ask stood — and 106 stay.
  const grouped = parseBook({ coin: "BTC", time: 1, levels: [[100, 98, 96].map((p) => level(p, 1)), [102, 104, 106].map((p) => level(p, 5))] });
  const g = shownBook(grouped, back, 2, true, passedWith(null, up));
  assert.deepEqual(g.asks.map((l) => [l.price, l.size]), [[102, 9], [104, 5], [106, 5]], "the top's own bucket opens with its size, not the old one's");
});

test("a top on the whole book's best that steps away keeps the level it stood on — up for the bids, down for the asks; `withBbo` keeps it too", () => {
  const deep = (from, dir) => Array.from({ length: 20 }, (_, i) => level(from + dir * i, 1));
  const whole = parseBook({ coin: "BTC", time: 1, levels: [deep(76_858, -1), deep(76_859, 1)] });
  // Up a step: 76,858/859 → 76,859/860. The bid 76,858 the best bid stood on is next to the new best, not gone through.
  const on = parseBbo({ coin: "BTC", time: 2, bbo: [level(76_858, 2), level(76_859, 3)] });
  const up = parseBbo({ coin: "BTC", time: 3, bbo: [level(76_859, 4), level(76_860, 5)] });
  const shownUp = shownBook(whole, up, 1, false, passedWith(passedWith(null, on), up));
  assert.deepEqual(shownUp.bids.slice(0, 3).map((l) => l.price), [76_859, 76_858, 76_857], "no hole under the new best bid");
  assert.deepEqual(shownUp.bids.map((l) => l.price), withBbo(whole, up, 1, false).bids.map((l) => l.price), "the same bids an order is priced on");
  assert.deepEqual(shownUp.asks.slice(0, 2).map((l) => l.price), [76_860, 76_861], "the ask 76,859 was taken");
  const upLadder = ladderOf(shownUp, 10, up);
  assert.deepEqual(upLadder.bids.map((r) => r.price), Array.from({ length: 10 }, (_, i) => 76_859 - i), "the rows under the best do not jump");
  // Down a step: 76,858/859 → 76,857/858 — the ask 76,859 stays the same way.
  const down = parseBbo({ coin: "BTC", time: 3, bbo: [level(76_857, 4), level(76_858, 5)] });
  const shownDown = shownBook(whole, down, 1, false, passedWith(passedWith(null, on), down));
  assert.deepEqual(shownDown.asks.slice(0, 3).map((l) => l.price), [76_858, 76_859, 76_860], "no hole over the new best ask");
  assert.deepEqual(shownDown.asks.map((l) => l.price), withBbo(whole, down, 1, false).asks.map((l) => l.price));
  assert.deepEqual(shownDown.bids.slice(0, 2).map((l) => l.price), [76_857, 76_856]);
  // Up two steps, and still up: the bid it first stood on stays; the ones it went through — none here — would not.
  const up2 = parseBbo({ coin: "BTC", time: 4, bbo: [level(76_860, 4), level(76_861, 5)] });
  const shownUp2 = shownBook(whole, up2, 1, false, passedWith(passedWith(passedWith(null, on), up), up2));
  assert.deepEqual(shownUp2.bids.slice(0, 2).map((l) => l.price), [76_860, 76_858]);
  // At a coarser step: the bucket the best bid stood in stays under the next one.
  const grouped = parseBook({ coin: "BTC", time: 1, levels: [[77_470, 77_460, 77_450].map((p) => level(p, 10)), [77_480, 77_490, 77_500].map((p) => level(p, 10))] });
  const gOn = parseBbo({ coin: "BTC", time: 2, bbo: [level(77_476, 1), level(77_477, 1)] });
  const gUp = parseBbo({ coin: "BTC", time: 3, bbo: [level(77_482, 1), level(77_483, 1)] });
  const g = shownBook(grouped, gUp, 10, true, passedWith(passedWith(null, gOn), gUp));
  assert.deepEqual(g.bids.map((l) => l.price), [77_480, 77_470, 77_460, 77_450]);
});

test("the recorded fall, each frame with what the tops before it passed (as the feed draws it): the bids under the top never open a hole", () => {
  const { first, tops } = recordedFall();
  let passed = null;
  for (const [i, top] of tops.entries()) {
    passed = passedWith(passed, top);
    const shown = shownBook(first, top, 1, false, passed);
    const prices = shown.bids.map((l) => l.price);
    // A fall: the best bid only goes down, so every bid under it the whole book had is still there.
    assert.deepEqual(prices.slice(1), first.bids.filter((l) => l.price < top.bid.price).map((l) => l.price).slice(0, prices.length - 1), `frame ${i}`);
    assert.deepEqual(prices, withBbo(first, top, 1, false).bids.map((l) => l.price), `frame ${i}: the bids an order is priced on`);
    for (const rows of LADDERS) assert.equal(ladderOf(shown, rows, top).bids.length, rows);
  }
  // And back up a step after the fall: the bid the fall stopped on stays under the new best.
  const low = tops.at(-1);
  const back = { ...low, time: low.time + 1, bid: { ...low.bid, price: low.bid.price + 1 }, ask: { ...low.ask, price: low.ask.price + 1 } };
  const shown = shownBook(first, back, 1, false, passedWith(passed, back));
  assert.deepEqual(shown.bids.slice(0, 2).map((l) => l.price), [back.bid.price, low.bid.price]);
});

test("a top with a side empty (`bid: null`) empties that side; the other keeps its levels", () => {
  const whole = parseBook({ coin: "BTC", time: 1, levels: [[100, 99, 98].map((p) => level(p, 1)), [101, 102, 103].map((p) => level(p, 1))] });
  const noBids = parseBbo({ coin: "BTC", time: 2, bbo: [null, level(101, 4)] });
  assert.equal(noBids.bid, null);
  const shown = shownBook(whole, noBids, 1, false);
  assert.deepEqual(shown.bids, [], "the venue has no bids now: none of the old ones are drawn");
  assert.deepEqual(shown.asks.map((l) => [l.price, l.size]), [[101, 4], [102, 1], [103, 1]]);
  const noAsks = shownBook(whole, parseBbo({ coin: "BTC", time: 2, bbo: [level(100, 2), null] }), 1, false);
  assert.deepEqual([noAsks.asks.length, noAsks.bids.length], [0, 3]);
  // The order's book stays as it was: what is known is the pricing's, untouched.
  assert.equal(withBbo(whole, noBids, 1, false).bids.length, 3);
});

test("how old kept levels are — as they are under three seconds, quieter to ten, then not drawn as levels", () => {
  assert.equal(ageOf(null, 1e9), "live", "nothing kept: the whole book stands under its top");
  assert.equal(ageOf(1_000, 1_000 + OLD_AFTER_MS - 1), "live");
  assert.equal(ageOf(1_000, 1_000 + OLD_AFTER_MS), "old");
  assert.equal(ageOf(1_000, 1_000 + GONE_AFTER_MS - 1), "old");
  assert.equal(ageOf(1_000, 1_000 + GONE_AFTER_MS), "gone");
  assert.ok(OLD_AFTER_MS < GONE_AFTER_MS);
});

test("old rows are the ones the known book does not hold — the levels kept past a moved top; with no known book, every row", () => {
  const { first, tops } = recordedFall();
  const top = tops.at(-1);
  const ladder = ladderOf(shownBook(first, top, 1, false), 10, top);
  const known = withBbo(first, top, 1, false);
  const marked = markOld(ladder, known);
  const oldAsks = marked.asks.filter((r) => r.old);
  assert.equal(oldAsks.length, 9, "past the reach the asks known are the top alone: nine kept");
  assert.equal(marked.asks.at(-1).price, top.ask.price);
  assert.ok(!marked.asks.at(-1).old);
  assert.ok(marked.bids.every((r) => !r.old), "the bids are known: the top took from them");
  assert.ok(markOld(ladder, null).bids.every((r) => r.old));
  assert.deepEqual(markOld(ladder, null).asks.map((r) => r.price), ladder.asks.map((r) => r.price), "the same rows, only marked");
  assert.ok(ladderInUsd(marked).asks.filter((r) => r.old).length === 9, "in dollars too");
});
