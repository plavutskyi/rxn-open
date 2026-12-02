import assert from "node:assert/strict";
import test from "node:test";

import {
  CONFIRM_ABOVE_LEVERAGE,
  RYNTRA_PERP_FEE_TENTHS_BPS,
  RYNTRA_PERP_MAX_FEE_RATE,
  buildTicket,
  builderFee,
  crossLiquidationPrice,
  defaultLeverage,
  isolatedLeverageAction,
  isolatedLiquidationPrice,
  leverageCeiling,
  leverageSteps,
  maintenanceAt,
  marketOrderAction,
  maxLeverageAt,
  minimumMargin,
  needsLiquidationConsent,
  readOrderOutcome,
  wirePrice,
  wireSize,
} from "./market.ts";

test("the leverage ceiling: the market's own maximum, whole (RXN)", () => {
  assert.equal(leverageCeiling("BTC", 40), 40);
  assert.equal(leverageCeiling("ETH", 25), 25);
  assert.equal(leverageCeiling("SOL", 20), 20);
  assert.equal(leverageCeiling("HYPE", 10), 10);
  assert.equal(leverageCeiling("xyz:TSLA", 10.5), 10);
  assert.equal(leverageCeiling("ATOM", 5), 5);
  assert.equal(leverageCeiling("AVAX", 0), 1);
  assert.equal(defaultLeverage(20), 2);
  assert.equal(defaultLeverage(1), 1);
  assert.deepEqual(leverageSteps(20), [1, 2, 3, 5, 10, 20]);
  assert.deepEqual(leverageSteps(10), [1, 2, 3, 5, 10]);
  assert.deepEqual(leverageSteps(5), [1, 2, 3, 5]);
  assert.deepEqual(leverageSteps(3), [1, 2, 3]);
  assert.equal(CONFIRM_ABOVE_LEVERAGE, 5);
  assert.equal(needsLiquidationConsent(5), false);
  assert.equal(needsLiquidationConsent(10), true);
});

test("Ryntra's fee is 5 bps, the same number in both spellings, and never more", () => {
  assert.equal(RYNTRA_PERP_FEE_TENTHS_BPS, 50);
  assert.equal(Number(RYNTRA_PERP_MAX_FEE_RATE.replace("%", "")) / 100, RYNTRA_PERP_FEE_TENTHS_BPS / 100_000);
  assert.equal(builderFee(50), 50);
  assert.equal(builderFee(0), 0);
  assert.throws(() => builderFee(51), /at most 5 bps/);
  assert.throws(() => builderFee(100), /at most 5 bps/);
  assert.throws(() => builderFee(12.5), /at most 5 bps/);
});

test("prices and sizes as Hyperliquid accepts them", () => {
  assert.equal(wirePrice(1234.5, 2), "1234.5");
  assert.equal(wirePrice(1234.56, 2), "1234.6");
  assert.equal(wirePrice(82295.4, 5), "82295");
  assert.equal(wirePrice(123456.7, 5), "123460");
  assert.match(wirePrice(0.0012345, 0), /^0.00123[45]$/);
  assert.equal(wirePrice(0.01234567, 1), "0.01235");
  assert.equal(wirePrice(100, 2), "100");
  assert.equal(wireSize(0.000123456, 5), "0.00012");
  assert.equal(wireSize(1.009, 2), "1");
  assert.equal(wireSize(12.5, 0), "12");
  assert.equal(wireSize(0, 3), "0");
});

test("the liquidation price of an isolated position (Hyperliquid's formula)", () => {
  /* BTC at 100 000, 2x long, max leverage 40 → l = 1/80. */
  const long = isolatedLiquidationPrice({ side: "long", entry: 100_000, size: 0.001, margin: 50, maxLeverage: 40 });
  /* available = 50 − 100·(1/80) = 48.75; liq = 100000 − 48.75/0.001/(1 − 1/80) = 100000 − 49367.09 */
  assert.ok(Math.abs(long - 50_632.91) < 0.01);
  const short = isolatedLiquidationPrice({ side: "short", entry: 100_000, size: 0.001, margin: 50, maxLeverage: 40 });
  /* liq = 100000 + 48.75/0.001/(1 + 1/80) = 148148.15 */
  assert.ok(Math.abs(short - 148_148.15) < 0.01);
  /* 1x long on a market with high leverage: the price must fall almost to zero. */
  const safe = isolatedLiquidationPrice({ side: "long", entry: 100, size: 1, margin: 100, maxLeverage: 50 });
  assert.ok(safe === null || safe < 1);
  assert.equal(isolatedLiquidationPrice({ side: "long", entry: 0, size: 1, margin: 1, maxLeverage: 10 }), null);
});

test("a long at 1× has no liquidation price — not the last bits float arithmetic leaves of entry − entry", () => {
  /* Its margin is its whole value: the two terms are equal, and in floats they differ by ≈1e-16 of the entry about one
     time in five. The ticket and the Guard read that as a price, and said where a Guard would stand that never does. */
  for (const [entry, margin, maxLeverage] of [[3871.4, 99.89, 25], [109_251.5, 99.43, 40], [186.42, 98.81, 20], [0.000_012_34, 50, 3]]) {
    for (let k = 0; k < 200; k += 1) {
      const at = entry * (1 + k / 1000);
      const size = (margin + k) / at;
      assert.equal(isolatedLiquidationPrice({ side: "long", entry: at, size, margin: margin + k, maxLeverage }), null, `${at} × ${size}`);
      assert.equal(crossLiquidationPrice({ side: "long", entry: at, size, accountValue: margin + k, otherMaintenance: 0, maxLeverage }), null, `cross ${at} × ${size}`);
      assert.ok(isolatedLiquidationPrice({ side: "short", entry: at, size, margin: margin + k, maxLeverage }) > at, "a short at 1× has one");
    }
  }
  /* A margin a thousandth short of the value has a real price, a thousandth of the entry. */
  const real = isolatedLiquidationPrice({ side: "long", entry: 100_000, size: 0.001, margin: 99.9, maxLeverage: 40 });
  assert.ok(Math.abs(real - 101.27) < 0.01, String(real));
});

test("a margin tier is chosen by the position's value", () => {
  const tiers = [{ lowerBound: 0, maxLeverage: 10 }, { lowerBound: 3_000_000, maxLeverage: 5 }];
  assert.equal(maxLeverageAt(1_000, 10, tiers), 10);
  assert.equal(maxLeverageAt(5_000_000, 10, tiers), 5);
  assert.equal(maxLeverageAt(1_000, 40, null), 40);
});

test("maintenance on a tiered market: the rate of the position's tier less the tier's deduction (trading/margin-tiers)", () => {
  // ETH's table on testnet, 01.12: 25× to $20k, 10× to $50k, 5× above.
  const tiers = [{ lowerBound: 0, maxLeverage: 25 }, { lowerBound: 20_000, maxLeverage: 10 }, { lowerBound: 50_000, maxLeverage: 5 }];
  const first = maintenanceAt(10_000, 25, tiers);
  assert.equal(first.rate, 0.02);
  assert.equal(first.deduction, 0);
  assert.ok(Math.abs(first.margin - 200) < 1e-9);
  // deduction(1) = 20 000 × (5 % − 2 %) = 600; deduction(2) = 600 + 50 000 × (10 % − 5 %) = 3 100.
  const second = maintenanceAt(30_000, 25, tiers);
  assert.equal(second.rate, 0.05);
  assert.ok(Math.abs(second.deduction - 600) < 1e-9);
  assert.ok(Math.abs(second.margin - 900) < 1e-9, "30 000 × 5 % − 600");
  const third = maintenanceAt(80_000, 25, tiers);
  assert.ok(Math.abs(third.deduction - 3_100) < 1e-9);
  assert.ok(Math.abs(third.margin - 4_900) < 1e-9, "80 000 × 10 % − 3 100");
  // No jump at a tier's edge: the requirement just under it equals the one at it.
  for (const edge of [20_000, 50_000]) assert.ok(Math.abs(maintenanceAt(edge - 1e-6, 25, tiers).margin - maintenanceAt(edge, 25, tiers).margin) < 1e-6, String(edge));
  // Without a table: the market's maximum, nothing deducted.
  assert.deepEqual(maintenanceAt(1_000_000, 40, null), { rate: 1 / 80, deduction: 0, margin: 12_500 });
});

test("a liquidation is weighed in the tier the position is worth at it, its deduction taken (trading/liquidations)", () => {
  const tiers = [{ lowerBound: 0, maxLeverage: 25 }, { lowerBound: 20_000, maxLeverage: 10 }, { lowerBound: 50_000, maxLeverage: 5 }];
  /* At the liquidation the equity left is what Hyperliquid asks there: money + PnL = maintenanceAt(value there). */
  const holds = (side, entry, size, money, liq) => {
    const equity = money + (side === "long" ? liq - entry : entry - liq) * size;
    return Math.abs(equity - maintenanceAt(liq * size, 25, tiers).margin) < 1e-6;
  };
  // A $30 000 long at 5×: in the second tier now and at its liquidation.
  const long = isolatedLiquidationPrice({ side: "long", entry: 2_000, size: 15, margin: 6_000, maxLeverage: 10, tiers });
  assert.ok(holds("long", 2_000, 15, 6_000, long), String(long));
  assert.ok(long < isolatedLiquidationPrice({ side: "long", entry: 2_000, size: 15, margin: 6_000, maxLeverage: 10 }), "the deduction moves it further away");
  // A $24 000 long at 3×: second tier now, first at its liquidation (worth under $20 000 there).
  const drops = isolatedLiquidationPrice({ side: "long", entry: 2_000, size: 12, margin: 8_000, maxLeverage: 10, tiers });
  assert.ok(drops * 12 < 20_000 && holds("long", 2_000, 12, 8_000, drops), String(drops));
  // A $10 000 short whose liquidation stands far up: first tier now, worth past $50 000 there — the third tier's rate.
  const far = crossLiquidationPrice({ side: "short", entry: 2_000, size: 5, accountValue: 60_000, otherMaintenance: 0, maxLeverage: 25, tiers });
  assert.ok(far * 5 > 50_000 && holds("short", 2_000, 5, 60_000, far), String(far));
  // Without a table: the rate of `maxLeverage` alone, as it always was.
  const plain = isolatedLiquidationPrice({ side: "long", entry: 100_000, size: 0.001, margin: 50, maxLeverage: 40 });
  assert.equal(plain, isolatedLiquidationPrice({ side: "long", entry: 100_000, size: 0.001, margin: 50, maxLeverage: 40, tiers: null }));
  // The same money behind an isolated and a cross position: the same price.
  assert.ok(Math.abs(isolatedLiquidationPrice({ side: "short", entry: 2_000, size: 15, margin: 6_000, maxLeverage: 10, tiers }) - crossLiquidationPrice({ side: "short", entry: 2_000, size: 15, accountValue: 6_000, otherMaintenance: 0, maxLeverage: 10, tiers })) < 1e-9);
});

test("the ticket: risk in $, liquidation and both fees before the button", () => {
  const ticket = buildTicket({ coin: "BTC", side: "long", margin: 10, leverage: 2, mid: 100_000, szDecimals: 5, marketMax: 40, takerRate: 0.00045, builderTenthsBps: 50, available: 100 });
  assert.equal(ticket.size, "0.0002");
  assert.equal(ticket.notional, 20);
  assert.equal(ticket.risk, 10);
  assert.ok(Math.abs(ticket.hyperliquidFee - 0.009) < 1e-9);
  assert.ok(Math.abs(ticket.ryntraFee - 0.01) < 1e-9);
  assert.ok(ticket.liquidationPrice > 50_000 && ticket.liquidationPrice < 51_000);
  assert.equal(ticket.limitPrice, "102000");
  assert.equal(ticket.problem, null);

  const short = buildTicket({ coin: "BTC", side: "short", margin: 10, leverage: 2, mid: 100_000, szDecimals: 5, marketMax: 40, builderTenthsBps: 0 });
  assert.equal(short.limitPrice, "98000");
  assert.equal(short.ryntraFee, 0);
  assert.ok(short.liquidationPrice > 100_000);
});

test("the ticket names what stops it", () => {
  const base = { coin: "ETH", side: "long", leverage: 2, mid: 4_000, szDecimals: 4, marketMax: 25, builderTenthsBps: 50 };
  assert.equal(buildTicket({ ...base, margin: 0 }).problem, "NO_AMOUNT");
  assert.equal(buildTicket({ ...base, margin: 4 }).problem, "BELOW_MINIMUM");
  assert.equal(buildTicket({ ...base, margin: 20, available: 15 }).problem, "NOT_ENOUGH");
  assert.equal(buildTicket({ ...base, margin: 20, leverage: 26 }).problem, "ABOVE_CEILING");
  assert.equal(buildTicket({ ...base, margin: 20, mid: 0 }).problem, "NO_PRICE");
  const min = minimumMargin(2, 4_000, 4);
  assert.equal(buildTicket({ ...base, margin: min }).problem, null);
});

test("the order carries Ryntra's builder only at 5 bps, the leverage is isolated", () => {
  const order = marketOrderAction({ asset: 0, isBuy: true, limitPrice: "102000", size: "0.0002", reduceOnly: false, builder: { address: "0xABCDEF0000000000000000000000000000000001", tenthsBps: 50 } });
  assert.deepEqual(order, {
    type: "order",
    orders: [{ a: 0, b: true, p: "102000", s: "0.0002", r: false, t: { limit: { tif: "Ioc" } } }],
    grouping: "na",
    builder: { b: "0xabcdef0000000000000000000000000000000001", f: 50 },
  });
  assert.deepEqual(Object.keys(order), ["type", "orders", "grouping", "builder"]);
  const plain = marketOrderAction({ asset: 1, isBuy: false, limitPrice: "1", size: "1", reduceOnly: true, builder: null });
  assert.equal("builder" in plain, false);
  assert.throws(() => marketOrderAction({ asset: 0, isBuy: true, limitPrice: "1", size: "1", reduceOnly: false, builder: { address: "0x1", tenthsBps: 100 } }), /5 bps/);
  assert.deepEqual(isolatedLeverageAction(3, 2), { type: "updateLeverage", asset: 3, isCross: false, leverage: 2 });
});

test("Hyperliquid's answers read as outcomes", () => {
  assert.deepEqual(readOrderOutcome({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.02", avgPx: "1891.4", oid: 77747314 } }] } } }), { kind: "FILLED", size: 0.02, averagePrice: 1891.4, orderId: 77747314 });
  assert.equal(readOrderOutcome({ status: "ok", response: { type: "order", data: { statuses: [{ error: "Order must have minimum value of $10." }] } } }).reason, "MINIMUM");
  assert.equal(readOrderOutcome({ status: "ok", response: { type: "order", data: { statuses: [{ error: "Insufficient margin to place order. asset=0" }] } } }).reason, "MARGIN");
  assert.equal(readOrderOutcome({ status: "err", response: "User or API Wallet 0x12 does not exist." }).reason, "NOT_ALLOWED");
  /* An answer about the builder is Ryntra's fee, even when it speaks of a balance or a price. */
  assert.equal(readOrderOutcome({ status: "err", response: "Builder fee has not been approved." }).reason, "BUILDER");
  assert.equal(readOrderOutcome({ status: "ok", response: { type: "order", data: { statuses: [{ error: "Builder has insufficient balance to be approved." }] } } }).reason, "BUILDER");
  assert.equal(readOrderOutcome({ status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 1 } }] } } }).kind, "PARTLY_UNFILLED");
});
