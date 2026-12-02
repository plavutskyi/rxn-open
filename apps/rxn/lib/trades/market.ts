/**
 * How many decimals a market's prices may have — what a footprint's finest step is built on. The venue's own limit comes
 * with the window's market (`lib/workspace/wire.ts`: six less the size decimals on a perp, eight less on spot); a market
 * the page has not read yet falls back to the decimals its own trades were printed with.
 */

/** The most decimals among the prices, as their shortest decimal writing shows them. */
export function observedDecimals(prices: Iterable<number>): number {
  let most = 0;
  for (const price of prices) {
    if (!(price > 0) || !Number.isFinite(price)) continue;
    const text = String(price);
    if (text.includes('e')) {
      const [mantissa, exp] = text.split('e');
      const frac = mantissa!.split('.')[1]?.length ?? 0;
      most = Math.max(most, Math.max(0, frac - Number(exp)));
      continue;
    }
    most = Math.max(most, text.split('.')[1]?.length ?? 0);
  }
  return Math.min(12, most);
}
