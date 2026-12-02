import assert from "node:assert/strict";
import test from "node:test";

import { SMALL_BALANCE_USD, holdingFigures, isSmallBalance, parseSpotHoldings } from "./spot-holdings.ts";

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("holdings: total, hold, free, and the cost the venue keeps; outcome shares and the unified cap", () => {
  const holdings = parseSpotHoldings({
    balances: [
      { coin: "USDC", token: 0, total: "1240.5", hold: "40.5", entryNtl: "0.0" },
      { coin: "UBTC", token: 197, total: "0.012", hold: "0", entryNtl: "1080.0" },
      { coin: "+14730", total: "20", hold: "0", entryNtl: "9.4" },
    ],
    tokenToAvailableAfterMaintenance: [[0, "900"]],
  });
  assert.equal(holdings.size, 2, "an outcome share is no token");
  assert.deepEqual(holdings.get("USDC"), { coin: "USDC", token: 0, total: 1240.5, hold: 40.5, free: 900, entryNtl: null });
  assert.deepEqual(holdings.get("UBTC"), { coin: "UBTC", token: 197, total: 0.012, hold: 0, free: 0.012, entryNtl: 1080 });
  assert.equal(parseSpotHoldings({ nope: true }), null);
  assert.equal(parseSpotHoldings({ balances: [{ coin: "UBTC", token: "x", total: "1", hold: "0" }] }), null);
});

test("a holding's figures: value, average and result against its cost; nothing guessed", () => {
  const f = holdingFigures({ total: 0.012, entryNtl: 1080, price: 100_000 });
  close(f.value, 1200);
  close(f.average, 90_000);
  close(f.pnl, 120);
  close(f.pnlShare, 120 / 1080);
  const loss = holdingFigures({ total: 2, entryNtl: 100, price: 40 });
  close(loss.pnl, -20, 1e-9);
  close(loss.pnlShare, -0.2, 1e-9);
  assert.deepEqual(holdingFigures({ total: 2, entryNtl: null, price: 40 }), { value: 80, average: null, pnl: null, pnlShare: null }, "no cost: no average, no result");
  assert.deepEqual(holdingFigures({ total: 2, entryNtl: 100, price: null }), { value: null, average: 50, pnl: null, pnlShare: null }, "no price: no value, no result");
  assert.deepEqual(holdingFigures({ total: 812.4, entryNtl: null, price: null, dollar: true }), { value: 812.4, average: null, pnl: null, pnlShare: null });
  assert.equal(isSmallBalance(SMALL_BALANCE_USD - 0.01, 3), true);
  assert.equal(isSmallBalance(SMALL_BALANCE_USD, 3), false);
  assert.equal(isSmallBalance(null, 0), true);
  assert.equal(isSmallBalance(null, 3), false, "no price to weigh it: shown");
});
