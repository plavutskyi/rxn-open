/**
 * What a recorded history covers and where it has holes — so the page can
 * say «recorded since …» and «no data» instead of drawing a hole as zero.
 *
 * - A funding history is a chain of settlements: each one is due an interval
 *   after the one before. Where the next row comes later than that, the hours
 *   between are a gap: nothing was read for them, and nothing is assumed.
 * - A trade recording is a span the recorder listened through: from the first
 *   time it subscribed to the market, less every stretch it was not connected
 *   (each kept as a gap by the recorder itself).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HOUR_MS } from "./funding.ts";

/** A stretch without data: from (inclusive) to (exclusive), in ms. */
export type Gap = readonly [number, number];

/** The span a history covers, and its holes. `from` / `to` are null when nothing is recorded. */
export type Coverage = Readonly<{ from: number | null; to: number | null; gaps: readonly Gap[] }>;

/**
 * The holes in a chain of settlements, ascending. A settlement at `time` pays
 * for the interval that ends then — `[time − interval, time)`; where a row's
 * interval starts later than the row before it settled, the time between had
 * no settlement read. An interval that changed (8 h to 4 h) is no hole.
 */
export function settlementGaps(rows: readonly Readonly<{ time: number; intervalHours: number }>[]): readonly Gap[] {
  const out: Gap[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const start = rows[i - 1].time;
    const end = rows[i].time - rows[i].intervalHours * HOUR_MS;
    if (end > start) out.push([start, end]);
  }
  return out;
}

/** Hourly rows (Hyperliquid's): every hour that is missing between the first and the last. */
export function hourlyGaps(hours: readonly number[]): readonly Gap[] {
  return settlementGaps(hours.map((time) => ({ time, intervalHours: 1 })));
}

export function coverageOf(rows: readonly Readonly<{ time: number; intervalHours: number }>[]): Coverage {
  if (!rows.length) return { from: null, to: null, gaps: [] };
  const first = rows[0];
  const last = rows[rows.length - 1];
  /* A settlement at `time` pays for the interval that ends there: the history starts that interval earlier. */
  return { from: first.time - first.intervalHours * HOUR_MS, to: last.time, gaps: settlementGaps(rows) };
}

/** Gaps merged where they touch or overlap, ascending — empty ones dropped. */
export function mergeGaps(gaps: readonly Gap[]): readonly Gap[] {
  const sorted = gaps.filter(([from, to]) => to > from).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [from, to] of sorted) {
    const last = out.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

/** Milliseconds of `[from, to)` that a coverage has data for. */
export function coveredMs(coverage: Coverage, from: number, to: number): number {
  if (coverage.from === null || coverage.to === null || to <= from) return 0;
  const start = Math.max(from, coverage.from);
  const end = Math.min(to, coverage.to);
  if (end <= start) return 0;
  let missing = 0;
  for (const [gapFrom, gapTo] of mergeGaps(coverage.gaps)) missing += Math.max(0, Math.min(end, gapTo) - Math.max(start, gapFrom));
  return end - start - missing;
}

/** The share of a window `[to − windowMs, to)` that has data: 0 … 1. */
export function coveredShare(coverage: Coverage, windowMs: number, to: number): number {
  return windowMs > 0 ? coveredMs(coverage, to - windowMs, to) / windowMs : 0;
}

/** Gaps as they travel: `[from, to]` in whole hours since the epoch — a third of the bytes. */
export function packGaps(gaps: readonly Gap[]): readonly (readonly [number, number])[] {
  return gaps.map(([from, to]) => [Math.floor(from / HOUR_MS), Math.ceil(to / HOUR_MS)] as const);
}

export function unpackGaps(raw: unknown): readonly Gap[] {
  if (!Array.isArray(raw)) return [];
  const out: Gap[] = [];
  for (const entry of raw) {
    if (!Array.isArray(entry) || !Number.isInteger(entry[0]) || !Number.isInteger(entry[1]) || entry[1] <= entry[0] || entry[0] <= 0) continue;
    out.push([entry[0] * HOUR_MS, entry[1] * HOUR_MS]);
  }
  return mergeGaps(out);
}

/**
 * A coverage as the server sends it: the first and last hour and the holes,
 * in hours. `recorder` — read from what the collector wrote; `venue` — read
 * from the venue on demand and kept only for a while.
 */
export type WireCoverage = Readonly<{ source: "recorder" | "venue"; from: number | null; to: number | null; gaps: readonly (readonly [number, number])[] }>;

export function wireCoverage(source: WireCoverage["source"], coverage: Coverage): WireCoverage {
  return { source, from: coverage.from === null ? null : Math.floor(coverage.from / HOUR_MS), to: coverage.to === null ? null : Math.ceil(coverage.to / HOUR_MS), gaps: packGaps(coverage.gaps) };
}

export function readWireCoverage(raw: unknown): (Coverage & { source: WireCoverage["source"] }) | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as { source?: unknown; from?: unknown; to?: unknown; gaps?: unknown };
  if (value.source !== "recorder" && value.source !== "venue") return null;
  const hour = (n: unknown) => (Number.isInteger(n) && (n as number) > 0 ? (n as number) * HOUR_MS : null);
  return { source: value.source, from: hour(value.from), to: hour(value.to), gaps: unpackGaps(value.gaps) };
}
