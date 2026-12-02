/**
 * The two approvals a person's own wallet signs on Hyperliquid before RXN
 * trades for them: the trading key that lives in their browser
 * (`approveAgent`) and the ceiling of the builder's fee (`approveBuilderFee`).
 *
 * Copied from the futures engine, where they sat beside the deposit from
 * another network; the deposit is not part of RXN. The parity test
 * (`parity/`) holds these actions, their typed data and their signatures to
 * the original's bytes: read under the original's name they are the same, and
 * under RXN's they differ only where the name is said; the key's default life
 * is RXN's own (below).
 *
 * The key's name is «RXN», said in three lines: the name, the
 * pattern that reads it back, and that pattern's comment. Hyperliquid replaces
 * a key approved under the same name, so RXN's key and a key another app
 * approved under its own name live side by side on one account. The
 * one other difference from the original's text is the key's life:
 * seven days unless the person chose shorter, where the original's lives a
 * day, and the page's offer to renew it in its last day. The parity test
 * holds both to the original's bytes once written back.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Hex } from "viem";

import { isEvmAddress } from "./address.ts";
import type { HyperliquidChain, UserSignedAction } from "./signing.ts";

/**
 * The person's approval of the trading key in their browser, named so a new
 * one replaces it. It lives seven days unless the person chose a day or
 * three, and in its last day the page offers, in one quiet line, to renew it.
 */
export const AGENT_NAME = "RXN";
/** Seven days unless the person chose shorter (RXN): a key that lived a day turned trading off the next day. */
export const AGENT_DAYS = 7;
export const AGENT_MAX_DAYS = 7;
/** The lifetimes the page offers. */
export const AGENT_DAY_CHOICES = [1, 3, 7] as const;
/** The shortest life of a key the page makes: its shortest choice. */
export const AGENT_MIN_DAYS = AGENT_DAY_CHOICES[0];
/**
 * An hour of slack around a key's life: a key the account lists up to an hour past seven days is still its own, and an
 * «RXN» key with an hour or less left has not taken this one's place («Turn off» approves one that lives two minutes).
 */
export const AGENT_WARN_MS = 3_600_000;
/** In its last day the page says when the key ends and offers to renew it — a line under the ticket, never a window over the work (RXN). */
export const AGENT_RENEW_MS = 86_400_000;
/** In its last two minutes a key signs nothing more: an action signed then could reach Hyperliquid after the key is gone. */
export const AGENT_END_MARGIN_MS = 120_000;

/** A lifetime the person may choose: a whole number of days from one to seven; anything else is the default seven. */
export function agentDays(value: unknown): number {
  const days = typeof value === "string" ? Number(value) : value;
  return typeof days === "number" && Number.isInteger(days) && days >= 1 && days <= AGENT_MAX_DAYS ? days : AGENT_DAYS;
}

/** The end an approval names (`RXN valid_until <ms>`), or null for a name that is not RXN's. */
export function agentNameUntil(name: unknown): number | null {
  const match = typeof name === "string" ? /^RXN valid_until (\d{13})$/.exec(name) : null;
  const until = match ? Number(match[1]) : Number.NaN;
  return Number.isSafeInteger(until) ? until : null;
}

export function approveAgentAction(input: Readonly<{ agent: string; signatureChainId: number; nonce: number; validUntil: number; chain?: HyperliquidChain }>): UserSignedAction {
  if (!isEvmAddress(input.agent)) throw new Error("Not an EVM address.");
  return {
    type: "approveAgent",
    hyperliquidChain: input.chain ?? "Mainnet",
    signatureChainId: `0x${input.signatureChainId.toString(16)}` as Hex,
    agentAddress: input.agent.toLowerCase(),
    agentName: `${AGENT_NAME} valid_until ${input.validUntil}`,
    nonce: input.nonce,
  };
}

export function approveBuilderFeeAction(input: Readonly<{ builder: string; maxFeeRate: string; signatureChainId: number; nonce: number; chain?: HyperliquidChain }>): UserSignedAction {
  if (!isEvmAddress(input.builder)) throw new Error("Not an EVM address.");
  return {
    type: "approveBuilderFee",
    hyperliquidChain: input.chain ?? "Mainnet",
    signatureChainId: `0x${input.signatureChainId.toString(16)}` as Hex,
    maxFeeRate: input.maxFeeRate,
    builder: input.builder.toLowerCase(),
    nonce: input.nonce,
  };
}
