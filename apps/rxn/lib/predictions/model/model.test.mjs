// Model v2 in RXN: the state machine, the mark and the keys — its own tests.
import assert from "node:assert/strict";
import test from "node:test";

import { eventTiers, polymarketKey, rollupStatus, sortTiers } from "./keys.ts";
import { POSITION_STATES, canTransition, isFinal, isTerminal, markAtSell, nextStates, replay, transition, unrealizedPnl } from "./position.ts";

/* ------------------------------------------------------------- the state machine */

test("the main path walks from a signature to the payout", () => {
  const r = replay("Signed", ["Filling", "Open", "Locked", "Resolving", "Disputed", "Resolving", "Settled", "Paid"]);
  assert.deepEqual(r, { ok: true, state: "Paid" });
});

test("a partial fill can fill further, and a voided market refunds from any live state", () => {
  assert.equal(replay("Signed", ["Filling", "Partial", "Filling", "Open"]).ok, true);
  for (const s of ["Filling", "Partial", "Open", "Locked", "Resolving", "Disputed"]) assert.equal(canTransition(s, "Refunded"), true, s);
});

test("an atomic swap is open the moment it lands; a round with no dispute window settles from resolving", () => {
  assert.equal(canTransition("Signed", "Open"), true);
  assert.equal(canTransition("Resolving", "Settled"), true);
});

test("nothing goes back, and terminal states lead nowhere", () => {
  assert.equal(canTransition("Open", "Filling"), false);
  assert.equal(canTransition("Settled", "Open"), false);
  assert.equal(canTransition("Paid", "Settled"), false);
  for (const s of ["Paid", "Refunded", "Cancelled", "Expired", "Closed"]) {
    assert.equal(isTerminal(s), true, s);
    assert.deepEqual(nextStates(s), []);
  }
  for (const s of ["Signed", "Filling", "Open", "Partial", "Locked", "Resolving", "Disputed", "Settled"]) assert.equal(isTerminal(s), false, s);
});

test("cancelled and expired come only before a fill; closed only after one", () => {
  assert.equal(canTransition("Signed", "Cancelled"), true);
  assert.equal(canTransition("Filling", "Expired"), true);
  assert.equal(canTransition("Open", "Cancelled"), false);
  assert.equal(canTransition("Open", "Closed"), true);
  assert.equal(canTransition("Signed", "Closed"), false);
});

test("a refused step names both ends and stops the replay there", () => {
  const r = transition("Open", "Signed");
  assert.equal(r.ok, false);
  assert.equal(r.reason, "Open cannot become Signed");
  const walked = replay("Signed", ["Open", "Paid", "Settled"]);
  assert.deepEqual(walked, { ok: false, from: "Open", to: "Paid", reason: "Open cannot become Paid" });
});

test("the same state again is no step at all", () => {
  assert.deepEqual(transition("Open", "Open"), { ok: true, state: "Open" });
});

test("every state has a row in the table", () => {
  for (const s of POSITION_STATES) assert.ok(Array.isArray(nextStates(s)), s);
  for (const s of POSITION_STATES) for (const n of nextStates(s)) assert.ok(POSITION_STATES.includes(n), `${s} → ${n}`);
});

test("a settled position that lost is final; one with a payout waits for Paid", () => {
  assert.equal(isFinal({ state: "Settled", claimable: false }, 0), true);
  assert.equal(isFinal({ state: "Settled", claimable: true }, 12), false);
  assert.equal(isFinal({ state: "Paid", claimable: false }, null), true);
});

/* ------------------------------------------------------------- the mark */

const AT = "2026-10-29T12:00:00.000Z";

test("a position is marked at the price it sells for, not the mid", () => {
  const legs = [{ marketId: "m", outcomeId: "yes", label: "Yes", contracts: 10, avgPrice: 0.5, costUsd: 5 }];
  const book = { bid: 0.6, ask: 0.66 };
  const mark = markAtSell(legs, () => book.bid, AT);
  assert.deepEqual(mark, { price: 0.6, valueUsd: 6, basis: "sell", at: AT });
  assert.equal(unrealizedPnl(mark, 5), 1);
});

test("a combo with one leg no one buys is unknown, never worth zero", () => {
  const legs = [
    { marketId: "a", outcomeId: "y", label: "Yes", contracts: 2, avgPrice: 0.4, costUsd: 0.8 },
    { marketId: "b", outcomeId: "y", label: "Yes", contracts: 2, avgPrice: 0.4, costUsd: 0.8 },
  ];
  const mark = markAtSell(legs, (l) => (l.marketId === "a" ? 0.5 : null), AT);
  assert.deepEqual(mark, { price: null, valueUsd: null, basis: "none", at: AT });
  assert.equal(unrealizedPnl(mark, 1.6), null);
  const both = markAtSell(legs, () => 0.5, AT);
  assert.equal(both.valueUsd, 2);
  assert.equal(both.price, null, "a combo has no single per-share price");
});

test("an out-of-range sell price is refused", () => {
  const legs = [{ marketId: "m", outcomeId: "y", label: "Yes", contracts: 1, avgPrice: null, costUsd: null }];
  assert.equal(markAtSell(legs, () => 1.2, AT).basis, "none");
});

/* ------------------------------------------------------------- keys and roll-ups */

test("only the same Polymarket tokens share a key, in any order", () => {
  const a = polymarketKey("polymarket", ["111111111", "222222222"]);
  assert.equal(a, "polymarket:111111111,222222222");
  assert.equal(polymarketKey("Polymarket", ["222222222", "111111111"]), a);
  assert.equal(polymarketKey("kalshi", ["111111111"]), null);
  assert.equal(polymarketKey("polymarket", []), null);
  assert.equal(polymarketKey("polymarket", ["111111111", null]), null, "one missing token: no key, no guess");
  assert.equal(polymarketKey("polymarket", ["KXF1-25-LN"]), null);
});

test("tiers sort S, I, X and an event rolls its markets' status up", () => {
  assert.deepEqual(sortTiers(["X", "S", "I", "S"]), ["S", "I", "X"]);
  assert.deepEqual(eventTiers([{ tier: "I" }, { tier: "S" }]), ["S", "I"]);
  assert.equal(rollupStatus([{ status: "resolved" }, { status: "open" }]), "open");
  assert.equal(rollupStatus([{ status: "resolved" }, { status: "resolving" }]), "resolving");
  assert.equal(rollupStatus([]), "unknown");
});

