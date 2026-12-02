/**
 * «Plan first» offers no plan for a way out — an order that only works the position held down, in either
 * ticket, on either side — and still plans a flip past the position, which is an entry. The simple ticket's button on
 * the far side of a position closes it whole: that side is its close, whatever amount is typed.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { NO_PLAN_ORDER, onlyReduces, plannedSides, quotedPlanOrder, simplePlanOrders } from "../../components/trading/ticket/plan-order.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** A side's quote: coins, what of them opens, whether it works against a position held. */
const side = (sizeNumber, opening, reduces, entry = 100_000) => ({ quote: { leverage: 1, ticket: { sizeNumber, opening, reduces, entry } } });
const opens = (size) => ({ opens: true, size, valueUsd: size * 100_000, leverage: 1, reduces: false });

test("a way out has no plan: a long held — Short only reduces; a short held — Long only reduces; the other side is planned", () => {
  /* A long of 0.01 held: Short for 0.004 works it down, Long for 0.004 adds to it. */
  const longHeld = { long: opens(0.004), short: { opens: false, size: 0.004, valueUsd: 400, leverage: 1, reduces: true } };
  assert.deepEqual(plannedSides("simple", null, longHeld), ["long"]);
  assert.deepEqual(plannedSides("pro", "short", longHeld), [], "the professional ticket on Short: no card");
  assert.deepEqual(plannedSides("pro", "long", longHeld), ["long"]);
  /* A short held: the mirror. */
  const shortHeld = { long: { opens: false, size: 0.004, valueUsd: 400, leverage: 1, reduces: true }, short: opens(0.004) };
  assert.deepEqual(plannedSides("simple", null, shortHeld), ["short"]);
  assert.deepEqual(plannedSides("pro", "long", shortHeld), []);
  assert.deepEqual(plannedSides("pro", "short", shortHeld), ["short"]);
  /* Nothing held, nothing typed: both sides are planned — the card is there to make a plan before the first order. */
  assert.deepEqual(plannedSides("simple", null, {}), ["long", "short"]);
  assert.deepEqual(plannedSides("simple", null, { long: NO_PLAN_ORDER, short: NO_PLAN_ORDER }), ["long", "short"]);
  assert.deepEqual(plannedSides("pro", null, {}), [], "the professional ticket with no side picked: none");
});

test("a flip — more than the position held — opens the other way: it is an entry, and the card plans it", () => {
  /* A long of 0.01 held; Short for 0.025 closes it and opens a short of 0.015. */
  const flip = side(0.025, 0.015, true);
  assert.equal(onlyReduces(flip.quote.ticket), false);
  assert.deepEqual(quotedPlanOrder(flip), { opens: true, size: 0.025, valueUsd: 2_500, leverage: 1, reduces: false });
  assert.deepEqual(plannedSides("pro", "short", { short: quotedPlanOrder(flip) }), ["short"]);
  /* Exactly the position: it closes, opens nothing — a way out. */
  const exact = side(0.01, 0, true);
  assert.equal(onlyReduces(exact.quote.ticket), true);
  assert.deepEqual(plannedSides("pro", "short", { short: quotedPlanOrder(exact) }), []);
  /* Nothing held: an order that opens. */
  assert.deepEqual(quotedPlanOrder(side(0.01, 0.01, false)).reduces, false);
  assert.equal(onlyReduces(null), false);
  assert.equal(onlyReduces({ reduces: true, opening: 0, sizeNumber: 0 }), false, "nothing to send is not a way out");
});

test("the simple ticket: the button on the far side of a position closes it whole — that side is its close, never the amount typed", () => {
  /* A long held at the simple ticket's terms; $500 typed. The Short quote of the typed amount would flip — but the Short
     button sends the close of the whole position, so that side is a way out: no card, and it never waits on the rules. */
  const count = { long: side(0.005, 0.005, false), short: side(0.025, 0.015, true), close: { request: { side: "short" }, usd: 1_000 } };
  const orders = simplePlanOrders(count);
  assert.deepEqual(orders.short, { opens: false, size: null, valueUsd: 1_000, leverage: null, reduces: true });
  assert.deepEqual(orders.long, { opens: true, size: 0.005, valueUsd: 500, leverage: 1, reduces: false });
  assert.deepEqual(plannedSides("simple", null, orders), ["long"]);
  /* A short held: the Long button closes it. */
  const mirror = simplePlanOrders({ long: side(0.025, 0.015, true), short: side(0.005, 0.005, false), close: { request: { side: "long" }, usd: 1_000 } });
  assert.equal(mirror.long.reduces, true);
  assert.equal(mirror.long.opens, false);
  assert.deepEqual(plannedSides("simple", null, mirror), ["short"]);
  /* Nothing held: both sides are their quotes, both planned. */
  const fresh = simplePlanOrders({ long: side(0.005, 0.005, false), short: side(0.005, 0.005, false), close: null });
  assert.deepEqual(plannedSides("simple", null, fresh), ["long", "short"]);
  /* Nothing typed: nothing to send on either side — still both planned. */
  assert.deepEqual(simplePlanOrders({ long: null, short: null, close: null }), { long: NO_PLAN_ORDER, short: NO_PLAN_ORDER });
});

/* The card itself is drawn and read in `plan-card.test.mjs`: no card for a way out, its chips only the sides it plans. */
test("the simple ticket hands the card this one answer", () => {
  assert.match(read("components/trading/SimpleView.tsx"), /const planOrders = simplePlanOrders\(count\);/);
  assert.match(read("components/trading/SimpleView.tsx"), /send1\(words, request, NO_PLAN_ORDER\)/, "the close press is a way out to the rules");
  assert.match(read("components/trading/ticket/plan-gate.ts"), /export \{ onlyReduces, type PlanOrder \} from '\.\/plan-order\.ts';/);
});
