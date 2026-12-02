/**
 * The words a wallet signs to take its place in RXN's live league, or to leave it. The signature proves the
 * wallet is the person's; the server then hands this browser a key for that wallet's place (`http.ts`). The words name the
 * site, the wallet, what RXN reads to rank it — its public account history and fills on Hyperliquid, in the background,
 * shown in its group under the address shortened — when they were signed, and that nothing is traded or paid: no
 * transaction, no approval, no gas, no entry fee.
 *
 * The page writes them and the wallet signs them (`personal_sign`, EIP-191); the server writes them again from the fields
 * it is sent — never from words the browser sends back — and takes them only when the signature recovers that very
 * wallet. A signature is good for `SIGNED_TTL_MS` after it was made, taken once by the wallet and the moment it names.
 *
 * Pure, for the server and the browser alike. Relative imports only: `node --test` imports this module directly.
 */

export type LeagueWord = 'join' | 'leave';

export type LeagueSigned = Readonly<{
  word: LeagueWord;
  /** The host the page was on: `rxn.gg`. */
  host: string;
  /** Lower-case. */
  address: string;
  /** ISO time the page wrote the words, to the millisecond. */
  signedAt: string;
  /** A Practice player whose passed Challenge this wallet takes with it; null — none. */
  practice: string | null;
}>;

export const SIGNED_TTL_MS = 10 * 60_000;
export const SIGNED_AHEAD_MS = 2 * 60_000;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** The words the wallet shows, line for line. */
export function leagueMessageOf(s: LeagueSigned): string {
  const head =
    s.word === 'join'
      ? [
          `${s.host}: put this wallet in RXN's live league.`,
          `Wallet: ${s.address.toLowerCase()}`,
          'RXN reads this wallet’s public account history and fills on Hyperliquid each week and shows its result in its group under the address shortened.',
          ...(s.practice ? [`With my passed RXN Challenge: ${s.practice}`] : []),
          'Leave any time.',
        ]
      : [`${s.host}: take this wallet out of RXN's live league.`, `Wallet: ${s.address.toLowerCase()}`];
  return [...head, `Signed: ${s.signedAt}`, 'No trade. No transaction, no approval, no gas. No entry fee.'].join('\n');
}

export const signedAtOf = (now: number): string => new Date(now).toISOString();

/** Whether words signed at `signedAt` are still taken at `now`. */
export function signedFresh(signedAt: string, now: number): boolean {
  if (!ISO.test(signedAt)) return false;
  const at = Date.parse(signedAt);
  return Number.isFinite(at) && at <= now + SIGNED_AHEAD_MS && now - at <= SIGNED_TTL_MS;
}

export const isLeagueWord = (v: unknown): v is LeagueWord => v === 'join' || v === 'leave';

/** A signature as `personal_sign` answers it: 65 bytes in hex. */
export const isSignature = (v: unknown): v is `0x${string}` => typeof v === 'string' && /^0x[0-9a-fA-F]{130}$/.test(v);

/** A wallet's address: 20 bytes in hex. */
export const isAddress = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v);
