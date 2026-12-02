/**
 * An order previewed without a key: what RXN's MCP servers answer `preview_order` with when nothing on them can
 * sign — the hosted server at rxn.gg/mcp always, the MCP package when the person runs it without an agent key. One
 * module for both, so both say the same order the same way:
 *
 * - **The quote** — the ticket's own arithmetic (`lib/trading/tools/quote.ts`): size, value, margin, both fees,
 *   liquidation and its distance, the dollars at risk, an hour of funding, RXN's round-trip cost guard.
 * - **One moment.** The order is priced at the book read for it: its middle is the book's now, not the market list's,
 *   which is up to a minute old (`atBook`).
 * - **The full price** on the live book — the ticket's own count (`lib/trading/full-price.ts`): the average fill from
 *   walking the book, the slippage from the middle, Hyperliquid's fee and RXN's, all in; a size the visible book does not
 *   hold is «too thin», never extrapolated. Rates are Hyperliquid's base ones (no account is read) with the market's own
 *   share on a HIP-3 dex (`engine/algo-rates.ts`).
 * - **RXN's Guard** — where it would stand on what the order opens (`lib/trading/tools/guard.ts`).
 * - **The ticket link** — the order's own fields and nothing worked out from them (`lib/trading/ticket-link.ts`): rxn.gg
 *   fills the ticket from it and prices it again on live data; the person reviews it and sends it with the ticket's
 *   button — the first order from a link always asks them to confirm — and the RXN key their wallet approved signs it.
 *
 * Nothing here signs, sends or keeps anything: the hosted server has no `execute_preview`, and the package keeps its own
 * previews in its session.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { orderRates } from '../../engine/algo-rates.ts';
import { defaultLeverage, leverageCeiling } from '../../engine/market.ts';
import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { pct, round, type DexMarket } from '../reads/market.ts';
import { atBook, depthOf, marketOf, orderRequestOf, QUOTE_WORDS, quoteView, type ReadDeps, type ReadResult } from '../reads/read.ts';
import { bool, coin, int, num, obj, oneOf, type JsonSchema } from '../reads/schema.ts';
import { orderFullPrice, type FullPrice, type PricedOrder } from '../trading/full-price.ts';
import { ticketLink } from '../trading/ticket-link.ts';
import { GUARD, guardPlace } from '../trading/tools/guard.ts';
import { hyperliquidRateOn, quoteOrder, type DepthBook, type OrderQuote } from '../trading/tools/quote.ts';
import type { OrderRequest } from '../trading/tools/types.ts';
import type { Tool } from './protocol.ts';

/** `preview_order`'s arguments — one schema for every server that has the tool (`apps/rxn-mcp/src/trading/contract.ts`). */
export const PREVIEW_ORDER_SCHEMA: JsonSchema = obj(
  {
    coin: coin(),
    side: oneOf('"long" (buy) or "short" (sell).', ['long', 'short']),
    type: oneOf('Order type (default "market").', ['market', 'limit', 'stop']),
    marginUsd: num('Size as the dollars put up (margin and fees). Give one of marginUsd, coins, riskUsd.', { exclusiveMinimum: 0 }),
    coins: num('Size in coins.', { exclusiveMinimum: 0 }),
    riskUsd: num('Size from the dollars lost at the stop-loss (needs sl).', { exclusiveMinimum: 0 }),
    price: num('Limit price (limit orders).', { exclusiveMinimum: 0 }),
    trigger: num('Trigger price (stop orders).', { exclusiveMinimum: 0 }),
    tp: num('Take-profit price.', { exclusiveMinimum: 0 }),
    sl: num('Stop-loss price. Recommended: the mandate counts the loss at the stop.', { exclusiveMinimum: 0 }),
    leverage: int('Leverage; RXN’s default for the market (never above the mandate’s) when not said.', { minimum: 1, maximum: 50 }),
    margin: oneOf('Margin mode (default "isolated").', ['isolated', 'cross']),
    postOnly: bool('A limit that only adds liquidity (RXN takes 0 on it).'),
    reduceOnly: bool('Only reduce a position, never open or flip one.'),
  },
  ['coin', 'side'],
);

/** Whether an order goes as a way out: reduce-only, or a market order that only reduces now (it cannot rest and open later). */
export function goesOut(request: OrderRequest, quote: OrderQuote): boolean {
  return request.reduceOnly === true || (request.type === 'market' && quote.ticket.reduces && quote.ticket.opening === 0);
}

/** How a link is signed, in words the agent passes on. */
export const LINK_NOTE = 'Open the link: rxn.gg fills the ticket with this order and prices it again on live data. The person reviews it and sends it with the ticket’s button — the first order from a link always asks them to confirm — and the RXN key their wallet approved when they turned trading on signs it.';
const NO_SITE_NOTE = 'No key here and no site on testnet: nothing can be signed from this server.';

/** The way to sign without a key: the link, or why there is none. */
export function linkSign(link: string | null): Readonly<{ mode: 'link'; url: string | null; note: string }> {
  return { mode: 'link', url: link, note: link ? LINK_NOTE : NO_SITE_NOTE };
}

/** Where RXN's Guard would stand on what the order opens; null for an order that only reduces. */
export function guardView(request: OrderRequest, quote: OrderQuote, market: DexMarket, reduces: boolean) {
  if (reduces) return null;
  const t = quote.ticket;
  const guard = guardPlace({ side: request.side, entry: t.entry, liquidation: t.liquidationPrice, mark: market.mark, mid: market.mid, szDecimals: market.szDecimals });
  return { willPlace: GUARD.defaultOn && guard.trigger !== null, trigger: round(guard.trigger, 8), note: 'RXN’s Guard: a stop of Hyperliquid’s own 80% of the way to the liquidation price, moved with the position.' };
}

/** Why a full price cannot be said, in words. */
const FULL_WORDS: Readonly<Record<Extract<FullPrice, { ok: false }>['why'], string>> = {
  NO_BOOK: 'No live book for this market now: its full price cannot be counted.',
  NO_SIZE: 'The size is zero: nothing to price.',
  NO_RATE: 'No fee rate for this market now.',
  THIN: 'The visible book (20 levels a side) does not hold this size within the order’s price bound: no figure is extrapolated.',
  CROSSES: 'A post-only limit the book would cross now: Hyperliquid refuses it.',
};

/** A figure rounded up at its place: the cost said is never the smaller one. */
const up = (value: number, places: number) => Math.ceil(value * 10 ** places - 1e-9) / 10 ** places;

/** The order as the full price reads it, from what the agent asked and what the quote sized. */
function pricedOf(request: OrderRequest, quote: OrderQuote, market: DexMarket): PricedOrder {
  const shape = { side: request.side, coins: quote.ticket.sizeNumber, orderMid: market.mid, szDecimals: market.szDecimals };
  if (request.type === 'limit') return { ...shape, type: 'limit', tif: request.tif ?? 'Gtc', price: request.price ?? null };
  if (request.type === 'stop') return { ...shape, type: 'stop', trigger: request.trigger ?? null, stopMarket: request.stopMarket ?? true, price: request.price ?? null };
  return { ...shape, type: 'market' };
}

/**
 * The order's full price on this book, as the ticket counts it before the button: what fills, at what average, the
 * slippage from the middle, Hyperliquid's fee and RXN's, all in — in basis points of the size at the middle and in dollars.
 */
export function fullPriceView(request: OrderRequest, quote: OrderQuote, market: DexMarket, book: DepthBook | null) {
  const growth = market.growth === true;
  const rates = orderRates({ taker: null, maker: null, counted: quote.ryntraTenths > 0, rxnTenths: quote.ryntraTenths, marketTenths: ryntraTenthsFor('market', 'Ioc', growth), onMarket: (rate) => hyperliquidRateOn(rate, market) });
  const price = orderFullPrice(pricedOf(request, quote, market), book, rates);
  if (!price.ok) return { ok: false as const, why: FULL_WORDS[price.why] };
  return {
    ok: true as const,
    mid: round(price.mid, 8),
    averagePrice: round(price.average, 8),
    takesNowPct: pct(price.taken * 100, 1),
    slippage: { bps: up(price.slippageBps, 2), usd: up(price.slippageUsd, 2) },
    hyperliquidFee: { bps: up(price.exchangeBps, 2), usd: up(price.exchangeUsd, 2), maker: price.maker },
    rxnFee: { bps: up(price.rxnBps, 2), usd: up(price.rxnUsd, 2) },
    allIn: { bps: up(price.allInBps, 2), usd: up(price.allInUsd, 2) },
    note: request.type === 'stop' ? 'A stop fills at the market once it fires: priced on today’s book, as if it fired now.' : 'Priced on the live book now, at Hyperliquid’s base rates; the ticket prices it again when the link is opened.',
  };
}

export type KeylessPreview =
  | Readonly<{ ok: false; data: Readonly<Record<string, unknown>> }>
  | Readonly<{ ok: true; quote: OrderQuote; reduces: boolean; label: string; link: string | null; data: Readonly<Record<string, unknown>> }>;

/**
 * An order previewed with no key and no account: the quote on the live book, its full price, where the Guard would stand,
 * and the link to `site`'s ticket (none without a site — the package on testnet). `request` names the venue's market and
 * its leverage already. A quote with a problem is refused in words, with no link.
 */
export async function keylessPreview(deps: ReadDeps, request: OrderRequest, listed: DexMarket, site: string | null): Promise<KeylessPreview> {
  const book = await depthOf(deps.hl, listed.coin);
  /* Priced at the book it walks: the middle of the same moment, not the list's — a list is up to a minute old. */
  const market = atBook(listed, book);
  const quote = quoteOrder({ request, market, account: null, rates: { taker: null, maker: null, builderRides: true }, book });
  if (quote.problem) return { ok: false, data: { ok: false, refused: QUOTE_WORDS[quote.problem] ?? quote.problem, quote: quoteView(quote, market) } };
  const reduces = goesOut(request, quote);
  const label = `${reduces ? 'reduce' : 'open'} ${request.side} ${quote.ticket.size} ${market.coin} (${request.type})`;
  const link = site ? ticketLink(site, request) : null;
  return {
    ok: true,
    quote,
    reduces,
    label,
    link,
    data: { action: label, quote: quoteView(quote, market), fullPrice: fullPriceView(request, quote, market, book), guard: guardView(request, quote, market, reduces), sign: linkSign(link) },
  };
}

/** The leverage an order goes with when the agent names none: RXN's default for the market. */
export function previewLeverage(request: OrderRequest, market: DexMarket, cap: number | null = null): number {
  if (request.leverage > 0) return request.leverage;
  const ceiling = leverageCeiling(market.coin, market.maxLeverage);
  return Math.min(defaultLeverage(ceiling), cap ?? ceiling);
}

/**
 * The hosted server's `preview_order`: the same tool as the package's without a key — the same arguments, the same
 * answer — but nothing kept and nothing to execute: the link is the way to sign.
 */
export function hostedPreviewTool(deps: ReadDeps, site: string): Tool {
  return {
    name: 'preview_order',
    title: 'Preview an order',
    description:
      'Preview an order before anything is sent, with optional take-profit and stop-loss — market, limit or stop: size, value, margin, its full price on the live book (slippage, Hyperliquid’s fee and RXN’s, all in), the liquidation price and its distance, the dollars at risk, an hour of funding, and where RXN’s Guard will stand. Returns a link to rxn.gg that opens the ticket with exactly this order filled in: RXN prices it again on live data when it is opened, and the person reviews it and sends it with the ticket’s button — the first order from a link always asks them to confirm — signed by the RXN key their wallet approved. Nothing is sent and nothing is kept on this server; there is nothing to execute here.',
    inputSchema: PREVIEW_ORDER_SCHEMA,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    async run(args): Promise<ReadResult> {
      const raw = orderRequestOf(args);
      const { market } = await marketOf(deps, raw.coin);
      const request: OrderRequest = { ...raw, coin: market.coin, leverage: previewLeverage(raw, market) };
      const preview = await keylessPreview(deps, request, market, site);
      if (!preview.ok) return { data: preview.data, error: true };
      return { data: { ok: true, ...preview.data, asOf: new Date(deps.now()).toISOString() } };
    },
  };
}
