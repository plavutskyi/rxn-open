/**
 * A leader's own word, signed in their wallet: «Copyable» — others may copy their trades — or its withdrawal.
 * EIP-712 words, no gas, no transaction; the wallet signs on the chain it is on. RXN's server checks the signature again
 * (`lib/follow/http.ts`) before it lists the leader.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { copyableRevokeTypedDataJson, copyableTypedDataJson, draftCopyable } from '../../engine/copyable.ts';
import type { MandateNetwork } from '../../engine/mandate.ts';
import type { Eip1193 } from '../wallet/providers.ts';

export type LeaderSignAnswer = Readonly<{ ok: true } | { ok: false; code: string }>;

async function chainOf(provider: Eip1193, owner: string): Promise<number | string> {
  const accounts = (await provider.request({ method: 'eth_accounts' })) as string[];
  if (accounts?.[0]?.toLowerCase() !== owner.toLowerCase()) return 'ACCOUNT';
  const chainId = Number.parseInt(String(await provider.request({ method: 'eth_chainId' })), 16);
  return Number.isSafeInteger(chainId) && chainId > 0 ? chainId : 'WALLET';
}

const codeOf = (error: unknown) => ((error as { code?: unknown } | null)?.code === 4001 ? 'DECLINED' : 'WALLET');

async function send(body: unknown): Promise<LeaderSignAnswer> {
  const res = await fetch('/api/follow', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (!res) return { ok: false, code: 'NETWORK' };
  if (res.ok) return { ok: true };
  const said = (await res.json().catch(() => null)) as { error?: unknown } | null;
  return { ok: false, code: typeof said?.error === 'string' ? said.error : String(res.status) };
}

/** «Copyable» for the account — a trader of their own (agent 0) or the runner of agent n — signed and sent. */
export async function signCopyable(provider: Eip1193, owner: string, input: Readonly<{ agent: number; network: MandateNetwork; days?: number }>): Promise<LeaderSignAnswer> {
  try {
    const chainId = await chainOf(provider, owner);
    if (typeof chainId === 'string') return { ok: false, code: chainId };
    const copyable = draftCopyable({ leader: owner, agent: input.agent, network: input.network, chainId, now: Date.now(), days: input.days });
    const signature = String(await provider.request({ method: 'eth_signTypedData_v4', params: [owner.toLowerCase(), copyableTypedDataJson(copyable)] }));
    return send({ kind: 'copyable', copyable: { ...copyable, signature } });
  } catch (error) {
    return { ok: false, code: codeOf(error) };
  }
}

/** The leader's withdrawal from now: nobody opens a new copy of them. */
export async function signWithdraw(provider: Eip1193, owner: string): Promise<LeaderSignAnswer> {
  try {
    const chainId = await chainOf(provider, owner);
    if (typeof chainId === 'string') return { ok: false, code: chainId };
    const withdraw = { leader: owner.toLowerCase(), revokedAt: Date.now(), chainId };
    const signature = String(await provider.request({ method: 'eth_signTypedData_v4', params: [owner.toLowerCase(), copyableRevokeTypedDataJson(withdraw)] }));
    return send({ kind: 'withdraw', withdraw, signature });
  } catch (error) {
    return { ok: false, code: codeOf(error) };
  }
}
