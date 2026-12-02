import { test } from "node:test";
import assert from "node:assert/strict";

import { MIN_ORDER_USD, wirePrice } from "./market.ts";
import { breakevenDue, breakevenTrigger, DCA, dcaLadder, dcaWeights, exitPercent, exitPnl, exitPrice, onItsSide, SHARE_STEPS, TARGETS_MAX, targetShares, targetsProblem } from "./ticket-switches.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("the spot page's quick shares", () => {
  assert.deepEqual([...SHARE_STEPS], [5, 10, 25, 50, 100]);
});

test("a take profit and a stop by percent stand on their own side of the entry, as Hyperliquid writes a price", () => {
  assert.equal(exitPrice("long", "tp", 63_662.1, 4, 5), Number(wirePrice(63_662.1 * 1.04, 5)));
  assert.equal(exitPrice("long", "sl", 63_662.1, 2, 5), Number(wirePrice(63_662.1 * 0.98, 5)));
  assert.equal(exitPrice("short", "tp", 2_000, 5, 4), 1_900);
  assert.equal(exitPrice("short", "sl", 2_000, 5, 4), 2_100);
  assert.equal(exitPrice("long", "sl", 100, 100, 2), null, "a stop at zero is no price");
  assert.equal(exitPrice("long", "tp", null, 4, 2), null);
  assert.equal(exitPrice("long", "tp", 100, 0, 2), null);

  close(exitPercent("long", "tp", 100, 104), 4);
  close(exitPercent("short", "sl", 100, 103), 3);
  assert.equal(exitPercent("long", "tp", 100, 99), null, "a take profit under a long's entry is on the wrong side");
  assert.equal(exitPercent("short", "tp", 100, 101), null);
  assert.equal(exitPercent("long", "sl", 100, 100), null, "at the entry is no exit");
  assert.equal(onItsSide("short", "sl", 100, 101), true);
  assert.equal(onItsSide("long", "sl", 100, 101), false);
});

test("what an exit makes or loses, before fees, is the move times the coins — a loss said as a loss", () => {
  close(exitPnl("long", 100, 104, 2), 8);
  close(exitPnl("long", 100, 98, 2), -4);
  close(exitPnl("short", 100, 96, 0.5), 2);
  close(exitPnl("short", 100, 101, 0.5), -0.5);
  assert.equal(exitPnl("long", 100, 104, 0), null);
});

test("targets close equal shares that add up to the whole, at most five", () => {
  assert.deepEqual(targetShares(1), [1]);
  assert.deepEqual(targetShares(2), [0.5, 0.5]);
  assert.deepEqual(targetShares(3), [0.3333, 0.3333, 0.3334]);
  for (let n = 1; n <= TARGETS_MAX; n += 1) close(targetShares(n).reduce((a, b) => a + b, 0), 1, 1e-9);
  assert.deepEqual(targetShares(0), []);
  assert.deepEqual(targetShares(TARGETS_MAX + 1), []);
});

test("targets stand on the take profit's side, each further than the one before", () => {
  assert.equal(targetsProblem("long", 100, [104, 108]), null);
  assert.equal(targetsProblem("long", 100, [108, 104]), "TP_ORDER");
  assert.equal(targetsProblem("long", 100, [104, 99]), "TP_SIDE");
  assert.equal(targetsProblem("short", 100, [96, 92]), null);
  assert.equal(targetsProblem("short", 100, [96, 97]), "TP_ORDER");
  assert.equal(targetsProblem("short", 100, [null]), "TP_SIDE");
});

test("the stop moves to breakeven once the profit reaches the threshold — not before", () => {
  close(breakevenTrigger("long", 100, 1), 101);
  close(breakevenTrigger("short", 100, 1), 99);
  assert.equal(breakevenDue("long", 100, 100.99, 1), false);
  assert.equal(breakevenDue("long", 100, 101, 1), true);
  assert.equal(breakevenDue("short", 100, 99.5, 1), false);
  assert.equal(breakevenDue("short", 100, 98.7, 1), true);
  assert.equal(breakevenDue("long", 100, null, 1), false);
  assert.equal(breakevenDue("long", null, 120, 1), false);
});

test("DCA weights: each order the one before times the multiplier", () => {
  assert.deepEqual(dcaWeights(3, 1.5), [1, 1.5, 2.25]);
  assert.deepEqual(dcaWeights(2, 1), [1, 1]);
  assert.deepEqual(dcaWeights(0, 2), []);
});

test("DCA orders step against the entry, grow by the multiplier and lay out as the Scale lays its rungs", () => {
  /* The mockup's example: $250 of BTC at 63,662.1 long, three orders every 2 %, each ×1.5. */
  const coins = 0.00392;
  const ladder = dcaLadder({ side: "long", entry: 63_662.1, coins, count: 3, stepPct: 2, multiplier: 1.5, szDecimals: 5 });
  assert.equal(ladder.problem, null);
  assert.equal(ladder.rungs.length, 3);
  assert.equal(ladder.from, Number(wirePrice(63_662.1 * 0.98, 5)));
  assert.equal(ladder.to, Number(wirePrice(63_662.1 * 0.94, 5)));
  assert.ok(ladder.rungs.every((r, i, all) => i === 0 || r.price < all[i - 1].price), "a long's orders step down");
  /* m + m² + m³ entries: 1.5 + 2.25 + 3.375 = 7.125 × 0.00392 = 0.02793 coins, cut to the lot. */
  assert.equal(ladder.added, Math.floor(coins * 7.125 * 1e5 + 1e-9) / 1e5);
  close(ladder.rungs.reduce((a, r) => a + r.coins, 0), ladder.added, 1e-12);
  assert.ok(ladder.rungs[1].coins > ladder.rungs[0].coins && ladder.rungs[2].coins > ladder.rungs[1].coins, "each order larger than the one before");
  close(ladder.total, coins + ladder.added, 1e-12);
  assert.ok(ladder.average < 63_662.1 && ladder.average > ladder.to, "a long's average comes down, never past the furthest order");
  for (const r of ladder.rungs) assert.ok(r.coins * r.price >= MIN_ORDER_USD, "each order at least $10");

  const short = dcaLadder({ side: "short", entry: 2_000, coins: 0.05, count: 2, stepPct: 5, multiplier: 1, szDecimals: 4 });
  assert.equal(short.problem, null);
  assert.deepEqual(short.rungs.map((r) => r.price), [2_100, 2_200]);
  assert.deepEqual(short.rungs.map((r) => r.coins), [0.05, 0.05]);
  close(short.average, (0.05 * 2_000 + 0.05 * 2_100 + 0.05 * 2_200) / 0.15);
});

test("DCA refuses what Hyperliquid or the ladder would: under $10, out of bounds, no entry", () => {
  assert.equal(dcaLadder({ side: "long", entry: 100, coins: 0.05, count: 3, stepPct: 2, multiplier: 1, szDecimals: 2 }).problem, "BELOW_MINIMUM", "$5 orders");
  assert.equal(dcaLadder({ side: "long", entry: 100, coins: 1, count: 1, stepPct: 2, multiplier: 1, szDecimals: 2 }).problem, "RANGE", "one order is no ladder");
  assert.equal(dcaLadder({ side: "long", entry: 100, coins: 1, count: DCA.maxCount + 1, stepPct: 2, multiplier: 1, szDecimals: 2 }).problem, "RANGE");
  assert.equal(dcaLadder({ side: "long", entry: 100, coins: 1, count: 3, stepPct: 0, multiplier: 1, szDecimals: 2 }).problem, "RANGE");
  assert.equal(dcaLadder({ side: "long", entry: 100, coins: 1, count: 6, stepPct: 20, multiplier: 1, szDecimals: 2 }).problem, "RANGE", "a long's ladder past zero");
  assert.equal(dcaLadder({ side: "long", entry: 100, coins: 1, count: 3, stepPct: 2, multiplier: 0.5, szDecimals: 2 }).problem, "RANGE", "a shrinking multiplier is no DCA");
  assert.equal(dcaLadder({ side: "long", entry: 100, coins: 1, count: 3, stepPct: 2, multiplier: 4, szDecimals: 2 }).problem, "RANGE");
  assert.equal(dcaLadder({ side: "long", entry: null, coins: 1, count: 3, stepPct: 2, multiplier: 1, szDecimals: 2 }).problem, "NO_PRICE");
  assert.equal(dcaLadder({ side: "long", entry: 100, coins: 0, count: 3, stepPct: 2, multiplier: 1, szDecimals: 2 }).problem, "NO_AMOUNT");
});

test("a spot share spends a part of the quote on a buy and of the token on a sale, never more than is free", async () => {
  const { spotShare } = await import("./ticket-switches.ts");
  assert.deepEqual(spotShare("buy", { base: null, quote: 1_240.5 }, 25, 2), { usd: 310.12 });
  assert.deepEqual(spotShare("buy", { base: null, quote: 1_240.5 }, 100, 2), { usd: 1_240.5 });
  assert.deepEqual(spotShare("sell", { base: 3.217, quote: null }, 50, 2), { coins: 1.6 });
  assert.deepEqual(spotShare("sell", { base: 3.217, quote: null }, 100, 2), { coins: 3.21 }, "cut to the lot, never rounded up");
  assert.equal(spotShare("sell", { base: 0, quote: 100 }, 50, 2), null, "nothing to sell");
  assert.equal(spotShare("buy", { base: 1, quote: null }, 50, 2), null, "no dollars read yet");
  assert.equal(spotShare("buy", { base: 1, quote: 100 }, 0, 2), null);
  assert.equal(spotShare("buy", { base: 1, quote: 100 }, 120, 2), null);
});
