'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { reducedDue } from '@/lib/predictions/chart/motion';
import { tabularCells } from '@/lib/predictions/chart/format';

/**
 * The canvas under every predictions chart — the chart kit copied into RXN, its lights RXN's tokens
 * (`app/globals.css`): sized to its box at the screen's pixel ratio, drawn by one shared frame
 * loop for all charts on the page, asleep while nothing moves or the chart is off screen, and with less motion asked
 * for — drawn once a second, on the second.
 *
 * A chart's `draw` returns whether it is still moving (a head easing, a spring settling, a countdown running); when it
 * returns false the chart sleeps until its data or its size changes and it is woken.
 */

export type Motion = 'auto' | 'full' | 'reduced';

export type Frame = Readonly<{ ctx: CanvasRenderingContext2D; w: number; h: number; now: number; dt: number; reduced: boolean }>;
export type Draw = (frame: Frame) => boolean;

/** The clock every chart and its tweens share: ms of the epoch with sub-ms steps. */
export function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.timeOrigin + performance.now() : Date.now();
}

// One requestAnimationFrame for every chart on the page.
const subscribers = new Set<(now: number) => void>();
let frameId = 0;
function loop() {
  frameId = 0;
  const now = nowMs();
  for (const fn of [...subscribers]) fn(now);
  if (subscribers.size) frameId = requestAnimationFrame(loop);
}
function subscribe(fn: (now: number) => void) {
  subscribers.add(fn);
  if (!frameId) frameId = requestAnimationFrame(loop);
}
function unsubscribe(fn: (now: number) => void) {
  subscribers.delete(fn);
}

/** Whether the person asked for less motion: the chart's own prop first, then the system setting. */
export function useReducedMotion(motion: Motion = 'auto'): boolean {
  const [system, setSystem] = useState(false);
  useEffect(() => {
    if (motion !== 'auto' || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setSystem(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [motion]);
  return motion === 'reduced' || (motion === 'auto' && system);
}

export function useChartCanvas(draw: Draw, reduced: boolean) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const state = useRef({ w: 0, h: 0, dpr: 1, visible: true, last: null as number | null, lastReduced: null as number | null, on: false });
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const tick = useRef<(now: number) => void>(() => {});
  tick.current = (now: number) => {
    const s = state.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !s.w || !s.h || !s.visible) {
      stop();
      return;
    }
    if (reducedRef.current && !reducedDue(now, s.lastReduced)) return;
    const dt = s.last === null ? 16 : Math.min(250, now - s.last);
    s.last = now;
    if (reducedRef.current) s.lastReduced = now;
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    ctx.clearRect(0, 0, s.w, s.h);
    const moving = drawRef.current({ ctx, w: s.w, h: s.h, now, dt, reduced: reducedRef.current });
    if (!moving) stop();
  };
  const run = useRef((now: number) => tick.current(now)).current;
  const stop = () => {
    state.current.on = false;
    state.current.last = null;
    unsubscribe(run);
  };

  /** Draws on the next frame and keeps drawing while the chart says it moves. */
  const wake = useCallback(() => {
    const s = state.current;
    if (!s.visible) return;
    // In reduced motion a wake draws at once, then the chart keeps to the once-a-second beat.
    s.lastReduced = null;
    if (!s.on) {
      s.on = true;
      subscribe(run);
    }
  }, [run]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const s = state.current;
    if (!canvas) return;
    const box = canvas.parentElement ?? canvas;
    const size = () => {
      const r = box.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      s.w = Math.round(r.width);
      s.h = Math.round(r.height);
      s.dpr = dpr;
      canvas.width = Math.max(1, Math.round(s.w * dpr));
      canvas.height = Math.max(1, Math.round(s.h * dpr));
      wake();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(box);
    const io = new IntersectionObserver(([entry]) => {
      s.visible = entry?.isIntersecting ?? true;
      if (s.visible) wake();
    });
    io.observe(canvas);
    // Words on the canvas are drawn in RXN's faces: once they load, draw again.
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.ready.then(wake).catch(() => {});
    fonts?.addEventListener?.('loadingdone', wake);
    return () => {
      ro.disconnect();
      io.disconnect();
      fonts?.removeEventListener?.('loadingdone', wake);
      unsubscribe(run);
      s.on = false;
    };
  }, [wake, run]);

  useEffect(() => wake(), [reduced, wake]);

  return { canvasRef, wake };
}

/** RXN's two faces as a canvas reads them (the `--font-*` variables `styles/fonts.ts` sets on the root). */
export function facesOf(el: Element | null): { display: string; ui: string } {
  const css = el && typeof getComputedStyle !== 'undefined' ? getComputedStyle(el) : null;
  const display = css?.getPropertyValue('--font-display').trim();
  const ui = css?.getPropertyValue('--font-ui').trim();
  return { display: `${display || '"Hubot Sans"'}, system-ui, sans-serif`, ui: `${ui || '"Mona Sans"'}, system-ui, sans-serif` };
}

const digitWidths = new Map<string, number>();

/**
 * Text on a canvas in tabular slots: every digit centred in the width of the widest digit, so a changing number never
 * shifts. Returns the width drawn. `align` is where `x` stands: the left edge, the centre or the right edge.
 */
export function drawTabular(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, align: 'left' | 'center' | 'right' = 'left'): number {
  let dw = digitWidths.get(ctx.font);
  if (dw === undefined) {
    dw = 0;
    for (let d = 0; d <= 9; d += 1) dw = Math.max(dw, ctx.measureText(String(d)).width);
    digitWidths.set(ctx.font, dw);
  }
  const cells = tabularCells(text);
  const widths = cells.map((c) => (c.digit ? dw! : ctx.measureText(c.ch).width));
  const total = widths.reduce((a, b) => a + b, 0);
  let cx = align === 'left' ? x : align === 'center' ? x - total / 2 : x - total;
  const prev = ctx.textAlign;
  ctx.textAlign = 'center';
  cells.forEach((c, i) => {
    const w = widths[i]!;
    if (c.ch.trim()) ctx.fillText(c.ch, cx + w / 2, y);
    cx += w;
  });
  ctx.textAlign = prev;
  return total;
}

/** A palette colour at an opacity. */
export function rgba(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * The kit's lights — RXN's tokens (`app/globals.css`): ink, violet, amber, mint for Yes
 * and up (RXN's long), flare for No and down (RXN's short), ice for text — and lilac, the violet that may be read as text.
 */
export const C = {
  ink: '#0B0A14',
  violet: '#9945FF',
  amber: '#FFB23F',
  warmWhite: '#FFE7C2',
  mint: '#14F195',
  flare: '#FF4B3A',
  ice: '#EEF1FF',
  lilac: '#C9A2FF',
  dim: 'rgba(238, 241, 255, 0.62)',
  faint: 'rgba(238, 241, 255, 0.12)',
} as const;

/** The colours of up to four outcomes on one river: none of them amber, mint or red, which mean something else. */
export const OUTCOME_COLOURS = ['#C9A2FF', '#5CE1FF', '#FF7AC8', '#C8F560'] as const;

/** A soft light around a point, without a canvas blur. */
export function halo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, a = 0.35) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(colour, a));
  g.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
