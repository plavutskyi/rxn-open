'use client';

import { useEffect } from 'react';
import { useT } from '@/i18n/client';
import { startEventAlerts, useEventAlerts } from '@/lib/predictions/alerts-feed';
import { usePredictEvent } from '@/lib/predictions/event/client';
import { usePredictions } from '@/lib/predictions/store';
import { useRuleWords } from './Alerts';
import e from './event.module.css';

/**
 * Every alert set on an event, in one place on the radar: each its event and outcome — a tap opens it — its rule,
 * and a cross that removes it. Nothing set, or the deployment without the event page's new parts: nothing at all.
 */
export function AlertsList() {
  const t = useT('predictEvent');
  const on = usePredictEvent();
  const alerts = useEventAlerts((st) => st.alerts);
  const rule = useRuleWords();
  useEffect(() => startEventAlerts(), []);
  if (!on || alerts.length === 0) return null;
  return (
    <section className={e.radarList} aria-labelledby="radar-event-alerts" data-event-alerts-list="">
      <h4 id="radar-event-alerts" className={e.radarHead}>
        {t('alert.head')} <small>{alerts.length}</small>
      </h4>
      {alerts.map((a) => {
        const words = rule(a);
        const what = a.outcome ? `${a.title} · ${a.outcome}` : a.title;
        return (
          <div key={a.id} className={e.radarRow}>
            <button type="button" className={e.open} onClick={() => usePredictions.getState().openEvent(a.event)} title={what}>
              {what}
            </button>
            <span className={e.radarRule}>{words}</span>
            <button type="button" className={e.remove} aria-label={t('alert.remove', { rule: `${what} · ${words}` })} onClick={() => useEventAlerts.getState().remove(a.id)}>
              <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M2 2l6 6M8 2l-6 6" />
              </svg>
            </button>
          </div>
        );
      })}
    </section>
  );
}
