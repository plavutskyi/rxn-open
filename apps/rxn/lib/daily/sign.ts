/**
 * The words a wallet signs to play Daily Call with it — once, not every day: the signature proves the wallet is
 * the person's, and the server hands this browser a key for that wallet's streak (`http.ts`). The words say the site,
 * the wallet, what the page shows of it (its address shortened beside its streak) and when they were signed — and that
 * nothing is traded: no transaction, no approval, no gas.
 *
 * The page writes them and the wallet signs them (`personal_sign`, EIP-191); the server writes them again from the
 * fields it is sent — never from words the browser sends back — and takes them only when the signature recovers that very
 * wallet. A signature is good for `SIGNED_TTL_MS` after it was made and is taken once.
 *
 * Pure, for the server and the browser alike. Relative imports only: `node --test` imports this module directly.
 */

export type DailySigned = Readonly<{
  /** The host the page was on: `rxn.gg`. */
  host: string;
  /** Lower-case. */
  address: string;
  /** ISO time the page wrote the words, to the millisecond. */
  signedAt: string;
}>;

export const SIGNED_TTL_MS = 10 * 60_000;
export const SIGNED_AHEAD_MS = 2 * 60_000;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** The words the wallet shows, line for line. */
export function dailyMessageOf(s: DailySigned): string {
  return [
    `${s.host}: play Daily Call with this wallet.`,
    `Wallet: ${s.address.toLowerCase()}`,
    'The page shows this address shortened beside its streak.',
    `Signed: ${s.signedAt}`,
    'No trade. No transaction, no approval, no gas.',
  ].join('\n');
}

/** The time a page writes into the words. */
export const signedAtOf = (now: number): string => new Date(now).toISOString();

/** Whether words signed at `signedAt` are still taken at `now`. */
export function signedFresh(signedAt: string, now: number): boolean {
  if (!ISO.test(signedAt)) return false;
  const at = Date.parse(signedAt);
  return Number.isFinite(at) && at <= now + SIGNED_AHEAD_MS && now - at <= SIGNED_TTL_MS;
}

/** A signature as `personal_sign` answers it: 65 bytes in hex. */
export const isSignature = (v: unknown): v is `0x${string}` => typeof v === 'string' && /^0x[0-9a-fA-F]{130}$/.test(v);

/** A wallet's address: 20 bytes in hex. */
export const isAddress = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v);
