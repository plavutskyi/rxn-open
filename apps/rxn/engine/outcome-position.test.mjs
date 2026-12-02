import { test } from "node:test";
import assert from "node:assert/strict";
import { OUTCOME_FEE_SALE_ONLY } from "./outcome-fee.ts";
import { heldSaleRate, heldWorth, outcomeSaleRate, outcomeTickOf, sellAllPlan } from "./outcome-position.ts";
import { HYPERLIQUID_SPOT_RATES } from "./spot-order.ts";
import { RYNTRA_FEE_TENTHS } from "./ticket.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("the worth of held shares is what a sale at the bid brings, less its fees; the profit against the cost", () => {
  const rate = heldSaleRate(1, true, false);
  close(rate, HYPERLIQUID_SPOT_RATES.taker * 2 + RYNTRA_FEE_TENTHS.order / 100_000);
  close(heldSaleRate(1, false, false), outcomeSaleRate(1));
  close(heldSaleRate(1, false, true), outcomeSaleRate(1));
  close(heldSaleRate(1, true, true), HYPERLIQUID_SPOT_RATES.taker * 2 + 0.0005);
  assert.equal(OUTCOME_FEE_SALE_ONLY.sale, RYNTRA_FEE_TENTHS.order, "the ticket's own rate on an order, one figure");
  const w = heldWorth({ shares: 14, cost: 11.86, bid: 0.84, saleRate: rate });
  close(w.value, 14 * 0.84 * (1 - rate));
  close(w.pnl, w.value - 11.86);
  close(w.pnlPct, w.pnl / 11.86);
  assert.deepEqual(heldWorth({ shares: 14, cost: 11.86, bid: null, saleRate: rate }), { value: null, pnl: null, pnlPct: null }, "no bid, no worth — never the cost passed off as it");
  assert.equal(heldWorth({ shares: 14, cost: null, bid: 0.5, saleRate: 0 }).pnl, null);
});

test("«Sell all» near $10: priced where all the shares still make the least order, never 1 % under it", () => {
  /* 14 bid 72¢ is $10.08 — 1 % under the bid it would be $9.98, and refused. */
  const a = sellAllPlan({ free: 14, bids: [{ price: 0.72, size: 100 }] });
  assert.equal(a.kind, "all");
  assert.equal(a.tif, "Ioc", "takes what is there, never left resting");
  close(a.price, outcomeTickOf(10 / 14, "up"));
  assert.ok(a.shares * a.price >= 10 && a.price <= 0.72);
  const b = sellAllPlan({ free: 12, bids: [{ price: 0.84, size: 50 }] });
  assert.equal(b.kind, "all");
  assert.ok(b.shares * b.price >= 10 && b.price <= 0.84);
  /* Far from the minimum: the market's own room. */
  const c = sellAllPlan({ free: 200, bids: [{ price: 0.6, size: 1000 }] });
  close(c.price, outcomeTickOf(0.6 * 0.99, "down"));
});

test("«Sell all» when none can go: below the least order even at the bid, a thin book, no bid — held, with the limit that would", () => {
  const below = sellAllPlan({ free: 13, bids: [{ price: 0.72, size: 100 }] });
  assert.deepEqual(below, { kind: "hold", why: "below-least", limitAt: outcomeTickOf(10 / 13, "up") });
  /* The limit it names does make the least order: rounded up, never to the nearest. */
  for (const [shares, bid] of [[11, 0.85], [13, 0.72], [14, 0.7], [17, 0.5]]) {
    const plan = sellAllPlan({ free: shares, bids: [{ price: bid, size: 100 }] });
    assert.equal(plan.kind, "hold", `${shares} @ ${bid}`);
    assert.ok(shares * plan.limitAt >= 10, `${shares} × ${plan.limitAt}`);
    assert.ok(shares * (plan.limitAt - 0.00001) < 10, "and the least such price");
  }
  /* Ten shares or fewer: no price under $1 makes $10 — no limit named, only «hold». */
  for (const shares of [10, 7, 1]) assert.equal(sellAllPlan({ free: shares, bids: [{ price: 0.9, size: 100 }] }).limitAt, null, `${shares}`);
  const thin = sellAllPlan({ free: 14, bids: [{ price: 0.72, size: 5 }, { price: 0.5, size: 100 }] });
  assert.equal(thin.kind, "hold");
  assert.equal(thin.why, "thin");
  assert.equal(sellAllPlan({ free: 14, bids: [] }).why, "no-bid");
  /* What the book takes, where that alone makes the least order. */
  const part = sellAllPlan({ free: 100, bids: [{ price: 0.5, size: 40 }, { price: 0.3, size: 500 }] });
  assert.equal(part.kind, "part");
  assert.equal(part.shares, 40);
  assert.equal(part.held, 60);
  assert.ok(part.shares * part.price >= 10);
  assert.equal(sellAllPlan({ free: 0.6, bids: [{ price: 0.5, size: 10 }] }).kind, "hold", "no whole share");
});
