/**
 * «Near a level» on the screener: how far a market's price stands from the nearest of its levels — the levels
 * the terminal's chart draws — and the cut a market stands in the pick by. Light on purpose: the screener loads it with
 * its page, while the reading of the levels themselves (`engine/hour-levels.ts`) comes only once the pick reads them.
 *
 * - **How far** (`nearestLevel`): from the price to the nearer edge of the level's band, % of the price, 0 inside the
 *   band; of two as near, the one touched more. The side says where the level stands.
 * - **The cut**: a market stands in the pick within `NEAR_LEVEL_PCT` of a level.
 * - **A thin market or a new one** — its hourly frame `thin` or `few` — has no levels, and stands in no such pick.
 *
 * A level is where the price did something, not a forecast: nothing here says what it will do next.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { FrameState, Level } from "./levels.ts";

/** How far from a level's band a price may stand for the market to stand in «Near a level», % of the price. */
export const NEAR_LEVEL_PCT = 2;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/**
 * The level nearest the price and how far it is, % of the price (0 inside its band); null with none. What the
 * screener's «Near a level» sorts by and an alert of a level waits for.
 */
export function nearestLevel<L extends LevelBand>(levels: readonly L[], price: number): Readonly<{ level: L; pct: number }> | null {
  if (!positive(price)) return null;
  let best: { level: L; pct: number } | null = null;
  for (const level of levels) {
    const gap = price > level.high ? price - level.high : price < level.low ? level.low - price : 0;
    const pct = (gap / price) * 100;
    if (!best || pct < best.pct || (pct === best.pct && level.touches > best.level.touches)) best = { level, pct };
  }
  return best;
}

/**
 * What of a level the screener measures by: its middle turn, its band and its touches — all a market's levels need to
 * carry to the screener, whether its page read them or RXN's server did (`lib/movers/levels-json.ts`).
 */
export type LevelBand = Pick<Level, "price" | "low" | "high" | "touches">;

/** A market's levels as the screener holds them: its hourly frame's state and every frame's levels joined. */
export type HourLevels = Readonly<{ state: FrameState; levels: readonly LevelBand[] }>;

export type NearLevel = Readonly<{
  /** From the price to the band's nearer edge, % of the price; 0 inside the band. */
  pct: number;
  /** Where the level stands: over the price, under it, or with the price in its band. */
  side: "above" | "below" | "at";
  /** The level's middle turn, and the band its touches lie in. */
  price: number;
  low: number;
  high: number;
  touches: number;
}>;

/** The level nearest the price, how far and on which side; null with no levels or no price. */
export function nearLevelOf(held: HourLevels | null | undefined, price: number | null | undefined): NearLevel | null {
  if (!held || held.state !== "ok" || typeof price !== "number") return null;
  const near = nearestLevel(held.levels, price);
  if (!near) return null;
  const side = near.pct === 0 ? "at" : near.level.price > price ? "above" : "below";
  return { pct: near.pct, side, price: near.level.price, low: near.level.low, high: near.level.high, touches: near.level.touches };
}
