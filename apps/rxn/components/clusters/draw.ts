import { imbalancesOf, levelPrice, pocOf, profileOf, regroup, stacksOf, valueAreaOf, type FootprintCandle, type Imbalance, type Level, type Stack } from '@/engine/cluster';
import { clockText, compactSize, priceText, priceTicks } from '@/lib/trades/bubbles';
import type { HistoryCandle } from '@/lib/trades/history';
import type { ClusterMode } from '@/lib/trades/settings';
import type { Gap } from '@/lib/trades/stream';
import { AMBER, DIM, FAINT, GHOST, INK, LINE, TEXT, withAlpha } from '@/components/tape/canvas';

/**
 * The footprint on a canvas. Candles stand in columns, the newest at the right; inside each, a row per price level with
 * what sellers and buyers took there, their difference or their sum; the candle's open, high, low and close on a thin
 * bar at its left; under it its volume and delta. Levels in diagonal imbalance are written in their side's colour, the
 * point of control is framed in amber, three imbalances in a row are marked at the column's edge. At the right, the
 * volume profile of the candles in sight with its value area, then the price axis.
 */

export const AXIS_W = 64;
export const PROFILE_W = 76;
/** The footer under the candles: volume, delta, time. */
export const ROW_FOOT = 15;
export const FOOT_H = ROW_FOOT * 2 + 18;
const BAR_W = 7;
const RIGHT_ROOM = 10;

/** A candle as the footprint draws it at one grouping: its levels on the grouped step and what they say. */
export type Drawn = Readonly<{
  levels: ReadonlyMap<number, Level>;
  imbalances: ReadonlyMap<number, Imbalance>;
  poc: number | null;
  stacks: readonly Stack[];
  /** The largest level's volume, buyers alone, sellers alone, and the largest difference — the cells' shading. */
  most: number;
  mostSide: number;
  mostDelta: number;
}>;

const cache = new WeakMap<FootprintCandle, { key: string; drawn: Drawn }>();

/** A candle at a grouping and an imbalance rule, worked out once per change of the candle. */
export function drawnOf(candle: FootprintCandle, factor: number, ratio: number, minSize: number): Drawn {
  const key = `${candle.version}:${factor}:${ratio}:${minSize}`;
  const kept = cache.get(candle);
  if (kept && kept.key === key) return kept.drawn;
  const levels = regroup(candle.levels, factor);
  let most = 0;
  let mostSide = 0;
  let mostDelta = 0;
  for (const l of levels.values()) {
    most = Math.max(most, l.buy + l.sell);
    mostSide = Math.max(mostSide, l.buy, l.sell);
    mostDelta = Math.max(mostDelta, Math.abs(l.buy - l.sell));
  }
  const imbalances = imbalancesOf(levels, ratio, minSize);
  const drawn: Drawn = { levels, imbalances, poc: pocOf(levels), stacks: stacksOf(imbalances, 3), most, mostSide, mostDelta };
  cache.set(candle, { key, drawn });
  return drawn;
}

export type FootprintView = Readonly<{
  w: number;
  h: number;
  face: string;
  frameMs: number;
  /** The start of the newest column (the candle of now). */
  nowStart: number;
  /** Columns scrolled back from the newest, fractional. */
  offset: number;
  colW: number;
  rowH: number;
  /** The price at the plot's middle, and the grouped step. */
  center: number;
  step: number;
  factor: number;
  decimals: number;
  mode: ClusterMode;
  ratio: number;
  minImbalance: number;
  units: 'coin' | 'usd';
  profile: boolean;
  buy: string;
  sell: string;
  candleAt: (start: number) => FootprintCandle | null;
  historyAt: (start: number) => HistoryCandle | null;
  /** Trades are whole from this moment: a candle that began before is partial. */
  wholeFrom: number | null;
  last: Readonly<{ price: number; up: boolean }> | null;
  pointer: Readonly<{ x: number; y: number }> | null;
  gaps: readonly Gap[];
  labels: Readonly<{ vol: string; delta: string; partial: string }>;
}>;

export type ClusterHit = Readonly<{ start: number; candle: FootprintCandle | null; history: HistoryCandle | null; price: number; level: Level | null }>;

export function plotOf(w: number, h: number, profile: boolean): Readonly<{ pw: number; ph: number }> {
  return { pw: Math.max(1, w - AXIS_W - (profile ? PROFILE_W : 0)), ph: Math.max(1, h - FOOT_H) };
}

const fmt = (size: number, price: number, units: 'coin' | 'usd'): string => compactSize(units === 'usd' ? size * price : size);

/** Draws the footprint; returns what the pointer is over. */
export function drawClusters(ctx: CanvasRenderingContext2D, f: FootprintView): ClusterHit | null {
  const { pw, ph } = plotOf(f.w, f.h, f.profile);
  const gstep = f.step * f.factor;
  const yOf = (price: number) => ph / 2 - ((price - f.center) / gstep) * f.rowH;
  const priceAtY = (y: number) => f.center + ((ph / 2 - y) / f.rowH) * gstep;
  const rightOf = (i: number) => pw - RIGHT_ROOM - (i - f.offset) * f.colW;
  ctx.clearRect(0, 0, f.w, f.h);
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;

  const firstCol = Math.max(0, Math.floor(f.offset - RIGHT_ROOM / f.colW) - 1);
  const lastCol = Math.ceil(f.offset + pw / f.colW) + 1;
  const visible: { i: number; start: number; x0: number; x1: number; candle: FootprintCandle | null; history: HistoryCandle | null }[] = [];
  for (let i = firstCol; i <= lastCol; i += 1) {
    const x1 = rightOf(i);
    const x0 = x1 - f.colW;
    if (x1 < 0 || x0 > pw) continue;
    const start = f.nowStart - i * f.frameMs;
    const candle = f.candleAt(start);
    visible.push({ i, start, x0, x1, candle, history: candle ? null : f.historyAt(start) });
  }

  const fontSize = Math.max(9, Math.min(12, Math.floor(f.rowH * 0.72)));
  const words = f.rowH >= 11;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, pw, ph);
  ctx.clip();

  /* Level lines when the rows are tall enough to tell apart; a stretch the stream may have missed, hatched. */
  if (f.rowH >= 8) {
    ctx.strokeStyle = 'rgba(238, 241, 255, 0.035)';
    const top = Math.floor(priceAtY(0) / gstep + 1e-9) + 1;
    const bottom = Math.floor(priceAtY(ph) / gstep + 1e-9);
    ctx.beginPath();
    for (let k = bottom; k <= top; k += 1) {
      const y = Math.round(yOf(k * gstep)) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(pw, y);
    }
    ctx.stroke();
  }
  for (const gap of f.gaps) {
    const i0 = (f.nowStart - Math.floor(gap.from / f.frameMs) * f.frameMs) / f.frameMs;
    const i1 = (f.nowStart - Math.floor(gap.to / f.frameMs) * f.frameMs) / f.frameMs;
    const x0 = rightOf(i0) - f.colW;
    const x1 = rightOf(i1);
    if (x1 < 0 || x0 > pw) continue;
    ctx.fillStyle = 'rgba(153, 69, 255, 0.07)';
    ctx.fillRect(x0, 0, x1 - x0, ph);
  }

  for (const col of visible) {
    ctx.strokeStyle = LINE;
    ctx.beginPath();
    ctx.moveTo(Math.round(col.x0) + 0.5, 0);
    ctx.lineTo(Math.round(col.x0) + 0.5, ph);
    ctx.stroke();
    if (col.candle) drawCandle(ctx, f, col.candle, col.x0, col.x1, yOf, fontSize, words);
    else if (col.history) drawHistory(ctx, f, col.history, col.x0, col.x1, yOf);
    if (col.candle && f.wholeFrom !== null && col.candle.start < f.wholeFrom) {
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(238, 241, 255, 0.28)';
      ctx.strokeRect(col.x0 + 1.5, 1.5, col.x1 - col.x0 - 3, ph - 3);
      ctx.setLineDash([]);
      if (col.x1 - col.x0 >= 56) {
        /* On a dark pill at the top: readable over the cells it may cross. */
        ctx.font = `600 10px ${f.face}`;
        ctx.textAlign = 'center';
        const cx = (col.x0 + col.x1) / 2;
        const width = ctx.measureText(f.labels.partial).width + 12;
        ctx.fillStyle = 'rgba(11, 10, 20, 0.9)';
        ctx.beginPath();
        ctx.roundRect(cx - width / 2, 4, width, 16, 8);
        ctx.fill();
        ctx.fillStyle = DIM;
        ctx.fillText(f.labels.partial, cx, 12.5);
      }
    }
  }

  /* The last price across the candles. */
  if (f.last) {
    const y = Math.round(yOf(f.last.price)) + 0.5;
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = withAlpha(f.last.up ? f.buy : f.sell, 0.6);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(pw, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* Under the pointer: the column and the level. */
  let hit: ClusterHit | null = null;
  const p = f.pointer;
  if (p && p.x >= 0 && p.x <= pw && p.y >= 0 && p.y <= ph) {
    const col = visible.find((c) => p.x >= c.x0 && p.x < c.x1) ?? null;
    const price = priceAtY(p.y);
    const key = Math.floor(price / gstep + 1e-9);
    ctx.fillStyle = 'rgba(238, 241, 255, 0.045)';
    if (col) ctx.fillRect(col.x0, 0, col.x1 - col.x0, ph);
    const yTop = yOf((key + 1) * gstep);
    ctx.fillRect(0, yTop, pw, f.rowH);
    const level = col?.candle ? (drawnOf(col.candle, f.factor, f.ratio, f.minImbalance).levels.get(key) ?? null) : null;
    if (col) hit = { start: col.start, candle: col.candle, history: col.history, price: levelPrice(key, gstep), level };
  }
  ctx.restore();

  drawFooter(ctx, f, visible, pw, ph);
  if (f.profile) drawProfile(ctx, f, visible, pw, ph, yOf);
  drawAxis(ctx, f, pw, ph, yOf, priceAtY, hit);
  return hit;
}

function drawCandle(ctx: CanvasRenderingContext2D, f: FootprintView, candle: FootprintCandle, x0: number, x1: number, yOf: (p: number) => number, fontSize: number, words: boolean): void {
  const gstep = f.step * f.factor;
  const d = drawnOf(candle, f.factor, f.ratio, f.minImbalance);
  const cx0 = x0 + BAR_W + 1;
  const cx1 = x1 - 2;
  const cw = cx1 - cx0;
  const mid = (cx0 + cx1) / 2;
  const showWords = words && cw >= 34;
  ctx.font = `500 ${fontSize}px ${f.face}`;
  for (const [key, level] of d.levels) {
    const yTop = yOf((key + 1) * gstep);
    if (yTop > f.h || yTop + f.rowH < 0) continue;
    const h = Math.max(1, f.rowH - 1);
    const price = (key + 0.5) * gstep;
    const imb = d.imbalances.get(key);
    if (f.mode === 'bidask') {
      ctx.fillStyle = withAlpha(f.sell, 0.06 + (0.5 * level.sell) / Math.max(d.mostSide, 1e-12));
      ctx.fillRect(cx0, yTop, cw / 2, h);
      ctx.fillStyle = withAlpha(f.buy, 0.06 + (0.5 * level.buy) / Math.max(d.mostSide, 1e-12));
      ctx.fillRect(mid, yTop, cw / 2, h);
    } else if (f.mode === 'delta') {
      const delta = level.buy - level.sell;
      ctx.fillStyle = withAlpha(delta >= 0 ? f.buy : f.sell, 0.06 + (0.55 * Math.abs(delta)) / Math.max(d.mostDelta, 1e-12));
      ctx.fillRect(cx0, yTop, cw, h);
    } else {
      ctx.fillStyle = `rgba(238, 241, 255, ${0.04 + (0.3 * (level.buy + level.sell)) / Math.max(d.most, 1e-12)})`;
      ctx.fillRect(cx0, yTop, cw, h);
    }
    /* An imbalance with no words: a mark at the edge of its side. */
    if (imb && !showWords) {
      if (imb.sell) {
        ctx.fillStyle = f.sell;
        ctx.fillRect(cx0, yTop, 2, h);
      }
      if (imb.buy) {
        ctx.fillStyle = f.buy;
        ctx.fillRect(cx1 - 2, yTop, 2, h);
      }
    }
    if (showWords) {
      const y = yTop + h / 2 + 0.5;
      if (f.mode === 'bidask') {
        ctx.font = `${imb?.sell ? 700 : 500} ${fontSize}px ${f.face}`;
        ctx.fillStyle = imb?.sell ? f.sell : DIM;
        ctx.textAlign = 'right';
        ctx.fillText(fmt(level.sell, price, f.units), mid - 4, y);
        ctx.font = `${imb?.buy ? 700 : 500} ${fontSize}px ${f.face}`;
        ctx.fillStyle = imb?.buy ? f.buy : DIM;
        ctx.textAlign = 'left';
        ctx.fillText(fmt(level.buy, price, f.units), mid + 4, y);
        ctx.fillStyle = GHOST;
        ctx.textAlign = 'center';
        ctx.font = `500 ${fontSize - 2}px ${f.face}`;
        ctx.fillText('×', mid, y);
      } else if (f.mode === 'delta') {
        const delta = level.buy - level.sell;
        ctx.font = `${imb ? 700 : 500} ${fontSize}px ${f.face}`;
        ctx.fillStyle = imb ? (delta >= 0 ? f.buy : f.sell) : delta >= 0 ? withAlpha(f.buy, 0.9) : withAlpha(f.sell, 0.9);
        ctx.textAlign = 'center';
        ctx.fillText(`${delta > 0 ? '+' : ''}${fmt(delta, price, f.units)}`, mid, y);
      } else {
        ctx.font = `${imb ? 700 : 500} ${fontSize}px ${f.face}`;
        ctx.fillStyle = imb?.buy && !imb.sell ? f.buy : imb?.sell && !imb.buy ? f.sell : TEXT;
        ctx.textAlign = 'center';
        ctx.fillText(fmt(level.buy + level.sell, price, f.units), mid, y);
      }
    }
    if (key === d.poc) {
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx0 + 0.5, yTop + 0.5, cw - 1, h - 1);
    }
  }
  /* Three imbalances or more in a row: a bar at the column's edge on their side. */
  for (const stack of d.stacks) {
    const yTop = yOf((stack.to + 1) * gstep);
    const yBottom = yOf(stack.from * gstep);
    ctx.fillStyle = stack.side === 'buy' ? f.buy : f.sell;
    ctx.fillRect(stack.side === 'buy' ? x1 - 2 : cx0 - 2, yTop, 2, yBottom - yTop);
  }
  /* Open, high, low and close on a thin bar at the left. */
  const up = candle.close >= candle.open;
  const color = up ? f.buy : f.sell;
  const bx = x0 + 3;
  ctx.fillStyle = withAlpha(color, 0.7);
  ctx.fillRect(bx + 1, yOf(candle.high), 1, Math.max(1, yOf(candle.low) - yOf(candle.high)));
  const top = yOf(Math.max(candle.open, candle.close));
  const bottom = yOf(Math.min(candle.open, candle.close));
  ctx.fillStyle = color;
  ctx.fillRect(bx, top, 3, Math.max(1, bottom - top));
}

function drawHistory(ctx: CanvasRenderingContext2D, f: FootprintView, c: HistoryCandle, x0: number, x1: number, yOf: (p: number) => number): void {
  const up = c.close >= c.open;
  const color = up ? f.buy : f.sell;
  const cx = (x0 + x1) / 2;
  const bw = Math.max(3, Math.min(14, (x1 - x0) * 0.35));
  ctx.fillStyle = withAlpha(color, 0.45);
  ctx.fillRect(Math.round(cx) - 0.5, yOf(c.high), 1, Math.max(1, yOf(c.low) - yOf(c.high)));
  const top = yOf(Math.max(c.open, c.close));
  const bottom = yOf(Math.min(c.open, c.close));
  ctx.fillStyle = withAlpha(color, 0.28);
  ctx.strokeStyle = withAlpha(color, 0.6);
  ctx.fillRect(cx - bw / 2, top, bw, Math.max(1, bottom - top));
  ctx.strokeRect(cx - bw / 2 + 0.5, top + 0.5, bw - 1, Math.max(1, bottom - top) - 1);
}

function drawFooter(ctx: CanvasRenderingContext2D, f: FootprintView, visible: readonly { i: number; start: number; x0: number; x1: number; candle: FootprintCandle | null; history: HistoryCandle | null }[], pw: number, ph: number): void {
  ctx.fillStyle = 'rgba(6, 5, 12, 0.6)';
  ctx.fillRect(0, ph, f.w, f.h - ph);
  ctx.strokeStyle = GHOST;
  ctx.beginPath();
  ctx.moveTo(0, ph + 0.5);
  ctx.lineTo(f.w, ph + 0.5);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, ph, pw, f.h - ph);
  ctx.clip();
  const every = Math.max(1, Math.ceil(64 / f.colW));
  const seconds = f.frameMs < 60_000;
  ctx.font = `500 10px ${f.face}`;
  ctx.textAlign = 'center';
  for (const col of visible) {
    const cx = (col.x0 + col.x1) / 2;
    const room = col.x1 - col.x0 >= 26;
    const ref = col.candle?.close ?? col.history?.close ?? 0;
    if (room && col.candle) {
      ctx.fillStyle = DIM;
      ctx.fillText(fmt(col.candle.buy + col.candle.sell, ref, f.units), cx, ph + ROW_FOOT / 2 + 1);
      const delta = col.candle.buy - col.candle.sell;
      ctx.fillStyle = delta >= 0 ? f.buy : f.sell;
      ctx.fillText(`${delta > 0 ? '+' : ''}${fmt(delta, ref, f.units)}`, cx, ph + ROW_FOOT * 1.5 + 1);
    } else if (room && col.history) {
      ctx.fillStyle = FAINT;
      ctx.fillText(col.history.volume === null ? '—' : fmt(col.history.volume, ref, f.units), cx, ph + ROW_FOOT / 2 + 1);
      ctx.fillText('—', cx, ph + ROW_FOOT * 1.5 + 1);
    }
    if (col.i % every === 0) {
      ctx.fillStyle = FAINT;
      ctx.fillText(clockText(col.start, seconds), cx, ph + ROW_FOOT * 2 + 9);
    }
  }
  ctx.restore();
  ctx.fillStyle = FAINT;
  ctx.textAlign = 'left';
  ctx.font = `600 10px ${f.face}`;
  const x = f.w - AXIS_W + 6;
  ctx.fillText(f.labels.vol, x, ph + ROW_FOOT / 2 + 1);
  ctx.fillText(f.labels.delta, x, ph + ROW_FOOT * 1.5 + 1);
}

function drawProfile(ctx: CanvasRenderingContext2D, f: FootprintView, visible: readonly { candle: FootprintCandle | null }[], pw: number, ph: number, yOf: (p: number) => number): void {
  const gstep = f.step * f.factor;
  const x0 = pw + 1;
  const width = PROFILE_W - 6;
  ctx.fillStyle = 'rgba(6, 5, 12, 0.35)';
  ctx.fillRect(pw, 0, PROFILE_W, ph);
  ctx.strokeStyle = GHOST;
  ctx.beginPath();
  ctx.moveTo(pw + 0.5, 0);
  ctx.lineTo(pw + 0.5, ph);
  ctx.stroke();
  const candles = visible.map((c) => c.candle).filter((c): c is FootprintCandle => c !== null);
  if (!candles.length) return;
  const profile = profileOf(candles, f.factor);
  const area = valueAreaOf(profile, 0.7);
  let most = 0;
  for (const l of profile.values()) most = Math.max(most, l.buy + l.sell);
  if (!(most > 0)) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(pw, 0, PROFILE_W, ph);
  ctx.clip();
  if (area) {
    const top = yOf((area.high + 1) * gstep);
    const bottom = yOf(area.low * gstep);
    ctx.fillStyle = 'rgba(153, 69, 255, 0.1)';
    ctx.fillRect(x0, top, PROFILE_W - 1, bottom - top);
  }
  const h = Math.max(1, f.rowH - 1);
  for (const [key, l] of profile) {
    const yTop = yOf((key + 1) * gstep);
    if (yTop > ph || yTop + f.rowH < 0) continue;
    const sellW = (l.sell / most) * width;
    const buyW = (l.buy / most) * width;
    ctx.fillStyle = withAlpha(f.sell, 0.55);
    ctx.fillRect(x0 + 2, yTop, sellW, h);
    ctx.fillStyle = withAlpha(f.buy, 0.55);
    ctx.fillRect(x0 + 2 + sellW, yTop, buyW, h);
    if (area && key === area.poc) {
      ctx.strokeStyle = AMBER;
      ctx.strokeRect(x0 + 1.5, yTop + 0.5, sellW + buyW + 1, h - 1);
    }
  }
  ctx.restore();
}

function drawAxis(ctx: CanvasRenderingContext2D, f: FootprintView, pw: number, ph: number, yOf: (p: number) => number, priceAtY: (y: number) => number, hit: ClusterHit | null): void {
  const ax = f.w - AXIS_W;
  const gstep = f.step * f.factor;
  ctx.strokeStyle = GHOST;
  ctx.beginPath();
  ctx.moveTo(ax + 0.5, 0);
  ctx.lineTo(ax + 0.5, ph);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(ax, 0, AXIS_W, ph);
  ctx.clip();
  ctx.font = `500 11px ${f.face}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = FAINT;
  const decimals = Math.max(f.decimals, gstep < 1 ? Math.ceil(-Math.log10(gstep) - 1e-9) : 0);
  if (f.rowH >= 14) {
    const top = Math.floor(priceAtY(0) / gstep + 1e-9) + 1;
    const bottom = Math.floor(priceAtY(ph) / gstep + 1e-9);
    for (let k = bottom; k <= top; k += 1) {
      const y = yOf((k + 0.5) * gstep);
      if (y >= 7 && y <= ph - 7) ctx.fillText(priceText(levelPrice(k, gstep), decimals), ax + 6, y + 0.5);
    }
  } else {
    const ticks = priceTicks(priceAtY(ph), priceAtY(0), Math.max(2, Math.floor(ph / 40)));
    for (const p of ticks.ticks) {
      const y = yOf(p);
      if (y >= 7 && y <= ph - 7) ctx.fillText(priceText(p, decimals), ax + 6, y + 0.5);
    }
  }
  if (f.last) {
    const y = yOf(f.last.price);
    ctx.fillStyle = f.last.up ? f.buy : f.sell;
    ctx.fillRect(ax + 1, y - 9, AXIS_W - 1, 18);
    ctx.fillStyle = INK;
    ctx.font = `700 11px ${f.face}`;
    ctx.fillText(priceText(f.last.price, f.decimals), ax + 5, y + 0.5);
  }
  if (hit) {
    const y = yOf(hit.price + gstep / 2);
    ctx.fillStyle = '#241a3a';
    ctx.fillRect(ax + 1, y - 9, AXIS_W - 1, 18);
    ctx.fillStyle = TEXT;
    ctx.font = `600 11px ${f.face}`;
    ctx.fillText(priceText(hit.price, decimals), ax + 5, y + 0.5);
  }
  ctx.restore();
}
