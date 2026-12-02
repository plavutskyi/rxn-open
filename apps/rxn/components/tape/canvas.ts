'use client';

import { useEffect, useState } from 'react';

/**
 * What the tape and the footprint share on a canvas: the page's colours as the canvas needs them, a colour with its
 * alpha, the figures' face (tabular figures a canvas cannot ask for: RXN Figures has them by default) and a canvas sized
 * to its box on the device's pixels.
 */

export const INK = '#0b0a14';
export const TEXT = '#eef1ff';
export const DIM = 'rgba(238, 241, 255, 0.62)';
export const FAINT = 'rgba(238, 241, 255, 0.38)';
export const GHOST = 'rgba(238, 241, 255, 0.16)';
export const LINE = 'rgba(238, 241, 255, 0.07)';
export const AMBER = '#ffb23f';
export const VIOLET = '#9945ff';

/** `#rrggbb` with an alpha, as a canvas reads it. */
export function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  if (!Number.isFinite(n) || hex.length !== 7) return `rgba(238, 241, 255, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, alpha))})`;
}

/**
 * The face a canvas writes figures in: RXN Figures, then Mona Sans, read from the page's own variables; the system's
 * when the page has none. Returns once the face is loaded — a canvas drawn before keeps the fallback until redrawn.
 */
export function useFigures(): Readonly<{ face: string; ready: boolean }> {
  const [figures, setFigures] = useState<Readonly<{ face: string; ready: boolean }>>({ face: 'system-ui, sans-serif', ready: false });
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const own = style.getPropertyValue('--font-figures').trim();
    const ui = style.getPropertyValue('--font-ui').trim();
    const face = [own, ui, 'system-ui', 'sans-serif'].filter(Boolean).join(', ');
    let on = true;
    setFigures({ face, ready: false });
    const loaded = document.fonts?.load(`600 11px ${face}`);
    if (loaded)
      loaded.then(
        () => on && setFigures({ face, ready: true }),
        () => on && setFigures({ face, ready: true }),
      );
    else setFigures({ face, ready: true });
    return () => {
      on = false;
    };
  }, []);
  return figures;
}

/** Sizes a canvas to `w` × `h` CSS pixels on the device's pixels; returns its 2D context scaled to CSS pixels, or null. */
export function fitCanvas(canvas: HTMLCanvasElement | null, w: number, h: number): CanvasRenderingContext2D | null {
  if (!canvas || w <= 0 || h <= 0) return null;
  const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
    /* Exactly the box, never a fraction of a pixel stretched. */
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** Whether the page is in sight: a hidden tab draws nothing. */
export function inSight(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

/** The box an element draws in, CSS px, as the page lays it out: a canvas sized to it is never stretched. */
export function useBox(ref: { readonly current: HTMLElement | null }, fallback: Readonly<{ w: number; h: number }>): Readonly<{ w: number; h: number }> {
  const [box, setBox] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const fit = () => {
      const w = Math.floor(el.clientWidth);
      const h = Math.floor(el.clientHeight);
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return box;
}
