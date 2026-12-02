'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ProTrade } from '@/engine/journal-pro';
import {
  buildTraderMemory,
  MIN_MEMORY_BUCKET,
  type JournalChatCoinRow,
  type JournalChatHourRow,
  type JournalChatStrategyRow,
  type MemoryAiRequest,
  type MemoryAiResponse,
  type MemoryMistake,
} from '@/engine/trader-memory';
import { strategyJournalStatsOf } from '@/engine/strategies';
import { useHref, useLocale, useT } from '@/i18n/client';
import { useStrategies } from '@/lib/movers/strategies';
import { SCREENER_AI } from '@/lib/network';
import { ENTER_TAGS, EXIT_TAGS } from '@/lib/portfolio/journal-kept';
import { coinWord, usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import { JournalCoachChat } from './JournalCoachChat';
import v from './journal-v2.module.css';

/**
 * Trader Memory ("What I learned about my trading").
 * Unifies closed trades, strategy versions, adherence tags, rule breaks, and 4-hour local sessions
 * into a clean 2×2 Obsidian Glass insight board, with optional plain-language AI Memory Review
 * (`POST /api/journal/ai-memory`, strictly aggregated stats, zero PII, zero buy/sell advice).
 */
export function JournalMemory({
  trades,
  broke,
  onOpenTrade,
  onFilterCoin,
  onFilterTag,
}: {
  trades: readonly ProTrade[];
  broke: ReadonlyMap<string, readonly string[]>;
  onOpenTrade: (tradeId: string) => void;
  onFilterCoin: (coin: string) => void;
  onFilterTag: (tag: string) => void;
}) {
  const t = useT('traderJournal');
  const tm = useT('movers');
  const locale = useLocale();
  const href = useHref();
  const strategies = useStrategies((st) => st.strategies);
  const strategyTags = useStrategies((st) => st.tradeTags);
  const loadStrategies = useStrategies((st) => st.load);

  useEffect(() => {
    loadStrategies();
  }, [loadStrategies]);

  const tzOffsetMin = useMemo(() => new Date().getTimezoneOffset(), []);
  const report = useMemo(
    () =>
      buildTraderMemory({
        trades,
        strategies,
        strategyTags,
        broke,
        tzOffsetMin,
      }),
    [trades, strategies, strategyTags, broke, tzOffsetMin],
  );

  const [aiReview, setAiReview] = useState<MemoryAiResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const tagLabel = (tag: string) =>
    (ENTER_TAGS as readonly string[]).includes(tag)
      ? t(`card.enterTags.${tag}` as Parameters<typeof t>[0])
      : (EXIT_TAGS as readonly string[]).includes(tag)
        ? t(`card.exitTags.${tag}` as Parameters<typeof t>[0])
        : tag;

  const stratLabel = (name: string, builtin: boolean) =>
    builtin ? tm(`v2.strategy.templates.${name}` as Parameters<typeof tm>[0]) : name;

  const mistakeLabel = (m: MemoryMistake) => {
    if (m.kind === 'weak_coin' && m.subject) {
      return t('v2.memory.mistakes.weak_coin', { coin: coinWord(m.subject) });
    }
    if (m.kind === 'weak_session' && m.subject) {
      return t('v2.memory.mistakes.weak_session', { block: m.subject });
    }
    return t(`v2.memory.mistakes.${m.kind}` as Parameters<typeof t>[0]);
  };

  const stratSummary = useMemo(
    () => strategyJournalStatsOf(trades, strategyTags, strategies),
    [trades, strategyTags, strategies],
  );

  const memoryPayload = useMemo((): MemoryAiRequest => {
    const bestCoin = report.bestCoins[0] ?? null;
    const weakCoin = report.weakCoins[0] ?? null;
    return {
      locale,
      totalTrades: report.totalTrades,
      sufficient: report.sufficient,
      netUsd: report.netUsd,
      winRatePct: Math.round(report.winShare * 100),
      currentBlock: report.currentBlock,
      bestCoin: bestCoin
        ? { coin: bestCoin.coin, trades: bestCoin.trades, winRatePct: Math.round(bestCoin.winShare * 100), netUsd: bestCoin.netUsd }
        : null,
      weakCoin: weakCoin
        ? { coin: weakCoin.coin, trades: weakCoin.trades, winRatePct: Math.round(weakCoin.winShare * 100), netUsd: weakCoin.netUsd }
        : null,
      bestHour: report.bestHour ? { block: report.bestHour.block, trades: report.bestHour.trades, netUsd: report.bestHour.netUsd } : null,
      weakHour: report.weakHour ? { block: report.weakHour.block, trades: report.weakHour.trades, netUsd: report.weakHour.netUsd } : null,
      bestTag: report.bestTag ? { tag: report.bestTag.tag, trades: report.bestTag.trades, netUsd: report.bestTag.netUsd } : null,
      onStrategy:
        report.strategyEdge.onCount > 0
          ? {
              trades: report.strategyEdge.onCount,
              netUsd: report.strategyEdge.onNetUsd,
              winRatePct: Math.round(report.strategyEdge.onWinShare * 100),
            }
          : null,
      offStrategy:
        report.strategyEdge.offCount > 0
          ? {
              trades: report.strategyEdge.offCount,
              netUsd: report.strategyEdge.offNetUsd,
              winRatePct: Math.round(report.strategyEdge.offWinShare * 100),
            }
          : null,
      topStrategyName: report.strategyEdge.topStrategy
        ? stratLabel(report.strategyEdge.topStrategy.name, report.strategyEdge.topStrategy.builtin)
        : null,
      mistakes: report.mistakes.map((m) => ({
        kind: m.kind,
        subject: m.subject,
        count: m.count,
        netUsd: m.netUsd,
      })),
    };
  }, [report, locale]);

  const chatCoins = useMemo((): readonly JournalChatCoinRow[] => {
    const seen = new Set<string>();
    const out: JournalChatCoinRow[] = [];
    for (const c of [...report.bestCoins, ...report.weakCoins]) {
      if (seen.has(c.coin)) continue;
      seen.add(c.coin);
      out.push({ coin: c.coin, trades: c.trades, winRatePct: Math.round(c.winShare * 100), netUsd: c.netUsd });
    }
    return out.slice(0, 8);
  }, [report.bestCoins, report.weakCoins]);

  const chatHours = useMemo(
    (): readonly JournalChatHourRow[] =>
      report.hours.map((h) => ({ block: h.block, trades: h.trades, winRatePct: Math.round(h.winShare * 100), netUsd: h.netUsd })),
    [report.hours],
  );

  const chatStrategies = useMemo(
    (): readonly JournalChatStrategyRow[] =>
      stratSummary.cards
        .filter((c) => c.on.count + c.off.count > 0)
        .slice(0, 6)
        .map((c) => ({
          name: stratLabel(c.name, c.builtin),
          version: c.currentVersion,
          onTrades: c.on.count,
          onNetUsd: c.on.net,
          offTrades: c.off.count,
          offNetUsd: c.off.net,
        })),
    [stratSummary.cards],
  );

  const askAiMemory = async () => {
    if (aiLoading || report.totalTrades < MIN_MEMORY_BUCKET) return;
    setAiLoading(true);
    setAiError(null);
    const payload = memoryPayload;
    try {
      const res = await fetch('/api/journal/ai-memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setAiError(t('v2.memory.aiError'));
        return;
      }
      const data = (await res.json()) as { review?: MemoryAiResponse };
      if (data.review) setAiReview(data.review);
      else setAiError(t('v2.memory.aiError'));
    } catch {
      setAiError(t('v2.memory.aiError'));
    } finally {
      setAiLoading(false);
    }
  };

  const maxHourAbs = Math.max(1, ...report.hours.map((h) => Math.abs(h.netUsd)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} data-testid="journal-memory-root">
      {/* Header Strip + Sample Gate + Optional AI Memory Review CTA */}
      <section className={`${v.glass} ${v.panel}`} style={{ gap: 12 }}>
        <div className={v.panelHead} style={{ marginBottom: 0, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <p className={v.panelTitle}>
              <span>◈ {t('v2.memory.title')}</span>
              <span className={v.help} tabIndex={0} aria-label={t('v2.memory.help')}>
                ?
                <span className={v.helpTip}>{t('v2.memory.help')}</span>
              </span>
            </p>
            <span
              className={v.classTag}
              style={{
                color: report.sufficient ? '#9bf7d1' : '#ffd48a',
                borderColor: report.sufficient ? 'rgba(20, 241, 149, 0.3)' : 'rgba(255, 178, 63, 0.35)',
              }}
            >
              {report.sufficient
                ? t('v2.memory.sampleReady', { n: report.totalTrades })
                : t('v2.memory.sampleEarly', { n: report.totalTrades })}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {SCREENER_AI && report.totalTrades >= MIN_MEMORY_BUCKET && (
              <button
                type="button"
                className={v.btnSample}
                style={{ height: 32, padding: '0 13px', fontSize: 12 }}
                disabled={aiLoading}
                onClick={() => void askAiMemory()}
                data-testid="journal-memory-ai-btn"
              >
                ✦ {aiLoading ? t('v2.memory.aiThinking') : t('v2.memory.aiBtn')}
              </button>
            )}
            <a
              className={v.leakGhost}
              style={{ height: 32, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}
              href={href('/screener')}
            >
              {t('v2.strategies.openScreener')} ↗
            </a>
          </div>
        </div>

        {aiError && (
          <p className={s.down} style={{ margin: 0, fontSize: 12.5 }} role="status">
            {aiError}
          </p>
        )}

        {aiReview && (
          <div
            data-testid="journal-memory-ai-card"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
              gap: 10,
              padding: 12,
              borderRadius: 10,
              background: 'rgba(153, 69, 255, 0.08)',
              border: '1px solid rgba(201, 162, 255, 0.28)',
            }}
          >
            <div style={{ gridColumn: '1 / -1', fontSize: 13.5, fontWeight: 700, color: '#eef1ff' }}>
              ✦ {aiReview.headline}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <small style={{ color: '#9bf7d1', fontWeight: 700, fontSize: 11 }}>{t('v2.memory.aiStrength')}</small>
              <span style={{ fontSize: 12.5, lineHeight: 1.4, color: 'var(--text)' }}>{aiReview.strength}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <small style={{ color: '#ff968a', fontWeight: 700, fontSize: 11 }}>{t('v2.memory.aiLeak')}</small>
              <span style={{ fontSize: 12.5, lineHeight: 1.4, color: 'var(--text)' }}>{aiReview.leak}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <small style={{ color: '#c9a2ff', fontWeight: 700, fontSize: 11 }}>{t('v2.memory.aiToday')}</small>
              <span style={{ fontSize: 12.5, lineHeight: 1.4, color: 'var(--text)' }}>{aiReview.todayFocus}</span>
            </div>
          </div>
        )}
      </section>

      {/* Interactive AI Journal Coach Chat */}
      {SCREENER_AI && report.totalTrades >= MIN_MEMORY_BUCKET && (
        <JournalCoachChat
          locale={locale}
          summary={memoryPayload}
          coins={chatCoins}
          hours={chatHours}
          strategies={chatStrategies}
        />
      )}

      {/* Balanced 2×2 Core Memory Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 500px), 1fr))',
          gap: 12,
        }}
      >
        {/* Card 1: Where You Win (Edge) */}
        <article className={`${v.glass} ${v.panel}`} style={{ gap: 10 }}>
          <div className={v.panelHead} style={{ marginBottom: 0 }}>
            <p className={v.panelTitle}>{t('v2.memory.edgeTitle')}</p>
            {report.bestHour && (
              <span className={v.classTag} style={{ color: '#9bf7d1' }}>
                {report.bestHour.block} · {usdWord(report.bestHour.netUsd, { sign: true, compact: true })}
              </span>
            )}
          </div>

          {report.bestCoins.length === 0 && !report.bestTag ? (
            <p className={s.dim} style={{ margin: 0, fontSize: 12.5 }}>
              {t('v2.memory.needMore')}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {report.bestCoins.map((c) => (
                <button
                  key={c.coin}
                  type="button"
                  onClick={() => onFilterCoin(c.coin)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid rgba(20, 241, 149, 0.16)',
                    background: 'rgba(20, 241, 149, 0.05)',
                    color: 'var(--text)',
                    font: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{coinWord(c.coin)}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
                    <span className={s.dim}>
                      {c.trades} · {Math.round(c.winShare * 100)}%
                    </span>
                    <b className={s.up} data-pnl="">
                      {usdWord(c.netUsd, { sign: true, compact: true })}
                    </b>
                  </span>
                </button>
              ))}
              {report.bestTag && (
                <button
                  type="button"
                  onClick={() => onFilterTag(report.bestTag!.tag)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid rgba(153, 69, 255, 0.22)',
                    background: 'rgba(153, 69, 255, 0.08)',
                    color: 'var(--text)',
                    font: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ fontSize: 12.5, fontWeight: 700 }}>
                    {t('v2.memory.bestSetup')}: {tagLabel(report.bestTag.tag)}
                  </span>
                  <b className={s.up} style={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }} data-pnl="">
                    {usdWord(report.bestTag.netUsd, { sign: true, compact: true })} ({report.bestTag.trades})
                  </b>
                </button>
              )}
            </div>
          )}
        </article>

        {/* Card 2: Strategy Discipline & Top Version */}
        <article className={`${v.glass} ${v.panel}`} style={{ gap: 10 }}>
          <div className={v.panelHead} style={{ marginBottom: 0 }}>
            <p className={v.panelTitle}>⚑ {t('v2.memory.disciplineTitle')}</p>
            {report.strategyEdge.topStrategy && (
              <span className={v.classTag}>{report.strategyEdge.topStrategy.version}</span>
            )}
          </div>

          <div className={v.pbStats}>
            <div>
              <small>{t('v2.strategies.onStrategy')}</small>
              <b
                className={report.strategyEdge.onCount ? (report.strategyEdge.onNetUsd >= 0 ? s.up : s.down) : s.dim}
                data-pnl={report.strategyEdge.onCount ? '' : undefined}
              >
                {report.strategyEdge.onCount
                  ? `${usdWord(report.strategyEdge.onNetUsd, { sign: true, compact: true })} · ${report.strategyEdge.onCount}`
                  : '—'}
              </b>
            </div>
            <div>
              <small>{t('v2.strategies.offStrategy')}</small>
              <b
                className={report.strategyEdge.offCount ? (report.strategyEdge.offNetUsd >= 0 ? s.up : s.down) : s.dim}
                data-pnl={report.strategyEdge.offCount ? '' : undefined}
              >
                {report.strategyEdge.offCount
                  ? `${usdWord(report.strategyEdge.offNetUsd, { sign: true, compact: true })} · ${report.strategyEdge.offCount}`
                  : '—'}
              </b>
            </div>
            <div>
              <small>{t('v2.playbooks.winrate')}</small>
              <b>{report.strategyEdge.onCount ? `${Math.round(report.strategyEdge.onWinShare * 100)}%` : '—'}</b>
            </div>
          </div>

          {report.strategyEdge.topStrategy ? (
            <div
              style={{
                padding: '9px 11px',
                borderRadius: 8,
                background: 'rgba(153, 69, 255, 0.1)',
                border: '1px solid rgba(201, 162, 255, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                fontSize: 12.5,
              }}
            >
              <span>
                {t('v2.memory.topStrategy')}:{' '}
                <b>
                  {stratLabel(report.strategyEdge.topStrategy.name, report.strategyEdge.topStrategy.builtin)}{' '}
                  {report.strategyEdge.topStrategy.version}
                </b>
              </span>
              <b className={s.up} data-pnl="">
                {usdWord(report.strategyEdge.topStrategy.netUsd, { sign: true, compact: true })} (
                {report.strategyEdge.topStrategy.trades})
              </b>
            </div>
          ) : (
            <p className={s.dim} style={{ margin: 0, fontSize: 12.5 }}>
              {t('v2.memory.tagHint')}
            </p>
          )}
        </article>

        {/* Card 3: Recurring Mistakes with Clickable Trade Examples */}
        <article className={`${v.glass} ${v.panel}`} style={{ gap: 10 }}>
          <div className={v.panelHead} style={{ marginBottom: 0 }}>
            <p className={v.panelTitle}>{t('v2.memory.mistakesTitle')}</p>
            <span className={s.dim} style={{ fontSize: 11.5 }}>
              {report.mistakes.length > 0 ? t('v2.memory.clickExample') : ''}
            </span>
          </div>

          {report.mistakes.length === 0 ? (
            <p className={s.dim} style={{ margin: 0, fontSize: 12.5 }}>
              {t('v2.memory.noMistakes')}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {report.mistakes.map((m) => (
                <div
                  key={`${m.kind}:${m.subject ?? ''}`}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(255, 75, 58, 0.06)',
                    border: '1px solid rgba(255, 75, 58, 0.18)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 12.5 }}>
                    <span style={{ fontWeight: 700 }}>{mistakeLabel(m)}</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      <b className={s.down} data-pnl="">
                        {usdWord(m.netUsd, { sign: true, compact: true })}
                      </b>{' '}
                      <span className={s.dim}>({m.count})</span>
                    </span>
                  </div>
                  {m.examples.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {m.examples.map((ex) => (
                        <button
                          key={ex.id}
                          type="button"
                          className={v.leakGhost}
                          style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                          onClick={() => onOpenTrade(ex.id)}
                        >
                          {coinWord(ex.coin)} {usdWord(ex.netUsd, { sign: true, compact: true })} ↗
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </article>

        {/* Card 4: Local 4-Hour Session Map */}
        <article className={`${v.glass} ${v.panel}`} style={{ gap: 10 }}>
          <div className={v.panelHead} style={{ marginBottom: 0 }}>
            <p className={v.panelTitle}>{t('v2.memory.sessionsTitle')}</p>
            <span
              className={v.classTag}
              style={{
                color:
                  report.currentBlockTone === 'strong'
                    ? '#9bf7d1'
                    : report.currentBlockTone === 'weak'
                      ? '#ff968a'
                      : '#c9a2ff',
              }}
            >
              {t('v2.memory.nowBlock', { block: report.currentBlock })}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {report.hours.map((h) => {
              const widthPct = h.trades > 0 ? Math.max(6, Math.round((Math.abs(h.netUsd) / maxHourAbs) * 100)) : 0;
              const isNow = h.block === report.currentBlock;
              return (
                <div
                  key={h.block}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '64px minmax(0, 1fr) 96px',
                    alignItems: 'center',
                    gap: 10,
                    fontSize: 12,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  <span style={{ fontWeight: isNow ? 800 : 600, color: isNow ? '#eef1ff' : 'var(--text-dim)' }}>
                    {h.block}
                    {isNow ? ' •' : ''}
                  </span>
                  <div
                    style={{
                      height: 8,
                      borderRadius: 999,
                      background: 'rgba(238, 241, 255, 0.06)',
                      overflow: 'hidden',
                    }}
                  >
                    {widthPct > 0 && (
                      <div
                        style={{
                          width: `${widthPct}%`,
                          height: '100%',
                          borderRadius: 999,
                          background:
                            h.netUsd >= 0
                              ? 'linear-gradient(90deg, rgba(20, 241, 149, 0.45), #14f195)'
                              : 'linear-gradient(90deg, rgba(255, 75, 58, 0.45), #ff4b3a)',
                        }}
                      />
                    )}
                  </div>
                  <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {h.trades > 0 ? (
                      <>
                        <b className={h.netUsd >= 0 ? s.up : s.down} data-pnl="">
                          {usdWord(h.netUsd, { sign: true, compact: true })}
                        </b>{' '}
                        <span className={s.dim}>({h.trades})</span>
                      </>
                    ) : (
                      <span className={s.dim}>—</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </article>
      </div>
    </div>
  );
}
