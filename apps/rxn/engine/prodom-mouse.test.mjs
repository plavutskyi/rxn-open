import assert from "node:assert/strict";
import test from "node:test";
import { clickPlan } from "./prodom.ts";
import { MOUSE_DEFAULT, MOUSE_SCHEMES, isMouseScheme, mouseMeans, sidePlan } from "./prodom-mouse.ts";

/**
 * The mouse in the pro order book: the left button buys and the right sells on any row (the scalper's habit), or the
 * left places on the row's own side and the right cancels — each a plan of the engine's, with its refusals.
 */

const LIVE = { state: "live", ageMs: 200 };
/** ETH perp around 3,050 at a tenth's tick. */
const ETH = { kind: "perp", szDecimals: 4 };
const BOOK = { bid: 3050.1, ask: 3050.2, fresh: LIVE };
const USD100 = { value: 100, unit: "usd" };
const at = (side, price, shift = false, book = BOOK) => sidePlan({ side, price, shift, book, quick: USD100, market: ETH });

test("the left button buys: a resting limit under the ask, at the market at the ask or over it", () => {
  /* Under the best bid, on it, and inside the spread: a post-only buy at the row. */
  assert.deepEqual(at("buy", 3049.5), { kind: "limit", side: "buy", price: "3049.5", size: "0.0327", usd: 0.0327 * 3049.5 });
  assert.equal(at("buy", 3050.1).kind, "limit");
  assert.equal(at("buy", 3050.15).price, "3050.1", "a buy never names a better price than the row: down to the tick");
  /* The sellers' side of the ladder: the order goes at once, against the best ask. */
  const taken = at("buy", 3050.2);
  assert.deepEqual(taken, { kind: "market", side: "buy", price: 3050.2, size: "0.0327", usd: 0.0327 * 3050.2, reduceOnly: false });
  assert.deepEqual(at("buy", 3061), taken, "any row over the ask: the same order at the market, not a limit far away");
});

test("the right button sells: a resting limit over the bid, at the market at the bid or under it", () => {
  const rests = at("sell", 3051);
  assert.equal(rests.kind, "limit");
  assert.equal(rests.side, "sell");
  assert.equal(rests.price, "3051");
  assert.equal(at("sell", 3050.2).kind, "limit", "on the best ask: it joins the queue");
  assert.equal(at("sell", 3050.15).price, "3050.2", "a sale rounds up to the tick");
  const taken = at("sell", 3050.1);
  assert.equal(taken.kind, "market");
  assert.equal(taken.side, "sell");
  assert.equal(taken.price, 3050.1, "counted at the best bid it meets");
  assert.deepEqual(at("sell", 3040), taken);
});

test("Shift sends the button's side at the market from any row", () => {
  assert.equal(at("buy", 3040, true).kind, "market");
  assert.equal(at("buy", 3040, true).price, 3050.2);
  assert.equal(at("sell", 3060, true).kind, "market");
  assert.equal(at("sell", 3060, true).price, 3050.1);
});

test("the same refusals as every plan: no fresh book, no price, under the minimum", () => {
  assert.deepEqual(at("buy", 3049, false, null), { kind: "refuse", reason: "NO_BOOK" });
  assert.deepEqual(at("buy", 3049, false, { ...BOOK, fresh: { state: "down", ageMs: 50 } }), { kind: "refuse", reason: "DOWN" });
  assert.deepEqual(at("sell", 3049, false, { ...BOOK, fresh: { state: "stale", ageMs: 20_000 } }), { kind: "refuse", reason: "STALE" });
  assert.deepEqual(at("buy", 3049, false, { bid: null, ask: null, fresh: LIVE }), { kind: "refuse", reason: "NO_BOOK" });
  assert.deepEqual(at("buy", 0), { kind: "refuse", reason: "NO_PRICE" });
  /* One side empty: a buy with no ask rests as a limit; at the market there is nothing to meet. */
  assert.equal(at("buy", 3050, false, { bid: 3049, ask: null, fresh: LIVE }).kind, "limit");
  assert.deepEqual(at("buy", 3050, true, { bid: 3049, ask: null, fresh: LIVE }), { kind: "refuse", reason: "NO_PRICE" });
  assert.deepEqual(sidePlan({ side: "buy", price: 3049, shift: false, book: BOOK, quick: { value: 1, unit: "usd" }, market: ETH }), { kind: "refuse", reason: "MINIMUM" });
});

test("a scheme decides what a button means: «sides» — left buys, right sells; «auto» — left places on the row's side, right cancels", () => {
  assert.deepEqual([...MOUSE_SCHEMES], ["sides", "auto"]);
  assert.equal(MOUSE_DEFAULT, "sides", "a new book opens with the habit of CScalp, Tiger.Trade and MetaScalp");
  assert.ok(isMouseScheme("auto") && !isMouseScheme("cscalp") && !isMouseScheme(null));
  const press = (scheme, button, price, shift = false) => mouseMeans({ scheme, button, price, column: "price", shift, book: BOOK, quick: USD100, market: ETH });
  /* «sides»: the button names the side on any row. */
  assert.deepEqual(press("sides", "left", 3049.5), { act: "order", plan: at("buy", 3049.5) });
  assert.deepEqual(press("sides", "right", 3049.5), { act: "order", plan: at("sell", 3049.5) });
  assert.equal(press("sides", "right", 3049.5).plan.kind, "market", "a right press under the bid sells at the market");
  assert.equal(press("sides", "left", 3051).plan.kind, "market");
  /* «auto»: as the book always did — and the right button is a cancel. */
  assert.deepEqual(press("auto", "left", 3049.5), { act: "order", plan: clickPlan({ price: 3049.5, column: "price", shift: false, book: BOOK, quick: USD100, market: ETH }) });
  assert.equal(press("auto", "left", 3051).plan.side, "sell");
  assert.deepEqual(press("auto", "right", 3051), { act: "cancel" });
});
