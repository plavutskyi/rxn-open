/**
 * The switch of the clean Predictions tab, `RXN_PREDICTIONS2`: on — `1`, `true`, `yes` or `on` in any case —
 * the tab draws its second face: where each market trades as one mark on its card and its ticket, quick sums from the
 * balance, the least sum that goes offered in one tap, one line of what a trade buys, wins and costs with the rest
 * behind «Details», and no line a person does not need to act. Off — unset, empty, `0`, `false`, `no`, `off`, or any
 * other word — the tab is as it was. Read on the server (no build carries it) and told to the page by the Predictions
 * status route (`agg/routes.ts`, `status`), which every deployment answers, with AGG or without. Off wherever a
 * deployment does not name it: it is turned on only by setting the flag on a deployment.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const PREDICTIONS2_FLAG = 'RXN_PREDICTIONS2';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment draws the clean Predictions tab: on only when its word says on. */
export const predictions2On = (env: Env = process.env): boolean => ON.has((env[PREDICTIONS2_FLAG] ?? '').trim().toLowerCase());
