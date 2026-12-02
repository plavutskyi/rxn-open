import { test } from "node:test";
import assert from "node:assert/strict";

import { ghostMarks } from "./ghosts.ts";
import { parseTrades } from "./hyperliquid.ts";

const h = (n) => "0x" + String(n).repeat(64);
const raw = (tid, px, sz, side = "B", hash = h(tid)) => ({ coin: "BTC", side, px, sz, time: tid * 1_000, hash, tid, users: [] });

test("ghosts: the market's taker orders at or over its threshold, as the core's trade marks — someone else's, newest kept", () => {
  const trades = parseTrades([raw(1, "100000.0", "3"), raw(2, "100000.0", "1"), raw(3, "100010.0", "2", "A"), raw(4, "100020.0", "1.5", "B", h(4)), raw(5, "100030.0", "1.5", "B", h(4))]);
  const marks = ghostMarks(trades, 250_000);
  assert.deepEqual(
    marks.map((m) => [m.id, m.t, m.price, m.side, m.label]),
    [
      ["ghost-1", 1_000, "100000.0", "buy", "$300K"],
      ["ghost-4", 4_000, "100030.0", "buy", "$300K"],
    ],
    "one taker's sweep is one ghost, at the last level it reached",
  );
  for (const m of marks) {
    assert.equal(m.kind, "trade");
    assert.equal(m.own, false);
  }
  assert.equal(ghostMarks(trades, 150_000, 1).length, 1);
  assert.deepEqual(ghostMarks(trades, Infinity), [], "no threshold yet, no ghost");
});
