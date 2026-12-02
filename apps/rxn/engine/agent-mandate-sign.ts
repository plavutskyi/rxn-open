/**
 * Who signed an agent's mandate: the account, or someone else. The only part of it that loads viem — the page
 * proves the wallet signed as the account itself before it hands the mandate to the agent (a wallet that signs as a
 * contract would hand over a mandate no server takes).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { recoverTypedDataAddress, type Hex } from "viem";

import { agentMandateProblem, agentMandateTypedData, type AgentMandateProblem, type SignedAgentMandate } from "./agent-mandate.ts";

/** The address a mandate's signature recovers to. */
export async function agentMandateSigner(m: SignedAgentMandate): Promise<string> {
  return (await recoverTypedDataAddress({ ...agentMandateTypedData(m), signature: m.signature as Hex })).toLowerCase();
}

/** Why a signed mandate does not stand: the page's rules, then its signature — or null when the account signed it. */
export async function signedAgentMandateProblem(m: SignedAgentMandate): Promise<AgentMandateProblem | Readonly<{ code: "SIGNATURE" | "SIGNER"; words: string }> | null> {
  const own = agentMandateProblem(m);
  if (own) return own;
  if (!/^0x[0-9a-fA-F]{130}$/.test(m.signature)) return { code: "SIGNATURE", words: "signature must be the wallet’s 65-byte signature." };
  const signer = await agentMandateSigner(m).catch(() => null);
  return signer === m.account.toLowerCase() ? null : { code: "SIGNER", words: "The mandate is not signed by its account: sign it again in the account’s wallet." };
}
