// The money each kind of bot puts up at most, and its result now with what it holds.
import assert from "node:assert/strict";
import test from "node:test";

import { botInUsd, heldResult } from "./bot-money.ts";

const dca = { coin: "BTC", szDecimals: 5, amountUsd: 20, everyHours: 24, buys: 30, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1, priceCap: 100_000, stopLine: 60_000 };

test("in: what each kind's rules let it put up at most, over its leverage", () => {
  assert.equal(botInUsd({ kind: "grid", marginUsd: 512.4 }), 512.4);
  assert.equal(botInUsd({ kind: "dca", params: dca, leverage: 1 }), 600);
  assert.equal(botInUsd({ kind: "dca", params: dca, leverage: 3 }), 200);
  assert.equal(botInUsd({ kind: "trend", maxNotionalUsd: 3_000, leverage: 3 }), 1_000);
  assert.equal(botInUsd({ kind: "earnings", backingUsd: 840 }), 840);
  assert.equal(botInUsd({ kind: "legs", legUsd: 500, leverage: 2 }), 500);
  assert.equal(botInUsd({ kind: "copy", budgetUsd: 250 }), 250);
});

test("in: a leverage below one is one, and nothing is ever below zero or not a number", () => {
  assert.equal(botInUsd({ kind: "trend", maxNotionalUsd: 3_000, leverage: 0 }), 3_000);
  assert.equal(botInUsd({ kind: "legs", legUsd: 500, leverage: Number.NaN }), 1_000);
  assert.equal(botInUsd({ kind: "grid", marginUsd: -5 }), 0);
  assert.equal(botInUsd({ kind: "copy", budgetUsd: Number.NaN }), 0);
});

test("its result: realised, funding and fees, and each position at the mark — a losing pair is not $0", () => {
  /* Two legs: long 1 ETH from 3 000, short 0.1 BTC from 60 000; ETH at 2 900, BTC at 61 000. */
  const r = heldResult({ realised: 0, funding: -0.4, fees: 1.6, held: [{ coins: 1, entry: 3_000, mark: 2_900 }, { coins: -0.1, entry: 60_000, mark: 61_000 }] });
  assert.equal(r.unrealised, -200);
  assert.equal(Math.round(r.net * 100) / 100, -202);
  assert.equal(r.marked, true);
});

test("its result: a position with no mark or entry adds nothing, and says it was not counted", () => {
  const r = heldResult({ realised: 12, funding: 0, fees: 2, held: [{ coins: 0.5, entry: 100, mark: null }, { coins: 0, entry: null, mark: null }] });
  assert.equal(r.net, 10);
  assert.equal(r.unrealised, 0);
  assert.equal(r.marked, false);
  assert.equal(heldResult({ realised: 0, funding: 0, fees: 0, held: [] }).marked, true);
});
