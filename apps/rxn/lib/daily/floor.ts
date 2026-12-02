/**
 * How many people a figure of Daily Call's crowd needs before the page says it. Under its floor a count of people says
 * nothing but «there is hardly anyone here», so the page says a fact of the market in its place instead — the price the
 * day opened at, yesterday's settle — and leaves an empty board out altogether. The floors live here and nowhere else:
 * the page, its card and the tests read them from this file.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const CROWD_FLOOR = {
  /** Answers: today's count and yesterday's crowd are said from this many up. */
  answers: 10,
  /** Streaks: the board of the longest streaks stands from this many wallets on it up. */
  streaks: 3,
} as const;

/** Whether a count of answers — today's so far, or yesterday's whole crowd — is said. */
export const answersShown = (n: number): boolean => n >= CROWD_FLOOR.answers;

/** Whether the board of streaks stands, by the wallets on it. */
export const boardShown = (rows: number): boolean => rows >= CROWD_FLOOR.streaks;
