/**
 * The words a wallet signs to make a stream overlay of its own account: the overlay shows the account live to
 * a stream's viewers, and its partner code with it, so only the account's own wallet may make one. The words are short —
 * the site, the account, whether the sizes, the dollars and the wallet are hidden, and when they were signed — and say
 * that nothing else happens: public data only, no transaction, no approval, no gas.
 *
 * The page writes them and the wallet signs them (`personal_sign`, EIP-191); the server writes them again from the fields
 * it is sent — never from words the browser sends back — and makes the link only when the signature recovers that very
 * account (`serve.ts`). A signature is good for `SIGNED_TTL_MS` after it was made and makes one link: the store counts
 * the words signed, not the signature's bytes.
 *
 * Pure, for the server and the browser alike. Relative imports only: `node --test` imports this module directly.
 */

export type StreamSigned = Readonly<{
  /** The host the page was on: `rxn.gg`. */
  host: string;
  /** Lower-case. */
  address: string;
  /** The one switch: the sizes, the dollars and the wallet hidden. */
  hidden: boolean;
  /** ISO time the page wrote the words, to the millisecond. */
  signedAt: string;
}>;

export const SIGNED_TTL_MS = 10 * 60_000;
export const SIGNED_AHEAD_MS = 2 * 60_000;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** The words the wallet shows, line for line. */
export function streamMessageOf(s: StreamSigned): string {
  return [
    `${s.host}: make a stream overlay link of my account on Hyperliquid.`,
    `Account: ${s.address.toLowerCase()}`,
    `Hide sizes, dollars and wallet: ${s.hidden ? 'yes' : 'no'}`,
    `Signed: ${s.signedAt}`,
    'Public data only. No transaction, no approval, no gas.',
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
