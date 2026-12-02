import assert from "node:assert/strict";
import test from "node:test";

import { feesOfValue, guardFires, makerTaker, perDay } from "./fee-meter.ts";

const DAY = 86_400_000;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("maker and taker: dollars of the span's fills by who made the price; the unmarked in neither share", () => {
  const fills = [
    { time: 10, price: 100, size: 3, taker: false },
    { time: 20, price: 100, size: 1, taker: true },
    { time: 30, price: 50, size: 2, taker: null },
    { time: 99, price: 100, size: 50, taker: true },
  ];
  const m = makerTaker(fills, 0, 50);
  close(m.maker, 300);
  close(m.taker, 100);
  close(m.unmarked, 100);
  close(m.makerShare, 0.75);
  close(m.takerShare, 0.25);
  // The span's edges are in it.
  close(makerTaker(fills, 10, 20).maker + makerTaker(fills, 10, 20).taker, 400);
});

test("maker and taker: nothing marked traded — no share at all, never a made-up 0 %", () => {
  const m = makerTaker([{ time: 1, price: 10, size: 1 }], 0, 5);
  assert.equal(m.makerShare, null);
  assert.equal(m.takerShare, null);
  assert.equal(makerTaker([], 0, 5).makerShare, null);
});

test("the Guard fired: once an order, however many fills it took; only in the span", () => {
  const fills = [
    { time: 5, price: 1, size: 1, guard: true, order: 7 },
    { time: 5, price: 1, size: 1, guard: true, order: 7 },
    { time: 8, price: 1, size: 1, guard: true, order: 8 },
    { time: 9, price: 1, size: 1, guard: false, order: 9 },
    { time: 99, price: 1, size: 1, guard: true, order: 10 },
  ];
  assert.equal(guardFires(fills, 0, 50), 2);
  assert.equal(guardFires(fills, 0, 100), 3);
  assert.equal(guardFires(fills, 6, 7), 0);
  // No order id: its moment stands for it.
  assert.equal(guardFires([{ time: 3, price: 1, size: 1, guard: true }, { time: 3, price: 1, size: 1, guard: true }, { time: 4, price: 1, size: 1, guard: true }], 0, 10), 2);
});

test("trades a day: the count over the span's days", () => {
  close(perDay(14, 0, 7 * DAY), 2);
  close(perDay(3, 0, 7 * DAY), 3 / 7);
  assert.equal(perDay(0, 0, 7 * DAY), 0);
  assert.equal(perDay(5, 10, 10), null);
});

test("fees of the account's value: a percent of its average; none without one", () => {
  close(feesOfValue(42, 8_400), 0.5);
  assert.equal(feesOfValue(42, null), null);
  assert.equal(feesOfValue(42, 0), null);
  assert.equal(feesOfValue(Number.NaN, 100), null);
});
