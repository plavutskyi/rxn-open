/**
 * «Copyable»: a leader's own word that others may follow them («Copy a leader»: a leader is only
 * one who turned it on by signature). An account signs it in its own wallet — EIP-712, no gas, no transaction — and only
 * then does RXN list it to follow; a copy of it opens only while it stands (`copyableLive`). It names the agent the account
 * runs (its number in the store — the copy's orders carry it, `follow.ts` `copyOperation`) or 0 for a trader of their own.
 *
 * What it does not do: it moves nothing and gives nobody a key — the follower's money stays on the follower's account,
 * the leader's on theirs; a leader cannot see, size or stop anyone's copy. Withdrawn by the leader's signature on its
 * time (`copyableRevokeTypedData`) or at its end: a copy then opens nothing more, and still closes as the leader closes.
 *
 * Pure — no viem (`copyable-sign.ts` recovers signatures). Relative imports only: `node --test` imports this module directly.
 */

import type { MandateNetwork, MandateProblem } from "./mandate.ts";

const DAY_MS = 86_400_000;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export const COPYABLE = {
  /** 90 days by default, 180 at most: a leader says it again, or it ends. */
  defaultMs: 90 * DAY_MS,
  maxMs: 180 * DAY_MS,
  /** The highest agent number (three bytes of a cloid); 0 — a trader. */
  maxAgent: 0xff_ffff,
} as const;

export type Copyable = Readonly<{
  version: 1;
  /** The leader's Hyperliquid account, lower case. */
  leader: string;
  /** The agent it runs, by the store's number; 0 — a trader of their own. */
  agent: number;
  network: MandateNetwork;
  chainId: number;
  issuedAt: number;
  validUntil: number;
}>;

export type SignedCopyable = Copyable & Readonly<{ signature: string }>;

const no = (code: string, words: string): MandateProblem => ({ code, words });

/** A leader's word as its defaults fill it. */
export function draftCopyable(input: Readonly<{ leader: string; agent: number; network: MandateNetwork; chainId: number; now: number; days?: number }>): Copyable {
  const ms = Math.min(COPYABLE.maxMs, Math.max(DAY_MS, Math.round((input.days ?? COPYABLE.defaultMs / DAY_MS) * DAY_MS)));
  return { version: 1, leader: input.leader.toLowerCase(), agent: input.agent, network: input.network, chainId: input.chainId, issuedAt: input.now, validUntil: input.now + ms };
}

/** The rules of a leader's word, signed or not. */
export function copyableProblem(c: Copyable): MandateProblem | null {
  if (c?.version !== 1) return no("VERSION", "This is not a version 1 «Copyable».");
  if (!ADDRESS.test(c.leader) || c.leader !== c.leader.toLowerCase()) return no("ADDRESS", "The leader is an address, lower case.");
  if (!Number.isInteger(c.agent) || c.agent < 0 || c.agent > COPYABLE.maxAgent) return no("AGENT", "The agent is a store’s number, or 0 for a trader.");
  if (c.network !== "mainnet" && c.network !== "testnet") return no("NETWORK", "network must be mainnet or testnet.");
  if (!Number.isSafeInteger(c.chainId) || c.chainId <= 0) return no("CHAIN", "chainId must be the chain the wallet signs on.");
  if (!Number.isSafeInteger(c.issuedAt) || !Number.isSafeInteger(c.validUntil)) return no("TIME", "Times are whole ms.");
  if (c.validUntil <= c.issuedAt) return no("TIME", "validUntil must come after issuedAt.");
  if (c.validUntil - c.issuedAt > COPYABLE.maxMs) return no("TIME", "«Copyable» lasts 180 days at most.");
  return null;
}

/** Whether a leader's word stands now: in time — and not withdrawn after it was given. */
export function copyableLive(c: Copyable, now: number, withdrawnAt: number | null = null): "WITHDRAWN" | "ENDED" | "FUTURE" | null {
  if (withdrawnAt !== null && withdrawnAt >= c.issuedAt) return "WITHDRAWN";
  if (now >= c.validUntil) return "ENDED";
  if (c.issuedAt > now + 300_000) return "FUTURE";
  return null;
}

/** The EIP-712 typed data a leader's wallet signs. */
export function copyableTypedData(c: Copyable) {
  return {
    domain: { name: "RXN Copyable", version: "1", chainId: c.chainId },
    types: {
      Copyable: [
        { name: "leader", type: "address" },
        { name: "agent", type: "uint24" },
        { name: "network", type: "string" },
        { name: "issuedAt", type: "uint64" },
        { name: "validUntil", type: "uint64" },
      ],
    },
    primaryType: "Copyable" as const,
    message: { leader: c.leader.toLowerCase(), agent: c.agent, network: c.network === "mainnet" ? "Mainnet" : "Testnet", issuedAt: BigInt(c.issuedAt), validUntil: BigInt(c.validUntil) },
  };
}

/** The typed data as a wallet's `eth_signTypedData_v4` takes it. */
export function copyableTypedDataJson(c: Copyable): string {
  const t = copyableTypedData(c);
  return JSON.stringify({
    types: { EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }], ...t.types },
    domain: t.domain,
    primaryType: t.primaryType,
    message: { ...t.message, issuedAt: String(t.message.issuedAt), validUntil: String(t.message.validUntil) },
  });
}

/** A leader's withdrawal: from this moment nobody opens a new copy of them. */
export type CopyableRevoke = Readonly<{ leader: string; revokedAt: number; chainId: number }>;

export function copyableRevokeTypedData(r: CopyableRevoke) {
  return {
    domain: { name: "RXN Copyable", version: "1", chainId: r.chainId },
    types: { Withdraw: [{ name: "leader", type: "address" }, { name: "revokedAt", type: "uint64" }] },
    primaryType: "Withdraw" as const,
    message: { leader: r.leader.toLowerCase(), revokedAt: BigInt(r.revokedAt) },
  };
}

export function copyableRevokeTypedDataJson(r: CopyableRevoke): string {
  const t = copyableRevokeTypedData(r);
  return JSON.stringify({
    types: { EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }], ...t.types },
    domain: t.domain,
    primaryType: t.primaryType,
    message: { ...t.message, revokedAt: String(t.message.revokedAt) },
  });
}
