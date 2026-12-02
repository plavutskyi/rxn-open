/**
 * The simple ticket's order, counted the professional ticket's way: the amount typed is a market order's
 * margin at 1×, isolated — the same request the professional ticket makes of those fields (`requestOf`), the same quote
 * (`quoteOrder`, the engine's ticket), the same full price on the live book (`orderFullPrice`) — for both sides, since
 * both buttons stand; the engine turns the two into the lines (`engine/simple.ts`). What a button sends is the request
 * counted here: nothing is counted twice another way.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { simpleCloseUsd, simpleLines, simpleStands, SIMPLE, type SimpleLines, type SimpleStand } from '../../engine/simple.ts';
import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { wirePrice } from '../../engine/market.ts';
import type { PerpAccount } from '../../engine/info.ts';
import { FORM_DEFAULT, requestOf, type TicketForm } from './form.ts';
import { exchangeRates, orderFullPrice, type FullPrice, type Rates } from './full-price.ts';
import { atHeldTerms, heldTerms, holdingOf, quoteOrder, type DepthBook, type OrderQuote, type QuoteMarket, type QuoteRates } from './tools/quote.ts';
import type { OrderRequest, Side } from './tools/types.ts';

/** How old a book may be and still be priced — the professional ticket's own limit. */
export const SIMPLE_BOOK_STALE_MS = 30_000;

/** The professional ticket's fields the simple ticket fills: a market order, its margin typed, 1×, isolated, no exits. */
export function simpleForm(amount: string): TicketForm {
  return { ...FORM_DEFAULT, kind: 'market', unit: 'margin', amount, leverage: SIMPLE.leverage, margin: SIMPLE.margin, tpsl: false, reduceOnly: false };
}

/**
 * The rates a market order is counted at: the person's own on Hyperliquid (the base while not read), the market's share
 * on a HIP-3 dex, and RXN's market rate while its builder is counted — the professional ticket's reading.
 */
export function marketRates(rates: QuoteRates, market: QuoteMarket, builderCounted: boolean): Rates {
  const rxn = builderCounted ? ryntraTenthsFor('market', 'Ioc', market.growth === true) / 100_000 : 0;
  return {
    ...exchangeRates(rates, market),
    rxnRate: rxn,
    rxnMarketRate: rxn,
  };
}

export type SimpleSide = Readonly<{ request: OrderRequest; quote: OrderQuote; full: FullPrice | null }>;

export type SimpleCount = Readonly<{
  long: SimpleSide | null;
  short: SimpleSide | null;
  lines: SimpleLines;
  /** What stands on each side a button can open: the engine's word, the ticket's to say. */
  stands: readonly SimpleStand[];
  /** A position held here at other terms than 1× isolated: the simple ticket does not trade it. */
  heldElse: Readonly<{ leverage: number; margin: 'cross' | 'isolated' }> | null;
  /** The position held at the simple ticket's own terms, and the order that closes it whole. */
  close: Readonly<{ request: OrderRequest; usd: number }> | null;
}>;

export type SimpleInput = Readonly<{
  amount: string;
  coin: string;
  market: QuoteMarket;
  account: PerpAccount | null;
  rates: QuoteRates;
  /** Whether RXN's builder is counted on the order (the server pays it, or before a wallet — the dearer reading). */
  builderCounted: boolean;
  book: (DepthBook & { time?: number }) | null;
  now: number;
  /**
   * A plan put in the ticket: its stop and take ride with its side's order as TP and SL — the other side's goes
   * as before. None — no exits, as the simple ticket always sent.
   */
  exits?: Readonly<{ side: Side; sl: number | null; tp: number | null }> | null;
}>;

/** Both sides of the amount typed, their lines, and what is held here. */
export function simpleCount(input: SimpleInput): SimpleCount {
  const { coin, market, account, rates, book } = input;
  const form = simpleForm(input.amount);
  const fresh = book && (book.time === undefined || input.now - book.time < SIMPLE_BOOK_STALE_MS) ? book : null;
  const full = marketRates(rates, market, input.builderCounted);
  const orderMid = market.mid ?? market.mark;
  const exits = input.exits ?? null;
  const formOf = (way: Side): TicketForm =>
    exits && exits.side === way && (exits.sl !== null || exits.tp !== null)
      ? { ...form, tpsl: true, sl: exits.sl !== null ? wirePrice(exits.sl, market.szDecimals) : '', tp: exits.tp !== null ? wirePrice(exits.tp, market.szDecimals) : '' }
      : form;
  const sideOf = (way: Side, sent: TicketForm): SimpleSide | null => {
    const request = requestOf(sent, coin, way, SIMPLE.leverage, SIMPLE.margin);
    if (!request) return null;
    const quote = quoteOrder({ request: atHeldTerms(request, account), market, account, rates, book });
    const coins = quote.ticket.sizeNumber;
    const price = coins > 0 ? orderFullPrice({ side: way, coins, orderMid, szDecimals: market.szDecimals, type: 'market' }, fresh, full) : null;
    return { request, quote, full: price };
  };
  const long = sideOf('long', formOf('long'));
  const short = sideOf('short', formOf('short'));
  /* The lines count the order without its exits: a stop is not a guarantee — a gap can pass it — so the most the order can
     lose stays what its margin bounds at 1×, whatever rides with it. */
  const bare = (s: SimpleSide | null, way: Side): SimpleSide | null => (formOf(way) === form ? s : sideOf(way, form));
  const held = heldTerms(account, coin);
  const heldElse = held && (held.leverage !== SIMPLE.leverage || held.margin !== SIMPLE.margin) ? held : null;
  const quotes = [bare(long, 'long'), bare(short, 'short')].flatMap((s) => (s && s.quote.ticket.sizeNumber > 0 && s.quote.problem === null ? [{ margin: s.quote.ticket.margin, cost: s.full?.ok ? s.full.allInUsd : null, risk: s.quote.atRisk.kind }] : []));
  const position = holdingOf(account, coin);
  let close: SimpleCount['close'] = null;
  if (position && !heldElse && orderMid) {
    const request = requestOf({ ...simpleForm(String(Math.abs(position.size))), unit: 'coins', reduceOnly: true }, coin, position.size > 0 ? 'short' : 'long', SIMPLE.leverage, SIMPLE.margin);
    if (request) close = { request, usd: simpleCloseUsd(position.size, orderMid) };
  }
  return { long, short, lines: simpleLines(quotes), stands: simpleStands(close?.request.side ?? null), heldElse, close };
}
