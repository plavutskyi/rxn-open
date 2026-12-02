'use client';

import { memo } from 'react';
import type { Candle } from '@/engine/movers';
import { markInView } from '@/engine/today';
import s from './today.module.css';

const W = 320;
const H = 88;
const PAD_Y = 8;
/** The last day of 5-minute candles, drawn at this many points: a calm line, not every wick. */
const POINTS = 96;

/** A line across the day's chart: where the situation is over (`edge`), a level near the price, the four hours' range. */
export type ChartMark = Readonly<{ px: number; tone: 'edge' | 'level' | 'range' }>;

/**
 * A market's last 24 hours as a line, its marks across it — the boundary dashed, a level thin, the four hours'
 * range faint — and the last price a dot. Drawn from the candles the page read; which marks stand in the picture is the
 * engine's (`markInView`): one far off would flatten the line.
 */
export const MiniChart = memo(function MiniChart({ candles, marks, up, label }: { candles: readonly Candle[] | null; marks: readonly ChartMark[]; up: boolean; label: string }) {
  if (!candles || candles.length < 2) return <div className={s.chartWait} aria-hidden="true" />;
  const step = Math.max(1, Math.ceil(candles.length / POINTS));
  const closes: number[] = [];
  for (let i = 0; i < candles.length; i += step) closes.push(candles[i]![4]);
  const lastClose = candles[candles.length - 1]![4];
  if (closes[closes.length - 1] !== lastClose) closes.push(lastClose);
  const shown = marks.filter((m) => markInView(m.px, lastClose));
  let lo = Math.min(...closes, ...shown.map((m) => m.px));
  let hi = Math.max(...closes, ...shown.map((m) => m.px));
  if (!(hi > lo)) {
    hi = lo * 1.001 + 1e-9;
    lo = lo * 0.999;
  }
  const y = (px: number) => PAD_Y + (1 - (px - lo) / (hi - lo)) * (H - 2 * PAD_Y);
  const x = (i: number) => (i / Math.max(1, closes.length - 1)) * W;
  const line = closes.map((px, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(px).toFixed(1)}`).join('');
  const area = `${line}L${W},${H}L0,${H}Z`;
  const tone = up ? s.lineUp : s.lineDown;
  const markClass = { edge: s.wrongLine, level: s.levelLine, range: s.rangeLine } as const;
  // The picture stretches with its card; the last price's dot stands over it, round at any width.
  return (
    <div className={s.chart} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <path className={`${s.area} ${tone}`} d={area} />
        <path className={`${s.line} ${tone}`} d={line} vectorEffect="non-scaling-stroke" />
        {shown.map((m, i) => (
          <line key={`${m.tone}${i}`} className={markClass[m.tone]} x1="0" x2={W} y1={y(m.px)} y2={y(m.px)} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <span className={`${s.dot} ${tone}`} style={{ top: `${((y(lastClose) / H) * 100).toFixed(2)}%` }} aria-hidden="true" />
    </div>
  );
});
