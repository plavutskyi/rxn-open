'use client';

import { useT } from '@/i18n/client';
import { useSpotDesk } from '@/lib/spot/desk';
import type { ListedPair } from '@/lib/spot/list';
import { SpotProDoor } from '../../trading/door';
import s from './pro.module.css';

/**
 * The spot ticket: Live or Demo over the form — the same two words as the terminal's switch. Live is the account's own —
 * its balances, its RXN key, the terminal's first steps; Demo fills the same order on a paper account kept on this device
 * and sends nothing. Both work out the order with the engine's spot quote, so both come through the door to trading
 * code: the page itself stands only in a build that trades spot.
 */
export function SpotTicket({ pair }: { pair: ListedPair }) {
  const t = useT('spot');
  const mode = useSpotDesk((st) => st.mode);
  return (
    <section className={s.ticket} aria-label={t('ticket.label', { name: pair.name })} data-testid="spot-ticket">
      <div className={s.ticketHead}>
        <div className={s.modes} role="radiogroup" aria-label={t('ticket.modeLabel')}>
          {(['live', 'practice'] as const).map((key) => (
            <button key={key} type="button" role="radio" aria-checked={mode === key} className={`${s.mode} ${key === 'practice' ? s.modePractice : ''}`} onClick={() => useSpotDesk.getState().setMode(key)} data-testid={`spot-mode-${key}`}>
              {t(`ticket.${key}`)}
            </button>
          ))}
        </div>
        <span className={s.chip}>{t('ticket.noLeverage')}</span>
      </div>
      {SpotProDoor && <SpotProDoor part="ticket" mode={mode} pair={pair} />}
    </section>
  );
}
