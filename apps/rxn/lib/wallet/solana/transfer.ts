/**
 * SOL into the account in one signature: a plain System Program transfer from the person's Solana wallet to
 * the account's own Unit address (`lib/deposit/unit.ts`) — Unit turns it into SOL on Hyperliquid. The server
 * compiles the transaction (`app/api/seeker/transfer/route.ts`): it reads a recent blockhash and asks Unit for the
 * account's address itself, checked against Unit's guardians, so the transfer can go nowhere else; the page checks the
 * bytes again before the wallet sees them; the wallet shows the amount and the address and signs.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { base58Decode, isSolanaAddress, type SolanaInstruction } from '../../deposit/solana-tx.ts';
import type { Network } from '../../network.ts';
import type { Signer } from './standard.ts';

export const SYSTEM_PROGRAM = '11111111111111111111111111111111';
/** Solana's network for each of RXN's: Unit's testnet takes SOL on devnet. */
export const SOLANA_CHAIN_OF: Readonly<Record<Network, string>> = { mainnet: 'solana:mainnet', testnet: 'solana:devnet' };
/** The most one transfer here may move, in lamports (10 000 SOL): above it, a typo. */
export const MAX_LAMPORTS = 10_000n * 1_000_000_000n;

/** An amount of SOL as typed («1.5», «0,25») in lamports — nine decimals at most, above zero — or null. */
export function lamportsOf(text: string): bigint | null {
  const clean = text.trim().replace(',', '.');
  const match = /^(\d{1,9})(?:\.(\d{1,9}))?$/.exec(clean) ?? /^()\.(\d{1,9})$/.exec(clean);
  if (!match) return null;
  const lamports = BigInt(match[1] || '0') * 1_000_000_000n + BigInt((match[2] ?? '').padEnd(9, '0') || '0');
  return lamports > 0n && lamports <= MAX_LAMPORTS ? lamports : null;
}

const u64le = (n: bigint) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(8 * i)) & 0xffn));
const hex = (bytes: readonly number[]) => bytes.map((b) => b.toString(16).padStart(2, '0')).join('');

/** The System Program's transfer: instruction 2, then the lamports as a little-endian u64. */
export function transferInstruction(from: string, to: string, lamports: bigint): SolanaInstruction {
  if (!isSolanaAddress(from) || !isSolanaAddress(to)) throw new Error('Not a Solana address.');
  if (lamports <= 0n || lamports > MAX_LAMPORTS) throw new Error('Not an amount.');
  return {
    programId: SYSTEM_PROGRAM,
    keys: [
      { pubkey: from, isSigner: true, isWritable: true },
      { pubkey: to, isSigner: false, isWritable: true },
    ],
    data: hex([2, 0, 0, 0, ...u64le(lamports)]),
  };
}

/**
 * Whether the server's transaction is exactly the transfer the page asked for, byte for byte but the blockhash: one
 * signature slot; the person's address the only signer, the Unit address the page showed, the System Program; one
 * instruction — transfer, the amount typed — and no lookup table. Anything else and the wallet is never asked.
 */
export function isTransfer(tx: Uint8Array, input: Readonly<{ from: string; to: string; lamports: bigint }>): boolean {
  try {
    const from = [...base58Decode(input.from)];
    const to = [...base58Decode(input.to)];
    const system = new Array<number>(32).fill(0);
    if (from.length !== 32 || to.length !== 32 || tx.length !== 217) return false;
    const head = [1, ...new Array<number>(64).fill(0), 0x80, 1, 0, 1, 3, ...from, ...to, ...system];
    const tail = [1, 2, 2, 0, 1, 12, 2, 0, 0, 0, ...u64le(input.lamports), 0];
    return head.every((b, i) => tx[i] === b) && tail.every((b, i) => tx[head.length + 32 + i] === b);
  } catch {
    return false;
  }
}

/**
 * Sign and send through the wallet; the transaction's signature, as the wallet gives it back. `minContextSlot` is the
 * slot the transaction's blockhash was read at (`send.ts` `build`): the wallet's node must have seen at least that slot
 * before it simulates and sends — a node behind it would not know the blockhash and say the transfer fails (Mobile Wallet
 * Adapter passes it on as `min_context_slot`).
 */
export async function sendTransfer(signer: Signer, address: string, network: Network, transaction: Uint8Array, minContextSlot?: number): Promise<Uint8Array> {
  const account = signer.wallet.accounts.find((a) => a.address === address);
  if (!account) throw Object.assign(new Error('The wallet let this account go.'), { code: 'SOLANA_GONE' });
  const send = (signer.wallet.features['solana:signAndSendTransaction'] as { signAndSendTransaction?: (...inputs: unknown[]) => Promise<readonly { signature?: Uint8Array }[]> } | undefined)?.signAndSendTransaction;
  if (typeof send !== 'function') throw Object.assign(new Error('This wallet does not send transactions.'), { code: 'SOLANA_NO_SEND' });
  const options = typeof minContextSlot === 'number' && Number.isSafeInteger(minContextSlot) && minContextSlot > 0 ? { minContextSlot } : undefined;
  const [out] = await send({ account, chain: SOLANA_CHAIN_OF[network], transaction, ...(options ? { options } : {}) });
  if (!(out?.signature instanceof Uint8Array) || out.signature.length !== 64) throw Object.assign(new Error('The wallet did not send it.'), { code: 'SOLANA_NOT_SENT' });
  return out.signature;
}

/**
 * What the wallet's error says of the transfer, in the page's words. Four answers prove nothing went: the person said no
 * (Mobile Wallet Adapter's «not signed», −3; 4001; the wallet's window dismissed before the session began); the wallet
 * refused the bytes as they are (−2, «invalid payloads» — an expired blockhash reads so); the wallet cannot send from
 * here; it let the account go before it was asked. **Every other error proves nothing**: «not submitted» (−4) can follow
 * a node's timeout after the transaction was passed on, and a session that closes before the answer (the socket, the
 * relay) can close after the wallet signed and sent — so the page says it cannot tell, and does not invite a second
 * transfer at once. The package wraps the protocol's error as the `cause` of its own
 * (`@solana-mobile/wallet-standard-mobile`).
 */
export type WalletRefusal = 'declined' | 'stale' | 'noSend' | 'gone' | 'unsure';

export function walletRefusal(error: unknown): WalletRefusal {
  const e = error as { code?: unknown; cause?: { code?: unknown } | null } | null;
  if (e?.code === 'SOLANA_NO_SEND') return 'noSend';
  if (e?.code === 'SOLANA_GONE') return 'gone';
  const code = e?.cause?.code ?? e?.code;
  if (code === -3 || code === 4001 || code === 'ERROR_ASSOCIATION_CANCELLED') return 'declined';
  if (code === -2) return 'stale';
  return 'unsure';
}
