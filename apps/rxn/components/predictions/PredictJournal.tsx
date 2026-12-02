'use client';

import { useEffect, useMemo, useState } from 'react';
import { useFormat, useHref, useT } from '@/i18n/client';
import {
  computeJournalStats,
  inferOutcomeClass,
  type JournalOpenItem,
  type JournalSettledItem,
} from '@/engine/outcome-journal';
import { askConnect } from '@/lib/connect';
import { OUTCOME_BUY_FEE } from '@/lib/network';
import { keptMe, useMe } from '@/lib/points/me';
import { aggPaper } from '@/lib/predictions/held-agg';
import { useAggHeld, useHeld, useSettled } from '@/lib/predictions/held-feed';
import { mineRows } from '@/lib/predictions/held-mine';
import { JOURNAL_TAGS, usePredictJournalNotes } from '@/lib/predictions/journal';
import { className } from '@/lib/predictions/hip4';
import { usePredictions } from '@/lib/predictions/store';
import { Mine } from './Mine';
import { useWords } from './parts';
import j from './journal.module.css';

type JournalTab = 'positions' | 'analytics' | 'forecasters';

/**
 * Predictions Journal & Edge Lab (`board === 'journal'`):
 * Complete forecaster workspace combining live KPIs, open/settled positions with Cash Out (`Mine`),
 * personal thesis notes & tags, a 35-day Daily PnL Calendar heatmap, Category Edge stats,
 * and Odds Calibration buckets (predicted probability vs actual win rate).
 */
export function PredictJournal() {
  const t = useT('predictPro');
  const words = useWords();
  const f = useFormat();
  const href = useHref();
  const signedUsd = (n: number): string => {
    const abs = Math.abs(n);
    const str = f.usd(abs, { maximumFractionDigits: abs >= 1000 ? 0 : 2 });
    return n > 0.005 ? `+${str}` : n < -0.005 ? `−${str}` : f.usd(0, { maximumFractionDigits: 2 });
  };

  const me = useMe((st) => st.address);
  const [kept, setKept] = useState<string | null>(null);
  useEffect(() => {
    setKept(keptMe());
    usePredictJournalNotes.getState().hydrate();
  }, []);
  const address = me ?? kept;

  const events = usePredictions((st) => st.events);
  const { rows: held } = useHeld(address);
  const { account: agg } = useAggHeld(address);
  const heldCoins = useMemo(() => (held ? new Set(held.map((h) => h.coin)) : null), [held]);
  const settledHl = useSettled(address, heldCoins);
  const paper = aggPaper(agg?.session ?? null);
  const { rows: openRows, settled: settledAgg } = useMemo(
    () => mineRows(held ?? [], agg?.rows ?? [], paper, OUTCOME_BUY_FEE),
    [held, agg, paper],
  );

  const eventClassById = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of events) map.set(e.id, e.cls);
    return map;
  }, [events]);

  const stats = useMemo(() => {
    const openItems: JournalOpenItem[] = openRows
      .filter((r) => !r.paper)
      .map((r) => ({
        key: r.key,
        title: r.title,
        cls: inferOutcomeClass(r.eventId ? eventClassById.get(r.eventId) : null, r.title),
        side: r.side,
        shares: r.shares,
        costUsd: r.value !== null && r.pnl !== null ? Math.max(0, r.value - r.pnl) : null,
        valueUsd: r.value,
        unrealizedPnl: r.pnl,
        entryChance: r.average,
      }));

    const settledItems: JournalSettledItem[] = [
      ...(settledHl ?? []).map((s) => ({
        key: `hl:${s.coin}:${s.at}`,
        title: s.title ?? `#${s.outcome}`,
        cls: inferOutcomeClass(s.eventId ? eventClassById.get(s.eventId) : null, s.title),
        side: s.side ?? 'Yes',
        won: s.won,
        known: s.known,
        costUsd: s.cost,
        broughtUsd: s.brought,
        resultUsd: s.result,
        entryChance: s.known && s.cost !== null && s.shares > 0 ? Math.min(0.99, Math.max(0.01, s.cost / s.shares)) : null,
        settledAt: s.at,
      })),
      ...settledAgg
        .filter(() => !paper)
        .map((a) => ({
          key: `agg:${a.id}`,
          title: a.question,
          cls: inferOutcomeClass(a.eventId ? eventClassById.get(a.eventId) : null, a.question),
          side: a.side,
          won: Boolean(a.settled?.won),
          known: a.pnl !== null,
          costUsd: a.value !== null && a.pnl !== null ? Math.max(0, a.value - a.pnl) : null,
          broughtUsd: a.value,
          resultUsd: a.pnl,
          entryChance: a.average,
          settledAt: Date.now(),
        })),
    ];

    return computeJournalStats(openItems, settledItems);
  }, [eventClassById, openRows, paper, settledAgg, settledHl]);

  const [tab, setTab] = useState<JournalTab>('positions');
  const notes = usePredictJournalNotes((st) => st.entries);
  const setNote = usePredictJournalNotes((st) => st.setNote);
  const toggleTag = usePredictJournalNotes((st) => st.toggleTag);
  const [selectedNoteKey, setSelectedNoteKey] = useState<string | null>(null);

  const noteTargets = useMemo(() => {
    const list: { key: string; title: string; side: string; status: 'open' | 'won' | 'lost' }[] = [];
    for (const r of openRows) list.push({ key: r.key, title: r.title, side: r.side, status: 'open' });
    for (const s of (settledHl ?? []).slice(0, 12)) {
      list.push({
        key: `hl:${s.coin}`,
        title: s.title ?? `#${s.outcome}`,
        side: s.side ?? 'Yes',
        status: s.won ? 'won' : 'lost',
      });
    }
    return list;
  }, [openRows, settledHl]);

  const activeNoteTarget = selectedNoteKey
    ? noteTargets.find((n) => n.key === selectedNoteKey) ?? noteTargets[0] ?? null
    : noteTargets[0] ?? null;

  const canConnect = process.env.NEXT_PUBLIC_RXN_TRADING === 'on';

  return (
    <div className={j.wrap} data-predict-journal="">
      <header className={j.head}>
        <div>
          <h2 className={j.title}>{t('journal.title')}</h2>
          <p className={j.sub}>{t('journal.subtitle')}</p>
        </div>
        <div className={j.tabs} role="tablist" aria-label={t('journal.title')}>
          {(['positions', 'analytics', 'forecasters'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={j.tab}
              onClick={() => setTab(id)}
            >
              {t(`journal.tabs.${id}`)}
            </button>
          ))}
        </div>
      </header>

      <section className={j.kpis} aria-label={t('journal.kpisLabel')}>
        <div className={j.kpi}>
          <span>{t('journal.kpiOpen')}</span>
          <b>{f.usd(stats.openValueUsd, { maximumFractionDigits: 2 })}</b>
          <small>{t('journal.kpiOpenCount', { n: String(stats.openCount) })}</small>
        </div>
        <div className={j.kpi}>
          <span>{t('journal.kpiMaxPayout')}</span>
          <b className={j.mint}>{f.usd(stats.maxPayoutUsd, { maximumFractionDigits: 2 })}</b>
          <small>{t('journal.kpiIfRight')}</small>
        </div>
        <div className={j.kpi}>
          <span>{t('journal.kpiUnrealized')}</span>
          <b className={stats.unrealizedUsd > 0.005 ? j.up : stats.unrealizedUsd < -0.005 ? j.down : undefined}>
            {signedUsd(stats.unrealizedUsd)}
          </b>
          <small>{t('journal.kpiMarkToBid')}</small>
        </div>
        <div className={j.kpi}>
          <span>{t('journal.kpiRealized')}</span>
          <b className={stats.realizedUsd > 0.005 ? j.up : stats.realizedUsd < -0.005 ? j.down : undefined}>
            {signedUsd(stats.realizedUsd)}
          </b>
          <small>{t('journal.kpiSettledCount', { n: String(stats.settledCount) })}</small>
        </div>
        <div className={j.kpi}>
          <span>{t('journal.kpiWinRate')}</span>
          <b>{stats.winRate !== null ? `${Math.round(stats.winRate * 100)}%` : '—'}</b>
          <small>
            {stats.settledCount > 0 ? `${stats.wins}W · ${stats.losses}L` : t('journal.kpiNoSettled')}
          </small>
        </div>
        <div className={j.kpi}>
          <span>{t('journal.kpiRoi')}</span>
          <b className={stats.roiPct !== null ? (stats.roiPct >= 0 ? j.up : j.down) : undefined}>
            {stats.roiPct !== null ? `${stats.roiPct > 0 ? '+' : ''}${stats.roiPct.toFixed(1)}%` : '—'}
          </b>
          <small>{t('journal.kpiTotalNet')}</small>
        </div>
      </section>

      {tab === 'positions' && (
        <div className={j.body}>
          <Mine />

          {noteTargets.length > 0 && activeNoteTarget && (
            <section className={j.notesBox} aria-label={t('journal.notesTitle')}>
              <div className={j.notesHead}>
                <div>
                  <h3>{t('journal.notesTitle')}</h3>
                  <p>{t('journal.notesSub')}</p>
                </div>
                {noteTargets.length > 1 && (
                  <select
                    className={j.noteSelect}
                    aria-label={t('journal.selectPosition')}
                    value={activeNoteTarget.key}
                    onChange={(e) => setSelectedNoteKey(e.target.value)}
                  >
                    {noteTargets.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.title} ({item.side})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className={j.tags}>
                {JOURNAL_TAGS.map((tag) => {
                  const active = (notes[activeNoteTarget.key]?.tags ?? []).includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      className={`${j.tag} ${active ? j.tagOn : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleTag(activeNoteTarget.key, tag)}
                    >
                      {t(`journal.tags.${tag}`)}
                    </button>
                  );
                })}
              </div>

              <textarea
                className={j.textarea}
                rows={2}
                maxLength={240}
                placeholder={t('journal.notePlaceholder')}
                value={notes[activeNoteTarget.key]?.note ?? ''}
                onChange={(e) => setNote(activeNoteTarget.key, e.target.value)}
              />
            </section>
          )}
        </div>
      )}

      {tab === 'analytics' && (
        <div className={j.analyticsGrid}>
          <section className={j.card}>
            <div className={j.cardHead}>
              <h3>{t('journal.calendarTitle')}</h3>
              <span>{t('journal.calendarSub')}</span>
            </div>
            <div className={j.calendar} role="grid" aria-label={t('journal.calendarTitle')}>
              {stats.dailyCalendar.map((cell) => {
                const tone =
                  cell.count === 0
                    ? j.calEmpty
                    : cell.netUsd > 0.01
                      ? j.calWin
                      : cell.netUsd < -0.01
                        ? j.calLoss
                        : j.calFlat;
                return (
                  <div
                    key={cell.day}
                    className={`${j.calCell} ${tone}`}
                    title={`${cell.day}: ${cell.count > 0 ? `${signedUsd(cell.netUsd)} (${cell.wins}/${cell.count})` : '—'}`}
                  >
                    <span className={j.calDay}>{cell.day.slice(8)}</span>
                    {cell.count > 0 && (
                      <b className={j.calVal}>
                        {cell.netUsd >= 0 ? '+' : '−'}${Math.abs(Math.round(cell.netUsd))}
                      </b>
                    )}
                  </div>
                );
              })}
            </div>
            {stats.settledCount === 0 && (
              <p className={j.emptyHint}>
                {address ? t('journal.analyticsEmpty') : t('journal.connectHint')}
              </p>
            )}
          </section>

          <section className={j.card}>
            <div className={j.cardHead}>
              <h3>{t('journal.categoryTitle')}</h3>
              <span>{t('journal.categorySub')}</span>
            </div>
            {stats.categoryEdge.length === 0 ? (
              <p className={j.emptyHint}>{t('journal.categoryEmpty')}</p>
            ) : (
              <div className={j.edgeList}>
                {stats.categoryEdge.map((row) => (
                  <div key={row.cls} className={j.edgeRow}>
                    <div className={j.edgeTop}>
                      <b>{className(row.cls, words)}</b>
                      <span>
                        {row.wins}/{row.count} ({Math.round(row.winRate * 100)}%)
                      </span>
                      <b className={row.netUsd >= 0 ? j.up : j.down}>{signedUsd(row.netUsd)}</b>
                    </div>
                    <div className={j.edgeBar}>
                      <i style={{ width: `${Math.round(row.winRate * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={`${j.card} ${j.cardWide}`}>
            <div className={j.cardHead}>
              <h3>{t('journal.calibrationTitle')}</h3>
              <span>{t('journal.calibrationSub')}</span>
            </div>
            <div className={j.calGrid}>
              {stats.calibration.map((b) => {
                const impliedPct = b.avgImplied !== null ? Math.round(b.avgImplied * 100) : null;
                const actualPct = b.actualWinRate !== null ? Math.round(b.actualWinRate * 100) : null;
                const edge = impliedPct !== null && actualPct !== null ? actualPct - impliedPct : null;
                return (
                  <div key={b.id} className={j.calBucket}>
                    <div className={j.calBucketTop}>
                      <b>
                        {Math.round(b.min * 100)}–{Math.round(b.max * 100)}%
                      </b>
                      <span>{t('journal.bucketTrades', { n: String(b.count) })}</span>
                    </div>
                    <div className={j.calBars}>
                      <div className={j.calBarLine}>
                        <small>{t('journal.implied')}</small>
                        <div className={j.barTrack}>
                          <i className={j.barImplied} style={{ width: `${impliedPct ?? 0}%` }} />
                        </div>
                        <b>{impliedPct !== null ? `${impliedPct}%` : '—'}</b>
                      </div>
                      <div className={j.calBarLine}>
                        <small>{t('journal.actual')}</small>
                        <div className={j.barTrack}>
                          <i className={j.barActual} style={{ width: `${actualPct ?? 0}%` }} />
                        </div>
                        <b>{actualPct !== null ? `${actualPct}%` : '—'}</b>
                      </div>
                    </div>
                    {edge !== null && (
                      <span className={`${j.calEdge} ${edge >= 0 ? j.up : j.down}`}>
                        {edge > 0 ? '+' : ''}
                        {edge} pts
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'forecasters' && (
        <div className={j.forecasters}>
          <section className={j.card}>
            <div className={j.cardHead}>
              <h3>{t('journal.rewardsTitle')}</h3>
              <span>{t('journal.rewardsSub')}</span>
            </div>
            <div className={j.feeGrid}>
              <div className={j.feeTile}>
                <span>{t('journal.feeMakerTitle')}</span>
                <b className={j.mint}>0% RXN</b>
                <p>{t('journal.feeMakerDesc')}</p>
              </div>
              <div className={j.feeTile}>
                <span>{t('journal.feeTakerTitle')}</span>
                <b>0.05% (5 bps)</b>
                <p>{t('journal.feeTakerDesc')}</p>
              </div>
              <div className={j.feeTile}>
                <span>{t('journal.feePointsTitle')}</span>
                <b className={j.violet}>Season 1</b>
                <p>{t('journal.feePointsDesc')}</p>
              </div>
            </div>
            <div className={j.ctaRow}>
              <a className={j.primaryCta} href={href('/rewards')}>
                {t('journal.openLeaderboard')}
              </a>
              {!address && canConnect && (
                <button type="button" className={j.ghostCta} onClick={() => askConnect()}>
                  {t('journal.connectBtn')}
                </button>
              )}
              <button
                type="button"
                className={j.ghostCta}
                onClick={() => usePredictions.getState().setBoard('markets')}
              >
                {t('journal.browseMarkets')}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
