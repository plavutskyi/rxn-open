/**
 * Who signed a version 2 mandate or a revocation: the account, or someone else. The only part of the mandate
 * that loads viem — Practice and the page that shows a mandate in words reach `mandate.ts` alone.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { recoverTypedDataAddress, type Hex } from "viem";

import { mandateProblem, mandateTypedData, revocationTypedData, type MandateProblem, type Revocation, type SignedMandate } from "./mandate.ts";

/** The address a mandate's signature recovers to. */
export async function mandateSigner(m: SignedMandate): Promise<string> {
  return (await recoverTypedDataAddress({ ...mandateTypedData(m), signature: m.signature as Hex })).toLowerCase();
}

/** Why a signed mandate does not stand: its own rules, then its signature — or null when the account signed it. */
export async function signedMandateProblem(m: SignedMandate): Promise<MandateProblem | null> {
  const own = mandateProblem(m);
  if (own) return own;
  if (!/^0x[0-9a-fA-F]{130}$/.test(m.signature)) return { code: "SIGNATURE", words: "signature must be the wallet’s 65-byte signature." };
  const signer = await mandateSigner(m).catch(() => null);
  return signer === m.account.toLowerCase() ? null : { code: "SIGNER", words: "The mandate is not signed by its account: sign it again in the account’s wallet." };
}

/** Whether a revocation is the account's own signature. */
export async function revocationSigned(r: Revocation, signature: string): Promise<boolean> {
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) return false;
  const signer = await recoverTypedDataAddress({ ...revocationTypedData(r), signature: signature as Hex }).catch(() => null);
  return signer?.toLowerCase() === r.account.toLowerCase();
}
