'use client';

import { useCallback, useId, useMemo, useRef, useState } from 'react';
import type { DualCurves, EquityPoint } from '@/engine/journal-pro';
import { useFormat, useT } from '@/i18n/client';
import type { JournalUnit } from '@/lib/portfolio/journal-extra';
import { coinWord, usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import v from './journal-v2.module.css';
import { localDate } from './journal-words';

/**
 * Interactive Dual-Curve Equity Canvas:
 * - Smooth area-gradient net equity curve (USD or R-multiples);
 * - Toggleable "Without rule breaks" dashed violet curve (visually proves discipline impact);
 * - Toggleable "Before costs (Gross)" dotted curve (reveals fee drag);
 * - Toggleable underwater drawdown shade;
 * - Live pointer crosshair + frosted-glass hover tooltip + click to open that exact trade.
 */
export function JournalEquity({
  curves,
  unit,
  feesLine,
  onSelectTrade,
  showDisciplinedDefault = true,
}: {
  curves: DualCurves;
  unit: JournalUnit;
  feesLine: string;
  onSelectTrade?: (id: string) => void;
  showDisciplinedDefault?: boolean;
}) {
  const t = useT('traderJournal');
  const f = useFormat();
  const uid = useId().replace(/:/g, '');
  const [showDisc, setShowDisc] = useState(showDisciplinedDefault);
  const [showGross, setShowGross] = useState(false);
  const [showDd, setShowDd] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [boxSize, setBoxSize] = useState({ w: 560, h: 240 });
  const obs = useRef<ResizeObserver | null>(null);

  const stageRef = useCallback((el: HTMLDivElement | null) => {
    obs.current?.disconnect();
    obs.current = null;
    if (!el) return;
    const read = () =>
      setBoxSize((was) => {
        const w = Math.max(240, Math.round(el.clientWidth));
        const h = Math.max(220, Math.round(el.clientHeight));
        return was.w === w && was.h === h ? was : { w, h };
      });
    read();
    if (typeof ResizeObserver === 'undefined') return;
    obs.current = new ResizeObserver(read);
    obs.current.observe(el);
  }, []);

  const pts = curves.points;
  const useR = unit === 'r' && curves.rCount > 0;
  const valOf = (p: EquityPoint) => (useR ? p.rCum : p.net);
  const fmtVal = (n: number, compact = false) => (useR ? `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}R` : usdWord(n, { sign: true, compact }));

  const geom = useMemo(() => {
    const { w, h } = boxSize;
    const padL = 8;
    const padR = 64;
    const padT = 14;
    const padB = 26;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(80, h - padT - padB);
    const series: number[] = [0];
    for (const p of pts) {
      series.push(valOf(p));
      if (!useR && showDisc) series.push(p.disciplined);
      if (!useR && showGross) series.push(p.gross);
      if (!useR && showDd) series.push(p.drawdown);
    }
    const lo = Math.min(...series);
    const hi = Math.max(...series);
    const span = hi - lo || 1;
    const yLo = lo - span * 0.1;
    const yHi = hi + span * 0.12;
    const x = (i: number) => padL + (i / Math.max(1, pts.length)) * plotW;
    const y = (val: number) => padT + ((yHi - val) / (yHi - yLo)) * plotH;
    const pathOf = (get: (p: EquityPoint) => number) => ['M', x(0).toFixed(1), y(0).toFixed(1), ...pts.flatMap((p, i) => ['L', x(i + 1).toFixed(1), y(get(p)).toFixed(1)])].join(' ');
    const netPath = pathOf(valOf);
    const zeroY = y(0);
    const areaPath = pts.length ? `${netPath} L ${x(pts.length).toFixed(1)} ${zeroY.toFixed(1)} L ${x(0).toFixed(1)} ${zeroY.toFixed(1)} Z` : '';
    const discPath = !useR && showDisc ? pathOf((p) => p.disciplined) : '';
    const grossPath = !useR && showGross ? pathOf((p) => p.gross) : '';
    const ddPath = !useR && showDd && pts.length ? `${pathOf((p) => p.drawdown)} L ${x(pts.length).toFixed(1)} ${zeroY.toFixed(1)} L ${x(0).toFixed(1)} ${zeroY.toFixed(1)} Z` : '';
    const gridVals = [yHi - (yHi - yLo) * 0.14, 0, yLo + (yHi - yLo) * 0.14].filter((val, idx, arr) => idx === 1 || Math.abs(val) > span * 0.15 || arr.length === 1);
    const tickCount = Math.min(5, pts.length);
    const dateTicks = tickCount > 0 ? Array.from({ length: tickCount }, (_, k) => {
      const idx = tickCount === 1 ? 0 : Math.round((k / (tickCount - 1)) * (pts.length - 1));
      return { x: x(idx + 1), at: pts[idx]!.at };
    }) : [];
    return { w, h, padL, padR, padT, padB, plotW, plotH, x, y, zeroY, netPath, areaPath, discPath, grossPath, ddPath, gridVals, dateTicks };
  }, [boxSize, pts, useR, showDisc, showGross, showDd]);

  const finalVal = useR ? curves.rTotal : curves.net;
  const isUp = finalVal >= 0;
  const hovered = hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx]! : null;
  const hoverX = hoverIdx !== null ? geom.x(hoverIdx + 1) : 0;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pts.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - geom.padL;
    const ratio = Math.max(0, Math.min(1, px / geom.plotW));
    const idx = Math.max(0, Math.min(pts.length - 1, Math.round(ratio * pts.length) - 1));
    setHoverIdx(idx);
  };

  return (
    <div className={`${v.glass} ${v.panel}`} data-testid="journal-equity">
      <div className={v.panelHead}>
        <p className={v.panelTitle}>
          <span>{t('curve')}</span>
          <span className={v.help} tabIndex={0} aria-label={t('v2.help.equity')}>
            ?
            <span className={v.helpTip}>{t('v2.help.equity')}</span>
          </span>
        </p>
        {!useR && (
          <div className={v.toggleRow}>
            {curves.disciplineDelta > 0.01 && (
              <button type="button" className={v.layerChip} aria-pressed={showDisc} onClick={() => setShowDisc((x) => !x)} data-testid="journal-toggle-disciplined">
                <i className={v.swatch} style={{ background: '#c9a2ff' }} />
                {t('v2.layers.disciplined')}
              </button>
            )}
            <button type="button" className={v.layerChip} aria-pressed={showGross} onClick={() => setShowGross((x) => !x)}>
              <i className={v.swatch} style={{ background: '#ffb23f' }} />
              {t('v2.layers.gross')}
            </button>
            <button type="button" className={v.layerChip} aria-pressed={showDd} onClick={() => setShowDd((x) => !x)}>
              <i className={v.swatch} style={{ background: '#ff4b3a' }} />
              {t('v2.layers.drawdown')}
            </button>
          </div>
        )}
      </div>

      <div className={v.equityStage} ref={stageRef}>
        <svg
          className={v.equitySvg}
          viewBox={`0 0 ${geom.w} ${geom.h}`}
          role="img"
          aria-label={t('curve')}
          onPointerMove={onMove}
          onPointerLeave={() => setHoverIdx(null)}
          onClick={() => hovered && onSelectTrade?.(hovered.id)}
        >
          <defs>
            <linearGradient id={`eq-up-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14f195" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#14f195" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={`eq-dn-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff4b3a" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#ff4b3a" stopOpacity="0.26" />
            </linearGradient>
            <clipPath id={`clip-up-${uid}`}>
              <rect x={0} y={0} width={geom.w} height={Math.max(0, geom.zeroY)} />
            </clipPath>
            <clipPath id={`clip-dn-${uid}`}>
              <rect x={0} y={Math.max(0, geom.zeroY)} width={geom.w} height={Math.max(0, geom.h - geom.zeroY)} />
            </clipPath>
          </defs>

          {/* Gridlines */}
          {geom.gridVals.map((gv, i) => {
            const yy = geom.y(gv);
            return (
              <g key={i}>
                <line
                  x1={geom.padL}
                  x2={geom.w - geom.padR}
                  y1={yy}
                  y2={yy}
                  stroke={gv === 0 ? 'rgba(238,241,255,0.22)' : 'rgba(238,241,255,0.06)'}
                  strokeDasharray={gv === 0 ? '4 4' : undefined}
                  strokeWidth={1}
                />
                <text x={geom.w - geom.padR + 6} y={yy + 3.5} fill="rgba(238,241,255,0.42)" fontSize={10.5}>
                  {gv === 0 ? (useR ? '0R' : '$0') : fmtVal(gv, true)}
                </text>
              </g>
            );
          })}

          {/* Underwater Drawdown shade */}
          {geom.ddPath && <path d={geom.ddPath} fill="rgba(255,75,58,0.16)" />}

          {/* Split-zero Area Gradient */}
          {geom.areaPath && (
            <>
              <path d={geom.areaPath} fill={`url(#eq-up-${uid})`} clipPath={`url(#clip-up-${uid})`} />
              <path d={geom.areaPath} fill={`url(#eq-dn-${uid})`} clipPath={`url(#clip-dn-${uid})`} />
            </>
          )}

          {/* Gross before costs */}
          {geom.grossPath && <path d={geom.grossPath} fill="none" stroke="rgba(255,178,63,0.68)" strokeWidth={1.4} strokeDasharray="3 3" />}

          {/* Disciplined curve (without rule breaks) */}
          {geom.discPath && <path d={geom.discPath} fill="none" stroke="#c9a2ff" strokeWidth={1.8} strokeDasharray="5 4" />}

          {/* Main Net Curve */}
          {pts.length > 0 && <path d={geom.netPath} fill="none" stroke={isUp ? '#14f195' : '#ff4b3a'} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />}

          {/* Final point glowing dot */}
          {pts.length > 0 && (
            <g>
              <circle cx={geom.x(pts.length)} cy={geom.y(finalVal)} r={6} fill={isUp ? 'rgba(20,241,149,0.22)' : 'rgba(255,75,58,0.22)'} />
              <circle cx={geom.x(pts.length)} cy={geom.y(finalVal)} r={3.2} fill={isUp ? '#14f195' : '#ff4b3a'} />
            </g>
          )}

          {/* Date Axis Ticks */}
          {geom.dateTicks.map((tk, i) => (
            <text key={i} x={tk.x} y={geom.h - 6} textAnchor="middle" fill="rgba(238,241,255,0.38)" fontSize={10}>
              {localDate(f, tk.at, { month: 'short', day: 'numeric' })}
            </text>
          ))}

          {/* Interactive Crosshair */}
          {hovered && (
            <g>
              <line x1={hoverX} x2={hoverX} y1={geom.padT} y2={geom.h - geom.padB} stroke="rgba(201,162,255,0.45)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={hoverX} cy={geom.y(valOf(hovered))} r={4.5} fill={valOf(hovered) >= 0 ? '#14f195' : '#ff4b3a'} stroke="#06050c" strokeWidth={1.5} />
              {!useR && showDisc && <circle cx={hoverX} cy={geom.y(hovered.disciplined)} r={3.5} fill="#c9a2ff" stroke="#06050c" strokeWidth={1.2} />}
            </g>
          )}
        </svg>

        {hovered && (
          <div className={v.eqTip} style={{ left: hoverX > geom.w * 0.56 ? Math.max(8, hoverX - 196) : Math.min(geom.w - 190, hoverX + 14) }}>
            <div className={v.eqTipHead}>
              <b>{coinWord(hovered.coin)}</b>
              <span>{localDate(f, hovered.at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <div className={v.eqTipRow}>
              <span className={s.dim}>{t('v2.layers.net')}</span>
              <b className={valOf(hovered) >= 0 ? s.up : s.down} data-pnl={useR ? undefined : ''}>
                {fmtVal(valOf(hovered))}
              </b>
            </div>
            <div className={v.eqTipRow}>
              <span className={s.dim}>{t('cols.trade')}</span>
              <span className={hovered.tradeNet >= 0 ? s.up : s.down} data-pnl={useR ? undefined : ''}>
                {useR && hovered.tradeR !== null ? `${hovered.tradeR > 0 ? '+' : ''}${hovered.tradeR}R` : usdWord(hovered.tradeNet, { sign: true })}
              </span>
            </div>
            {!useR && showDisc && (
              <div className={v.eqTipRow}>
                <span style={{ color: '#c9a2ff' }}>{t('v2.layers.disciplined')}</span>
                <b style={{ color: '#c9a2ff' }} data-pnl="">
                  {usdWord(hovered.disciplined, { sign: true })}
                </b>
              </div>
            )}
          </div>
        )}
      </div>

      <div className={v.eqFoot}>
        <span>{feesLine}</span>
        {!useR && curves.disciplineDelta > 0.01 && (
          <span className={v.deltaBadge} data-pnl="">
            {t('v2.disciplineGap', { usd: usdWord(curves.disciplineDelta, { sign: true }) })}
          </span>
        )}
      </div>
    </div>
  );
}
