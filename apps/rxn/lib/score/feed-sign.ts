/**
 * The words a wallet signs to be in RXN's honest feed, and to leave it. Showing is the person's own say: the
 * feed lists an address only after its wallet signed `show`, and takes it out the moment it signs `hide`. The words name
 * the site, the wallet, what the feed shows of it — every closed trade, a loss as large as a gain, with its stop and its
 * drawdown, under the address shortened — and when they were signed; and that nothing is traded or paid for it.
 *
 * The page writes them and the wallet signs them (`personal_sign`, EIP-191); the server writes them again from the
 * fields it is sent — never from words the browser sends back — and takes them only when the signature recovers that very
 * wallet. A signature is good for `SIGNED_TTL_MS` after it was made, taken once by the wallet and the moment it names
 * (never by its bytes: one signature written another way is the same signing), and only when it is later than the
 * wallet's last word kept: an older `show` never undoes a newer `hide`.
 *
 * Pure, for the server and the browser alike. Relative imports only: `node --test` imports this module directly.
 */

export type FeedWord = 'show' | 'hide';

export type FeedSigned = Readonly<{
  word: FeedWord;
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
export function feedMessageOf(s: FeedSigned): string {
  const head =
    s.word === 'show'
      ? [
          `${s.host}: show this wallet's closed trades in RXN's public feed.`,
          `Wallet: ${s.address.toLowerCase()}`,
          'Every closed trade, a loss as large as a gain, with its stop and its drawdown, under this address shortened.',
          'Take it back any time: the feed hides them at once.',
        ]
      : [`${s.host}: take this wallet's trades out of RXN's public feed.`, `Wallet: ${s.address.toLowerCase()}`];
  return [...head, `Signed: ${s.signedAt}`, 'No trade. No transaction, no approval, no gas. Nothing is paid for it.'].join('\n');
}

export const signedAtOf = (now: number): string => new Date(now).toISOString();

/** Whether words signed at `signedAt` are still taken at `now`. */
export function signedFresh(signedAt: string, now: number): boolean {
  if (!ISO.test(signedAt)) return false;
  const at = Date.parse(signedAt);
  return Number.isFinite(at) && at <= now + SIGNED_AHEAD_MS && now - at <= SIGNED_TTL_MS;
}

export const isFeedWord = (v: unknown): v is FeedWord => v === 'show' || v === 'hide';

/** A signature as `personal_sign` answers it: 65 bytes in hex. */
export const isSignature = (v: unknown): v is `0x${string}` => typeof v === 'string' && /^0x[0-9a-fA-F]{130}$/.test(v);

/** A wallet's address: 20 bytes in hex. */
export const isAddress = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v);
