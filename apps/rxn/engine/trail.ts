/**
 * RXN's own trailing stop: the position's protective stop — an ordinary reduce-only stop at the market that carries
 * RXN's builder — kept a set distance behind the best price the position has seen, and moved by the page while its tab
 * is open. Hyperliquid's own trailing-stop action has no builder field. With the tab closed the last stop stays on
 * Hyperliquid where it was: it still protects the position, it no longer follows the price.
 *
 * - **Where it stands** (`trailPlace`): `pct` percent from the best price — below it for a long, above it for a short —
 *   on Hyperliquid's price grid, rounded away from the price: never nearer than the distance asked.
 * - **When it moves** (`trailNext`): only up for a long and only down for a short — a stop is never loosened; only once
 *   the new place gains at least `TRAIL_MOVE_SHARE` of the distance at the stop; never nearer to the price now than `TRAIL_CLEAR` of
 *   it (a stop there fires on the next tick) — where the distance asked would put it nearer, it goes to the nearest place
 *   clear of the price instead, so a stop never waits unseen behind a price that came back; at most once in
 *   `TRAIL_MOVE_EVERY_MS`. A stop that no longer covers the
 *   position — the position grew or shrank — is placed again at its size, at the same place or a better one.
 * - **What a move costs**: the new stop is placed first and the old one taken off after, so the position is never
 *   without one — two of Hyperliquid's requests (`TRAIL_MOVE_WEIGHT`). The moves keep to `TRAIL_WEIGHT_PER_MINUTE` a
 *   minute, and never reach into the address's requests kept for the Guard and Panic (`requestsLeft`, read by the
 *   caller above that reserve). With the budget spent the stop stays where it stands, and the run says so.
 * - **From an activation price** (optional): no stop until the best price reaches it, as Hyperliquid's trailing stop.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { wirePrice } from "./market.ts";
import { priceStep } from "./price-step.ts";

export type TrailSide = "long" | "short";

/** The narrowest and the widest distance, in percent: nearer than the room kept from the price (`TRAIL_CLEAR`) with a step to spare, a tick fires it; past half the price it protects nothing. */
export const TRAIL_MIN_PCT = 0.3;
export const TRAIL_MAX_PCT = 50;
/** A move goes only once the stop gains at least this share of the distance: a stop follows the price, it does not chase every tick. */
export const TRAIL_MOVE_SHARE = 0.1;
/** The fewest milliseconds between two moves. */
export const TRAIL_MOVE_EVERY_MS = 5_000;
/** A stop is never placed nearer to the price now than this share of it — the Guard's own room. */
export const TRAIL_CLEAR = 0.002;
/** A move is a new stop and a cancel of the old one; the first stop is one order. */
export const TRAIL_MOVE_WEIGHT = 2;
export const TRAIL_PLACE_WEIGHT = 1;
/** What the moves may spend of Hyperliquid's requests in a minute: six moves. */
export const TRAIL_WEIGHT_PER_MINUTE = 12;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Why a distance is not one a trailing stop takes; null when it is. */
export function trailProblem(pct: number | null | undefined): "PCT" | null {
  return positive(pct) && pct >= TRAIL_MIN_PCT && pct <= TRAIL_MAX_PCT ? null : "PCT";
}

/** The best price a position has seen: the highest for a long, the lowest for a short. */
export function trailBest(side: TrailSide, best: number | null, price: number | null): number | null {
  if (!positive(price)) return positive(best) ? best : null;
  if (!positive(best)) return price;
  return side === "long" ? Math.max(best, price) : Math.min(best, price);
}

/** A price on Hyperliquid's grid, rounded away from the price a position's stop guards: down for a long, up for a short. */
function awayOnGrid(side: TrailSide, raw: number, szDecimals: number): number | null {
  if (!positive(raw)) return null;
  const step = priceStep(raw, szDecimals);
  if (!(step > 0)) return null;
  const onGrid = side === "long" ? Math.floor(raw / step + 1e-9) * step : Math.ceil(raw / step - 1e-9) * step;
  return positive(onGrid) ? Number(wirePrice(onGrid, szDecimals)) : null;
}

/** Where the stop stands for this best price: `pct` from it against the position, on the grid away from the price. */
export function trailPlace(side: TrailSide, best: number | null, pct: number, szDecimals: number): number | null {
  if (!positive(best) || trailProblem(pct)) return null;
  return awayOnGrid(side, best * (1 + ((side === "long" ? -1 : 1) * pct) / 100), szDecimals);
}

/** What the run's moves spent of Hyperliquid's requests in the minute before `now`: each entry is a request sent. */
export function trailWeight(sent: readonly number[], now: number): number {
  return sent.filter((at) => now - at < 60_000 && at <= now).length;
}

export type TrailInput = Readonly<{
  /** The position's side; null — no position: the stop fired, or it was closed. */
  side: TrailSide | null;
  /** Coins the position holds now, and coins the run's stop stands for (null — no stop of its own yet). */
  held: number;
  stopSize: number | null;
  pct: number;
  /** The best price seen since the run began. */
  best: number | null;
  /** The price a trigger fires on (the mark) and the middle of the book: the stop stays clear of both. */
  mark: number | null;
  mid: number | null;
  /** The run's stop now; null before its first. */
  stop: number | null;
  activation: number | null;
  lastMoveAt: number | null;
  /** When the run sent each of its requests: the minute's weight is counted from them. */
  sent: readonly number[];
  now: number;
  szDecimals: number;
  /** The address's requests left above the reserve kept for the Guard and Panic; null — not read. */
  requestsLeft: number | null;
}>;

export type TrailStep =
  /** No stop of its own yet: place one at `trigger`. */
  | Readonly<{ kind: "place"; trigger: number }>
  /** Place the stop anew at `trigger` (and at the position's size), then take the one at `from` off. */
  | Readonly<{ kind: "move"; trigger: number; from: number }>
  | Readonly<{ kind: "wait"; why: "ACTIVATION" | "SMALL" | "NEAR" | "PACE" | "WEIGHT" | "NO_PRICE" | "BUDGET_UNREAD" }>
  /** The position is gone: the stop fired, or the position was closed. */
  | Readonly<{ kind: "done"; code: "FLAT" }>
  /** The run cannot go on: the address's requests are spent down to the reserve, or the distance is no distance. */
  | Readonly<{ kind: "stop"; code: "BUDGET" | "PCT" }>;

/** What a trailing run does now. */
export function trailNext(input: TrailInput): TrailStep {
  const { side, pct, best, stop, now, szDecimals } = input;
  if (side === null || !(input.held > 0)) return { kind: "done", code: "FLAT" };
  if (trailProblem(pct)) return { kind: "stop", code: "PCT" };
  const prices = [input.mark, input.mid].filter(positive);
  if (!positive(best) || prices.length === 0) return { kind: "wait", why: "NO_PRICE" };
  if (input.activation !== null && positive(input.activation) && stop === null && (side === "long" ? best < input.activation : best > input.activation)) return { kind: "wait", why: "ACTIVATION" };
  const target = trailPlace(side, best, pct, szDecimals);
  if (target === null) return { kind: "wait", why: "NO_PRICE" };
  /* Positions and stops are whole lots: a lot apart is another size. */
  const resize = stop !== null && input.stopSize !== null && Math.round(Math.abs(input.stopSize - input.held) * 10 ** szDecimals) >= 1;
  /* The nearest place clear of the price now — the nearer of the mark and the middle, with room — on the grid away from it. */
  const clear = awayOnGrid(side, side === "long" ? Math.min(...prices) * (1 - TRAIL_CLEAR) : Math.max(...prices) * (1 + TRAIL_CLEAR), szDecimals);
  if (clear === null) return { kind: "wait", why: "NO_PRICE" };
  const tooNear = (at: number) => (side === "long" ? at > clear : at < clear);
  let want: number;
  if (stop === null) want = tooNear(target) ? clear : target;
  else if (resize) {
    /* The best of the place now and the one it stands at: a resize never loosens the stop. */
    want = side === "long" ? Math.max(target, stop) : Math.min(target, stop);
    if (tooNear(want)) want = side === "long" ? Math.max(clear, stop) : Math.min(clear, stop);
    if (tooNear(want)) return { kind: "wait", why: "NEAR" };
  } else {
    want = tooNear(target) ? clear : target;
    const gain = side === "long" ? want - stop : stop - want;
    const least = Math.max(priceStep(stop, szDecimals), (stop * pct * TRAIL_MOVE_SHARE) / 100);
    if (gain < least - 1e-12) return { kind: "wait", why: want === target ? "SMALL" : "NEAR" };
  }
  if (stop !== null && input.lastMoveAt !== null && now - input.lastMoveAt < TRAIL_MOVE_EVERY_MS) return { kind: "wait", why: "PACE" };
  const cost = stop === null ? TRAIL_PLACE_WEIGHT : TRAIL_MOVE_WEIGHT;
  if (trailWeight(input.sent, now) + cost > TRAIL_WEIGHT_PER_MINUTE) return { kind: "wait", why: "WEIGHT" };
  if (input.requestsLeft === null) return { kind: "wait", why: "BUDGET_UNREAD" };
  if (input.requestsLeft < cost) return { kind: "stop", code: "BUDGET" };
  return stop === null ? { kind: "place", trigger: want } : { kind: "move", trigger: want, from: stop };
}
