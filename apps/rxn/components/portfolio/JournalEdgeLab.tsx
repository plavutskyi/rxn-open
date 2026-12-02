'use client';

import { useId, useMemo, useState } from 'react';
import { assetClassCuts, DEFAULT_WHATIF, heatmapMatrix, mfeMaeSummary, tagPairs, whatIfSimulate, type ProTrade, type ProWay, type WhatIfOptions } from '@/engine/journal-pro';
import { useFormat, useT } from '@/i18n/client';
import { ENTER_TAGS, EXIT_TAGS } from '@/lib/portfolio/journal-kept';
import { coinWord, usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import v from './journal-v2.module.css';
import { deviceOffset } from './journal-words';

type CoinCutLike = Readonly<{ key: string; count: number; wins: number; winShare: number; net: number; avg: number }>;

const DAY_MS = 86_400_000;
const MONDAY_UTC = Date.UTC(2026, 10, 23, 12);

/**
 * Interactive Edge Lab:
 * 1. Interactive "What If" Discipline & Risk Simulator with live dual curve;
 * 2. MFE vs MAE Scatter Plot (click any dot to open that trade's Studio);
 * 3. 7×24 Weekday × Local Hour Heatmap + Trading Session cards (Asia · London · NY · After);
 * 4. Market Treemap + Crypto vs HIP-3 24/7 Asset Class split (click coin to filter);
 * 5. Diverging Tag & Tag-Pair Matrix.
 */
export function JournalEdgeLab({
  trades,
  broke,
  ways,
  coinCuts,
  tagCuts,
  onOpenTrade,
  onFilterCoin,
  onFilterTag,
}: {
  trades: readonly ProTrade[];
  broke: ReadonlyMap<string, readonly string[]>;
  ways: Readonly<Record<string, ProWay | null | undefined>>;
  coinCuts: readonly CoinCutLike[];
  tagCuts: readonly CoinCutLike[];
  onOpenTrade: (id: string) => void;
  onFilterCoin: (coin: string) => void;
  onFilterTag: (tag: string) => void;
}) {
  const t = useT('traderJournal');
  const f = useFormat();
  const uid = useId().replace(/:/g, '');
  const [simOpts, setSimOpts] = useState<WhatIfOptions>(DEFAULT_WHATIF);
  const [hoverDot, setHoverDot] = useState<string | null>(null);

  const tagLabel = (tag: string) =>
    (ENTER_TAGS as readonly string[]).includes(tag)
      ? t(`card.enterTags.${tag}` as Parameters<typeof t>[0])
      : (EXIT_TAGS as readonly string[]).includes(tag)
        ? t(`card.exitTags.${tag}` as Parameters<typeof t>[0])
        : tag;

  const sim = useMemo(() => whatIfSimulate(trades, broke, deviceOffset, simOpts), [trades, broke, simOpts]);
  const hm = useMemo(() => heatmapMatrix(trades, deviceOffset), [trades]);
  const mm = useMemo(() => mfeMaeSummary(trades, ways), [trades, ways]);
  const pairs = useMemo(() => tagPairs(trades, 6), [trades]);
  const classes = useMemo(() => assetClassCuts(trades), [trades]);

  /* Dual curve SVG for What-If Simulator */
  const simSvg = useMemo(() => {
    const w = 520;
    const h = 165;
    const pts = sim.curve;
    if (!pts.length) return null;
    const all = [0, ...pts.flatMap((p) => [p.actual, p.sim])];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const span = hi - lo || 1;
    const y = (val: number) => 12 + ((hi - val) / span) * (h - 24);
    const x = (i: number) => 6 + (i / pts.length) * (w - 12);
    const actualD = ['M', x(0).toFixed(1), y(0).toFixed(1), ...pts.flatMap((p, i) => ['L', x(i + 1).toFixed(1), y(p.actual).toFixed(1)])].join(' ');
    const simD = ['M', x(0).toFixed(1), y(0).toFixed(1), ...pts.flatMap((p, i) => ['L', x(i + 1).toFixed(1), y(p.sim).toFixed(1)])].join(' ');
    const simArea = `${simD} L ${x(pts.length).toFixed(1)} ${y(0).toFixed(1)} L ${x(0).toFixed(1)} ${y(0).toFixed(1)} Z`;
    return { w, h, zeroY: y(0), actualD, simD, simArea };
  }, [sim.curve]);

  const maxMfe = Math.max(10, ...mm.points.map((p) => p.mfe));
  const maxMae = Math.max(10, ...mm.points.map((p) => p.mae));
  const activeDot = hoverDot ? (mm.points.find((p) => p.id === hoverDot) ?? null) : null;
  const maxTagAbs = Math.max(0.01, ...tagCuts.map((c) => Math.abs(c.net)));
  const totalCoinWeight = Math.max(1, coinCuts.reduce((a, c) => a + Math.max(1, Math.abs(c.net)), 0));
  const maxCoinAbs = Math.max(0.01, ...coinCuts.map((c) => Math.abs(c.net)));

  const toggle = (key: 'skipBroken' | 'skipAfterLoss' | 'skipAddedLoser' | 'skipWorstHour') => setSimOpts((o) => ({ ...o, [key]: !o[key] }));
  const capMax = Math.max(50, Math.round((sim.medianLoss ?? 40) * 3));

  return (
    <div className={v.edgeLab} data-testid="journal-edge-lab">
      {/* 1. Interactive What-If Simulator */}
      <section className={`${v.glass} ${v.whatIfCard}`} data-testid="journal-whatif">
        <div className={v.panelHead}>
          <p className={v.panelTitle}>
            <span>{t('v2.whatIf.title')}</span>
            <span className={v.help} tabIndex={0} aria-label={t('v2.whatIf.help')}>
              ?
              <span className={v.helpTip}>{t('v2.whatIf.help')}</span>
            </span>
          </p>
          <span className={v.deltaBadge} data-pnl="">
            {sim.deltaUsd >= 0 ? t('v2.whatIf.saved', { usd: usdWord(sim.deltaUsd, { sign: true }) }) : usdWord(sim.deltaUsd, { sign: true })}
          </span>
        </div>

        <div className={v.whatIfGrid}>
          <div className={v.whatIfControls}>
            <button type="button" className={v.simToggle} aria-pressed={simOpts.skipBroken} onClick={() => toggle('skipBroken')}>
              <span>{t('v2.whatIf.skipBroken')}</span>
              <b>{simOpts.skipBroken ? 'ON' : 'OFF'}</b>
            </button>
            <button type="button" className={v.simToggle} aria-pressed={simOpts.skipAfterLoss} onClick={() => toggle('skipAfterLoss')}>
              <span>{t('v2.whatIf.skipAfterLoss')}</span>
              <b>{simOpts.skipAfterLoss ? 'ON' : 'OFF'}</b>
            </button>
            <button type="button" className={v.simToggle} aria-pressed={simOpts.skipAddedLoser} onClick={() => toggle('skipAddedLoser')}>
              <span>{t('v2.whatIf.skipAddedLoser')}</span>
              <b>{simOpts.skipAddedLoser ? 'ON' : 'OFF'}</b>
            </button>
            {sim.worstHour !== null && (
              <button type="button" className={v.simToggle} aria-pressed={simOpts.skipWorstHour} onClick={() => toggle('skipWorstHour')}>
                <span>{t('v2.whatIf.skipWorstHour', { hour: `${String(sim.worstHour).padStart(2, '0')}:00` })}</span>
                <b>{simOpts.skipWorstHour ? 'ON' : 'OFF'}</b>
              </button>
            )}
            <div className={v.simSliderRow}>
              <span>{t('v2.whatIf.capLoss')}</span>
              <input
                type="range"
                min={0}
                max={capMax}
                step={5}
                value={simOpts.capLossUsd ?? 0}
                aria-label={t('v2.whatIf.capLoss')}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSimOpts((o) => ({ ...o, capLossUsd: val > 0 ? val : null }));
                }}
              />
              <b>{simOpts.capLossUsd ? `−$${simOpts.capLossUsd}` : t('figures.none')}</b>
            </div>
          </div>

          <div>
            <div className={v.whatIfFigures}>
              <div>
                <span className={s.dim} style={{ fontSize: 11, display: 'block' }}>
                  {t('v2.whatIf.sim')}
                </span>
                <span className={`${v.simBig} ${sim.simNet >= 0 ? s.up : s.down}`} data-pnl="">
                  {usdWord(sim.simNet, { sign: true })}
                </span>
              </div>
              <div>
                <span className={s.dim} style={{ fontSize: 11, display: 'block' }}>
                  {t('v2.whatIf.actual')}
                </span>
                <span style={{ fontSize: 18, fontWeight: 700 }} className={sim.actualNet >= 0 ? s.up : s.down} data-pnl="">
                  {usdWord(sim.actualNet, { sign: true })}
                </span>
              </div>
              <span className={s.dim} style={{ fontSize: 12, marginLeft: 'auto' }}>
                {t('v2.whatIf.dropped', { dropped: sim.droppedCount, capped: sim.cappedCount })}
              </span>
            </div>
            {simSvg && (
              <svg viewBox={`0 0 ${simSvg.w} ${simSvg.h}`} style={{ width: '100%', height: 165, display: 'block' }} role="img" aria-label={t('v2.whatIf.title')}>
                <defs>
                  <linearGradient id={`sim-grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c9a2ff" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#c9a2ff" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                <line x1={6} x2={simSvg.w - 6} y1={simSvg.zeroY} y2={simSvg.zeroY} stroke="rgba(238,241,255,0.18)" strokeDasharray="4 4" />
                <path d={simSvg.simArea} fill={`url(#sim-grad-${uid})`} />
                <path d={simSvg.actualD} fill="none" stroke="rgba(238,241,255,0.42)" strokeWidth={1.6} strokeDasharray="3 3" />
                <path d={simSvg.simD} fill="none" stroke="#c9a2ff" strokeWidth={2.4} strokeLinejoin="round" />
              </svg>
            )}
          </div>
        </div>
      </section>

      {/* 2. MFE/MAE Scatter + 7x24 Heatmap */}
      <div className={v.labGrid2}>
        {/* MFE vs MAE Scatter */}
        <section className={`${v.glass} ${v.panel}`} data-testid="journal-mfe-scatter">
          <div className={v.panelHead}>
            <p className={v.panelTitle}>
              <span>{t('v2.scatter.title')}</span>
              <span className={v.help} tabIndex={0} aria-label={t('v2.scatter.help')}>
                ?
                <span className={v.helpTip}>{t('v2.scatter.help')}</span>
              </span>
            </p>
            {mm.avgEfficiency !== null && (
              <span className={v.deltaBadge}>{t('v2.scatter.eff', { pct: `${Math.round(mm.avgEfficiency * 100)}%` })}</span>
            )}
          </div>

          {mm.points.length > 0 ? (
            <>
              <div className={v.scatterBox}>
                <svg className={v.scatterSvg} viewBox="0 0 420 220" role="img" aria-label={t('v2.scatter.title')}>
                  {/* Axes & 1:1 diagonal */}
                  <line x1={38} x2={406} y1={194} y2={194} stroke="rgba(238,241,255,0.16)" />
                  <line x1={38} x2={38} y1={22} y2={194} stroke="rgba(238,241,255,0.16)" />
                  <line x1={38} x2={406} y1={194} y2={22} stroke="rgba(201,162,255,0.2)" strokeDasharray="4 4" />
                  <text x={406} y={211} textAnchor="end" fill="rgba(238,241,255,0.44)" fontSize={10}>
                    MAE ({usdWord(maxMae, { compact: true })}) →
                  </text>
                  <text x={38} y={12} fill="rgba(238,241,255,0.44)" fontSize={10}>
                    ↑ MFE ({usdWord(maxMfe, { compact: true })})
                  </text>
                  {mm.points.map((pt) => {
                    const cx = 42 + (pt.mae / maxMae) * 356;
                    const cy = 190 - (pt.mfe / maxMfe) * 160;
                    const win = pt.net >= 0;
                    const isHover = hoverDot === pt.id;
                    return (
                      <circle
                        key={pt.id}
                        cx={cx}
                        cy={cy}
                        r={isHover ? 7 : 5}
                        fill={win ? '#14f195' : '#ff4b3a'}
                        fillOpacity={isHover ? 1 : 0.72}
                        stroke={isHover ? '#eef1ff' : 'rgba(6,5,12,0.8)'}
                        strokeWidth={isHover ? 1.8 : 1}
                        className={v.scatterDot}
                        onPointerEnter={() => setHoverDot(pt.id)}
                        onPointerLeave={() => setHoverDot(null)}
                        onClick={() => onOpenTrade(pt.id)}
                      />
                    );
                  })}
                </svg>
                {activeDot && (
                  <div className={v.eqTip} style={{ right: 8, top: 8 }}>
                    <div className={v.eqTipHead}>
                      <b>{coinWord(activeDot.coin)}</b>
                      <span className={activeDot.net >= 0 ? s.up : s.down} data-pnl="">
                        {usdWord(activeDot.net, { sign: true })}
                      </span>
                    </div>
                    <div className={v.eqTipRow}>
                      <span className={s.dim}>MFE / MAE</span>
                      <span data-pnl="">
                        <span className={s.up}>+{usdWord(activeDot.mfe)}</span> / <span className={s.down}>−{usdWord(activeDot.mae)}</span>
                      </span>
                    </div>
                  </div>
                )}
              </div>
              <div className={v.eqFoot}>
                <span data-pnl="">
                  MFE <b className={s.up}>+{usdWord(mm.avgMfe ?? 0)}</b> · MAE <b className={s.down}>−{usdWord(mm.avgMae ?? 0)}</b>
                </span>
                <span>{t('v2.scatter.clickHint')}</span>
              </div>
            </>
          ) : (
            <p className={s.dim} style={{ margin: '18px 0', fontSize: 13 }}>
              {t('v2.scatter.empty')}
            </p>
          )}
        </section>

        {/* 7x24 Weekday x Hour Heatmap + Sessions */}
        <section className={`${v.glass} ${v.panel}`} data-testid="journal-heatmap">
          <div className={v.panelHead}>
            <p className={v.panelTitle}>
              <span>{t('v2.heatmap.title')}</span>
              <span className={v.help} tabIndex={0} aria-label={t('v2.heatmap.help')}>
                ?
                <span className={v.helpTip}>{t('v2.heatmap.help')}</span>
              </span>
            </p>
          </div>

          <div className={v.hmWrap}>
            {Array.from({ length: 7 }, (_, di) => {
              const wd = di + 1;
              const lbl = f.date(MONDAY_UTC + di * DAY_MS, { weekday: 'short', timeZone: 'UTC' });
              const rowCells = hm.cells.slice(di * 24, (di + 1) * 24);
              return (
                <div key={wd} style={{ display: 'contents' }}>
                  <span className={v.hmDayLbl}>{lbl}</span>
                  <div className={v.hmRow}>
                    {rowCells.map((c) => {
                      const ratio = c.count > 0 ? Math.min(1, Math.max(0.22, Math.abs(c.net) / hm.maxAbsNet)) : 0;
                      const bg = c.count === 0 ? 'rgba(238,241,255,0.035)' : c.net >= 0 ? `rgba(20, 241, 149, ${(0.12 + ratio * 0.65).toFixed(2)})` : `rgba(255, 75, 58, ${(0.12 + ratio * 0.65).toFixed(2)})`;
                      const tip = c.count > 0 ? `${lbl} ${String(c.hour).padStart(2, '0')}:00 · ${c.count} · ${usdWord(c.net, { sign: true })}` : `${lbl} ${String(c.hour).padStart(2, '0')}:00`;
                      return <span key={c.hour} className={v.hmCell} style={{ background: bg }} title={tip} />;
                    })}
                  </div>
                </div>
              );
            })}
            <span />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-faint)', marginTop: 2 }}>
              <span>00</span>
              <span>06</span>
              <span>12</span>
              <span>18</span>
              <span>23</span>
            </div>
          </div>

          <div className={v.sessionStrip}>
            {hm.sessions.map((sc) => (
              <div key={sc.key} className={v.sessionTile}>
                <small>{t(`v2.sessions.${sc.key}` as Parameters<typeof t>[0])}</small>
                <b className={sc.count ? (sc.net >= 0 ? s.up : s.down) : s.dim} data-pnl={sc.count ? '' : undefined}>
                  {sc.count ? usdWord(sc.net, { sign: true, compact: true }) : '—'}
                </b>
                <small>{sc.count ? `${sc.count} · ${Math.round(sc.winShare * 100)}%` : '0'}</small>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 3. Market Treemap + Asset Classes & Diverging Tag Matrix */}
      <div className={v.labGrid2}>
        {/* Market Treemap + Asset Classes */}
        <section className={`${v.glass} ${v.panel}`}>
          <div className={v.panelHead}>
            <p className={v.panelTitle}>{t('v2.markets.title')}</p>
            <div className={v.toggleRow}>
              {classes.map((cl) => (
                <span key={cl.key} className={v.layerChip} aria-pressed="true" data-pnl="">
                  {t(`v2.classes.${cl.key}` as Parameters<typeof t>[0])}: <b className={cl.net >= 0 ? s.up : s.down}>{usdWord(cl.net, { sign: true, compact: true })}</b>
                </span>
              ))}
            </div>
          </div>
          <div className={v.treemap}>
            {coinCuts.slice(0, 10).map((c) => {
              const weight = Math.max(0.12, Math.abs(c.net) / totalCoinWeight);
              const intensity = Math.min(1, Math.max(0.2, Math.abs(c.net) / maxCoinAbs));
              const up = c.net >= 0;
              const bg = up ? `rgba(20, 241, 149, ${(0.08 + intensity * 0.22).toFixed(2)})` : `rgba(255, 75, 58, ${(0.08 + intensity * 0.24).toFixed(2)})`;
              const border = up ? 'rgba(20, 241, 149, 0.3)' : 'rgba(255, 75, 58, 0.3)';
              return (
                <button
                  key={c.key}
                  type="button"
                  className={v.treeTile}
                  style={{ flex: `${Math.round(weight * 100)} 1 ${Math.max(104, Math.round(weight * 320))}px`, background: bg, boxShadow: `inset 0 0 0 1px ${border}` }}
                  onClick={() => onFilterCoin(c.key)}
                >
                  <b>{coinWord(c.key)}</b>
                  <span className={up ? s.up : s.down} data-pnl="">
                    {usdWord(c.net, { sign: true })}
                  </span>
                  <small>
                    {c.count} · {Math.round(c.winShare * 100)}%
                  </small>
                </button>
              );
            })}
          </div>
        </section>

        {/* Diverging Tag & Tag-Pair Matrix */}
        <section className={`${v.glass} ${v.panel}`}>
          <div className={v.panelHead}>
            <p className={v.panelTitle}>{t('v2.tagsMatrix.title')}</p>
          </div>
          {tagCuts.length > 0 ? (
            <div className={v.divList}>
              {tagCuts.slice(0, 7).map((c) => {
                const wPct = Math.max(6, Math.round((Math.abs(c.net) / maxTagAbs) * 100));
                const up = c.net >= 0;
                return (
                  <button
                    key={c.key}
                    type="button"
                    className={v.divRow}
                    style={{ border: 0, background: 'transparent', padding: '2px 0', color: 'inherit', textAlign: 'left' }}
                    onClick={() => onFilterTag(c.key)}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tagLabel(c.key)} <small className={s.dim}>({c.count})</small>
                    </span>
                    <span className={v.divTrack}>
                      <span className={v.divNeg}>{!up && <i style={{ width: `${wPct}%`, background: 'var(--short)' }} />}</span>
                      <span className={v.divPos}>{up && <i style={{ width: `${wPct}%`, background: 'var(--long)' }} />}</span>
                    </span>
                    <b className={up ? s.up : s.down} data-pnl="">
                      {usdWord(c.net, { sign: true })}
                    </b>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className={s.dim} style={{ fontSize: 12.5 }}>
              {t('v2.tagsMatrix.empty')}
            </p>
          )}

          {pairs.length > 0 && (
            <div style={{ marginTop: 14, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
              <p className={v.panelTitle} style={{ fontSize: 11.5, color: 'var(--text-dim)', marginBottom: 8 }}>
                {t('v2.tagsMatrix.pairs')}
              </p>
              <div className={v.toggleRow}>
                {pairs.map((p) => (
                  <span key={`${p.a}:${p.b}`} className={v.layerChip} aria-pressed="true">
                    {tagLabel(p.a)} + {tagLabel(p.b)} ·{' '}
                    <b className={p.net >= 0 ? s.up : s.down} data-pnl="">
                      {usdWord(p.net, { sign: true, compact: true })}
                    </b>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
