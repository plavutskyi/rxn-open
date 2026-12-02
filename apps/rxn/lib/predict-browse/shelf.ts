/**
 * The second shelf of Predictions, `RXN_PREDICT_SHELF2`: on — `1`, `true`, `yes` or `on` in any case — the
 * section lists AGG's events (Polymarket, Limitless, Kalshi and the other venues AGG aggregates) beside Hyperliquid's
 * own, as it did before: in the grid, in the search and among an event's related ones, with the day's band read from
 * Polymarket. Off — unset, empty, `0`, `false`, `no`, `off`, or any other word — the section is Hyperliquid's outcome
 * markets alone: one balance with the perps, nothing to bridge. AGG's list is never asked for, no AGG event is drawn as
 * a card, and an AGG event a link still opens offers no new buy. What a person already holds there stays in «Mine»,
 * with its sale and its withdrawal: those never read this switch.
 *
 * Read on the server; the build writes the same word out (`NEXT_PUBLIC_RXN_PREDICT_SHELF2`, `lib/network.ts`), so a
 * page where it is off carries no code that reads AGG's list. Off wherever a deployment does not name it.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const SHELF2_SWITCH = 'RXN_PREDICT_SHELF2';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment lists the second shelf: on only when its word says on. */
export const shelf2On = (env: Env = process.env): boolean => ON.has((env[SHELF2_SWITCH] ?? '').trim().toLowerCase());
