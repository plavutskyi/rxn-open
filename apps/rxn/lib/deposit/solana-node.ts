/**
 * Solana's node as RXN asks it, and what its answers say — shared by the SOL send window of an account opened with a
 * Solana wallet (`lib/wallet/solana/send.ts`) and Relay's route from Solana (`app/api/deposit/route.ts`): the nodes in
 * order and a JSON-RPC caller over them, a balance, a blockhash with its slot, a simulation's verdict in the page's
 * three words, the rent-exempt minimum, and what a wallet may send now — all but the fee, that minimum and room for a
 * priority fee the wallet may add before it signs.
 *
 * Pure but for the node's `fetch`, which tests give. Relative imports only: `node --test` imports this module directly.
 */

import { isSolanaAddress } from './solana-tx.ts';

/** Solana's fee for one signature, in lamports — a transaction with one signature that asks for no priority pays it. */
export const BASE_FEE = 5_000n;
/** The rent-exempt minimum of an account with no data on mainnet; the node's own figure is read and used when it answers. */
export const RENT_EMPTY = 890_880n;
/** Room for a priority fee a wallet may add before it signs (0.001 SOL): kept in the wallet, never sent. */
export const FEE_ROOM = 1_000_000n;

/** Lamports as SOL for a person: up to nine decimals, no trailing zeros, never rounded up. */
export function solText(lamports: bigint): string {
  const negative = lamports < 0n;
  const abs = negative ? -lamports : lamports;
  const whole = abs / 1_000_000_000n;
  const frac = (abs % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${frac ? `.${frac}` : ''}`;
}

/* ------------------------------------------------------------------ node -- */

/** A node's failure: `silent` — none answered (or not in its documented shape); `refused` — a node said no, with its code. */
export class NodeError extends Error {
  readonly kind: 'silent' | 'refused';
  readonly code: number | null;
  constructor(kind: 'silent' | 'refused', message: string, code: number | null = null) {
    super(message);
    this.kind = kind;
    this.code = code;
  }
}

/** A node behind the slot it is asked to have seen (JSON-RPC «Minimum context slot has not been reached»). */
export const BEHIND_SLOT = -32016;

export type Node = <T = unknown>(method: string, params: readonly unknown[]) => Promise<T>;

/** Solana's public node for each of RXN's networks (Unit's testnet takes SOL on devnet). */
export const PUBLIC_NODE = { mainnet: 'https://api.mainnet-beta.solana.com', testnet: 'https://api.devnet.solana.com' } as const;

/** The nodes to ask, in order: the deployment's own (an https address) when it names one, then the public one. */
export function nodesOf(network: 'mainnet' | 'testnet', own: string | undefined): readonly string[] {
  const named = own?.trim() ?? '';
  const ownOk = /^https:\/\/[^\s/?#]+(?:\/[^\s?#]*)?(?:\?[^\s#]*)?$/.test(named);
  return ownOk && named !== PUBLIC_NODE[network] ? [named, PUBLIC_NODE[network]] : [PUBLIC_NODE[network]];
}

/** A JSON-RPC caller over `urls`: each in turn; a busy one asked once more after `pauseMs`. */
export function nodeOf(urls: readonly string[], fetchImpl: typeof fetch = fetch, opts: Readonly<{ timeoutMs?: number; pauseMs?: number }> = {}): Node {
  const timeoutMs = opts.timeoutMs ?? 8_000;
  const pauseMs = opts.pauseMs ?? 400;
  return async <T,>(method: string, params: readonly unknown[]): Promise<T> => {
    let last = `${method}: no node answered`;
    for (const url of urls) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        let response: Response;
        try {
          response = await fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' });
        } catch {
          last = `${method}: a node did not answer`;
          break;
        }
        if (response.status === 429 && attempt === 0) {
          if (pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));
          continue;
        }
        const body = (await response.json().catch(() => null)) as { result?: unknown; error?: { message?: unknown; code?: unknown } } | null;
        if (!response.ok || !body) {
          last = `${method}: a node answered ${response.status}`;
          break;
        }
        if (body.error) throw new NodeError('refused', `${method}: ${typeof body.error.message === 'string' ? body.error.message : 'refused'}`, typeof body.error.code === 'number' ? body.error.code : null);
        if (!('result' in body)) {
          last = `${method}: not a JSON-RPC answer`;
          break;
        }
        return body.result as T;
      }
    }
    throw new NodeError('silent', last);
  };
}

/* ------------------------------------------------------- what the node says -- */

/**
 * Lamports as the node writes them: a JSON number. Above 2^53 (some 9 million SOL — a whale's or an exchange's wallet,
 * seen on mainnet) it arrives rounded; taken as it is, since what may go stops at `MAX_LAMPORTS` long before.
 */
const lamportsIn = (value: unknown): bigint | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? BigInt(Math.floor(value)) : null);

/** `getBalance`: the lamports, or null when not that answer. */
export function balanceOf(result: unknown): bigint | null {
  return lamportsIn((result as { value?: unknown } | null)?.value);
}

export type Blockhash = Readonly<{ blockhash: string; lastValidBlockHeight: number; slot: number }>;

/** `getLatestBlockhash`: the hash, its last valid height, and the slot it was read at — or null. */
export function blockhashOf(result: unknown): Blockhash | null {
  const r = result as { context?: { slot?: unknown }; value?: { blockhash?: unknown; lastValidBlockHeight?: unknown } } | null;
  const blockhash = r?.value?.blockhash;
  const last = r?.value?.lastValidBlockHeight;
  const slot = r?.context?.slot;
  if (!isSolanaAddress(blockhash) || typeof last !== 'number' || !Number.isSafeInteger(last) || typeof slot !== 'number' || !Number.isSafeInteger(slot)) return null;
  return { blockhash, lastValidBlockHeight: last, slot };
}

/** Why the node's simulation says the transfer would fail, in the page's three words. */
export type Failing = 'balance' | 'stale' | 'other';

/**
 * A simulation's error in the page's words: the wallet cannot pay (the fee, the amount, or it would be left under the
 * rent-exempt minimum — the System Program's `Custom(1)` is «not enough lamports»); the blockhash expired; anything else.
 */
export function failingOf(err: unknown): Failing {
  if (err === 'InsufficientFundsForFee' || err === 'AccountNotFound' || err === 'InsufficientFundsForRent') return 'balance';
  if (err === 'BlockhashNotFound') return 'stale';
  if (err && typeof err === 'object') {
    if ('InsufficientFundsForRent' in err) return 'balance';
    const ix = (err as { InstructionError?: unknown }).InstructionError;
    if (Array.isArray(ix) && ix[1] && typeof ix[1] === 'object' && (ix[1] as { Custom?: unknown }).Custom === 1) return 'balance';
  }
  return 'other';
}

/** `simulateTransaction`: null when it would succeed, else why not — or `undefined` when not that answer. */
export function simulationOf(result: unknown): Failing | null | undefined {
  const value = (result as { value?: { err?: unknown } } | null)?.value;
  if (!value || typeof value !== 'object' || !('err' in value)) return undefined;
  return value.err === null ? null : failingOf(value.err);
}

/** The node's rent-exempt minimum for an empty account — read once per server, the mainnet figure until it answers. */
let rentRead: Promise<bigint> | null = null;
export async function rentOf(node: Node): Promise<bigint> {
  rentRead ??= node('getMinimumBalanceForRentExemption', [0]).then(
    (r) => lamportsIn(r) ?? RENT_EMPTY,
    () => {
      rentRead = null;
      return RENT_EMPTY;
    },
  );
  return rentRead;
}

/* ------------------------------------------------------- what may go -- */

/** What a wallet holding `balance` may send now: all but the fee for one signature, `rent` and the room for a priority fee — 0 when it cannot pay those. */
export function roomOf(balance: bigint, rent: bigint = RENT_EMPTY): bigint {
  const room = balance - BASE_FEE - rent - FEE_ROOM;
  return room > 0n ? room : 0n;
}

/** A wallet's SOL now and the most it may send, in lamports. */
export async function readRoom(node: Node, from: string): Promise<Readonly<{ balance: bigint; max: bigint }>> {
  const [result, rent] = await Promise.all([node('getBalance', [from, { commitment: 'confirmed' }]), rentOf(node)]);
  const balance = balanceOf(result);
  if (balance === null) throw new NodeError('silent', 'getBalance: not the answer it documents');
  return { balance, max: roomOf(balance, rent) };
}
