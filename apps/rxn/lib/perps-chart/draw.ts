import { pathOf, type Step } from './ease.ts';
import { gridPrices, placeLevel, priceToY, timeToX, type Box, type Domain } from './scale.ts';
import type { FillSide } from './fill.ts';

/**
 * The tick chart's strokes on a 2D canvas, in RXN's tokens (`app/globals.css`): the line in ice over a faint
 * amber area, the head in amber, trades as small dots (mint a buy, flare a sell, ice when the source names no side), big
 * trades ringed. The levels: entry lilac (violet's text stop), take profit mint, stop loss flare, and the liquidation in
 * a hue of its own — a hatched violet band, never the red of a falling price or of a short. Text that must be read (the
 * price tag, the level chips) is the component's DOM, set in tabular figures; the canvas only draws.
 */

/** RXN's tokens as the canvas takes them: the same values as `--ink`, `--text`, `--amber`, `--long`, `--short`, `--violet`. */
export const COLOURS = {
  ink: '#0B0A14',
  ice: '#EEF1FF',
  amber: '#FFB23F',
  warm: '#FFE7C2',
  mint: '#14F195',
  flare: '#FF4B3A',
  lilac: '#C9A2FF',
  liquidation: '#9945FF',
} as const;

export type LevelKind = 'entry' | 'tp' | 'sl' | 'liquidation';

export const LEVEL_COLOUR: Readonly<Record<LevelKind, string>> = { entry: COLOURS.lilac, tp: COLOURS.mint, sl: COLOURS.flare, liquidation: COLOURS.liquidation };

export type DrawnLevel = Readonly<{ kind: LevelKind; price: number; staged?: boolean }>;
export type DrawnFill = Readonly<{ t: number; price: number; side: FillSide | null; big: boolean }>;
export type DrawnCandle = Readonly<{ t: number; o: number; h: number; l: number; c: number }>;

export type Frame = Readonly<{
  width: number;
  height: number;
  box: Box;
  domain: Domain;
  /** The playback clock at the right edge, and the ms of history across the plot. */
  now: number;
  span: number;
  ease: number;
  steps: readonly Step[];
  fills: readonly DrawnFill[];
  levels: readonly DrawnLevel[];
  /** Candles instead of the line (a thin market), oldest first, and one bar's ms. */
  candles: readonly DrawnCandle[] | null;
  barMs: number;
  /** The head's eased price, where the tag stands. */
  head: number | null;
  /** 0…1 — the head's breath; a still frame draws it at rest. */
  pulse: number;
  font: string;
}>;

const alpha = (hex: string, a: number): string => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

function grid(ctx: CanvasRenderingContext2D, f: Frame): void {
  ctx.save();
  ctx.font = `600 11px ${f.font}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (const price of gridPrices(f.domain, f.height < 260 ? 3 : 4)) {
    const y = Math.round(priceToY(price, f.domain, f.box)) + 0.5;
    if (y < f.box.top + 6 || y > f.box.bottom - 6) continue;
    ctx.strokeStyle = 'rgba(238, 241, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(f.box.left, y);
    ctx.lineTo(f.box.right, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(238, 241, 255, 0.38)';
    ctx.fillText(gridLabel(price, f.domain), f.width - 10, y);
  }
  ctx.restore();
}

/** A gridline's price: only the places the range needs. */
export function gridLabel(price: number, domain: Domain): string {
  const span = domain.hi - domain.lo;
  const places = Math.min(8, Math.max(0, -Math.floor(Math.log10(span / 4)) + 1));
  return price.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });
}

let hatchCache: { key: string; pattern: CanvasPattern | null } | null = null;

function hatch(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (hatchCache?.key === COLOURS.liquidation) return hatchCache.pattern;
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 8;
  tile.height = 8;
  const t = tile.getContext('2d');
  if (!t) return null;
  t.strokeStyle = alpha(COLOURS.liquidation, 0.34);
  t.lineWidth = 1.4;
  t.beginPath();
  t.moveTo(-2, 10);
  t.lineTo(10, -2);
  t.moveTo(6, 10);
  t.lineTo(10, 6);
  t.moveTo(-2, 2);
  t.lineTo(2, -2);
  t.stroke();
  hatchCache = { key: COLOURS.liquidation, pattern: ctx.createPattern(tile, 'repeat') };
  return hatchCache.pattern;
}

function levels(ctx: CanvasRenderingContext2D, f: Frame): void {
  for (const level of f.levels) {
    const place = placeLevel(level.price, f.domain, f.box);
    const colour = LEVEL_COLOUR[level.kind];
    if (place.off) continue;
    const y = Math.round(place.y) + 0.5;
    ctx.save();
    if (level.kind === 'liquidation') {
      // The band past the liquidation, hatched: the side away from the price, where the position is gone.
      const pattern = hatch(ctx);
      const band = Math.min(18, f.box.bottom - f.box.top);
      if (pattern) {
        ctx.fillStyle = pattern;
        const ref = f.head ?? f.levels.find((l) => l.kind === 'entry')?.price ?? level.price;
        const below = ref > level.price;
        ctx.fillRect(f.box.left, below ? y : y - band, f.box.right - f.box.left, band);
      }
    }
    ctx.strokeStyle = alpha(colour, level.staged ? 0.95 : 0.78);
    ctx.lineWidth = level.staged ? 1.5 : 1;
    ctx.setLineDash(level.kind === 'entry' ? [] : level.staged ? [2, 3] : [6, 5]);
    ctx.beginPath();
    ctx.moveTo(f.box.left, y);
    ctx.lineTo(f.box.right, y);
    ctx.stroke();
    ctx.restore();
  }
}

function line(ctx: CanvasRenderingContext2D, f: Frame): void {
  // The line starts at the first trade heard: nothing is drawn for the time before it, not even a flat level.
  const first = f.steps[0]?.t ?? f.now;
  const points = pathOf(f.steps, Math.max(f.now - f.span * 1.02, first), f.now, f.ease, 5);
  if (points.length < 2) return;
  ctx.save();
  ctx.beginPath();
  points.forEach(([t, p], index) => {
    const x = timeToX(t, f.now, f.span, f.box);
    const y = priceToY(p, f.domain, f.box);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(238, 241, 255, 0.92)';
  ctx.lineWidth = f.width < 520 ? 1.8 : 1.6;
  ctx.stroke();
  // The faint area under the line, amber fading into the night.
  ctx.lineTo(f.box.right, f.box.bottom);
  ctx.lineTo(timeToX(points[0]![0], f.now, f.span, f.box), f.box.bottom);
  ctx.closePath();
  const area = ctx.createLinearGradient(0, f.box.top, 0, f.box.bottom);
  area.addColorStop(0, alpha(COLOURS.amber, 0.13));
  area.addColorStop(1, alpha(COLOURS.amber, 0));
  ctx.fillStyle = area;
  ctx.fill();
  ctx.restore();
}

function candles(ctx: CanvasRenderingContext2D, f: Frame, bars: readonly DrawnCandle[]): void {
  if (!bars.length) return;
  const slot = (f.box.right - f.box.left) / Math.max(bars.length, 24);
  const body = Math.max(2, slot * 0.6);
  ctx.save();
  bars.forEach((bar, index) => {
    const x = f.box.right - slot * (bars.length - index - 0.5);
    const up = bar.c >= bar.o;
    const colour = up ? COLOURS.mint : COLOURS.flare;
    const top = priceToY(Math.max(bar.o, bar.c), f.domain, f.box);
    const foot = priceToY(Math.min(bar.o, bar.c), f.domain, f.box);
    ctx.strokeStyle = alpha(colour, 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, priceToY(bar.h, f.domain, f.box));
    ctx.lineTo(Math.round(x) + 0.5, priceToY(bar.l, f.domain, f.box));
    ctx.stroke();
    ctx.fillStyle = alpha(colour, 0.85);
    ctx.fillRect(x - body / 2, top, body, Math.max(1.5, foot - top));
  });
  ctx.restore();
}

function fills(ctx: CanvasRenderingContext2D, f: Frame): void {
  ctx.save();
  for (const fill of f.fills) {
    const x = timeToX(fill.t, f.now, f.span, f.box);
    if (x < f.box.left - 8 || x > f.box.right + 2) continue;
    const y = priceToY(fill.price, f.domain, f.box);
    const colour = fill.side === 'buy' ? COLOURS.mint : fill.side === 'sell' ? COLOURS.flare : COLOURS.ice;
    if (fill.big) {
      ctx.strokeStyle = alpha(colour, 0.9);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = alpha(colour, 0.18);
      ctx.fill();
    }
    ctx.fillStyle = alpha(colour, fill.side ? 0.9 : 0.6);
    ctx.beginPath();
    ctx.arc(x, y, fill.big ? 3 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function head(ctx: CanvasRenderingContext2D, f: Frame): void {
  if (f.head === null) return;
  const y = priceToY(f.head, f.domain, f.box);
  const x = f.box.right;
  ctx.save();
  ctx.strokeStyle = alpha(COLOURS.amber, 0.38);
  ctx.setLineDash([2, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(f.box.left, Math.round(y) + 0.5);
  ctx.lineTo(f.width, Math.round(y) + 0.5);
  ctx.stroke();
  ctx.setLineDash([]);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 14 + f.pulse * 6);
  glow.addColorStop(0, alpha(COLOURS.amber, 0.45));
  glow.addColorStop(1, alpha(COLOURS.amber, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 14 + f.pulse * 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLOURS.warm;
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** One frame, from the back: grid, levels, area and line (or candles), fills, the head. */
export function drawFrame(ctx: CanvasRenderingContext2D, f: Frame): void {
  ctx.clearRect(0, 0, f.width, f.height);
  grid(ctx, f);
  levels(ctx, f);
  ctx.save();
  ctx.beginPath();
  ctx.rect(f.box.left, 0, f.box.right - f.box.left + 1, f.height);
  ctx.clip();
  if (f.candles) candles(ctx, f, f.candles);
  else line(ctx, f);
  if (!f.candles) fills(ctx, f);
  ctx.restore();
  head(ctx, f);
}
