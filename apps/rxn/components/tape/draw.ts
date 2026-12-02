import type { Side, Taker } from '@/engine/cluster';
import { BUBBLE_RADIUS, clockText, compactSize, compactUsd, priceText, priceTicks, radiusOf, timeTicks } from '@/lib/trades/bubbles';
import type { BubbleSize } from '@/lib/trades/settings';
import type { Gap } from '@/lib/trades/stream';
import { DIM, FAINT, GHOST, INK, LINE, TEXT, withAlpha } from './canvas';

/**
 * The tape's circles on a canvas: time runs from the left to now at the right edge, the price up the right axis; each
 * trade a circle at its moment and price, its area from its dollars, its colour from its side, a big one with its sum.
 * Behind them a thin line through the prices; over them the last price and, under the pointer, the trade it touches.
 */

export const AXIS_W = 64;
export const TIME_H = 20;

/** How far ahead of the newest trade the right edge stands, ms: the widest circle whole, never cut by the axis. */
export function edgeRoom(width: number, span: number, bubble: BubbleSize): number {
  const pw = Math.max(1, width - AXIS_W);
  return ((BUBBLE_RADIUS[bubble][1] + 6) / pw) * span;
}

export type TapeFrame = Readonly<{
  w: number;
  h: number;
  face: string;
  /** Every trade of the window, oldest first. */
  rows: readonly Taker[];
  /** The time at the left and at the right edge, ms. */
  from: number;
  to: number;
  /** The price at the bottom and at the top. */
  lo: number;
  hi: number;
  minUsd: number;
  bigUsd: number;
  bubble: BubbleSize;
  trace: boolean;
  buy: string;
  sell: string;
  decimals: number;
  units: 'usd' | 'coin';
  last: Readonly<{ price: number; side: Side }> | null;
  pointer: Readonly<{ x: number; y: number }> | null;
  gaps: readonly Gap[];
}>;

/** The first row at or after `time` in rows ordered by time. */
export function firstFrom(rows: readonly Taker[], time: number): number {
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid]!.time < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Draws the frame; returns the trade under the pointer, if any. */
export function drawTape(ctx: CanvasRenderingContext2D, f: TapeFrame): Taker | null {
  const pw = Math.max(1, f.w - AXIS_W);
  const ph = Math.max(1, f.h - TIME_H);
  const span = Math.max(1, f.to - f.from);
  const range = f.hi > f.lo ? f.hi - f.lo : 1;
  const xOf = (t: number) => pw - ((f.to - t) / span) * pw;
  const yOf = (p: number) => ph - ((p - f.lo) / range) * ph;
  ctx.clearRect(0, 0, f.w, f.h);
  ctx.textBaseline = 'middle';

  /* The grid: round prices and round moments. */
  const prices = priceTicks(f.lo, f.hi, Math.max(2, Math.floor(ph / 44)));
  ctx.font = `500 11px ${f.face}`;
  ctx.lineWidth = 1;
  ctx.strokeStyle = LINE;
  ctx.fillStyle = FAINT;
  ctx.textAlign = 'left';
  const tickDecimals = Math.max(f.decimals, prices.step > 0 && prices.step < 1 ? Math.ceil(-Math.log10(prices.step) - 1e-9) : 0);
  for (const p of prices.ticks) {
    const y = Math.round(yOf(p)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(pw, y);
    ctx.stroke();
    /* The last price's own label stands on the axis: a round price under it keeps its line alone. */
    const underLast = f.last !== null && Math.abs(y - yOf(f.last.price)) < 14;
    if (y >= 8 && y <= ph - 8 && !underLast) ctx.fillText(priceText(p, Math.min(tickDecimals, f.decimals + 2)), pw + 6, y);
  }
  ctx.textAlign = 'center';
  for (const t of timeTicks(f.from, f.to, Math.max(2, Math.floor(pw / 90)))) {
    const x = Math.round(xOf(t)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ph);
    ctx.stroke();
    /* A moment whose label the edge would cut keeps its line alone. */
    const label = clockText(t);
    const half = ctx.measureText(label).width / 2;
    if (x - half >= 2 && x + half <= pw - 2) ctx.fillText(label, x, ph + TIME_H / 2);
  }
  ctx.strokeStyle = GHOST;
  ctx.beginPath();
  ctx.moveTo(pw + 0.5, 0);
  ctx.lineTo(pw + 0.5, ph);
  ctx.moveTo(0, ph + 0.5);
  ctx.lineTo(pw, ph + 0.5);
  ctx.stroke();

  /* A stretch the stream may have missed: hatched. */
  for (const gap of f.gaps) {
    if (gap.to < f.from || gap.from > f.to) continue;
    const x0 = Math.max(0, xOf(gap.from));
    const x1 = Math.min(pw, xOf(gap.to));
    ctx.fillStyle = 'rgba(153, 69, 255, 0.08)';
    ctx.fillRect(x0, 0, Math.max(1, x1 - x0), ph);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, pw, ph);
  ctx.clip();

  const margin = span * 0.05;
  const start = firstFrom(f.rows, f.from - margin);
  /* The price line behind the circles: every trade, filtered or not. */
  if (f.trace && f.rows.length > start) {
    ctx.strokeStyle = GHOST;
    ctx.lineWidth = 1;
    ctx.beginPath();
    let first = true;
    for (let i = Math.max(0, start - 1); i < f.rows.length; i += 1) {
      const row = f.rows[i]!;
      if (row.time > f.to + margin) break;
      const x = xOf(row.until);
      const y = yOf(row.last);
      if (first) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      first = false;
    }
    ctx.stroke();
  }

  /* The circles: the largest first, so a small one is never hidden under a large one. */
  const shown: { row: Taker; x: number; y: number; r: number }[] = [];
  for (let i = start; i < f.rows.length; i += 1) {
    const row = f.rows[i]!;
    if (row.time > f.to + margin) break;
    if (row.usd < f.minUsd) continue;
    shown.push({ row, x: xOf(row.time), y: yOf(row.price), r: radiusOf(row.usd, f.bigUsd, f.bubble) });
  }
  shown.sort((a, b) => b.r - a.r);
  for (const c of shown) {
    const color = c.row.side === 'buy' ? f.buy : f.sell;
    const big = c.row.usd >= f.bigUsd;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(color, big ? 0.55 : 0.3);
    ctx.fill();
    ctx.lineWidth = big ? 1.5 : 1;
    ctx.strokeStyle = withAlpha(color, big ? 1 : 0.85);
    ctx.stroke();
  }
  /* The big trades' sums over every circle, the largest first; a sum that would cover another's is left out. */
  ctx.font = `700 11px ${f.face}`;
  ctx.textAlign = 'center';
  const taken: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (const c of shown) {
    if (c.row.usd < f.bigUsd) continue;
    const text = compactUsd(c.row.usd);
    const width = ctx.measureText(text).width;
    const inside = c.r * 2 >= width + 4;
    const y = inside ? c.y + 0.5 : c.y - c.r - 8;
    const box = { x0: c.x - width / 2 - 2, x1: c.x + width / 2 + 2, y0: y - 7, y1: y + 7 };
    if (taken.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue;
    taken.push(box);
    if (inside) {
      ctx.fillStyle = TEXT;
      ctx.fillText(text, c.x, y);
    } else {
      /* Over the circles around it: a dark rim keeps the sum readable. */
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(11, 10, 20, 0.85)';
      ctx.strokeText(text, c.x, y);
      ctx.fillStyle = c.row.side === 'buy' ? f.buy : f.sell;
      ctx.fillText(text, c.x, y);
    }
  }
  ctx.restore();

  /* The last price, across and on the axis. */
  if (f.last && f.last.price >= f.lo && f.last.price <= f.hi) {
    const y = Math.round(yOf(f.last.price)) + 0.5;
    const color = f.last.side === 'buy' ? f.buy : f.sell;
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = withAlpha(color, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(pw, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.fillRect(pw + 1, y - 9, AXIS_W - 1, 18);
    ctx.fillStyle = INK;
    ctx.font = `700 11px ${f.face}`;
    ctx.textAlign = 'left';
    ctx.fillText(priceText(f.last.price, f.decimals), pw + 5, y + 0.5);
  }

  /* Under the pointer: the price on the axis, and the trade it touches. */
  let hit: Taker | null = null;
  if (f.pointer && f.pointer.x >= 0 && f.pointer.x <= pw && f.pointer.y >= 0 && f.pointer.y <= ph) {
    let best = Infinity;
    for (const c of shown) {
      const d = Math.hypot(c.x - f.pointer.x, c.y - f.pointer.y);
      if (d <= Math.max(c.r, 5) && d < best) {
        best = d;
        hit = c.row;
      }
    }
    const price = f.lo + ((ph - f.pointer.y) / ph) * range;
    ctx.strokeStyle = 'rgba(238, 241, 255, 0.22)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(f.pointer.y) + 0.5);
    ctx.lineTo(pw, Math.round(f.pointer.y) + 0.5);
    ctx.moveTo(Math.round(f.pointer.x) + 0.5, 0);
    ctx.lineTo(Math.round(f.pointer.x) + 0.5, ph);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#241a3a';
    ctx.fillRect(pw + 1, f.pointer.y - 9, AXIS_W - 1, 18);
    ctx.fillStyle = TEXT;
    ctx.font = `600 11px ${f.face}`;
    ctx.textAlign = 'left';
    ctx.fillText(priceText(price, f.decimals), pw + 5, f.pointer.y + 0.5);
    if (hit) {
      const color = hit.side === 'buy' ? f.buy : f.sell;
      const lines = [`${clockText(hit.time)}  ${priceText(hit.price, f.decimals)}`, `${compactUsd(hit.usd)} · ${compactSize(hit.size)}${hit.prints > 1 ? ` · ×${hit.prints}` : ''}`];
      ctx.font = `600 11px ${f.face}`;
      const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 14;
      const bh = 38;
      let bx = f.pointer.x + 12;
      let by = f.pointer.y - bh - 8;
      if (bx + bw > pw) bx = f.pointer.x - bw - 12;
      if (by < 2) by = f.pointer.y + 12;
      ctx.fillStyle = 'rgba(11, 10, 20, 0.94)';
      ctx.strokeStyle = withAlpha(color, 0.8);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = DIM;
      ctx.fillText(lines[0]!, bx + 7, by + 11);
      ctx.fillStyle = color;
      ctx.fillText(lines[1]!, bx + 7, by + 27);
    }
  }
  return hit;
}
