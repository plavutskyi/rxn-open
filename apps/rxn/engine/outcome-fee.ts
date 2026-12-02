/**
 * RXN's fee on an outcome order (HIP-4): what RXN's builder takes on a buy, on a sale and on post-only — one
 * place for the ticket, «Mine», practice, the trade tools and the docs, so every screen says the same figure.
 *
 * - **Hyperliquid pays a builder on both sides of an outcome now.** Its HIP-4 deployer docs: builder codes «can also be
 *   applied to buy orders for outcome orders»; mainnet's fills from the end of 11.2026 carry a `builderFee` on outcome
 *   buys, in USDC, beside the sales'. A buy's builder fee is paid from the quote token on top of the shares, as a sale's
 *   comes out of what it brings.
 * - **The deployment's switch decides** (`RXN_OUTCOME_BUY_FEE`, read by `lib/network.ts`):
 *   - off — the default: a buy carries RXN's builder at 0 (its volume still the builder's), a sale that may take
 *     liquidity pays the terminal's rate on an order, 0.02 % (`RYNTRA_FEE_TENTHS.order`, held equal by the test);
 *   - on — 0.05 % on a buy and on a sale that may take liquidity. That is the ceiling every person approves for RXN's
 *     builder (`RYNTRA_PERP_FEE_TENTHS_BPS`): nobody signs anything new for it.
 * - **Post-only pays 0** either way: it only ever makes. Hyperliquid takes a builder per order, not per fill, so any
 *   other limit pays the rate even when it fills as a maker.
 * - **A winning share's settlement** is no order and carries no builder.
 * - **The approval decides too.** Where the ceiling the person approved does not cover the rate «on» names, the order
 *   is charged as with the switch off — never refused for it, never charged past what was approved.
 *
 * Pure, no imports: the page's practice reaches it without the ticket's signing.
 */

export type OutcomeFeeAction = "buy" | "sell";
export type OutcomeFeeType = "market" | "limit";
export type OutcomeFeeTif = "Gtc" | "Ioc" | "Alo";

/** RXN's rates on an outcome order, in Hyperliquid's tenths of a basis point. */
export type OutcomeFeeTenths = Readonly<{ buy: number; sale: number; postOnly: number }>;

/** With the switch off: a sale only, at the terminal's rate on an order (0.02 %); a buy tagged at 0. */
export const OUTCOME_FEE_SALE_ONLY: OutcomeFeeTenths = { buy: 0, sale: 20, postOnly: 0 };
/** RXN's rate with the switch on, both ways: 0.05 %. */
export const OUTCOME_FEE_ON_TENTHS = 50;
/** With the switch on: 0.05 % on a buy and on a sale; post-only 0. */
export const OUTCOME_FEE_BOTH: OutcomeFeeTenths = { buy: OUTCOME_FEE_ON_TENTHS, sale: OUTCOME_FEE_ON_TENTHS, postOnly: 0 };

/** Tenths of a basis point as a share of the order: 50 → 0.0005. */
export const tenthsRate = (tenths: number): number => tenths / 100_000;

/**
 * Whether the switch's rate rides: the switch on, and the ceiling the person approved covering it. Unknown (`null`,
 * before a wallet or its approval is read) counts as covering: the dearer reading is shown, never a cheaper one.
 */
export function outcomeBuyFeeOn(buyFee: boolean, approvedTenths: number | null = null): boolean {
  return buyFee && (approvedTenths === null || approvedTenths >= OUTCOME_FEE_ON_TENTHS);
}

/** The rates in force: both ways with the switch on (and the approval covering it), else on a sale only. */
export function outcomeFeeSchedule(buyFee: boolean, approvedTenths: number | null = null): OutcomeFeeTenths {
  return outcomeBuyFeeOn(buyFee, approvedTenths) ? OUTCOME_FEE_BOTH : OUTCOME_FEE_SALE_ONLY;
}

/** RXN's rate on one outcome order, in tenths of a basis point: post-only 0, else the schedule's for its side. */
export function outcomeFeeTenths(action: OutcomeFeeAction, type: OutcomeFeeType, tif: OutcomeFeeTif, buyFee: boolean, approvedTenths: number | null = null): number {
  const schedule = outcomeFeeSchedule(buyFee, approvedTenths);
  if (type === "limit" && tif === "Alo") return schedule.postOnly;
  return action === "buy" ? schedule.buy : schedule.sale;
}

/**
 * RXN's rate on a sale of held shares at the market, as a share of it — the portfolio's worth, «Sell all» and cash out —
 * where its builder rides (`rides`); 0 where it does not.
 */
export function outcomeSaleRxnRate(buyFee: boolean, rides = true): number {
  return rides ? tenthsRate(outcomeFeeTenths("sell", "market", "Ioc", buyFee)) : 0;
}

/** RXN's rate on a buy at the market, as a share of it, where its builder rides; 0 where it does not. */
export function outcomeBuyRxnRate(buyFee: boolean, rides = true): number {
  return rides ? tenthsRate(outcomeFeeTenths("buy", "market", "Ioc", buyFee)) : 0;
}
