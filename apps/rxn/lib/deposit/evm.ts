/**
 * The person's EVM wallet on another chain than the one it is on: which chain it is on now (asked, not remembered), and
 * a move to another — a wallet that does not know the chain yet is given it (4902). The wallet talks to the chain's node;
 * the page never does, so its policy stays as it is.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Eip1193 } from '../wallet/providers.ts';

/** `rpcs` — more public nodes after `rpc`, for a wallet that tries the next when one does not answer. */
export type EvmChain = Readonly<{ chainId: number; name: string; native: string; rpc: string; rpcs?: readonly string[]; explorer: string }>;

const chainOf = (value: unknown): number | null => {
  const id = typeof value === 'string' ? Number.parseInt(value, 16) : typeof value === 'number' ? value : Number.NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** The wallet's chain now, asked — not as the page last heard it. */
export async function walletChain(provider: Eip1193): Promise<number | null> {
  return chainOf(await provider.request({ method: 'eth_chainId' }).catch(() => null));
}

/**
 * A wallet's «I do not know this chain» (4902) — as most wallets say it, or wrapped in another error, as MetaMask on a
 * phone says it (`data.originalError.code`).
 */
export function unknownChain(error: unknown): boolean {
  const e = error as { code?: unknown; data?: { originalError?: { code?: unknown } } } | null;
  return e?.code === 4902 || e?.data?.originalError?.code === 4902;
}

/** Ask the wallet to move to the chain; a wallet that does not know it is given it. */
export async function switchChain(provider: Eip1193, chain: EvmChain): Promise<void> {
  const hex = `0x${chain.chainId.toString(16)}`;
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] });
  } catch (error) {
    if (!unknownChain(error)) throw error;
    await provider.request({
      method: 'wallet_addEthereumChain',
      params: [{ chainId: hex, chainName: chain.name, nativeCurrency: { name: chain.native, symbol: chain.native, decimals: 18 }, rpcUrls: [chain.rpc, ...(chain.rpcs ?? [])], blockExplorerUrls: [chain.explorer] }],
    });
  }
}
