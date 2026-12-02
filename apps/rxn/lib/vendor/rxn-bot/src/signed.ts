/**
 * «Connect Telegram» with the wallet's signature: a chat that will take commands touching
 * the person's bots (`/stopall`) is bound by words the address's own wallet signed, not by a code alone — a code proves
 * only who opened the link, a signature proves whose address it is. The address's owner may take that back from rxn.gg
 * the same way: the words of a revoke, signed.
 *
 * The words are EIP-4361 (Sign-In with Ethereum), line for line, as the rest of rxn.gg signs (the admin's sign-in,
 * `lib/agents/sign.ts`): the domain and the URI of the site the bot serves (`config.siteUrl` — `rxn.gg`), Chain ID 1, the
 * server's nonce, `Issued At`, `Expiration Time` and a line a person reads. A wallet that reads EIP-4361 warns when the
 * page asking is not the domain in the words, so words a phishing page shows for rxn.gg come with the wallet's warning,
 * and words written for any other domain bind nothing here.
 *
 * The bot writes the words (`prepare`) and keeps them under their nonce for ten minutes, for that address; the signature
 * comes back with the nonce, the bot takes the words back once (`GETDEL`) and asks its host who signed them
 * (`BotDeps.signer` — the bot holds no key and does no cryptography of its own; the address's EIP-55 spelling is the
 * host's too, `BotDeps.checksum`). Words the bot did not write, another address's nonce, a nonce used once, words past
 * their time or for another site — all refused.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Address } from './address.ts';

/** Words to sign are good this long after the bot wrote them. */
export const SIGNED_TTL_MS = 10 * 60_000;

/** What the words do: link a chat, or revoke every chat linked with a signature. */
export type SignedKind = 'link' | 'unlink';

/** The words the bot wrote, as it keeps them under their nonce until they are signed or expire. */
export type SignedAsk = Readonly<{
  kind: SignedKind;
  /** Lowercase, as the bot keeps addresses. */
  address: Address;
  /** EIP-55, as the words name it. */
  spelled: string;
  /** The site's host, `rxn.gg`. */
  domain: string;
  /** The page the words are signed on, `https://rxn.gg/portfolio`. */
  uri: string;
  nonce: string;
  /** ISO 8601, milliseconds, UTC. */
  issuedAt: string;
  expiresAt: string;
}>;

/** What the page sends back: the nonce of the words it was given, and the signature. */
export type SignedConnect = Readonly<{
  address: string;
  nonce: string;
  signature: string;
  /** The device's zone, for the quiet hours. */
  zone?: string | null;
  /** What the chat will get, chosen on rxn.gg's notifications screen; none — the chat's defaults. */
  kinds?: readonly string[] | null;
}>;

/** A nonce as the bot writes one: 32 hex (EIP-4361 asks at least eight letters or digits). */
export const NONCE = /^[0-9a-f]{32}$/;
const SIGNATURE = /^0x[0-9a-fA-F]{130}$/;

/** Where the words are signed — the domain and the URI of the site the bot serves. */
export function placeOf(siteUrl: string): Readonly<{ domain: string; uri: string }> {
  const url = new URL(siteUrl);
  return { domain: url.host, uri: `${url.origin}${url.pathname.replace(/\/+$/, '')}/portfolio` };
}

const STATEMENT: Readonly<Record<SignedKind, string>> = {
  link: 'Link one Telegram chat to this address for RXN alerts. That chat may then pause your RXN bots. No transaction, no approval, no gas: it cannot move funds.',
  unlink: 'Revoke every Telegram chat linked to this address with a signature. They keep alerts and can no longer pause your RXN bots. No transaction, no approval, no gas.',
};

/** The words the wallet shows: EIP-4361, line for line. */
export function bindingMessage(ask: Omit<SignedAsk, 'address'>): string {
  return [
    `${ask.domain} wants you to sign in with your Ethereum account:`,
    ask.spelled,
    '',
    STATEMENT[ask.kind],
    '',
    `URI: ${ask.uri}`,
    'Version: 1',
    'Chain ID: 1',
    `Nonce: ${ask.nonce}`,
    `Issued At: ${ask.issuedAt}`,
    `Expiration Time: ${ask.expiresAt}`,
  ].join('\n');
}

/** New words for an address: written now, good for ten minutes, at the site the bot serves. */
export function askOf(input: Readonly<{ kind: SignedKind; address: Address; spelled: string; siteUrl: string; nonce: string; now: number }>): SignedAsk {
  const { domain, uri } = placeOf(input.siteUrl);
  return {
    kind: input.kind,
    address: input.address,
    spelled: input.spelled,
    domain,
    uri,
    nonce: input.nonce,
    issuedAt: new Date(input.now).toISOString(),
    expiresAt: new Date(input.now + SIGNED_TTL_MS).toISOString(),
  };
}

/** Why a signature cannot be checked: its fields do not read. Null when they do. */
export function signedProblem(input: Pick<SignedConnect, 'nonce' | 'signature'>): 'signature' | null {
  return NONCE.test(input.nonce) && SIGNATURE.test(input.signature) ? null : 'signature';
}

/**
 * Why the words the bot kept do not stand for this signature: another kind or address than asked, another site than the
 * one the bot serves now, or past their time. Null when they stand.
 */
export function askProblem(ask: SignedAsk, want: Readonly<{ kind: SignedKind; address: Address; siteUrl: string; now: number }>): 'signature' | 'stale' | null {
  const { domain, uri } = placeOf(want.siteUrl);
  if (ask.kind !== want.kind || ask.address !== want.address || ask.domain !== domain || ask.uri !== uri) return 'signature';
  const expires = Date.parse(ask.expiresAt);
  return Number.isFinite(expires) && expires > want.now ? null : 'stale';
}
