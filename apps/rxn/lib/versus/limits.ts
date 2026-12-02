/**
 * How much Versus takes: joins a caller makes, entrants a week, orders a caller sends, and the rows a page
 * shows. Pure — the server, the board and `/docs` read the same numbers. Relative imports only: `node --test` imports
 * this module directly.
 */

export const LIMITS = {
  join: {
    /** Joins of one caller (its address, an IPv6 one by its /48) in ten minutes, in a day, and in the week. */
    caller: 5,
    callerDay: 12,
    callerWeek: 20,
    /** Entrants a week, everyone together. */
    week: 1_000,
    /** Joins without a wallet, everyone together: at most this many in ten minutes, and this many of the week's. */
    anonPace: 40,
    anonWeek: 700,
  },
  order: { caller: 120 },
  /** One order of an entrant at a time: its lock, at most this long. */
  lockMs: 30_000,
} as const;

/** The rows a page lists: the top of the table, and RXN's agents wherever they stand; everyone else has their own row. */
export const TOP_ROWS = 100;
