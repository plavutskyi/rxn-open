import assert from "node:assert/strict";
import test from "node:test";

import { rehearsalClose, rehearsalPosition, rehearsalResult, rehearsalStopFill } from "./rehearsal.ts";

const close = (over = {}) => rehearsalClose({ side: "long", held: 1, entry: 200, size: 1, price: 210, slip: 0.0003, takerRate: 0.0002, szDecimals: 2, ...over });
const near = (a, b) => Math.abs(a - b) < 1e-9;

test("Earnings Guard's rehearsal at the start: the dollars at the mark cut to the lot, its margin that over the leverage", () => {
  assert.deepEqual(rehearsalPosition({ usd: 200, leverage: 5, mark: 180, szDecimals: 2 }), { size: 1.11, entry: 180, backing: (1.11 * 180) / 5 });
  assert.equal(rehearsalPosition({ usd: 200, leverage: 1, mark: 3_000, szDecimals: 2 }).size, 0.06, "cut, never rounded up");
});

test("a close of the rehearsal: at the price less the slippage, the taker's fee on the exit, its cost the fee and the slippage", () => {
  const c = close();
  assert.ok(near(c.exit, 210 * (1 - 0.0003)), "a long sells under the price");
  assert.ok(near(c.fee, c.exit * 0.0002));
  assert.ok(near(c.realised, c.exit - 200));
  assert.ok(near(c.cost, c.fee + 210 * 0.0003));
  assert.equal(c.left, 0);
  const s = close({ side: "short", entry: 220 });
  assert.ok(near(s.exit, 210 * 1.0003), "a short buys above it");
  assert.ok(near(s.realised, 220 - s.exit), "a short makes what the price fell");
  const part = close({ held: 1.5, size: 0.4 });
  assert.equal(part.coins, 0.4);
  assert.equal(part.left, 1.1);
  assert.equal(close({ size: 3 }).coins, 1, "no more than is held");
  assert.equal(close({ held: 0 }), null, "nothing held, nothing closed");
  assert.equal(close({ price: 0 }), null);
});

test("the rehearsal's stop by the mark: past it — at the stop, or at the mark when the price jumped past", () => {
  assert.equal(rehearsalStopFill("long", 190, 195), null);
  assert.equal(rehearsalStopFill("long", 190, 190), 190);
  assert.equal(rehearsalStopFill("long", 190, 180), 180, "a gap: at the mark");
  assert.equal(rehearsalStopFill("short", 210, 205), null);
  assert.equal(rehearsalStopFill("short", 210, 215), 215);
  assert.equal(rehearsalStopFill("long", null, 100), null, "no stop");
  assert.equal(rehearsalStopFill("long", 190, null), null, "no mark");
});

test("the rehearsal's result: the coins held at the mark, what its closes realised, every fee", () => {
  assert.deepEqual(rehearsalResult({ side: "long", size: 2, entry: 100, mark: 110, realised: 5, fees: 1 }), { unrealised: 20, net: 24 });
  assert.deepEqual(rehearsalResult({ side: "short", size: 2, entry: 100, mark: 110, realised: 0, fees: 1 }), { unrealised: -20, net: -21 }, "a loss shows as plainly as a gain");
  assert.deepEqual(rehearsalResult({ side: "long", size: 0, entry: 100, mark: 50, realised: -3, fees: 0.5 }), { unrealised: 0, net: -3.5 });
});
