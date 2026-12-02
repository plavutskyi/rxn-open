/**
 * The ticket's promise at the press: what the ticket showed for an order before the button — its full price on
 * the live book (`full-price.ts`, the «All-in» line) and the liquidation of its quote — counted again by the same functions
 * from the same inputs the ticket counts from (`components/trading/Ticket.tsx`): the order sent, the market, the account,
 * the person's rates, RXN's rate as the order carries it, and the book the ticket priced. Kept under the order's id
 * (`lib/portfolio/receipts.ts`), set against its fills by the engine (`engine/receipt.ts`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { orderRates } from '../../engine/algo-rates.ts';
import { promiseFromFull, type ReceiptPromise } from '../../engine/receipt.ts';
import { passivePrice } from '../../engine/smart-order.ts';
import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { orderFullPrice, type PricedOrder, type Rates } from './full-price.ts';
import { atHeldTerms, hyperliquidRateOn, quoteOrder, type DepthBook, type QuoteMarket } from './tools/quote.ts';
import type { PerpAccount } from '../../engine/info.ts';
import type { OrderRequest } from './tools/types.ts';

/** How old a book may be and still be priced — the ticket's own (`Ticket.tsx`): past it the line goes back to the fee. */
export const PROMISE_BOOK_STALE_MS = 30_000;

export type PromiseInput = Readonly<{
  /** The order's id and the other ids it may go under until Hyperliquid answers (the exits' id, with TP and SL). */
  id: string;
  alt: readonly string[];
  owner: string;
  request: OrderRequest;
  market: QuoteMarket;
  account: PerpAccount | null;
  /** The person's rates on Hyperliquid; null while not read — the base rates then, as the ticket counts. */
  taker: number | null;
  maker: number | null;
  /** Whether RXN's builder rides on the order as the ticket counts it (`builderRides`). */
  builderRides: boolean;
  /** Whether RXN's builder is paid now (the server names one): when not, the ticket counts no RXN rate. */
  builderCounted: boolean;
  /** The book the ticket priced, with its moment when the feed gives one; null — none. */
  book: (DepthBook & { time?: number }) | null;
  at: number;
}>;

/** The order as the full price reads it, as the ticket builds it: a market, a limit with its time in force, a stop. */
export function pricedOf(request: OrderRequest, coins: number, orderMid: number | null, szDecimals: number): PricedOrder | null {
  if (!(coins > 0)) return null;
  const shape = { side: request.side, coins, orderMid, szDecimals };
  if (request.type === 'limit') return { ...shape, type: 'limit', tif: request.tif ?? 'Gtc', price: request.price ?? null };
  if (request.type === 'stop') return { ...shape, type: 'stop', trigger: request.trigger ?? null, stopMarket: request.stopMarket ?? true, price: request.price ?? null };
  if (request.type === 'market') return { ...shape, type: 'market' };
  return null;
}

/**
 * The smart order's Passive as the tools send it (`tools.placeOrder` with `rest`): post-only at `passivePrice`
 * from the top it was pressed on and the market's middle — the same function, the same market — so its promise is counted
 * at the price that goes, never at one a tick away. Null where the tools refuse it (not post-only, no price).
 */
export function passiveRequest(request: OrderRequest, rest: Readonly<{ bid: number; ask: number }>, market: QuoteMarket): OrderRequest | null {
  if (request.type !== 'limit' || request.tif !== 'Alo') return null;
  const at = passivePrice(request.side, rest.bid, rest.ask, market.mid ?? market.mark, market.szDecimals);
  return at === null ? null : { ...request, price: at };
}

/** The ticket's promise for an order, or null when the ticket would count none (no size, a kind it does not price here). */
export function livePromise(input: PromiseInput): ReceiptPromise | null {
  const { request, market } = input;
  if (request.algo || (request.type !== 'market' && request.type !== 'limit' && request.type !== 'stop')) return null;
  const quote = quoteOrder({ request: atHeldTerms(request, input.account), market, account: input.account, rates: { taker: input.taker, maker: input.maker, builderRides: input.builderRides }, book: input.book });
  const coins = quote.ticket.sizeNumber;
  const orderMid = market.mid ?? market.mark;
  const priced = pricedOf(request, coins, orderMid, market.szDecimals);
  if (!priced) return null;
  const growth = market.growth === true;
  const tif = request.type === 'limit' ? (request.tif ?? 'Gtc') : 'Ioc';
  const rates: Rates = orderRates({ taker: input.taker, maker: input.maker, counted: input.builderCounted, rxnTenths: ryntraTenthsFor(request.type, tif, growth), marketTenths: ryntraTenthsFor('market', 'Ioc', growth), onMarket: (rate) => hyperliquidRateOn(rate, market) });
  const book = input.book && (input.book.time === undefined || input.at - input.book.time < PROMISE_BOOK_STALE_MS) ? input.book : null;
  const full = orderFullPrice(priced, book, rates);
  /* The math is the engine's (`promiseFromFull`): here only what the ticket counted, gathered. */
  return promiseFromFull({
    id: input.id,
    alt: input.alt,
    owner: input.owner,
    coin: request.coin,
    side: request.side,
    kind: request.type,
    tif,
    coins,
    orderMid,
    fires: request.type === 'stop' ? (request.stopMarket === false ? (request.price ?? null) : (request.trigger ?? null)) : null,
    full: full.ok ? full : null,
    takerRate: rates.takerRate,
    makerRate: rates.makerRate,
    rxnRate: rates.rxnRate,
    liquidation: quote.ticket.liquidationPrice,
    at: input.at,
  });
}

/**
 * An order sent with its promise kept beside it — never in its way: a promise that cannot be counted, kept or settled is
 * dropped and the order goes as it would have. Hyperliquid's answer settles it: refused or turned away — it goes; taken —
 * under the id the order went with, at the size the tools' quote sent; no answer (a silence) — it stays «sent».
 */
export async function sendWithPromise<T extends Readonly<{ state: string; id: string | null; quote?: Readonly<{ ticket: Readonly<{ sizeNumber: number }> }> | null }>>(args: Readonly<{
  make: () => ReceiptPromise | null;
  keep: (promise: ReceiptPromise) => void;
  settle: (id: string, answer: Readonly<{ ok: boolean; id: string | null; answered: boolean; coins: number | null }>) => void;
  send: (promise: ReceiptPromise | null) => Promise<T>;
}>): Promise<T> {
  let promise: ReceiptPromise | null = null;
  try {
    promise = args.make();
    if (promise) args.keep(promise);
  } catch {
    promise = null;
  }
  const settle = (answer: Parameters<typeof args.settle>[1]) => {
    if (!promise) return;
    try {
      args.settle(promise.id, answer);
    } catch {
      /* A device that keeps nothing: the order's answer stands without its receipt. */
    }
  };
  let outcome: T;
  try {
    outcome = await args.send(promise);
  } catch (error) {
    /* What throws never reached Hyperliquid (the store's `trade`): the promise goes with it. */
    settle({ ok: false, id: null, answered: true, coins: null });
    throw error;
  }
  const turnedAway = outcome.state === 'refused' || outcome.state === 'rejected' || outcome.state === 'expired';
  const answered = outcome.state === 'confirmed';
  settle({ ok: !turnedAway, id: outcome.id, answered, coins: outcome.quote?.ticket.sizeNumber ?? null });
  return outcome;
}
