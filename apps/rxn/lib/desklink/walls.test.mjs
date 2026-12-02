import assert from "node:assert/strict";
import test from "node:test";

import { wallChanges } from "./walls.ts";
import { densityMatches, fireDensity, tierOf, WALL_TIERS } from "../../engine/screen.ts";

const book = (bids, asks) => ({ bids: bids.map(([price, size]) => ({ price, size })), asks: asks.map(([price, size]) => ({ price, size })) });

test("the bars: how many a level's dollars reach", () => {
  assert.equal(tierOf(50_000), 0);
  assert.equal(tierOf(250_000), 2);
  assert.equal(tierOf(6_600_000), 6);
  assert.deepEqual(WALL_TIERS.slice(0, 3), [100_000, 250_000, 500_000]);
});

test("a level crossing a bar up appears, down or gone vanishes; one moving inside a bar says nothing", () => {
  // Ask at 101: $606K → $1K (vanish); ask at 103: $0 → $824K (appear, within both books' asks 101–103 and 101–104);
  // bid at 99: $1.98M → $1.49M (inside the $1M–$2.5M bar: nothing).
  const one = book([[100, 2], [99, 20_000], [98, 1]], [[101, 6_000], [102, 1], [103, 0.5], [104, 1]]);
  const two = book([[100, 2], [99, 15_000], [98, 1]], [[101, 10], [102, 1], [103, 8_000], [104, 1]]);
  const changes = wallChanges(one, two, "BTC", "perp", 7);
  assert.deepEqual(changes.map((c) => [c.state, c.side, c.price, Math.round(c.was), Math.round(c.usd)]), [
    ["vanish", "ask", 101, 606_000, 1_010],
    ["appear", "ask", 103, 52, 824_000],
  ]);
  assert.deepEqual(changes[1], { coin: "BTC", market: "perp", side: "ask", price: 103, size: 8_000, usd: 824_000, was: 51.5, state: "appear", at: 7 });
});

test("a level gone from inside the book vanishes; one out of either book's reach neither comes nor goes", () => {
  const one = book([[100, 2], [99, 20_000], [90, 9_000]], [[101, 1]]);
  // The bid at 99 is gone from inside the newer book (95–100); the one at 90 fell out of its reach.
  const two = book([[100, 2], [95, 1]], [[101, 1], [120, 9_000]]);
  const changes = wallChanges(one, two, "ETH", "spot", 3);
  assert.deepEqual(changes.map((c) => [c.state, c.side, c.price, c.usd]), [["vanish", "bid", 99, 0]]);
});

test("the model's wall: $6.6M shrinking to $0.47M is gone for an alert of $5M or $1M, not for one of $250K", () => {
  const big = book([[68_200, 1]], [[68_309, 97.0123], [68_317, 1]]);
  const small = book([[68_200, 1]], [[68_309, 6.9295], [68_317, 1]]);
  const [change] = wallChanges(big, small, "BTC", "perp", 9);
  assert.equal(change.state, "vanish");
  const rule = (minUsd, on = "both") => ({ id: `r${minUsd}`, kind: "density", coin: null, market: null, base: null, minUsd, on, made: 0 });
  assert.equal(densityMatches(rule(5_000_000), change), true);
  assert.equal(densityMatches(rule(1_000_000), change), true);
  assert.equal(densityMatches(rule(250_000), change), false);
  assert.equal(densityMatches(rule(5_000_000, "appear"), change), false);
  const [back] = wallChanges(small, big, "BTC", "perp", 10);
  assert.equal(back.state, "appear");
  assert.equal(densityMatches(rule(5_000_000), back), true);
  // A wall gone is told by the dollars it held.
  assert.equal(Math.round(fireDensity([rule(5_000_000)], change, "BTC")[0].value), Math.round(68_309 * 97.0123));
  assert.equal(Math.round(fireDensity([rule(5_000_000)], back, "BTC")[0].value), Math.round(68_309 * 97.0123));
});
