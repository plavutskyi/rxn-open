import { test } from "node:test";
import assert from "node:assert/strict";

import { SecondBars } from "./seconds.ts";

const t = (id, ms, px, size = 1) => ({ id, coin: "BTC", t: ms, px, price: Number(px), size, side: "buy", hash: null });

test("trades of a second are one bar: the earliest opens it, the latest closes it, whatever order they come in", () => {
  const bars = new SecondBars(3);
  assert.equal(bars.add([t(2, 1_900, "101.0"), t(1, 1_100, "100.0", 0.5), t(3, 1_500, "103.0"), t(4, 1_600, "99.0", 0.25)]), true);
  assert.deepEqual(bars.bars(1), [{ t: 1_000, o: "100.0", h: "103.0", l: "99.0", c: "101.0", v: "2.75", turnover: "278.75", trades: 4 }]);
});

test("a trade heard twice counts once; a second with no trade has no bar", () => {
  const bars = new SecondBars(2);
  bars.add([t(1, 1_000, "100.0")]);
  assert.equal(bars.add([t(1, 1_000, "100.0")]), false);
  bars.add([t(2, 4_200, "101.0")]);
  assert.deepEqual(bars.bars(1).map((b) => [b.t, b.trades]), [[1_000, 1], [4_000, 1]]);
});

test("5s and 15s fold the seconds of their span: switching interval loses nothing heard", () => {
  const bars = new SecondBars(0);
  bars.add([t(1, 10_100, "10"), t(2, 11_100, "12"), t(3, 14_900, "9"), t(4, 15_000, "11")]);
  assert.deepEqual(bars.bars(5), [
    { t: 10_000, o: "10", h: "12", l: "9", c: "9", v: "3", turnover: "31", trades: 3 },
    { t: 15_000, o: "11", h: "11", l: "11", c: "11", v: "1", turnover: "11", trades: 1 },
  ]);
  assert.deepEqual(bars.bars(15).map((b) => [b.t, b.o, b.c, b.trades]), [[0, "10", "9", 3], [15_000, "11", "11", 1]]);
});

test("an hour of seconds at most: the oldest go first", () => {
  const bars = new SecondBars(0, 3);
  bars.add([1, 2, 3, 4, 5].map((s) => t(s, s * 1_000, "1")));
  assert.equal(bars.size, 3);
  assert.deepEqual(bars.bars(1).map((b) => b.t), [3_000, 4_000, 5_000]);
});
