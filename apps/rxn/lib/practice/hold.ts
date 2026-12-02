import type { ChartIntentDraft } from '../chart/contract.ts';
import type { BookSnapshot, SavedOrder } from './book.ts';
import type { PaperRules } from './types.ts';

/**
 * What the practice book holds as margin — its kept orders, its kept books and a resting order's — apart from the book
 * itself: the book runs on the chart core's paper executor, and what counts a balance (`account.ts`) needs none of it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const ROUND = 1e8;
const money = (value: number) => Math.round(value * ROUND) / ROUND;

/** What a kept order holds while it rests: its value at its price over its leverage, and the taker's fee. */
export function savedHold(o: SavedOrder, feeTaker: number): number {
  if (o.type !== 'entry') return 0;
  const price = Number(o.price ?? 0);
  const trigger = Number(o.trigger ?? 0);
  const at = o.kind === 'stop' ? trigger : o.kind === 'stop_limit' ? Math.max(price, trigger) : price;
  const value = Number(o.size) * at;
  return money(value / Number(o.leverage) + value * feeTaker);
}

/** What a kept book holds: its position's margin and its resting orders'. */
export function keptMargin(snapshot: BookSnapshot, feeTaker: number): number {
  return money(Number(snapshot.position?.margin ?? 0) + snapshot.orders.reduce((sum, o) => sum + savedHold(o, feeTaker), 0));
}

/** The margin an order that may open a position holds while it rests — as the core's executor counts it. */
export function holdOf(draft: ChartIntentDraft, rules: PaperRules): number {
  if (draft.action !== 'perp_order' || draft.purpose !== 'entry' || !draft.size) return 0;
  const size = Number(draft.size.units) / 10 ** draft.size.decimals;
  const price = Number(draft.params.price ?? 0);
  const trigger = Number(draft.params.trigger ?? 0);
  const at = draft.kind === 'stop' ? trigger : draft.kind === 'stop_limit' ? Math.max(price, trigger) : price;
  if (!(size > 0 && at > 0)) return 0;
  const value = size * at;
  return money(value / Number(rules.leverage) + value * Number(rules.fee_taker));
}
