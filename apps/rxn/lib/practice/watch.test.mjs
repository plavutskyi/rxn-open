import { test } from "node:test";
import assert from "node:assert/strict";

import { draftReduceOnly } from "../../engine/reduce-only.ts";
import { nightWatchScenarios } from "./watch.ts";

/**
 * The night watch on paper: its three scenarios, each move through the engine's own gate, the journal «plan →
 * fact». What the watch does, what it cannot do, and the gap no watch closes.
 */

const NOW = Date.UTC(2026, 10, 11, 23);
const keys = { watch: "0x2222222222222222222222222222222222222222", A: "0x4444444444444444444444444444444444444444", B: "0x5555555555555555555555555555555555555555" };
const mandateOf = (name) => draftReduceOnly({ account: "0x1111111111111111111111111111111111111111", agent: keys[name], network: "testnet", chainId: 421614, markets: ["BTC"], now: NOW });
const { against, gap, two } = nightWatchScenarios(mandateOf);
const lines = (r, who) => r.journal.filter((l) => l.who === who).map((l) => `${l.fact}:${l.move ?? l.code ?? ""}`);

test("the price goes against the long: the watch cancels the order that would add, trails its stop up, refuses its own «buy the dip», closes at its line", () => {
  assert.deepEqual(lines(against, "watch"), ["signed:CANCEL_ENTRY", "signed:PLACE_STOP", "signed:TIGHTEN_STOP", "signed:TIGHTEN_STOP", "refused:ADD", "filled:CLOSE"]);
  assert.equal(against.held, 0);
  const close = against.journal.find((l) => l.move === "CLOSE");
  assert.equal(close.price, 99_700);
  /* The order that would have added at 97 000 was never there to fill. */
  assert.ok(!against.journal.some((l) => l.who === "market"));
  /* Risk moves with the price; a move of the watch's never raised it: each line's risk is at most the line before it in its step. */
  const own = against.journal.filter((l) => l.fact === "signed" || l.fact === "filled");
  for (let i = 1; i < own.length; i += 1) if (own[i].step === own[i - 1].step) assert.ok(own[i].riskUsd <= own[i - 1].riskUsd + 1e-6);
  assert.equal(against.riskPath.at(-1), 0);
  assert.ok(against.realisedUsd < 0 && against.feesUsd > 0);
});

test("the price jumps through the stop: it fills at the price reached, worse than its trigger — the watch cannot stop a gap, and opens nothing after it", () => {
  const fired = gap.journal.find((l) => l.who === "market");
  assert.ok(fired, "the stop fired");
  assert.equal(fired.fill.price, 91_800);
  assert.ok(fired.fill.slipBps > 500, `slipped ${fired.fill.slipBps} bps`);
  assert.equal(gap.worstSlipBps, fired.fill.slipBps);
  assert.equal(gap.held, 0);
  assert.deepEqual(lines(gap, "watch").slice(-2).sort(), ["refused:NO_POSITION", "refused:OPEN"]);
});

test("two watches on one account: neither loosens the other's stop, and the second close finds nothing and is refused", () => {
  const b = lines(two, "B · stop 5 %, close at 98 500");
  assert.ok(b.includes("refused:STOP_LOOSER"), b.join());
  assert.equal(b.at(-1), "refused:NO_POSITION");
  const a = lines(two, "A · trails 2 %");
  assert.ok(a.includes("signed:CANCEL_ENTRY") && a.includes("signed:PLACE_STOP"));
  assert.equal(two.held, 0);
  /* One close only: the position was never sold twice. */
  assert.equal(two.journal.filter((l) => l.fact === "filled" || l.who === "market").length, 1);
});
