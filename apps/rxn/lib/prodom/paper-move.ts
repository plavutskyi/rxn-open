/**
 * A paper order moved on the desk's Demo book: the paper account has no move, so a drag is a cancel and the
 * order placed again at the new price. The two are one step to the person:
 *
 * - **Placed again as itself** (`moved`): the desk's limits weighed the order when it first went; at a limit, the order
 *   placed again is not refused as a new one — as a live modify asks nothing new.
 * - **Never gone**: where the order is not placed at the new price for any other reason (what the account can back, the
 *   $10), it goes back where it stood, and the answer is the refusal — the book shows the order where it is.
 * - **Not cancelled, not moved**: a cancel that did not take places nothing; one order beside the other would be two.
 *
 * No store: the paper account's cancel and place come in. Relative imports only: `node --test` imports this module.
 */

export type PaperSaid = Readonly<{ ok: boolean }>;

/** A paper order as a move needs it: its price now (null — none to go back to). */
export type MovedLine = Readonly<{ price: string | null }>;

export type MoveSteps<L extends MovedLine, S extends PaperSaid> = Readonly<{
  cancel: (line: L) => S;
  /** The order placed again at `price`, as itself (`moved`): not weighed by the desk's limits as a new order. */
  place: (line: L, price: string) => S;
}>;

/** Each order moved to `price` in turn: the first that does not move ends the move, back where it stood. */
export function movePaperLines<L extends MovedLine, S extends PaperSaid>(lines: readonly L[], price: string, steps: MoveSteps<L, S>): S | null {
  let answer: S | null = null;
  for (const line of lines) {
    const gone = steps.cancel(line);
    if (!gone.ok) return gone;
    answer = steps.place(line, price);
    if (!answer.ok) {
      if (line.price !== null) steps.place(line, line.price);
      return answer;
    }
  }
  return answer;
}
