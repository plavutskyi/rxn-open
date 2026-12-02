/**
 * The Seeker's third step, money: what the steps' window may say of the account's money. It says nothing of it
 * before the account is read — the account of the wallet just connected, read by the trading store's first read
 * (`../../trading/store.ts`, `start()`): until then a funded account would be told to add money, and an empty one that it
 * is ready. A read that keeps failing is said, and the window gives a way to try again and the ways in meanwhile, so it
 * never waits on «reading» for good. Read by the steps' window (`components/trading/seeker/Steps.tsx`). Pure:
 * tested by `./money.test.mjs`. Relative imports only.
 */

/**
 * `reading` — the account is being read: its money is not known yet; `unread` — its first read failed this many times in
 * a row (`UNREAD_AFTER`): still not known, and the person is told so; `funded` — the account is on Hyperliquid, with its
 * money in; `empty` — read, and nothing in yet: the ways to add money.
 */
export type MoneyState = 'reading' | 'unread' | 'funded' | 'empty';

/**
 * After how many failed first reads in a row the account is said to be unread: the first read and the three tries after
 * it, 2, 5 and 15 seconds apart (`startAgainMs`) — about 22 seconds from the first, longer than a slow read and short of a
 * wait for good. Three alone would come in 7 seconds, while a read that waits its turn in the tab's minute still lands.
 */
export const UNREAD_AFTER = 4;

/**
 * The money step's state. `address` — the account the Solana wallet connected makes (null: no Solana wallet here);
 * `owner` and `profile` — whose account the trading store reads and what it read of it (null: not read yet); `misses` —
 * how many of its first reads failed in a row.
 */
export function moneyState({ address, owner, profile, misses = 0 }: Readonly<{ address: string | null; owner: string | null; profile: Readonly<{ exists: boolean }> | null; misses?: number }>): MoneyState {
  if (address === null) return 'empty';
  if (owner?.toLowerCase() !== address.toLowerCase()) return 'reading';
  if (profile === null) return misses >= UNREAD_AFTER ? 'unread' : 'reading';
  return profile.exists ? 'funded' : 'empty';
}
