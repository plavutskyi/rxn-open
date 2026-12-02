import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { listedHolds } from "./listed.ts";

/**
 * Two quotes windows on one desk page, both showing spot: each keeps its own pairs live. Closing one used to clear the
 * spot store's list for both — the other window's spot prices froze.
 */

test("two lists hold their pairs; one closes — the other's stay live", () => {
  const applied = [];
  const lists = listedHolds((coins) => applied.push([...coins].sort()));
  const left = lists.hold(new Set(["@107", "@142"]));
  const right = lists.hold(new Set(["@142", "PURR/USDC"]));
  assert.deepEqual(applied.at(-1), ["@107", "@142", "PURR/USDC"], "both lists' pairs, each once");
  left();
  assert.deepEqual(applied.at(-1), ["@142", "PURR/USDC"], "the closed list takes only its own away");
  left();
  assert.deepEqual(applied.at(-1), ["@142", "PURR/USDC"], "let go twice: nothing more taken");
  right();
  assert.deepEqual(applied.at(-1), [], "the last list gone: nothing kept live");
  assert.equal(lists.now().size, 0);
});

test("a list that changes its pairs swaps its own, never the other's", () => {
  const applied = [];
  const lists = listedHolds((coins) => applied.push([...coins].sort()));
  const other = lists.hold(new Set(["@1"]));
  let mine = lists.hold(new Set(["@2"]));
  /* The quotes' effect on new pairs: its cleanup, then the new hold. */
  mine();
  mine = lists.hold(new Set(["@3"]));
  assert.deepEqual(applied.at(-1), ["@1", "@3"]);
  other();
  mine();
});

test("the desk's quotes hold their pairs through the page's lists — no window clears the store for another", () => {
  const quotes = readFileSync(new URL("../../components/quotes/useQuotes.ts", import.meta.url), "utf8");
  assert.match(quotes, /const lists = \(\): ListedHolds => \(pageLists \?\?= listedHolds\(\(coins\) => useSpot\.getState\(\)\.setListed\(coins\)\)\);/);
  assert.match(quotes, /if \(!on \|\| !coins\) return;\n    return lists\(\)\.hold\(new Set\(coins\.split\(','\)\)\);/);
  assert.doesNotMatch(quotes, /setListed\(new Set\(\)\)/, "no cleanup that empties every list's pairs");
});
