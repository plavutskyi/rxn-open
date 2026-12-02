'use client';

import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n/client';
import { keptMe, useMe } from '@/lib/points/me';
import { cents } from '@/lib/predictions/chance';
import { aggPaper } from '@/lib/predictions/held-agg';
import { useAggHeld } from '@/lib/predictions/held-feed';
import { mineRows, type MineRow } from '@/lib/predictions/held-mine';
import type { PredictionEvent } from '@/lib/predictions/hip4';
import { usePredictions } from '@/lib/predictions/store';
import { useWindows } from '@/lib/window/store';
import { CashOut } from '../mine/CashOut';
import { shares as sharesText, signedPct, signedUsd, tone, usd } from '../mine/format';
import { Paper } from '../mine/Paper';
import { venuesOf } from '../mine/rows';
import { useSideName } from '../sideName';
import e from './event.module.css';

/** The place on the page the ticket's «See position» scrolls to. */
export const POSITION_ID = 'agg-position';

/**
 * «Your position» on an AGG event's own page: what the person holds of this event, as «Mine» reads it — each
 * side held with its shares, what a share cost on average, its price now, the worth and the result in dollars and per
 * cent, a loss as plainly as a gain — and «Cash out», the same sheet as «Mine»'s. Read from the address the person is
 * known by here, and again whenever a trade ends anywhere on the page (`agg-again.ts`): a buy shows here without a
 * reload once AGG lists it. Nothing held, nothing drawn. AGG's made-up money says «Paper».
 */
export function EventPosition({ event }: { event: PredictionEvent }) {
  const t = useT('predictions');
  /* «Yes», «No», «Draw» in the page's language, as the ticket says them. */
  const named = useSideName(event.title);
  const desk = useWindows((st) => st.desk);
  const me = useMe((st) => st.address);
  const [kept, setKept] = useState<string | null>(null);
  useEffect(() => setKept(keptMe()), []);
  const address = me ?? kept;
  const { account } = useAggHeld(event.agg ? address : null);
  const paper = aggPaper(account?.session ?? null);
  const rows = useMemo(() => mineRows([], (account?.rows ?? []).filter((r) => r.eventId === event.id), paper).rows, [account, event.id, paper]);
  /* The row whose cash out is open, as it was when opened: the sheet keeps it after a sale takes the row away. */
  const [cashing, setCashing] = useState<MineRow | null>(null);
  const live = cashing ? (rows.find((r) => r.key === cashing.key) ?? null) : null;
  if (!event.agg || !address || (rows.length === 0 && !cashing)) return null;
  return (
    <section id={POSITION_ID} className={e.position} aria-label={t('position.title')} data-testid="event-position">
      <p className={e.positionHead}>{t('position.title')}</p>
      {rows.map((row) => (
        <div key={row.key} className={e.positionRow} data-testid="event-position-row">
          <span className={e.positionWhat}>
            <b>{named(row.side)}</b>
            <small>
              {venuesOf(row)}
              {row.paper && <Paper />}
            </small>
          </span>
          <dl className={e.positionFigures}>
            <div>
              <dt>{t('position.shares')}</dt>
              <dd>{sharesText(row.shares)}</dd>
            </div>
            <div>
              <dt>{t('position.average')}</dt>
              <dd>{row.average !== null ? cents(row.average) : '—'}</dd>
            </div>
            <div>
              <dt>{t('position.now')}</dt>
              <dd>{row.price !== null ? cents(row.price) : '—'}</dd>
            </div>
            <div>
              <dt>{t('position.value')}</dt>
              <dd>{row.value !== null ? usd(row.value) : '—'}</dd>
            </div>
            <div>
              <dt>{t('position.result')}</dt>
              <dd className={tone(row.pnl, e.up, e.down)}>
                {row.pnl !== null ? signedUsd(row.pnl) : '—'}
                {row.pnlPct !== null && <small> {signedPct(row.pnlPct)}</small>}
              </dd>
            </div>
          </dl>
          {row.hold === null ? (
            <button type="button" className={e.positionCash} onClick={() => setCashing(row)} data-testid="event-position-cash">
              {t('position.cashOut')}
            </button>
          ) : (
            <span className={e.positionHold}>{t('position.hold')}</span>
          )}
        </div>
      ))}
      <CashOut row={cashing} live={live} address={address} session={account?.session ?? null} desk={desk} onClose={() => setCashing(null)} />
    </section>
  );
}

/** The ticket's «See position»: the phone's ticket sheet closed, then to the position on this page where it is drawn, else to «Mine». */
export function toPosition(openMine: () => void): void {
  usePredictions.getState().setSheet(false);
  requestAnimationFrame(() => {
    const place = document.getElementById(POSITION_ID);
    if (place) place.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else openMine();
  });
}
