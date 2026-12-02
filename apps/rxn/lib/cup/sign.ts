/**
 * The words a winning wallet signs to claim its prizes of the Community Cup — never a transaction, never an
 * approval, no gas. The prize goes in USDC on Hyperliquid to the winning wallet itself, so the claim names no other
 * address: it only says the wallet holder asks for the payout. EIP-4361, as the competitions' words
 * (`lib/competitions/sign.ts`): the server writes the message (the address in EIP-55), and on the signature writes it again
 * from the fields it is sent; a signature is good for ten minutes and is taken once.
 *
 * Joining a team is the competition's own signature (`lib/competitions/sign.ts` `join`): one signature joins the team and
 * its captain's link.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isCode } from '../partners/code.ts';

export type CupSigned = Readonly<{
  /** The cup's id. */
  cup: string;
  /** EIP-55, as the server wrote it. */
  address: string;
  host: string;
  nonce: string;
  issuedAt: string;
}>;

export const CUP_SIGNED_TTL_MS = 10 * 60_000;
const AHEAD_MS = 2 * 60_000;

/** The words the wallet shows: EIP-4361, line for line. */
export function claimMessageOf(s: CupSigned): string {
  return [
    `${s.host} wants you to sign in with your Ethereum account:`,
    s.address,
    '',
    `Claim the prizes of this address in the RXN Community Cup ${s.cup}. Send them in USDC on Hyperliquid to this same address. No transaction, no approval, no gas.`,
    '',
    `URI: https://${s.host}/cup`,
    'Version: 1',
    'Chain ID: 1',
    `Nonce: ${s.nonce}`,
    `Issued At: ${s.issuedAt}`,
  ].join('\n');
}

/** A claim's address from a request, or null. */
export function claimAskOf(body: unknown): Readonly<{ address: string }> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  return typeof b.address === 'string' && /^0x[0-9a-fA-F]{40}$/.test(b.address) ? { address: b.address } : null;
}

/** Whether a cup's id is one a claim may name. */
export const isCupId = (v: unknown): v is string => isCode(v);

/** Whether a message made at `issuedAt` is still good at `now`. */
export function claimFreshAt(issuedAt: string, now: number): boolean {
  const at = Date.parse(issuedAt);
  return Number.isFinite(at) && at <= now + AHEAD_MS && now - at <= CUP_SIGNED_TTL_MS;
}
