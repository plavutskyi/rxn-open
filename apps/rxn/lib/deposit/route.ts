/**
 * The router on the page: ask this site's server for Relay's quote (`app/api/deposit/route.ts`, which checks it
 * against what was asked), carry out its steps in the person's own wallet — an EVM transaction or EIP-712 permit, or one
 * Solana transaction — and follow the order until USDC is on the account. The page sends nothing to Relay itself.
 *
 * Every EVM step is checked once more here before the wallet sees it: from the account, on the chain asked; the wallet's
 * chain is read again right before a transaction, which names its chain. An approval is waited for until mined before the
 * deposit that needs it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Eip1193 } from '../wallet/providers.ts';
import { receiptOf } from './bridge.ts';
import { switchChain, walletChain } from './evm.ts';
import { chainOf, type ReadyStep, type RouteQuote, type RouteStatus, type TypedData } from './relay.ts';
import { signAndSendSolana, type SolanaWallet } from './solana-wallet.ts';

export type PageQuote = Omit<RouteQuote, 'steps'> & Readonly<{ steps: readonly ReadyStep[] }>;

/** `compile` — the press's quote: a Solana step comes back compiled into its transaction (a quote on screen needs none). */
export type QuoteInput = Readonly<{ source: string; amount: string; owner: string; sender: string; unified: boolean; compile?: boolean }>;

/** Why the server did not hand a Solana step to the wallet (`solana-step.ts`): it cannot pay, it went stale, it would fail. */
import type { StepRefusal } from './solana-step.ts';
export type { StepRefusal };

const isRefusal = (value: unknown): value is StepRefusal => value === 'balance' || value === 'stale' || value === 'other';

/**
 * This site's server's quote, or why there is none: the server's few words, or null — «no quote now» in the page's words;
 * `problem` when a Solana step was checked at the press and kept from the wallet.
 */
export async function fetchQuote(input: QuoteInput, signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<PageQuote | Readonly<{ error: string | null; problem?: StepRefusal }>> {
  try {
    const response = await fetchImpl('/api/deposit?op=quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input), signal, cache: 'no-store' });
    const body = (await response.json().catch(() => null)) as (PageQuote & { error?: unknown; problem?: unknown }) | null;
    const problem = body?.problem;
    if (!response.ok || !body || typeof body.error === 'string') return { error: typeof body?.error === 'string' ? body.error : null, ...(isRefusal(problem) ? { problem } : {}) };
    return body;
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === 'AbortError') throw error;
    return { error: null };
  }
}

/** A Solana wallet's SOL in lamports and the most it may send now — or null when the server could not read it. */
export type WalletRoom = Readonly<{ balance: bigint; max: bigint }>;

export async function fetchRoom(from: string, signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<WalletRoom | null> {
  try {
    const response = await fetchImpl('/api/deposit?op=look', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from }), signal, cache: 'no-store' });
    const limits = response.ok ? ((await response.json().catch(() => null)) as { limits?: { balance?: unknown; max?: unknown } } | null)?.limits : null;
    const lamports = (value: unknown) => (typeof value === 'string' && /^\d{1,20}$/.test(value) ? BigInt(value) : null);
    const balance = lamports(limits?.balance);
    const max = lamports(limits?.max);
    return balance === null || max === null ? null : { balance, max };
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === 'AbortError') throw error;
    return null;
  }
}

/** Why a step in the wallet did not go: a key of the `wallet` words (`route.steps.*`), said in the page's language. */
export type StepProblem = 'approvalFailed' | 'approvalSlow' | 'noSolanaWallet' | 'noTransaction' | 'noWallet' | 'notOurChain' | 'wrongChain' | 'notYours' | 'notSent' | 'notSigned' | 'permitRefused' | 'solanaGone' | 'solanaNotSent';

/** An error that carries its `step` key (and the chain's name, for `wrongChain`); its message is for logs. */
export function stepError(step: StepProblem, chain?: string): Error & { step: StepProblem; chain?: string } {
  return Object.assign(new Error(`deposit step: ${step}`), { step, ...(chain ? { chain } : {}) });
}

/** EIP-712 data for `eth_signTypedData_v4`: the domain's own type added as the standard orders it, from the fields it has. */
export function typedDataJson(typed: TypedData): string {
  const order: readonly (readonly [string, string])[] = [
    ['name', 'string'],
    ['version', 'string'],
    ['chainId', 'uint256'],
    ['verifyingContract', 'address'],
    ['salt', 'bytes32'],
  ];
  const domainType = order.filter(([name]) => typed.domain[name] !== undefined).map(([name, type]) => ({ name, type }));
  const types = { EIP712Domain: domainType, ...Object.fromEntries(Object.entries(typed.types).filter(([name]) => name !== 'EIP712Domain')) };
  return JSON.stringify({ domain: typed.domain, types, primaryType: typed.primaryType, message: typed.message });
}

export type Progress = Readonly<{ at: number; of: number }>;

/** How many times the person's wallet is asked: one per step. */
export const signaturesOf = (quote: PageQuote) => quote.steps.length;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function mined(provider: Eip1193, hash: string, timeoutMs = 180_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const receipt = await receiptOf(provider, hash);
    if (receipt === 'ok') return;
    if (receipt === 'failed') throw stepError('approvalFailed');
    await wait(2_500);
  }
  throw stepError('approvalSlow');
}

const base64Bytes = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export type Wallets = Readonly<{ evm: Eip1193 | null; owner: string; solana: Readonly<{ wallet: SolanaWallet; address: string }> | null }>;

/**
 * Carry out the quote's steps in order, each in the person's wallet. Returns the first transaction's hash or signature
 * (the deposit's, for the explorer) — or throws the wallet's refusal; nothing already signed is sent again.
 */
export async function runSteps(quote: PageQuote, wallets: Wallets, onStep: (progress: Progress) => void): Promise<string | null> {
  let deposit: string | null = null;
  for (const [index, step] of quote.steps.entries()) {
    onStep({ at: index + 1, of: quote.steps.length });
    if (step.kind === 'solana-tx') {
      if (!wallets.solana) throw stepError('noSolanaWallet');
      if (!step.transaction) throw stepError('noTransaction');
      deposit ??= await signAndSendSolana(wallets.solana.wallet, wallets.solana.address, base64Bytes(step.transaction), step.minContextSlot);
      continue;
    }
    const provider = wallets.evm;
    if (!provider) throw stepError('noWallet');
    const chainId = step.kind === 'evm-tx' ? step.tx.chainId : Number(step.typed.domain.chainId);
    const chain = chainOf(chainId);
    if (!chain || chain.vm !== 'evm') throw stepError('notOurChain');
    if ((await walletChain(provider)) !== chainId) await switchChain(provider, chain);
    if ((await walletChain(provider)) !== chainId) throw stepError('wrongChain', chain.name);
    if (step.kind === 'evm-tx') {
      if (step.tx.from.toLowerCase() !== wallets.owner.toLowerCase()) throw stepError('notYours');
      /* The chain named too: a wallet moved to another chain while it asks refuses rather than sends there. */
      const hash = await provider.request({ method: 'eth_sendTransaction', params: [{ from: step.tx.from, to: step.tx.to, data: step.tx.data, value: step.tx.value, chainId: `0x${chainId.toString(16)}` }] });
      if (typeof hash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(hash)) throw stepError('notSent');
      if (step.id === 'approve' || step.id === 'approval') await mined(provider, hash);
      else deposit ??= hash;
    } else {
      const signature = await provider.request({ method: 'eth_signTypedData_v4', params: [wallets.owner, typedDataJson(step.typed)] });
      if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) throw stepError('notSigned');
      const response = await fetch('/api/deposit?op=permit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ signature, post: step.post }), cache: 'no-store' });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
        throw typeof body?.error === 'string' ? new Error(body.error) : stepError('permitRefused');
      }
    }
  }
  return deposit;
}

/** Where Relay's order is now, through this site's server; null when it did not answer. */
export async function readStatus(requestId: string): Promise<RouteStatus | null> {
  try {
    const response = await fetch(`/api/deposit?op=status&id=${requestId}`, { cache: 'no-store' });
    return response.ok ? ((await response.json()) as RouteStatus) : null;
  } catch {
    return null;
  }
}

/** An order that will not move again. */
export const settled = (status: RouteStatus['status']) => status === 'success' || status === 'failure' || status === 'refund';

/** Where the order is: a key of the `wallet` words (`route.status.*`), said in the page's language. */
export function statusKey(status: RouteStatus['status']): 'waiting' | 'filling' | 'arriving' | 'arrived' | 'refunded' | 'failed' | 'other' {
  switch (status) {
    case 'waiting':
      return 'waiting';
    case 'depositing':
    case 'pending':
      return 'filling';
    case 'submitted':
      return 'arriving';
    case 'success':
      return 'arrived';
    case 'refund':
      return 'refunded';
    case 'failure':
      return 'failed';
    default:
      return 'other';
  }
}
