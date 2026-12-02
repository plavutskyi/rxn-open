import type { ChartAction } from '@/lib/trading/chart-layer';
import type { PriorityAhead } from '@/lib/trading/priority-feed';
import { useTrading } from '@/lib/trading/store';
import type { DepthBook } from '@/lib/trading/tools/quote';
import { planLetsOrder, planSentOrder } from './ticket/plan-gate';

/**
 * One chart action through the trading store — the trade tools underneath: the chart's «+», a draft dragged, the Scalp
 * desk's keys. A new order that opens asks the person's own rules first, as the ticket's button does (`planLetsOrder`): held, it says why and nothing goes; a cancel, a move, a close and exits never wait. `reviewed` — what
 * the order's review showed of the desk's priority: `px`, the price it counted the fee at — the order's fee is
 * counted at it as it leaves — and `review`, its verdict (null — none in play): the order never leaves with more.
 * Absent — no review (one click, the desk's keys): the priority is read as the order leaves, as ever.
 */
export function runAction(action: Exclude<ChartAction, { kind: 'refuse' }>, book: DepthBook | null, reviewed?: Readonly<{ px?: number | null; review: PriorityAhead | null }>) {
  const trading = useTrading.getState();
  switch (action.kind) {
    case 'cancel':
      return trading.cancel(action.coin, action.oid);
    case 'modify':
      return trading.modify(action.coin, action.oid, action.price);
    case 'close':
      return trading.close(action.coin, action.share);
    case 'tpsl':
      return trading.positionTpsl(action.coin, action.tp, action.sl);
    case 'place': {
      const request = action.request;
      if (!planLetsOrder(request, book)) return Promise.resolve(null);
      const live = reviewed === undefined ? { book } : { book, priorityReview: reviewed.review, ...(reviewed.px === undefined ? {} : { priorityPx: reviewed.px }) };
      return trading.place(request, live).then((outcome) => (planSentOrder(request, outcome?.ok === true), outcome));
    }
  }
}
