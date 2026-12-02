/**
 * The plan of an algorithm's run at its start: the ticket's own full price for it (`full-price.ts`) — a chase at
 * its worst price, «take» at the taker's rates; a scale's rungs, each at its own price; a TWAP as a market order of the
 * whole done now, with no RXN fee (a TWAP carries none) — from the book held then and the person's rates, as the ticket
 * counts them (`components/trading/Ticket.tsx`). And a scale's run: one operation, a rung a leg.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { endRun, withChild, type AlgoRun, type RunEstimate } from '../../engine/algo-journal.ts';
import type { Cloid } from '../../engine/actions.ts';
import { legCloid } from '../../engine/intent.ts';
import { orderRates } from '../../engine/algo-rates.ts';
import { ryntraTenthsFor } from '../../engine/ticket.ts';
import { newRun } from '../portfolio/algo-notes.ts';
import { algoPassiveTenths } from './algo/fee.ts';
import { bookMid, orderFullPrice, type FullPrice, type PricedOrder, type Rates, type Rung } from './full-price.ts';
import { hyperliquidRateOn, type DepthBook, type QuoteMarket } from './tools/quote.ts';

/** The person's rates as the ticket reads them; `counted` — RXN's builder is paid now (the server names one). */
export type PlanRates = Readonly<{ taker: number | null; maker: number | null; counted: boolean }>;

/** The ticket's rates on a market for an order of RXN's rate `rxnTenths` (tenths of a basis point): the engine's one count. */
export function ratesOn(market: QuoteMarket, rates: PlanRates, rxnTenths: number): Rates {
  return orderRates({ taker: rates.taker, maker: rates.maker, counted: rates.counted, rxnTenths, marketTenths: ryntraTenthsFor('market', 'Ioc', market.growth === true), onMarket: (rate) => hyperliquidRateOn(rate, market) });
}

const estimateOf = (full: FullPrice): RunEstimate | null => (full.ok ? { average: full.average, taken: full.taken, slippageBps: full.slippageBps, exchangeBps: full.exchangeBps, rxnBps: full.rxnBps } : null);

export type PlanInput = Readonly<{ side: 'long' | 'short'; market: QuoteMarket; book: DepthBook | null; rates: PlanRates }>;

/** The middle the plan counts from: the book's, else the market's. */
export const planMid = (input: Pick<PlanInput, 'market' | 'book'>): number | null => bookMid(input.book) ?? input.market.mid ?? null;

function priced(input: PlanInput, order: PricedOrder, rates: Rates): RunEstimate | null {
  return estimateOf(orderFullPrice(order, input.book, rates));
}

/** A chase's full price as the ticket shows it: at its worst price, and with «take» at the rates of an order that takes. */
export function chaseEstimate(input: PlanInput & Readonly<{ coins: number; cap: number; take: boolean }>): RunEstimate | null {
  const m = input.market;
  return priced(input, { side: input.side, coins: input.coins, orderMid: m.mid ?? m.mark, szDecimals: m.szDecimals, type: 'chase', cap: input.cap, take: input.take }, ratesOn(m, input.rates, algoPassiveTenths(m.growth === true)));
}

/** A scale's full price: its rungs resting, each at its own price, RXN's algorithm rate on each. */
export function scaleEstimate(input: PlanInput & Readonly<{ rungs: readonly Rung[] }>): RunEstimate | null {
  const m = input.market;
  const coins = input.rungs.reduce((s, r) => s + r.coins, 0);
  return priced(input, { side: input.side, coins, orderMid: m.mid ?? m.mark, szDecimals: m.szDecimals, type: 'scale', rungs: input.rungs }, ratesOn(m, input.rates, algoPassiveTenths(m.growth === true)));
}

/** A TWAP's full price as the ticket counts it — a market order of the whole done now — with no RXN fee: a TWAP carries none. */
export function twapEstimate(input: PlanInput & Readonly<{ coins: number }>): RunEstimate | null {
  const m = input.market;
  return priced(input, { side: input.side, coins: input.coins, orderMid: m.mid ?? m.mark, szDecimals: m.szDecimals, type: 'market' }, ratesOn(m, { ...input.rates, counted: false }, 0));
}

/* --------------------------------------------------------------- a scale -- */

/** A scale's ladder as Hyperliquid took it: one operation, a leg a rung — each rung's `cloid` its child. */
export function scaleRun(args: Readonly<{ owner: string; coin: string; side: 'long' | 'short'; operation: string; rungs: readonly Readonly<{ price: number; coins: number }>[]; at: number; mid: number | null; estimate: RunEstimate | null; now: number }>): AlgoRun | null {
  const op = args.operation.toLowerCase();
  if (!/^0x[0-9a-f]{30}00$/.test(op) || args.rungs.length === 0 || args.rungs.length > 256) return null;
  const coins = args.rungs.reduce((s, r) => s + r.coins, 0);
  /* The dearest rung is the worst price the ladder may fill at: a buy's highest, a sell's lowest. */
  const near = args.rungs.reduce((w, r) => (args.side === 'long' ? Math.max(w, r.price) : Math.min(w, r.price)), args.rungs[0]!.price);
  let run = newRun({ id: `scale-${op.slice(18, 32)}`, kind: 'scale', place: 'live', account: args.owner, coin: args.coin, side: args.side, at: args.at, plan: { coins, worst: near, mid: args.mid, rungs: args.rungs.length, estimate: args.estimate }, tag: `cloid:${op.slice(0, 32)}`, page: false, now: args.now });
  args.rungs.forEach((rung, i) => {
    run = withChild(run, { id: legCloid(op as Cloid, i), at: args.at, price: rung.price, coins: rung.coins, how: 'rest' });
  });
  /* Every rung went in one action: the algorithm's work is done; its rungs rest until they fill or are cancelled. */
  return endRun(run, 'done', 'PLACED', args.at);
}
