/**
 * SOL into the account in one signature, made safe to sign. The Solana dApp Store asks that «users are not
 * prompted to sign transactions that are expected to fail»: here is everything the server does for the page's «Send
 * from your wallet» before the wallet ever opens, with a Solana node it is given.
 *
 * - **look** — the wallet's balance and what may go: at least Unit's minimum for SOL (below it Unit does not process a
 *   transfer); at most the balance less the network's fee and a reserve that keeps the wallet's own account alive (the
 *   node's rent-exempt minimum for an empty account, and room for a priority fee a wallet may add before it signs).
 * - **build** — a fresh blockhash and the slot it was read at (the wallet gets it as `minContextSlot`), the amount
 *   checked again against the same limits, the transfer compiled (`transfer.ts`) and **simulated** on the node: a transfer
 *   the node says would fail never reaches the page, so the wallet is never asked to sign it.
 * - **check** — after the wallet sent it: confirmed, failed on chain, still on its way, or past its blockhash's last
 *   valid height — then nothing will take it any more, and nothing was taken.
 *
 * The node: the deployment's own (`RXN_SOLANA_RPC`) when it names one, then Solana's public one; a node that is busy
 * (429) is asked once more, one that does not answer is passed for the next. A node's own refusal is an answer.
 *
 * Pure but for the node's `fetch`, which tests give. Relative imports only: `node --test` imports this module directly.
 */

import { compileV0 } from '../../deposit/solana-tx.ts';
import { MAX_LAMPORTS, transferInstruction } from './transfer.ts';
import { BASE_FEE, BEHIND_SLOT, balanceOf, blockhashOf, FEE_ROOM, NodeError, RENT_EMPTY, rentOf, simulationOf, type Failing, type Node } from '../../deposit/solana-node.ts';

/* The node and its answers live with the shared deposit code; this window's callers and tests reach them here as before. */
export { BASE_FEE, BEHIND_SLOT, balanceOf, blockhashOf, failingOf, FEE_ROOM, NodeError, nodeOf, nodesOf, PUBLIC_NODE, RENT_EMPTY, simulationOf, solText } from '../../deposit/solana-node.ts';
export type { Blockhash, Failing, Node } from '../../deposit/solana-node.ts';

/** Unit's minimum for SOL (docs, «Supported Assets»; `lib/deposit/unit.ts` `UNIT_ASSETS`), in lamports. */
export const UNIT_SOL_MIN = 120_000_000n;

export type Limits = Readonly<{
  /** The wallet's SOL now, in lamports. */
  balance: bigint;
  /** The network's fee for this transfer. */
  fee: bigint;
  /** What stays in the wallet besides the fee: its account's rent-exempt minimum and the room for a priority fee. */
  reserve: bigint;
  /** The least that may go: Unit's minimum. */
  min: bigint;
  /** The most that may go — 0 when the wallet cannot pay even the fee and the reserve. */
  max: bigint;
}>;

/** What may go from a wallet holding `balance`: at least Unit's minimum, at most all but the fee and the reserve. */
export function limitsOf(input: Readonly<{ balance: bigint; fee?: bigint; rent?: bigint; min?: bigint }>): Limits {
  const fee = input.fee ?? BASE_FEE;
  const reserve = (input.rent ?? RENT_EMPTY) + FEE_ROOM;
  const room = input.balance - fee - reserve;
  const max = room <= 0n ? 0n : room > MAX_LAMPORTS ? MAX_LAMPORTS : room;
  return { balance: input.balance, fee, reserve, min: input.min ?? UNIT_SOL_MIN, max };
}

/** Why an amount may not go: under Unit's minimum, or more than the wallet can send. */
export type AmountProblem = 'minimum' | 'balance';

export function amountProblem(lamports: bigint, limits: Limits): AmountProblem | null {
  if (lamports < limits.min) return 'minimum';
  if (lamports > limits.max) return 'balance';
  return null;
}

/** The limits with their least raised to `least` lamports — the deposit's advice (engine `advisedDeposit`) — never lowered. */
export function atLeast(limits: Limits | null, least: bigint | null): Limits | null {
  return limits && least !== null && least > limits.min ? { ...limits, min: least } : limits;
}

/** The wallet holds too little for even Unit's minimum with the fee and the reserve: nothing may go yet. */
export const tooLittle = (limits: Limits): boolean => limits.max < limits.min;

/** Where a sent transfer is: confirmed, failed on chain, on its way, or past its blockhash's last valid height. */
export type Landing = 'pending' | 'confirmed' | 'failed' | 'expired';

/**
 * A transfer's landing from `getSignatureStatuses` and the block height now. The error is read before the
 * confirmation: a transfer that landed and failed still reports one (Solana Mobile's own guidance).
 */
export function landingOf(statuses: unknown, height: unknown, lastValidBlockHeight: number): Landing | null {
  const list = (statuses as { value?: unknown } | null)?.value;
  if (!Array.isArray(list) || typeof height !== 'number') return null;
  const status = list[0] as { err?: unknown; confirmationStatus?: unknown } | null | undefined;
  if (status && status.err) return 'failed';
  if (status && (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized')) return 'confirmed';
  return height > lastValidBlockHeight ? 'expired' : 'pending';
}

/* ---------------------------------------------------------------- steps -- */

const base64 = (bytes: Uint8Array): string => {
  let raw = '';
  for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw);
};

/** The wallet's limits now. */
export async function look(node: Node, from: string): Promise<Limits> {
  const [result, rent] = await Promise.all([node('getBalance', [from, { commitment: 'confirmed' }]), rentOf(node)]);
  const balance = balanceOf(result);
  if (balance === null) throw new NodeError('silent', 'getBalance: not the answer it documents');
  return limitsOf({ balance, rent });
}

export type Built =
  | Readonly<{ ok: true; transaction: Uint8Array; minContextSlot: number; lastValidBlockHeight: number; limits: Limits }>
  | Readonly<{ ok: false; problem: AmountProblem | Failing; limits: Limits }>;

/**
 * The transfer, ready for the wallet — or why the wallet is not asked: the amount against the wallet's limits, then the
 * node's own simulation of the very bytes the wallet would see (signatures not checked: none is there yet), on a node
 * that has seen the slot the blockhash was read at (`minContextSlot`).
 *
 * A node behind a balancer may be a slot behind the one that gave the blockhash: it says it does not know the blockhash
 * («stale») or that it has not reached the slot. Either way the whole step is made once more with a fresh blockhash
 * before the page hears «stale» — the wallet never saw anything yet.
 */
export async function build(node: Node, input: Readonly<{ from: string; to: string; lamports: bigint }>): Promise<Built> {
  for (let attempt = 0; ; attempt += 1) {
    const last = attempt >= 1;
    const [hashed, balanced, rent] = await Promise.all([node('getLatestBlockhash', [{ commitment: 'confirmed' }]), node('getBalance', [input.from, { commitment: 'confirmed' }]), rentOf(node)]);
    const recent = blockhashOf(hashed);
    const balance = balanceOf(balanced);
    if (!recent || balance === null) throw new NodeError('silent', 'getLatestBlockhash or getBalance: not the answer it documents');
    const limits = limitsOf({ balance, rent });
    const problem = amountProblem(input.lamports, limits);
    if (problem) return { ok: false, problem, limits };
    const transaction = compileV0({ payer: input.from, instructions: [transferInstruction(input.from, input.to, input.lamports)], lookupTables: [], recentBlockhash: recent.blockhash });
    let simulated: Failing | null | undefined;
    try {
      simulated = simulationOf(await node('simulateTransaction', [base64(transaction), { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: false, commitment: 'confirmed', minContextSlot: recent.slot }]));
    } catch (error) {
      if (!last && error instanceof NodeError && error.code === BEHIND_SLOT) continue;
      throw error;
    }
    if (simulated === undefined) throw new NodeError('silent', 'simulateTransaction: not the answer it documents');
    if (simulated === 'stale' && !last) continue;
    if (simulated !== null) return { ok: false, problem: simulated, limits };
    return { ok: true, transaction, minContextSlot: recent.slot, lastValidBlockHeight: recent.lastValidBlockHeight, limits };
  }
}

/**
 * A sent transfer's landing now. The node's recent statuses first (what a transfer seconds old is in); past the
 * blockhash's last valid height and not there, the ledger's history is asked before the page may say «nothing was
 * taken» — a transfer that landed long enough ago has left the recent statuses.
 */
export async function check(node: Node, signature: string, lastValidBlockHeight: number): Promise<Landing> {
  const [statuses, height] = await Promise.all([node('getSignatureStatuses', [[signature], { searchTransactionHistory: false }]), node('getBlockHeight', [{ commitment: 'confirmed' }])]);
  const landing = landingOf(statuses, height, lastValidBlockHeight);
  if (!landing) throw new NodeError('silent', 'getSignatureStatuses or getBlockHeight: not the answer it documents');
  if (landing !== 'expired') return landing;
  const history = landingOf(await node('getSignatureStatuses', [[signature], { searchTransactionHistory: true }]), height, lastValidBlockHeight);
  if (!history) throw new NodeError('silent', 'getSignatureStatuses: not the answer it documents');
  return history;
}

/** A transaction's signature as the wallet gives it back, base58 of 64 bytes: what `check` may be asked about. */
export const isSignature = (value: unknown): value is string => typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(value);
