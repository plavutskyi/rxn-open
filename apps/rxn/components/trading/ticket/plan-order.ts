/**
 * The order a ticket's button would send, as the person's own rules ask it, and which sides the «Plan first»
 * card plans. Pure — no store, no words — so the ticket, the card and `node --test` read the same answer.
 *
 * - **A way out has no plan**: an order that only works the position held down — Reduce-only, a trailing stop, a size
 *   within the position it works against, the simple ticket's close — is never offered «Plan this short», in either
 *   ticket. An order past the position it works against (a flip) opens the other way: that is an entry, and it is planned.
 * - **The simple ticket's button on the far side of a position closes it whole** (`simpleCount`'s `close`): that side's
 *   order is the close, never the amount typed — so it neither waits on the rules nor gets a card.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Side } from '../../../engine/plan.ts';

/**
 * The order a button would send, as the rules ask it: whether it opens, its coins, its worth and its leverage — and
 * whether it only works a position down (Reduce-only, a trailing stop, or a size within the position it works against):
 * such an order is a way out, and the ticket shows no plan for it.
 */
export type PlanOrder = Readonly<{ opens: boolean; size: number | null; valueUsd: number | null; leverage: number | null; reduces?: boolean; risk?: PlanRisk | null }>;

/** What the order's own quote says is at risk: the loss at its stop, the margin it puts up, or the whole account. */
export type PlanRisk = Readonly<{ usd: number | null; kind: 'stop' | 'margin' | 'account' }>;

/** An order that sends nothing yet: nothing typed, nothing counted. */
export const NO_PLAN_ORDER: PlanOrder = { opens: false, size: null, valueUsd: null, leverage: null };

/** Whether an order's quote says it only works the position held down: it works against it and opens nothing. */
export const onlyReduces = (ticket: Readonly<{ reduces: boolean; opening: number; sizeNumber: number }> | null | undefined): boolean => ticket != null && ticket.reduces && ticket.sizeNumber > 0 && !(ticket.opening > 0);

/** One side of the simple ticket as it is counted: the quote of the amount typed. */
type CountedSide = Readonly<{ quote: Readonly<{ leverage: number; ticket: Readonly<{ reduces: boolean; opening: number; sizeNumber: number; entry: number }>; atRisk?: PlanRisk }> }>;
/** The simple ticket's count, as much of it as the rules read: each side's quote and the close of a position held. */
export type SimpleCounted = Readonly<{ long: CountedSide | null; short: CountedSide | null; close: Readonly<{ request: Readonly<{ side: Side }>; usd: number }> | null }>;

/** A side of the simple ticket as the rules ask it: its quote's order. */
export function quotedPlanOrder(side: CountedSide | null): PlanOrder {
  if (!side) return NO_PLAN_ORDER;
  const t = side.quote.ticket;
  return { opens: t.opening > 0, size: t.sizeNumber, valueUsd: t.sizeNumber * t.entry, leverage: side.quote.leverage, reduces: onlyReduces(t), ...(side.quote.atRisk ? { risk: side.quote.atRisk } : {}) };
}

/**
 * Each button of the simple ticket as the rules ask it: the side a position is held against closes it whole — a way
 * out, whatever amount is typed; the other side is its quote (adding to the position, or opening one).
 */
export function simplePlanOrders(count: SimpleCounted): Readonly<Record<Side, PlanOrder>> {
  const closing = count.close?.request.side ?? null;
  const of = (side: Side): PlanOrder => (closing === side ? { opens: false, size: null, valueUsd: count.close?.usd ?? null, leverage: null, reduces: true } : quotedPlanOrder(count[side]));
  return { long: of('long'), short: of('short') };
}

/**
 * The sides the «Plan first» card plans: the professional ticket's own side, the simple ticket's both — never a side whose
 * order only works the position down. None — the card is not shown at all.
 */
export function plannedSides(at: 'pro' | 'simple', side: Side | null, orders: Readonly<Partial<Record<Side, PlanOrder>>>): readonly Side[] {
  const sides: readonly Side[] = at === 'pro' ? (side ? [side] : []) : ['long', 'short'];
  return sides.filter((s) => orders[s]?.reduces !== true);
}
