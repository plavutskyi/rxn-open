import { test } from "node:test";
import assert from "node:assert/strict";

import { gridFixAnswer, gridFixOf } from "../../components/trading/grid-fix.ts";

/**
 * What clears a market for a grid (`components/trading/grid-fix.ts`), as behaviour: the live grid's
 * button asks for the position first, then the person's orders as they stood at the press — never the Guard — and the
 * answer does exactly that against the market as it stands. Here, in the trading code: the door lets only it reach that
 * module (`tests/door.test.mjs`).
 */

/** An order as `engine/info.ts` reads it: enough of one for the grid's question. */
const order = (oid, extra = {}) => ({ oid, cloid: null, coin: "BTC", side: "buy", type: "limit", limitPrice: 70000, triggerPrice: null, triggerCondition: null, size: 0.001, originalSize: 0.001, reduceOnly: false, tif: "Gtc", positionTpsl: false, time: oid, ...extra });
const GUARD = order(92, { cloid: "0x72786e6775617264874a2f602b676b00", side: "sell", type: "stopMarket", triggerPrice: 60000, reduceOnly: true, tif: null });

test("a market for a grid: the position first, then the person's orders as listed at the press — never the Guard, which waits a moment", () => {
  const held = gridFixOf("BTC", true, [order(90), GUARD]);
  assert.deepEqual([held.blocked, held.ask], ["NOT_FLAT", { what: "position", coin: "BTC" }]);
  const orders = gridFixOf("BTC", false, [order(90), order(91), GUARD, order(95, { coin: "ETH" })]);
  assert.equal(orders.blocked, "NOT_FLAT");
  assert.deepEqual(orders.ask.orders.map((o) => o.oid), [90, 91], "the Guard and another market's order are not on the list");
  /* Only an orphan Guard is left: its keeper takes it off — no dead button asking to cancel nothing. */
  assert.deepEqual(gridFixOf("BTC", false, [GUARD]), { blocked: "SETTLING", ask: null, mine: [] });
  assert.deepEqual(gridFixOf("BTC", false, []), { blocked: null, ask: null, mine: [] });
});

test("the answer to «Cancel BTC orders» cancels exactly what it listed — none once a position stands, an order come since asks again", () => {
  const asked = gridFixOf("BTC", false, [order(90), order(91)]).ask;
  /* Still as listed: both, in one action. */
  assert.deepEqual(gridFixAnswer(asked, { coin: "BTC", held: false, mine: [order(90), order(91)] }), { kind: "cancel", oids: [90, 91] });
  /* One filled meanwhile: the other alone. */
  assert.deepEqual(gridFixAnswer(asked, { coin: "BTC", held: false, mine: [order(91)] }), { kind: "cancel", oids: [91] });
  /* One placed since: the question again, with it — nothing cancelled unseen. */
  const again = gridFixAnswer(asked, { coin: "BTC", held: false, mine: [order(90), order(91), order(96)] });
  assert.equal(again.kind, "ask");
  assert.deepEqual(again.ask.orders.map((o) => o.oid), [90, 91, 96]);
  /* A position stands now: its exits they may be — nothing. */
  assert.deepEqual(gridFixAnswer(asked, { coin: "BTC", held: true, mine: [order(90)] }), { kind: "none" });
  /* Another market on screen: the question was the other one's. */
  assert.deepEqual(gridFixAnswer(asked, { coin: "ETH", held: false, mine: [] }), { kind: "none" });
  /* The position: closed while it is still held, nothing once it is gone. */
  const position = { what: "position", coin: "BTC" };
  assert.deepEqual(gridFixAnswer(position, { coin: "BTC", held: true, mine: [] }), { kind: "close" });
  assert.deepEqual(gridFixAnswer(position, { coin: "BTC", held: false, mine: [] }), { kind: "none" });
});
