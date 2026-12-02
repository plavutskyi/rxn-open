/**
 * The prediction screener's switch, `RXN_PREDICT_SCREENER`: on — `1`, `true`, `yes` or `on` in any case —
 * rxn.gg/predictions/screener stands and its route reads Hyperliquid's outcome markets for everyone at once
 * (`/api/predictions/screener`). Off — unset, empty, or any other word — the page is the site's 404 and the route reads
 * nothing. Only where the deployment has the Predictions tab (`RXN_PREDICTIONS`): a row opens its event there. The page
 * and the route read it on the server on every request; the build writes the same word out
 * (`NEXT_PUBLIC_RXN_PREDICT_SCREENER`, `lib/network.ts`) so a link to the page is drawn only where it stands.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const PREDICT_SCREENER_FLAG = 'RXN_PREDICT_SCREENER';
export const PREDICT_SCREENER_PATH = '/predictions/screener';
export const PREDICT_SCREENER_API = '/api/predictions/screener';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment serves the prediction screener: on only when its word says on. */
export const predictScreenerOn = (env: Env = process.env): boolean => ON.has((env[PREDICT_SCREENER_FLAG] ?? '').trim().toLowerCase());
