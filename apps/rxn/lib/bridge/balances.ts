/**
 * What the connected wallet holds, for the pickers of rxn.gg/bridge — read by this site's server, never by the
 * page, so the page's policy names no node: an EVM chain through RXN's own node for it (`SETTLER_NODES`, or the
 * deployment's `RXN_EVM_RPC_<chainId>`; a chain without one shows no balances),
 * Solana through `RXN_SOLANA_RPC` or its public node, HyperCore through Hyperliquid's info API. Only reads: a balance
 * shown, nothing sent.
 *
 * The requests and the readings are here, pure; the route sends them.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { encodeFunctionData, erc20Abi, type Hex } from 'viem';
import { PERPS_USDC } from './check.ts';

/** The most tokens one ask reads. */
export const BALANCE_MAX = 40;
const EVM_NATIVE = '0x0000000000000000000000000000000000000000';

/** One JSON-RPC batch: the coin's balance, and each token's `balanceOf`. */
export function evmBalanceBatch(owner: string, tokens: readonly string[]): readonly Record<string, unknown>[] {
  return tokens.slice(0, BALANCE_MAX).map((token, id) =>
    token === EVM_NATIVE
      ? { jsonrpc: '2.0', id, method: 'eth_getBalance', params: [owner, 'latest'] }
      : { jsonrpc: '2.0', id, method: 'eth_call', params: [{ to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: 'balanceOf', args: [owner as Hex] }) }, 'latest'] },
  );
}

/** The batch's answers by token, in base units; a token that did not answer is left out. */
export function evmBalances(tokens: readonly string[], answers: unknown): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const a of Array.isArray(answers) ? answers : []) {
    const id = (a as { id?: unknown } | null)?.id;
    const result = (a as { result?: unknown } | null)?.result;
    if (typeof id !== 'number' || !tokens[id] || typeof result !== 'string' || !/^0x[0-9a-fA-F]{1,64}$/.test(result)) continue;
    out[tokens[id]!] = BigInt(result).toString();
  }
  return out;
}

/** Solana: the coin's lamports and every token account the address holds (both token programs), by mint. */
export function solanaBalances(lamports: unknown, accounts: readonly unknown[]): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  const value = (lamports as { value?: unknown } | null)?.value;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) out['11111111111111111111111111111111'] = String(value);
  for (const list of accounts) {
    for (const acc of Array.isArray((list as { value?: unknown } | null)?.value) ? ((list as { value: unknown[] }).value) : []) {
      const info = (acc as { account?: { data?: { parsed?: { info?: { mint?: unknown; tokenAmount?: { amount?: unknown } } } } } } | null)?.account?.data?.parsed?.info;
      const mint = info?.mint;
      const amount = info?.tokenAmount?.amount;
      if (typeof mint !== 'string' || typeof amount !== 'string' || !/^\d{1,40}$/.test(amount)) continue;
      out[mint] = (BigInt(out[mint] ?? '0') + BigInt(amount)).toString();
    }
  }
  return out;
}

const decimalUnits = (text: unknown, decimals: number): bigint | null => {
  if (typeof text !== 'string') return null;
  const m = text.match(/^(\d{1,20})(?:\.(\d+))?$/);
  if (!m) return null;
  return BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt((m[2] ?? '').slice(0, decimals).padEnd(decimals, '0') || '0');
};

/**
 * HyperCore: perps USDC as what can be withdrawn (Relay's `0x0…0`, 8 decimals), and each spot balance by Relay's name for
 * it — the token's id (`spotMeta`), with the decimals Relay gives it. `decimals` maps Relay's address to its decimals.
 */
export function hypercoreBalances(perps: unknown, spot: unknown, meta: unknown, decimals: Readonly<Record<string, number>>): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  const withdrawable = (perps as { withdrawable?: unknown } | null)?.withdrawable;
  const p = decimalUnits(withdrawable, decimals[PERPS_USDC] ?? 8);
  if (p !== null) out[PERPS_USDC] = p.toString();
  const tokens = Array.isArray((meta as { tokens?: unknown } | null)?.tokens) ? ((meta as { tokens: unknown[] }).tokens) : [];
  const byIndex = new Map<number, string>();
  for (const t of tokens) {
    const index = (t as { index?: unknown }).index;
    const id = (t as { tokenId?: unknown }).tokenId;
    if (typeof index === 'number' && typeof id === 'string' && /^0x[0-9a-fA-F]{32}$/.test(id)) byIndex.set(index, id.toLowerCase());
  }
  for (const b of Array.isArray((spot as { balances?: unknown } | null)?.balances) ? ((spot as { balances: unknown[] }).balances) : []) {
    const id = byIndex.get((b as { token?: unknown }).token as number);
    const total = (b as { total?: unknown }).total;
    const hold = (b as { hold?: unknown }).hold;
    if (!id || decimals[id] === undefined) continue;
    const free = (decimalUnits(total, decimals[id]!) ?? 0n) - (decimalUnits(hold, decimals[id]!) ?? 0n);
    if (free > 0n) out[id] = free.toString();
  }
  return out;
}
