/**
 * The price grid of Hyperliquid, the one rule of the tick for every window of the desk — the order book, the clusters,
 * the tape — and for the testnet probe and `node --test`:
 *
 * - **a price** carries five significant figures, at most `6 − szDecimals` decimals on a perpetual (a HIP-3 market is a
 *   perpetual of its dex) and `8 − szDecimals` on spot; a whole number is always a price;
 * - **a step** is the tick at a price times a grouping (×1, ×2, ×5, ×10, ×25), kept as whole numbers (`Step`), and a row
 *   is a whole number of steps (its key);
 * - **the book** is grouped as the venue groups it: a bid on the step at or under its price, an ask at or over it; a
 *   print on the row of the level it took (`printRow`) — the book's volume columns and the clusters put it on one row.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { DomSide } from "./dom.ts";

export type ProKind = "perp" | "spot";

/** The most decimals a price may carry before the market's lot is taken off: a perpetual's six, spot's eight. */
export const PRICE_DECIMALS: Readonly<Record<ProKind, number>> = { perp: 6, spot: 8 };

/** The decimals Hyperliquid allows a price of this kind of market at all (the five-figure rule may allow fewer). */
export function maxDecimals(kind: ProKind, szDecimals: number): number {
  return Math.max(0, PRICE_DECIMALS[kind] - szDecimals);
}

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/**
 * The decimals a price at this level is written with, given the most a market allows: five significant figures within
 * that most; a whole number from five figures up — the venue takes any whole price.
 */
export function decimalsFor(price: number, most: number): number {
  const cap = Math.max(0, Math.floor(most));
  if (!positive(price)) return cap;
  return Math.min(cap, Math.max(0, 4 - Math.floor(Math.log10(price) + 1e-12)));
}

/** The decimals a price at this level is written with on a market of this kind and lot. */
export function priceDecimals(price: number, kind: ProKind, szDecimals: number): number {
  return decimalsFor(price, maxDecimals(kind, szDecimals));
}

/** The smallest step a price may take at this level, given the most decimals. `10 ** -d` is not the nearest double to 10⁻ᵈ in V8; one division is. */
export function tickFor(price: number, most: number): number {
  return 1 / 10 ** decimalsFor(price, most);
}

/** The smallest step a price may take at this level on a market of this kind and lot. */
export function tickAt(price: number, kind: ProKind, szDecimals: number): number {
  return 1 / 10 ** priceDecimals(price, kind, szDecimals);
}

function trim(text: string): string {
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

/**
 * A price on the market's grid: cut down, up, or to the nearest tick. Crossing a power of ten changes the tick, so the
 * price is placed again at the level it lands on, in the same direction.
 */
export function priceOnTick(price: number, kind: ProKind, szDecimals: number, way: "down" | "up" | "near" = "near"): number {
  if (!positive(price)) return 0;
  const place = (decimals: number) => {
    const factor = 10 ** decimals;
    const units = price * factor;
    const steps = way === "down" ? Math.floor(units + 1e-9) : way === "up" ? Math.ceil(units - 1e-9) : Math.round(units);
    return steps / factor;
  };
  const decimals = priceDecimals(price, kind, szDecimals);
  const on = place(decimals);
  const again = priceDecimals(on, kind, szDecimals);
  return again === decimals || on <= 0 ? on : place(again);
}

/** A price as the wire takes it: on the grid, no exponent, no trailing zeros. */
export function priceText(price: number, kind: ProKind, szDecimals: number, way: "down" | "up" | "near" = "near"): string {
  const on = priceOnTick(price, kind, szDecimals, way);
  if (!positive(on)) throw new Error("No price.");
  return trim(on.toFixed(priceDecimals(on, kind, szDecimals)));
}

/** Whether a price's text is one Hyperliquid takes for this market: whole numbers always; else five figures within the decimals. */
export function validPrice(text: string, kind: ProKind, szDecimals: number): boolean {
  if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(text) || !(Number(text) > 0)) return false;
  if (!text.includes(".")) return true;
  const [whole, fraction] = text.split(".") as [string, string];
  if (fraction.length > maxDecimals(kind, szDecimals)) return false;
  const digits = (whole === "0" ? fraction.replace(/^0+/, "") : whole + fraction).replace(/0+$/, "");
  return digits.length <= 5;
}

/* ---------------------------------------------------------------- the step -- */

/** The groupings of the tick a ladder offers, finest first. */
export const GROUPS = [1, 2, 5, 10, 25] as const;
export type Group = (typeof GROUPS)[number];

export function isGroup(value: unknown): value is Group {
  return typeof value === "number" && (GROUPS as readonly number[]).includes(value);
}

/** The next grouping up (`+1`, coarser) or down (`−1`, finer), held at either end. */
export function nextGroup(group: Group, direction: 1 | -1): Group {
  const at = Math.max(0, GROUPS.indexOf(group));
  return GROUPS[Math.min(GROUPS.length - 1, Math.max(0, at + direction))] as Group;
}

/**
 * A ladder's step, exactly: `units` of 10^−`decimals` — the tick at the price (a power of ten) times the grouping. Kept
 * as whole numbers so a row's price is one correctly rounded division, never a float's tail.
 */
export type Step = Readonly<{ units: number; decimals: number }>;

/** The step of a ladder at this price: the market's tick there times the grouping. */
export function stepAt(price: number, kind: ProKind, szDecimals: number, group: Group): Step | null {
  if (!positive(price) || !Number.isInteger(szDecimals) || szDecimals < 0) return null;
  return { units: group, decimals: priceDecimals(price, kind, szDecimals) };
}

/** A step as a number: `units × 10^−decimals`. */
export const stepSize = (step: Step): number => step.units / 10 ** step.decimals;

/** A row's price: its key times the step, exactly. */
export function rowPrice(key: number, step: Step): number {
  return (key * step.units) / 10 ** step.decimals;
}

/** A row's price as the ladder writes it, with the step's decimals. */
export function rowText(key: number, step: Step): string {
  return rowPrice(key, step).toFixed(step.decimals);
}

/**
 * The row a price stands on: a bid (and a buy of the person's) on the step at or under it, an ask (a sale) on the step at
 * or over it, and the nearest with no side — as the venue groups its book.
 */
export function rowOf(price: number, step: Step, side: DomSide | null = null): number {
  const units = (price * 10 ** step.decimals) / step.units;
  if (side === "buy") return Math.floor(units + 1e-7);
  if (side === "sell") return Math.ceil(units - 1e-7);
  return Math.round(units);
}



/**
 * A trade's price as a whole number of the market's finest units (10^−`decimals`), so the prints of a session add up
 * exactly at any step: a price with more decimals than the market's most never comes, a float's tail is rounded off.
 */
export function fineKey(price: number, decimals: number): number {
  return Math.round(price * 10 ** decimals);
}

/** The row of a step a print at a fine key stands on: a buy that lifted the ask on the row at or over it, a sale on the one at or under. */
export function rowOfFine(key: number, decimals: number, step: Step, side: DomSide): number {
  const per = step.units * 10 ** (decimals - step.decimals);
  if (!(per > 0) || decimals < step.decimals) return rowOf(key / 10 ** decimals, step, side);
  return side === "buy" ? Math.ceil(key / per - 1e-9) : Math.floor(key / per + 1e-9);
}

/**
 * The row of a step a print stands on — the one rule the book's columns, the clusters and the tape share: a buy (it
 * lifted the ask) on the row at or over its price, a sale (it hit the bid) on the row at or under it — as the venue groups
 * its book, so a print lands on the row of the level it took. At the market's own tick both are the print's price.
 */
export function printRow(price: number, step: Step, side: DomSide): number {
  const units = (price * 10 ** step.decimals) / step.units;
  return side === "buy" ? Math.ceil(units - 1e-7) : Math.floor(units + 1e-7);
}

