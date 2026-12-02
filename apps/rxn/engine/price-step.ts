/**
 * Hyperliquid's price step: the one rule of how fine a price may be, shared by the chart's trading layer
 * (`chart-trading.ts`) and the smart order (`smart-order.ts`) — on its own, so a page that prices a way to fill reaches
 * nothing of orders or signing.
 *
 * Pure: relative imports only, so `node --test` imports this module directly.
 */

/** The smallest step a price may take on Hyperliquid at this level: five significant figures, at most `6 − szDecimals` decimals. */
export function priceStep(price: number, szDecimals: number): number {
  if (!(typeof price === "number" && Number.isFinite(price) && price > 0)) return 0;
  const decimals = Math.max(0, Math.min(Math.max(0, 6 - szDecimals), 4 - Math.floor(Math.log10(price))));
  // `10 ** -d` is not the nearest double to 10⁻ᵈ in V8 (10 ** -4 → 0.00009999999999999999); 10 ** d is exact for
  // these small integers, and one correctly rounded division gives exactly the decimal step.
  return 1 / 10 ** decimals;
}
