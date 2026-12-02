/**
 * What the site reads of the recorded history: Hyperliquid's settled hours of a
 * market, the other venues' settled rates with their intervals, and every
 * venue's rate for the period running now — each with what it covers.
 *
 * The site never writes here and never reads a venue for it: without
 * `PERPS_HISTORY_DATABASE_URL` (a role that can only read) there is no reader,
 * and the page says the other venues' history is not recorded — never a zero.
 */

import { HOUR_MS, type FundingHour } from "./funding.ts";
import { coverageOf, wireCoverage, type Coverage, type WireCoverage } from "./history-coverage.ts";
import { READER_TABLES, postgresHistoryStore } from "./history-postgres.ts";
import type { CurrentRow, HistoryStore } from "./history-store.ts";
import { FUNDING_VENUES, type FundingVenue } from "./history-venues.ts";

const DAYS_90 = 90 * 24 * HOUR_MS;
/** The other venues: the page counts 30 days, so a little more is sent. */
const DAYS_31 = 31 * 24 * HOUR_MS;
/** Hyperliquid's hours from the recorder are used while its newest hour is the last or the one before — else the venue is read. */
const FRESH_MS = HOUR_MS + 30 * 60_000;
/** …and only when the recorder holds as much as the venue gives on demand: else the page would show less than it can. */
const FULL_MS = 89 * 24 * HOUR_MS;
/** A current rate read longer ago than this is no longer current: a venue that stopped answering, a market no longer matched. */
const CURRENT_FRESH_MS = 30 * 60_000;
/** A venue's history whose next settlement is this late is behind: the time since is a gap, not «no gaps». */
const LATE_MS = HOUR_MS;

/** A history that stopped: from its last settlement to now, nothing was read. */
function withTail(coverage: Coverage, lastInterval: number, now: number): Coverage {
  if (coverage.to === null || now - coverage.to <= lastInterval * HOUR_MS + LATE_MS) return coverage;
  return { ...coverage, gaps: [...coverage.gaps, [coverage.to, Math.floor(now / HOUR_MS) * HOUR_MS]] };
}
/** Every venue's current rates are read once a minute per instance, whoever asks. */
const CURRENT_MS = 60_000;

/** A settled rate as it travels: `[hour index, rate per its interval, interval hours]`. */
export type PackedSettled = readonly [number, number, number];

export type VenueHistory = Readonly<{
  venue: FundingVenue;
  symbol: string | null;
  rows: readonly PackedSettled[];
  coverage: WireCoverage;
  /** The rate for the period running now, as the collector last read it. */
  current: Readonly<{ rate: number; intervalHours: number; next: number | null; at: number }> | null;
}>;

export type HistoryReader = Readonly<{
  /** Hyperliquid's settled hours of the last 90 days from the recorder — null when the recorder is not there or behind. */
  hyperliquid(coin: string, now: number): Promise<Readonly<{ hours: readonly FundingHour[]; coverage: WireCoverage }> | null>;
  /** The other venues' settled rates of the last 90 days and their current rates — every venue, recorded or not. */
  venues(coin: string, now: number): Promise<readonly VenueHistory[]>;
  /** Every venue's rate for the period running now, per market: `{ coin: { venue: [rate, interval hours, next] } }`. */
  current(now: number): Promise<Readonly<{ at: number | null; rows: Readonly<Record<string, Readonly<Partial<Record<FundingVenue, readonly [number, number, number | null]>>>>> }>>;
}>;

export function readerOver(store: HistoryStore): HistoryReader {
  let current: Readonly<{ at: number; rows: readonly CurrentRow[] }> | null = null;
  let currentLoad: Promise<readonly CurrentRow[]> | null = null;
  const readCurrent = async (now: number): Promise<readonly CurrentRow[]> => {
    if (current && now - current.at < CURRENT_MS) return current.rows;
    currentLoad ??= store.readCurrent().finally(() => {
      currentLoad = null;
    });
    const rows = (await currentLoad).filter((row) => now - row.at < CURRENT_FRESH_MS);
    current = { at: now, rows };
    return rows;
  };

  return {
    async hyperliquid(coin, now) {
      const checkpoint = await store.readCheckpoint("funding", "hyperliquid", coin);
      if (!checkpoint?.lastTime || now - checkpoint.lastTime > FRESH_MS || checkpoint.coveredFrom === null || checkpoint.coveredFrom > now - FULL_MS) return null;
      const rows = await store.readFunding("hyperliquid", coin, now - DAYS_90);
      if (!rows.length) return null;
      return {
        hours: rows.map((row) => ({ hour: row.time, rate: row.rate, premium: null })),
        coverage: wireCoverage("recorder", coverageOf(rows)),
      };
    },

    async venues(coin, now) {
      const live = (await readCurrent(now)).filter((row) => row.coin === coin);
      return Promise.all(
        FUNDING_VENUES.filter((venue) => venue !== "hyperliquid").map(async (venue): Promise<VenueHistory> => {
          const rows = await store.readFunding(venue, coin, now - DAYS_31);
          const row = live.find((entry) => entry.venue === venue) ?? null;
          const checkpoint = await store.readCheckpoint("funding", venue, coin);
          /* «Since» is where the recording starts, not where this answer's month does. */
          const coverage = coverageOf(rows);
          const since = coverage.from === null ? null : Math.min(coverage.from, checkpoint?.coveredFrom ?? coverage.from);
          /* Late is measured against the slower of the last interval and the one the venue pays at now. */
          const interval = Math.max(rows.at(-1)?.intervalHours ?? 8, row?.intervalHours ?? 0);
          return {
            venue,
            symbol: row?.symbol ?? rows.at(-1)?.symbol ?? null,
            rows: rows.map((entry) => [Math.round(entry.time / HOUR_MS), entry.rate, entry.intervalHours] as const),
            /* A history the collector no longer reaches (the venue dropped the market) ends where it ends: `to` says when. */
            coverage: wireCoverage("recorder", withTail({ ...coverage, from: since }, interval, now)),
            current: row ? { rate: row.rate, intervalHours: row.intervalHours, next: row.next, at: row.at } : null,
          };
        }),
      );
    },

    async current(now) {
      const rows = await readCurrent(now);
      const out: Record<string, Partial<Record<FundingVenue, readonly [number, number, number | null]>>> = {};
      let at: number | null = null;
      for (const row of rows) {
        (out[row.coin] ??= {})[row.venue] = [row.rate, row.intervalHours, row.next];
        at = at === null ? row.at : Math.max(at, row.at);
      }
      return { at, rows: out };
    },
  };
}

/**
 * The site's reader, or null when the history database is not given to the
 * site. One per instance. A connection string that is not one is said in the
 * log and taken as no database — every other answer of the API still works.
 */
export function historyReader(env: Readonly<Record<string, string | undefined>>): HistoryReader | null {
  const url = env.PERPS_HISTORY_DATABASE_URL?.trim();
  if (!url) return null;
  try {
    return readerOver(postgresHistoryStore(url, { max: 2, tables: READER_TABLES }));
  } catch (error) {
    console.error("history reader: PERPS_HISTORY_DATABASE_URL is unusable", String(error));
    return null;
  }
}
