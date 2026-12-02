/**
 * The simple ticket: one amount and two buttons — «Buy NVDA for $50» — at 1×, isolated;
 * under the buttons, three lines: the most the order can lose, what it pays, and whether its exchange is shut. The ticket
 * counts the order — the trade tools' quote live, practice's own on paper — and this module turns what it counted into
 * the lines' figures: the one way for both, never kinder than the quote.
 *
 * - **The most it can lose.** An isolated order risks what it puts up and no more: at 1× the position's whole value. A
 *   gap — an exchange that opens far from where it shut — can fill past any stop, so the line says the bound, not the
 *   hope: the margin and what opening costs.
 * - **What stands on it.** The Guard stands ahead of a liquidation price and needs one (`guardPlace`). A long at 1× has
 *   none: its margin covers the whole price, so no stop is placed, and the ticket does not say one is. A short has one,
 *   near twice the price, and the Guard stands ahead of it as on every position (`simpleStands`).
 * - **What it pays.** Opening now, all in: the venue's fee, RXN's and what the book's depth adds for the size.
 * - Two buttons, one set of lines: both sides are counted and the dearer is said. A button opens only on lines counted
 *   (`simpleCounted`): all of it is seen before a signature.
 *
 * Pure, no imports: the live ticket, practice and `node --test` read the same figures.
 */

export const SIMPLE = {
  /** A dollar of position for a dollar put up: the most it can lose is what it puts up. */
  leverage: 1,
  margin: 'isolated',
  /**
   * The amounts one tap fills in, dollars. Not $10: at 1× a margin of $10 is cut to the market's lot and lands under the
   * venue's $10 order (NVDA at $180: 0.055 — $9.90), so its button could only refuse.
   */
  amounts: [25, 50, 100, 500],
  /**
   * The amount the ticket opens with — «Buy NVDA for $50»: the lines stand at once, and a first trade is the
   * button itself. Said on the button and in the field; changed by a tap or a key.
   */
  start: 50,
} as const;

/** Dollars rounded up to the cent: what is said to be lost or paid is never under what the quote counted. */
export function centUp(usd: number): number {
  return Math.ceil(usd * 100 - 1e-6) / 100 + 0;
}

/** One side's order as the ticket counted it. */
export type SimpleQuote = Readonly<{
  /** What the order puts up, dollars: its isolated margin. */
  margin: number;
  /** What opening costs now, all in, dollars; null while the book is not read. */
  cost: number | null;
  /** What the quote counts at risk: the margin (isolated), the loss at a stop, or the whole account (cross). */
  risk: 'margin' | 'stop' | 'account';
}>;

export type SimpleLines = Readonly<{
  /** The most the order can lose, dollars; null where it is not bounded by its margin, or not counted yet. */
  lose: number | null;
  /** What opening costs now, dollars; null until the book is read. */
  pay: number | null;
}>;

/**
 * The first two lines, from both sides' quotes: the dearer of each. An order that risks the account (cross margin) has
 * no bound to say, and the line waits; so does one whose cost is not known.
 */
export function simpleLines(quotes: readonly SimpleQuote[]): SimpleLines {
  const counted = quotes.filter((q) => Number.isFinite(q.margin) && q.margin > 0);
  if (counted.length === 0) return { lose: null, pay: null };
  const costs = counted.map((q) => q.cost);
  const known = costs.every((c): c is number => c !== null && Number.isFinite(c) && c >= 0);
  const pay = known ? centUp(Math.max(...costs)) : null;
  const bounded = counted.every((q) => q.risk === 'margin');
  const lose = known && bounded ? centUp(Math.max(...counted.map((q, i) => q.margin + costs[i]!))) : null;
  return { lose, pay };
}

/**
 * Whether the lines are counted, so that a button may open. The third line waits for nothing: the exchange's hours come
 * from the calendar, and where they are not known nothing is said.
 */
export function simpleCounted(lines: SimpleLines): boolean {
  return lines.lose !== null && lines.pay !== null;
}

export type SimpleWay = 'long' | 'short';

/** A side the ticket can open, and whether the Guard can stand on it. */
export type SimpleStand = Readonly<{ side: SimpleWay; guard: boolean }>;

/**
 * Whether a side at the ticket's terms has a liquidation price, the only thing the Guard stands ahead of. A long's price
 * can fall no further than zero: a margin of its whole value, which is 1×, is never used up. `isolatedLiquidationPrice`
 * says none, and `guardPlace` places nothing. A short's loss has no such floor.
 */
export function simpleLiquidates(side: SimpleWay): boolean {
  return side === 'short' || SIMPLE.leverage > 1;
}

/** What stands on each side the ticket can open. A button that closes a position opens nothing, so nothing is said of it. */
export function simpleStands(closes: SimpleWay | null = null): readonly SimpleStand[] {
  return (['long', 'short'] as const).filter((side) => side !== closes).map((side) => ({ side, guard: simpleLiquidates(side) }));
}

/** What opening costs on paper, all in: the fee, and what the book's depth adds to the value for the size. */
export function simpleOpenCost(fee: number, notional: number, slippageBps: number): number {
  return fee + (notional * slippageBps) / 10_000;
}

/** What a position held is worth to close whole: its size, either way, at the price now; 0 while no price is read. */
export function simpleCloseUsd(size: number, price: number | null): number {
  return price !== null && price > 0 ? Math.abs(size) * price : 0;
}

/**
 * Funding as a day of holding costs it: the hourly rate on the value, 24 times — positive, the side pays; negative, it
 * is paid. A long pays a positive rate and a short receives it. At today's rate: the rate moves every hour.
 */
export function holdingPerDay(side: 'long' | 'short', notional: number, hourlyRate: number): number | null {
  if (!Number.isFinite(notional) || !(notional > 0) || !Number.isFinite(hourlyRate)) return null;
  const paid = notional * hourlyRate * 24;
  return side === 'long' ? paid : -paid;
}
