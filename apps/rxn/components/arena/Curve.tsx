/**
 * A bot's result after fees along time, drawn: one line from the start at nothing to now, the zero it started from
 * dashed, a soft fill to it, the colour the result's own — green above zero, red under it. No hooks: the server draws it,
 * and a card draws the same in small. Decorative for a reader: the numbers beside it say the same in words.
 */

import s from './arena.module.css';

export type CurvePoint = readonly [t: number, value: number];

const W = 600;

/** The curve's path and its fill in a box `w × h`, the zero line's height, and where its end stands (shares of the box). */
export function curveShape(points: readonly CurvePoint[], w: number, h: number, pad = 6): Readonly<{ line: string; area: string; zero: number; end: Readonly<{ x: number; y: number }> }> | null {
  if (points.length < 2) return null;
  const t0 = points[0]![0];
  const t1 = points[points.length - 1]![0];
  const values = points.map((p) => p[1]);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  const x = (t: number) => (t1 > t0 ? ((t - t0) / (t1 - t0)) * w : 0);
  const y = (v: number) => pad + (1 - (v - lo) / span) * (h - 2 * pad);
  const line = points.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const zero = y(0);
  const last = points[points.length - 1]!;
  return { line, area: `${line} L${x(last[0]).toFixed(1)} ${zero.toFixed(1)} L0 ${zero.toFixed(1)} Z`, zero, end: { x: x(last[0]) / w, y: y(last[1]) / h } };
}

const toneOf = (v: number) => (Math.abs(v) < 0.005 ? 'flat' : v > 0 ? 'up' : 'down');
const FILL = { up: '#14f195', down: '#ff4b3a', flat: '#eef1ff' } as const;

/** The page's curve with its two dates under it. `id` — unique on the page, for its fill's gradient. */
export function Curve({ points, id, from, to, label }: { points: readonly CurvePoint[]; id: string; from: string; to: string; label: string }) {
  const h = 220;
  const shape = curveShape(points, W, h);
  if (!shape) return null;
  const tone = toneOf(points[points.length - 1]![1]);
  return (
    <figure className={s.chart} style={{ margin: 0 }}>
      <div className={s.plot}>
        <svg viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" role="img" aria-label={label}>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={FILL[tone]} stopOpacity="0.22" />
              <stop offset="1" stopColor={FILL[tone]} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={shape.area} fill={`url(#${id})`} />
          <line x1="0" x2={W} y1={shape.zero} y2={shape.zero} className={s.chartZero} />
          <path d={shape.line} className={s.chartLine} data-tone={tone} />
        </svg>
        <i className={`${s.chartEnd} ${s[tone]}`} style={{ top: `${(shape.end.y * 100).toFixed(2)}%` }} aria-hidden="true" />
      </div>
      <figcaption className={s.chartAxis}>
        <span>{from}</span>
        <span>{to}</span>
      </figcaption>
    </figure>
  );
}

/** A card's curve: the same line, small, no dates. */
export function Spark({ points, id }: { points: readonly CurvePoint[]; id: string }) {
  const h = 44;
  const shape = curveShape(points, W, h, 3);
  if (!shape) return <span className={s.spark} aria-hidden="true" />;
  const tone = toneOf(points[points.length - 1]![1]);
  return (
    <svg className={s.spark} viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={FILL[tone]} stopOpacity="0.2" />
          <stop offset="1" stopColor={FILL[tone]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={shape.area} fill={`url(#${id})`} />
      <line x1="0" x2={W} y1={shape.zero} y2={shape.zero} className={s.chartZero} />
      <path d={shape.line} className={s.chartLine} data-tone={tone} />
    </svg>
  );
}
