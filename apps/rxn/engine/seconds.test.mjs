import assert from "node:assert/strict";
import test from "node:test";

import { SECOND_LIMIT, SecondCandles, isSecondFrame, parseTrades } from "./seconds.ts";

const trade = (time, px, sz = 1, id = time, side = "B") => ({ coin: "BTC", side, px: String(px), sz: String(sz), time, hash: "0x0", tid: id });

test("parseTrades reads the socket's trades and drops what is not one", () => {
  const rows = parseTrades([trade(1_000, 100, 0.5, 7), { coin: "BTC", px: "x", sz: "1", time: 1, tid: 1 }, null, { ...trade(2_000, 101, 1, 8), side: "A" }]);
  assert.deepEqual(rows, [
    { coin: "BTC", time: 1_000, price: 100, size: 0.5, side: "buy", id: 7 },
    { coin: "BTC", time: 2_000, price: 101, size: 1, side: "sell", id: 8 },
  ]);
  assert.deepEqual(parseTrades({}), []);
});

test("one second's trades make one candle: open earliest, close latest, even out of order", () => {
  const book = new SecondCandles();
  book.add(parseTrades([trade(10_500, 102, 1, 2), trade(10_100, 100, 1, 1), trade(10_900, 99, 2, 3)]));
  assert.deepEqual(book.candles(1), [{ time: 10, open: 100, high: 102, low: 99, close: 99, volume: 100 + 102 + 198 }]);
});

test("a trade heard twice — the socket's first message after a reconnect — is counted once", () => {
  const book = new SecondCandles();
  assert.equal(book.add(parseTrades([trade(10_100, 100, 1, 1)])), true);
  assert.equal(book.add(parseTrades([trade(10_100, 100, 1, 1)])), false);
  assert.equal(book.candles(1)[0].volume, 100);
});

test("5s and 15s fold the one-second buckets of their span, a quiet second has no candle", () => {
  const book = new SecondCandles();
  book.add(parseTrades([trade(0, 10, 1, 1), trade(1_000, 12, 1, 2), trade(4_999, 9, 1, 3), trade(5_000, 11, 1, 4), trade(16_000, 13, 1, 5)]));
  assert.deepEqual(
    book.candles(5).map((c) => [c.time, c.open, c.high, c.low, c.close]),
    [
      [0, 10, 12, 9, 9],
      [5, 11, 11, 11, 11],
      [15, 13, 13, 13, 13],
    ],
  );
  assert.deepEqual(book.candles(15).map((c) => [c.time, c.open, c.close]), [
    [0, 10, 11],
    [15, 13, 13],
  ]);
  assert.equal(book.candles(1).length, 5);
  assert.equal(book.since, 0);
});

test("at most an hour of buckets is kept: the oldest go first", () => {
  const book = new SecondCandles(3);
  book.add(parseTrades([1, 2, 3, 4, 5].map((s) => trade(s * 1_000, s, 1, s))));
  assert.deepEqual(book.candles(1).map((c) => c.time), [3, 4, 5]);
  assert.equal(SECOND_LIMIT, 3_600);
});

test("isSecondFrame knows only 1s, 5s and 15s", () => {
  assert.equal(isSecondFrame("5s"), true);
  assert.equal(isSecondFrame("1m"), false);
  assert.equal(isSecondFrame(5), false);
});
