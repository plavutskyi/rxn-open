'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AiCoinBreakdown } from '@/engine/ai-analyst';
import type { Frame } from '@/engine/movers';
import type { HourLevels } from '@/engine/near-level';
import {
  FOCUS_BIASES,
  FOCUS_SETUPS,
  MAX_FOCUS,
  type FocusBias,
  type FocusItem,
  type FocusSetup,
  type ProRow,
} from '@/engine/screener-pro';
import type { StrategyEvaluation } from '@/engine/strategies';
import type { BriefHeadline, CoinJournalStat, CoinRegime, FormationHit, FormationKind } from '@/engine/workspace-day';
import { useHref, useT } from '@/i18n/client';
import { formatPct, formatPrice, formatUsdCompact } from '@/lib/market/hyperliquid';
import { deskHrefOf } from '@/lib/movers/desk';
import { candlesFor, useMovers } from '@/lib/movers/feed';
import { useInspectBook } from '@/lib/movers/inspect-book';
import { PRO_DESK } from '@/lib/network';
import { drawInspectChart, paletteOf, type Palette, type TileLevel } from './draw';
import v from './screener-v2.module.css';

type InspectTab = 'why' | 'book' | 'plan';

let cachedPalette: Palette | null = null;

function formatEatTime(min: number | null): string {
  if (min === null || !Number.isFinite(min)) return '—';
  if (min < 1) return `${Math.max(1, Math.round(min * 60))}s`;
  if (min < 60) return `${min.toFixed(1)}m`;
  return `${(min / 60).toFixed(1)}h`;
}

function formatFundingRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) return '—';
  const pct = rate * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(4)}%`;
}

function fmtSignedUsd(n: number): string {
  const abs = Math.abs(n);
  const body = abs >= 1000 ? `${(abs / 1000).toFixed(1)}K` : abs.toFixed(0);
  return `${n >= 0 ? '+' : '−'}$${body}`;
}

function CanvasBox({
  coin,
  frame,
  price,
  szDecimals,
  levels,
  walls,
  formations,
  formationLabels,
  dayHigh,
  dayLow,
  dual,
  frameTag,
}: {
  coin: string;
  frame: Frame;
  price: number | null;
  szDecimals: number;
  levels: readonly TileLevel[];
  walls: readonly import('@/engine/screener-pro').BookWall[];
  formations: readonly FormationHit[];
  formationLabels: Readonly<Partial<Record<FormationKind, string>>>;
  dayHigh: number | null;
  dayLow: number | null;
  dual: boolean;
  frameTag: string;
}) {
  const t = useT('movers');
  const canvas = useRef<HTMLCanvasElement>(null);
  const coinVer = useMovers((st) => st.coinVersion[coin] ?? 0);
  const candles = candlesFor(coin, frame);

  const paint = useRef(() => {});
  paint.current = () => {
    const el = canvas.current;
    const data = candlesFor(coin, frame);
    if (!el || !data || data.length === 0) return;
    cachedPalette ??= paletteOf(el);
    drawInspectChart(el, data, cachedPalette, price, {
      levels,
      walls,
      formations,
      formationLabels,
      dayHigh,
      dayLow,
      formatPx: (p) => formatPrice(p, szDecimals),
      formatUsd: (u) => formatUsdCompact(u),
      frameTag,
    });
  };
  useEffect(() => {
    paint.current();
  }, [coin, frame, coinVer, price, szDecimals, levels, walls, formations, formationLabels, dayHigh, dayLow, frameTag]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(() => paint.current());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className={`${v.chartBox} ${dual ? v.chartBoxDual : ''}`}>
      <canvas ref={canvas} className={v.chartCanvas} />
      {(!candles || candles.length === 0) && <span className={v.chartEmpty}>{t('tile.reading')}</span>}
    </div>
  );
}

/**
 * Linked Quick-Inspect Drawer:
 * - Dual-TF 1H+5m canvas charts with toggleable Auto-Levels, Live Book Walls, AND Structural Formations (FVG, Sweep,
 *   BOS, Grid Channel + Invalidation hairline drawn directly on candles).
 * - Optional live Claude 4-block AI Coin Breakdown (Now · Structure · Workflow · Risk) behind `RXN_AI`.
 * - Personal Journal history chip for the selected coin (local, deterministic).
 * - Contextual 1-click footer (Trade, Demo practice or Grid Bot, and Scalp Desk).
 */
export function ScreenerInspect({
  row,
  hourLevels,
  regime,
  formations,
  headline,
  coinJournal,
  strategyEval,
  strategyLabel,
  aiOn,
  aiBreakdown,
  aiLoading,
  aiError,
  onAskAiCoin,
  onOpenAlerts,
  focusItem,
  focusCount,
  openMobile,
  floatingOverlay = false,
  onClose,
  onOpenProChart,
  onSecondMonitor,
  onSaveFocus,
  onRemoveFocus,
}: {
  row: ProRow | null;
  hourLevels: HourLevels | undefined;
  regime?: CoinRegime | null;
  formations?: readonly FormationHit[];
  headline?: BriefHeadline | null;
  coinJournal?: CoinJournalStat | null;
  strategyEval?: StrategyEvaluation | null;
  strategyLabel?: string | null;
  aiOn: boolean;
  aiBreakdown: AiCoinBreakdown | null;
  aiLoading: boolean;
  aiError: string | null;
  onAskAiCoin?: (book: import('@/engine/screener-pro').BookAnalysis | null) => void;
  onOpenAlerts?: (suggestedLevel: number | null) => void;
  focusItem: FocusItem | null;
  focusCount: number;
  openMobile: boolean;
  floatingOverlay?: boolean;
  onClose: () => void;
  onOpenProChart?: (coin: string) => void;
  onSecondMonitor?: (coin: string) => void;
  onSaveFocus: (item: Readonly<{ coin: string; bias: FocusBias; setup: FocusSetup; note: string; refPrice: number | null }>) => boolean;
  onRemoveFocus: (coin: string) => void;
}) {
  const t = useT('movers');
  const d = useT('desk');
  const href = useHref();

  const [tab, setTab] = useState<InspectTab>('why');
  // One chart to start with: the second (1h above 5m) is one tap away.
  const [dual, setDual] = useState(false);
  const [singleFrame, setSingleFrame] = useState<Frame>('15m');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [showLevels, setShowLevels] = useState(true);
  const [showWalls, setShowWalls] = useState(true);
  const [showFormations, setShowFormations] = useState(true);

  const [bias, setBias] = useState<FocusBias>('watch');
  const [setup, setSetup] = useState<FocusSetup>('breakout');
  const [note, setNote] = useState('');
  const [planFullWarn, setPlanFullWarn] = useState(false);

  useEffect(() => {
    setBias(focusItem?.bias ?? 'watch');
    setSetup(focusItem?.setup ?? 'breakout');
    setNote(focusItem?.note ?? '');
    setPlanFullWarn(false);
  }, [row?.coin, focusItem?.coin, focusItem?.bias, focusItem?.setup, focusItem?.note]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const { book, loading: bookLoading } = useInspectBook(
    row?.coin ?? null,
    row?.price ?? null,
    row?.szDecimals ?? 2,
    row?.avgVol5mUsd ?? null,
    row?.volume ?? 0,
  );

  const formationLabels = useMemo<Readonly<Partial<Record<FormationKind, string>>>>(
    () => ({
      sweep_low: t('v2.formation.sweep_low'),
      sweep_high: t('v2.formation.sweep_high'),
      bos_up: t('v2.formation.bos_up'),
      bos_down: t('v2.formation.bos_down'),
      fvg_up: t('v2.formation.fvg_up'),
      fvg_down: t('v2.formation.fvg_down'),
      level_retest: t('v2.formation.level_retest'),
      scalp_burst: t('v2.formation.scalp_burst'),
      grid_channel: t('v2.formation.grid_channel'),
    }),
    [t],
  );

  if (!row) return null;

  const chartLevels: TileLevel[] = showLevels
    ? hourLevels?.state === 'ok' && hourLevels.levels.length > 0
      ? hourLevels.levels.map((l) => ({ price: l.price, low: l.low, high: l.high, touches: l.touches }))
      : row.nearLevel
        ? [{ price: row.nearLevel.price, low: row.nearLevel.low, high: row.nearLevel.high, touches: row.nearLevel.touches }]
        : []
    : [];

  const chartWalls = showWalls && book ? [...book.topAsks.slice(0, 2), ...book.topBids.slice(0, 2)] : [];
  const chartFormations = showFormations && formations ? formations : [];
  const topFormation = formations?.[0] ?? null;
  const isGrid = regime?.kind === 'range_grid' && regime.channelLow !== null && regime.channelHigh !== null;

  // Observable fact bullets derived strictly from live engine numbers.
  const facts: Array<{ tone: 'up' | 'down' | 'gold' | 'neutral'; text: string }> = [];
  if (row.burst !== null && row.burst >= 1.8) {
    facts.push({ tone: 'gold', text: t('v2.facts.burst', { x: row.burst.toFixed(1) }) });
  }
  if (row.nearLevel && row.nearLevel.pct <= 2) {
    const px = formatPrice(row.nearLevel.price, row.szDecimals);
    const key =
      row.nearLevel.side === 'at'
        ? 'v2.facts.levelAt'
        : row.nearLevel.side === 'above'
          ? 'v2.facts.levelAbove'
          : 'v2.facts.levelBelow';
    facts.push({
      tone: 'gold',
      text: t(key, { px, pct: row.nearLevel.pct.toFixed(2), n: String(row.nearLevel.touches) }),
    });
  }
  if (row.rsVsBtc !== null && Math.abs(row.rsVsBtc) >= 3) {
    facts.push({
      tone: row.rsVsBtc > 0 ? 'up' : 'down',
      text: t(row.rsVsBtc > 0 ? 'v2.facts.rsStrong' : 'v2.facts.rsWeak', {
        pct: `${row.rsVsBtc > 0 ? '+' : ''}${row.rsVsBtc.toFixed(1)}%`,
      }),
    });
  }
  if (row.corrBtc !== null && row.corrBtc < 0.4) {
    facts.push({ tone: 'neutral', text: t('v2.facts.lowCorr', { c: row.corrBtc.toFixed(2) }) });
  }
  if (row.squeeze === 'short' && row.funding !== null) {
    facts.push({ tone: 'up', text: t('v2.facts.squeezeShort', { rate: formatFundingRate(row.funding) }) });
  } else if (row.squeeze === 'long' && row.funding !== null) {
    facts.push({ tone: 'down', text: t('v2.facts.squeezeLong', { rate: formatFundingRate(row.funding) }) });
  }
  if (book && Math.abs(book.bidSharePct - 50) >= 14) {
    facts.push({
      tone: book.bidSharePct > 50 ? 'up' : 'down',
      text: t(book.bidSharePct > 50 ? 'v2.facts.bookBids' : 'v2.facts.bookAsks', {
        bid: String(book.bidSharePct),
        ask: String(100 - book.bidSharePct),
      }),
    });
  }
  if (facts.length === 0) {
    facts.push({ tone: 'neutral', text: t('v2.facts.calm') });
  }

  const handleSave = () => {
    const ok = onSaveFocus({ coin: row.coin, bias, setup, note, refPrice: row.price });
    setPlanFullWarn(!ok);
  };

  const suggestedAlertPx = topFormation?.invalidationPx ?? row.nearLevel?.price ?? row.price;

  return (
    <>
      {openMobile && <div className={v.drawerScrim} onClick={onClose} aria-hidden="true" />}
      <aside
        className={`${v.inspectCard} ${floatingOverlay ? v.inspectOverlay : ''} ${!openMobile ? v.inspectHiddenMobile : ''}`}
        aria-label={row.symbol}
      >
        <div className={v.inspectHead}>
          <div className={v.inspectTitle}>
            <span className={v.inspectCoin}>{row.symbol}</span>
            {row.cls && row.cls !== 'crypto' && <span className={v.clsBadge}>{d(`markets.classOne.${row.cls as 'crypto'}`)}</span>}
            <span className={v.inspectPx}>{row.price !== null ? formatPrice(row.price, row.szDecimals) : '—'}</span>
            <span className={`${v.inspectChg} ${row.change24h !== null && row.change24h < 0 ? v.down : v.up}`}>
              {row.change24h !== null ? formatPct(row.change24h) : '—'}
            </span>
          </div>
          <div className={v.inspectHeadRight}>
            <div ref={menuRef} className={v.inspectMenuWrap}>
              <button
                type="button"
                className={v.headActionBtn}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label={t('v2.menu.title')}
                title={t('v2.menu.title')}
                onClick={() => setMenuOpen((x) => !x)}
                data-testid="inspect-menu-btn"
              >
                ⋯
              </button>
              {menuOpen && (
                <div className={v.inspectMenu} role="menu">
                  {onOpenAlerts && (
                    <button
                      type="button"
                      role="menuitem"
                      className={v.inspectMenuItem}
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAlerts(suggestedAlertPx);
                      }}
                      data-testid="inspect-alert-btn"
                    >
                      <span aria-hidden="true">🔔</span>
                      <span>{t('v2.alerts.coinBtnTitle', { coin: row.symbol })}</span>
                    </button>
                  )}
                  {onOpenProChart && (
                    <button
                      type="button"
                      role="menuitem"
                      className={v.inspectMenuItem}
                      title={t('v2.pro.expandTitle')}
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenProChart(row.coin);
                      }}
                    >
                      <span aria-hidden="true">⛶</span>
                      <span>{t('v2.pro.short')}</span>
                    </button>
                  )}
                  {onSecondMonitor && (
                    <button
                      type="button"
                      role="menuitem"
                      className={`${v.inspectMenuItem} ${v.hideMobile}`}
                      title={t('v2.pro.secondMonitorTitle')}
                      onClick={() => {
                        setMenuOpen(false);
                        onSecondMonitor(row.coin);
                      }}
                    >
                      <span aria-hidden="true">⊞</span>
                      <span>{t('v2.pro.secondMonitor')}</span>
                    </button>
                  )}
                  {PRO_DESK && (
                    <a role="menuitem" className={v.inspectMenuItem} href={href(deskHrefOf(row.coin))}>
                      <span aria-hidden="true">↗</span>
                      <span>{t('v2.inspect.openDesk')}</span>
                    </a>
                  )}
                  <div className={v.inspectMenuSep} aria-hidden="true" />
                  <label className={`${v.inspectMenuItem} ${v.menuCheck}`}>
                    <input type="checkbox" checked={showFormations} onChange={() => setShowFormations((x) => !x)} />
                    <span>{t('v2.inspect.zones')}</span>
                  </label>
                  <label className={`${v.inspectMenuItem} ${v.menuCheck}`}>
                    <input type="checkbox" checked={showLevels} onChange={() => setShowLevels((x) => !x)} />
                    <span>{t('v2.inspect.levels')}</span>
                  </label>
                  <label className={`${v.inspectMenuItem} ${v.menuCheck}`}>
                    <input type="checkbox" checked={showWalls} onChange={() => setShowWalls((x) => !x)} />
                    <span>{t('v2.inspect.walls')}</span>
                  </label>
                </div>
              )}
            </div>
            <button type="button" className={`${v.drawerClose} ${floatingOverlay ? v.drawerCloseAlways : ''}`} onClick={onClose} aria-label={t('v2.inspect.close')}>
              ×
            </button>
          </div>
        </div>

        <div className={v.inspectTools}>
          <div className={v.seg} role="group" aria-label={t('frameLabel')}>
            {(['5m', '15m', '1h'] as const).map((f) => (
              <button
                key={f}
                type="button"
                className={v.segBtn}
                aria-pressed={!dual && singleFrame === f}
                onClick={() => {
                  setDual(false);
                  setSingleFrame(f);
                }}
              >
                {t(`frames.${f === '5m' ? 'm5' : f === '15m' ? 'm15' : 'h1'}`)}
              </button>
            ))}
            <button type="button" className={v.segBtn} aria-pressed={dual} onClick={() => setDual(true)}>
              {t('frames.h1')} + {t('frames.m5')}
            </button>
          </div>
        </div>

        <div className={v.chartsStack}>
          {dual ? (
            <>
              <CanvasBox
                coin={row.coin}
                frame="1h"
                price={row.price}
                szDecimals={row.szDecimals}
                levels={chartLevels}
                walls={chartWalls}
                formations={chartFormations}
                formationLabels={formationLabels}
                dayHigh={row.dayHigh}
                dayLow={row.dayLow}
                dual
                frameTag={t('frames.h1')}
              />
              <CanvasBox
                coin={row.coin}
                frame="5m"
                price={row.price}
                szDecimals={row.szDecimals}
                levels={chartLevels}
                walls={chartWalls}
                formations={chartFormations}
                formationLabels={formationLabels}
                dayHigh={row.dayHigh}
                dayLow={row.dayLow}
                dual
                frameTag={t('frames.m5')}
              />
            </>
          ) : (
            <CanvasBox
              coin={row.coin}
              frame={singleFrame}
              price={row.price}
              szDecimals={row.szDecimals}
              levels={chartLevels}
              walls={chartWalls}
              formations={chartFormations}
              formationLabels={formationLabels}
              dayHigh={row.dayHigh}
              dayLow={row.dayLow}
              dual={false}
              frameTag={t(`frames.${singleFrame === '1m' ? 'm1' : singleFrame === '5m' ? 'm5' : singleFrame === '15m' ? 'm15' : 'h1'}`)}
            />
          )}
        </div>

        <div className={v.inspectBody}>
          <div className={v.inspectTabs} role="tablist">
            <button type="button" role="tab" className={v.inspectTab} aria-selected={tab === 'why'} onClick={() => setTab('why')}>
              {t('v2.inspect.tabWhy')}
            </button>
            <button type="button" role="tab" className={v.inspectTab} aria-selected={tab === 'book'} onClick={() => setTab('book')}>
              {t('v2.inspect.tabBook')}
            </button>
            <button type="button" role="tab" className={v.inspectTab} aria-selected={tab === 'plan'} onClick={() => setTab('plan')}>
              {focusItem ? `★ ${t('v2.inspect.tabPlanSaved')}` : `+ ${t('v2.inspect.tabPlan')}`}
            </button>
          </div>

          {tab === 'why' && (
            <>
              {(regime || aiOn) && (
                <div className={v.analystCard}>
                  <div className={v.analystTop}>
                    {regime && (
                      <span
                        className={`${v.regimePill} ${
                          regime.kind === 'trend_up' ? v.heatUpSoft : regime.kind === 'trend_down' ? v.heatDownSoft : regime.kind === 'range_grid' ? v.heatViolet : v.dimPill
                        }`}
                      >
                        {t(`v2.regime.${regime.kind}`)}
                      </span>
                    )}
                    {topFormation && (
                      <span className={`${v.heat} ${topFormation.side === 'up' ? v.heatUpSoft : topFormation.side === 'down' ? v.heatDownSoft : topFormation.kind === 'grid_channel' ? v.heatViolet : v.heatGold}`}>
                        {t(`v2.formation.${topFormation.kind}`)} · {topFormation.frame}
                      </span>
                    )}
                    {topFormation && topFormation.kind !== 'grid_channel' && (
                      <span className={v.invalidPill} title={t('v2.inspect.invalidTitle')}>
                        ✕ {formatPrice(topFormation.invalidationPx, row.szDecimals)}
                      </span>
                    )}
                    {coinJournal && (
                      <a
                        className={`${v.journalCoinPill} ${coinJournal.netUsd >= 0 ? v.up : v.down}`}
                        href={href('/journal')}
                        title={t('v2.journal.coinTitle')}
                      >
                        {t('v2.journal.coinChip', { n: String(coinJournal.trades), net: fmtSignedUsd(coinJournal.netUsd) })}
                      </a>
                    )}
                    {aiOn && onAskAiCoin && (
                      <button
                        type="button"
                        className={`${v.aiBtnSmall} ${aiBreakdown ? v.aiBtnActive : ''}`}
                        onClick={() => onAskAiCoin(book)}
                        disabled={aiLoading}
                        title={t('v2.ai.coinTitle')}
                      >
                        <span aria-hidden="true">✦</span>
                        <span>{aiLoading ? '…' : t('v2.ai.coinBtn')}</span>
                      </button>
                    )}
                  </div>

                  {aiError && <p className={v.aiErrLine} role="status">{aiError}</p>}

                  {aiBreakdown ? (
                    <div className={v.aiGrid} data-testid="ai-coin-breakdown">
                      <div className={v.aiBlock}>
                        <small>{t('v2.ai.now')}</small>
                        <p>{aiBreakdown.now}</p>
                      </div>
                      <div className={v.aiBlock}>
                        <small>{t('v2.ai.structure')}</small>
                        <p>{aiBreakdown.structure}</p>
                      </div>
                      <div className={v.aiBlock}>
                        <small>{t('v2.ai.workflow')}</small>
                        <p>{aiBreakdown.workflow}</p>
                      </div>
                      <div className={`${v.aiBlock} ${v.aiBlockRisk}`}>
                        <small>{t('v2.ai.risk')}</small>
                        <p>{aiBreakdown.risk}</p>
                      </div>
                    </div>
                  ) : (
                    regime && <p className={v.analystLine}>{t(`v2.fit.${regime.fit}`)}</p>
                  )}

                  {isGrid && regime?.channelPct !== null && (
                    <div className={v.analystChannel}>
                      <span>
                        {t('v2.brief.gridRange', {
                          low: formatPrice(regime!.channelLow!, row.szDecimals),
                          high: formatPrice(regime!.channelHigh!, row.szDecimals),
                          pct: regime!.channelPct!.toFixed(1),
                        })}
                      </span>
                      <a href={href(`/trade?market=${row.coin}&tab=bots`)}>{t('v2.brief.openGrid')} ↗</a>
                    </div>
                  )}
                  {headline && (
                    <a className={v.briefNewsLink} href={headline.href} target="_blank" rel="noreferrer">
                      <span className={`${v.briefNewsDot} ${headline.kind === 'macro' ? v.dotMacro : headline.kind === 'earnings' ? v.dotEarn : ''}`} aria-hidden="true" />
                      <span>{headline.title}</span>
                    </a>
                  )}
                </div>
              )}

              {strategyEval && strategyLabel && strategyEval.total > 0 && (
                <div className={v.stratCheckCard} data-testid="inspect-strategy-checklist">
                  <div className={v.stratCheckHead}>
                    <span>
                      ⚑ <b>{strategyLabel}</b> <small>{strategyEval.version}</small>
                    </span>
                    <span
                      className={`${v.stratBadge} ${
                        strategyEval.blockedBy.length > 0
                          ? v.stratBadgeBlock
                          : strategyEval.fullMatch
                            ? v.stratBadgeFull
                            : strategyEval.nearMatch
                              ? v.stratBadgeNear
                              : v.stratBadgeLow
                      }`}
                    >
                      {t('v2.strategy.matchedCount', { passed: String(strategyEval.passed), total: String(strategyEval.total) })}
                    </span>
                  </div>
                  <div className={v.stratCheckPills}>
                    {strategyEval.checks.map((ch) => {
                      const val =
                        ch.measured === '—'
                          ? '—'
                          : ch.id === 'regime'
                            ? t(`v2.regime.${ch.measured}` as Parameters<typeof t>[0])
                            : ch.id === 'formation'
                              ? t(`v2.formation.${ch.measured}` as Parameters<typeof t>[0])
                              : ch.measured;
                      return (
                        <span key={ch.id} className={`${v.stratCheckPill} ${ch.ok ? v.stratCheckOk : v.stratCheckMiss}`}>
                          {ch.ok ? '✓' : '·'} {t(`v2.strategy.checks.${ch.id}` as Parameters<typeof t>[0])} <b>{val}</b>
                        </span>
                      );
                    })}
                    {strategyEval.blockedBy.map((b) => (
                      <span key={b} className={`${v.stratCheckPill} ${v.stratCheckBlock}`}>
                        ✕ {t(`v2.strategy.avoid.${b}` as Parameters<typeof t>[0])}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <ul className={v.factsList}>
                {facts.map((f, idx) => (
                  <li
                    key={idx}
                    className={`${v.factRow} ${f.tone === 'up' ? v.factUp : f.tone === 'down' ? v.factDown : f.tone === 'gold' ? v.factGold : ''}`}
                  >
                    {f.text}
                  </li>
                ))}
              </ul>
              <details className={v.inspectMore}>
                <summary>{t('v2.details')}</summary>
                <div className={v.inspectMoreBody}>
                  <div className={v.statGrid}>
                    <div className={v.statCell}>
                      <small>{t('v2.cols.volume')}</small>
                      <b>{formatUsdCompact(row.volume)}</b>
                    </div>
                    <div className={v.statCell}>
                      <small>{t('v2.cols.burst')}</small>
                      <b className={row.burst !== null && row.burst >= 2 ? v.up : undefined}>
                        {row.burst !== null ? `×${row.burst.toFixed(1)}` : '—'}
                      </b>
                    </div>
                    <div className={v.statCell}>
                      <small>{t('v2.cols.natr')}</small>
                      <b>{row.natr !== null ? `${row.natr.toFixed(2)}%` : '—'}</b>
                    </div>
                    <div className={v.statCell}>
                      <small>{t('v2.cols.oi')}</small>
                      <b>{formatUsdCompact(row.openInterest)}</b>
                    </div>
                    <div className={v.statCell}>
                      <small>{t('v2.cols.funding')}</small>
                      <b className={row.funding !== null && row.funding < 0 ? v.up : row.funding !== null && row.funding > 0.0002 ? v.down : undefined}>
                        {formatFundingRate(row.funding)}
                      </b>
                    </div>
                    <div className={v.statCell}>
                      <small>{t('v2.cols.corr')}</small>
                      <b>{row.corrBtc !== null ? row.corrBtc.toFixed(2) : '—'}</b>
                    </div>
                  </div>

                  {row.dayLow !== null && row.dayHigh !== null && row.rangePos !== null && (
                    <div className={v.rangeCard}>
                      <div className={v.rangeLabels}>
                        <span>
                          {t('v2.inspect.dayLow')} <b>{formatPrice(row.dayLow, row.szDecimals)}</b>
                        </span>
                        <span>{Math.round(row.rangePos * 100)}%</span>
                        <span>
                          {t('v2.inspect.dayHigh')} <b>{formatPrice(row.dayHigh, row.szDecimals)}</b>
                        </span>
                      </div>
                      <div className={v.rangeTrackWide}>
                        <span className={v.rangeDot} style={{ left: `${Math.round(row.rangePos * 100)}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              </details>
            </>
          )}

          {tab === 'book' && (
            <>
              {book ? (
                <>
                  <div className={v.imbalanceWrap}>
                    <div className={v.imbalanceHead}>
                      <span className={v.up}>
                        {t('v2.inspect.bids')} {book.bidSharePct}% ({formatUsdCompact(book.bidDepthUsd)})
                      </span>
                      <span>{book.spreadBps.toFixed(1)} bps</span>
                      <span className={v.down}>
                        {100 - book.bidSharePct}% {t('v2.inspect.asks')}
                      </span>
                    </div>
                    <div className={v.imbalanceBar}>
                      <span className={v.imbalanceBid} style={{ width: `${book.bidSharePct}%` }} />
                    </div>
                  </div>
                  <div className={v.wallsList}>
                    {book.topAsks.map((w) => (
                      <div key={`a:${w.price}`} className={`${v.wallRow} ${v.wallAsk} ${w.tier === 3 ? v.wallTier3 : ''}`}>
                        <span className={`${v.wallUsd} ${v.down}`}>{formatUsdCompact(w.usd)}</span>
                        <span>{formatPrice(w.price, row.szDecimals)}</span>
                        <span className={v.wallDist}>+{w.distPct.toFixed(2)}%</span>
                        <span className={v.wallEat} title={t('v2.inspect.eatTitle')}>
                          ⚡ {formatEatTime(w.eatMin)}
                        </span>
                      </div>
                    ))}
                    {book.topBids.map((w) => (
                      <div key={`b:${w.price}`} className={`${v.wallRow} ${v.wallBid} ${w.tier === 3 ? v.wallTier3 : ''}`}>
                        <span className={`${v.wallUsd} ${v.up}`}>{formatUsdCompact(w.usd)}</span>
                        <span>{formatPrice(w.price, row.szDecimals)}</span>
                        <span className={v.wallDist}>{w.distPct.toFixed(2)}%</span>
                        <span className={v.wallEat} title={t('v2.inspect.eatTitle')}>
                          ⚡ {formatEatTime(w.eatMin)}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className={v.dim}>{bookLoading ? t('v2.inspect.bookLoading') : t('v2.inspect.bookEmpty')}</p>
              )}
            </>
          )}

          {tab === 'plan' && (
            <div className={v.planForm}>
              <div>
                <span className={v.fieldLabel}>{t('v2.plan.biasLabel')}</span>
                <div className={v.choiceRow}>
                  {FOCUS_BIASES.map((b) => (
                    <button
                      key={b}
                      type="button"
                      className={`${v.choiceBtn} ${b === 'long' ? v.choiceLong : b === 'short' ? v.choiceShort : v.choiceWatch}`}
                      aria-pressed={bias === b}
                      onClick={() => setBias(b)}
                    >
                      {t(`v2.plan.bias.${b}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className={v.fieldLabel}>{t('v2.plan.setupLabel')}</span>
                <div className={v.choiceRow}>
                  {FOCUS_SETUPS.map((st) => (
                    <button key={st} type="button" className={v.choiceBtn} aria-pressed={setup === st} onClick={() => setSetup(st)}>
                      {t(`v2.plan.setup.${st}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={v.fieldLabel} htmlFor="rxn-focus-note">
                  {t('v2.plan.noteLabel')}
                </label>
                <textarea
                  id="rxn-focus-note"
                  className={v.noteInput}
                  maxLength={140}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('v2.plan.notePlaceholder')}
                />
              </div>
              {planFullWarn && <p className={v.down}>{t('v2.plan.full', { max: String(MAX_FOCUS) })}</p>}
              <div className={v.planBtns}>
                <button type="button" className={v.savePlanBtn} onClick={handleSave}>
                  {focusItem ? t('v2.plan.update') : t('v2.plan.add', { count: `${focusCount}/${MAX_FOCUS}` })}
                </button>
                {focusItem && (
                  <button type="button" className={v.removePlanBtn} onClick={() => onRemoveFocus(row.coin)}>
                    {t('v2.plan.remove')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className={v.inspectFoot}>
          <a className={v.ctaPrimary} href={href(`/trade?market=${row.coin}`)}>
            {t('v2.inspect.openTrade')} ↗
          </a>
          {isGrid ? (
            <a className={v.ctaSecondary} href={href(`/trade?market=${row.coin}&tab=bots`)}>
              {t('v2.brief.openGrid')} ↗
            </a>
          ) : (
            <a className={v.ctaSecondary} href={href(`/trade?market=${row.coin}&demo=1`)}>
              {t('v2.inspect.openDemo')}
            </a>
          )}
        </div>
      </aside>
    </>
  );
}
