/**
 * Money out of a Hyperliquid account through Hyperliquid's own bridge (`withdraw3`): USDC from the account to an
 * address on Arbitrum, signed by the account's own wallet — never by the RXN key, which Hyperliquid refuses for any
 * withdrawal (`signing.ts`).
 *
 * - **What can go out.** A standard account withdraws from its perps: Hyperliquid's own `withdrawable` (what open
 *   positions and orders do not hold as margin) out of its account value. A unified account (or portfolio margin) keeps
 *   its USDC in spot: what is free there (`total − hold`) out of its spot USDC. The funds are said as both numbers, so a
 *   refusal can say which of them stopped it.
 * - **The fee.** Hyperliquid takes 1 USDC of each withdrawal (its docs, «Bridge2»: «a withdrawal fee of 1 USDC»): what
 *   arrives is the amount less that. An amount of 1 USDC or less brings nothing, so it is never asked for.
 * - **The amount.** Whole cents: what a person types or «Max» gives, rounded down — never more than the account has.
 * - **The recipient.** The wallet that signs: the person's own address. The page offers no other here; another address
 *   or another network goes through Relay's card.
 *
 * RXN takes no fee here: the action carries none, and none can be added to it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Hex } from "viem";

import type { HyperliquidChain, UserSignedAction } from "./signing.ts";

/** Hyperliquid's fee on a withdrawal to Arbitrum, in USDC. */
export const WITHDRAW_FEE_USDC = 1;

/** About how long Hyperliquid's validators take to send a withdrawal on, in minutes (its docs: «within ~5 minutes»). */
export const WITHDRAW_MINUTES = 5;

export type WithdrawFunds = Readonly<{
  /** What may go out now, in USDC. */
  available: number;
  /** All the USDC the account counts: its value (standard) or its spot USDC (unified). */
  total: number;
}>;

const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * The funds a withdrawal weighs: a standard account's perps (`withdrawable` of `accountValue`), a unified account's spot
 * USDC (`total − hold` of `total`). Null when what it rests on was not read.
 */
export function withdrawFunds(input: Readonly<{ unified: boolean; perps: Readonly<{ withdrawable: number; accountValue: number }> | null; spotUsdc: Readonly<{ total: number; hold: number }> | null }>): WithdrawFunds | null {
  if (input.unified) {
    const total = finite(input.spotUsdc?.total);
    const hold = finite(input.spotUsdc?.hold);
    if (total === null || hold === null) return null;
    return { available: Math.max(0, total - Math.max(0, hold)), total: Math.max(0, total) };
  }
  const available = finite(input.perps?.withdrawable);
  const value = finite(input.perps?.accountValue);
  if (available === null || value === null) return null;
  return { available: Math.max(0, available), total: Math.max(0, value, available) };
}

/** An amount typed — digits, one point, at most two places — in cents; null when it is not one. */
export function withdrawCents(text: string): number | null {
  const m = text.trim().match(/^(\d{1,12})(?:\.(\d{0,2}))?$/);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Cents of a USDC figure, rounded down — read at Hyperliquid's 8 places first, so 123.45 is 12345, and 10.00999999 is 1000, never 1001. */
export const centsDown = (usdc: number): number => Math.max(0, Math.floor(Math.round(usdc * 1e8) / 1e6));

/** The most that can go out, in cents: what is available, rounded down. */
export const maxWithdrawCents = (funds: WithdrawFunds | null): number => (funds ? centsDown(funds.available) : 0);

/** Cents as the person reads them and the wire takes them: «12.5», «3», never a trailing zero. */
export function centsText(cents: number): string {
  const whole = Math.floor(cents / 100);
  const part = String(cents % 100).padStart(2, "0").replace(/0+$/, "");
  return part ? `${whole}.${part}` : String(whole);
}

/** What arrives on Arbitrum for an amount, in cents: the amount less Hyperliquid's fee. */
export const arrivesCents = (cents: number): number => Math.max(0, cents - WITHDRAW_FEE_USDC * 100);

/**
 * Why an amount cannot go out, or null when it can:
 * - `fee` — it is no more than Hyperliquid's fee: nothing would arrive;
 * - `margin` — the account has it, but open positions or orders hold it as margin;
 * - `balance` — the account does not have it;
 * - `unread` — the account's funds were not read.
 */
export type WithdrawProblem = "fee" | "margin" | "balance" | "unread";

export function withdrawProblem(cents: number, funds: WithdrawFunds | null): WithdrawProblem | null {
  if (cents <= WITHDRAW_FEE_USDC * 100) return "fee";
  if (!funds) return "unread";
  if (cents <= maxWithdrawCents(funds)) return null;
  return cents <= centsDown(funds.total) ? "margin" : "balance";
}

/** The `withdraw3` action as `/exchange` takes it; `time` is its nonce. The destination is lower-cased as Hyperliquid keeps it. */
export function withdrawAction(input: Readonly<{ destination: string; cents: number; signatureChainId: number; time: number; chain?: HyperliquidChain }>): UserSignedAction & Readonly<{ type: "withdraw3"; destination: string; amount: string; time: number }> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(input.destination)) throw new Error("A withdrawal goes to an address.");
  if (!Number.isSafeInteger(input.cents) || input.cents <= WITHDRAW_FEE_USDC * 100) throw new Error("A withdrawal is more than Hyperliquid's fee.");
  if (!Number.isSafeInteger(input.signatureChainId) || input.signatureChainId <= 0) throw new Error("A withdrawal is signed on a network.");
  return {
    type: "withdraw3",
    signatureChainId: `0x${input.signatureChainId.toString(16)}` as Hex,
    hyperliquidChain: input.chain ?? "Mainnet",
    destination: input.destination.toLowerCase(),
    amount: centsText(input.cents),
    time: input.time,
  };
}
