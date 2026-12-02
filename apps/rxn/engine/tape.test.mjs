import assert from "node:assert/strict";
import test from "node:test";

import { TradeTape, isTapeFilter, tapeRows } from "./tape.ts";

const trade = (id, time, price = 100, size = 1, side = "buy") => ({ coin: "ETH", time, price, size, side, id });

test("a trade heard twice is kept once; out of order in time is put in order, a moment keeps its arrival order", () => {
  const tape = new TradeTape();
  /* Ids are hashes, not a sequence: within one moment the venue's order stays. */
  tape.add([trade(900, 3_000), trade(5, 3_000)]);
  assert.deepEqual(tape.all().map((t) => t.id), [900, 5]);
  tape.add([trade(2, 2_000), trade(1, 1_000)]);
  assert.deepEqual(tape.all().map((t) => t.id), [1, 2, 900, 5]);
  tape.add([trade(1, 1_000)]);
  assert.equal(tape.all().length, 4);
});

test("a trade heard twice is kept once", () => {
  const tape = new TradeTape();
  assert.equal(tape.add([trade(2, 2_000), trade(1, 1_000)]), true);
  assert.equal(tape.add([trade(1, 1_000)]), false);
  assert.deepEqual(tape.all().map((t) => t.id), [1, 2]);
  assert.equal(tape.since, 1_000);
});

test("newest first, those worth less than the filter left out", () => {
  const tape = new TradeTape();
  tape.add([trade(1, 1, 100, 1), trade(2, 2, 100, 20), trade(3, 3, 100, 5)]);
  assert.deepEqual(tape.newest(10).map((t) => t.id), [3, 2, 1]);
  assert.deepEqual(tape.newest(10, 1_000).map((t) => t.id), [2]);
  assert.deepEqual(tape.newest(1).map((t) => t.id), [3]);
});

test("at most the limit is kept; the oldest go and may be heard anew", () => {
  const tape = new TradeTape(3);
  tape.add([trade(1, 1), trade(2, 2), trade(3, 3), trade(4, 4)]);
  assert.deepEqual(tape.all().map((t) => t.id), [2, 3, 4]);
  assert.equal(tape.since, 2);
  assert.equal(tape.size, 3);
});

test("the filters are the four offered", () => {
  assert.equal(isTapeFilter(10_000), true);
  assert.equal(isTapeFilter(5), false);
});

test("the fills of one order taken from the book are one row: summed, at their average price; other orders stay apart", () => {
  const h = (n) => "0x" + String(n).repeat(64).slice(0, 64);
  const tape = new TradeTape();
  tape.add([
    { coin: "ETH", time: 5, price: 100, size: 1, side: "buy", id: 1, hash: h(1) },
    { coin: "ETH", time: 5, price: 101, size: 3, side: "buy", id: 2, hash: h(1) },
    { coin: "ETH", time: 5, price: 101, size: 1, side: "buy", id: 3, hash: h(2) },
    { coin: "ETH", time: 6, price: 99, size: 2, side: "sell", id: 4 },
  ]);
  const rows = tapeRows(tape, 10);
  assert.deepEqual(rows.map((r) => [r.id, r.size, r.fills]), [[4, 2, 1], [3, 1, 1], [2, 4, 2]]);
  assert.equal(rows[2].price, 100.75);
  assert.equal(rows[2].low, 100);
  assert.deepEqual(tapeRows(tape, 10, 0, false).length, 4);
  assert.deepEqual(tapeRows(tape, 10, 300).map((r) => r.id), [2]);
});

test("one order's fills are one row even when another order's fills lie between them in the same moment", () => {
  const h = (n) => "0x" + String(n).repeat(64).slice(0, 64);
  const tape = new TradeTape();
  tape.add([
    { coin: "ETH", time: 7, price: 100, size: 1, side: "sell", id: 50, hash: h(1) },
    { coin: "ETH", time: 7, price: 100, size: 2, side: "sell", id: 10, hash: h(2) },
    { coin: "ETH", time: 7, price: 99, size: 3, side: "sell", id: 70, hash: h(1) },
  ]);
  const rows = tapeRows(tape, 10);
  assert.deepEqual(rows.map((r) => [r.hash.slice(2, 3), r.size, r.fills]), [["1", 4, 2], ["2", 2, 1]]);
});
