'use client';

import { useT } from '@/i18n/client';
import { venueName } from './agg-event';
import type { AggOrder } from './agg-order';

/**
 * An AGG order's line in the page's language: how it ended — filled on its venues, in part, not filled with the venue's
 * word — or why nothing was sent: AGG's mode not read, or switched since the price; any other refusal by its short
 * reason (`not-sent.ts`), in the page's language. Null for an order still out or not known: the ticket says that in place of the buy.
 */
export function useAggOrderLine(order: AggOrder | null): string | null {
  const t = useT('predictions');
  const tm = useT('predictMoney');
  if (!order) return null;
  switch (order.state) {
    case 'filled':
      return t('agg.filled', { venues: order.venues.map(venueName).join(', ') || t('agg.theVenue') });
    case 'partly':
      return t('agg.partly');
    case 'notFilled':
      return order.words ? t('agg.notFilledWhy', { error: order.words }) : t('agg.notFilled');
    case 'refused':
      if (order.why === 'mode-changed') return tm('ticket.changed');
      if (order.why === 'mode-unknown') return tm('ticket.unread');
      return order.reason ? tm('ticket.notSent', { reason: tm('notSent', { reason: order.reason }) }) : (order.words ?? t('agg.orderNotTaken'));
    default:
      return null;
  }
}
