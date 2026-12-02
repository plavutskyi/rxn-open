/**
 * The words a wallet signs for the partner programme — never a transaction, never an approval, no gas:
 *
 * - **claim** — a partner takes a code for their wallet: «this address is behind rxn.gg/r/<code>»;
 * - **join** — a trader who came by a partner's link says so: «this address joined RXN by the link of <code>», and that
 *   the partner sees it shortened with its volume. Only the wallet itself can say it, so nobody can claim
 *   someone else's account as theirs by sending its address;
 * - **view** — a partner opens their own page: the figures of a link are the partner's to see, not anyone's who knows
 *   the address;
 * - **club** — a partner asks for a community page of their own, `rxn.gg/c/<code>`, its name and its language in the words
 *   signed (`clubs.ts`);
 * - **creator** — a partner applies to the creator programme for their link: their channel, the country they
 *   live in and their contact, all in the words signed (`lib/creator-program/`).
 *
 * The message is EIP-4361 («Sign in with Ethereum»), so a wallet shows the site it is for and warns when another site
 * asks. The server writes it — the address in EIP-55 as the standard wants, or a wallet would not read it as a sign-in —
 * and on the signature writes it again from the fields it is sent, checking the signature against those words; it never
 * trusts words the browser sends back. A signature is good for ten minutes; sent twice it changes nothing (a claim of a
 * code one already holds, a join already kept, a look at one's own page), so no nonce needs keeping — and a community
 * page's request signed before the one kept is refused (`clubs.ts`), so an old one cannot bring back changed words.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { isLiveLocale, type Locale } from '../../i18n/config.ts';
import { nameOf } from '../competitions/model.ts';
import { applicationOf } from '../creator-program/rules.ts';
import { isCode } from './code.ts';

export type SignedKind = 'claim' | 'join' | 'view' | 'club' | 'creator';

export type Signed = Readonly<{
  kind: SignedKind;
  /** The link's word; empty for a view. */
  code: string;
  /** EIP-55, as the server wrote it into the message; compared lower-cased. */
  address: string;
  /** The host the page was on: `rxn.gg`. */
  host: string;
  /** 16 hex the server made: a wallet wants one; the server keeps none. */
  nonce: string;
  /** ISO time the server made the message. */
  issuedAt: string;
  /** A community page's name and language: a `club` request's only. */
  name?: string;
  lang?: Locale;
  /** An application to the creator programme: a `creator` request's only, each as `applicationOf` tidied it. */
  channel?: string;
  country?: string;
  contact?: string;
}>;

/** How long a signature is taken after it was made, and how far ahead of the server's clock it may be. */
export const SIGNED_TTL_MS = 10 * 60_000;
const AHEAD_MS = 2 * 60_000;

const STATEMENT: Readonly<Record<Exclude<SignedKind, 'club' | 'creator'>, (code: string) => string>> = {
  claim: (code) => `Claim the RXN partner link rxn.gg/r/${code} for this address. No transaction, no approval, no gas.`,
  // The trader is told what the partner sees before they sign — a join with these words is `told`.
  join: (code) => `I joined RXN by the partner link rxn.gg/r/${code}. The partner sees my address shortened, the days I joined and traded, and my volume and fees on RXN. No transaction, no approval, no gas.`,
  view: () => 'Open my RXN partner page. No transaction, no approval, no gas.',
};

/** A community page's request in words: its address, its name as typed, its language — all of it signed. */
const clubStatement = (code: string, name: string, lang: string) => `Ask RXN for the community page rxn.gg/c/${code} named “${name}”, language ${lang}. No transaction, no approval, no gas.`;

/** An application to the creator programme in words: the link it is for, the channel, the country, the contact — all signed. */
const creatorStatement = (code: string, channel: string, country: string, contact: string) =>
  `Apply to the RXN creator programme for the partner link rxn.gg/r/${code}: channel ${channel}, living in ${country}, contact ${contact}. No transaction, no approval, no gas.`;

/** The words the wallet shows: EIP-4361, line for line. */
export function messageOf(s: Signed): string {
  return [
    `${s.host} wants you to sign in with your Ethereum account:`,
    s.address,
    '',
    s.kind === 'club' ? clubStatement(s.code, s.name ?? '', s.lang ?? '') : s.kind === 'creator' ? creatorStatement(s.code, s.channel ?? '', s.country ?? '', s.contact ?? '') : STATEMENT[s.kind](s.code),
    '',
    `URI: https://${s.host}/partners`,
    'Version: 1',
    'Chain ID: 1',
    `Nonce: ${s.nonce}`,
    `Issued At: ${s.issuedAt}`,
  ].join('\n');
}

/**
 * The kind, code and address of a request, or null: a view has no code, a claim and a join have one; a club request has
 * the page's word, its name (tidied as a competition's name is) and one of the site's languages.
 */
export function askOf(body: unknown): Readonly<{ kind: SignedKind; code: string; address: string; name?: string; lang?: Locale; channel?: string; country?: string; contact?: string }> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (b.kind !== 'claim' && b.kind !== 'join' && b.kind !== 'view' && b.kind !== 'club' && b.kind !== 'creator') return null;
  if (typeof b.address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(b.address)) return null;
  if (b.kind === 'view') return b.code === undefined || b.code === '' ? { kind: 'view', code: '', address: b.address } : null;
  if (!isCode(b.code)) return null;
  if (b.kind === 'creator') {
    const app = applicationOf({ channel: b.channel, country: b.country, contact: b.contact });
    return app.ok ? { kind: 'creator', code: b.code, address: b.address, channel: app.channel, country: app.country, contact: app.contact } : null;
  }
  if (b.kind !== 'club') return { kind: b.kind, code: b.code, address: b.address };
  const name = nameOf(b.name);
  return name && isLiveLocale(b.lang) ? { kind: 'club', code: b.code, address: b.address, name, lang: b.lang } : null;
}

/** What a page sent with its signature, as a message to check — or null when any field is not what it must be. */
export function signedOf(body: unknown, host: string): Signed | null {
  const ask = askOf(body);
  if (!ask) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.nonce !== 'string' || !/^[0-9a-f]{16}$/.test(b.nonce)) return null;
  if (typeof b.issuedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(b.issuedAt) || !Number.isFinite(Date.parse(b.issuedAt))) return null;
  return { ...ask, host, nonce: b.nonce, issuedAt: b.issuedAt };
}

/** Whether a message made at `issuedAt` is still good at `now`. */
export function freshAt(s: Pick<Signed, 'issuedAt'>, now: number): boolean {
  const at = Date.parse(s.issuedAt);
  return Number.isFinite(at) && at <= now + AHEAD_MS && now - at <= SIGNED_TTL_MS;
}

/** A nonce for a message. */
export function nonceOf(random: (n: number) => Uint8Array): string {
  return Array.from(random(8), (b) => b.toString(16).padStart(2, '0')).join('');
}
