import { test } from "node:test";
import assert from "node:assert/strict";

import { ryntraTenthsFor } from "../../engine/ticket.ts";
import en from "../../i18n/messages/en/index.ts";
import { formatOf } from "../../i18n/format.ts";
import { translator } from "../../i18n/t.ts";
import { FEE_PERCENT, FEE_TENTHS, FEES } from "../landing.ts";
import { algoPassiveTenths } from "./algo/fee.ts";

/**
 * The landing says RXN's fees in one line. The words must be what the engine charges: 2 bps on an order, 0.5
 * bps on a HIP-3 market in growth mode, nothing on post-only, 1 bp on the post-only orders of a chase or a
 * scale. Lives in trading code because only trading
 * code reaches the engine's ticket (`tests/door.test.mjs`).
 */

test("the landing's fees are the engine's: an order, a growth-mode market, post-only", () => {
  assert.equal(FEE_TENTHS.standard, ryntraTenthsFor("market", "Ioc"));
  assert.equal(FEE_TENTHS.standard, ryntraTenthsFor("limit", "Gtc"));
  assert.equal(FEE_TENTHS.growth, ryntraTenthsFor("market", "Ioc", true));
  assert.equal(FEE_TENTHS.postOnly, ryntraTenthsFor("limit", "Alo"));
  assert.equal(FEE_TENTHS.postOnly, ryntraTenthsFor("limit", "Alo", true));
  assert.equal(FEE_TENTHS.algo, algoPassiveTenths(false));
  assert.deepEqual(FEES.map(([share]) => share * 100_000), [20, 5, 10, 0], "the shares are the engine's tenths of a basis point, dearest first");
  // As the page says them, in its English words (the dictionary; a percent of the order, no «bps»).
  const f = formatOf("en");
  assert.deepEqual(FEES.map(([share]) => f.percent(share, FEE_PERCENT)), ["0.02%", "0.005%", "0.01%", "0%"], "2 bps, 0.5 bps, 1 bp, 0 — as a percent of the order");
  const t = translator("en", en, "landing", en);
  assert.deepEqual(FEES.map(([, key]) => t(`fees.what.${key}`)), ["crypto and standard markets", "markets in growth mode, most stocks among them", "post-only orders of a chase or a scale", "post-only limit orders you place"]);
});
