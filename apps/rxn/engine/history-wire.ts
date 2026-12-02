/**
 * The recorded history as the page receives it, read strictly: an entry of
 * another shape is left out, never turned into a zero. The server side writes
 * it in `history-read.ts`; the page reads it here.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HOUR_MS } from "./funding.ts";
import { readWireCoverage, type Coverage } from "./history-coverage.ts";
import { isFundingVenue, type FundingVenue, type SettledRate } from "./history-venues.ts";

/** What a history covers and where it came from: the collector's database, or the venue read on demand. */
export type HistoryCoverage = Coverage & Readonly<{ source: "recorder" | "venue" }>;

/** A venue's recorded history of a market: settled rates with their intervals, what is covered, the rate running now. */
export type VenueRecord = Readonly<{
  venue: FundingVenue;
  symbol: string | null;
  rows: readonly SettledRate[];
  coverage: HistoryCoverage | null;
  current: Readonly<{ rate: number; intervalHours: number; next: number | null; at: number }> | null;
}>;

/** Every venue's rate running now, per market: `[rate per its interval, interval hours, next settlement]`. */
export type RecordedRates = Readonly<Record<string, Readonly<Partial<Record<FundingVenue, readonly [number, number, number | null]>>>>>;

const INTERVALS: readonly unknown[] = [1, 2, 4, 8];
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** `op=venues`: `recording` — whether the site has the collector's database at all. */
export function readVenues(body: unknown, coin: string): Readonly<{ recording: boolean; venues: readonly VenueRecord[] }> | null {
  if (!body || typeof body !== "object") return null;
  const value = body as { coin?: unknown; recording?: unknown; venues?: unknown };
  if (value.coin !== coin || typeof value.recording !== "boolean" || !Array.isArray(value.venues)) return null;
  const venues: VenueRecord[] = [];
  for (const raw of value.venues) {
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as { venue?: unknown; symbol?: unknown; rows?: unknown; coverage?: unknown; current?: unknown };
    if (!isFundingVenue(entry.venue) || venues.some((kept) => kept.venue === entry.venue)) continue;
    const rows: SettledRate[] = [];
    for (const row of Array.isArray(entry.rows) ? entry.rows : []) {
      if (!Array.isArray(row) || !Number.isInteger(row[0]) || row[0] <= 0 || !finite(row[1]) || !INTERVALS.includes(row[2])) continue;
      rows.push({ time: row[0] * HOUR_MS, rate: row[1], intervalHours: row[2] });
    }
    const current = entry.current && typeof entry.current === "object" ? (entry.current as { rate?: unknown; intervalHours?: unknown; next?: unknown; at?: unknown }) : null;
    venues.push({
      venue: entry.venue,
      symbol: typeof entry.symbol === "string" ? entry.symbol : null,
      rows: rows.sort((a, b) => a.time - b.time),
      coverage: readWireCoverage(entry.coverage),
      current: current && finite(current.rate) && INTERVALS.includes(current.intervalHours) && finite(current.at) ? { rate: current.rate, intervalHours: current.intervalHours as number, next: finite(current.next) ? current.next : null, at: current.at } : null,
    });
  }
  return { recording: value.recording, venues };
}

/** `op=rates`. */
export function readRates(body: unknown): Readonly<{ recording: boolean; at: number | null; rows: RecordedRates }> | null {
  if (!body || typeof body !== "object") return null;
  const value = body as { recording?: unknown; at?: unknown; rows?: unknown };
  if (typeof value.recording !== "boolean" || !value.rows || typeof value.rows !== "object" || Array.isArray(value.rows)) return null;
  const rows: Record<string, Partial<Record<FundingVenue, readonly [number, number, number | null]>>> = {};
  for (const [coin, venues] of Object.entries(value.rows as Record<string, unknown>)) {
    if (!venues || typeof venues !== "object") continue;
    for (const [venue, raw] of Object.entries(venues as Record<string, unknown>)) {
      if (!isFundingVenue(venue) || !Array.isArray(raw) || !finite(raw[0]) || !INTERVALS.includes(raw[1])) continue;
      (rows[coin] ??= {})[venue] = [raw[0], raw[1] as number, finite(raw[2]) ? raw[2] : null];
    }
  }
  const at = typeof value.at === "string" ? Date.parse(value.at) : Number.NaN;
  return { recording: value.recording, at: Number.isFinite(at) ? at : null, rows };
}

/**
 * A venue's average per-hour rate over the last `windowHours`: every rate
 * paid divided by every hour it paid for — so an 8-hour rate weighs eight
 * hours. With how many settlements stand behind it; null with none.
 */
export function averageHourly(rows: readonly SettledRate[], windowHours: number, now: number): Readonly<{ hourly: number; settlements: number; hours: number }> | null {
  const from = now - windowHours * HOUR_MS;
  let paid = 0;
  let hours = 0;
  let settlements = 0;
  for (const row of rows) {
    if (row.time <= from || row.time > now) continue;
    paid += row.rate;
    hours += row.intervalHours;
    settlements += 1;
  }
  return settlements ? { hourly: paid / hours, settlements, hours } : null;
}
