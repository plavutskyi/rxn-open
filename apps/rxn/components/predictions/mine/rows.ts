'use client';

import { useT } from '@/i18n/client';
import { venueName } from '@/lib/predictions/agg-event';
import type { MineRow } from '@/lib/predictions/held-mine';
import { usePredictions } from '@/lib/predictions/store';

/** Where a row trades, as people know the venues: «Hyperliquid», «Polymarket · Limitless». */
export const venuesOf = (row: Pick<MineRow, 'venues'>): string => row.venues.map((v) => (v === 'hyperliquid' ? 'Hyperliquid' : venueName(v))).join(' · ');

/** Opens a row's event on the tab: a Hyperliquid side on that outcome and side, an AGG event by its id. */
export function openRowEvent(row: Pick<MineRow, 'eventId' | 'hl'>): void {
  if (!row.eventId) return;
  if (row.hl) usePredictions.getState().openEvent(row.eventId, row.hl.leg, row.hl.side, true);
  else usePredictions.getState().openEvent(row.eventId);
}

/**
 * Why a position is held to the result, in the page's words: it settles with its market all the same. No share free to
 * sell is shares resting in the person's own order — said so, never «no one is buying».
 */
export function useHoldWords(): (row: Pick<MineRow, 'hold' | 'source'>) => string {
  const t = useT('predictMine');
  return (row) => {
    switch (row.hold) {
      case 'thin':
        return t('why.thin');
      case 'below-least':
        return row.source === 'agg' ? t('why.belowLeastAgg') : t('why.belowLeast');
      case 'no-shares':
        return t('why.inOrder');
      default:
        return t('why.noBid');
    }
  };
}
