import { test } from "node:test";
import assert from "node:assert/strict";
import { quickSums, spendableUsd, SUMS_SHOWN } from "./outcome-sums.ts";

const usd = (sums) => sums.map((s) => s.usd);

test("the quick sums: the ladder the venue takes before a balance is known; past its most, none", () => {
  assert.deepEqual(usd(quickSums({ balance: null, least: 1 })), [5, 10, 25, 50]);
  assert.deepEqual(usd(quickSums({ balance: null, least: 10 })), [10, 25, 50, 100]);
  assert.deepEqual(usd(quickSums({ balance: null, least: 1, most: 25 })), [5, 10, 25]);
});

test("a balance known: never a sum past it, never one under the least that goes; parts of it where the ladder runs out", () => {
  const sums = quickSums({ balance: 18, least: 10.2 });
  assert.ok(sums.length > 0 && sums.length <= SUMS_SHOWN);
  for (const s of sums) assert.ok(s.usd >= 10.2 - 1e-9 && s.usd <= 18 + 1e-9, String(s.usd));
  assert.ok(sums.some((s) => s.part === "all" && s.usd === 18));
  assert.deepEqual(quickSums({ balance: 6, least: 10 }), [], "a balance under the least offers none");
});

test("what a buy may spend: spot, and on a standard account the perps' free cents one move brings", () => {
  assert.equal(spendableUsd(5, 3.456, true), 5 + 3.45);
  assert.equal(spendableUsd(5, 3.456, false), 5);
  assert.equal(spendableUsd(null, 3, true), null);
});
