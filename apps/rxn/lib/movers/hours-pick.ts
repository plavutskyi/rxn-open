import { candlesOf } from '../../engine/backtest.ts';
import { hourLevels } from '../../engine/hour-levels.ts';
import type { HourLevels } from '../../engine/near-level.ts';
import { hoursUntil } from './day.ts';

/**
 * The levels of the screener's «Near a level» from the venue's answer of a market's hours — the part of the
 * pick that carries the levels' own code, so the screener's page loads it only once the pick reads hours
 * (`lib/movers/feed.ts`, a dynamic import): without levels on the chart, never.
 *
 * Relative imports only: `node --test` imports this module directly.
 */
export const levelsOfHours = (raw: unknown, now: number): HourLevels => hourLevels(candlesOf(raw) ?? [], now);

/** After hours whose hour had already closed when they came, how long before the market's hours are asked again, ms. */
export const HOURS_AGAIN_MS = 30_000;

export type KeptHours = Readonly<{ levels: HourLevels; at: number; againAt: number | null }>;

/** An answer older than the hours the page keeps: let go, its market asked again only at `againAt`. */
export type LetGoHours = Readonly<{ levels: null; againAt: number }>;

/**
 * A market's hours as the page keeps them, read at `at` — when RXN's server read them (its answer's own time, however
 * long the CDN kept the answer), or when the page itself asked the venue — and come at `now` by the page's clock:
 *
 * - **The levels as of `at`**, so the candle being built then is never counted closed: an answer read at 10:30 and served
 *   by the CDN till 11:00:15 never takes the half-made 10:00 candle for a whole one, whenever it comes.
 * - **Fresh till their own hour closes** (`hoursUntil(at)`), never the hour after: the page keeps `at` and reads the
 *   market again once it has gone by.
 * - **Come too late** — their hour closed by this clock already (the CDN's last copy of the hour before, a clock a little
 *   ahead) — they are kept all the same, and asked again only `HOURS_AGAIN_MS` on (`againAt`): never at once, which would
 *   only bring the same copy back.
 *
 * - **Older than the hours the page keeps** (`had`, read later — the page's own ask of the venue, say, while the CDN
 *   still keeps the server's copy of the hour) — let go (`levels: null`), and the market asked again only
 *   `HOURS_AGAIN_MS` on: asked at once, the CDN would bring the same copy back, ask after ask, till its copy runs out
 *   by the server's clock — seconds or minutes, with a page clock ahead.
 */
export function hoursKept(raw: unknown, at: number, now: number, had?: number): KeptHours | LetGoHours {
  if (had !== undefined && had > at) return { levels: null, againAt: now + HOURS_AGAIN_MS };
  return { levels: levelsOfHours(raw, at), at, againAt: now >= hoursUntil(at) ? now + HOURS_AGAIN_MS : null };
}
