/**
 * One lot of a market: the smallest size Hyperliquid takes, 10⁻ˢᶻᴰᵉᶜⁱᵐᵃˡˢ of its coin — a BTC lot is 0.00001.
 *
 * As a number, the nearest double to it on every runtime. `10 ** -d` is not that in every V8: on Node 22
 * 10 ** -5 → 0.000009999999999999999 and 10 ** -4 → 0.00009999999999999999 — under one lot, and so not a size the
 * market takes. 10 ** d is exact for these small integers, and one correctly rounded division gives exactly the decimal
 * step: the way `priceStep` (`chart-trading.ts`) takes a price's.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */
export function lotSize(szDecimals: number): number {
  return 1 / 10 ** szDecimals;
}
