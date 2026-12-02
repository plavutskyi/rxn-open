/**
 * The mouse in the pro order book: which order a button on a row means, by the scheme the person chose. Pure.
 *
 * `sides` is the scalper's habit — CScalp, Tiger.Trade, MetaScalp and ATAS all open with it: the left button buys and
 * the right button sells, on any row. A row the other side has not reached is a post-only limit at the row's price; a
 * row at or past the other side's best price — or any row with Shift held — goes at the market, at once, as those
 * terminals send it.
 *
 * `auto` is the book's first scheme: the left button places a limit on the side the row itself stands on (a buy at or
 * under the best bid, a sale at or over the best ask), Shift sends it at the market, and the right button cancels the
 * person's orders on the row.
 *
 * Every plan is still the engine's own (`ProPlan`): the same refusals (a book that is not fresh, the minimum), the same
 * sizes from the working size, the same rounding to the tick that never names a better price than the row.
 */

import type { DomSide } from "./dom.ts";
import { bookRefusal, clickPlan, crosses, sizeAt, type Column, type ProBook, type ProMarket, type ProPlan, type ProRefusal, type QuickSize } from "./prodom.ts";
import { priceOnTick, priceText } from "./tick.ts";

export const MOUSE_SCHEMES = ["sides", "auto"] as const;
export type MouseScheme = (typeof MOUSE_SCHEMES)[number];
/** The scheme a new book opens with: the one a scalper's hand already knows. */
export const MOUSE_DEFAULT: MouseScheme = "sides";

export const isMouseScheme = (value: unknown): value is MouseScheme => typeof value === "string" && (MOUSE_SCHEMES as readonly string[]).includes(value);

export type MouseButton = "left" | "right";

/** What a button means on a row: an order to plan (or its refusal), or the person's orders on the row cancelled. */
export type MouseMeans = Readonly<{ act: "order"; plan: ProPlan }> | Readonly<{ act: "cancel" }>;

const refuse = (reason: ProRefusal): ProPlan => ({ kind: "refuse", reason });
const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/**
 * An order on a side the button names, at a row: a post-only limit at the row's price where it would rest; at the market
 * where the other side already stands at the row or better, and with Shift. Sized by the working size at the price the
 * order meets.
 */
export function sidePlan(input: Readonly<{ side: DomSide; price: number; shift: boolean; book: ProBook | null; quick: QuickSize; market: ProMarket }>): ProPlan {
  const stale = bookRefusal(input.book);
  if (stale) return refuse(stale);
  const book = input.book as ProBook;
  if (book.bid === null && book.ask === null) return refuse("NO_BOOK");
  const { side } = input;
  const { kind, szDecimals } = input.market;
  if (!positive(input.price)) return refuse("NO_PRICE");
  /* Never better than the row: a buy rounds down, a sale up. */
  const on = priceOnTick(input.price, kind, szDecimals, side === "buy" ? "down" : "up");
  if (!positive(on)) return refuse("NO_PRICE");
  if (input.shift || crosses(side, on, book)) {
    /* At the market the order meets the other side's best: that is what its size is counted at. */
    const meets = side === "buy" ? book.ask : book.bid;
    if (!positive(meets)) return refuse("NO_PRICE");
    const sized = sizeAt(input.quick, meets, szDecimals);
    return sized ? { kind: "market", side, price: meets, size: sized.size, usd: sized.usd, reduceOnly: false } : refuse("MINIMUM");
  }
  const sized = sizeAt(input.quick, on, szDecimals);
  if (!sized) return refuse("MINIMUM");
  return { kind: "limit", side, price: priceText(on, kind, szDecimals), size: sized.size, usd: sized.usd };
}

/** What a button on a row means under a scheme. */
export function mouseMeans(input: Readonly<{ scheme: MouseScheme; button: MouseButton; price: number; column: Column; shift: boolean; book: ProBook | null; quick: QuickSize; market: ProMarket }>): MouseMeans {
  const { scheme, button, price, column, shift, book, quick, market } = input;
  if (scheme === "sides") return { act: "order", plan: sidePlan({ side: button === "left" ? "buy" : "sell", price, shift, book, quick, market }) };
  if (button === "right") return { act: "cancel" };
  return { act: "order", plan: clickPlan({ price, column, shift, book, quick, market }) };
}
