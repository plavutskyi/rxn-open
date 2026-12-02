/**
 * A bot's rates on a market: RXN's tenths of a basis point on a bot's order and Hyperliquid's own rate as a HIP-3
 * market scales it — the numbers Practice, the test on history and the bots' limits count, without the ticket.
 *
 * - **RXN**: 0.5 bps on a HIP-3 market in growth mode, 1 bp on a bot's post-only order, 2 bps on one
 *   that takes. The same as the ticket's (`ticket.ts`, `ryntraTenthsFor`) and the algorithms' (`ALGO_PASSIVE_TENTHS`) —
 *   a test holds them together; this module imports nothing of the ticket, so what Practice reaches carries nothing of
 *   signing (`tests/door.test.mjs`).
 * - **Hyperliquid on a HIP-3 market**: the deployer adds its share (`feeScale`, at most 1 in growth mode; above 1 the
 *   protocol's part grows to match it), and growth mode cuts the whole to a tenth (trading/fees) — the same reading as the
 *   ticket's `hyperliquidRateOn`; a share not said counts as 1, the dearer reading. A rebate is cut, never multiplied.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** RXN's rates on a bot's order, tenths of a bp. */
export const BOT_TENTHS = { growth: 5, passive: 10, taker: 20 } as const;

/** RXN's rate on one order of a bot: growth mode, post-only, or taking. */
export function botTenths(kind: "alo" | "ioc", growth: boolean): number {
  if (growth) return BOT_TENTHS.growth;
  return kind === "alo" ? BOT_TENTHS.passive : BOT_TENTHS.taker;
}

/**
 * An order's kind as RXN rates it, from its type on the wire: a post-only limit rests (`alo`); anything else — an IOC, a
 * GTC that may take, a trigger that fills at the market once it fires — takes (`ioc`).
 */
export function botKindOf(t: Readonly<{ limit?: Readonly<{ tif?: unknown }> }>): "alo" | "ioc" {
  return t.limit?.tif === "Alo" ? "alo" : "ioc";
}

/** Hyperliquid's own rate on a market from the account's rate on its own perps. */
export function venueRateOn(rate: number, market: Readonly<{ coin: string; growth?: boolean; feeScale?: number | null }>): number {
  if (!market.coin.includes(":")) return rate;
  const cut = market.growth === true ? 0.1 : 1;
  if (rate <= 0) return rate * cut;
  const share = typeof market.feeScale === "number" && market.feeScale >= 0 ? market.feeScale : 1;
  return rate * cut * (share <= 1 ? 1 + share : 2 * share);
}

/** A bot's whole rate on one order on a market, as a fraction: Hyperliquid's own as the market scales it and RXN's. */
export function botRateOn(kind: "alo" | "ioc", venueRate: number, market: Readonly<{ coin: string; growth?: boolean; feeScale?: number | null }>): number {
  return venueRateOn(venueRate, market) + botTenths(kind, market.growth === true) / 100_000;
}
