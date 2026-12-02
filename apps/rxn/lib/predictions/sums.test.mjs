import { test } from "node:test";
import assert from "node:assert/strict";

import { quickSums, spendableUsd, sumText } from "./sums.ts";

// The quick sums under a prediction ticket: each a sum the person can spend and the venue takes.

const usd = (sums) => sums.map((s) => s.usd);

test("no balance yet: the ladder's first four the venue takes", () => {
  assert.deepEqual(usd(quickSums({ balance: null, least: 1 })), [5, 10, 25, 50], "AGG's least is $1");
  assert.deepEqual(usd(quickSums({ balance: null, least: 10.05 })), [25, 50, 100, 250], "whole shares: $5 and $10 never go");
  assert.ok(quickSums({ balance: null, least: 1 }).every((s) => s.part === null));
});

test("a balance: never a sum it does not cover — $18 offers no $25", () => {
  assert.deepEqual(usd(quickSums({ balance: 18, least: 1 })), [5, 10]);
  assert.deepEqual(usd(quickSums({ balance: 60, least: 1 })), [5, 10, 25, 50]);
  assert.deepEqual(usd(quickSums({ balance: 1_000, least: 10.05 })), [25, 50, 100, 250]);
});

test("too few ladder sums: the least that goes and parts of the balance", () => {
  // $18 where the least is $10.05: the least, and all of it.
  assert.deepEqual(quickSums({ balance: 18, least: 10.05 }), [{ usd: 10.05, part: "least" }, { usd: 18, part: "all" }]);
  // $40 where the least is $10.05: $25 alone fits the ladder — the least, a half and all of it with it.
  assert.deepEqual(quickSums({ balance: 40, least: 10.05 }), [{ usd: 10.05, part: "least" }, { usd: 20, part: "half" }, { usd: 25, part: null }, { usd: 40, part: "all" }]);
  // $3 on AGG: $1 at least, a half, all of it — never a quarter under the least.
  assert.deepEqual(quickSums({ balance: 3, least: 1 }), [{ usd: 1, part: "least" }, { usd: 1.5, part: "half" }, { usd: 3, part: "all" }]);
  // All of the balance is said as such when it is also the least.
  assert.deepEqual(quickSums({ balance: 10.05, least: 10.05 }), [{ usd: 10.05, part: "all" }]);
});

test("a balance under the least that goes offers nothing to tap", () => {
  assert.deepEqual(quickSums({ balance: 7.2, least: 10.05 }), []);
  assert.deepEqual(quickSums({ balance: 0, least: 1 }), []);
});

test("a venue's most for one order: no sum past it, and all of a balance cut to it", () => {
  assert.deepEqual(usd(quickSums({ balance: null, least: 1, most: 20 })), [5, 10]);
  assert.deepEqual(quickSums({ balance: 500, least: 1, most: 30 }), [{ usd: 5, part: null }, { usd: 10, part: null }, { usd: 25, part: null }]);
  assert.deepEqual(quickSums({ balance: 18, least: 10.05, most: 15 }), [{ usd: 10.05, part: "least" }, { usd: 15, part: "all" }]);
  assert.deepEqual(usd(quickSums({ balance: 60, least: 1, most: null })), [5, 10, 25, 50], "no most: as before");
});

test("what may be spent: spot, and on a standard account the perps' whole cents", () => {
  assert.equal(spendableUsd(0.006, 30.007, true), 30.006);
  assert.equal(spendableUsd(5, 30, false), 5, "a unified account: spot alone, nothing to move");
  assert.equal(spendableUsd(null, 30, true), null, "before the balance is read");
});

test("a sum as the field takes it", () => {
  assert.equal(sumText(25), "25");
  assert.equal(sumText(10.05), "10.05");
  assert.equal(sumText(10.5), "10.50");
});
