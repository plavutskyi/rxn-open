/**
 * Signing Hyperliquid's `setReferrer` with the person's trading key: the typed data, the signature, who signed it
 * and the body `/exchange` takes. The action itself, the code's rule and the terms are `hl-referral.ts`, which carries
 * nothing of signing.
 *
 * `setReferrer` is an L1 action: the phantom agent over the action's hash under `Exchange` on chain id 1337
 * (`signing.ts` `l1TypedData`). Most wallets refuse typed data for a chain they are not on, and Hyperliquid takes the
 * action from an approved agent for its account — so the trading key the person approved signs it, and only as
 * `allow.ts` `agentReferrerProblem` lets it: the deployment's own code, nothing else. The trading lane of `signing.ts`
 * (`signAgentAction`) still refuses `setReferrer`: the only way to it is `signReferrerWithKey` here, with the code.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { agentReferrerProblem } from "./allow.ts";
import { setReferrerAction, type SetReferrer } from "./hl-referral.ts";
import { actionHash, l1TypedData, recoverL1Signer, signL1Action, type HlSignature, type HyperliquidChain } from "./signing.ts";

/** The typed data the key signs: the phantom agent over the action's hash, no vault, no expiry. */
export function setReferrerTypedData(code: string, nonce: number, chain: HyperliquidChain) {
  return l1TypedData(actionHash(setReferrerAction(code), nonce), chain);
}

/**
 * Sign `setReferrer` with the trading key — only for the deployment's own code (`deploymentCode`, the build's
 * `RXN_HL_REFERRAL_CODE`): any other code, or none, throws before anything is signed.
 */
export async function signReferrerWithKey(privateKey: `0x${string}`, code: string, deploymentCode: string | null, nonce: number, chain: HyperliquidChain): Promise<HlSignature> {
  const action = setReferrerAction(code);
  const problem = agentReferrerProblem(action, deploymentCode);
  if (problem) throw new Error(problem);
  return signL1Action(privateKey, action, nonce, chain);
}

/** Who signed it: the key's own address, or anyone else's. */
export function setReferrerSigner(code: string, nonce: number, signature: HlSignature, chain: HyperliquidChain): Promise<string> {
  return recoverL1Signer(setReferrerAction(code), nonce, signature, chain);
}

/** What `/exchange` takes: the action, its nonce and signature, no vault — as the SDK sends it. */
export function setReferrerBody(code: string, nonce: number, signature: HlSignature): Readonly<{ action: SetReferrer; nonce: number; signature: HlSignature; vaultAddress: null }> {
  return { action: setReferrerAction(code), nonce, signature, vaultAddress: null };
}
