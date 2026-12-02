import assert from "node:assert/strict";
import test from "node:test";

import { closeShare, markOf, notionalOf, ownFill } from "./agent-position.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);

test("the agent's part on a shared account: the person's 1 BTC from $50 000 never becomes the agent's profit", () => {
  // The person holds 1 BTC from $50 000; the agent buys 0.1 at $100 000.
  const add = ownFill(null, 1, 0.1, 100_000, true);
  assert.deepEqual(add, { lot: { q: 0.1, entry: 100_000, counted: true }, closed: 0, pnl: 0 });
  // The agent's order sells everything, 1.1, at $101 000: its 0.1 gains $100; the person's 1 BTC is the person's.
  const out = ownFill(add.lot, 1.1, -1.1, 101_000, true);
  assert.equal(out.lot, null);
  near(out.closed, 0.1);
  near(out.pnl, 100);
  // Hyperliquid's closedPnl for that order would have been ≈ (101 000 − 54 545) × 1.1 ≈ $51 100.
});

test("an order of the agent adds at a new average entry, closes from its own entry, and opens past the account's zero only", () => {
  const a = ownFill(null, 0, 1, 100, true).lot;
  const b = ownFill(a, 1, 1, 110, true).lot;
  near(b.entry, 105);
  const cut = ownFill(b, 2, -0.5, 120, true);
  near(cut.pnl, 7.5);
  near(cut.lot.q, 1.5);
  near(cut.lot.entry, 105);
  // An account of its own: selling 3.5 closes its 1.5 and opens 2 short at the fill's price.
  const flip = ownFill(cut.lot, 1.5, -3.5, 100, true);
  near(flip.pnl, -7.5);
  assert.deepEqual(flip.lot, { q: -2, entry: 100, counted: true });
  // The same order beside the person's 5 long: the rest closes the person's part, nothing of the agent's is opened.
  const beside = ownFill(cut.lot, 6.5, -3.5, 100, true);
  assert.equal(beside.lot, null);
  // Not said by Hyperliquid: the agent's part is all of it.
  assert.deepEqual(ownFill(cut.lot, null, -3.5, 100, false).lot, { q: -2, entry: 100, counted: false });
  assert.deepEqual(ownFill(null, 0, 0, 100, true), { lot: null, closed: 0, pnl: 0 });
});

test("a close without its tag takes the agent's share from its own entry; the mark and the notional", () => {
  const lot = { q: -2, entry: 50, counted: true };
  const c = closeShare(lot, 0.5, 40);
  near(c.pnl, 5);
  assert.deepEqual(c.lot, { q: -1.5, entry: 50, counted: true });
  assert.equal(closeShare(lot, 5, 40).lot, null, "never more than its part");
  near(closeShare(lot, 5, 40).pnl, 20);
  near(markOf(lot, 55), -10);
  near(notionalOf(lot, 55), 110);
});
