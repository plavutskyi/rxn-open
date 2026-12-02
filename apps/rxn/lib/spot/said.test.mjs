import { test } from "node:test";
import assert from "node:assert/strict";

import { practiceLine, restLineGone } from "./said.ts";

test("practice: «rests» only while the order rests; a cancel is said; the next order never stands under the last one's words", () => {
  const rested = { ok: true, fill: null, problem: null, rested: 7 };
  assert.equal(practiceLine(rested, [7, 3]), "resting");
  assert.equal(practiceLine(rested, [3]), null, "filled by the market since: the line goes");
  assert.equal(practiceLine({ ok: true, fill: null, problem: null, rested: null, cancelled: true }, []), "cancelled");
  assert.equal(practiceLine({ ok: true, fill: { side: "sell" }, problem: null, rested: null }, []), "sold");
  assert.equal(practiceLine({ ok: false, fill: null, problem: "BELOW_MINIMUM", rested: null }, []), "problem");
  assert.equal(practiceLine({ ok: false, fill: null, problem: "NO_ORDER", rested: null }, []), null);
  assert.equal(practiceLine(null, []), null);
});

test("live: the «rests» line goes once the order is no longer open — and only that line", () => {
  const rest = { oid: 42, text: "Your order rests at 62,012" };
  assert.equal(restLineGone(rest, [{ oid: 42 }], rest.text), false, "still resting");
  assert.equal(restLineGone(rest, [], rest.text), true, "cancelled or filled: gone");
  assert.equal(restLineGone(rest, null, rest.text), false, "open orders not read yet: nothing decided");
  assert.equal(restLineGone(rest, [], "Order cancelled"), false, "another line now: it stays");
  assert.equal(restLineGone(null, [], "anything"), false);
});
