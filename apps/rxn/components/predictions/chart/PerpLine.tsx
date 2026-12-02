'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/i18n/client';
import { priceWords } from '@/lib/predictions/fast';
import type { PerpPoint } from '@/lib/predictions/perp';
import { C, drawTabular, facesOf, halo, rgba, useChartCanvas, useReducedMotion } from './canvas';
import s from './chart.module.css';

/** Room on the right for the scale's two prices. */
const RIGHT = 58;
const TOP = 10;
const BOTTOM = 10;
/** How long the plot waits for the perp's minutes with a shimmer; past it, the level alone — a shimmer never stays. */
const LINE_WAIT_MS = 12_000;

/**
 * A Fast strip's chart: the perp's minutes as one line, the level to beat as a dashed line across, the line
 * mint above it and flare below — the same question the Up and Down beside it ask, drawn.
 */
export function PerpLine({ points, target, height = 120 }: { points: readonly PerpPoint[]; target: number; height?: number }) {
  const reduced = useReducedMotion('auto');
  const t = useT('predictions');
  const [late, setLate] = useState(false);
  const waiting = points.length < 2;
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setLate(true), LINE_WAIT_MS);
    return () => clearTimeout(id);
  }, [waiting]);
  const { canvasRef, wake } = useChartCanvas((f) => {
    const { ctx, w, h } = f;
    const faces = facesOf(canvasRef.current);
    /* Not read yet: nothing drawn — a shimmer stands over the plot (below), never words in place of the line. */
    if (points.length < 2 && !late) return false;
    /* The minutes never came: the level to beat across the plot, calm — not a shimmer that stays. */
    if (points.length < 2) {
      const ty = Math.round(h / 2) + 0.5;
      ctx.strokeStyle = rgba(C.warmWhite, 0.5);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, ty);
      ctx.lineTo(w, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      const words = t('fast.beat', { price: priceWords(target) });
      ctx.font = `600 10px ${faces.ui}`;
      ctx.fillStyle = 'rgba(18, 15, 34, 0.92)';
      ctx.fillRect(2, ty - 16, ctx.measureText(words).width + 8, 13);
      ctx.fillStyle = rgba(C.warmWhite, 0.78);
      ctx.textBaseline = 'top';
      drawTabular(ctx, words, 6, ty - 14.5, 'left');
      return false;
    }
    const ps = points.map((p) => p.p);
    let lo = Math.min(target, ...ps);
    let hi = Math.max(target, ...ps);
    const pad = (hi - lo) * 0.12 || hi * 0.001;
    lo -= pad;
    hi += pad;
    const t0 = points[0]!.t;
    const t1 = points.at(-1)!.t;
    const x = (t: number) => 2 + ((t - t0) / Math.max(1, t1 - t0)) * (w - RIGHT - 2);
    const y = (p: number) => TOP + (1 - (p - lo) / (hi - lo)) * (h - TOP - BOTTOM);
    const ty = y(target);
    // The level to beat.
    ctx.strokeStyle = rgba(C.warmWhite, 0.5);
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(ty) + 0.5);
    ctx.lineTo(w, Math.round(ty) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    // The line, mint above the level and flare below: two passes clipped at it.
    for (const [colour, clip] of [
      [C.mint, [0, 0, w, ty]],
      [C.flare, [0, ty, w, h - ty]],
    ] as const) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(clip[0], clip[1], clip[2], clip[3]);
      ctx.clip();
      const g = ctx.createLinearGradient(0, TOP, 0, h);
      g.addColorStop(0, rgba(colour, 0.16));
      g.addColorStop(1, rgba(colour, 0));
      ctx.beginPath();
      points.forEach((p, i) => (i ? ctx.lineTo(x(p.t), y(p.p)) : ctx.moveTo(x(p.t), y(p.p))));
      ctx.lineTo(x(t1), ty);
      ctx.lineTo(x(t0), ty);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      points.forEach((p, i) => (i ? ctx.lineTo(x(p.t), y(p.p)) : ctx.moveTo(x(p.t), y(p.p))));
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }
    const last = points.at(-1)!;
    const up = last.p >= target;
    halo(ctx, x(last.t), y(last.p), 10, up ? C.mint : C.flare, 0.4);
    ctx.fillStyle = up ? C.mint : C.flare;
    ctx.beginPath();
    ctx.arc(x(last.t), y(last.p), 3, 0, Math.PI * 2);
    ctx.fill();
    // «To beat» on a plate of the card's own colour, on the side of the dashed line with more room: never under the line.
    const words = t('fast.beat', { price: priceWords(target) });
    ctx.font = `600 10px ${faces.ui}`;
    const below = ty < h / 2;
    const ly = below ? ty + 4 : ty - 16;
    ctx.fillStyle = 'rgba(18, 15, 34, 0.92)';
    ctx.fillRect(2, ly, ctx.measureText(words).width + 8, 13);
    ctx.fillStyle = rgba(C.warmWhite, 0.78);
    ctx.textBaseline = 'top';
    drawTabular(ctx, words, 6, ly + 1.5, 'left');
    // The scale: the frame's top and bottom prices on the right.
    ctx.fillStyle = C.dim;
    ctx.textBaseline = 'top';
    drawTabular(ctx, priceWords(hi, target), w - 2, TOP - 6, 'right');
    ctx.textBaseline = 'bottom';
    drawTabular(ctx, priceWords(lo, target), w - 2, h - BOTTOM + 8, 'right');
    return false;
  }, reduced);
  useEffect(() => wake(), [points, target, wake, t, late]);
  return (
    <div className={s.plot} style={{ height }} role="img" aria-label={points.length < 2 ? t('fast.reading') : t('fast.chartLabel')} aria-busy={(waiting && !late) || undefined}>
      <canvas ref={canvasRef} />
      {waiting && !late && <i className={s.plotWait} aria-hidden="true" />}
    </div>
  );
}
