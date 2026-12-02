'use client';

import { useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { pointAt, shapeOf, tickWord } from '@/lib/portfolio/chart';
import { timeWord, usdWord, type Series } from '@/lib/portfolio/view';
import p from './portfolio.module.css';

const BOX = { width: 640, height: 220, top: 10, bottom: 10, left: 0, right: 0 } as const;
const VIOLET = '#c9a2ff';
const MINT = '#14f195';
const FLARE = '#ff4b3a';
/** Half the band around zero drawn neither mint nor flare: a line flat at $0 is neither a gain nor a loss. */
const EVEN = 1.2;

/**
 * The account over a period: a scale of round figures with its grid, the line as steps between
 * Hyperliquid's own points (nothing known between two of them is drawn as a slope), value in the violet of RXN's glass,
 * PnL in mint above zero and flare below — the two parts of one line, the same weight: a losing stretch is seen as a
 * winning one is. A pointer, or a finger dragged or tapped, reads any point: its value and when. SVG drawn at the card's
 * width; the scale's words in the page beside it, never stretched.
 */
export function Chart({ series, kind, label }: { series: Series; kind: 'value' | 'pnl'; label: string }) {
  const id = useId().replace(/:/g, '');
  const box = useRef<SVGSVGElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const shape = useMemo(() => shapeOf(series, kind, BOX), [series, kind]);

  if (!shape) return <div className={p.chartEmpty} aria-hidden="true" />;

  const pnl = kind === 'pnl';
  const ticks = shape.ticks.map((t) => t.value);
  const read = (event: PointerEvent<SVGSVGElement>) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    setAt(pointAt(shape, ((event.clientX - rect.left) / rect.width) * BOX.width));
  };
  const point = at === null ? null : shape.points[at];
  const value = at === null ? null : series[at];
  const toneOf = (v: number) => (!pnl ? VIOLET : v < 0 ? FLARE : MINT);
  const left = point ? (point[0] / BOX.width) * 100 : 0;
  /* Near an edge the readout leans inward: it never leaves the card. */
  const lean = left < 14 ? '0%' : left > 86 ? '-100%' : '-50%';
  /* High in the plot the readout goes under the point, never over the switches above the chart. */
  const under = point ? point[1] / BOX.height < 0.42 : false;
  const zero = shape.zero === null ? null : Math.min(BOX.height, Math.max(0, shape.zero));

  return (
    <div className={p.chart}>
      <div className={p.plot}>
        <svg
          ref={box}
          viewBox={`0 0 ${BOX.width} ${BOX.height}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={label}
          onPointerDown={read}
          onPointerMove={read}
          onPointerLeave={(event) => event.pointerType === 'mouse' && setAt(null)}
          data-testid="portfolio-chart"
        >
          <defs>
            {pnl && zero !== null ? (
              <>
                <clipPath id={`up-${id}`}>
                  <rect x="0" y="-4" width={BOX.width} height={Math.max(0, zero + 4 - EVEN)} />
                </clipPath>
                <clipPath id={`down-${id}`}>
                  <rect x="0" y={zero + EVEN} width={BOX.width} height={Math.max(0, BOX.height - zero - EVEN + 4)} />
                </clipPath>
                <linearGradient id={`fu-${id}`} x1="0" y1="0" x2="0" y2={zero} gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor={MINT} stopOpacity="0.3" />
                  <stop offset="100%" stopColor={MINT} stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id={`fd-${id}`} x1="0" y1={zero} x2="0" y2={BOX.height} gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor={FLARE} stopOpacity="0.02" />
                  <stop offset="100%" stopColor={FLARE} stopOpacity="0.3" />
                </linearGradient>
              </>
            ) : (
              <linearGradient id={`fv-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#9945ff" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#9945ff" stopOpacity="0" />
              </linearGradient>
            )}
          </defs>
          {/* The grid: a quiet line at each round figure of the scale; zero a little firmer on a PnL chart. */}
          {shape.ticks.map((t) => (
            <line key={t.value} x1="0" x2={BOX.width} y1={t.y} y2={t.y} stroke={pnl && t.value === 0 ? 'rgba(238,241,255,0.22)' : 'rgba(238,241,255,0.07)'} vectorEffect="non-scaling-stroke" />
          ))}
          {pnl && zero !== null ? (
            <>
              {/* At zero exactly — neither gain nor loss — the line is the grid's quiet grey. */}
              <path d={shape.line} fill="none" stroke="rgba(238,241,255,0.45)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <path d={shape.area} fill={`url(#fu-${id})`} clipPath={`url(#up-${id})`} />
              <path d={shape.area} fill={`url(#fd-${id})`} clipPath={`url(#down-${id})`} />
              <path d={shape.line} fill="none" stroke={MINT} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#up-${id})`} />
              <path d={shape.line} fill="none" stroke={FLARE} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#down-${id})`} />
            </>
          ) : (
            <>
              <path d={shape.area} fill={`url(#fv-${id})`} />
              <path d={shape.line} fill="none" stroke={VIOLET} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
          {point && <line x1={point[0]} x2={point[0]} y1="0" y2={BOX.height} stroke="rgba(238,241,255,0.28)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
        </svg>
        {point && value && (
          <>
            <span className={p.dot} style={{ left: `${left}%`, top: `${(point[1] / BOX.height) * 100}%`, background: toneOf(value[1]) }} aria-hidden="true" />
            <div className={p.tip} style={{ left: `${left}%`, top: `${(point[1] / BOX.height) * 100}%`, transform: under ? `translate(${lean}, 14px)` : `translate(${lean}, calc(-100% - 14px))` }} data-testid="portfolio-chart-tip">
              <b style={{ color: pnl ? toneOf(value[1]) : undefined }}>{usdWord(value[1], { sign: pnl })}</b>
              <span>{timeWord(value[0])}</span>
            </div>
          </>
        )}
      </div>
      {/* The scale's figures, beside the plot: each at its grid line. */}
      <div className={p.axis} aria-hidden="true">
        <span className={p.sizer}>
          {shape.ticks.map((t) => (
            <i key={t.value}>{tickWord(t.value, ticks, pnl)}</i>
          ))}
        </span>
        {shape.ticks.map((t) => (
          <span key={t.value} style={{ top: `${(t.y / BOX.height) * 100}%` }}>
            {tickWord(t.value, ticks, pnl)}
          </span>
        ))}
      </div>
      <div className={p.scale} aria-hidden="true">
        <span>{timeWord(shape.from)}</span>
        <span>{timeWord(shape.to)}</span>
      </div>
    </div>
  );
}
