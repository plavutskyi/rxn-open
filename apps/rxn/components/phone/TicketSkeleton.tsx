'use client';

import { useT } from '@/i18n/client';
import s from './skeleton.module.css';

/**
 * The ticket's shape while its code and the market come: the market's row, the amount, its chips, Long and
 * Short, the two lines under them — where the simple ticket will stand, so nothing jumps when it does. Never words like
 * «Reading the market…» on an empty sheet — on a phone's sheet and in a desk's panel alike. Its own small style: the
 * ticket's chunk that carries it carries nothing of the phone's page.
 */
export function TicketSkeleton() {
  const t = useT('phone');
  return (
    <div className={s.skeleton} role="status" aria-busy="true" aria-label={t('ticket.loading')} data-testid="ticket-skeleton">
      <div className={s.skRow}>
        <span className={s.sk} style={{ width: 72, height: 22 }} />
        <span className={s.sk} style={{ width: 118, height: 44 }} />
      </div>
      <span className={s.sk} style={{ width: 150, height: 14 }} />
      <span className={s.sk} style={{ height: 52 }} />
      <div className={s.skRow}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={s.sk} style={{ width: 52, height: 44 }} />
        ))}
      </div>
      <div className={s.skPair}>
        <span className={`${s.sk} ${s.skLong}`} style={{ height: 52 }} />
        <span className={`${s.sk} ${s.skShort}`} style={{ height: 52 }} />
      </div>
      <span className={s.sk} style={{ height: 34 }} />
      <span className={s.sk} style={{ height: 34 }} />
    </div>
  );
}
