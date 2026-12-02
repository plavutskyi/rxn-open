/**
 * The line under the spot ticket after an order: what it says, and when it goes. «Your order rests in the book» is true
 * only while the order rests — once it fills or is cancelled the line goes (or says the cancel), and the next order
 * never stands under the last one's words.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** What practice's last act did (`components/trading/spot-pro/paper-store.ts` `PaperSaid`). */
export type Said = Readonly<{ ok: boolean; fill: Readonly<{ side: 'buy' | 'sell' }> | null; problem: string | null; rested: number | null; cancelled?: boolean }>;

export type SaidLine = 'bought' | 'sold' | 'resting' | 'cancelled' | 'problem';

/** Practice's line: a fill, an order that still rests, a cancel, a problem — or none. */
export function practiceLine(said: Said | null, resting: readonly number[]): SaidLine | null {
  if (!said) return null;
  if (said.ok && said.fill) return said.fill.side === 'buy' ? 'bought' : 'sold';
  if (said.ok && said.rested !== null) return resting.includes(said.rested) ? 'resting' : null;
  if (said.ok && said.cancelled) return 'cancelled';
  if (!said.ok && said.problem && said.problem !== 'NO_ORDER') return 'problem';
  return null;
}

/**
 * Whether a live account's «rests» line is out of date: the line on screen is still the one said for that order, the
 * account's open orders have been read, and the order is not among them.
 */
export function restLineGone(rest: Readonly<{ oid: number; text: string }> | null, open: readonly Readonly<{ oid: number }>[] | null, shown: string | null): boolean {
  return rest !== null && open !== null && shown === rest.text && !open.some((o) => o.oid === rest.oid);
}
