'use client';

import { useEffect } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { alertTag } from '@/lib/predictions/alerts';
import { eventPath, startEventAlerts, useEventAlerts, watchEventAlerts } from '@/lib/predictions/alerts-feed';
import { chancePercent } from '@/lib/predictions/chance';
import { readPredictEvent, usePredictEventSwitch } from '@/lib/predictions/event/client';
import type { Note } from '@/lib/pwa/notes';
import { notify, useAlerts } from '@/lib/pwa/notify';

/**
 * Alerts on an event's chance on any page of the terminal: while one is set, notifications are on and the
 * deployment draws the event page's new parts (`RXN_PREDICT_EVENT`), the alerts' books are held and each is said once it
 * speaks — «moved N points», «reached X %» — as a price alert the person set (the notifications screen's row for
 * those), in the page's words; a tap opens the event. Nothing is asked of the server while no alert is set. It only
 * tells: no order, no key.
 */
export function EventAlertsWatch() {
  const t = useT('predictEvent');
  const f = useFormat();
  const any = useEventAlerts((st) => st.alerts.length > 0);
  const on = usePredictEventSwitch((st) => st.on);
  const notifying = useAlerts((st) => st.on);
  useEffect(() => startEventAlerts(), []);
  useEffect(() => {
    if (any) void readPredictEvent();
  }, [any]);
  useEffect(() => {
    if (!any || !on || !notifying) return;
    return watchEventAlerts((alert, chance) => {
      const title = alert.outcome ? `${alert.title} · ${alert.outcome}` : alert.title;
      const from = alert.rule.kind === 'move' ? alert.rule.from : alert.start;
      const head =
        alert.rule.kind === 'move'
          ? t('alert.noteMove', { title, dir: chance >= from ? 'up' : 'down', points: f.number(Math.abs(chance - from) * 100, { maximumFractionDigits: 1 }) })
          : t('alert.noteReach', { title, chance: chancePercent(chance) });
      const note: Note = { kind: 'price', title: head, body: t('alert.noteBody', { chance: chancePercent(chance), from: chancePercent(from) }), tag: alertTag(alert), url: eventPath(alert.event), urgent: false };
      void notify(note);
    });
  }, [any, on, notifying, t, f]);
  return null;
}
