'use client';

import { useEffect, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import type { Book } from '@/lib/book/book';
import type { ScreenRow } from '@/lib/predict-screener/rows';
import { holdBook } from '@/lib/predictions/feed';
import { usePredictDayPlan } from '@/lib/predictions/day-plan';
import { formatChanceDisplay, formatStakePayout, QUICK_STAKES, usePredictPrefs } from '@/lib/predictions/prefs';
import { usePredictions } from '@/lib/predictions/store';
import { BOTS } from '../ladder-door';
import { CompactDualBook } from '../DualOrderbook';
import { useSideName } from '../sideName';
import s from './screener.module.css';

/**
 * Live Side Inspector panel for the Prediction Screener:
 * Clicking any screener row opens its live book & depth, quick stake payout math, Day Plan pin,
 * and 1-click links to the full Event Ticket, Ladder Bot, or linked Perp without leaving the table.
 */
export function PredictInspector({
  row,
  onClose,
  onOpenFull,
}: {
  row: ScreenRow;
  onClose: () => void;
  onOpenFull: (row: ScreenRow) => void;
}) {
  const t = useT('predictScreener');
  const tp = useT('predictPro');
  const f = useFormat();
  const href = useHref();
  const named = useSideName(row.wire.title);
  const oddsFormat = usePredictPrefs((st) => st.oddsFormat);
  const quickStake = usePredictPrefs((st) => st.quickStake);
  const setQuickStake = usePredictPrefs((st) => st.setQuickStake);
  const pins = usePredictDayPlan((st) => st.pins);
  const togglePin = usePredictDayPlan((st) => st.togglePin);

  const [book, setBook] = useState<Book | null>(null);

  useEffect(() => {
    setBook(null);
    return holdBook(row.sideCoin, setBook);
  }, [row.sideCoin]);

  const sideLabel = row.wire.leg ? named(row.wire.leg) : named(row.sideLabel);
  const pinned = pins.some((p) => p.eventId === row.wire.event);
  const bestAsk = book?.asks?.[0]?.price ?? row.figures.chance;
  const payout = bestAsk !== null && bestAsk > 0 && bestAsk < 1 ? formatStakePayout(quickStake, bestAsk) : null;
  const perpCoin = row.wire.price?.perp ?? null;
  const ladderEligible = BOTS && !row.sideCoin.startsWith('pm:') && row.cls === 'crypto' && row.figures.leftMs !== null && row.figures.leftMs > 5 * 60_000 && row.figures.leftMs <= 26 * 3_600_000;

  return (
    <aside className={s.inspector} aria-label={tp('inspector.title')} data-screener-inspector="">
      <div className={s.inspHead}>
        <span className={s.chip}>{t(`classes.${row.cls}`)}</span>
        <button type="button" className={s.inspClose} aria-label={tp('inspector.close')} onClick={onClose}>
          ×
        </button>
      </div>

      <h3 className={s.inspTitle}>{row.wire.title}</h3>
      <div className={s.inspPriceRow}>
        <span className={s.side}>{sideLabel}</span>
        <b className={s.inspChance}>
          {row.figures.chance !== null ? formatChanceDisplay(row.figures.chance, oddsFormat) : t('thinChance')}
        </b>
        {row.figures.move24h !== null && (
          <span className={row.figures.move24h >= 0 ? s.up : s.down}>
            {row.figures.move24h > 0 ? '+' : ''}
            {row.figures.move24h.toFixed(1)}pt
          </span>
        )}
      </div>

      <div className={s.inspStats}>
        <div>
          <span>{t('cols.volume')}</span>
          <b>{f.usd(row.figures.volume ?? 0, { notation: 'compact', maximumFractionDigits: 1 })}</b>
        </div>
        <div>
          <span>{t('cols.spread')}</span>
          <b>{row.figures.spread !== null ? `${row.figures.spread.toFixed(1)}¢` : '—'}</b>
        </div>
        <div>
          <span>{t('cols.passes')}</span>
          <b>{row.figures.passes !== null ? f.usd(row.figures.passes, { notation: 'compact', maximumFractionDigits: 1 }) : '—'}</b>
        </div>
        {row.figures.perpGap !== null && (
          <div>
            <span>{t('cols.perp')}</span>
            <b className={row.figures.perpGap >= 0 ? s.up : s.down}>
              {row.figures.perpGap > 0 ? '+' : ''}
              {row.figures.perpGap.toFixed(1)}pt
            </b>
          </div>
        )}
      </div>

      <div className={s.inspCalc}>
        <div className={s.inspStakeBar}>
          <span>{tp('inspector.quickStake')}</span>
          <div className={s.inspStakeBtns}>
            {QUICK_STAKES.map((amt) => (
              <button
                key={amt}
                type="button"
                aria-pressed={quickStake === amt}
                onClick={() => setQuickStake(amt)}
              >
                ${amt}
              </button>
            ))}
          </div>
        </div>
        <div className={s.inspPayout}>
          <span>{tp('inspector.ifRight')}</span>
          <b>{payout ?? '—'}</b>
        </div>
      </div>

      <CompactDualBook book={book} title={sideLabel} />

      <div className={s.inspActions}>
        <button type="button" className={s.inspPrimary} onClick={() => onOpenFull(row)}>
          {tp('inspector.openTicket')}
        </button>
        <div className={s.inspSubActions}>
          <button
            type="button"
            className={s.inspGhost}
            aria-pressed={pinned}
            onClick={() =>
              togglePin({
                eventId: row.wire.event,
                coin: row.sideCoin,
                title: row.wire.title,
                side: row.figures.side,
                sideLabel,
                refChance: row.figures.chance,
              })
            }
          >
            {pinned ? tp('dayPlan.pinned') : tp('dayPlan.pin')}
          </button>
          {ladderEligible && (
            <button
              type="button"
              className={s.inspGhost}
              onClick={() => usePredictions.getState().openLadderFor(row.wire.event)}
            >
              {tp('ladderAction.run')}
            </button>
          )}
          {perpCoin && (
            <a className={s.inspGhost} href={href(`/trade?market=${encodeURIComponent(perpCoin)}`)}>
              {perpCoin} · {tp('radarPro.perpBtn')}
            </a>
          )}
        </div>
      </div>
    </aside>
  );
}
