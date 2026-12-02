/**
 * How much one step of an AGG fill from the person's own wallet may move: the trade's own sum, with a little
 * room for a price that moves between the review and the step, in the token's own units — six decimals for USDC, eighteen
 * for BNB's USDT and USD1 — never guessed: the caller names the token's decimals from its chain and address.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

/** Room over the trade for prices that move between the review and the step: 2 %. */
export const AGG_ROOM = 1.02;
/** A fee step moves at most this share of the trade. */
export const AGG_FEE_SHARE = 0.02;
/** An unlimited ERC-20 approval. */
export const MAX_UINT256 = (1n << 256n) - 1n;

const safeDecimals = (d: number) => (Number.isInteger(d) && d >= 0 && d <= 36 ? d : null);

/** The trade's cap in a token of `decimals`: its sum with the room, rounded up to the cent. Null for decimals no token has. */
export function tradeCapRaw(spendUsd: number, decimals: number): bigint | null {
  const d = safeDecimals(decimals);
  if (d === null || !Number.isFinite(spendUsd) || spendUsd < 0) return null;
  const cents = BigInt(Math.ceil(spendUsd * AGG_ROOM * 100 - 1e-9));
  return d >= 2 ? cents * 10n ** BigInt(d - 2) : cents / 10n ** BigInt(2 - d);
}

/** Whether `amount` of a token of `decimals` is within the trade. */
export function withinTrade(amount: bigint, spendUsd: number, decimals: number): boolean {
  const cap = tradeCapRaw(spendUsd, decimals);
  return cap !== null && amount >= 0n && amount <= cap;
}

/** Whether a sum in dollars is within the trade. */
export const withinTradeUsd = (usd: number, spendUsd: number): boolean => Number.isFinite(usd) && usd >= 0 && usd <= spendUsd * AGG_ROOM + 1e-9;

/** Whether a sum in dollars is of a fee's size for this trade. */
export const withinFeeUsd = (usd: number, spendUsd: number): boolean => Number.isFinite(usd) && usd >= 0 && usd <= spendUsd * AGG_FEE_SHARE + 1e-9;

/** The dollars an amount of a dollar token stands for, to say on the step. */
export function usdOfRaw(amount: bigint, decimals: number): number | null {
  const d = safeDecimals(decimals);
  if (d === null) return null;
  return Number(amount) / 10 ** d;
}

/** A buy's order may price a share one tick of a venue's book (1¢) over the quote's worst level with its slippage. */
export const AGG_ORDER_TICK = 0.01;

/**
 * The most one share may cost in the order a venue signs for a buy of this quote: the worst level the quote walked on
 * that venue, with the route's slippage cap and one tick for the venue's rounding — never above $1, all a share pays.
 * A price that does not read whole gives $1: the order is still held to that.
 */
export function orderPriceCap(worstPrice: number, slipBps: number): number {
  if (!Number.isFinite(worstPrice) || worstPrice <= 0 || worstPrice > 1 || !Number.isFinite(slipBps) || slipBps < 0) return 1;
  return Math.min(1, Math.round((worstPrice * (1 + slipBps / 10_000) + AGG_ORDER_TICK) * 1e6) / 1e6);
}

/**
 * Whether an order paying `makerAmount` of a token for `takerAmount` shares prices a share within `cap`. The shares of
 * these venues (conditional tokens) carry their collateral's decimals, so the two amounts compare as they are.
 */
export function withinOrderPrice(makerAmount: bigint, takerAmount: bigint, cap: number): boolean {
  if (takerAmount <= 0n || makerAmount < 0n || !Number.isFinite(cap) || cap <= 0) return false;
  const capMicro = BigInt(Math.round(Math.min(cap, 1) * 1_000_000));
  return makerAmount * 1_000_000n <= takerAmount * capMicro;
}

/**
 * The least one share may bring in the order a venue signs for a sale of this quote: the worst bid the quote walked on
 * that venue, less the route's slippage cap and one tick for the venue's rounding, rounded down to a millionth — never
 * below nothing. A price that does not read whole gives null: no sale is signed without its floor.
 */
export function orderPriceFloor(worstBid: number, slipBps: number): number | null {
  if (!Number.isFinite(worstBid) || worstBid <= 0 || worstBid > 1 || !Number.isFinite(slipBps) || slipBps < 0 || slipBps >= 10_000) return null;
  return Math.max(0, Math.floor((worstBid * (1 - slipBps / 10_000) - AGG_ORDER_TICK) * 1e6 + 1e-6) / 1e6);
}

/**
 * Whether a sale's order giving `makerAmount` shares for `takerAmount` of the venue's token brings at least `floor` a
 * share. The shares carry their collateral's decimals (as in `withinOrderPrice`). A floor of nothing, or none, is no floor.
 */
export function withinSalePrice(makerAmount: bigint, takerAmount: bigint, floor: number): boolean {
  if (makerAmount <= 0n || takerAmount < 0n || !Number.isFinite(floor) || floor <= 0 || floor > 1) return false;
  const floorMicro = BigInt(Math.round(floor * 1_000_000));
  return takerAmount * 1_000_000n >= makerAmount * floorMicro;
}

/** Shares in a token's own units: `shares` to the nearest unit of `decimals`; null for decimals no token has. */
export function sharesRaw(shares: number, decimals: number): bigint | null {
  const d = safeDecimals(decimals);
  if (d === null || !Number.isFinite(shares) || shares < 0) return null;
  return BigInt(Math.round(shares * 10 ** d));
}

/**
 * The least one share may bring in a sale's order on a venue, from the quote itself: the average a share brings there —
 * what the sale grosses over its shares — less the route's slippage and a tick (`orderPriceFloor`); where AGG names its
 * executable limit, which already carries the slippage, no lower than that limit less a tick — the slippage is never
 * taken twice. A level of the book never lowers it. Null when the average does not read: no sale is signed.
 */
export function saleFloor(average: number, limit: number | null, slipBps: number): number | null {
  const fromAverage = orderPriceFloor(average, slipBps);
  if (fromAverage === null) return null;
  const fromLimit = limit !== null && Number.isFinite(limit) && limit > 0 && limit <= 1 ? Math.max(0, Math.floor((limit - AGG_ORDER_TICK) * 1e6 + 1e-6) / 1e6) : null;
  return fromLimit === null ? fromAverage : Math.max(fromAverage, fromLimit);
}
