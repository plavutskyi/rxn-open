import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { batchRefusal } from "./batch.ts";
import { setOrderGate } from "../order-gate.ts";

/**
 * A grid's or a bot's batch on Demo, as the desk's limits weigh it: whole, as the live grid's batch is weighed
 * in one action. Before, each paper order asked alone: at a limit of ten trades a grid of twelve placed its first orders
 * and was refused on the rest — a grid in part, where the live one sends all of it or none.
 */

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const batch = (n) => Array.from({ length: n }, (_, i) => ({ side: i % 2 ? "sell" : "buy", price: 100 + (i % 2 ? 1 : -1) * (i + 1), size: 0.1 }));

test("the batch is weighed in one ask with every order that opens: all of it goes, or none", () => {
  const asks = [];
  const release = setOrderGate({ ask: (mode, orders) => (asks.push([mode, orders.length]), orders.length > 10 ? "TRADES" : null), words: (code) => `desk ${code}` });
  try {
    assert.equal(batchRefusal("SOL", 0, batch(12)), "page:TRADES", "twelve at a limit of ten: refused whole");
    assert.equal(batchRefusal("SOL", 0, batch(6)), null);
    assert.deepEqual(asks, [["paper", 12], ["paper", 6]], "one ask a batch, never one an order");
    /* Long 1: the sells only bring it down — the way out — and are not weighed; the buys are. */
    assert.equal(batchRefusal("SOL", 1, batch(4)), null);
    assert.deepEqual(asks.at(-1), ["paper", 2]);
    assert.equal(batchRefusal("SOL", 0, []), null, "nothing to weigh");
  } finally {
    release();
  }
});

test("the paper grid and the DCA bot weigh their batch first, then place each order as weighed", () => {
  const grid = read("./grid.ts");
  assert.match(grid, /if \(place\.length > 0 && !pageAllowsBatch\(coin, place\)\) return stopPracticeGrid\(coin, 'REFUSED'\);\n  for \(const o of place\) \{\n    const answer = placeGridOrder\(coin, o, g\.plan\.szDecimals, true\);/);
  const bots = read("./bots.ts");
  assert.match(bots, /if \(buys\.length > 0 && !pageAllowsBatch\(b\.coin, buys\)\) \{/);
  assert.match(bots, /placeGridOrder\(b\.coin, \{ side: 'buy', price: a\.price, size: a\.size \}, p\.szDecimals, true\)/);
  const engine = read("./engine.ts");
  assert.match(engine, /const page = batchRefusal\(coin, Number\(book\?\.state\(\)\.position\?\.size \?\? 0\) \|\| 0, orders\);/);
  assert.match(engine, /return asMoved\(weighed, \(\) => book\.take\(draft\)\);/, "an order of a weighed batch is not weighed again alone");
});
