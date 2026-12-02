import { test } from "node:test";
import assert from "node:assert/strict";

import { guardReached, practiceGuardAt } from "../../practice/guard.ts";
import { guardPlace } from "./guard.ts";

test("the Guard in practice stands where the live Guard would: the same place for a long and a short, on the venue's grid", () => {
  const cases = [
    { side: "long", entry: 76_858, liquidation: 38_953, szDecimals: 5 },
    { side: "short", entry: 76_858, liquidation: 115_120, szDecimals: 5 },
    { side: "long", entry: 2_431.5, liquidation: 2_190.2, szDecimals: 4 },
    { side: "short", entry: 0.21734, liquidation: 0.2391, szDecimals: 0 },
  ];
  for (const c of cases) {
    const live = guardPlace({ ...c, mark: c.entry });
    assert.equal(live.problem, null);
    assert.equal(practiceGuardAt(c), live.trigger, `${c.side} ${c.entry}`);
  }
  assert.equal(practiceGuardAt({ side: "long", entry: 100, liquidation: null, szDecimals: 2 }), null);
});

test("the Guard is reached at its price or past it, on the position's side", () => {
  assert.equal(guardReached("long", 46_534, 46_534), true);
  assert.equal(guardReached("long", 46_534, 46_600), false);
  assert.equal(guardReached("short", 100, 101), true);
  assert.equal(guardReached("short", 100, null), false);
});
