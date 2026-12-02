/**
 * The room of the account's money at the top of Me, what is pure of it: how long it is kept, and what each
 * moment does with it. The room stands for an account this device knows while its wallet and account are read again, so
 * the tiles under it never move under a thumb aimed at them. Its wait counts from the moment Me is first opened — not
 * from the page's load, when Me is shut and nothing in it can move — and a wait over while Me is open keeps the room
 * until Me is shut: the tiles never move up while they are seen. Read by the phone (`./Phone.tsx`, `MoneyRoom`); tested by
 * `tests/phone.test.mjs`. Pure. Relative imports only.
 */

/** How long Me keeps the money's room from its first opening, while the wallet and the account are read again. */
export const MONEY_HOLD_MS = 6_000;

/** The longest the room stands from Me's first opening, seen or not: a row that never comes leaves no shape behind. */
export const MONEY_HOLD_CEIL_MS = 20_000;

/**
 * What the room does now. `filled` — the money's row is in it: from then on the room is the row, and the hold is over for
 * good; `seen` — Me is open; `over` — the wait has run out. `end` — the room goes (it takes no room while empty); `time` —
 * Me is open and the wait is running (started at the first such moment); `keep` — the room stays as it is. `spent` — the
 * ceiling has run out: the room goes even while Me is seen.
 */
export function moneyHold({ filled, seen, over, spent = false }: Readonly<{ filled: boolean; seen: boolean; over: boolean; spent?: boolean }>): 'end' | 'time' | 'keep' {
  if (filled || spent) return 'end';
  if (over) return seen ? 'keep' : 'end';
  return seen ? 'time' : 'keep';
}
