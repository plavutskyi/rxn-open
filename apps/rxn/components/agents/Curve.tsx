import s from './demo.module.css';

/**
 * A result over time, drawn on the server: the net from zero at the start, the zero line dashed, green while it
 * ends at or above zero and red below — a loss drawn as plainly as a gain. No axis on a card's sparkline (`small`); on an
 * agent's page the highest and lowest point are said beside it. With `hold`: just holding the same coins over
 * the same span, a thin dashed line on the same scale — the agent beside the market. Pure SVG, no script.
 */
export function Curve({ points, label, small = false, high, low, hold = [] }: { points: readonly (readonly [number, number])[]; label: string; small?: boolean; high?: string; low?: string; hold?: readonly (readonly [number, number])[] }) {
  if (points.length < 2) return null;
  const W = 300;
  const H = small ? 64 : 160;
  const pad = small ? 4 : 10;
  const ts = points.map((p) => p[0]);
  const vs = points.map((p) => p[1]);
  const hs = hold.map((p) => p[1]);
  const t0 = Math.min(...ts);
  const t1 = Math.max(...ts);
  const top = Math.max(0, ...vs, ...hs);
  const bottom = Math.min(0, ...vs, ...hs);
  const span = top - bottom || 1;
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * W;
  const y = (v: number) => pad + ((top - v) / span) * (H - 2 * pad);
  const line = points.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  const zero = y(0);
  const market = hold.length > 1 ? hold.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(2)},${y(v).toFixed(2)}`).join(' ') : null;
  const area = `${line} L${W},${zero.toFixed(2)} L0,${zero.toFixed(2)} Z`;
  const tone = vs.at(-1)! >= 0 ? 'up' : 'down';
  return (
    <figure className={`${s.curve} ${small ? s.curveSmall : ''}`} data-tone={tone}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <path className={s.area} d={area} />
        <line className={s.zero} x1="0" x2={W} y1={zero} y2={zero} />
        {market ? <path className={s.hold} d={market} /> : null}
        <path className={s.line} d={line} />
      </svg>
      {!small && high && low ? (
        <figcaption className={s.scale} aria-hidden="true">
          <span>{high}</span>
          <span>{low}</span>
        </figcaption>
      ) : null}
    </figure>
  );
}
