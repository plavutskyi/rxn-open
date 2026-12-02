import { HOUR_MS } from '../../engine/movers.ts';
import type { FrameState } from '../../engine/levels.ts';
import type { HourLevels, LevelBand } from '../../engine/near-level.ts';
import { hoursUntil } from './day.ts';

/**
 * The levels of the screener's «Near a level» as RXN's server keeps them and the page takes them, written once
 * for both sides: one market as the store holds it (`packLevels`), every market the store holds in one answer
 * (`levelsTextOf`, `/api/movers/levels`), and that answer as the page reads it (`parseLevels`). Light on purpose — no
 * levels' code, no store: the screener's page loads it with its own code.
 *
 * - **As of the read.** A market's levels are counted by the server as of when it read the market's hours (`at`), the
 *   candle then being built never taken for a closed one — the rule the page keeps for its own reads (`hours-pick.ts`).
 * - **An hour past their own** (`storeKeeps`): the server reads every market once an hour, spread over the hour, so a
 *   market read at 10:40 is read again some time after 11:00 — till then its levels stand, an hour's candle short at
 *   most. Past that (`LEVELS_GRACE_MS` after the hour it was read in closed) a copy is no copy: the job that keeps the
 *   store is behind, and the page reads that market itself.
 * - **What the screener measures by**: each level's middle turn, band and touches (`LevelBand`) — nothing else of a
 *   level travels.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const LEVELS_PATH = '/api/movers/levels';

/** How long past the end of the hour it was read in a market's levels from the store still stand, ms. */
export const LEVELS_GRACE_MS = HOUR_MS;

/** How long the CDN keeps the store's answer: the job reads a few markets a minute, and every level stands an hour more. */
export const LEVELS_KEEP_S = 300;

/** The store's answer as the CDN keeps it. */
export const LEVELS_CACHE = `public, max-age=0, s-maxage=${LEVELS_KEEP_S}, stale-while-revalidate=${LEVELS_KEEP_S}`;

/** Whether a market's levels read at `at` still stand at `now`: till an hour past the end of the hour they were read in. */
export const storeKeeps = (at: number, now: number): boolean => Number.isFinite(at) && at > 0 && now < hoursUntil(at) + LEVELS_GRACE_MS;

/** A market's levels read at `at`, as the store holds them: `{"at":…,"s":"ok","l":[[price,low,high,touches],…]}`. */
export function packLevels(levels: HourLevels, at: number): string {
  return JSON.stringify({ at, s: levels.state, l: levels.levels.map((l) => [l.price, l.low, l.high, l.touches]) });
}

const STATES: readonly FrameState[] = ['ok', 'few', 'thin'];
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** One market as the store holds it: its levels and when they were read; null for anything that is not that. */
export function unpackLevels(raw: unknown): Readonly<{ at: number; levels: HourLevels }> | null {
  if (!raw || typeof raw !== 'object') return null;
  const { at, s, l } = raw as { at?: unknown; s?: unknown; l?: unknown };
  if (!finite(at) || at <= 0 || !STATES.includes(s as FrameState) || !Array.isArray(l)) return null;
  const levels: LevelBand[] = [];
  for (const row of l) {
    if (!Array.isArray(row) || row.length !== 4 || !row.every(finite)) return null;
    const [price, low, high, touches] = row as [number, number, number, number];
    if (!(low <= price && price <= high) || touches < 0) return null;
    levels.push({ price, low, high, touches });
  }
  // A thin market or a new one has no levels, whatever it carried.
  return { at, levels: { state: s as FrameState, levels: s === 'ok' ? levels : [] } };
}

/**
 * The store's answer: when it was served, and every market whose levels still stand at `now` — each exactly as the store
 * keeps it (`entries`: market → its packed levels), so no market is read and written again to serve it.
 */
export function levelsTextOf(entries: Iterable<readonly [string, string]>, now: number): string {
  const kept: string[] = [];
  for (const [coin, text] of entries) {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      continue;
    }
    const got = unpackLevels(raw);
    if (got && storeKeeps(got.at, now)) kept.push(`${JSON.stringify(coin)}:${text}`);
  }
  return `{"at":${now},"m":{${kept.join(',')}}}`;
}

export type StoredLevels = Readonly<{ at: number; levels: HourLevels }>;

/**
 * The store's answer as the page reads it: every market whose levels still stand by the page's clock (`now`) — or
 * `none`, where the server says it keeps no store (a deployment without the project's Redis, a store that does not
 * answer) and the page reads every market as it would without one; null for anything else.
 */
export function parseLevels(raw: unknown, now: number): Readonly<{ kind: 'levels'; markets: ReadonlyMap<string, StoredLevels> }> | Readonly<{ kind: 'none' }> | null {
  if (!raw || typeof raw !== 'object') return null;
  const { m, refused } = raw as { m?: unknown; refused?: unknown };
  if (typeof refused === 'string') return { kind: 'none' };
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const markets = new Map<string, StoredLevels>();
  for (const [coin, value] of Object.entries(m as Record<string, unknown>)) {
    const got = unpackLevels(value);
    if (got && storeKeeps(got.at, now)) markets.set(coin, got);
  }
  return { kind: 'levels', markets };
}

/**
 * Whether a market's hours read at `at` are to be read again at `now`: once the hour they were read in has closed — and
 * those the store gave (`stored`), only an hour later still: its job reads them again meanwhile, and the page asks it.
 */
export const hoursStale = (at: number, now: number, stored: boolean): boolean => now >= hoursUntil(at) + (stored ? LEVELS_GRACE_MS : 0);

/** Of the store's markets, the ones to take: those read later than the hours the page holds (`had`), or never read by it. */
export function newerStored(markets: ReadonlyMap<string, StoredLevels>, had: (coin: string) => number | undefined): [string, StoredLevels][] {
  return [...markets].filter(([coin, kept]) => {
    const at = had(coin);
    return at === undefined || at < kept.at;
  });
}
