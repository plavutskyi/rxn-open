/**
 * 0x's registry read: the Settler 0x runs for taker-submitted swaps on a chain is `ownerOf(2)` of 0x's
 * Deployer there, and during a change the one before is `prev(2)` — 0x keeps both live for a while. The server asks
 * both in one batch through RXN's own node (`chains.ts` `nodeOf`) and the check takes a router's 0x call only into one
 * of them (`check.ts` `zeroExProblem`). No Settler is written in RXN's code: on Elysium 0x changed it in the chain's
 * first days, and the registry says so on its own.
 *
 * 0x's word (the 0x-settler README): an `ownerOf` that reverts means the Settler is paused and is not to be used — so the
 * one before is taken only beside a current one, never alone.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { decodeFunctionResult, encodeFunctionData, parseAbi, type Hex } from 'viem';
import { isEvmAddress } from '../../engine/address.ts';
import { ZEROEX_DEPLOYER } from './check.ts';

const DEPLOYER_ABI = parseAbi(['function ownerOf(uint256 tokenId) view returns (address)', 'function prev(uint128 tokenId) view returns (address)']);

/** 0x's feature for taker-submitted swaps. */
export const TAKER_SUBMITTED = 2n;

const ASKS = ['ownerOf', 'prev'] as const;

/** The JSON-RPC batch the server posts to the chain's node: the Settler now (`id` 0) and the one before (`id` 1). */
export const registryAsk = () =>
  ASKS.map((functionName, id) => ({ jsonrpc: '2.0', id, method: 'eth_call', params: [{ to: ZEROEX_DEPLOYER, data: encodeFunctionData({ abi: DEPLOYER_ABI, functionName, args: [TAKER_SUBMITTED] }) }, 'latest'] }));

/** The address one answer of the batch names, or null: an error, a revert, the zero address, anything not a word. */
function answerOf(answers: readonly unknown[], id: number): string | null {
  const a = answers.find((x) => !!x && typeof x === 'object' && (x as { id?: unknown }).id === id) as { result?: unknown; error?: unknown } | undefined;
  /* One ABI word holding an address: its first 12 bytes zero, or it is not an address. */
  if (!a || a.error !== undefined || typeof a.result !== 'string' || !/^0x0{24}[0-9a-fA-F]{40}$/.test(a.result)) return null;
  try {
    const address = decodeFunctionResult({ abi: DEPLOYER_ABI, functionName: ASKS[id]!, data: a.result as Hex }) as string;
    return isEvmAddress(address) && !/^0x0{40}$/i.test(address) ? address.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** The Settlers the registry names on `chainId`, as the check keys them (`chainId:address`): none while it is paused. */
export function settlersFromRegistry(chainId: number, answers: unknown): readonly string[] {
  const list = Array.isArray(answers) ? answers : [];
  const now = answerOf(list, 0);
  if (!now) return [];
  const before = answerOf(list, 1);
  return [now, ...(before && before !== now ? [before] : [])].map((a) => `${chainId}:${a}`);
}
