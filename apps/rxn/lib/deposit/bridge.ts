/**
 * USDC on Arbitrum through Hyperliquid's own bridge (Bridge2): the person's wallet sends USDC to the bridge contract
 * and Hyperliquid credits **the address that sent it** — here the person's own account, the wallet connected to RXN.
 * Under 5 USDC is lost (Hyperliquid's docs, «Bridge2»), so the page never sends less. The validators who run Hyperliquid
 * hold the bridge; Arbitrum's network fee is the wallet's, paid in ETH.
 *
 * The page asks only the wallet (EIP-1193): its network, its USDC balance (`eth_call` through the wallet's own node),
 * the transfer it signs and sends, the receipt. Nothing here talks to a node of its own, so the page's policy stays as
 * it is. Before the transfer the wallet's network is read again, and the transfer names its chain — a wallet that moved
 * meanwhile refuses it rather than send it elsewhere.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { encodeFunctionData, decodeFunctionResult, erc20Abi, formatUnits, getAddress, parseUnits } from 'viem';
import type { Network } from '../network.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import { switchChain, walletChain } from './evm.ts';

export type ArbitrumConfig = Readonly<{
  chainId: number;
  name: string;
  usdc: `0x${string}`;
  bridge: `0x${string}`;
  /** For a wallet that does not know the chain yet (`wallet_addEthereumChain`) — the wallet talks to it, never the page. */
  rpc: string;
  explorer: string;
}>;

/** Arbitrum One for mainnet; Arbitrum Sepolia and Hyperliquid's test USDC for testnet (Hyperliquid's docs, «Bridge2»). */
export const ARBITRUM: Readonly<Record<Network, ArbitrumConfig>> = {
  mainnet: {
    chainId: 42161,
    name: 'Arbitrum One',
    usdc: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
    bridge: '0x2Df1c51E09aECF9cacB7bc98cB1742757f163dF7',
    rpc: 'https://arb1.arbitrum.io/rpc',
    explorer: 'https://arbiscan.io',
  },
  testnet: {
    chainId: 421614,
    name: 'Arbitrum Sepolia',
    usdc: '0x1baAbB04529D43a73232B713C0FE471f7c7334d5',
    bridge: '0x08cfc1B6b2dCF36A1480b99353A354AA8AC56f89',
    rpc: 'https://sepolia-rollup.arbitrum.io/rpc',
    explorer: 'https://sepolia.arbiscan.io',
  },
};

/** Hyperliquid loses a bridge deposit under this. */
export const BRIDGE_MIN_USDC = 5;
const USDC_DECIMALS = 6;

/** A typed amount as USDC's six decimals, or null when it is not a plain positive amount of at most six decimals. */
export function usdcUnits(text: string): bigint | null {
  const value = text.trim();
  if (!/^(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(value)) return null;
  const units = parseUnits(value, USDC_DECIMALS);
  return units > 0n ? units : null;
}

export const usdcOf = (units: bigint): number => Number(formatUnits(units, USDC_DECIMALS));

/** Why an amount cannot go: none typed, under the bridge's minimum, more than the wallet holds — or null. */
export function bridgeProblem(units: bigint | null, balance: bigint | null): 'amount' | 'min' | 'balance' | null {
  if (units === null) return 'amount';
  if (units < parseUnits(String(BRIDGE_MIN_USDC), USDC_DECIMALS)) return 'min';
  if (balance !== null && units > balance) return 'balance';
  return null;
}

/** The one transaction: USDC's `transfer` to the bridge — value 0, from the person's wallet. */
export function depositTx(network: Network, from: string, units: bigint): Readonly<{ from: `0x${string}`; to: `0x${string}`; data: `0x${string}`; value: '0x0'; chainId: `0x${string}` }> {
  /* Hyperliquid loses less than the minimum: never built, whoever asks. */
  if (units < parseUnits(String(BRIDGE_MIN_USDC), USDC_DECIMALS)) throw new Error(`Hyperliquid's bridge loses anything under ${BRIDGE_MIN_USDC} USDC.`);
  const { usdc, bridge, chainId } = ARBITRUM[network];
  return { from: getAddress(from), to: usdc, data: encodeFunctionData({ abi: erc20Abi, functionName: 'transfer', args: [bridge, units] }), value: '0x0', chainId: `0x${chainId.toString(16)}` };
}

/** Ask the wallet to move to Arbitrum; a wallet that does not know it yet is given it. */
export function switchToArbitrum(provider: Eip1193, network: Network): Promise<void> {
  const { chainId, name, rpc, explorer } = ARBITRUM[network];
  return switchChain(provider, { chainId, name, native: 'ETH', rpc, explorer });
}

/** The wallet's USDC on Arbitrum, through the wallet's own node — only once the wallet is on Arbitrum. */
export async function readUsdc(provider: Eip1193, network: Network, owner: string): Promise<bigint> {
  if ((await walletChain(provider)) !== ARBITRUM[network].chainId) throw new Error('Your wallet is not on Arbitrum.');
  const data = encodeFunctionData({ abi: erc20Abi, functionName: 'balanceOf', args: [getAddress(owner)] });
  const raw = await provider.request({ method: 'eth_call', params: [{ to: ARBITRUM[network].usdc, data }, 'latest'] });
  if (typeof raw !== 'string' || !/^0x[0-9a-fA-F]*$/.test(raw)) throw new Error('Your wallet did not read the balance.');
  return decodeFunctionResult({ abi: erc20Abi, functionName: 'balanceOf', data: raw as `0x${string}` });
}

/** Send the deposit: the wallet's network read again first; the transaction hash the wallet gives back. */
export async function sendDeposit(provider: Eip1193, network: Network, owner: string, units: bigint): Promise<`0x${string}`> {
  if ((await walletChain(provider)) !== ARBITRUM[network].chainId) throw new Error('Your wallet is not on Arbitrum.');
  const hash = await provider.request({ method: 'eth_sendTransaction', params: [depositTx(network, owner, units)] });
  if (typeof hash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(hash)) throw new Error('Your wallet did not say it sent.');
  return hash as `0x${string}`;
}

/** The transaction's receipt through the wallet: «pending» until mined, then whether it went through. */
export async function receiptOf(provider: Eip1193, hash: string): Promise<'pending' | 'ok' | 'failed'> {
  const receipt = (await provider.request({ method: 'eth_getTransactionReceipt', params: [hash] }).catch(() => null)) as { status?: unknown } | null;
  if (!receipt) return 'pending';
  return receipt.status === '0x1' || receipt.status === 1 ? 'ok' : 'failed';
}

export type LedgerDeposit = Readonly<{ time: number; usdc: number; hash: string }>;

/** Bridge deposits in `userNonFundingLedgerUpdates`: `delta.type` «deposit», `delta.usdc` — anything else left out. */
export function parseLedgerDeposits(body: unknown): readonly LedgerDeposit[] {
  if (!Array.isArray(body)) return [];
  const out: LedgerDeposit[] = [];
  for (const raw of body) {
    const entry = raw as { time?: unknown; hash?: unknown; delta?: { type?: unknown; usdc?: unknown } } | null;
    const usdc = Number(entry?.delta?.usdc);
    if (entry?.delta?.type !== 'deposit' || typeof entry.time !== 'number' || !Number.isFinite(usdc)) continue;
    out.push({ time: entry.time, usdc, hash: typeof entry.hash === 'string' ? entry.hash : '' });
  }
  return out;
}
