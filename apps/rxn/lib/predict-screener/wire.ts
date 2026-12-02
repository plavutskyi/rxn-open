/**
 * What RXN's server answers the prediction screener (`/api/predictions/screener`): one read of Hyperliquid's
 * outcome markets for every visitor, each row the facts the engine needs (`engine/outcome-screen.ts`) and the words a row
 * shows. Prices are of the first side (Yes, or the first of two named sides) on the outcome's merged book, 0–1 a share.
 *
 * Pure types and one guard. Relative imports only: `node --test` imports this module directly.
 */

import type { ScreenClass } from '../../engine/outcome-screen.ts';

export type WireRow = Readonly<{
  /** The first side's coin (`#` and `10 · outcome`): the row's key, and the book it is priced by. */
  key: string;
  /** The event the row opens: `o<outcome>` for a lone outcome, `q<question>` for a question. */
  event: string;
  title: string;
  /** The words under the title: a contest's competition and stage; null where there are none. */
  sub: string | null;
  /** The outcome's own name within a question (a team, a bucket, «Other»); null for a lone outcome. */
  leg: string | null;
  sides: readonly [string, string];
  coins: readonly [string, string];
  /** Two named sides (two teams), not Yes and No. */
  named: boolean;
  cls: ScreenClass;
  /** The coin a crypto or market event follows («BTC», «xyz:SP500»), for its picture; null for any other. */
  underlying: string | null;
  /** Scheduled start of a sports contest (ms); null for price/rate events. */
  startsAt?: number | null;
  closesAt: number | null;
  /** The venue's day: its middle, its price a day ago, the dollars traded. */
  dayMid: number | null;
  prevDay: number | null;
  volume: number | null;
  /** The chance an hour ago, and the usual day's dollars — null until the server has read enough of the market. */
  hourAgo: number | null;
  usual: number | null;
  /** The chance over the last day, evenly spaced, oldest first, without now; empty until read. */
  spark: readonly number[];
  /** The book as the server last read it: best bid and ask, the dollars a buy of each side passes within 1%, and when. */
  bid: number | null;
  ask: number | null;
  passes: readonly [number | null, number | null];
  bookAt: number | null;
  /** An «above a level at a time» event: its perp, the level, and the chance the perp's price and volatility imply. */
  price: Readonly<{ perp: string; level: number; model: number | null }> | null;
}>;

export type ScreenWire = Readonly<{
  /** When the server read the venue (ms, the server's clock). */
  at: number;
  rows: readonly WireRow[];
}>;

/** The route's answer read back: the snapshot, or null when it is not one. */
export function wireOf(body: unknown): ScreenWire | null {
  const b = body as { at?: unknown; rows?: unknown } | null;
  if (!b || typeof b.at !== 'number' || !Array.isArray(b.rows)) return null;
  return { at: b.at, rows: (b.rows as unknown[]).filter((r): r is WireRow => !!r && typeof (r as WireRow).key === 'string' && typeof (r as WireRow).event === 'string') };
}
