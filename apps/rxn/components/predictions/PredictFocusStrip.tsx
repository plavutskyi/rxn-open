'use client';

import { useState } from 'react';
import { useT } from '@/i18n/client';
import { chanceValue } from '@/lib/predictions/chance';
import { DAY_PLAN_MAX, usePredictDayPlan, type DayPlanPin } from '@/lib/predictions/day-plan';
import { formatChanceDisplay, usePredictPrefs } from '@/lib/predictions/prefs';
import { listChance, usePredictions } from '@/lib/predictions/store';
import { useMounted } from './parts';
import s from './predictions.module.css';

/**
 * Predictions Day Plan / Focus Strip:
 * Compact horizontal watchlist dock showing up to 5 pinned events with live odds, delta since pinned,
 * quick inline note editing, and 1-click navigation straight into the event's ticket.
 */
export function PredictFocusStrip() {
  const t = useT('predictPro');
  const mounted = useMounted();
  const pins = usePredictDayPlan((st) => st.pins);
  const removePin = usePredictDayPlan((st) => st.removePin);
  const updateNote = usePredictDayPlan((st) => st.updateNote);
  const events = usePredictions((st) => st.events);
  const tops = usePredictions((st) => st.tops);
  const lasts = usePredictions((st) => st.lasts);
  const oddsFormat = usePredictPrefs((st) => st.oddsFormat);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  if (!mounted || pins.length === 0) return null;

  const openPin = (pin: DayPlanPin) => {
    const st = usePredictions.getState();
    if (pin.coin) st.setWant({ event: pin.eventId, coin: pin.coin });
    st.openEvent(pin.eventId, 0, pin.side, true);
  };

  return (
    <section className={s.dayPlan} aria-label={t('dayPlan.title')} data-day-plan="">
      <div className={s.dayPlanHead}>
        <span className={s.dayPlanBadge}>
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M9.8 1.5l4.7 4.7-1.1 1.1-1.3-.3-2.6 2.6.6 2.5-1.1 1.1-2.5-2.5-3.2 3.2-1.1-1.1 3.2-3.2-2.5-2.5 1.1-1.1 2.5.6 2.6-2.6-.3-1.3z" />
          </svg>
          <span>{t('dayPlan.title')}</span>
          <small>
            {pins.length}/{DAY_PLAN_MAX}
          </small>
        </span>
        <span className={s.dayPlanHint}>{t('dayPlan.hint')}</span>
      </div>

      <div className={s.dayPlanList} role="list">
        {pins.map((pin) => {
          const ev = events.find((e) => e.id === pin.eventId);
          const m = ev?.markets.find((mk) => mk.yes.coin === pin.coin || mk.no.coin === pin.coin) ?? ev?.markets[0] ?? null;
          const liveYes = m ? chanceValue(listChance({ tops, lasts }, m)) : null;
          const liveChance = liveYes !== null ? (pin.side === 1 ? 1 - liveYes : liveYes) : pin.refChance;
          const deltaPts = liveChance !== null && pin.refChance !== null ? (liveChance - pin.refChance) * 100 : null;
          const isEditing = editing === pin.eventId;

          return (
            <div key={pin.eventId} role="listitem" className={s.dayPlanCard}>
              <div className={s.dayPlanTop}>
                <button type="button" className={s.dayPlanTitleBtn} onClick={() => openPin(pin)}>
                  <span className={s.dayPlanTitle}>{pin.title}</span>
                </button>
                <button
                  type="button"
                  className={s.dayPlanRemove}
                  aria-label={t('dayPlan.remove')}
                  onClick={() => removePin(pin.eventId)}
                >
                  ×
                </button>
              </div>
              <div className={s.dayPlanMid}>
                <span className={s.dayPlanSide}>{pin.sideLabel}</span>
                <b className={`${s.dayPlanOdds} ${s.num}`}>
                  {liveChance !== null ? formatChanceDisplay(liveChance, oddsFormat) : '—'}
                </b>
                {deltaPts !== null && Math.abs(deltaPts) >= 0.4 && (
                  <span className={`${s.dayPlanDelta} ${deltaPts > 0 ? s.up : s.down}`}>
                    {deltaPts > 0 ? '+' : ''}
                    {deltaPts.toFixed(1)}pt
                  </span>
                )}
              </div>
              {isEditing ? (
                <form
                  className={s.dayPlanNoteForm}
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateNote(pin.eventId, draft);
                    setEditing(null);
                  }}
                >
                  <input
                    type="text"
                    value={draft}
                    maxLength={100}
                    placeholder={t('dayPlan.notePlaceholder')}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={() => {
                      updateNote(pin.eventId, draft);
                      setEditing(null);
                    }}
                    autoFocus
                  />
                </form>
              ) : (
                <button
                  type="button"
                  className={s.dayPlanNoteBtn}
                  onClick={() => {
                    setDraft(pin.note);
                    setEditing(pin.eventId);
                  }}
                >
                  {pin.note || t('dayPlan.addNote')}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
