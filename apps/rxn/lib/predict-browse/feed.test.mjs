import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { oneEach, onShelf, questionKey } from "./feed.ts";
import { shelf2On, SHELF2_SWITCH } from "./shelf.ts";

// The grid lists Hyperliquid's own events unless the second shelf is on, and each event once.

const hip = (id, title, volume = 1_000) => ({ id, title, volume });
const agg = (id, title, volume = 1_000) => ({ id, title, volume, agg: { venues: ["polymarket"], marketCount: 1, whole: false } });

test("the second shelf is off unless its word says on", () => {
  assert.equal(SHELF2_SWITCH, "RXN_PREDICT_SHELF2");
  for (const word of ["1", "true", "YES", " on "]) assert.equal(shelf2On({ RXN_PREDICT_SHELF2: word }), true, word);
  for (const word of [undefined, "", "0", "false", "no", "off", "maybe"]) assert.equal(shelf2On({ RXN_PREDICT_SHELF2: word }), false, String(word));
  assert.equal(shelf2On({}), false);
});

test("off, the grid holds Hyperliquid's events alone; on, both shelves as before", () => {
  const list = [hip("o1", "BTC above $100k"), agg("agg:1", "Fed decision"), hip("q2", "NBA Champion")];
  assert.deepEqual(onShelf(list, false).map((e) => e.id), ["o1", "q2"]);
  assert.equal(onShelf(list, true), list, "on: the list as it is");
  const own = [hip("o1", "a"), hip("o2", "b")];
  assert.equal(onShelf(own, false), own, "nothing to take out: the same list");
});

test("an event stands once: by id, then by its question — the busier kept, Hyperliquid's on a tie", () => {
  const list = [hip("q1", "NBA Champion 2027?", 5_000), agg("agg:nba", "NBA champion 2027", 90_000), hip("q1", "NBA Champion 2027?", 5_000), hip("o2", "BTC above $100,000")];
  const kept = oneEach(list);
  assert.deepEqual(kept.map((e) => e.id), ["agg:nba", "o2"], "the busier listing in the first's place");
  const tie = oneEach([agg("agg:m", "Lakers vs. Celtics", 10), hip("q9", "lakers vs celtics", 10)]);
  assert.deepEqual(tie.map((e) => e.id), ["q9"], "a tie keeps Hyperliquid's own");
  const plain = [hip("a", "One"), hip("b", "Two")];
  assert.equal(oneEach(plain), plain, "nothing twice: the same list");
  assert.equal(questionKey("  Will Édouard  Philippe win?  "), "will edouard philippe win");
  assert.deepEqual(oneEach([hip("x", ""), hip("y", "")]).map((e) => e.id), ["x", "y"], "no words, no key: never merged");
});

test("the section reads the shelf from the build only, and the list of AGG is never asked for while it is off", () => {
  const feed = readFileSync(new URL("../predictions/agg-feed.ts", import.meta.url), "utf8");
  assert.match(feed, /import \{ SHELF2 \} from '\.\.\/network\.ts';/);
  assert.match(feed, /if \(!SHELF2\) \{\n    void aggOpen\(\);\n    return \(\) => undefined;\n  \}/, "startAgg reads only the status while the shelf is off: never the list");
  const network = readFileSync(new URL("../network.ts", import.meta.url), "utf8");
  assert.match(network, /NEXT_PUBLIC_RXN_PREDICT_SHELF2: predictionsOf\(env\.RXN_PREDICTIONS, trading\) !== 'off' && shelf2On\(env\) \? 'on' : 'off'/);
});
