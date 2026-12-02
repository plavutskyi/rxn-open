/**
 * The switch of an event's brief, `RXN_PREDICT_BRIEF`: on — `1`, `true`, `yes` or `on` in any case — an
 * event's page may carry its brief: what the bet is on, the price now, what it costs and what can go wrong, from the
 * market's own data. Off — unset, empty, `0`, `false`, `no`, `off`, or any other word — the brief draws nothing and reads
 * nothing. The build writes it out (`NEXT_PUBLIC_RXN_PREDICT_BRIEF`, `lib/network.ts`) only where the deployment has the
 * Predictions tab (`RXN_PREDICTIONS`): every figure is read in the browser from Hyperliquid's public data, so no route of
 * RXN's own is asked. Off wherever a deployment does not name it.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const PREDICT_BRIEF_FLAG = 'RXN_PREDICT_BRIEF';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment draws an event's brief: on only when its word says on. */
export const predictBriefOn = (env: Env = process.env): boolean => ON.has((env[PREDICT_BRIEF_FLAG] ?? '').trim().toLowerCase());
