/**
 * A DCA on RXN's server, pure — the engine's parameters from the signed terms, its worst case under its loss
 * limit, its last buy before the key's end, the sizes the signer holds it to, and its own count of what it holds.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { dcaHeld, dcaStart } from "./bots/dca.ts";
import { SERVER_AGENT_END_MARGIN_MS } from "./server-bots.ts";
import { serverDcaCheck, serverDcaHeldCoins, serverDcaLineCoins, serverDcaNet, serverDcaParams, serverDcaSold } from "./server-dca.ts";

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const TERMS = { coin: "BTC", amountUsd: 10, everyHours: 24, buys: 3, dipSteps: 2, dipShare: 0.05, dipMultiplier: 1.5, priceCap: 105_000, stopLine: 90_000, maxLossUsd: 20 };
const RATES = { entryRate: 0.00025, exitRate: 0.00065, fundingPerHour: 0.0000125 };
const check = (terms = TERMS, over = {}) => serverDcaCheck(terms, { price: 100_000, szDecimals: 5, rates: RATES, keyUntil: NOW + 7 * DAY, now: NOW, ...over });

test("the check: the engine's sense, its worst case under its limit, its last buy before the key's end less the margin", () => {
  const ok = check();
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.params, serverDcaParams(TERMS, 5));
  assert.equal(ok.notionalUsd, dcaHeld(ok.params));
  assert.equal(ok.endsAt, NOW + 2 * DAY, "the first buy at once, the last two periods later");
  assert.ok(ok.worstUsd > 0 && ok.worstUsd <= TERMS.maxLossUsd);
  assert.deepEqual(check({ ...TERMS, maxLossUsd: ok.worstUsd - 0.01 }), { ok: false, problem: "LOSS" });
  assert.deepEqual(check(TERMS, { keyUntil: NOW + 2 * DAY + SERVER_AGENT_END_MARGIN_MS - 1 }), { ok: false, problem: "KEY" });
  assert.equal(check(TERMS, { keyUntil: NOW + 2 * DAY + SERVER_AGENT_END_MARGIN_MS }).ok, true);
  assert.deepEqual(check(TERMS, { keyUntil: null }), { ok: false, problem: "KEY" }, "a key's end not known: nothing starts");
  assert.deepEqual(check({ ...TERMS, stopLine: 100_500 }), { ok: false, problem: "STOP_LINE" });
  assert.deepEqual(check(TERMS, { price: null }), { ok: false, problem: "NO_PRICE" });
});

test("the sizes the signer holds it to: no buy larger than its largest at the stop line, nothing held larger than all it may put in there", () => {
  const p = serverDcaParams(TERMS, 5);
  assert.equal(serverDcaLineCoins(p), 0.00017, "$15 (a dip) at 90 000, raised to the lot");
  assert.equal(serverDcaHeldCoins(p), 0.0009, "$76 at 90 000 and a lot a buy");
  // Whatever the terms, its stop covers its largest buy — a dip larger than all it would otherwise hold too.
  for (const over of [{ buys: 1, dipSteps: 0 }, { buys: 1, dipSteps: 1, dipShare: 0.01, amountUsd: 100 }, { buys: 30, amountUsd: 10, dipSteps: 5, dipShare: 0.005 }]) {
    const q = serverDcaParams({ ...TERMS, ...over }, 5);
    assert.ok(serverDcaHeldCoins(q) >= serverDcaLineCoins(q), JSON.stringify(over));
  }
  // A dip that cannot stand above the stop line asks no room for it.
  assert.equal(serverDcaLineCoins(serverDcaParams({ ...TERMS, dipShare: 0.2, dipSteps: 1 }, 5)), 0.00012);
});

test("its own count: a sale realised at the average cost, the rest at the mark, its funding, less its fees", () => {
  const s = { ...dcaStart(serverDcaParams(TERMS, 5), NOW), coins: 0.0002, cost: 19.5 };
  const half = serverDcaSold(s, 90_000, 0.0001, 5);
  assert.ok(Math.abs(half.realised - (9 - 9.75)) < 1e-9);
  assert.ok(Math.abs(half.state.coins - 0.0001) < 1e-12 && Math.abs(half.state.cost - 9.75) < 1e-9);
  const all = serverDcaSold(s, 90_000, 0.0005, 5);
  assert.deepEqual([all.state.coins, all.state.cost], [0, 0], "never more than it holds");
  assert.equal(serverDcaSold({ ...s, coins: 0, cost: 0 }, 90_000, 0.0001, 5).realised, 0);
  assert.ok(Math.abs(serverDcaNet({ realised: -1, coins: 0.0001, cost: 9.75, mark: 95_000, funding: -0.2, fees: 0.05 }) - (-1 - 0.25 - 0.2 - 0.05)) < 1e-9);
  assert.equal(serverDcaNet({ realised: 0, coins: 0.0001, cost: 9.75, mark: null, funding: 0, fees: 0.01 }), -0.01, "no mark: what it holds counts nothing either way");
});
