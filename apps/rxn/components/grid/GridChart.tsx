'use client';

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useFormat, useT } from '@/i18n/client';
import type { Bar } from '@/engine/backtest';
import s from './new-grid.module.css';

type Props = Readonly<{
  /** The candles shown, oldest first. */
  bars: readonly Bar[];
  /** The grid's lines, lowest first; its two ends are the range. */
  prices: readonly number[];
  price: number | null;
  /** Where its position is liquidated as the price runs through the range against it; null — never. */
  liquidation: number | null;
  /** The period the candles cover, said in the corner. */
  period: string;
}>;

/** The axis on the right and the room over and under the candles. */
const AXIS = 76;
const PAD_Y = 22;
/** Two tags on the axis keep this far apart. */
const TAG_GAP = 20;
/** A liquidation further past the candles and the grid than this share of their span is said on the chart's edge, not drawn to scale. */
const LIQ_REACH = 0.25;

/** The chart's own size in pixels — the box it fills — so its figures and words stay at their size on a phone and a desk alike. */
function useBox(): [RefObject<HTMLDivElement | null>, number, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = () => {
      setWidth(Math.round(el.clientWidth));
      setHeight(Math.round(el.clientHeight));
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width, height];
}

/** Round axis values: about five, on a step of 1, 2, 2.5 or 5 of a power of ten. */
function ticksOf(bottom: number, top: number, count = 5): number[] {
  const raw = (top - bottom) / count;
  if (!(raw > 0)) return [];
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(bottom / step) * step; v <= top; v += step) out.push(v);
  return out;
}

/** Tags on the axis pushed apart so none hides another, the price's kept where it is. */
function spread<T extends { y: number; fixed?: boolean }>(tags: T[], min: number, max: number): T[] {
  const sorted = [...tags].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i += 1) {
    const a = sorted[i - 1]!;
    const b = sorted[i]!;
    if (b.y - a.y >= TAG_GAP) continue;
    if (b.fixed && !a.fixed) a.y = b.y - TAG_GAP;
    else b.y = a.y + TAG_GAP;
  }
  for (const t of sorted) t.y = Math.max(min, Math.min(max, t.y));
  return sorted;
}

/**
 * The grid on the price: the period's candles and every line the grid would rest on — buy orders under the
 * price in green, sell orders over it in red, thin — its two ends bright with their prices on the axis, the price now,
 * and where its position is liquidated as a dashed line with its distance from the price («Liq ≈ … (−x %)»). Lines move
 * to their new places as the fields change. A picture of what the screen counts, never a figure of its own.
 */
export function GridChart({ bars, prices, price, liquidation, period }: Props) {
  const t = useT('grid');
  const f = useFormat();
  const [box, W, H] = useBox();
  const px = (v: number) => f.number(v, { maximumFractionDigits: v >= 10_000 ? 0 : v >= 1_000 ? 1 : v >= 1 ? 4 : 6 });
  const pct = (v: number) => `${v > 0 ? '+' : '−'}${f.percent(Math.abs(v), { maximumFractionDigits: 1, minimumFractionDigits: 1 })}`;
  const ready = W > 0 && H > 0 && (bars.length > 0 || prices.length > 0);
  if (!ready)
    return (
      <div ref={box} className={s.chartBox}>
        <div className={s.chartWait} aria-hidden="true">
          <svg viewBox="0 0 600 300" preserveAspectRatio="none" className={s.chartWaitSvg}>
            <line x1="0" y1="60" x2="600" y2="60" stroke="rgba(153,69,255,0.12)" strokeDasharray="4 4" />
            <line x1="0" y1="120" x2="600" y2="120" stroke="rgba(255,255,255,0.06)" />
            <line x1="0" y1="180" x2="600" y2="180" stroke="rgba(255,255,255,0.06)" />
            <line x1="0" y1="240" x2="600" y2="240" stroke="rgba(153,69,255,0.12)" strokeDasharray="4 4" />
            <path d="M20 190 Q120 140 200 165 T380 130 T560 155" fill="none" stroke="rgba(153,69,255,0.28)" strokeWidth="2" />
          </svg>
          <span className={s.chartWaitLbl}>{t('new.testing')}</span>
        </div>
      </div>
    );

  const seen = [...bars.flatMap((b) => [b.h, b.l]), ...prices, ...(price ? [price] : [])];
  const span = Math.max(...seen) - Math.min(...seen);
  const near = liquidation !== null && price !== null && liquidation >= Math.min(...seen) - span * LIQ_REACH && liquidation <= Math.max(...seen) + span * LIQ_REACH;
  const levels = near ? [...seen, liquidation!] : seen;
  const lo = Math.min(...levels);
  const hi = Math.max(...levels);
  const pad = (hi - lo) * 0.06 || hi * 0.01;
  const top = hi + pad;
  const bottom = lo - pad;
  const y = (v: number) => PAD_Y + ((top - v) / (top - bottom)) * (H - 2 * PAD_Y);
  const plot = W - AXIS;
  /* A phone shows the newer part of the candles: each stays wide enough to read. */
  const shown = W < 520 ? bars.slice(Math.floor(bars.length * 0.4)) : bars;
  const step = shown.length > 0 ? plot / shown.length : plot;
  const body = Math.max(1.2, Math.min(9, step * 0.64));
  const lower = prices[0] ?? null;
  const upper = prices[prices.length - 1] ?? null;

  /* The tags on the axis: the price fixed, the range's ends around it. */
  const tags = spread(
    [
      ...(upper !== null ? [{ key: 'upper', v: upper, y: y(upper), kind: s.tagRange }] : []),
      ...(lower !== null ? [{ key: 'lower', v: lower, y: y(lower), kind: s.tagRange }] : []),
      ...(price !== null ? [{ key: 'price', v: price, y: y(price), kind: s.tagPrice, fixed: true }] : []),
    ],
    10,
    H - 10,
  );
  const ticks = ticksOf(bottom, top).filter((v) => tags.every((tag) => Math.abs(tag.y - y(v)) > 19));
  const move = (at: number): CSSProperties => ({ transform: `translateY(${at}px)` });
  /* Lines closer than a few pixels — a wide range of many lines on a phone — are drawn fainter: a grid, not a hatch. */
  const dense = prices.length > 2 && lower !== null && upper !== null && (y(lower) - y(upper)) / (prices.length - 1) < 7;

  /* The liquidation: drawn where it is near enough to read, else said at the edge it lies past. */
  const liqWords = liquidation !== null && price !== null ? t('new.chart.liq', { price: px(liquidation), share: pct(liquidation / price - 1) }) : null;
  const below = liquidation !== null && price !== null && liquidation < price;
  /* Its words under the line, or over it near the bottom; past the chart, at the edge it lies past — either on the side
     whose candles keep further from it. */
  const liqTop = liquidation === null ? null : near ? (y(liquidation) > H - 34 ? y(liquidation) - 26 : y(liquidation) + 6) : below ? H - 32 : 44;
  const quarter = Math.max(1, Math.floor(shown.length / 4));
  const reach = (part: readonly Bar[]) => (part.length === 0 ? (below ? Infinity : -Infinity) : below ? Math.min(...part.map((b) => b.l)) : Math.max(...part.map((b) => b.h)));
  const [early, late] = [reach(shown.slice(0, quarter)), reach(shown.slice(-quarter))];
  const liqRight = below ? late > early : late < early;

  return (
    <div ref={box} className={s.chartBox}>
      <svg className={s.chart} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('new.chart.label')}>
        {lower !== null && upper !== null && <rect x="0" width={plot} y={y(upper)} height={Math.max(0, y(lower) - y(upper))} className={s.band} />}
        {ticks.map((v) => (
          <g key={v}>
            <line x1="0" x2={plot} y1={y(v)} y2={y(v)} className={s.tickLine} />
            <text x={W - 10} y={y(v) + 4} className={s.tick} textAnchor="end">
              {px(v)}
            </text>
          </g>
        ))}
        <g className={s.candles}>
          {shown.map((b, i) => {
            const x = i * step + step / 2;
            const up = b.c >= b.o;
            return (
              <g key={b.t} className={up ? s.candleUp : s.candleDown}>
                <line x1={x} x2={x} y1={y(b.h)} y2={y(b.l)} />
                <rect x={x - body / 2} width={body} y={y(Math.max(b.o, b.c))} height={Math.max(1, Math.abs(y(b.o) - y(b.c)))} rx={body > 4 ? 1 : 0} />
              </g>
            );
          })}
        </g>
        <g className={dense ? s.dense : undefined}>
          {prices.slice(1, -1).map((p, i) => (
            <line key={i} x1="0" x2={plot} y1="0" y2="0" style={move(y(p))} className={`${s.gridLine} ${price !== null && p > price ? s.sellLine : s.buyLine}`} />
          ))}
        </g>
        {[upper, lower].map((v, i) => (v !== null ? <line key={i} x1="0" x2={plot} y1="0" y2="0" style={move(y(v))} className={`${s.gridLine} ${s.endLine}`} /> : null))}
        {liquidation !== null && near && <line x1="0" x2={plot} y1="0" y2="0" style={move(y(liquidation))} className={`${s.gridLine} ${s.liqLine}`} />}
        {price !== null && <line x1="0" x2={plot} y1={y(price)} y2={y(price)} className={s.priceLine} />}
        {tags.map((tag) => (
          <g key={tag.key} className={`${s.tag} ${tag.kind}`} style={move(tag.y)}>
            <rect x={plot + 4} y={-10} width={AXIS - 8} height={20} rx={5} />
            <text x={plot + AXIS / 2} y={4} textAnchor="middle">
              {px(tag.v)}
            </text>
          </g>
        ))}
      </svg>
      {liqWords && liqTop !== null && (
        <span className={s.liqTag} style={liqRight ? { top: liqTop, right: AXIS + 10 } : { top: liqTop, left: 12 }} data-edge={near ? undefined : ''}>
          {!near && <span aria-hidden="true">{below ? '↓ ' : '↑ '}</span>}
          {liqWords}
        </span>
      )}
      <span className={s.period}>{period}</span>
    </div>
  );
}
