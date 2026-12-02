/**
 * The person signs a run's mandate in their own wallet: EIP-712 words, no gas, no transaction. The
 * wallet signs on the chain it is on — the chain is in what it signs — and the signature must recover to the account
 * itself before the run may start (`engine/mandate-sign.ts`): a wallet that signs as a contract gives a mandate the
 * executor does not take.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { mandateTypedDataJson, type MandateV2, type SignedMandate } from '../../engine/mandate.ts';
import { signedMandateProblem } from '../../engine/mandate-sign.ts';
import type { Eip1193 } from '../wallet/providers.ts';

export type MandateSignRefusal = 'DECLINED' | 'ACCOUNT' | 'WALLET' | 'CONTRACT_SIGNER' | 'RULES';

export async function signPilotMandate(provider: Eip1193, owner: string, draft: Omit<MandateV2, 'chainId'>): Promise<Readonly<{ ok: true; signed: SignedMandate } | { ok: false; reason: MandateSignRefusal }>> {
  const from = owner.toLowerCase();
  let chainId: number;
  try {
    const accounts = (await provider.request({ method: 'eth_accounts' })) as string[];
    if (accounts?.[0]?.toLowerCase() !== from) return { ok: false, reason: 'ACCOUNT' };
    chainId = Number.parseInt(String(await provider.request({ method: 'eth_chainId' })), 16);
    if (!Number.isSafeInteger(chainId) || chainId <= 0) return { ok: false, reason: 'WALLET' };
  } catch (error) {
    return { ok: false, reason: refusalOf(error) };
  }
  const mandate: MandateV2 = { ...draft, chainId };
  let signature: string;
  try {
    signature = String(await provider.request({ method: 'eth_signTypedData_v4', params: [from, mandateTypedDataJson(mandate)] }));
  } catch (error) {
    return { ok: false, reason: refusalOf(error) };
  }
  const signed: SignedMandate = { ...mandate, signature };
  const problem = await signedMandateProblem(signed);
  if (problem) return { ok: false, reason: problem.code === 'SIGNER' || problem.code === 'SIGNATURE' ? 'CONTRACT_SIGNER' : 'RULES' };
  return { ok: true, signed };
}

function refusalOf(error: unknown): MandateSignRefusal {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4001 || code === 'ACTION_REJECTED' ? 'DECLINED' : 'WALLET';
}
