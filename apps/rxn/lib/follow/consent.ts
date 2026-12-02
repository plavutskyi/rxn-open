/**
 * An author's say over their bot's public page: the page shows their address, their account with a link to the
 * explorer, and every fill, position and result of its market — so it is public only once the author signed for it,
 * and it comes down the moment they sign that it should, without anyone else's hand.
 *
 * - **The words** (`consentWords`, `withdrawWords`): what the wallet shows, line for line — the site, the bot's page,
 *   the network, the author, the account, the market, that every fill of the account from its first is counted, what
 *   anyone will see, when it was signed — and that it is only words: no transaction, no approval, no gas. The server
 *   writes them, and writes them again from the listing and the moment it is sent, never from words a browser sends
 *   back (`personal_sign`, EIP-191) — so a page that is not public hands the browser nothing of its listing.
 * - **Who signs**: the author, and an author's bot runs on the author's own account (`listingProblem` refuses another),
 *   so the one signature covers both the address and the account the page shows. A bot of RXN's own has no author and
 *   needs none.
 * - **Where it stands** (`pageStatus`): `public` — signed, and not taken down since; `withdrawn` — its author signed it
 *   down after the last consent; `pending` — never signed. A signature that does not recover the author counts as none.
 *   A consent may ride in the listing itself or be kept by the server; either is checked the same way.
 * - **Fresh**: words sent to the server are taken within `SIGNED_TTL_MS` of being signed, so a signature seen once
 *   cannot be sent again a week later.
 * - **The door** (`doorWords`): before the server hands a wallet the words of its page, the wallet signs words that
 *   hold only what the browser already has — the page's id, the wallet, the moment — so the server never takes an
 *   address on its word, and its answer to anyone else says nothing of any listing.
 *
 * Pure: the signer is recovered by a function handed in. Relative imports only: `node --test` imports this module directly.
 */

import type { BotListing } from './bots.ts';

export type Signed = Readonly<{ signedAt: string; signature: string }>;

export type PageStatus = 'public' | 'pending' | 'withdrawn';

/** What the server keeps of an author's word on a bot: the last consent and the last takedown, each as signed. */
export type AuthorWord = Readonly<{ consent: Signed | null; withdrawn: Signed | null }>;

/** How long words are taken after they were signed, and how far ahead of the server's clock they may be. */
export const SIGNED_TTL_MS = 10 * 60_000;
export const SIGNED_AHEAD_MS = 2 * 60_000;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** A signature as `personal_sign` answers it: 65 bytes in hex. */
export const isSignature = (value: unknown): value is `0x${string}` => typeof value === 'string' && /^0x[0-9a-fA-F]{130}$/.test(value);

/** Whether a signed moment is one: ISO to the millisecond. */
export const isSignedAt = (value: unknown): value is string => typeof value === 'string' && ISO.test(value) && Number.isFinite(Date.parse(value));

/** Whether words signed at `signedAt` are still taken at `now`. */
export function signedFresh(signedAt: string, now: number): boolean {
  if (!isSignedAt(signedAt)) return false;
  const at = Date.parse(signedAt);
  return at <= now + SIGNED_AHEAD_MS && now - at <= SIGNED_TTL_MS;
}

/** The moment to write into the words now. */
export const signedAtOf = (now: number): string => new Date(now).toISOString();

type Of = Pick<BotListing, 'id' | 'author' | 'account' | 'coin' | 'network'>;

/** The words an author signs to make their bot's page public, line for line. */
export function consentWords(host: string, listing: Of, signedAt: string): string {
  return [
    `${host}: publish my grid bot page /bots/${listing.id} on Hyperliquid ${listing.network}.`,
    `Author: ${String(listing.author).toLowerCase()}`,
    `Account: ${listing.account.toLowerCase()}`,
    `Market: ${listing.coin}`,
    'Counted: every fill of this account from its first, on every market.',
    'Anyone can see: my address, this account with a link to the explorer, and all its fills, positions and results.',
    `Signed: ${signedAt}`,
    'Words only. No transaction, no approval, no gas.',
  ].join('\n');
}

/** The words an author signs to take their bot's page down, line for line. */
export function withdrawWords(host: string, listing: Pick<BotListing, 'id' | 'author' | 'network'>, signedAt: string): string {
  return [
    `${host}: take down my grid bot page /bots/${listing.id} on Hyperliquid ${listing.network}.`,
    `Author: ${String(listing.author).toLowerCase()}`,
    `Signed: ${signedAt}`,
    'Words only. No transaction, no approval, no gas.',
  ].join('\n');
}

/**
 * The words a wallet signs to be shown what its bot's page asks it to sign: the page's id, the wallet and the moment —
 * nothing of any listing, so the browser writes them itself, and they prove the wallet before anything is answered.
 */
export function doorWords(host: string, id: string, address: string, signedAt: string): string {
  return [`${host}: show the author of /bots/${id} what to sign.`, `Wallet: ${address.toLowerCase()}`, `Signed: ${signedAt}`, 'Words only. No transaction, no approval, no gas.'].join('\n');
}

/** The host every word is written for: one site, so a signature for a preview is never taken by rxn.gg. */
export const CONSENT_HOST = 'rxn.gg';

/** The signer of words, lower case; null — not a signature. */
export type Recover = (message: string, signature: `0x${string}`) => Promise<string | null>;

async function signedBy(words: string, signed: Signed | null, author: string, recover: Recover): Promise<boolean> {
  if (!signed || !isSignedAt(signed.signedAt) || !isSignature(signed.signature)) return false;
  const who = await recover(words, signed.signature).catch(() => null);
  return typeof who === 'string' && who.toLowerCase() === author;
}

/**
 * Where a bot's page stands: a bot of RXN's own is public; an author's is public once a consent recovers the author —
 * in its listing or kept by the server, the later one — unless a takedown that recovers the author was signed at or
 * after it.
 */
export async function pageStatus(listing: Of & Readonly<{ consent?: Signed | null }>, word: AuthorWord, recover: Recover, host: string = CONSENT_HOST): Promise<PageStatus> {
  if (listing.author === null) return 'public';
  const author = listing.author.toLowerCase();
  const consents = [listing.consent ?? null, word.consent].filter((c): c is Signed => c !== null && isSignedAt(c.signedAt));
  let consentAt: number | null = null;
  for (const c of consents) {
    if (await signedBy(consentWords(host, listing, c.signedAt), c, author, recover)) consentAt = Math.max(consentAt ?? 0, Date.parse(c.signedAt));
  }
  const down = word.withdrawn && (await signedBy(withdrawWords(host, listing, word.withdrawn.signedAt), word.withdrawn, author, recover)) ? Date.parse(word.withdrawn.signedAt) : null;
  if (down !== null && (consentAt === null || down >= consentAt)) return 'withdrawn';
  return consentAt === null ? 'pending' : 'public';
}
