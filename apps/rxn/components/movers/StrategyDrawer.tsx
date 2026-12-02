'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_STRATEGIES,
  nextVersionOf,
  type AvoidRuleId,
  type StrategyEntryRules,
  type StrategyEvaluation,
  type StrategyFundingMode,
  type StrategyScope,
  type StrategyStopRule,
  type UserStrategy,
} from '@/engine/strategies';
import { strategyToBotDraft, strategyToBotHref } from '@/engine/strategy-bot-bridge';
import { backtestUserStrategy, type StrategyBacktestReport } from '@/engine/trainer-backtest';
import type { CoinRegimeKind, FormationKind, TradingLens } from '@/engine/workspace-day';
import { useHref, useT } from '@/i18n/client';
import { formatPrice } from '@/lib/market/hyperliquid';
import { useScreenerAlerts, useStrategies } from '@/lib/movers/strategies';
import { fetchTrainerCandles, type TrainerInterval } from '@/lib/movers/trainer-store';
import v from './screener-v2.module.css';

const BUILTIN_NAMES = new Set(DEFAULT_STRATEGIES.map((s) => s.name));
const STYLES: readonly TradingLens[] = ['plan', 'scalper', 'smart_money', 'bots'];
const SCOPES: readonly StrategyScope[] = ['all', 'crypto', 'tradfi'];
const REGIMES: readonly CoinRegimeKind[] = ['trend_up', 'trend_down', 'range_grid'];
const FORMATIONS: readonly FormationKind[] = [
  'sweep_low',
  'sweep_high',
  'bos_up',
  'bos_down',
  'fvg_up',
  'fvg_down',
  'level_retest',
  'scalp_burst',
  'grid_channel',
];
const AVOID_KEYS: readonly AvoidRuleId[] = ['skipChop', 'skipCrowdedFunding', 'skipLowLiquidity', 'skipExtremeRange'];
const VOLUME_STEPS: readonly (number | null)[] = [null, 1_000_000, 5_000_000, 10_000_000, 25_000_000];
const BURST_STEPS: readonly (number | null)[] = [null, 1.5, 1.8, 2.5, 3.5];
const LEVEL_STEPS: readonly (number | null)[] = [null, 0.7, 1.2, 1.5, 2.5];
const FUNDING_MODES: readonly StrategyFundingMode[] = ['any', 'squeeze_only', 'calm_only'];
const STOP_RULES: readonly StrategyStopRule[] = ['invalidation', 'level', 'atr'];
const BT_SPANS = [7, 14, 30] as const;
const BT_RISKS = [50, 100, 250] as const;
const BT_RRS = [1.5, 2, 3] as const;
const DAY_MS = 24 * 60 * 60_000;

function fmtUsdSigned(n: number): string {
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n >= 0 ? '+' : '−'}$${abs}`;
}

function fmtUsdAbs(n: number): string {
  return `$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtPx(px: number): string {
  return formatPrice(px, px >= 1000 ? 1 : px >= 10 ? 2 : px >= 1 ? 3 : 4);
}

function BacktestEquitySvg({ points }: { points: readonly { t: number; equity: number }[] }) {
  if (points.length < 2) return null;
  const W = 360;
  const H = 92;
  const padX = 8;
  const padY = 10;
  const vals = points.map((p) => p.equity);
  const startEq = vals[0]!;
  const endEq = vals[vals.length - 1]!;
  const minV = Math.min(...vals, startEq);
  const maxV = Math.max(...vals, startEq);
  const span = Math.max(maxV - minV, 1);
  const xAt = (i: number) => padX + (i / (points.length - 1)) * (W - padX * 2);
  const yAt = (val: number) => padY + ((maxV - val) / span) * (H - padY * 2);
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p.equity).toFixed(1)}`).join(' ');
  const baseY = yAt(startEq);
  const stroke = endEq >= startEq ? '#14f195' : '#ff4b3a';
  const fill = endEq >= startEq ? 'rgba(20, 241, 149, 0.14)' : 'rgba(255, 75, 58, 0.14)';
  const area = `${line} L${xAt(points.length - 1).toFixed(1)},${baseY.toFixed(1)} L${xAt(0).toFixed(1)},${baseY.toFixed(1)} Z`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={v.btSvg} role="img" aria-label="Equity curve">
      <line x1={padX} x2={W - padX} y1={baseY} y2={baseY} stroke="rgba(238,241,255,0.18)" strokeDasharray="3 3" strokeWidth={1} />
      <path d={area} fill={fill} />
      <path d={line} fill="none" stroke={stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function fmtVol(n: number | null, offLabel: string): string {
  if (n === null) return offLabel;
  return `$${n / 1_000_000}M`;
}

/**
 * Clean Obsidian Glass slide-over drawer for Custom User Strategies:
 * - Pick, create, duplicate, or edit trading rule cards with immutable version bumps (`v1.0 -> v1.1`).
 * - Observable entry criteria, "do not enter" guardrails, stop/risk rules, and 1-click alert hookup.
 * - Live count of currently matching Screener markets (zero fabricated winrates).
 */
export function StrategyDrawer({
  open,
  evaluations,
  coins,
  selectedCoin,
  volumesByCoin,
  onClose,
  onApplyFilter,
  onOpenTrainer,
}: {
  open: boolean;
  evaluations: ReadonlyMap<string, StrategyEvaluation>;
  coins?: readonly string[];
  selectedCoin?: string | null;
  volumesByCoin?: Readonly<Record<string, number>>;
  onClose: () => void;
  onApplyFilter: (strategyId: string) => void;
  onOpenTrainer?: (coin: string, strategyId: string) => void;
}) {
  const t = useT('movers');
  const href = useHref();
  const strategies = useStrategies((s) => s.strategies);
  const activeId = useStrategies((s) => s.activeId);
  const setActive = useStrategies((s) => s.setActive);
  const create = useStrategies((s) => s.create);
  const updateVersion = useStrategies((s) => s.updateVersion);
  const duplicate = useStrategies((s) => s.duplicate);
  const remove = useStrategies((s) => s.remove);
  const addAlertRule = useScreenerAlerts((s) => s.addRule);
  const alertRules = useScreenerAlerts((s) => s.rules);

  const [selectedId, setSelectedId] = useState<string>(activeId ?? strategies[0]?.id ?? DEFAULT_STRATEGIES[0]!.id);
  const [creating, setCreating] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'rules' | 'backtest'>('rules');

  // Backtest controls & state
  const btCoinOptions = useMemo(() => {
    const set = new Set<string>(['BTC', 'ETH', 'SOL', 'HYPE', 'XRP', 'DOGE', 'SUI', 'ARB', 'AVAX', 'LINK']);
    if (selectedCoin) set.add(selectedCoin);
    if (coins) for (const c of coins.slice(0, 40)) set.add(c);
    return [...set];
  }, [coins, selectedCoin]);
  const [btCoin, setBtCoin] = useState<string>(selectedCoin || 'BTC');
  const [btSpanDays, setBtSpanDays] = useState<(typeof BT_SPANS)[number]>(14);
  const [btRiskUsd, setBtRiskUsd] = useState<(typeof BT_RISKS)[number]>(100);
  const [btRr, setBtRr] = useState<(typeof BT_RRS)[number]>(2);
  const [btLoading, setBtLoading] = useState(false);
  const [btError, setBtError] = useState<string | null>(null);
  const [btReport, setBtReport] = useState<StrategyBacktestReport | null>(null);

  const current = useMemo(
    () => strategies.find((s) => s.id === selectedId) ?? strategies[0] ?? DEFAULT_STRATEGIES[0]!,
    [strategies, selectedId],
  );

  const labelOf = (s: UserStrategy) =>
    s.builtin && BUILTIN_NAMES.has(s.name)
      ? t(`v2.strategy.templates.${s.name}` as Parameters<typeof t>[0])
      : s.name;

  // Draft state for editing or creating a strategy card.
  const [name, setName] = useState('');
  const [style, setStyle] = useState<TradingLens>('plan');
  const [scope, setScope] = useState<StrategyScope>('all');
  const [entry, setEntry] = useState<StrategyEntryRules>(current.entry);
  const [avoid, setAvoid] = useState(current.avoid);
  const [maxRiskPct, setMaxRiskPct] = useState<string>('1');
  const [stopRule, setStopRule] = useState<StrategyStopRule>('invalidation');
  const [notes, setNotes] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [alertAdded, setAlertAdded] = useState(false);

  useEffect(() => {
    if (!open) return;
    const targetId = activeId ?? strategies[0]?.id ?? DEFAULT_STRATEGIES[0]!.id;
    setSelectedId(targetId);
    setCreating(false);
    setDrawerTab('rules');
    setSavedBanner(null);
    setAlertAdded(false);
    setBtError(null);
    setBtReport(null);
    if (selectedCoin) setBtCoin(selectedCoin);
  }, [open, activeId, strategies, selectedCoin]);

  useEffect(() => {
    if (creating) return;
    setName(labelOf(current));
    setStyle(current.style);
    setScope(current.scope);
    setEntry(current.entry);
    setAvoid(current.avoid);
    setMaxRiskPct(current.risk.maxRiskPct !== null ? String(current.risk.maxRiskPct) : '');
    setStopRule(current.risk.stopRule);
    setNotes(current.risk.notes);
    setChangeNote('');
    setSavedBanner(null);
    setAlertAdded(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current.id, current.version, creating]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const matchCounts = useMemo(() => {
    let full = 0;
    let near = 0;
    for (const ev of evaluations.values()) {
      if (ev.strategyId !== current.id) continue;
      if (ev.fullMatch) full += 1;
      else if (ev.nearMatch) near += 1;
    }
    return { full, near };
  }, [evaluations, current.id]);

  if (!open) return null;

  const hasStrategyAlert = alertRules.some((r) => r.kind === 'strategy_match' && r.strategyId === current.id && r.enabled);

  const toggleRegime = (rk: CoinRegimeKind) => {
    const has = entry.allowedRegimes.includes(rk);
    setEntry({
      ...entry,
      allowedRegimes: has ? entry.allowedRegimes.filter((x) => x !== rk) : [...entry.allowedRegimes, rk],
    });
  };

  const toggleFormation = (fk: FormationKind) => {
    const has = entry.requiredFormations.includes(fk);
    setEntry({
      ...entry,
      requiredFormations: has ? entry.requiredFormations.filter((x) => x !== fk) : [...entry.requiredFormations, fk],
    });
  };

  const startNew = () => {
    setCreating(true);
    setDrawerTab('rules');
    setName('');
    setStyle('plan');
    setScope('all');
    setEntry({
      minVolumeUsd: 5_000_000,
      minBurst: null,
      minNatr: 0.25,
      maxNatr: null,
      nearLevelMaxPct: 1.2,
      allowedRegimes: ['trend_up', 'trend_down'],
      requiredFormations: [],
      fundingMode: 'any',
    });
    setAvoid({ skipChop: true, skipCrowdedFunding: true, skipLowLiquidity: true, skipExtremeRange: false });
    setMaxRiskPct('1');
    setStopRule('invalidation');
    setNotes('');
    setChangeNote('');
    setSavedBanner(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedRisk = Number(maxRiskPct);
    const risk = {
      maxRiskPct: Number.isFinite(parsedRisk) && parsedRisk > 0 ? Math.min(25, parsedRisk) : null,
      stopRule,
      notes: notes.trim().slice(0, 160),
    };
    if (creating) {
      const created = create({
        name: name.trim() || t('v2.strategy.untitled'),
        style,
        scope,
        entry,
        avoid,
        risk,
      });
      if (created) {
        setCreating(false);
        setSelectedId(created.id);
        setSavedBanner(`${created.version}`);
      }
      return;
    }
    const trimmedName = name.trim();
    const keepBuiltinKey = current.builtin && trimmedName === labelOf(current);
    const updated = updateVersion(
      current.id,
      {
        name: keepBuiltinKey ? current.name : trimmedName || current.name,
        style,
        scope,
        entry,
        avoid,
        risk,
      },
      changeNote.trim() || t('v2.strategy.defaultChangeNote'),
    );
    if (updated) {
      setChangeNote('');
      setSavedBanner(updated.version);
    }
  };

  const handleAddAlert = () => {
    if (hasStrategyAlert) return;
    addAlertRule({
      kind: 'strategy_match',
      coin: null,
      label: labelOf(current),
      strategyId: current.id,
      minVolumeUsd: entry.minVolumeUsd ?? 2_000_000,
      push: false,
      enabled: true,
      cooldownSec: 900,
    });
    setAlertAdded(true);
  };

  const handleRunBacktest = async () => {
    setBtLoading(true);
    setBtError(null);
    try {
      const iv: TrainerInterval = btSpanDays <= 14 ? '15m' : '1h';
      const nowMs = Date.now();
      const startMs = nowMs - (btSpanDays + 2) * DAY_MS;
      const candles = await fetchTrainerCandles(btCoin, iv, startMs, nowMs);
      if (candles.length < 70) {
        setBtReport(null);
        setBtError(t('v2.trainer.noCandles'));
        return;
      }
      const vol24h = volumesByCoin?.[btCoin] ?? 50_000_000;
      const report = backtestUserStrategy({
        strategy: current,
        coin: btCoin,
        interval: iv,
        candles,
        volume24hUsd: vol24h,
        riskUsd: btRiskUsd,
        rrTarget: btRr,
        maxHoldBars: iv === '15m' ? 48 : 36,
      });
      setBtReport(report);
    } catch {
      setBtReport(null);
      setBtError(t('v2.trainer.loadFailed'));
    } finally {
      setBtLoading(false);
    }
  };

  return (
    <div className={v.customScrim} onClick={onClose} role="dialog" aria-modal="true" aria-label={t('v2.strategy.title')} data-testid="strategy-drawer">
      <div className={`${v.customPanel} ${v.strategyPanel}`} onClick={(e) => e.stopPropagation()}>
        <div className={v.customHead}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h3>⚑ {t('v2.strategy.title')}</h3>
            {!creating && <span className={v.versionPill}>{current.version}</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button type="button" className={v.headActionBtn} onClick={startNew} data-testid="strategy-new-btn">
              + {t('v2.strategy.new')}
            </button>
            <button type="button" className={v.iconBtn} onClick={onClose} aria-label={t('v2.inspect.close')}>
              ×
            </button>
          </div>
        </div>

        {/* Strategy selector strip */}
        <div className={v.stratTabs}>
          {strategies.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`${v.stratTab} ${!creating && s.id === current.id ? v.stratTabActive : ''}`}
              onClick={() => {
                setCreating(false);
                setSelectedId(s.id);
                setBtReport(null);
                setBtError(null);
              }}
            >
              <span>{labelOf(s)}</span>
              <small>{s.version}</small>
            </button>
          ))}
        </div>

        {/* Mode switch: Rules Builder vs Historical Backtest */}
        {!creating && (
          <div className={v.btTabBar}>
            <button
              type="button"
              className={v.btTabBtn}
              aria-pressed={drawerTab === 'rules'}
              onClick={() => setDrawerTab('rules')}
              data-testid="strategy-tab-rules"
            >
              {t('v2.backtest.tabRules')}
            </button>
            <button
              type="button"
              className={v.btTabBtn}
              aria-pressed={drawerTab === 'backtest'}
              onClick={() => setDrawerTab('backtest')}
              data-testid="strategy-tab-backtest"
            >
              ◷ {t('v2.backtest.tabBacktest')}
            </button>
          </div>
        )}

        {!creating && drawerTab === 'backtest' ? (
          <div className={v.btWrap} data-testid="strategy-backtest-panel">
            <p className={v.btDisclaimer}>{t('v2.backtest.disclaimer')}</p>

            <div className={v.btControls}>
              <label className={v.stratField}>
                <span>{t('v2.trainer.coinLabel')}</span>
                <select
                  className={v.stratSelect}
                  value={btCoin}
                  onChange={(e) => setBtCoin(e.target.value)}
                  data-testid="backtest-coin"
                >
                  {btCoinOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <div className={v.stratField}>
                <span>{t('v2.backtest.spanLabel')}</span>
                <div className={v.seg}>
                  {BT_SPANS.map((sp) => (
                    <button key={sp} type="button" className={v.segBtn} aria-pressed={btSpanDays === sp} onClick={() => setBtSpanDays(sp)}>
                      {sp}d
                    </button>
                  ))}
                </div>
              </div>

              <div className={v.stratField}>
                <span>{t('v2.backtest.riskLabel')}</span>
                <div className={v.seg}>
                  {BT_RISKS.map((rk) => (
                    <button key={rk} type="button" className={v.segBtn} aria-pressed={btRiskUsd === rk} onClick={() => setBtRiskUsd(rk)}>
                      ${rk}
                    </button>
                  ))}
                </div>
              </div>

              <div className={v.stratField}>
                <span>{t('v2.backtest.rrLabel')}</span>
                <div className={v.seg}>
                  {BT_RRS.map((rr) => (
                    <button key={rr} type="button" className={v.segBtn} aria-pressed={btRr === rr} onClick={() => setBtRr(rr)}>
                      {rr}R
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className={v.btActions}>
              <button
                type="button"
                className={v.briefTradePrimary}
                disabled={btLoading}
                onClick={() => void handleRunBacktest()}
                data-testid="strategy-backtest-run"
              >
                {btLoading ? t('v2.backtest.running') : `▶ ${t('v2.backtest.runBtn')}`}
              </button>
              {onOpenTrainer && (
                <button
                  type="button"
                  className={v.headActionBtn}
                  onClick={() => {
                    onOpenTrainer(btCoin, current.id);
                    onClose();
                  }}
                  data-testid="strategy-open-trainer"
                >
                  {t('v2.backtest.trainInReplay')} →
                </button>
              )}
              <a
                href={href(
                  strategyToBotHref(
                    strategyToBotDraft({
                      coin: btCoin,
                      strategy: current,
                      strategyName: `${labelOf(current)} ${current.version}`,
                      riskUsd: btRiskUsd,
                    }),
                  ),
                )}
                className={v.headActionBtn}
                style={{ textDecoration: 'none' }}
                data-testid="strategy-run-bot"
              >
                ⚡ {t('v2.backtest.runAsBot')} →
              </a>
            </div>

            {btError && <p className={v.btError}>{btError}</p>}

            {btReport && (
              <div className={v.btResult} data-testid="strategy-backtest-result">
                <div className={v.btKpiGrid}>
                  <div className={v.btKpi}>
                    <small>{t('v2.trainer.netPnl')}</small>
                    <b className={btReport.netUsd >= 0 ? v.pos : v.neg}>{fmtUsdSigned(btReport.netUsd)}</b>
                  </div>
                  <div className={v.btKpi}>
                    <small>{t('v2.trainer.winRate')}</small>
                    <b>
                      {btReport.trades.length > 0 ? `${btReport.winRatePct}%` : '—'}
                      <span className={v.btSubCount}>
                        {' '}
                        ({btReport.trades.filter((x) => x.netUsd > 0).length}/{btReport.trades.length})
                      </span>
                    </b>
                  </div>
                  <div className={v.btKpi}>
                    <small>{t('v2.trainer.profitFactor')}</small>
                    <b>{btReport.profitFactor !== null ? btReport.profitFactor.toFixed(2) : '—'}</b>
                  </div>
                  <div className={v.btKpi}>
                    <small>{t('v2.trainer.maxDd')}</small>
                    <b>{fmtUsdAbs(btReport.maxDrawdownUsd)}</b>
                  </div>
                </div>

                {btReport.equityCurve.length >= 2 && <BacktestEquitySvg points={btReport.equityCurve} />}

                <p className={v.btMeta}>
                  {t('v2.backtest.metaLine', {
                    bars: String(btReport.barsTested),
                    frame: btReport.interval,
                    fees: fmtUsdAbs(btReport.feesUsd),
                    slip: fmtUsdAbs(btReport.slippageUsd),
                  })}
                </p>

                {btReport.trades.length === 0 ? (
                  <p className={v.btEmptyTrades}>{t('v2.backtest.noTrades')}</p>
                ) : (
                  <div className={v.btTradesWrap}>
                    <table className={v.trainerTable}>
                      <thead>
                        <tr>
                          <th>{t('v2.trainer.colSide')}</th>
                          <th>{t('v2.trainer.colEntryExit')}</th>
                          <th>{t('v2.trainer.colReason')}</th>
                          <th>R</th>
                          <th>{t('v2.trainer.colNet')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...btReport.trades].reverse().slice(0, 12).map((tr, idx) => (
                          <tr key={`${tr.openedAt}-${idx}`}>
                            <td className={tr.side === 'long' ? v.pos : v.neg}>
                              {tr.side === 'long' ? t('v2.trainer.long') : t('v2.trainer.short')}
                            </td>
                            <td>
                              {fmtPx(tr.entryPx)} → {fmtPx(tr.exitPx)}
                            </td>
                            <td>
                              <span className={v.trainerReasonTag}>{tr.reason.toUpperCase()}</span>
                            </td>
                            <td>{tr.rMultiple >= 0 ? `+${tr.rMultiple.toFixed(1)}R` : `${tr.rMultiple.toFixed(1)}R`}</td>
                            <td className={tr.netUsd >= 0 ? v.pos : v.neg}>
                              <b>{fmtUsdSigned(tr.netUsd)}</b>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
        <form className={v.stratForm} onSubmit={handleSave}>
          {/* Live Match Banner when editing existing strategy */}
          {!creating && (
            <div className={v.stratLiveRow}>
              <div className={v.stratLiveInfo}>
                <span>
                  {t('v2.strategy.liveMatches', {
                    full: String(matchCounts.full),
                    near: String(matchCounts.near),
                  })}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`${v.headActionBtn} ${activeId === current.id ? v.headActionActive : ''}`}
                  onClick={() => onApplyFilter(current.id)}
                  data-testid="strategy-apply-btn"
                >
                  {activeId === current.id ? `✓ ${t('v2.strategy.activeBtn')}` : t('v2.strategy.applyBtn')}
                </button>
                <button
                  type="button"
                  className={v.headActionBtn}
                  disabled={hasStrategyAlert || alertAdded}
                  onClick={handleAddAlert}
                >
                  🔔 {hasStrategyAlert || alertAdded ? t('v2.strategy.alertActive') : t('v2.strategy.alertBtn')}
                </button>
                <a
                  href={href(
                    strategyToBotHref(
                      strategyToBotDraft({
                        coin: btCoin,
                        strategy: current,
                        strategyName: `${labelOf(current)} ${current.version}`,
                        riskUsd: btRiskUsd,
                      }),
                    ),
                  )}
                  className={v.headActionBtn}
                  style={{ textDecoration: 'none' }}
                  data-testid="strategy-rules-run-bot"
                >
                  ⚡ {t('v2.backtest.runAsBot')} →
                </a>
              </div>
            </div>
          )}

          {/* Name, Style & Market Scope */}
          <div className={v.stratGrid2}>
            <label className={v.stratField}>
              <span>{t('v2.strategy.nameLabel')}</span>
              <input
                className={v.stratInput}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('v2.strategy.nameHint')}
                maxLength={48}
                required
              />
            </label>
            <div className={v.stratField}>
              <span>{t('v2.strategy.scopeLabel')}</span>
              <div className={v.seg}>
                {SCOPES.map((sc) => (
                  <button key={sc} type="button" className={v.segBtn} aria-pressed={scope === sc} onClick={() => setScope(sc)}>
                    {t(`v2.scope.${sc}` as Parameters<typeof t>[0])}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className={v.stratField}>
            <span>{t('v2.strategy.styleLabel')}</span>
            <div className={v.seg}>
              {STYLES.map((st) => (
                <button key={st} type="button" className={v.segBtn} aria-pressed={style === st} onClick={() => setStyle(st)}>
                  {t(`v2.lens.${st}` as Parameters<typeof t>[0])}
                </button>
              ))}
            </div>
          </div>

          {/* Entry Conditions */}
          <div className={v.stratSection}>
            <span className={v.customLabel}>{t('v2.strategy.entryTitle')}</span>
            <div className={v.stratGrid3}>
              <label className={v.stratField}>
                <span>{t('v2.strategy.minVol')}</span>
                <select
                  className={v.stratSelect}
                  value={entry.minVolumeUsd === null ? '' : String(entry.minVolumeUsd)}
                  onChange={(e) => setEntry({ ...entry, minVolumeUsd: e.target.value ? Number(e.target.value) : null })}
                >
                  {VOLUME_STEPS.map((val) => (
                    <option key={String(val)} value={val === null ? '' : String(val)}>
                      {fmtVol(val, t('v2.strategy.off'))}
                    </option>
                  ))}
                </select>
              </label>

              <label className={v.stratField}>
                <span>{t('v2.strategy.minBurst')}</span>
                <select
                  className={v.stratSelect}
                  value={entry.minBurst === null ? '' : String(entry.minBurst)}
                  onChange={(e) => setEntry({ ...entry, minBurst: e.target.value ? Number(e.target.value) : null })}
                >
                  {BURST_STEPS.map((val) => (
                    <option key={String(val)} value={val === null ? '' : String(val)}>
                      {val === null ? t('v2.strategy.off') : `×${val}`}
                    </option>
                  ))}
                </select>
              </label>

              <label className={v.stratField}>
                <span>{t('v2.strategy.nearLevel')}</span>
                <select
                  className={v.stratSelect}
                  value={entry.nearLevelMaxPct === null ? '' : String(entry.nearLevelMaxPct)}
                  onChange={(e) => setEntry({ ...entry, nearLevelMaxPct: e.target.value ? Number(e.target.value) : null })}
                >
                  {LEVEL_STEPS.map((val) => (
                    <option key={String(val)} value={val === null ? '' : String(val)}>
                      {val === null ? t('v2.strategy.off') : `≤ ${val}%`}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className={v.stratField}>
              <span>{t('v2.strategy.regimesLabel')}</span>
              <div className={v.customChips}>
                {REGIMES.map((rk) => (
                  <button
                    key={rk}
                    type="button"
                    className={v.customChip}
                    aria-pressed={entry.allowedRegimes.includes(rk)}
                    onClick={() => toggleRegime(rk)}
                  >
                    {t(`v2.regime.${rk}` as Parameters<typeof t>[0])}
                  </button>
                ))}
              </div>
            </div>

            <div className={v.stratField}>
              <span>{t('v2.strategy.formationsLabel')}</span>
              <div className={v.customChips}>
                {FORMATIONS.map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    className={v.customChip}
                    aria-pressed={entry.requiredFormations.includes(fk)}
                    onClick={() => toggleFormation(fk)}
                  >
                    {t(`v2.formation.${fk}` as Parameters<typeof t>[0])}
                  </button>
                ))}
              </div>
            </div>

            <div className={v.stratField}>
              <span>{t('v2.strategy.fundingLabel')}</span>
              <div className={v.seg}>
                {FUNDING_MODES.map((fm) => (
                  <button
                    key={fm}
                    type="button"
                    className={v.segBtn}
                    aria-pressed={entry.fundingMode === fm}
                    onClick={() => setEntry({ ...entry, fundingMode: fm })}
                  >
                    {t(`v2.strategy.funding.${fm}` as Parameters<typeof t>[0])}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Do NOT Enter Guardrails */}
          <div className={v.stratSection}>
            <span className={v.customLabel}>{t('v2.strategy.avoidTitle')}</span>
            <div className={v.customChips}>
              {AVOID_KEYS.map((ak) => (
                <button
                  key={ak}
                  type="button"
                  className={`${v.customChip} ${avoid[ak] ? v.avoidChipOn : ''}`}
                  aria-pressed={avoid[ak]}
                  onClick={() => setAvoid({ ...avoid, [ak]: !avoid[ak] })}
                >
                  ✕ {t(`v2.strategy.avoid.${ak}` as Parameters<typeof t>[0])}
                </button>
              ))}
            </div>
          </div>

          {/* Stop & Risk Rules */}
          <div className={v.stratSection}>
            <span className={v.customLabel}>{t('v2.strategy.riskTitle')}</span>
            <div className={v.stratGrid2}>
              <label className={v.stratField}>
                <span>{t('v2.strategy.maxRisk')}</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="25"
                  className={v.stratInput}
                  value={maxRiskPct}
                  onChange={(e) => setMaxRiskPct(e.target.value)}
                  placeholder="1.0"
                />
              </label>
              <label className={v.stratField}>
                <span>{t('v2.strategy.stopRule')}</span>
                <select
                  className={v.stratSelect}
                  value={stopRule}
                  onChange={(e) => setStopRule(e.target.value as StrategyStopRule)}
                >
                  {STOP_RULES.map((sr) => (
                    <option key={sr} value={sr}>
                      {t(`v2.strategy.stops.${sr}` as Parameters<typeof t>[0])}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <input
              className={v.stratInput}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('v2.strategy.notesHint')}
              maxLength={160}
            />
          </div>

          {/* Version bump note & Save footer */}
          {!creating && (
            <label className={v.stratField}>
              <span>{t('v2.strategy.changeNoteLabel', { next: nextVersionOf(current.version) })}</span>
              <input
                className={v.stratInput}
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder={t('v2.strategy.changeNoteHint')}
                maxLength={120}
              />
            </label>
          )}

          {savedBanner && (
            <p className={v.stratSavedNote} role="status">
              ✓ {t('v2.strategy.saved', { version: savedBanner })}
            </p>
          )}

          <div className={v.stratFoot}>
            <button type="submit" className={v.briefTradePrimary} data-testid="strategy-save-btn">
              {creating ? t('v2.strategy.createBtn') : t('v2.strategy.saveVersionBtn', { next: nextVersionOf(current.version) })}
            </button>
            {!creating && (
              <>
                <button
                  type="button"
                  className={v.headActionBtn}
                  onClick={() => {
                    const copy = duplicate(current.id, `${labelOf(current)} 2`);
                    if (copy) setSelectedId(copy.id);
                  }}
                >
                  {t('v2.strategy.duplicate')}
                </button>
                {activeId === current.id && (
                  <button type="button" className={v.headActionBtn} onClick={() => setActive(null)}>
                    {t('v2.strategy.clearActive')}
                  </button>
                )}
                {!current.builtin && (
                  <button
                    type="button"
                    className={v.headActionBtn}
                    onClick={() => {
                      remove(current.id);
                      setSelectedId(strategies[0]?.id ?? DEFAULT_STRATEGIES[0]!.id);
                    }}
                  >
                    ×
                  </button>
                )}
              </>
            )}
          </div>

          {/* Compact Version History */}
          {!creating && current.history.length > 1 && (
            <details className={v.stratHistory}>
              <summary>{t('v2.strategy.historyTitle', { n: String(current.history.length) })}</summary>
              <ul>
                {[...current.history].reverse().map((h, i) => (
                  <li key={`${h.version}-${i}`}>
                    <b>{h.version}</b>
                    <span>{h.note}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </form>
        )}
      </div>
    </div>
  );
}
