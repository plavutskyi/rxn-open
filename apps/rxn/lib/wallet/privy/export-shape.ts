/**
 * The key's export, its plain parts: the bytes of the request the person's own signer signs, and what the
 * opened message must be before the page shows it as a key.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { canonicalJson } from '../../../engine/canonical-json.ts';

/** Privy's wallet API, the export of one wallet's key: asked by its owner alone. */
export const EXPORT_ROUTE = { path: '/api/v1/wallets/:wallet_id/export', method: 'POST' } as const;

/** What the export asks for: the key sealed (HPKE) to a key the page made for this one answer. */
export const exportBody = (recipient: string) => ({ encryption_type: 'HPKE', recipient_public_key: recipient }) as const;

/**
 * The request as the person's signer signs it — Privy's authorization signature is over the request's own canonical
 * JSON (RFC 8785): its address, its method, the app, when it stops being valid, and its body. A request changed on its
 * way is not the one that was signed.
 */
export function exportPayload({ url, appId, expiry, recipient }: Readonly<{ url: string; appId: string; expiry: string; recipient: string }>): string {
  return canonicalJson({ version: 1, url, method: EXPORT_ROUTE.method, headers: { 'privy-app-id': appId, 'privy-request-expiry': expiry }, body: exportBody(recipient) });
}

/** The opened message as a wallet's key — 32 bytes of hex, written with `0x` — or null: anything else is never shown as one. */
export function keyOf(opened: Uint8Array): string | null {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(opened).trim().toLowerCase();
  } catch {
    return null;
  }
  const hex = text.startsWith('0x') ? text.slice(2) : text;
  if (!/^[0-9a-f]{64}$/.test(hex) || /^0+$/.test(hex)) return null;
  return `0x${hex}`;
}

/** How fresh a Google sign-in must be for the key to be shown: made on this page, a few minutes ago. */
export const PROVEN_FRESH_MS = 5 * 60_000;

/**
 * Whether an account opened with Google proved it is the person now: it signed in on this page (`provenAt`) a few
 * minutes ago at most. A session found again from an earlier visit proves nothing — its window may be someone else's.
 */
export const provenFresh = (provenAt: number | null, now: number): boolean => provenAt !== null && now - provenAt >= 0 && now - provenAt <= PROVEN_FRESH_MS;

/** How long the note «bring the key's window back» waits for Google's sign-in to return. */
export const KEY_AGAIN_MS = 10 * 60_000;

/** The note kept while Google's sign-in is under way, as written: this wallet, and when it was asked. */
export const keyAgainNote = (address: string, at: number): string => JSON.stringify({ address: address.toLowerCase(), at });

/** Whether the note says the key of this very wallet was asked a moment ago: anything else — another wallet, old, broken — is not. */
export function keyAgainOf(note: string | null, address: string, now: number): boolean {
  if (note === null) return false;
  try {
    const read = JSON.parse(note) as { address?: unknown; at?: unknown } | null;
    if (!read || typeof read.address !== 'string' || typeof read.at !== 'number' || !Number.isFinite(read.at)) return false;
    return read.address === address.toLowerCase() && now - read.at >= 0 && now - read.at <= KEY_AGAIN_MS;
  } catch {
    return false;
  }
}
