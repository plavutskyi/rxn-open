'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useT } from '@/i18n/client';

import { percent } from '@/lib/predictions/chart/format';
import { retarget, tweenAt, tweenDone, type Tween } from '@/lib/predictions/chart/motion';
import { bandOf, chanceFrame, cleanPoints, MAX_OUTCOMES, placeEnds, readingOf, spanOf, THIN_SPREAD, type Outcome } from '@/lib/predictions/chart/river';
import { at, chanceY, followDomain, scale, type Domain } from '@/lib/predictions/chart/scale';
import { C, OUTCOME_COLOURS, drawTabular, facesOf, halo, nowMs, rgba, useChartCanvas, useReducedMotion, type Motion } from './canvas';
import s from './chart.module.css';

export type RiverPin = Readonly<{ id: string; t: number; /** A few words: «Debate», «Poll». */ label: string }>;
export type RiverEntry = Readonly<{ outcomeId: string; t: number; p: number }>;

export type ProbabilityRiverProps = Readonly<{
  /** Up to four outcomes; any after the fourth are left out. */
  outcomes: readonly Outcome[];
  /** Moments that moved the market. */
  pins?: readonly RiverPin[];
  /** Where the person entered: their outcome, the time and the chance they paid. */
  entry?: RiverEntry | null;
  /** A spread wider than this reads «Thin market» instead of a percent. */
  thinSpread?: number;
  motion?: Motion;
  height?: number;
  /** RXN: the legend above the river — off where the card already says the one outcome's chance. */
  legend?: boolean;
  /** Each line's name and its chance, large, where the line ends — the event page's reading; the axis framed to the lines (`chanceFrame`). */
  ends?: boolean;
}>;

const RIGHT = 40;
/** With the readings at the ends: their column on the right, the axis on the left. */
const ENDS_RIGHT = 128;
const ENDS_LEFT = 42;
/** The least room between two readings at the ends, one over the other. */
const ENDS_GAP = 38;
const TOP = 10;
const BOTTOM = 12;

/** C1 · Probability river one line per outcome on a fixed 0–100 % axis, the book as a band, pins and the person's entry. */
export function ProbabilityRiver({ outcomes, pins = [], entry = null, thinSpread = THIN_SPREAD, motion = 'auto', height = 220, legend = true, ends = false }: ProbabilityRiverProps) {
  const reduced = useReducedMotion(motion);
  /* The river's words, in the page's language. */
  const t = useT('predictions');
  const shown = useMemo(() => outcomes.slice(0, MAX_OUTCOMES).map((o, i) => ({ ...o, colour: OUTCOME_COLOURS[i]!, clean: cleanPoints(o.points) })), [outcomes]);
  const span = useMemo(() => spanOf(shown), [shown]);
  const frame = useMemo(() => (ends ? chanceFrame(shown) : { lo: 0, hi: 1 }), [ends, shown]);
  const live = useRef({ heads: new Map<string, { t: Tween; p: Tween; key: string }>(), x: null as Domain | null });
  const [tip, setTip] = useState<{ x: number; label: string } | null>(null);

  const { canvasRef, wake } = useChartCanvas((f) => {
    const { ctx, w, h, now, dt } = f;
    const faces = facesOf(canvasRef.current);
    const st = live.current;
    const plotL = ends ? ENDS_LEFT : 2;
    const plotR = w - (ends ? ENDS_RIGHT : RIGHT);
    const plotT = TOP;
    const plotB = h - BOTTOM;
    /* A chance's height within the frame: the whole 0–100 % axis, or on an event's page the part the lines live in. */
    const cy = (p: number) => chanceY(Math.min(1, Math.max(0, (p - frame.lo) / (frame.hi - frame.lo))), plotT, plotB);

    // The fixed axis: 0, 50 and 100 %, the middle as a quiet dashed line.
    ctx.fillStyle = C.dim;
    ctx.font = `600 11px ${faces.ui}`;
    ctx.textBaseline = 'middle';
    for (const p of [frame.hi, (frame.lo + frame.hi) / 2, frame.lo]) drawTabular(ctx, percent(p).trim(), ends ? ENDS_LEFT - 8 : w - 2, cy(p), 'right');
    ctx.strokeStyle = rgba(C.ice, 0.1);
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 5]);
    ctx.beginPath();
    ctx.moveTo(plotL, Math.round(cy((frame.lo + frame.hi) / 2)) + 0.5);
    ctx.lineTo(plotR, Math.round(cy((frame.lo + frame.hi) / 2)) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = rgba(C.ice, 0.14);
    ctx.beginPath();
    ctx.moveTo(plotL, Math.round(plotB) + 0.5);
    ctx.lineTo(plotR, Math.round(plotB) + 0.5);
    ctx.stroke();

    if (!span) return false;
    const want = { lo: span.t0, hi: span.t1 };
    st.x = f.reduced ? want : followDomain(st.x, want, dt);
    const x = scale(st.x.lo, st.x.hi, plotL, plotR);
    let moving = Math.abs(st.x.hi - want.hi) > (want.hi - want.lo) * 0.001;

    // Pins first: under the lines.
    for (const pin of pins) {
      if (pin.t < st.x.lo || pin.t > st.x.hi) continue;
      const px = Math.round(at(x, pin.t)) + 0.5;
      ctx.strokeStyle = rgba(C.lilac, 0.22);
      ctx.beginPath();
      ctx.moveTo(px, plotT + 8);
      ctx.lineTo(px, plotB);
      ctx.stroke();
      ctx.fillStyle = C.lilac;
      ctx.beginPath();
      ctx.moveTo(px, plotT);
      ctx.lineTo(px + 4, plotT + 4);
      ctx.lineTo(px, plotT + 8);
      ctx.lineTo(px - 4, plotT + 4);
      ctx.closePath();
      ctx.fill();
    }

    const heads: { y: number; colour: string; label: string; reading: string }[] = [];
    for (const o of shown) {
      const pts = o.clean;
      if (!pts.length) continue;
      const head = st.heads.get(o.id);
      const ht = head ? (f.reduced ? head.t.to : tweenAt(head.t, now)) : pts.at(-1)!.t;
      const hp = head ? (f.reduced ? head.p.to : tweenAt(head.p, now)) : pts.at(-1)!.p;
      if (head && (!tweenDone(head.t, now) || !tweenDone(head.p, now))) moving = true;
      const line = pts.slice(0, -1).map((pt) => ({ x: at(x, pt.t), y: cy(pt.p), band: bandOf(pt) }));
      const last = pts.at(-1)!;
      line.push({ x: at(x, ht), y: cy(hp), band: { lo: bandOf(last).lo - last.p + hp, hi: bandOf(last).hi - last.p + hp } });

      // The book as a band around the line.
      if (line.some((p) => p.band.hi - p.band.lo > 0.001)) {
        ctx.fillStyle = rgba(o.colour, 0.13);
        ctx.beginPath();
        line.forEach((p, i) => (i ? ctx.lineTo(p.x, cy(p.band.hi)) : ctx.moveTo(p.x, cy(p.band.hi))));
        for (let i = line.length - 1; i >= 0; i -= 1) ctx.lineTo(line[i]!.x, cy(line[i]!.band.lo));
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = o.colour;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (line.length === 1) {
        ctx.moveTo(plotL, line[0]!.y);
        ctx.lineTo(line[0]!.x, line[0]!.y);
      } else line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      const end = line.at(-1)!;
      halo(ctx, end.x, end.y, 12, o.colour, 0.38);
      ctx.fillStyle = o.colour;
      ctx.beginPath();
      ctx.arc(end.x, end.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (ends) {
        const r = readingOf(o, thinSpread);
        heads.push({ y: end.y, colour: o.colour, label: o.label, reading: r.kind === 'chance' ? percent(r.p).trim() : r.kind === 'thin' ? t('river.thinShort') : '—' });
      }
    }

    // The readings at the ends, each line's name over its chance — pushed apart where two ends meet.
    if (ends && heads.length) {
      heads.sort((a, b) => a.y - b.y);
      const placed = placeEnds(
        heads.map((h) => h.y),
        plotT + 14,
        plotB - 14,
        ENDS_GAP,
      );
      heads.forEach((h, i) => (h.y = placed[i]!));
      const x0 = plotR + 14;
      for (const h of heads) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = h.colour;
        ctx.font = `600 11px ${faces.ui}`;
        let label = h.label;
        while (label.length > 3 && ctx.measureText(label).width > ENDS_RIGHT - 18) label = `${label.slice(0, -2)}…`;
        ctx.fillText(label, x0, h.y - 6);
        /* A figure in the UI face: the display face draws every zero barred. */
        ctx.font = `800 expanded 22px ${faces.ui}`;
        ctx.fillText(h.reading, x0, h.y + 16);
      }
    }

    // «You entered here».
    if (entry && entry.t >= st.x.lo && entry.t <= st.x.hi && Number.isFinite(entry.p)) {
      const ex = at(x, entry.t);
      const ey = cy(entry.p);
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C.warmWhite;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = C.warmWhite;
      ctx.font = `800 expanded 10px ${faces.display}`;
      ctx.letterSpacing = '0.8px';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(t('river.you').toUpperCase(), ex, ey - 9);
      ctx.textAlign = 'left';
      ctx.letterSpacing = '0px';
    }
    return moving;
  }, reduced);

  // New points: each outcome's head eases to its latest chance.
  useEffect(() => {
    const st = live.current;
    const now = nowMs();
    for (const o of shown) {
      const last = o.clean.at(-1);
      if (!last) {
        st.heads.delete(o.id);
        continue;
      }
      const key = `${last.t}:${last.p}`;
      const head = st.heads.get(o.id);
      if (head?.key === key) continue;
      const prev = o.clean.at(-2);
      const tw = head ?? (prev ? { t: retarget(null, prev.t, now), p: retarget(null, prev.p, now), key: '' } : null);
      st.heads.set(o.id, { t: retarget(tw?.t ?? null, last.t, now), p: retarget(tw?.p ?? null, last.p, now), key });
    }
    wake();
  }, [shown, wake]);
  useEffect(() => wake(), [pins, entry, wake]);

  // A pin's words appear only while the pointer is near it.
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const xd = live.current.x;
    if (!xd || !pins.length) return;
    const px = e.clientX - box.left;
    const sx = scale(xd.lo, xd.hi, 2, box.width - RIGHT);
    let best: { x: number; label: string } | null = null;
    for (const pin of pins) {
      const x = at(sx, pin.t);
      if (Math.abs(x - px) < 14 && (!best || Math.abs(x - px) < Math.abs(best.x - px))) best = { x, label: pin.label };
    }
    setTip(best);
  };

  return (
    <figure className={s.chart} data-chart="river" data-motion={reduced ? 'reduced' : 'full'}>
      {legend && (
      <ul className={s.legend}>
        {shown.map((o) => {
          const r = readingOf(o, thinSpread);
          return (
            <li key={o.id} className={s.legendItem}>
              <span className={s.swatch} style={{ background: o.colour }} aria-hidden />
              <span>{o.label}</span>
              {r.kind === 'chance' ? <span className={`${s.legendPct} ${s.num}`}>{percent(r.p)}</span> : r.kind === 'thin' ? <span className={s.thin}>{t('river.thin')}</span> : <span className={s.quiet}>—</span>}
            </li>
          );
        })}
      </ul>
      )}
      <div className={s.plot} style={{ height }} onPointerMove={onMove} onPointerLeave={() => setTip(null)} role="img" aria-label={shown.map((o) => o.label).join(' · ')}>
        <canvas ref={canvasRef} />
        {!span ? <div className={s.center}>{t('river.noTrades')}</div> : null}
        <span className={s.tip} data-on={!!tip} style={{ left: tip?.x ?? 0 }}>
          {tip?.label ?? ''}
        </span>
      </div>
      {pins.length ? (
        <ul className={s.srOnly}>
          {pins.map((p) => (
            <li key={p.id}>{p.label}</li>
          ))}
        </ul>
      ) : null}
    </figure>
  );
}
