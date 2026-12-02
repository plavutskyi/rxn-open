/**
 * rxn.gg/bridge in the browser: ask this site's server (`app/api/bridge/route.ts`, which checks Relay's answer),
 * carry out the checked steps in the person's own wallet, follow the order. The page sends nothing to Relay itself; the
 * only other place it talks to is Hyperliquid's own API, for a send from the person's Hyperliquid account.
 *
 * Every step is held once more here before the wallet sees it — from the person's address, on the chain asked; the
 * wallet's chain is read again right before each EVM step. An approval is waited for until mined before the transfer
 * that needs it. From HyperCore the wallet signs on the chain Relay's nonce mapping names (Ethereum): wallets sign typed
 * data only for the chain they are on, so the wallet is moved there first.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { recoverTypedDataAddress, type Hex } from 'viem';
import { SEND_ASSET_FIELDS, SEND_ASSET_TYPE } from '../../engine/dex-money.ts';
import { walletSignature, joinSignature } from '../../engine/signing.ts';
import { receiptOf } from '../deposit/bridge.ts';
import { switchChain, walletChain } from '../deposit/evm.ts';
import { typedDataJson } from '../deposit/route.ts';
import { signAndSendSolana, type SolanaWallet } from '../deposit/solana-wallet.ts';
import { actionTypedData, actionTypedDataJson } from '../trading/transfer.ts';
import { postExchange } from '../trading/venue.ts';
import type { Eip1193 } from '../wallet/providers.ts';
import type { BridgeChain, Token } from './chains.ts';
import type { BridgeQuote, BridgeStatus, BridgeStep, SendAsset } from './check.ts';
import type { HistoryItem } from './history.ts';
import { noteRelayOrder, unitsText } from './relay-order.ts';

export type PageStep = Exclude<BridgeStep, { kind: 'solana' }> | Readonly<{ kind: 'solana-tx'; id: string; transaction: string | null }>;
export type PageQuote = Omit<BridgeQuote, 'steps'> & Readonly<{ steps: readonly PageStep[] }>;

export type QuoteInput = Readonly<{ fromChain: number; fromCurrency: string; toChain: number; toCurrency: string; amount: string; sender: string; recipient: string; slippageBps?: number | null; compile?: boolean }>;

/**
 * Why there is no quote, as a word of the page (`bridge.errors.*`); `error` — the server's or Relay's own few words;
 * `values` — the figures the page's word says, where it says any (`ERROR_VALUES`).
 */
export type QuoteError = Readonly<{ error: string | null; code: 'ask' | 'busy' | 'relayDown' | 'chainDown' | 'noRoute' | 'impact' | 'slippage' | 'unreadable' | 'elysiumCost' | 'elysiumUnpriced'; values?: Readonly<Record<string, string>> }>;
const CODES = new Set<QuoteError['code']>(['ask', 'busy', 'relayDown', 'chainDown', 'noRoute', 'impact', 'slippage', 'unreadable', 'elysiumCost', 'elysiumUnpriced']);

/**
 * The figures a refusal's word needs (`bridge.errors` in each language's `i18n/messages`), by its code: a route of
 * Elysium refused for its price says the cost, RXN's limit and the days of Elysium's own bridge
 * (`lib/bridge/elysium.ts` `costRefusal`).
 */
export const ERROR_VALUES: Readonly<Partial<Record<QuoteError['code'], readonly string[]>>> = { elysiumCost: ['pct', 'usd', 'limit', 'days'], elysiumUnpriced: ['days'] };

/**
 * The server's refusal as the page says it. A code the page has no word for is «Relay did not answer» (or «busy» at
 * 429). A word that needs figures is said only with every one of them, each a short plain string: without them the
 * page says the route could not be checked and keeps the server's own words behind «details» — never a sentence with
 * a hole in it.
 */
export function quoteErrorOf(status: number, body: unknown): QuoteError {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? (body as { error?: unknown; code?: unknown; values?: unknown }) : null;
  const error = typeof b?.error === 'string' ? b.error : null;
  const code = CODES.has(b?.code as QuoteError['code']) ? (b!.code as QuoteError['code']) : status === 429 ? 'busy' : 'relayDown';
  const needed = ERROR_VALUES[code];
  if (!needed) return { error, code };
  const given = b?.values && typeof b.values === 'object' && !Array.isArray(b.values) ? (b.values as Record<string, unknown>) : {};
  const values: Record<string, string> = {};
  for (const name of needed) {
    const v = given[name];
    if (typeof v !== 'string' || !/^[$\d][\d.,]{0,15}$/.test(v)) return { error, code: 'unreadable' };
    values[name] = v;
  }
  /* The page's word says all of it in the person's language: the server's same words in English are not repeated behind «details». */
  return { error: null, code, values };
}

const API = '/api/bridge';

async function get<T>(query: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch(`${API}?${query}`, { signal, cache: 'no-store' });
    return response.ok ? ((await response.json()) as T) : null;
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === 'AbortError') throw error;
    return null;
  }
}

export const fetchChains = (signal?: AbortSignal) => get<{ chains: readonly BridgeChain[] }>('op=chains', signal).then((b) => b?.chains ?? null);
export const fetchTokens = (chainId: number | 'all', q: string, signal?: AbortSignal) => get<{ tokens: readonly Token[] }>(`op=tokens&chain=${chainId}&q=${encodeURIComponent(q)}`, signal).then((b) => b?.tokens ?? null);
export const fetchHistory = (user: string, signal?: AbortSignal) => get<{ items: readonly HistoryItem[] }>(`op=history&user=${encodeURIComponent(user)}`, signal).then((b) => b?.items ?? null);
export const fetchStatus = (requestId: string) => get<BridgeStatus>(`op=status&id=${requestId}`);
export function fetchBalances(chainId: number, owner: string, tokens: readonly Pick<Token, 'address' | 'decimals'>[], signal?: AbortSignal) {
  const t = tokens.slice(0, 40).map((tok) => `${tok.address}~${tok.decimals}`).join(',');
  return get<{ balances: Readonly<Record<string, string>> }>(`op=balances&chain=${chainId}&owner=${encodeURIComponent(owner)}&t=${encodeURIComponent(t)}`, signal).then((b) => b?.balances ?? null);
}

/** A picture of Relay's lists, through this site (the page's policy shows pictures of this site alone). */
export const logoUrl = (src: string | null): string | null => (src ? `${API}?op=logo&u=${encodeURIComponent(src)}` : null);

/** The server's checked quote, or why there is none: the server's few words, or null — «no route now» in the page's words. */
export async function fetchQuote(input: QuoteInput, signal?: AbortSignal): Promise<PageQuote | QuoteError> {
  try {
    const response = await fetch(`${API}?op=quote`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input), signal, cache: 'no-store' });
    const body = (await response.json().catch(() => null)) as (PageQuote & { error?: unknown; code?: unknown }) | null;
    if (!response.ok || !body || typeof body.error === 'string') return quoteErrorOf(response.status, body);
    return body;
  } catch (error) {
    if ((error as { name?: unknown } | null)?.name === 'AbortError') throw error;
    return { error: null, code: 'relayDown' };
  }
}

/**
 * Which of the account's USDC a withdrawal goes out of: a unified account's spot, its one balance; a standard account's
 * perps — or its spot, when the money is there and the perps hold none (a sale for USDC lands on spot). Balances in base
 * units as read; null — not read yet, and then the perps, as before.
 */
export function withdrawUsdc(input: Readonly<{ unified: boolean; perps: bigint | null; spot: bigint | null }>): 'perps' | 'spot' {
  if (input.unified) return 'spot';
  return input.perps === 0n && input.spot !== null && input.spot > 0n ? 'spot' : 'perps';
}

/* ------------------------------------------------------------- amounts -- */

/** A typed amount in base units, or null when it is not a plain positive amount within the token's decimals. */
export function unitsOf(text: string, decimals: number): bigint | null {
  const m = text.trim().replace(',', '.').match(/^(0|[1-9]\d{0,20})(?:\.(\d*))?$/);
  if (!m || (m[2]?.length ?? 0) > decimals) return null;
  const units = BigInt(m[1]!) * 10n ** BigInt(decimals) + BigInt((m[2] ?? '').padEnd(decimals, '0') || '0');
  return units > 0n ? units : null;
}

/** Base units as a decimal, at most `places` after the point, trailing zeros dropped. */
export function formatUnits(units: string | bigint, decimals: number, places = 6): string {
  const n = typeof units === 'bigint' ? units : BigInt(units);
  const whole = n / 10n ** BigInt(decimals);
  const frac = (n % 10n ** BigInt(decimals)).toString().padStart(decimals, '0').slice(0, Math.min(places, decimals)).replace(/0+$/, '');
  const head = whole.toLocaleString('en-US');
  return frac ? `${head}.${frac}` : head;
}

/** Whether a typed amount has more places after the point than the token has (`1.0000001` for USDC). */
export function overPrecise(text: string, decimals: number): boolean {
  const m = text.trim().replace(',', '.').match(/^\d+\.(\d+)$/);
  return !!m && m[1]!.length > decimals;
}

/** A typed amount cut to the token's places: a new token never inherits the old one's 18. Rounded down, never up. */
export function trimAmount(text: string, decimals: number): string {
  const m = text.trim().replace(',', '.').match(/^(\d*)\.(\d*)$/);
  if (!m) return text;
  const frac = m[2]!.slice(0, decimals).replace(/0+$/, '');
  return decimals === 0 || !frac ? m[1]! || '0' : `${m[1] || '0'}.${frac}`;
}

/**
 * «Max» as a person reads it, rounded down so it never asks for more than there is: 2 places from a thousand, 6 from
 * one, below one six figures from the first that is not zero — never the token's 18.
 */
export function maxText(units: bigint, decimals: number): string {
  const whole = units / 10n ** BigInt(decimals);
  const frac = (units % 10n ** BigInt(decimals)).toString().padStart(decimals, '0');
  const lead = frac.search(/[1-9]/);
  const places = whole >= 1000n ? 2 : whole >= 1n ? 6 : lead < 0 ? 0 : lead + 6;
  return formatUnits(units, decimals, Math.min(places, decimals)).replace(/,/g, '');
}

/* --------------------------------------------------------------- steps -- */

export type StepProblem = 'approvalFailed' | 'approvalSlow' | 'noSolanaWallet' | 'noTransaction' | 'noWallet' | 'wrongChain' | 'notYours' | 'notSent' | 'notSigned' | 'refused' | 'solanaGone' | 'solanaNotSent' | 'hlRefused';

export function stepError(step: StepProblem, chain?: string): Error & { step: StepProblem; chain?: string } {
  return Object.assign(new Error(`bridge step: ${step}`), { step, ...(chain ? { chain } : {}) });
}

export type StepState = 'waiting' | 'active' | 'done' | 'failed';

export type Wallets = Readonly<{ evm: Eip1193 | null; owner: string | null; solana: Readonly<{ wallet: SolanaWallet; address: string }> | null }>;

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

const SEND_ASSET = { primaryType: SEND_ASSET_TYPE, fields: SEND_ASSET_FIELDS };

/** Hyperliquid's own typed data for `sendAsset`: the domain on the chain the wallet signs on. */
export const sendAssetTypedData = (action: SendAsset, signatureChainId: number) => actionTypedData(SEND_ASSET, action, signatureChainId);

/** The same as `eth_signTypedData_v4` takes it. */
export const sendAssetJson = (action: SendAsset, signatureChainId: number): string => actionTypedDataJson(SEND_ASSET, action, signatureChainId);

/** Whether `chainId` is the wallet's now, moving it there first when it is not. */
async function onChain(provider: Eip1193, chain: Pick<BridgeChain, 'id' | 'name'> & { rpc?: string; explorer?: string | null; native?: { symbol: string } }): Promise<void> {
  if ((await walletChain(provider)) !== chain.id) await switchChain(provider, { chainId: chain.id, name: chain.name, native: chain.native?.symbol ?? 'ETH', rpc: chain.rpc ?? '', explorer: chain.explorer ?? '' });
  if ((await walletChain(provider)) !== chain.id) throw stepError('wrongChain', chain.name);
}

/**
 * Carry out the quote's steps in order, each in the person's wallet. `onStep` hears each step's state. Returns the hash
 * or signature of the transfer (for the explorer) — or throws; nothing already signed is sent again.
 */
export async function runSteps(quote: PageQuote, from: BridgeChain, wallets: Wallets, onStep: (index: number, state: StepState) => void): Promise<string | null> {
  let sent: string | null = null;
  for (const [index, step] of quote.steps.entries()) {
    onStep(index, 'active');
    try {
      if (step.kind === 'solana-tx') {
        if (!wallets.solana) throw stepError('noSolanaWallet');
        if (!step.transaction) throw stepError('noTransaction');
        sent ??= await signAndSendSolana(wallets.solana.wallet, wallets.solana.address, base64Bytes(step.transaction));
      } else {
        const provider = wallets.evm;
        const owner = wallets.owner?.toLowerCase() ?? null;
        if (!provider || !owner) throw stepError('noWallet');
        if (step.kind === 'evm-tx') {
          if (step.tx.from.toLowerCase() !== owner || step.tx.chainId !== from.id) throw stepError('notYours');
          await onChain(provider, from);
          const hash = await provider.request({ method: 'eth_sendTransaction', params: [{ from: step.tx.from, to: step.tx.to, data: step.tx.data, value: step.tx.value, chainId: `0x${step.tx.chainId.toString(16)}` }] });
          if (typeof hash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(hash)) throw stepError('notSent');
          if (step.role === 'approve') await mined(provider, hash);
          else sent ??= hash;
        } else if (step.kind === 'hl-authorize') {
          if (String(step.typed.message.wallet).toLowerCase() !== owner) throw stepError('notYours');
          /* Said to a wallet with no window of its own: whom this withdrawal pays, and that its send follows. */
          noteRelayOrder({ nonce: Number(step.typed.message.nonce), recipient: quote.recipient, amount: quote.from ? (unitsText(quote.from.units, quote.from.decimals, quote.from.symbol) ?? quote.from.symbol) : '' });
          const chainId = Number(step.typed.domain.chainId);
          await onChain(provider, { id: chainId, name: chainId === 1 ? 'Ethereum' : `Chain ${chainId}`, rpc: 'https://ethereum-rpc.publicnode.com', explorer: 'https://etherscan.io' });
          const signature = await provider.request({ method: 'eth_signTypedData_v4', params: [owner, typedDataJson(step.typed)] });
          if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) throw stepError('notSigned');
          const response = await fetch(`${API}?op=authorize`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ signature, post: step.post }), cache: 'no-store' });
          if (!response.ok) {
            const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
            throw typeof body?.error === 'string' ? new Error(body.error) : stepError('refused');
          }
        } else {
          /* Hyperliquid's own send, signed on the chain the wallet is on now (Relay's mapping moved it there). */
          const chainId = await walletChain(provider);
          if (!chainId) throw stepError('noWallet');
          const signature = await provider.request({ method: 'eth_signTypedData_v4', params: [owner, sendAssetJson(step.action, chainId)] });
          if (typeof signature !== 'string') throw stepError('notSigned');
          const split = walletSignature(signature);
          const signer = await recoverTypedDataAddress({ ...sendAssetTypedData(step.action, chainId), signature: joinSignature(split) } as Parameters<typeof recoverTypedDataAddress>[0]);
          if (signer.toLowerCase() !== owner) throw stepError('notYours');
          const answer = (await postExchange({ action: { type: 'sendAsset', signatureChainId: `0x${chainId.toString(16)}` as Hex, ...step.action }, nonce: step.action.nonce, signature: split })) as { status?: unknown; response?: unknown };
          if (answer?.status !== 'ok') throw typeof answer?.response === 'string' ? new Error(answer.response.slice(0, 160)) : stepError('hlRefused');
          sent ??= `hl:${step.action.nonce}`;
        }
      }
      onStep(index, 'done');
    } catch (error) {
      onStep(index, 'failed');
      noteRelayOrder(null);
      throw error;
    }
  }
  noteRelayOrder(null);
  return sent;
}

/** An order that will not move again. */
export const settled = (status: BridgeStatus['status']) => status === 'success' || status === 'failure' || status === 'refund' || status === 'refunded';

/** Where the order is, as a key of the `bridge` words (`status.*`). */
export function statusKey(status: BridgeStatus['status']): 'waiting' | 'filling' | 'arriving' | 'arrived' | 'delayed' | 'refunded' | 'failed' | 'other' {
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
    case 'delayed':
      return 'delayed';
    case 'refund':
    case 'refunded':
      return 'refunded';
    case 'failure':
      return 'failed';
    default:
      return 'other';
  }
}
