import { test } from "node:test";
import assert from "node:assert/strict";

import { orderSizeWanted } from "./order-size.ts";
import { buildOrderTicket } from "./ticket.ts";

const base = { entry: 100_000, leverage: 10, openRate: 0.00065, exitRate: 0.00065, sl: null };

test("three ways to one size: the margin with both fees in, coins as typed, the loss at the stop", () => {
  assert.deepEqual(orderSizeWanted({ ...base, way: "size", amount: 0.01 }), { coins: 0.01, problem: null });
  const margin = orderSizeWanted({ ...base, way: "margin", amount: 100 });
  assert.ok(Math.abs(margin.coins - (100 / (1 + 10 * 0.00065)) * 10 / 100_000) < 1e-12);
  assert.deepEqual(orderSizeWanted({ ...base, way: "risk", amount: 50 }), { coins: 0, problem: "RISK_NEEDS_STOP" });
  const risk = orderSizeWanted({ ...base, way: "risk", amount: 50, sl: 98_000 });
  const perCoin = 2_000 + 100_000 * 0.00065 + 98_000 * 0.00065;
  assert.ok(Math.abs(risk.coins - 50 / perCoin) < 1e-12);
  assert.deepEqual(orderSizeWanted({ ...base, way: "size", amount: null }), { coins: 0, problem: null });
});

test("the live ticket sizes by the same rule", () => {
  const ticket = buildOrderTicket({ coin: "BTC", side: "long", type: "market", sizeMode: "risk", amount: 50, sl: 98_000, tp: null, mid: 100_000, limitPrice: null, triggerPrice: null, leverage: 10, marketMax: 40, marginMode: "isolated", szDecimals: 5, takerRate: 0.00045, makerRate: 0.00015, ryntraTenths: 20, reduceOnly: false, holding: null, account: null });
  const wanted = orderSizeWanted({ way: "risk", amount: 50, entry: 100_000, leverage: 10, openRate: 0.00065, exitRate: 0.00065, sl: 98_000 });
  assert.equal(ticket.sizeNumber, Math.floor(wanted.coins * 1e5 + 1e-9) / 1e5);
});
