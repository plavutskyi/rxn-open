/**
 * The switch of the day's board on the Predictions tab, `RXN_PREDICT_DAY`: on — `1`, `true`, `yes` or `on` in
 * any case — the tab's storefront shows one band over its cards: the biggest win of the last day and the biggest loss in
 * the same markets, read from the venues' public data (`/api/predictions/day`). Off — unset, empty, `0`, `false`, `no`,
 * `off`, or any other word — the route answers `{ on: false }`, reads nothing from any venue, the page never asks it,
 * and the tab is as it was. The route reads it on the server on every request; the build writes the same word out
 * (`NEXT_PUBLIC_RXN_PREDICT_DAY`, `lib/network.ts`) so that a page where it is off does not ask at all. Only where the
 * deployment has the Predictions tab (`RXN_PREDICTIONS`); off wherever a deployment does not name it.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const PREDICT_DAY_FLAG = 'RXN_PREDICT_DAY';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment shows the day's board: on only when its word says on. */
export const predictDayOn = (env: Env = process.env): boolean => ON.has((env[PREDICT_DAY_FLAG] ?? '').trim().toLowerCase());
