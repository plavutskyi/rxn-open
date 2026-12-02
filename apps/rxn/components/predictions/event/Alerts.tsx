'use client';

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { useFormat, useT } from '@/i18n/client';
import type { Format } from '@/i18n/format';
import { ALERT_PAUSE_MS, ALERTS_MOST, alertChance, alertDropped, movePoints, newAlert, reachLevel, type EventAlert } from '@/lib/predictions/alerts';
import { alertId, startEventAlerts, useEventAlerts } from '@/lib/predictions/alerts-feed';
import { chancePercent } from '@/lib/predictions/chance';
import { namedSides, type PredictionEvent, type PredictionMarket } from '@/lib/predictions/hip4';
import { usePredictions } from '@/lib/predictions/store';
import { permissionNow, useAlerts } from '@/lib/pwa/notify';
import { useOutcomeName } from '../parts';
import e from './event.module.css';

/**
 * «Alert me» on an event's chance: the bell beside the star opens one small form — «Moves by N points» or
 * «Reaches X %» on the outcome in sight — and the alerts set on the event stand under its figures, each removed with one
 * tap. Said through the terminal's own notifications (`lib/pwa/notify.ts`), so turning them on is the same one tap.
 */

/** Whether the form is open: the bell in the head and the form under the figures are two places of one choice. */
const usePanel = create<{ open: boolean }>(() => ({ open: false }));

const BELL = 'M4 11V7a4 4 0 018 0v4l1.5 1.5h-11zM6.5 14h3';

function BellIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d={BELL} />
    </svg>
  );
}

/** Points as the page writes them: «5», «2.5». */
const pointsOf = (f: Format, fraction: number) => f.number(fraction * 100, { maximumFractionDigits: 1 });

/** An alert's rule in a few words: «Moves 5 pts», «Reaches 70%», «Falls to 30%». */
export function useRuleWords(): (alert: Pick<EventAlert, 'rule'>) => string {
  const t = useT('predictEvent');
  const f = useFormat();
  return (alert) => (alert.rule.kind === 'move' ? t('alert.ruleMove', { points: pointsOf(f, alert.rule.points) }) : t('alert.ruleReach', { op: alert.rule.op, level: chancePercent(alert.rule.level) }));
}

/** The bell beside the event's star: lit while an alert is set on the event. */
export function AlertBell({ event }: { event: PredictionEvent }) {
  const t = useT('predictEvent');
  const open = usePanel((st) => st.open);
  const set = useEventAlerts((st) => st.alerts.some((a) => a.event === event.id));
  return (
    <span className={e.bellSlot}>
      <button type="button" className={`${e.bell} ${set ? e.bellOn : ''}`} aria-expanded={open} aria-label={t('alert.open', { title: event.title })} onClick={() => usePanel.setState({ open: !open })}>
        <BellIcon />
      </button>
    </span>
  );
}

/** A chip of an alert set: its rule, and a cross that removes it. */
function Chip({ alert }: { alert: EventAlert }) {
  const t = useT('predictEvent');
  const rule = useRuleWords()(alert);
  return (
    <span className={e.chip} data-alert-chip="">
      <BellIcon />
      {alert.outcome ? <span className={e.chipOutcome}>{alert.outcome} ·</span> : null}
      <span>{rule}</span>
      <button type="button" className={e.remove} aria-label={t('alert.remove', { rule: alert.outcome ? `${alert.outcome} · ${rule}` : rule })} onClick={() => useEventAlerts.getState().remove(alert.id)}>
        <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="M2 2l6 6M8 2l-6 6" />
        </svg>
      </button>
    </span>
  );
}

/**
 * The event's alerts under its figures, and the form when the bell opened it: what the alert watches (the outcome in sight,
 * in a question of several), a move or a level, the chance now beside it, «Set alert».
 */
export function EventAlerts({ event, market }: { event: PredictionEvent; market: PredictionMarket }) {
  const t = useT('predictEvent');
  const open = usePanel((st) => st.open);
  const all = useEventAlerts((st) => st.alerts);
  const alerts = all.filter((a) => a.event === event.id);
  const tops = usePredictions((st) => st.tops);
  const named = useOutcomeName(event.title);
  const ruleWords = useRuleWords();
  const chance = alertChance(tops, { yes: market.yes.coin, no: market.no.coin });
  const [kind, setKind] = useState<'move' | 'reach'>('move');
  const [points, setPoints] = useState('5');
  const [level, setLevel] = useState('');
  const [blocked, setBlocked] = useState(false);

  useEffect(() => startEventAlerts(), []);
  /* Another outcome: its own level to start from, never the last one's. */
  useEffect(() => setLevel(''), [market.yes.coin]);
  /* Another event, the form of the last one closes. */
  useEffect(() => () => usePanel.setState({ open: false }), [event.id]);
  /* A level to start from: ten points past the chance now, the way it has more room. */
  useEffect(() => {
    if (!open || level !== '' || chance === null) return;
    const now = Math.round(chance * 100);
    setLevel(String(now <= 85 ? Math.min(99, now + 10) : Math.max(1, now - 10)));
  }, [open, chance, level]);

  const typedPoints = Number(points.replace(',', '.'));
  const typedLevel = Number(level.replace(',', '.'));
  const move = movePoints(typedPoints);
  const reach = reachLevel(typedLevel);
  const valid = chance !== null && (kind === 'move' ? move !== null : reach !== null && Math.abs(reach - chance) > 1e-9);
  /* What the chance is of: an outcome of several by its name; a contest's first side by its own (its chance is that side's). */
  const outcome = event.kind === 'multi' ? named(market.label) : namedSides(market) ? market.yes.label : null;

  const save = async () => {
    if (!valid) return;
    if (!useAlerts.getState().on && !(await useAlerts.getState().turnOn())) {
      setBlocked(permissionNow() !== 'granted');
      return;
    }
    const alert = newAlert({
      id: alertId(),
      event: event.id,
      title: event.title,
      outcome,
      yes: market.yes.coin,
      no: market.no.coin,
      closesAt: event.closesAt,
      chance: alertChance(usePredictions.getState().tops, { yes: market.yes.coin, no: market.no.coin }),
      now: Date.now(),
      rule: kind === 'move' ? { kind: 'move', points: move! } : { kind: 'reach', level: reach! },
    });
    if (!alert) return;
    useEventAlerts.getState().add(alert);
    usePanel.setState({ open: false });
    setBlocked(false);
    setLevel('');
  };

  if (alerts.length === 0 && !open) return null;
  /* The device keeps at most twenty: the one this would push out is named before it is set. */
  const dropped = alertDropped(all, { yes: market.yes.coin, kind });
  const help = chance === null ? t('alert.thin') : blocked ? t('alert.blocked') : !valid ? t(kind === 'move' ? 'alert.rangeMove' : 'alert.rangeReach') : dropped ? t('alert.full', { most: String(ALERTS_MOST), title: dropped.title, rule: ruleWords(dropped) }) : t('alert.scope', { minutes: String(ALERT_PAUSE_MS / 60_000) });
  return (
    <div className={e.alerts} data-event-alerts="">
      {alerts.length > 0 && (
        <div className={e.chips}>
          {alerts.map((a) => (
            <Chip key={a.id} alert={a} />
          ))}
        </div>
      )}
      {open && (
        <form
          className={e.panel}
          onSubmit={(ev) => {
            ev.preventDefault();
            void save();
          }}
        >
          {outcome && <span className={e.panelHead}>{t('alert.on', { outcome })}</span>}
          <span className={e.kinds} role="group">
            {(['move', 'reach'] as const).map((k) => (
              <button key={k} type="button" className={e.kind} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {t(k === 'move' ? 'alert.move' : 'alert.reach')}
              </button>
            ))}
          </span>
          {kind === 'move' ? (
            <label className={e.field}>
              <input inputMode="decimal" value={points} onChange={(ev) => setPoints(ev.target.value)} aria-invalid={move === null} aria-label={t('alert.move')} />
              {t('alert.points')}
            </label>
          ) : (
            <label className={e.field}>
              <input inputMode="decimal" value={level} onChange={(ev) => setLevel(ev.target.value)} aria-invalid={reach === null} aria-label={t('alert.reach')} />%
            </label>
          )}
          {chance !== null && <span className={e.now}>{t('alert.now', { chance: chancePercent(chance) })}</span>}
          <span className={e.actions}>
            <button type="button" className={e.ghost} onClick={() => usePanel.setState({ open: false })}>
              {t('alert.cancel')}
            </button>
            <button type="submit" className={e.go} disabled={!valid}>
              {t('alert.save')}
            </button>
          </span>
          <p className={`${e.help} ${chance === null || blocked || !valid ? e.bad : ''}`}>{help}</p>
        </form>
      )}
    </div>
  );
}
