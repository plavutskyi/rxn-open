/**
 * Scale: one size laid out as a ladder of post-only limits between two prices, sent in one action. Every rung
 * rests on Hyperliquid — with this page closed too — and pays RXN's algorithm rate when it fills (`fee.ts`).
 *
 * - The rungs stand evenly from the first price to the last, both included; `even` puts the same size on each, `rising`
 *   more on each rung further from the price now (1, 2, … n parts) — the deeper the price, the more it buys. A `growth`
 *   (the ticket's DCA orders) puts on each rung the one before times it (1, m, m², …: `dcaWeights`).
 * - A rung under Hyperliquid's $10 is never sent: the ladder is refused, with fewer rungs or a larger size to choose.
 * - Every rung must rest: a buy below the best ask, a sell above the best bid. A ladder that would take is refused.
 * - The sizes add up to the size asked, down to the lot: the last rung takes what the cut left on the others.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { PerpAccount } from '../../../engine/info.ts';
import type { IntentOrder } from '../../../engine/intent.ts';
import { MIN_ORDER_USD, wirePrice, wireSize } from '../../../engine/market.ts';
import type { TicketMarket } from '../../../engine/ticket.ts';
import { dcaWeights } from '../../../engine/ticket-switches.ts';
import { atHeldTerms, quoteOrder, type DepthBook, type OrderQuote, type QuoteMarket, type QuoteRates } from '../tools/quote.ts';
import type { OrderRequest, ScaleRequest } from '../tools/types.ts';

export const SCALE_COUNTS = [3, 5, 10] as const;
export type ScaleShape = 'even' | 'rising';

export type ScalePlan = Readonly<{
  side: 'long' | 'short';
  /** Coins in all. */
  total: number;
  /** The rung nearest the price now and the furthest. */
  from: number;
  to: number;
  count: number;
  shape: ScaleShape;
  /** Each rung the one before times this (DCA orders); none — the shape's weights. */
  growth?: number | null;
  reduceOnly: boolean;
}>;

export type ScaleProblem = 'NO_AMOUNT' | 'RANGE' | 'CROSSES' | 'BELOW_MINIMUM' | 'NO_PRICE';

export type ScaleRung = Readonly<{ price: string; size: string }>;

export type ScaleLadder = Readonly<{ rungs: readonly ScaleRung[]; problem: ScaleProblem | null; notional: number; average: number | null }>;

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** Each rung's part of the size: by its growth when it has one, else by its shape. */
function weightsOf(plan: Pick<ScalePlan, 'count' | 'shape' | 'growth'>): readonly number[] {
  if (positive(plan.growth) && plan.shape !== 'rising') return dcaWeights(plan.count, plan.growth);
  return Array.from({ length: plan.count }, (_, at) => (plan.shape === 'rising' ? at + 1 : 1));
}

export function scaleRungs(plan: ScalePlan, szDecimals: number, bestBid: number | null, bestAsk: number | null): ScaleLadder {
  const none = (problem: ScaleProblem): ScaleLadder => ({ rungs: [], problem, notional: 0, average: null });
  if (!positive(plan.total)) return none('NO_AMOUNT');
  if (!positive(plan.from) || !positive(plan.to) || !Number.isInteger(plan.count) || plan.count < 2 || plan.count > 50) return none('RANGE');
  if (!positive(bestBid) || !positive(bestAsk)) return none('NO_PRICE');
  const isBuy = plan.side === 'long';
  const lot = 10 ** szDecimals;
  const lots = Math.floor(plan.total * lot + 1e-9);
  const weights = weightsOf(plan);
  const sum = weights.reduce((a, b) => a + b, 0);
  /* Whole lots to each rung by its weight, the rest of the cut to the last. */
  const parts = weights.map((w) => Math.floor((lots * w) / sum));
  parts[parts.length - 1]! += lots - parts.reduce((a, b) => a + b, 0);
  const rungs: ScaleRung[] = [];
  let notional = 0;
  for (let at = 0; at < plan.count; at += 1) {
    const raw = plan.from + ((plan.to - plan.from) * at) / (plan.count - 1);
    const price = wirePrice(raw, szDecimals);
    const px = Number(price);
    /* Post-only must rest: a buy below the best ask, a sell above the best bid. */
    if (isBuy ? px >= bestAsk : px <= bestBid) return none('CROSSES');
    const size = parts[at]! > 0 ? wireSize(parts[at]! / lot, szDecimals) : '0';
    if (size === '0' || (!plan.reduceOnly && Number(size) * px < MIN_ORDER_USD - 1e-9)) return none('BELOW_MINIMUM');
    notional += Number(size) * px;
    rungs.push({ price, size });
  }
  const coins = rungs.reduce((a, r) => a + Number(r.size), 0);
  return { rungs, problem: null, notional, average: coins > 0 ? notional / coins : null };
}

/** Where the size of a ladder sits on average, by its shape: the rungs' prices weighed by their parts. */
export function scaleAverage(plan: Pick<ScalePlan, 'from' | 'to' | 'count' | 'shape' | 'growth'>): number | null {
  if (!positive(plan.from) || !positive(plan.to) || !Number.isInteger(plan.count) || plan.count < 2) return null;
  const weights = weightsOf(plan);
  let sum = 0;
  let weight = 0;
  for (let at = 0; at < plan.count; at += 1) {
    const w = weights[at]!;
    sum += w * (plan.from + ((plan.to - plan.from) * at) / (plan.count - 1));
    weight += w;
  }
  return sum / weight;
}

export type ScaleQuote = Readonly<{ quote: OrderQuote | null; ladder: ScaleLadder | null; problem: string | null }>;

/**
 * A scale's quote: the ticket's for the whole of it as one post-only limit at its average price (the size from coins or
 * from the margin, the fees at RXN's algorithm rate, the margin, the liquidation, the cost guard), then the ladder of
 * that size — and the ticket once more for what the ladder adds up to.
 */
export function scaleQuote(request: ScaleRequest, market: QuoteMarket, account: PerpAccount | null, rates: QuoteRates, book: DepthBook | null): ScaleQuote {
  const shape = request.shape ?? 'even';
  const growth = request.growth ?? null;
  const average = scaleAverage({ from: request.from, to: request.to, count: request.count, shape, growth });
  if (average === null) return { quote: null, ladder: null, problem: 'RANGE' };
  const order = (size: OrderRequest['size'], price: number): OrderRequest =>
    atHeldTerms({ coin: request.coin, side: request.side, type: 'limit', tif: 'Alo', price, size, reduceOnly: request.reduceOnly, leverage: request.leverage, margin: request.margin, algo: true }, account);
  const whole = quoteOrder({ request: order(request.size, average), market, account, rates, book });
  if (whole.problem && whole.problem !== 'POST_ONLY_CROSSES') return { quote: whole, ladder: null, problem: whole.problem };
  const ladder = scaleRungs({ side: request.side, total: whole.ticket.sizeNumber, from: request.from, to: request.to, count: request.count, shape, growth, reduceOnly: request.reduceOnly === true }, market.szDecimals, book?.bids[0]?.price ?? null, book?.asks[0]?.price ?? null);
  if (ladder.problem || ladder.average === null) return { quote: whole, ladder, problem: ladder.problem };
  const coins = ladder.rungs.reduce((sum, r) => sum + Number(r.size), 0);
  const quote = quoteOrder({ request: order({ coins }, ladder.average), market, account, rates, book });
  return { quote, ladder, problem: quote.problem === 'POST_ONLY_CROSSES' ? null : quote.problem };
}

/** The rungs as the engine's orders: post-only limits, reduce-only when the ladder only closes. */
export function scaleOrders(ladder: ScaleLadder, plan: Pick<ScalePlan, 'side' | 'reduceOnly'>, market: TicketMarket): readonly IntentOrder[] {
  return ladder.rungs.map((rung) => ({ asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy: plan.side === 'long', price: rung.price, size: rung.size, reduceOnly: plan.reduceOnly, kind: { limit: { tif: 'Alo' as const } } }));
}
