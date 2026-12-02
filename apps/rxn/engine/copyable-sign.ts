/**
 * Who signed a leader's «Copyable» or its withdrawal: the leader, or someone else. The only part of it that
 * loads viem — the pages that show a leader reach `copyable.ts` alone.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { recoverTypedDataAddress, type Hex } from "viem";

import { copyableProblem, copyableRevokeTypedData, copyableTypedData, type CopyableRevoke, type SignedCopyable } from "./copyable.ts";
import type { MandateProblem } from "./mandate.ts";

const SIGNATURE = /^0x[0-9a-fA-F]{130}$/;

/** Why a signed «Copyable» does not stand: its own rules, then its signature — or null when the leader signed it. */
export async function signedCopyableProblem(c: SignedCopyable): Promise<MandateProblem | null> {
  const own = copyableProblem(c);
  if (own) return own;
  if (!SIGNATURE.test(c.signature)) return { code: "SIGNATURE", words: "signature must be the wallet’s 65-byte signature." };
  const signer = await recoverTypedDataAddress({ ...copyableTypedData(c), signature: c.signature as Hex }).catch(() => null);
  return signer?.toLowerCase() === c.leader.toLowerCase() ? null : { code: "SIGNER", words: "«Copyable» is not signed by its leader: sign it again in the leader’s wallet." };
}

/** Whether a withdrawal is the leader's own signature. */
export async function copyableRevokeSigned(r: CopyableRevoke, signature: string): Promise<boolean> {
  if (!SIGNATURE.test(signature)) return false;
  const signer = await recoverTypedDataAddress({ ...copyableRevokeTypedData(r), signature: signature as Hex }).catch(() => null);
  return signer?.toLowerCase() === r.leader.toLowerCase();
}
