'use client';

import { useState } from 'react';
import { useFormat, useT } from '@/i18n/client';
import { useJournalExtra, type DiaryMood, type DiaryNote } from '@/lib/portfolio/journal-extra';
import { usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import k from './journal-insight.module.css';
import j from './journal-page.module.css';
import v from './journal-v2.module.css';
import { localDate } from './journal-words';

const HOUR = 3_600_000;
const MOODS: readonly DiaryMood[] = ['calm', 'focused', 'tired', 'tilted'];

export type DiaryWeekLike = Readonly<{
  since: number;
  until: number;
  count: number;
  wins: number;
  winShare: number;
  net: number;
  costs: number;
  breaks: number;
  vsPrev: number | null;
  part: boolean;
  withTrend: Readonly<{ count: number; net: number }>;
  againstTrend: Readonly<{ count: number; net: number }>;
  planKept: Readonly<{ count: number; net: number }>;
  planBroken: Readonly<{ count: number; net: number }>;
  days: readonly Readonly<{ day: string; since: number; count: number; wins: number; net: number; costs: number; breaks: number }>[];
}>;

const tone = (n: number) => (n > 0.004 ? s.up : n < -0.004 ? s.down : '');

function NoteEditor({
  entryKey,
  note,
  onSave,
}: {
  entryKey: string;
  note: DiaryNote | undefined;
  onSave: (key: string, next: Omit<DiaryNote, 'updatedAt'>) => void;
}) {
  const t = useT('traderJournal');
  const [plan, setPlan] = useState(note?.plan ?? '');
  const [review, setReview] = useState(note?.review ?? '');
  const [mood, setMood] = useState<DiaryMood | null>(note?.mood ?? null);

  const commit = (nextPlan: string, nextReview: string, nextMood: DiaryMood | null) => {
    onSave(entryKey, { plan: nextPlan, review: nextReview, mood: nextMood });
  };

  return (
    <div className={v.diaryEditor}>
      <div>
        <label style={{ display: 'block', fontSize: 11, color: 'var(--text-faint)', marginBottom: 4 }}>{t('v2.diary.planLabel')}</label>
        <textarea
          className={v.diaryArea}
          value={plan}
          placeholder={t('v2.diary.planHint')}
          onChange={(e) => setPlan(e.target.value)}
          onBlur={() => commit(plan, review, mood)}
        />
      </div>
      <div>
        <label style={{ display: 'block', fontSize: 11, color: 'var(--text-faint)', marginBottom: 4 }}>{t('v2.diary.reviewLabel')}</label>
        <textarea
          className={v.diaryArea}
          value={review}
          placeholder={t('v2.diary.reviewHint')}
          onChange={(e) => setReview(e.target.value)}
          onBlur={() => commit(plan, review, mood)}
        />
      </div>
      <div className={v.moodRow}>
        <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('v2.diary.moodLabel')}</span>
        {MOODS.map((m) => (
          <button
            key={m}
            type="button"
            className={v.moodChip}
            aria-pressed={mood === m}
            onClick={() => {
              const next = mood === m ? null : m;
              setMood(next);
              commit(plan, review, next);
            }}
          >
            {t(`v2.diary.moods.${m}` as Parameters<typeof t>[0])}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Interactive Trading Diary:
 * Weekly cards with emerald/coral top accent stripe, visual "Mirror of the week",
 * inline editable Week AND Day notes (Pre-plan, Post-review, Mood) with auto-save on blur/click.
 */
export function JournalDiary({
  weeks,
  sampleDiary,
  onDay,
}: {
  weeks: readonly DiaryWeekLike[];
  sampleDiary?: Readonly<Record<string, DiaryNote>>;
  onDay: (day: string) => void;
}) {
  const t = useT('traderJournal');
  const ti = useT('journalInsight');
  const f = useFormat();
  const diary = useJournalExtra((st) => st.diary);
  const saveDiary = useJournalExtra((st) => st.saveDiary);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const merged = (key: string): DiaryNote | undefined => diary[key] ?? sampleDiary?.[key];

  return (
    <div className={v.diaryGrid} data-testid="journal-weeks">
      {weeks.map((w) => {
        const weekKey = `week:${new Date(w.since).toISOString().slice(0, 10)}`;
        const wNote = merged(weekKey);
        const isWeekOpen = openKey === weekKey;
        const planTotal = w.planKept.count + w.planBroken.count;
        const planPct = planTotal > 0 ? Math.round((w.planKept.count / planTotal) * 100) : null;
        return (
          <section
            key={w.since}
            className={`${v.glass} ${v.weekCard} ${w.net > 0.004 ? v.weekCardUp : w.net < -0.004 ? v.weekCardDown : ''}`}
            data-testid="journal-week"
          >
            <div className={k.weekHead}>
              <h3>{ti('weeks.range', { from: localDate(f, w.since, { month: 'short', day: 'numeric' }), to: localDate(f, w.until - 1, { month: 'short', day: 'numeric' }) })}</h3>
              <span>{ti('weeks.trades', { count: w.count })}</span>
              <b className={tone(w.net)} data-pnl="">
                {usdWord(w.net, { sign: true })}
              </b>
              <span className={s.dim}>{ti('weeks.wins', { share: `${Math.round(w.winShare * 100)}%` })}</span>
              <span className={s.dim} data-pnl="">
                {ti('weeks.costs', { usd: usdWord(w.costs) })}
              </span>
              {w.vsPrev !== null && (
                <span className={tone(w.vsPrev)} data-pnl="">
                  {ti('weeks.vsPrev', { usd: usdWord(w.vsPrev, { sign: true }) })}
                </span>
              )}
              {w.breaks > 0 && <span className={`${j.badge} ${j.badgeBad}`}>{ti('weeks.breaks', { count: w.breaks })}</span>}
              <button
                type="button"
                className={v.leakGhost}
                style={{ marginLeft: 'auto' }}
                onClick={() => setOpenKey(isWeekOpen ? null : weekKey)}
              >
                {wNote?.plan || wNote?.review ? t('v2.diary.editWeek') : t('v2.diary.addWeek')}
              </button>
            </div>

            {/* Compact visual Mirror of the week */}
            {(planPct !== null || w.withTrend.count + w.againstTrend.count > 0) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', marginTop: 8, fontSize: 12, color: 'var(--text-dim)' }}>
                {planPct !== null && (
                  <span>
                    {ti('weeks.planKept', { count: w.planKept.count, usd: usdWord(w.planKept.net, { sign: true }) })} ·{' '}
                    <span className={w.planBroken.count ? s.down : s.dim}>{ti('weeks.planBroken', { count: w.planBroken.count, usd: usdWord(w.planBroken.net, { sign: true }) })}</span>
                  </span>
                )}
                {w.withTrend.count + w.againstTrend.count > 0 && (
                  <span>
                    {ti('weeks.withTrend', { count: w.withTrend.count, usd: usdWord(w.withTrend.net, { sign: true }) })} ·{' '}
                    {ti('weeks.againstTrend', { count: w.againstTrend.count, usd: usdWord(w.againstTrend.net, { sign: true }) })}
                  </span>
                )}
              </div>
            )}

            {isWeekOpen && <NoteEditor key={weekKey} entryKey={weekKey} note={wNote} onSave={saveDiary} />}
            {!isWeekOpen && (wNote?.review || wNote?.plan) && (
              <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--text-dim)' }}>{wNote.review || wNote.plan}</p>
            )}

            <div className={k.days} style={{ marginTop: 10 }}>
              {w.days.map((d) => {
                const dNote = merged(d.day);
                const isDayOpen = openKey === d.day;
                return (
                  <div key={d.day}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button type="button" className={k.dayRow} onClick={() => onDay(d.day)} title={ti('weeks.dayOpen')} data-testid="journal-week-day">
                        <b>{localDate(f, d.since + 12 * HOUR, { weekday: 'short', month: 'short', day: 'numeric' })}</b>
                        <span>{ti('weeks.trades', { count: d.count })}</span>
                        <span className={tone(d.net)} data-pnl="">
                          {usdWord(d.net, { sign: true })}
                        </span>
                        <span className={s.dim} data-pnl="">
                          {ti('weeks.costs', { usd: usdWord(d.costs) })}
                        </span>
                        <span>
                          {d.breaks > 0 ? <span className={`${j.badge} ${j.badgeBad}`}>{ti('weeks.breaks', { count: d.breaks })}</span> : <span className={`${s.dim} ${k.noBreak}`}>—</span>}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={`${v.iconBtn} ${dNote?.plan || dNote?.review ? v.iconBtnOn : ''}`}
                        title={t('v2.diary.dayNote')}
                        onClick={() => setOpenKey(isDayOpen ? null : d.day)}
                      >
                        ✎
                      </button>
                    </div>
                    {isDayOpen && <NoteEditor key={d.day} entryKey={d.day} note={dNote} onSave={saveDiary} />}
                    {!isDayOpen && (dNote?.review || dNote?.plan) && (
                      <p style={{ margin: '0 0 6px 4px', fontSize: 12, color: 'var(--text-faint)' }}>
                        {dNote.mood ? `[${t(`v2.diary.moods.${dNote.mood}` as Parameters<typeof t>[0])}] ` : ''}
                        {dNote.review || dNote.plan}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
