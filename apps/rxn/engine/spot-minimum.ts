/**
 * The least an order in dollars can be on a spot pair. Hyperliquid's $10 minimum is counted on the size cut to the coin's
 * lot, at the price the order names — for a market order that is the furthest price, with room past the book — so dollars
 * at or over $10 can still fall under it: a coarse lot cuts the size (0.06 HYPE for $9.77 out of $11), or the room does
 * (a market buy of exactly $10 never clears $10 at a price above the book), or one lot alone is worth more than was typed.
 * What to type instead, and which it was.
 */

import { MIN_ORDER_USD } from "./market.ts";
import { quoteSpot, walkSpot, type SpotQuote, type SpotQuoteInput } from "./spot-order.ts";

/**
 * Why dollars at or over the minimum still fell under it: the lot cut the size, a market order's room past the book, or
 * a single lot is worth more than the dollars typed.
 */
export type SpotShortBy = "lot" | "room" | "oneLot";

/** Up to the cent, never under: a float a hair over a cent stays on it. */
const upToCent = (usd: number) => Math.ceil(usd * 100 - 1e-6) / 100;

/** The least whole number of lots that clears the minimum at a price. */
const lotsFor = (price: number, szDecimals: number) => {
  const lot = 10 ** -Math.max(0, szDecimals);
  return Math.ceil(MIN_ORDER_USD / price / lot - 1e-9) * lot;
};

/**
 * The dollars the quote turns into `coins`: a buy and a limit at the price named; a market sale at the book's walk down
 * the bids — or, with no book, at the middle — as it sells what the dollars come to.
 */
const dollarsFor = (input: SpotQuoteInput, coins: number, price: number) => {
  if (input.request.side === "buy" || input.request.type === "limit") return coins * price;
  const bids = input.book?.bids ?? [];
  const walked = walkSpot(bids, { coins });
  if (walked.coins > 0 && !walked.exhausted) return walked.cost;
  return coins * (input.mid !== null && input.mid > 0 ? input.mid : price);
};

/**
 * The least dollar amount, to the cent, whose quote clears Hyperliquid's minimum — on the same pair, side, type, book and
 * price as `input`, its amount replaced. Null when no amount in reach does: no price to count at, or a book too thin.
 * Each try is the engine's own quote, so what it returns is what the ticket would send.
 */
export function spotLeastUsd(input: SpotQuoteInput): number | null {
  const sz = input.pair.szDecimals;
  let usd = MIN_ORDER_USD;
  for (let tries = 0; tries < 8; tries += 1) {
    const quote = quoteSpot({ ...input, request: { ...input.request, amount: { usd } } });
    if (quote.problem !== "BELOW_MINIMUM") return quote.sizeNumber > 0 ? usd : null;
    const price = quote.price === null ? null : Number(quote.price);
    if (price === null || !(price > 0)) return null;
    const coins = lotsFor(price, sz);
    usd = Math.max(upToCent(dollarsFor(input, coins, price)), upToCent(usd + 0.01));
  }
  return null;
}

/**
 * Which cut put dollars at or over the minimum under it, by what each one took, in dollars: the lot — the coins the cut
 * dropped, at the expected price — against the room — the coins asked for, priced at the furthest price instead of the
 * expected one. A limit keeps no room. The lot is named only while what is left reads under the minimum at the expected
 * price: a size worth $10.00 there that the room's price puts under $10 fell short by the room.
 */
export function spotShortBy(quote: Pick<SpotQuote, "type" | "price" | "average" | "sizeNumber" | "uncut" | "notional">): SpotShortBy {
  if (!(quote.sizeNumber > 0)) return "oneLot";
  const price = quote.price === null ? null : Number(quote.price);
  if (quote.type !== "market" || price === null || quote.average === null) return "lot";
  const lotTook = Math.max(0, quote.uncut - quote.sizeNumber) * quote.average;
  const roomTook = quote.uncut * Math.abs(price - quote.average);
  return lotTook >= roomTook && quote.notional < MIN_ORDER_USD - 1e-9 ? "lot" : "room";
}
