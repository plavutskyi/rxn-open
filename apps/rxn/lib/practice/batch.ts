import { orderOpens } from '../../engine/venue-rules.ts';
import { gatePass, type GateOrder } from '../order-gate.ts';

/**
 * A grid's or a bot's batch on Demo's paper book, as a page's own limits weigh it (the pro desk's): whole —
 * every order of it that opens or adds, against the position held now — in one ask, as the live grid's batch is weighed
 * in one action; never order by order, so a batch is never placed in part. The paper engine asks it with the book's
 * position (`pageAllowsBatch`, `engine.ts`) and places each order of a batch that went as weighed.
 *
 * Relative imports only, and no chart core: `node --test` imports this module directly.
 */

export type BatchOrder = Readonly<{ side: 'buy' | 'sell'; price: number; size: number }>;

/** Null — the batch may go; else the page's refusal code (`page:<why>`). `held` — the market's position now, signed coins. */
export function batchRefusal(coin: string, held: number, orders: readonly BatchOrder[]): string | null {
  const opening = orders.filter((o) => o.size > 0 && orderOpens({ held, isBuy: o.side === 'buy', size: o.size, reduceOnly: false }));
  if (opening.length === 0) return null;
  const asked: GateOrder[] = opening.map((o) => ({ kind: 'perp', coin, side: o.side, size: o.size, price: o.price }));
  return gatePass('paper', asked).problem;
}
