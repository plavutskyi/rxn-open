import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_UINT256, tradeCapRaw, usdOfRaw, withinFeeUsd, withinTrade, withinTradeUsd } from "./agg-limits.ts";

test("the trade's cap in a token's own units: six decimals, eighteen — never guessed", () => {
  assert.equal(tradeCapRaw(5, 6), 5_100_000n);
  assert.equal(tradeCapRaw(5, 18), 5_100_000_000_000_000_000n);
  assert.equal(withinTrade(5_000_000n, 5, 6), true);
  assert.equal(withinTrade(1_000_000_000_000n, 5, 6), false, "a million dollars of USDC is not a $5 trade");
  assert.equal(withinTrade(5_000_000n * 10n ** 12n, 5, 6), false, "eighteen-decimal units read as six: refused");
  assert.equal(withinTrade(5n * 10n ** 18n, 5, 18), true);
  assert.equal(withinTrade(MAX_UINT256, 5, 18), false);
  assert.equal(tradeCapRaw(5, 40), null);
  assert.equal(withinTrade(1n, 5, 40), false, "decimals no token has: nothing passes");
});

test("dollars: the trade with its room, a fee of a fee's size, and the dollars an amount stands for", () => {
  assert.equal(withinTradeUsd(5.1, 5), true);
  assert.equal(withinTradeUsd(5.2, 5), false);
  assert.equal(withinFeeUsd(0.1, 5), true);
  assert.equal(withinFeeUsd(0.2, 5), false);
  assert.equal(usdOfRaw(5_040_000n, 6), 5.04);
});

test("a buy order's price: the quote's worst level with its slippage and a tick, never above $1 a share", async () => {
  const { orderPriceCap, withinOrderPrice } = await import("./agg-limits.ts");
  assert.equal(orderPriceCap(0.4, 200), 0.418, "40¢ with 2 % and a cent");
  assert.equal(orderPriceCap(0.99, 200), 1, "never above what a share pays");
  assert.equal(orderPriceCap(Number.NaN, 200), 1);
  assert.equal(orderPriceCap(1.5, 200), 1, "a price no share has gives $1");
  /* $5 for 12.5 shares is 40¢ each; for 5 shares, $1 each; for one unit, a fortune. */
  assert.equal(withinOrderPrice(5_000_000n, 12_500_000n, 0.418), true);
  assert.equal(withinOrderPrice(5_000_000n, 5_000_000n, 0.418), false, "the quote said 40¢, the order pays $1");
  assert.equal(withinOrderPrice(5_000_000n, 5_000_000n, 1), true, "$1 a share is the most any cap allows");
  assert.equal(withinOrderPrice(5_000_000n, 1n, 1), false);
  assert.equal(withinOrderPrice(5_000_000n, 0n, 1), false, "no shares for the money: refused");
  assert.equal(withinOrderPrice(5n * 10n ** 18n, 12n * 10n ** 18n, 0.418), true, "eighteen decimals on both sides");
});

test("a sale's order: at least the quote's worst bid less its slippage and a tick, never a share given for less", async () => {
  const { orderPriceFloor, withinSalePrice, sharesRaw } = await import("./agg-limits.ts");
  assert.equal(orderPriceFloor(0.45, 200), 0.431, "45¢ less 2 % and a cent");
  assert.equal(orderPriceFloor(0.005, 200), 0, "never below nothing");
  assert.equal(orderPriceFloor(Number.NaN, 200), null, "no floor: no sale");
  assert.equal(orderPriceFloor(0, 200), null);
  assert.equal(orderPriceFloor(1.2, 200), null, "a price no share has");
  assert.equal(orderPriceFloor(0.45, 10_000), null, "a slippage of everything is no floor");
  /* 2.12 shares for $0.92 is 43.4¢ each; for $0.50, 23.6¢. */
  assert.equal(withinSalePrice(2_120_000n, 920_000n, 0.431), true);
  assert.equal(withinSalePrice(2_120_000n, 500_000n, 0.431), false, "a share given below the floor");
  assert.equal(withinSalePrice(2_120_000n, 0n, 0.431), false, "shares for nothing");
  assert.equal(withinSalePrice(0n, 920_000n, 0.431), false, "no shares is no sale");
  assert.equal(withinSalePrice(2_120_000n, 920_000n, 0), false, "a floor of nothing is no floor");
  assert.equal(sharesRaw(8.490154, 6), 8_490_154n);
  assert.equal(sharesRaw(2.1225385, 6), 2_122_539n);
  assert.equal(sharesRaw(-1, 6), null);
  assert.equal(sharesRaw(1, 99), null);
});

test("a sale's floor: from the average a share brings, its slippage taken once; AGG's own limit never lowers it", async () => {
  const { saleFloor } = await import("./agg-limits.ts");
  assert.equal(saleFloor(0.45, null, 200), 0.431, "45¢ on average: less 2 % and a cent");
  assert.equal(saleFloor(0.45, 0.441, 200), 0.431, "AGG's limit (45¢ less its 2 %) less a cent — not its 2 % again");
  assert.equal(saleFloor(0.45, 0.2, 200), 0.431, "a limit far below the average does not lower the floor");
  assert.equal(saleFloor(Number.NaN, 0.441, 200), null, "no average: no floor, no sale");
});
