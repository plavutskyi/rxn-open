/**
 * The switch of the event page's new parts, `RXN_PREDICT_EVENT`: on — `1`, `true`, `yes` or `on` in any case —
 * an event's page has its line of what is new, «Alert me» on its chance, and «Hedge with a perp» beside the buy where the
 * event follows a perp of Hyperliquid; alerts set are said while RXN is open. Off — unset, empty, `0`, `false`, `no`,
 * `off`, or any other word — the page is as it was, and no alert is watched. Read on the server (no build carries it) and
 * told to the page by `/api/predictions/event` (`app/api/predictions/event/route.ts`). Off wherever a deployment does
 * not name it.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

type Env = Readonly<Record<string, string | undefined>>;

export const PREDICT_EVENT_FLAG = 'RXN_PREDICT_EVENT';

const ON = new Set(['1', 'true', 'yes', 'on']);

/** Whether this deployment draws the event page's new parts: on only when its word says on. */
export const predictEventOn = (env: Env = process.env): boolean => ON.has((env[PREDICT_EVENT_FLAG] ?? '').trim().toLowerCase());
