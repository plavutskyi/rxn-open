/**
 * «View example» — a made-up account, read through the very parsers a real one goes through, so its figures add
 * up the way a real account's do. Nothing is asked of Hyperliquid.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { EXAMPLE_ADDRESS, examplePortfolio } from "./example.ts";
import { summaryOf } from "./view.ts";

const NOW = Date.parse("2026-11-11T12:00:00Z");

test("every part of the example is read — nothing on the page says «did not answer»", () => {
  const p = examplePortfolio(NOW);
  for (const [name, part] of Object.entries(p)) assert.equal(part.ok, true, name);
  assert.ok(p.account.value.positions.length >= 3);
  assert.ok(p.orders.value.length >= 2);
  assert.ok(p.trades.value.length >= 6);
  assert.ok(p.funding.value.rows.length > 0);
  assert.ok(p.moves.value.length >= 3);
});

test("the example adds up: today's value is its perps and spot, the history ends where the balances stand", () => {
  const p = examplePortfolio(NOW);
  const a = p.account.value;
  const perps = a.dexes.reduce((t, d) => t + d.value, 0);
  const spot = a.spot.reduce((t, r) => t + (r.usd ?? 0), 0);
  const sum = summaryOf(p.history.value, "month");
  assert.ok(Math.abs(sum.value - (perps + spot)) < 0.01, `${sum.value} ≠ ${perps + spot}`);
  // The 30 days: a stretch given back, then a climb — a drawdown said, a gain at the end.
  assert.ok(sum.drawdown > 100);
  assert.ok(sum.pnl > 0);
  assert.equal(sum.volume, 184_320.55);
  // Every moment is before now, the newest first where the page lists them.
  assert.ok(p.trades.value.every((t) => t.time < NOW));
  assert.ok(p.trades.value[0].time >= p.trades.value.at(-1).time);
});

test("the example's address is made up, and the same every time", () => {
  assert.match(EXAMPLE_ADDRESS, /^0x0{30,}[0-9a-f]+$/);
  assert.deepEqual(examplePortfolio(NOW), examplePortfolio(NOW));
});
