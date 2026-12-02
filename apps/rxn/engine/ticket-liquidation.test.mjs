import assert from "node:assert/strict";
import test from "node:test";
import { isolatedLiquidationPrice } from "./market.ts";
import { buildOrderTicket } from "./ticket.ts";

/* ETH on testnet: 25× at most, its table 25× to $20 000, 10× to $50 000, 5× above. */
const ETH = { coin: "ETH", szDecimals: 4, marketMax: 25, tiers: [{ lowerBound: 0, maxLeverage: 25 }, { lowerBound: 20_000, maxLeverage: 10 }, { lowerBound: 50_000, maxLeverage: 5 }] };
const order = (patch) =>
  buildOrderTicket({
    ...ETH,
    side: "long",
    type: "market",
    tif: "Ioc",
    stopMarket: true,
    sizeMode: "size",
    amount: 0.0064,
    limitPrice: null,
    triggerPrice: null,
    trailPercent: null,
    tp: null,
    sl: null,
    reduceOnly: false,
    leverage: 1,
    marginMode: "isolated",
    mid: 1709,
    takerRate: 0.00045,
    makerRate: 0.00015,
    ryntraTenths: 0,
    available: 1_000,
    cross: null,
    holding: null,
    ...patch,
  });

test("the opening fee comes out of an isolated position's margin: Hyperliquid's own liquidation at 1× (testnet)", () => {
  /* An ETH long of 0.0064 at 1× isolated, filled at 1709: Hyperliquid's margin 10.932679 for a value of 10.9376 — the
     fee taken out of it —, its liquidationPx 0.7845982143. The engine's formula on that margin gives the same price. */
  const hl = isolatedLiquidationPrice({ side: "long", entry: 1709, size: 0.0064, margin: 10.932679, maxLeverage: 25, tiers: ETH.tiers });
  assert.ok(Math.abs(hl - 0.7845982143) < 0.001, String(hl));
});

test("a long whose money covers its whole value (1×) is said to have no liquidation — the fee's few hundredths of a percent are none", () => {
  assert.equal(order({}).liquidationPrice, null);
  /* A limit buy at 1× under the mark, and more bought to a long held at 1× (its margin already less the fee): none too. */
  assert.equal(order({ type: "limit", tif: "Gtc", limitPrice: 1650 }).liquidationPrice, null);
  const held = { size: 0.0064, entry: 1709, margin: 10.932679, marginMode: "isolated", leverage: 1 };
  assert.equal(order({ holding: held }).liquidationPrice, null);
  /* More bought at 1× to a long held at 5×: the position is not covered, it has one. */
  assert.ok(order({ holding: { ...held, margin: 2.19, leverage: 5 } }).liquidationPrice > 0);
  /* A short at 1× has one: its loss has no floor. */
  assert.ok(order({ side: "short" }).liquidationPrice > 1709);
  /* At 2× a long has one, with the fee out of its margin: a little closer to the price than without it. */
  const two = order({ leverage: 2 });
  const without = isolatedLiquidationPrice({ side: "long", entry: 1709, size: 0.0064, margin: two.margin, maxLeverage: 25, tiers: ETH.tiers });
  assert.ok(two.liquidationPrice > without, `${two.liquidationPrice} > ${without}`);
  const fee = two.hyperliquidFee + two.ryntraFee;
  assert.ok(Math.abs(two.liquidationPrice - isolatedLiquidationPrice({ side: "long", entry: 1709, size: 0.0064, margin: two.margin - fee, maxLeverage: 25, tiers: ETH.tiers })) < 1e-9);
});
