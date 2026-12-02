/**
 * Money moved into the Hyperliquid account in one press — what the deposit window's card counts with:
 *
 * - **What can go.** A token goes whole; a network's own coin (ETH, SOL…) keeps 3 % back for the network's fee — the
 *   bridge card's own «Max» rule (`components/trading/Bridge.tsx`), so the card never offers a move the wallet cannot pay
 *   the gas for.
 * - **The first offer.** All of it up to $100, and $100 when there is more: a first move a person can read at a glance;
 *   25 · 50 · 100 % or a figure typed change it. Never more than can go.
 * - **What it costs.** The route's own cost (`route-cost.ts`: what goes in less what comes out) and the network's fee the
 *   wallet pays on top of it — the two the router priced, summed; unpriced is unpriced, never a zero.
 * - **The ticket after it.** What arrived, in whole dollars, with 1 % left for the order's fees: the margin the ticket is
 *   filled with once the money is on the account. Under a dollar nothing is filled.
 *
 * Amounts are whole units of the token (bigint) — never a float rounded on its way to a signature. Dollars are what the
 * router or the venue priced; nothing here prices a token.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

/** What a network's own coin keeps back for the network's fee, in percent. */
export const GAS_KEEP_PCT = 3;
/** The first move the card offers, in dollars, when the wallet holds more. */
export const FIRST_MOVE_USD = 100;
/** The shares of what can go the card offers beside a figure typed. */
export const MOVE_SHARES: readonly number[] = [25, 50, 100];
/** What of the money that arrived the ticket leaves for the order's fees, in percent. */
export const TICKET_FEE_ROOM_PCT = 1;
/** The least margin the ticket is filled with, in dollars: under it the ticket keeps its own amount. */
export const TICKET_MIN_USD = 1;

/** What of a balance can go: all of a token, a network's own coin less what it keeps for the fee. Never below 0. */
export function sendableUnits(balance: bigint, native: boolean): bigint {
  if (balance <= 0n) return 0n;
  return native ? (balance * BigInt(100 - GAS_KEEP_PCT)) / 100n : balance;
}

/** A share of what can go, rounded down: 100 % is all of it, never more. */
export function shareUnits(sendable: bigint, pct: number): bigint {
  if (sendable <= 0n || !Number.isFinite(pct) || pct <= 0) return 0n;
  if (pct >= 100) return sendable;
  return (sendable * BigInt(Math.round(pct * 100))) / 10_000n;
}

/** Dollars at a price, in whole units of a token of `decimals` places, rounded down; null without a price. */
export function usdUnits(usd: number, decimals: number, priceUsd: number | null): bigint | null {
  if (priceUsd === null || !Number.isFinite(priceUsd) || priceUsd <= 0 || !Number.isFinite(usd) || usd <= 0) return null;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 30) return null;
  /* Micro-dollars first: the float meets the token's places only once, as a whole number. */
  const micro = BigInt(Math.floor((usd / priceUsd) * 1e6));
  return decimals >= 6 ? micro * 10n ** BigInt(decimals - 6) : micro / 10n ** BigInt(6 - decimals);
}

/** Whole units in dollars at a price; null without a price. */
export function unitsUsd(units: bigint, decimals: number, priceUsd: number | null): number | null {
  if (priceUsd === null || !Number.isFinite(priceUsd) || priceUsd < 0) return null;
  const scale = 10n ** BigInt(decimals);
  return (Number(units / scale) + Number(units % scale) / Number(scale)) * priceUsd;
}

/** The first move the card offers: all that can go up to `FIRST_MOVE_USD`, that much when there is more. */
export function firstMoveUnits(sendable: bigint, decimals: number, priceUsd: number | null): bigint {
  const cap = usdUnits(FIRST_MOVE_USD, decimals, priceUsd);
  if (cap === null || cap <= 0n) return sendable;
  return sendable < cap ? sendable : cap;
}

/**
 * What the route costs the person: the route's own loss and the network's fee the wallet pays on top, both as the router
 * priced them. Null when the route's loss is unpriced; a fee the router did not price adds nothing.
 */
export function routeTotalUsd(lossUsd: number | null | undefined, gasUsd: number | null | undefined): number | null {
  if (typeof lossUsd !== "number" || !Number.isFinite(lossUsd)) return null;
  const gas = typeof gasUsd === "number" && Number.isFinite(gasUsd) && gasUsd > 0 ? gasUsd : 0;
  return Math.max(0, lossUsd) + gas;
}

/** The margin the ticket is filled with once `arrivedUsd` is on the account: whole dollars, 1 % left for fees; null under the least. */
export function ticketMargin(arrivedUsd: number): number | null {
  if (!Number.isFinite(arrivedUsd) || arrivedUsd <= 0) return null;
  const margin = Math.floor((arrivedUsd * (100 - TICKET_FEE_ROOM_PCT)) / 100);
  return margin >= TICKET_MIN_USD ? margin : null;
}
