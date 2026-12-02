'use client';

import { useEffect, useMemo, useState } from 'react';
import type { BookDay } from '@/engine/journal-book';
import { calendarMonth, type ProTrade } from '@/engine/journal-pro';
import { useFormat, useT } from '@/i18n/client';
import type { DiaryNote, JournalUnit } from '@/lib/portfolio/journal-extra';
import { usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import v from './journal-v2.module.css';
import { deviceOffset, localDate } from './journal-words';

/**
 * Interactive Monthly PnL Calendar Heatmap:
 * - Month navigation (`‹ ›`);
 * - Proportional mint/coral heatmap shading by daily magnitude;
 * - 8th Weekly Rollup column on desktop;
 * - Trade count, rule-break indicator dot, and diary-note indicator dot per day;
 * - Works in both USD and R units, with privacy `data-pnl` support.
 */
export function JournalCalendar({
  days,
  shown,
  trades,
  broke,
  diary,
  anchorMs,
  unit,
  picked,
  onPick,
}: {
  days: readonly BookDay[];
  shown: ReadonlyMap<string, Readonly<{ net: number; costs: number }>>;
  trades: readonly ProTrade[];
  broke?: ReadonlyMap<string, readonly string[]>;
  diary: Readonly<Record<string, DiaryNote>>;
  anchorMs: number;
  unit: JournalUnit;
  picked: string | null;
  onPick: (day: string | null) => void;
}) {
  const t = useT('traderJournal');
  const f = useFormat();
  const [ym, setYm] = useState(() => {
    const d = new Date(anchorMs);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  useEffect(() => {
    const d = new Date(anchorMs);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  }, [anchorMs]);

  const shift = (delta: number) =>
    setYm((cur) => {
      const next = new Date(cur.y, cur.m + delta, 1);
      return { y: next.getFullYear(), m: next.getMonth() };
    });

  const grid = useMemo(
    () => calendarMonth({ year: ym.y, month: ym.m, days, shown, trades, broke, offset: deviceOffset }),
    [ym.y, ym.m, days, shown, trades, broke],
  );

  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => f.date(Date.UTC(2026, 10, 2 + i, 12), { weekday: 'narrow' })), [f]);
  const monthLabel = localDate(f, new Date(ym.y, ym.m, 15), { month: 'long', year: 'numeric' });
  const fmt = (net: number, rNet: number | null) => {
    if (unit === 'r' && rNet !== null) return `${rNet > 0 ? '+' : rNet < 0 ? '−' : ''}${Math.abs(rNet).toFixed(1)}R`;
    return Math.abs(net) < 10 ? usdWord(net, { sign: true }) : usdWord(Math.round(net), { sign: true, compact: true }).replace(/\.00$/, '');
  };

  return (
    <div className={`${v.glass} ${v.panel}`} data-testid="journal-calendar">
      <div className={v.panelHead}>
        <div className={v.calNav}>
          <button type="button" onClick={() => shift(-1)} aria-label={t('v2.calPrev')}>
            ‹
          </button>
          <span className={v.panelTitle} style={{ padding: '0 6px', textTransform: 'capitalize' }}>
            {monthLabel}
          </span>
          <button type="button" onClick={() => shift(1)} aria-label={t('v2.calNext')}>
            ›
          </button>
        </div>
        <div className={v.calMonthStats}>
          <span className={grid.net >= 0 ? s.up : s.down} data-pnl={unit === 'usd' ? '' : undefined}>
            <b>{fmt(grid.net, grid.rNet)}</b>
          </span>
          <span className={s.dim}>
            <span className={s.up}>{grid.winDays}</span> / <span className={s.down}>{grid.lossDays}</span>
          </span>
        </div>
      </div>

      <div className={v.calGrid8}>
        {weekdays.map((wd, i) => (
          <span key={`wd-${i}`} className={v.calHeadCell}>
            {wd}
          </span>
        ))}
        <span className={`${v.calHeadCell} ${v.calWeekHead}`}>{t('v2.calWeek')}</span>

        {grid.weeks.map((wk) => (
          <div key={`wk-${wk.week}`} style={{ display: 'contents' }}>
            {wk.cells.map((cell, ci) => {
              if (!cell.day || cell.dayNum === null) return <span key={`e-${wk.week}-${ci}`} className={`${v.calCell} ${v.calCellEmpty}`} />;
              const hasNote = Boolean(diary[cell.day]?.plan || diary[cell.day]?.review);
              const isPicked = picked === cell.day;
              if (cell.count === 0) {
                return (
                  <span key={cell.day} className={v.calCell}>
                    <span className={v.calCellTop}>
                      <span>{cell.dayNum}</span>
                      {hasNote && <i className={v.calDotNote} />}
                    </span>
                  </span>
                );
              }
              const shownVal = unit === 'r' && cell.rNet !== null ? cell.rNet : cell.net;
              const up = shownVal > 0.004;
              const dn = shownVal < -0.004;
              const alpha = (0.09 + cell.intensity * 0.24).toFixed(2);
              const bg = up ? `rgba(20, 241, 149, ${alpha})` : dn ? `rgba(255, 75, 58, ${alpha})` : 'rgba(238, 241, 255, 0.06)';
              const fg = up ? 'var(--long)' : dn ? 'var(--short)' : 'var(--text-dim)';
              return (
                <button
                  key={cell.day}
                  type="button"
                  className={`${v.calCell} ${isPicked ? v.calCellPicked : ''}`}
                  style={{ background: bg, color: fg }}
                  aria-pressed={isPicked}
                  title={t('dayOpen')}
                  onClick={() => onPick(isPicked ? null : cell.day)}
                >
                  <span className={v.calCellTop}>
                    <span>{cell.dayNum}</span>
                    <span className={v.calDots}>
                      {cell.breaks > 0 && <i className={v.calDotBad} />}
                      {hasNote && <i className={v.calDotNote} />}
                    </span>
                  </span>
                  <span className={v.calVal} data-pnl={unit === 'usd' ? '' : undefined}>
                    {fmt(cell.net, cell.rNet)}
                  </span>
                  <span className={v.calCnt}>{cell.count}</span>
                </button>
              );
            })}

            <div className={v.calWeekCell}>
              <span className={v.calWeekLbl}>W{wk.week}</span>
              <span className={`${v.calWeekVal} ${wk.count ? ((unit === 'r' && wk.rNet !== null ? wk.rNet : wk.net) >= 0 ? s.up : s.down) : s.dim}`} data-pnl={unit === 'usd' && wk.count ? '' : undefined}>
                {wk.count ? fmt(wk.net, wk.rNet) : '—'}
              </span>
              {wk.count > 0 && <span className={v.calCnt}>{wk.count}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
