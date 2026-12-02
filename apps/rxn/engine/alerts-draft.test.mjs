import assert from "node:assert/strict";
import test from "node:test";

import { DRAFT_KINDS, blankDraft, conditionOf, draftOf, readNumber } from "./alerts-draft.ts";

test("numbers as people type them", () => {
  assert.equal(readNumber("80 000"), 80000);
  assert.equal(readNumber("80 000,5"), 80000.5);
  assert.equal(readNumber("0,01"), 0.01);
  assert.equal(readNumber("$2,000,000"), 2000000);
  assert.equal(readNumber("−500"), -500);
  assert.equal(readNumber("12%"), 12);
  assert.equal(readNumber(".5"), 0.5);
  assert.equal(readNumber(""), null);
  assert.equal(readNumber("1e9"), null);
  assert.equal(readNumber("abc"), null);
  assert.equal(readNumber("1,2,3"), null);
});

test("every kind goes into a condition and comes back the same", () => {
  for (const kind of DRAFT_KINDS) {
    const draft = { ...blankDraft(kind, "BTC"), text: kind === "fundingDue" ? "10" : kind === "pnl" ? "-250" : kind === "price" || kind === "wall" || kind === "free" ? "1500" : "5" };
    const condition = conditionOf(draft);
    assert.ok(condition, kind);
    const back = draftOf(condition);
    assert.equal(back.kind, kind);
    assert.equal(readNumber(back.text) ?? 0, kind === "order" ? 0 : readNumber(draft.text), kind);
    assert.deepEqual(conditionOf(back), condition, kind);
  }
});

test("units: funding per the chosen unit becomes per hour; per cent becomes a fraction", () => {
  assert.deepEqual(conditionOf({ ...blankDraft("funding", "ETH"), text: "0.01", unit: "8h" }), { kind: "funding", coin: "ETH", op: "above", value: 0.0001 / 8, unit: "8h" });
  assert.equal(conditionOf({ ...blankDraft("liqDistance", null), text: "5" }).value, 0.05);
  assert.equal(conditionOf({ ...blankDraft("imbalance", "BTC"), text: "70" }).value, 0.7);
});

test("out of range or empty: no condition", () => {
  assert.equal(conditionOf({ ...blankDraft("price", "BTC"), text: "" }), null);
  assert.equal(conditionOf({ ...blankDraft("price", "BTC"), text: "-5" }), null);
  assert.equal(conditionOf({ ...blankDraft("imbalance", "BTC"), text: "150" }), null);
  assert.equal(conditionOf({ ...blankDraft("fundingDue", null), text: "90" }), null);
  assert.equal(conditionOf({ ...blankDraft("fundingDue", null), text: "2.5" }), null);
  assert.equal(conditionOf({ ...blankDraft("price", null), text: "100" }), null, "a price needs a market");
});

test("a move: its size typed as a number, its direction and window from the form", () => {
  const up = conditionOf({ ...blankDraft("move", "ETH"), text: "2.5", minutes: 5 });
  assert.deepEqual(up, { kind: "move", coin: "ETH", minutes: 5, op: "above", value: 0.025 });
  const down = conditionOf({ ...blankDraft("move", "ETH"), op: "below", text: "-3" });
  assert.deepEqual(down, { kind: "move", coin: "ETH", minutes: 15, op: "below", value: -0.03 });
  assert.equal(draftOf(down).text, "3");
});
