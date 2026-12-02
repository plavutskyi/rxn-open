/**
 * The words a wallet signs to make a replay of its own trade: a
 * replay speaks in the person's name («my BTC long» on X), so only the account's own wallet may make one. The words are
 * short — the site, the account, the trade's id (its market, side and the moments it opened and closed, to the
 * millisecond, as the account's fills write them), what the link shows (the dollars, the wallet: the window's two
 * switches) and when they were signed — and say that nothing else happens: no transaction, no approval, no gas.
 *
 * The page writes them and the wallet signs them (`personal_sign`, EIP-191); the server writes them again from the fields
 * it is sent — never from words the browser sends back — and takes the replay only when the signature recovers that very
 * account (`lib/replay/serve.ts`): a switch turned on after the wallet signed is words the wallet never signed. A
 * signature is good for `SIGNED_TTL_MS` after it was made and makes one replay — the store counts the words signed, not the
 * signature's bytes (`ReplayStore.hit`): one signature can be written several ways that all recover the same wallet (`v`
 * 27/28 or 0/1, `s` low or high). It says nothing the replay keeps: the address stays out of the record unless the person
 * shows it.
 *
 * Pure, for the server and the browser alike. Relative imports only: `node --test` imports this module directly.
 */

/** What the wallet signs: the site, the account and the trade, and when. */
export type ReplaySigned = Readonly<{
  /** The host the page was on: `rxn.gg`. */
  host: string;
  /** Lower-case. */
  address: string;
  coin: string;
  side: 'long' | 'short';
  openedAt: number;
  closedAt: number;
  /** What the link shows: the wallet (`address`) and the dollars (`usd`), as the window's switches stand. */
  show: Readonly<{ address: boolean; usd: boolean }>;
  /** ISO time the page wrote the words, to the millisecond. */
  signedAt: string;
}>;

/** How long a signature is taken after it was made, and how far ahead of the server's clock it may be. */
export const SIGNED_TTL_MS = 10 * 60_000;
export const SIGNED_AHEAD_MS = 2 * 60_000;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** A moment as the words write it: ISO, UTC, to the millisecond — the trade's id is exact. */
const momentOf = (t: number): string => new Date(t).toISOString();

/** The trade's id in the words: «BTC long 2026-11-10T09:00:00.000Z → 2026-11-10T12:05:00.000Z». */
export const tradeIdOf = (s: Pick<ReplaySigned, 'coin' | 'side' | 'openedAt' | 'closedAt'>): string => `${s.coin} ${s.side} ${momentOf(s.openedAt)} → ${momentOf(s.closedAt)}`;

const yes = (on: boolean) => (on ? 'yes' : 'no');

/** The words the wallet shows, line for line; the switches in the window's order and words. */
export function replayMessageOf(s: ReplaySigned): string {
  return [
    `${s.host}: make a replay link of my trade on Hyperliquid.`,
    `Account: ${s.address.toLowerCase()}`,
    `Trade: ${tradeIdOf(s)}`,
    `Show dollars: ${yes(s.show.usd)}`,
    `Show my wallet: ${yes(s.show.address)}`,
    `Signed: ${s.signedAt}`,
    'No transaction, no approval, no gas.',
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
