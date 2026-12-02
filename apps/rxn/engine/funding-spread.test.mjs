import assert from "node:assert/strict";
import test from "node:test";

import { bestNetSpread, roundTripFee } from "./funding-spread.ts";

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} ≠ ${b}`);

test("a leg's fees: taker in and out, and Ryntra's 0.02 % on Hyperliquid", () => {
  close(roundTripFee("binance"), 0.001);
  close(roundTripFee("hyperliquid"), 2 * (0.00045 + 0.0002));
});

test("the best pair after fees: short where the rate is higher, long where it is lower", () => {
  /* Hyperliquid 0.01 % an hour, Binance 0.00125 %, OKX nothing known. */
  const week = bestNetSpread({ hyperliquid: 0.0001, binance: 0.0000125, okx: null }, 168);
  assert.equal(week.short, "hyperliquid");
  assert.equal(week.long, "binance");
  close(week.gross, (0.0001 - 0.0000125) * 168);
  close(week.fees, roundTripFee("hyperliquid") + roundTripFee("binance"));
  close(week.net, week.gross - week.fees);
  assert.ok(week.net > 0);
});

test("fees can eat the gap: the figure is then below zero, not hidden", () => {
  const day = bestNetSpread({ hyperliquid: 0.0000125, bybit: 0.00001, aster: 0.000011 }, 24);
  assert.ok(day.net < 0);
  assert.ok(day.fees > day.gross);
});

test("fewer than two venues, or no span, is no figure", () => {
  assert.equal(bestNetSpread({ hyperliquid: 0.0001 }, 168), null);
  assert.equal(bestNetSpread({ hyperliquid: 0.0001, binance: Number.NaN }, 168), null);
  assert.equal(bestNetSpread({ hyperliquid: 0.0001, binance: 0 }, 0), null);
});
