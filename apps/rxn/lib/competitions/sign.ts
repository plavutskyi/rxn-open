/**
 * The words a wallet signs for a community's competition — never a transaction, never an approval, no gas:
 *
 * - **join** — «put this address on the table of rxn.gg/c/<code>»: the trader is told before signing what the table shows
 *   (the address shortened, volume on RXN, PnL after fees, drawdown — from Hyperliquid's public data). With a partner's code
 *   the same words say the partner's own (`lib/partners/sign.ts` `join`): one signature joins both, and the partner sees
 *   what the partner's join says.
 * - **leave** — «take this address off it»: a wallet's address is the person's own, so leaving is as
 *   easy as joining. Once the competition has started it is for good: leaving and joining again would wipe a bad start.
 *
 * EIP-4361, as the partners' words: the server writes the message (the address in EIP-55), and on the signature writes it
 * again from the fields it is sent, checking the signature against those words; a signature is good for ten minutes and is
 * taken once (`http.ts` keeps its nonce).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isCode } from '../partners/code.ts';

export type CompetitionKind = 'join' | 'leave';

export type CompetitionSigned = Readonly<{
  kind: CompetitionKind;
  /** The competition's word. */
  code: string;
  /** The partner's word the join carries, or null (and always null for a leave). */
  partner: string | null;
  /** EIP-55, as the server wrote it. */
  address: string;
  host: string;
  nonce: string;
  issuedAt: string;
}>;

export const COMPETITION_SIGNED_TTL_MS = 10 * 60_000;
const AHEAD_MS = 2 * 60_000;

function statement(s: CompetitionSigned): string {
  if (s.kind === 'leave') return `Take my address off the RXN community competition rxn.gg/c/${s.code}. Once it has started, this address cannot join it again. No transaction, no approval, no gas.`;
  const join = `Put my address on the table of the RXN community competition rxn.gg/c/${s.code}. Anyone sees it shortened, with my volume on RXN, PnL after fees and drawdown, from Hyperliquid's public data.`;
  const partner = s.partner ? ` I joined RXN by the partner link rxn.gg/r/${s.partner}. The partner sees my address shortened, the days I joined and traded, and my volume and fees on RXN.` : '';
  return `${join}${partner} No transaction, no approval, no gas.`;
}

/** The words the wallet shows: EIP-4361, line for line. */
export function competitionMessageOf(s: CompetitionSigned): string {
  return [
    `${s.host} wants you to sign in with your Ethereum account:`,
    s.address,
    '',
    statement(s),
    '',
    `URI: https://${s.host}/c/${s.code}`,
    'Version: 1',
    'Chain ID: 1',
    `Nonce: ${s.nonce}`,
    `Issued At: ${s.issuedAt}`,
  ].join('\n');
}

/** The kind, competition and address of a request, or null. */
export function competitionAskOf(body: unknown): Readonly<{ kind: CompetitionKind; code: string; address: string }> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (b.kind !== 'join' && b.kind !== 'leave') return null;
  if (typeof b.address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(b.address)) return null;
  return isCode(b.code) ? { kind: b.kind, code: b.code, address: b.address } : null;
}

/** The nonce and time a page sent back with its signature; null when either is not what the server writes. */
export function signedPartsOf(body: unknown): Readonly<{ nonce: string; issuedAt: string }> | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.nonce !== 'string' || !/^[0-9a-f]{16}$/.test(b.nonce)) return null;
  if (typeof b.issuedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(b.issuedAt) || !Number.isFinite(Date.parse(b.issuedAt))) return null;
  return { nonce: b.nonce, issuedAt: b.issuedAt };
}

/** Whether a message made at `issuedAt` is still good at `now`. */
export function competitionFreshAt(issuedAt: string, now: number): boolean {
  const at = Date.parse(issuedAt);
  return Number.isFinite(at) && at <= now + AHEAD_MS && now - at <= COMPETITION_SIGNED_TTL_MS;
}
