'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { useFormat, useT } from '@/i18n/client';
import type { Bar } from '@/engine/backtest';
import s from '../grid/new-grid.module.css';
import d from './dca.module.css';

type Props = Readonly<{
  /** The candles shown, oldest first. */
  bars: readonly Bar[];
  price: number | null;
  /** No buy above it; where everything closes; where the dips would buy under a first buy at the price now. */
  cap: number | null;
  stop: number | null;
  dips: readonly number[];
  /** The test's buys on these candles: when and at what price. */
  fills: readonly Readonly<{ t: number; price: number }>[];
  period: string;
  /** What a screen reader hears of the chart; the DCA's own words when none is given. */
  label?: string;
}>;

const AXIS = 76;
const PAD_Y = 22;
const TAG_GAP = 20;

function useBox(): [RefObject<HTMLDivElement | null>, number, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = () => setSize([Math.round(el.clientWidth), Math.round(el.clientHeight)]);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, size[0], size[1]];
}

function ticksOf(bottom: number, top: number, count = 5): number[] {
  const raw = (top - bottom) / count;
  if (!(raw > 0)) return [];
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(bottom / step) * step; v <= top; v += step) out.push(v);
  return out;
}

/**
 * The DCA on the price: the period's candles, its cap (no buy above it) and its stop line (everything closes
 * there) across them, the dips' levels under the price, the price now — and a dot where each buy of its test on these
 * candles filled. A picture of what the screen counts, never a figure of its own.
 */
export function DcaChart({ bars, price, cap, stop, dips, fills, period, label }: Props) {
  const t = useT('bots');
  const tg = useT('grid');
  const f = useFormat();
  const [box, W, H] = useBox();
  const px = (v: number) => f.number(v, { maximumFractionDigits: v >= 10_000 ? 0 : v >= 1_000 ? 1 : v >= 1 ? 4 : 6 });
  if (!(W > AXIS && H > 2 * PAD_Y && bars.length > 0))
    return (
      <div ref={box} className={s.chartBox}>
        <div className={s.chartWait} aria-hidden="true">
          <svg viewBox="0 0 600 300" preserveAspectRatio="none" className={s.chartWaitSvg}>
            <line x1="0" y1="60" x2="600" y2="60" stroke="rgba(153,69,255,0.12)" strokeDasharray="4 4" />
            <line x1="0" y1="120" x2="600" y2="120" stroke="rgba(255,255,255,0.06)" />
            <line x1="0" y1="180" x2="600" y2="180" stroke="rgba(255,255,255,0.06)" />
            <line x1="0" y1="240" x2="600" y2="240" stroke="rgba(255,95,86,0.16)" strokeDasharray="4 4" />
            <path d="M20 155 Q120 185 200 160 T380 140 T560 120" fill="none" stroke="rgba(20,241,149,0.28)" strokeWidth="2" />
          </svg>
          <span className={s.chartWaitLbl}>{tg('new.testing')}</span>
        </div>
      </div>
    );

  const seen = [...bars.flatMap((b) => [b.h, b.l]), ...(price ? [price] : []), ...(cap ? [cap] : []), ...(stop ? [stop] : [])];
  const lo = Math.min(...seen);
  const hi = Math.max(...seen);
  const pad = (hi - lo) * 0.06 || hi * 0.01;
  const top = hi + pad;
  const bottom = lo - pad;
  const y = (v: number) => PAD_Y + ((top - v) / (top - bottom)) * (H - 2 * PAD_Y);
  const plot = W - AXIS;
  const shown = W < 520 ? bars.slice(Math.floor(bars.length * 0.4)) : bars;
  const step = shown.length > 0 ? plot / shown.length : plot;
  const body = Math.max(1.2, Math.min(9, step * 0.64));
  const t0 = shown[0]?.t ?? 0;
  const span = shown.length > 1 ? shown[shown.length - 1]!.t - t0 : 1;
  const x = (at: number) => ((at - t0) / (span || 1)) * (plot - step) + step / 2;
  const dots = fills.filter((p) => p.t >= t0);

  const tags = [
    ...(cap ? [{ key: 'cap', v: cap, y: y(cap), kind: d.tagCap }] : []),
    ...(stop ? [{ key: 'stop', v: stop, y: y(stop), kind: d.tagStop }] : []),
    ...(price ? [{ key: 'price', v: price, y: y(price), kind: s.tagPrice, fixed: true }] : []),
  ].sort((a, b) => a.y - b.y);
  for (let i = 1; i < tags.length; i += 1) if (tags[i]!.y - tags[i - 1]!.y < TAG_GAP) tags[i]!.y = tags[i - 1]!.y + TAG_GAP;
  const ticks = ticksOf(bottom, top).filter((v) => tags.every((tag) => Math.abs(tag.y - y(v)) > 19));

  return (
    <div ref={box} className={s.chartBox}>
      <svg className={s.chart} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? t('newDca.chart.label')}>
        {cap && stop && <rect x="0" width={plot} y={y(cap)} height={Math.max(0, y(stop) - y(cap))} className={s.band} />}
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
            const cx = i * step + step / 2;
            return (
              <g key={b.t} className={b.c >= b.o ? s.candleUp : s.candleDown}>
                <line x1={cx} x2={cx} y1={y(b.h)} y2={y(b.l)} />
                <rect x={cx - body / 2} width={body} y={y(Math.max(b.o, b.c))} height={Math.max(1, Math.abs(y(b.o) - y(b.c)))} rx={body > 4 ? 1 : 0} />
              </g>
            );
          })}
        </g>
        {dips.map((v) => (
          <line key={v} x1="0" x2={plot} y1={y(v)} y2={y(v)} className={d.dipLine} />
        ))}
        {cap && <line x1="0" x2={plot} y1={y(cap)} y2={y(cap)} className={d.capLine} />}
        {stop && <line x1="0" x2={plot} y1={y(stop)} y2={y(stop)} className={d.stopLine} />}
        {price !== null && <line x1="0" x2={plot} y1={y(price)} y2={y(price)} className={s.priceLine} />}
        {dots.map((p, i) => (
          <circle key={`${p.t}:${i}`} cx={x(p.t)} cy={y(p.price)} r={4} className={d.buyDot} />
        ))}
        {tags.map((tag) => (
          <g key={tag.key} className={`${s.tag} ${tag.kind}`} transform={`translate(0 ${Math.max(10, Math.min(H - 10, tag.y))})`}>
            <rect x={plot + 4} y={-10} width={AXIS - 8} height={20} rx={5} />
            <text x={plot + AXIS / 2} y={4} textAnchor="middle">
              {px(tag.v)}
            </text>
          </g>
        ))}
      </svg>
      <span className={s.period}>{period}</span>
    </div>
  );
}
