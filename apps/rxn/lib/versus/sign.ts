/**
 * The words a wallet signs to join a week of Versus — and to claim a week's prize: one wallet is one
 * entrant a week, so a person who joins with a wallet proves it is theirs. The words say the site, the week, the wallet, whether the table shows it (off
 * unless the person turns it on) and when they were signed — and that it is paper: no transaction, no approval, no gas.
 *
 * The page writes them and the wallet signs them (`personal_sign`, EIP-191); the server writes them again from the fields
 * it is sent — never from words the browser sends back — and takes the join only when the signature recovers that very
 * wallet (`serve.ts`). A signature is good for `SIGNED_TTL_MS` after it was made and joins once.
 *
 * Pure, for the server and the browser alike. Relative imports only: `node --test` imports this module directly.
 */

export type VersusSigned = Readonly<{
  /** The host the page was on: `rxn.gg`. */
  host: string;
  /** Lower-case. */
  address: string;
  /** The week's Monday: «2026-11-16». */
  week: string;
  /** Whether the table shows the wallet; off, it shows an anonymous name. */
  show: boolean;
  /** ISO time the page wrote the words, to the millisecond. */
  signedAt: string;
}>;

/** How long a signature is taken after it was made, and how far ahead of the server's clock it may be. */
export const SIGNED_TTL_MS = 10 * 60_000;
export const SIGNED_AHEAD_MS = 2 * 60_000;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** The words the wallet shows, line for line. */
export function versusMessageOf(s: VersusSigned): string {
  return [
    `${s.host}: join Versus, the week of ${s.week}, on paper.`,
    `Wallet: ${s.address.toLowerCase()}`,
    `Show my wallet: ${s.show ? 'yes' : 'no'}`,
    `Signed: ${s.signedAt}`,
    'Paper only. No transaction, no approval, no gas.',
  ].join('\n');
}

/** What a winner signs to claim a week's prize: the site, the week, the wallet, when — and what RXN keeps. */
export type VersusClaimSigned = Readonly<{ host: string; address: string; week: string; signedAt: string }>;

/** The words the wallet shows to claim a prize, line for line: no transaction, and its address kept only to send it. */
export function versusClaimMessageOf(s: VersusClaimSigned): string {
  return [
    `${s.host}: claim the Versus prize of the week of ${s.week}.`,
    `Wallet: ${s.address.toLowerCase()}`,
    `Signed: ${s.signedAt}`,
    'RXN keeps this address to send the prize. No transaction, no approval, no gas.',
  ].join('\n');
}

/** Whether words signed at `signedAt` are still taken at `now`. */
export function signedFresh(signedAt: string, now: number): boolean {
  if (!ISO.test(signedAt)) return false;
  const at = Date.parse(signedAt);
  return Number.isFinite(at) && at <= now + SIGNED_AHEAD_MS && now - at <= SIGNED_TTL_MS;
}

/** A signature as `personal_sign` answers it: 65 bytes in hex. */
export const isSignature = (value: unknown): value is `0x${string}` => typeof value === 'string' && /^0x[0-9a-fA-F]{130}$/.test(value);

/** The moment to write into the words now: ISO to the millisecond. */
export const signedAtOf = (now: number): string => new Date(now).toISOString();
