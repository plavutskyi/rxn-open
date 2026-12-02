'use client';

import { eventsFor, warningsOf } from '@/lib/calendar/events';
import { classOf } from '@/lib/market/classes';
import { useMarket } from '@/lib/market/store';
import { useTrading } from '@/lib/trading/store';
import { eventWords, listOf, useCalendarFormats, useNow } from './Events';
import { useTradeT } from './hooks';
import s from './trading.module.css';

/**
 * The «Alerts» of the Alerts & journal block on a build that trades: what is coming for the market on the desk
 * and for every market held — earnings, US macro, the hours the exchange is shut — the near ones first, in orange.
 */
export default function Alerts() {
  const t = useTradeT();
  const f = useCalendarFormats();
  const coin = useMarket((st) => st.coin);
  const notes = useMarket((st) => st.notes);
  const positions = useTrading((st) => st.account?.positions);
  const now = useNow();
  const coins = [coin, ...(positions ?? []).filter((p) => p.size !== 0 && p.coin !== coin).map((p) => p.coin)];
  const groups = coins.map((c) => ({ coin: c, events: eventsFor({ coin: c, cls: classOf(c, notes), now }) })).filter((g) => g.events.length > 0);
  if (groups.length === 0) return <p className={s.quiet}>{t('events.none', { coin })}</p>;
  return (
    <div className={s.alerts}>
      {groups.map((g) => {
        const near = new Set(warningsOf(g.events, now));
        return (
          <section key={g.coin} aria-label={t('events.comingFor', { coin: g.coin })}>
            <h3 className={s.alertsHead}>{g.coin}</h3>
            <ul className={s.list}>
              {listOf(g.events, 5).map((e) => (
                <li key={`${e.kind}:${e.at}`} className={`${s.alertRow} ${near.has(e) ? s.eventNear : ''}`}>
                  {eventWords(t, f, e, now)}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
