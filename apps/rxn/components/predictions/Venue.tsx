'use client';

import { useT } from '@/i18n/client';
import { isAggEvent, venueName } from '@/lib/predictions/agg-event';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { venuesInOrder } from '@/lib/predict-browse/names';
import s from './predictions.module.css';

/**
 * Where an event trades, as one mark: Hyperliquid itself — the RXN ticket, RXN's key — or the venues AGG
 * routes to (Polymarket, Kalshi…), named by the first and how many more. Every venue in full on hover and to a screen
 * reader; never a sentence on the card or the ticket.
 */
export function VenueMark({ event }: { event: PredictionEvent }) {
  const t = useT('predictions');
  const agg = isAggEvent(event);
  /*
   * The first venue named is one RXN buys on: Kalshi and the other venues that need the person's own key come
   * last — «Polymarket +1», never «Kalshi +1» for a buy that goes to Polymarket. AGG may route to Hyperliquid among
   * others: it comes after the rest, so the mark never reads as RXN's own.
   */
  const venues = venuesInOrder(event.agg?.venues ?? []).map(venueName);
  const text = agg ? (venues.length > 1 ? `${venues[0]} +${venues.length - 1}` : (venues[0] ?? 'AGG')) : 'Hyperliquid';
  const said = agg ? t('v2.venueAgg', { venues: venues.join(', ') || 'AGG' }) : t('v2.venueHl');
  return (
    <span className={`${s.venue} ${agg ? s.venueAgg : s.venueHl}`} role="img" aria-label={said} title={said} data-venue={agg ? 'agg' : 'hyperliquid'}>
      {agg ? (
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <circle cx="3" cy="8.5" r="1.8" />
          <circle cx="9" cy="3.5" r="1.8" />
          <path d="M4.5 7.3l3-2.6" />
        </svg>
      ) : (
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <circle cx="6" cy="6" r="5" fill="currentColor" opacity="0.25" />
          <circle cx="6" cy="6" r="2.6" fill="currentColor" />
        </svg>
      )}
      <span aria-hidden="true">{text}</span>
    </span>
  );
}
