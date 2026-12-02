import type { DomSide } from '@/engine/dom';
import type { ProMine, RowStop, Step, Traded } from '@/engine/prodom';
import { rowChip, rowText } from '@/engine/prodom';
import {
  PULL_STACK_DECAY_MS,
  detectImbalances,
  formatWallAge,
  type HeatmapSlice,
  type PullStackEntry,
  type WallInfo,
} from '@/engine/prodom-flow';
import type { Placed } from '@/lib/prodom/layout';
import type { ClusterCell } from '@/lib/prodom/settings';
import { resolvePalette, type DomPalette } from '@/lib/prodom/themes';

/**
 * Pro scalper order book canvas renderer (RXN Pro Desk v3):
 * 60–120 FPS single-pass 2D Canvas instrument:
 *   [Clusters (Volume / Bid×Ask / Delta / Imbalance + configurable Imbalance ratio + POC + Delta Footer)]
 *   [Session Volume] [Delta]
 *   [Smart Tape of non-overlapping glowing circles + Rolling DOM Liquidity Heatmap]
 *   [Pull & Stack live delta]
 *   [My Orders, Stops, TP/SL & Draggable Signal Levels] [Book Depth + 3-Tier Walls + Lifetime & Eating Bar] [Price + PnL Corridor]
 *
 * Bulletproof at ANY width (from 60px ultra-narrow multi-DOM strips to ultrawide monitors): every text, rect,
 * gradient and rounded badge clamps cleanly to positive dimensions with zero clipping errors.
 * Pure rendering: reads no stores, makes no network calls, and follows the active `DomPalette`.
 */

export type StopMark = RowStop;

export type TapeDot = Readonly<{ key: number; side: DomSide; worth: number; time: number }>;
export type HoverAct = Readonly<{ button: 'left' | 'right'; tone: 'buy' | 'sell' | 'quiet'; text: string }>;

export type SignalLevelMark = Readonly<{
  id: string;
  key: number;
  label?: string;
  color?: string;
  push?: boolean;
  hovered?: boolean;
  dragging?: boolean;
}>;

export type DragGhost = Readonly<{
  kind: 'limit' | 'sl' | 'tp' | 'stop' | 'level' | 'bracket-tp' | 'bracket-sl';
  fromKey: number;
  dropKey: number;
  badge: string;
  detail: string;
  color: string;
}>;

export type Frame = Readonly<{
  width: number;
  height: number;
  dpr: number;
  rowHeight: number;
  fontScale?: number;
  showGrid?: boolean;
  showSpread?: boolean;
  showPoc?: boolean;
  imbalanceRatio?: number;
  tapeHideSmall?: boolean;
  watchOnly?: boolean;
  topKey: number;
  rows: number;
  step: Step;
  columns: readonly Placed[];
  bids: ReadonlyMap<number, number>;
  asks: ReadonlyMap<number, number>;
  fullBook: number;
  bigOne: number;
  bigTwo: number;
  bidKey: number | null;
  askKey: number | null;
  spreadTag?: string | null;
  session: ReadonlyMap<number, Traded>;
  maxSession: number;
  cluster: ReadonlyMap<number, Traded>;
  maxDelta: number;
  tape: readonly TapeDot[];
  hidePrint: number;
  bigPrint: number;
  clusterCols: readonly ReadonlyMap<number, Traded>[];
  clusterStarts: readonly number[];
  clusterEstimated?: readonly boolean[];
  clusterCell: ClusterCell;
  deepBids: ReadonlyMap<number, number>;
  deepAsks: ReadonlyMap<number, number>;
  deepSpan: number;
  signals: ReadonlyMap<number, number>;
  signalMs: number;
  pullStack?: ReadonlyMap<number, PullStackEntry>;
  walls?: ReadonlyMap<number, WallInfo>;
  wallMeta?: boolean;
  heatmapSlices?: readonly HeatmapSlice[];
  signalLevels?: readonly SignalLevelMark[];
  nowMs?: number;
  mine: ReadonlyMap<number, ProMine>;
  stops: ReadonlyMap<number, readonly StopMark[]>;
  entryKey: number | null;
  entryPrice: number | null;
  positionSize: number;
  liquidationKey: number | null;
  hoverKey: number | null;
  hoverColumn: string | null;
  hoverTag: string | null;
  hoverActs: readonly HoverAct[];
  edgeX: number | null;
  dragFrom: number | null;
  dropKey: number | null;
  dragSide: DomSide | null;
  dragGhost?: DragGhost | null;
  lastKey: number | null;
  lastSide: DomSide | null;
  lastAgoMs: number;
  flashes: ReadonlyMap<number, boolean>;
  unit: 'usd' | 'coin';
  faded: boolean;
  figures: string;
  size: (value: number) => string;
  number: (value: number) => string;
  palette?: DomPalette;
}>;

const WHITE = '#ffffff';

/** A colour with an alpha: `#rrggbb` → `rgba(…)`. Safe fallback for non-hex inputs. */
export function alpha(hex: string, a: number): string {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(a) ? a : 1));
  if (!hex || hex[0] !== '#' || hex.length < 7) return `rgba(255, 255, 255, ${clamped})`;
  const n = Number.parseInt(hex.slice(1, 7), 16);
  if (!Number.isFinite(n)) return `rgba(255, 255, 255, ${clamped})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${clamped})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): boolean {
  if (!(w > 0) || !(h > 0)) return false;
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
  return true;
}

/** Guarded `fillText`: skips drawing when `maxWidth <= 2` so narrow columns never produce broken canvas output. */
function safeText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth?: number): void {
  if (maxWidth !== undefined) {
    if (!(maxWidth > 2)) return;
    ctx.fillText(text, x, y, maxWidth);
    return;
  }
  ctx.fillText(text, x, y);
}

/** The figures' size for a row height & font scale, px. */
export function figureSize(rowHeight: number, fontScale = 1): number {
  const base = Math.max(9.5, Math.min(14, Math.round(rowHeight * 0.74 * 2) / 2));
  return Math.max(8, Math.min(17, Math.round(base * fontScale * 2) / 2));
}

export function drawFrame(ctx: CanvasRenderingContext2D, f: Frame): void {
  const P = f.palette ?? resolvePalette('obsidian');
  const { rowHeight: rh, width, height } = f;
  if (!(width > 0) || !(height > 0)) return;
  const nowMs = f.nowMs ?? Date.now();
  const showGrid = f.showGrid !== false;
  const showSpread = f.showSpread !== false;
  const showPoc = f.showPoc !== false;
  const imbRatio = f.imbalanceRatio ?? 3;
  const hideSmall = f.tapeHideSmall === true;

  ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, width, height);

  const col = (key: string) => {
    const found = f.columns.find((c) => c.key === key);
    return found && found.w > 0 ? found : null;
  };
  const bookCol = col('book');
  const priceCol = col('price');
  const ordersCol = col('orders');
  const pullCol = col('pullStack');
  const volCol = col('volume');
  const deltaCol = col('delta');
  const tapeCol = col('tape');
  const clustersCol = col('clusters');

  const ladder = bookCol ?? priceCol;
  const ladderX = ladder ? ladder.x : width;
  const stripX = pullCol ? Math.min(pullCol.x, ordersCol ? ordersCol.x : ladderX) : ordersCol ? Math.min(ordersCol.x, ladderX) : ladderX;
  const rawSize = figureSize(rh, f.fontScale ?? 1);
  /* Gently tighten typography on ultra-narrow multi-DOM strips so full price & size numbers stay crystal clear. */
  const narrowScale = priceCol && priceCol.w < 54 ? Math.max(0.76, priceCol.w / 56) : 1;
  const size = Math.max(8, Math.round(rawSize * narrowScale * 2) / 2);
  const font = (weight: number, px = size) => `${weight} ${Math.max(7.5, px)}px ${f.figures}`;
  ctx.textBaseline = 'middle';

  const priceAt = (key: number) => (key * f.step.units) / 10 ** f.step.decimals;
  const worth = (coins: number, key: number) => (f.unit === 'usd' ? coins * priceAt(key) : coins);
  const bottom = Math.min(height, f.rows * rh);
  const rowY = (key: number | null) => {
    if (key === null) return null;
    const i = f.topKey - key;
    return i >= 0 && i < f.rows ? i : null;
  };

  /* Cluster column stats: peak cell (POC), net delta, and diagonal imbalances per candle. */
  const clusterStats = f.clusterCols.map((rowsOf) => {
    let most = 0;
    let totalVol = 0;
    let netDelta = 0;
    for (let k = f.topKey; k > f.topKey - f.rows; k -= 1) {
      const c = rowsOf.get(k);
      if (!c) continue;
      const w = worth(c.buy + c.sell, k);
      most = Math.max(most, w);
    }
    for (const [k, c] of rowsOf) {
      totalVol += worth(c.buy + c.sell, k);
      netDelta += worth(c.buy - c.sell, k);
    }
    const imbalances = f.clusterCell === 'imbalance' ? detectImbalances(rowsOf, imbRatio, 0) : null;
    return { most: most || 1, totalVol, netDelta, imbalances };
  });

  /* 1. Ladder row grounds & rhythmic price grid (minor every 10, major every 50). */
  for (let i = 0; i < f.rows; i += 1) {
    const key = f.topKey - i;
    const y = i * rh;
    if (y > height) break;
    const isAsk = f.askKey !== null && key >= f.askKey;
    const isBid = f.bidKey !== null && key <= f.bidKey;
    if (ladder) {
      ctx.fillStyle = isAsk ? P.groundAsk : isBid ? P.groundBid : P.groundSpread;
      ctx.fillRect(ladderX, y, Math.max(0, width - ladderX), rh);
      if (priceCol && (isAsk || isBid)) {
        ctx.fillStyle = isAsk ? P.priceAsk : P.priceBid;
        ctx.fillRect(priceCol.x, y, priceCol.w, rh);
      }
    }
    if (showGrid && key % 10 === 0) {
      const firm = key % 50 === 0;
      ctx.fillStyle = firm ? P.gridMajor : P.gridMinor;
      ctx.fillRect(0, y, width, 1);
    }
  }

  /* 2. Rolling Mini DOM Liquidity Heatmap behind the tape. */
  if (tapeCol && tapeCol.w >= 24 && f.heatmapSlices && f.heatmapSlices.length > 1) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(tapeCol.x, 0, tapeCol.w, bottom);
    ctx.clip();
    const slices = f.heatmapSlices;
    const sliceW = Math.max(2, tapeCol.w / Math.max(30, slices.length));
    const maxHeat = Math.max(1e-12, f.fullBook * 1.4);
    for (let sIdx = slices.length - 1; sIdx >= 0; sIdx -= 1) {
      const sl = slices[sIdx]!;
      const ageIdx = slices.length - 1 - sIdx;
      const sx = tapeCol.x + tapeCol.w - (ageIdx + 1) * sliceW;
      if (sx + sliceW < tapeCol.x) break;
      const ageFade = Math.max(0.2, 1 - ageIdx / Math.max(30, slices.length));
      for (const [k, sz] of sl.asks) {
        const ry = rowY(k);
        if (ry === null) continue;
        const ratio = Math.min(1, worth(sz, k) / maxHeat);
        if (ratio < 0.14) continue;
        ctx.fillStyle = ratio >= 0.85 ? alpha(P.wall1, 0.24 * ageFade) : alpha(P.sell, (0.04 + ratio * 0.18) * ageFade);
        ctx.fillRect(sx, ry * rh, sliceW + 0.5, rh);
      }
      for (const [k, sz] of sl.bids) {
        const ry = rowY(k);
        if (ry === null) continue;
        const ratio = Math.min(1, worth(sz, k) / maxHeat);
        if (ratio < 0.14) continue;
        ctx.fillStyle = ratio >= 0.85 ? alpha(P.wall1, 0.24 * ageFade) : alpha(P.buy, (0.04 + ratio * 0.18) * ageFade);
        ctx.fillRect(sx, ry * rh, sliceW + 0.5, rh);
      }
    }
    ctx.restore();
  }

  /* 3. Hover crosshair highlight. */
  if (f.hoverKey !== null) {
    const i = rowY(f.hoverKey);
    if (i !== null) {
      ctx.fillStyle = P.hoverRow;
      ctx.fillRect(0, i * rh, ladderX, rh);
      ctx.fillStyle = P.hoverLadder;
      ctx.fillRect(ladderX, i * rh, Math.max(0, width - ladderX), rh);
    }
  }

  /* 4. Deeper book past the venue's 20 levels: stitched smoothly with subtle stepped dividers. */
  if (bookCol && bookCol.w >= 12) {
    const span = Math.max(1, Math.round(f.deepSpan));
    let askEnd = -Infinity;
    let bidEnd = Infinity;
    for (const k of f.asks.keys()) askEnd = Math.max(askEnd, k);
    for (const k of f.bids.keys()) bidEnd = Math.min(bidEnd, k);
    const padR = bookCol.w < 46 ? 3 : 6;
    const block = (key: number, coins: number, side: DomSide) => {
      const hi = side === 'sell' ? key : Math.min(key + span - 1, bidEnd - 1);
      const lo = side === 'sell' ? Math.max(key - span + 1, askEnd + 1) : key;
      if (hi < lo) return;
      const y0 = Math.max(0, (f.topKey - hi) * rh);
      const y1 = Math.min(bottom, (f.topKey - lo + 1) * rh);
      if (y1 <= y0) return;
      const w = worth(coins, key);
      const held = hi - lo + 1;
      const share = Math.min(1, w / Math.max(1e-12, f.fullBook * Math.sqrt(held)));
      const bw = Math.max(2, share * bookCol.w);
      const big = w >= f.bigOne * Math.sqrt(held);
      ctx.globalAlpha = f.faded ? 0.4 : 1;
      ctx.fillStyle = big
        ? alpha(P.wall1, 0.28)
        : side === 'sell'
          ? alpha(P.sell, P.barAskAlpha * 0.62)
          : alpha(P.buy, P.barBidAlpha * 0.62);
      ctx.fillRect(bookCol.x + bookCol.w - bw, y0 + 0.5, bw, Math.max(0, y1 - y0 - 1));
      ctx.fillStyle = alpha(side === 'sell' ? P.sell : P.buy, 0.22);
      ctx.fillRect(bookCol.x, y0, bookCol.w, 1);
      const labelY = Math.round((y0 + y1) / 2) + 0.5;
      ctx.font = font(big ? 700 : 550);
      ctx.fillStyle = big ? P.wall1 : P.textMuted;
      ctx.textAlign = 'right';
      safeText(ctx, f.size(w), bookCol.x + bookCol.w - padR, labelY, bookCol.w - padR - 3);
      ctx.globalAlpha = 1;
    };
    for (const [k, v] of f.deepAsks) block(k, v, 'sell');
    for (const [k, v] of f.deepBids) block(k, v, 'buy');
  }

  /* 5. Row-by-row ladder, Pull & Stack, Volume, Delta, Clusters, My Orders. */
  const clusterFootH = clustersCol && f.clusterCols.length ? rh * 2 + 2 : 0;
  const bookPadR = bookCol && bookCol.w < 46 ? 3 : 6;
  const pricePadR = priceCol && priceCol.w < 48 ? 3 : 6;

  for (let i = 0; i < f.rows; i += 1) {
    const key = f.topKey - i;
    const y = i * rh;
    if (y > height) break;
    const mid = y + rh / 2 + 0.5;
    const isAsk = f.askKey !== null && key >= f.askKey;
    const isBid = f.bidKey !== null && key <= f.bidKey;
    const best = key === f.bidKey || key === f.askKey;
    const round = key % 10 === 0;
    const flash = f.flashes.get(key);
    if (flash !== undefined) {
      ctx.fillStyle = flash ? alpha(P.orders, 0.22) : alpha(P.sell, 0.36);
      ctx.fillRect(0, y, width, rh);
    }
    if (best && ladder) {
      ctx.fillStyle = key === f.askKey ? P.bestAsk : P.bestBid;
      ctx.fillRect(ladderX, y, Math.max(0, width - ladderX), rh);
    }

    /* Depth Size cell + 3-Tier Density Highlighting + Wall Lifetime & Eating Bar */
    const coins = f.asks.get(key) ?? f.bids.get(key);
    if (bookCol && coins !== undefined) {
      ctx.globalAlpha = f.faded ? 0.45 : 1;
      const w = worth(coins, key);
      const sell = f.asks.has(key);
      const right = bookCol.x + bookCol.w;
      const wall = f.wallMeta ? f.walls?.get(key) : undefined;
      ctx.textAlign = 'right';
      if (w >= f.bigTwo) {
        ctx.fillStyle = P.wall2;
        ctx.fillRect(bookCol.x, y, bookCol.w, rh);
        ctx.fillStyle = P.wall2Ink;
        ctx.font = font(750);
      } else {
        const bw = Math.max(2, Math.min(1, w / Math.max(1e-12, f.fullBook)) * bookCol.w);
        const big = w >= f.bigOne;
        ctx.fillStyle = big
          ? alpha(P.wall1, P.light ? 0.32 : 0.42)
          : best
            ? 'rgba(255, 255, 255, 0.22)'
            : sell
              ? alpha(P.sell, P.barAskAlpha)
              : alpha(P.buy, P.barBidAlpha);
        ctx.fillRect(right - bw, y + 1, bw, Math.max(1, rh - 2));
        if (big) {
          ctx.fillStyle = P.wall1;
          ctx.fillRect(bookCol.x, y + 1, Math.min(2.5, bookCol.w), Math.max(1, rh - 2));
        }
        ctx.fillStyle = big ? (P.light ? P.figure : '#fff7dc') : best ? WHITE : P.figure;
        ctx.font = font(best || big ? 700 : 550);
      }
      const showWallAge = Boolean(wall && bookCol.w >= 72);
      safeText(ctx, f.size(w), right - bookPadR, mid, bookCol.w - (showWallAge ? 30 : bookPadR + 3));

      if (wall && bookCol.w >= 64) {
        if (showWallAge && wall.ageMs >= 2_000) {
          ctx.font = font(600, Math.max(8, size - 2.5));
          ctx.textAlign = 'left';
          ctx.fillStyle = w >= f.bigTwo ? alpha(P.wall2Ink, 0.78) : alpha(P.wall1, 0.9);
          safeText(ctx, formatWallAge(wall.ageMs), bookCol.x + 4, mid, 24);
        }
        if (wall.eatenPct >= 5 && bookCol.w > 8) {
          const remain = Math.max(0, 1 - wall.eatenPct / 100);
          ctx.fillStyle = w >= f.bigTwo ? alpha(P.wall2Ink, 0.28) : alpha(P.bg, 0.55);
          ctx.fillRect(bookCol.x + 2, y + rh - 2.5, bookCol.w - 4, 2);
          ctx.fillStyle = w >= f.bigTwo ? P.wall2Ink : P.wall1;
          ctx.fillRect(bookCol.x + 2, y + rh - 2.5, (bookCol.w - 4) * remain, 2);
        }
      }
      ctx.globalAlpha = 1;
    }

    /* Price column */
    if (priceCol) {
      ctx.textAlign = 'right';
      ctx.font = font(best ? 750 : round ? 700 : 500);
      ctx.fillStyle = best
        ? WHITE
        : isAsk
          ? round
            ? P.priceRound
            : P.priceAskText
          : isBid
            ? round
              ? P.priceRound
              : P.priceBidText
            : P.priceSpread;
      safeText(ctx, rowText(key, f.step), priceCol.x + priceCol.w - pricePadR, mid, priceCol.w - pricePadR - 2);
    }

    /* Pull & Stack live delta column */
    if (pullCol && pullCol.w >= 14 && f.pullStack) {
      const ev = f.pullStack.get(key);
      if (ev) {
        const age = nowMs - ev.at;
        if (age < PULL_STACK_DECAY_MS) {
          const fade = Math.max(0.15, 1 - age / PULL_STACK_DECAY_MS);
          const stacked = ev.delta > 0;
          const dw = worth(Math.abs(ev.delta), key);
          ctx.fillStyle = alpha(stacked ? P.buy : P.sell, 0.14 * fade);
          ctx.fillRect(pullCol.x + 1, y + 1, Math.max(1, pullCol.w - 2), Math.max(1, rh - 2));
          ctx.font = font(650, size - 1.5);
          ctx.textAlign = 'right';
          ctx.fillStyle = alpha(stacked ? P.buy : P.sell, 0.95 * fade);
          safeText(ctx, `${stacked ? '+' : '−'}${f.number(dw)}`, pullCol.x + pullCol.w - 3, mid, pullCol.w - 5);
        }
      }
    }

    /* Session volume column */
    const traded = f.session.get(key);
    if (volCol && volCol.w >= 12 && traded && traded.buy + traded.sell > 0) {
      const total = traded.buy + traded.sell;
      const w = Math.max(1, (worth(total, key) / Math.max(1e-12, f.maxSession)) * Math.max(1, volCol.w - 4));
      const wb = (w * traded.buy) / total;
      ctx.fillStyle = alpha(P.buy, 0.34);
      ctx.fillRect(volCol.x + 2, y + 2, wb, Math.max(1, rh - 4));
      ctx.fillStyle = alpha(P.sell, 0.34);
      ctx.fillRect(volCol.x + 2 + wb, y + 2, Math.max(0, w - wb), Math.max(1, rh - 4));
      ctx.font = font(550, size - 1);
      ctx.fillStyle = P.textMuted;
      ctx.textAlign = 'right';
      safeText(ctx, f.number(worth(total, key)), volCol.x + volCol.w - 4, mid, volCol.w - 6);
    }

    /* Delta column */
    const cl = f.cluster.get(key);
    if (deltaCol && deltaCol.w >= 12 && cl && (cl.buy > 0 || cl.sell > 0)) {
      const delta = cl.buy - cl.sell;
      const half = Math.max(1, deltaCol.w / 2 - 1);
      const w = Math.max(1, (Math.abs(worth(delta, key)) / Math.max(1e-12, f.maxDelta)) * half);
      ctx.fillStyle = alpha(delta >= 0 ? P.buy : P.sell, 0.34);
      ctx.fillRect(delta >= 0 ? deltaCol.x + deltaCol.w / 2 : deltaCol.x + deltaCol.w / 2 - w, y + 2, w, Math.max(1, rh - 4));
      ctx.font = font(650, size - 1);
      ctx.fillStyle = alpha(delta >= 0 ? P.buy : P.sell, 0.95);
      ctx.textAlign = 'center';
      safeText(ctx, `${delta > 0 ? '+' : ''}${f.number(worth(delta, key))}`, deltaCol.x + deltaCol.w / 2, mid, deltaCol.w - 4);
    }

    /* Clusters (Footprint: Volume, Bid×Ask, Delta, Imbalance + POC frame). */
    if (clustersCol && f.clusterCols.length && y + rh <= bottom - clusterFootH) {
      const cw = clustersCol.w / f.clusterCols.length;
      if (cw >= 10) {
        f.clusterCols.forEach((rowsOf, c) => {
          const cell = rowsOf.get(key);
          if (!cell || cell.buy + cell.sell <= 0) return;
          const x = clustersCol.x + c * cw;
          const st = clusterStats[c]!;
          const total = worth(cell.buy + cell.sell, key);
          const share = Math.min(1, total / Math.max(1e-12, st.most));
          const delta = cell.buy - cell.sell;
          const est = f.clusterEstimated?.[c] === true;
          const cellAlphaScale = est ? 0.72 : 1;

          if (f.clusterCell === 'bidAsk') {
            const half = (cw - 2) / 2;
            const sold = worth(cell.sell, key);
            const bought = worth(cell.buy, key);
            ctx.fillStyle = alpha(P.sell, (0.06 + Math.min(1, sold / Math.max(1e-12, st.most)) * 0.44) * cellAlphaScale);
            ctx.fillRect(x + 1, y + 0.5, half, Math.max(1, rh - 1));
            ctx.fillStyle = alpha(P.buy, (0.06 + Math.min(1, bought / Math.max(1e-12, st.most)) * 0.44) * cellAlphaScale);
            ctx.fillRect(x + 1 + half, y + 0.5, half, Math.max(1, rh - 1));
            ctx.font = font(550, size - 1.5);
            ctx.fillStyle = P.figure;
            if (cw >= 58) {
              ctx.textAlign = 'right';
              safeText(ctx, f.number(sold), x + half - 2, mid, half - 3);
              ctx.textAlign = 'left';
              safeText(ctx, f.number(bought), x + half + 3, mid, half - 3);
            } else {
              /* Too narrow for two figures: the two sides stay as their colours, the cell's total between them. */
              ctx.textAlign = 'center';
              safeText(ctx, f.number(total), x + cw / 2, mid, cw - 4);
            }
          } else {
            const imb = st.imbalances?.get(key);
            if (imb) {
              ctx.fillStyle = alpha(imb === 'buy' ? P.buy : P.sell, 0.42 * cellAlphaScale);
              ctx.fillRect(x + 1, y + 0.5, Math.max(1, cw - 2), Math.max(1, rh - 1));
              ctx.strokeStyle = imb === 'buy' ? P.buy : P.sell;
              ctx.lineWidth = 1;
              ctx.strokeRect(x + 1.5, y + 1, Math.max(1, cw - 3), Math.max(1, rh - 2));
            } else {
              ctx.fillStyle = alpha(delta >= 0 ? P.buy : P.sell, (0.06 + share * 0.42) * cellAlphaScale);
              ctx.fillRect(x + 1, y + 0.5, Math.max(1, cw - 2), Math.max(1, rh - 1));
            }
            ctx.font = font(imb || share > 0.5 ? 700 : 500, size - 1.5);
            ctx.textAlign = 'right';
            if (f.clusterCell === 'delta') {
              ctx.fillStyle = alpha(delta >= 0 ? P.buy : P.sell, 0.95);
              safeText(ctx, `${delta > 0 ? '+' : ''}${f.number(worth(delta, key))}`, x + cw - 4, mid, cw - 6);
            } else {
              ctx.fillStyle = imb ? WHITE : share > 0.5 ? (P.light ? P.figure : WHITE) : P.textMuted;
              safeText(ctx, f.number(total), x + cw - 4, mid, cw - 6);
            }
          }
          if (showPoc && total >= st.most * 0.999) {
            ctx.strokeStyle = P.light ? P.figure : 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 1.25;
            ctx.strokeRect(x + 1.25, y + 0.75, Math.max(1, cw - 2.5), Math.max(1, rh - 1.5));
          }
        });
      }
    }

    /* My Orders, Stops (SL/TP/STP) & Entry margin. */
    if (ordersCol && ordersCol.w >= 10) {
      const mine = f.mine.get(key);
      const shown = rowChip(mine, f.stops.get(key) ?? []);
      const chip = shown
        ? shown.kind === 'limit'
          ? { text: f.number(worth(shown.side === 'buy' ? (mine?.buy ?? 0) : (mine?.sell ?? 0), key)), solid: true, accent: P.orders, ink: P.ordersInk, more: shown.more }
          : shown.stop.kind === 'tp'
            ? { text: 'TP', solid: true, accent: P.buy, ink: P.ordersInk, more: shown.more }
            : shown.stop.kind === 'sl'
              ? { text: 'SL', solid: true, accent: P.sell, ink: WHITE, more: shown.more }
              : { text: 'STP', solid: false, accent: P.orders, ink: P.orders, more: shown.more }
        : null;
      const x = ordersCol.x + 2;
      const w = ordersCol.w - 3;
      if (chip && w > 4) {
        if (roundRect(ctx, x, y + 1, w, rh - 2, 3)) {
          if (chip.solid) {
            ctx.fillStyle = chip.accent;
            ctx.fill();
          } else {
            ctx.fillStyle = P.bg;
            ctx.fill();
            ctx.strokeStyle = chip.accent;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
        ctx.fillStyle = chip.ink;
        ctx.font = font(750, size - 1);
        const wide = w >= 40;
        ctx.textAlign = wide ? 'left' : 'center';
        safeText(ctx, chip.more ? `${chip.text}+` : chip.text, wide ? x + 5 : x + w / 2, mid, wide ? w - 16 : w - 4);
        if (wide) {
          ctx.textAlign = 'right';
          safeText(ctx, '×', x + w - 5, mid, 10);
        }
      } else if (f.positionSize !== 0 && key === f.entryKey && w > 4) {
        if (roundRect(ctx, x, y + 1, w, rh - 2, 3)) {
          ctx.fillStyle = P.position;
          ctx.fill();
        }
        ctx.fillStyle = P.ordersInk;
        ctx.font = font(750, size - 1);
        ctx.textAlign = 'center';
        safeText(ctx, f.number(worth(Math.abs(f.positionSize), key)), x + w / 2, mid, w - 4);
      }
    }
  }

  /* 6. Cluster column footers: net delta + candle timestamp. */
  if (clustersCol && f.clusterCols.length) {
    const cw = clustersCol.w / f.clusterCols.length;
    const fy = bottom - clusterFootH;
    ctx.fillStyle = alpha(P.bg, 0.94);
    ctx.fillRect(clustersCol.x, fy, clustersCol.w, clusterFootH);
    ctx.fillStyle = P.divider;
    ctx.fillRect(clustersCol.x, fy, clustersCol.w, 1);
    f.clusterStarts.forEach((start, c) => {
      const x = clustersCol.x + c * cw;
      const st = clusterStats[c]!;
      const est = f.clusterEstimated?.[c] === true;
      const d = new Date(start);
      ctx.font = font(700, Math.max(8, size - 2));
      ctx.textAlign = 'center';
      ctx.fillStyle = st.netDelta >= 0 ? P.buy : P.sell;
      const dTxt = st.totalVol > 0 ? `${st.netDelta >= 0 ? '+' : '−'}${f.number(Math.abs(st.netDelta))}` : '—';
      safeText(ctx, dTxt, x + cw / 2, fy + rh / 2 + 1, cw - 4);
      ctx.font = font(600, Math.max(8, size - 2.2));
      ctx.fillStyle = P.textMuted;
      const ts = `${est ? '~' : ''}${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      safeText(ctx, ts, x + cw / 2, fy + rh * 1.5 + 1, cw - 4);
    });
    ctx.fillStyle = P.divider;
    for (let c = 1; c <= f.clusterCols.length; c += 1) ctx.fillRect(Math.round(clustersCol.x + c * cw), 0, 1, bottom);
  }

  /* 7. Smart Tape: non-overlapping glowing circles with smooth price trace & whale halo. */
  if (tapeCol && tapeCol.w >= 16 && f.tape.length) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(tapeCol.x, 0, tapeCol.w, bottom);
    ctx.clip();
    const most = Math.max(10, Math.min(rh * 1.4, tapeCol.w < 80 ? 15 : 22));
    const least = Math.min(5, most);
    const placed: { x: number; y: number; r: number; dot: TapeDot; small: boolean }[] = [];
    let cursorX = tapeCol.x + tapeCol.w - 8;
    for (let j = f.tape.length - 1; j >= 0; j -= 1) {
      const dot = f.tape[j]!;
      const small = dot.worth < f.hidePrint;
      if (small && hideSmall) continue;
      const r = small ? 2.2 : least + (most - least) * Math.sqrt(Math.min(1, dot.worth / Math.max(1e-12, f.bigPrint)));
      let cx = cursorX - r;
      const cy = (f.topKey - dot.key) * rh + rh / 2;
      const prev = placed[placed.length - 1];
      if (prev && Math.abs(prev.y - cy) < prev.r + r + 2) {
        cx = Math.min(cx, prev.x - prev.r - r - (small ? 3 : 4));
      }
      if (cx + r < tapeCol.x) break;
      placed.push({ x: cx, y: cy, r, dot, small });
      cursorX = cx - r - (small ? 2.5 : 3.5);
    }
    placed.reverse();
    if (placed.length > 1) {
      ctx.strokeStyle = alpha(P.figure, 0.22);
      ctx.lineWidth = 1.1;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      placed.forEach((q, j) => (j ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.stroke();
    }
    ctx.globalAlpha = f.faded ? 0.4 : 1;
    for (const q of placed) {
      const buy = q.dot.side === 'buy';
      const big = !q.small && q.dot.worth >= f.bigPrint;
      if (big) {
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.r + 3.5, 0, Math.PI * 2);
        ctx.fillStyle = alpha(P.wall2, 0.24);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      ctx.fillStyle = q.small ? alpha(buy ? P.buy : P.sell, 0.72) : buy ? P.dotBuy : P.dotSell;
      ctx.fill();
      if (q.small) continue;
      ctx.strokeStyle = big ? P.wall2 : buy ? P.rimBuy : P.rimSell;
      ctx.lineWidth = big ? 2 : 1.1;
      ctx.stroke();
      const text = f.number(q.dot.worth);
      ctx.font = font(750, q.r >= 13 ? size - 0.5 : size - 2);
      if (ctx.measureText(text).width <= q.r * 2 - 3) {
        ctx.fillStyle = WHITE;
        ctx.textAlign = 'center';
        ctx.fillText(text, q.x, q.y + 0.5);
      }
    }
    ctx.globalAlpha = 1;
    const fade = Math.min(34, tapeCol.w / 4);
    if (fade > 1) {
      const veil = ctx.createLinearGradient(tapeCol.x, 0, tapeCol.x + fade, 0);
      veil.addColorStop(0, P.bg);
      veil.addColorStop(1, alpha(P.bg, 0));
      ctx.fillStyle = veil;
      ctx.fillRect(tapeCol.x, 0, fade, bottom);
    }
    ctx.restore();
  }

  /* 8. Spread separator & crisp spread badge between Best Ask and Best Bid. */
  if (f.askKey !== null && f.bidKey !== null && ladder) {
    const askRow = rowY(f.askKey);
    const bidRow = rowY(f.bidKey);
    if (askRow !== null && bidRow !== null && bidRow >= askRow) {
      const seamY = Math.round(((askRow + 1 + bidRow) / 2) * rh) + 0.5;
      ctx.save();
      ctx.strokeStyle = alpha(P.figure, 0.28);
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(ladderX, seamY);
      ctx.lineTo(width, seamY);
      ctx.stroke();
      ctx.restore();
      /* The spread's badge sits only where nothing else is written: in the book's column, over the empty rows between
         the sides, whole and unsqueezed. With the sides touching (one tick apart, the usual on a liquid market) or a gap too
         low for it, the dashed seam alone marks the spread — the badge never lies over another column's figures. */
      const gap = (bidRow - askRow - 1) * rh;
      if (showSpread && f.spreadTag && bookCol && gap >= 11) {
        ctx.font = font(650, Math.max(8, Math.min(size - 2, gap - 4)));
        const tw = ctx.measureText(f.spreadTag).width + 10;
        const th = Math.min(14, gap - 1);
        const bx = bookCol.x + (bookCol.w - tw) / 2;
        const by = seamY - th / 2;
        if (tw <= bookCol.w - 4 && roundRect(ctx, bx, by, tw, th, 3)) {
          ctx.fillStyle = alpha(P.bg, 0.92);
          ctx.fill();
          ctx.strokeStyle = P.divider;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = P.textMuted;
          ctx.textAlign = 'center';
          safeText(ctx, f.spreadTag, bx + tw / 2, seamY);
        }
      }
    }
  }

  /* 9. Synced Chart ↔ DOM draggable horizontal signal levels. */
  if (f.signalLevels && f.signalLevels.length > 0) {
    for (const lvl of f.signalLevels) {
      const ry = rowY(lvl.key);
      if (ry === null) continue;
      const ly = Math.round(ry * rh + rh / 2) + 0.5;
      const tone = lvl.color ?? P.signalLevel;
      const hot = lvl.hovered || lvl.dragging;
      ctx.save();
      ctx.strokeStyle = alpha(tone, hot ? 1 : 0.88);
      ctx.lineWidth = hot ? 2 : 1.25;
      ctx.setLineDash(hot ? [] : [5, 3]);
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(width, ly);
      ctx.stroke();
      ctx.restore();
      if (ordersCol && ordersCol.w >= 12) {
        const tag = `${lvl.push ? '● ' : ''}${lvl.label ?? 'LVL'}`;
        ctx.font = font(750, Math.max(7.5, size - 2.5));
        const tw = Math.max(10, Math.min(ordersCol.w - 3, ctx.measureText(tag).width + 8));
        if (roundRect(ctx, ordersCol.x + 1.5, ry * rh + 1.5, tw, Math.max(4, rh - 3), 3)) {
          ctx.fillStyle = tone;
          ctx.fill();
          if (hot) {
            ctx.strokeStyle = WHITE;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
          ctx.fillStyle = '#090b10';
          ctx.textAlign = 'center';
          safeText(ctx, tag, ordersCol.x + 1.5 + tw / 2, ry * rh + rh / 2 + 0.5, tw - 4);
        }
      }
    }
  }

  /* 10. Position corridor, entry line & liquidation line. */
  const liq = rowY(f.liquidationKey);
  if (liq !== null) {
    ctx.save();
    ctx.strokeStyle = P.position;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(liq * rh + rh / 2) + 0.5);
    ctx.lineTo(stripX, Math.round(liq * rh + rh / 2) + 0.5);
    ctx.stroke();
    ctx.restore();
  }
  const held = f.positionSize !== 0 && f.entryKey !== null;
  const entry = held ? rowY(f.entryKey) : null;
  const marketKey = f.positionSize > 0 ? f.bidKey : f.askKey;
  if (held && marketKey !== null && ladder) {
    const ahead = f.positionSize > 0 ? marketKey >= f.entryKey! : marketKey <= f.entryKey!;
    const hi = Math.min(f.topKey, Math.max(f.entryKey!, marketKey));
    const lo = Math.max(f.topKey - f.rows + 1, Math.min(f.entryKey!, marketKey));
    if (hi >= lo) {
      ctx.fillStyle = ahead ? P.buy : P.sell;
      ctx.fillRect(ladderX, (f.topKey - hi) * rh, 3, (hi - lo + 1) * rh);
      if (priceCol && hi > lo) {
        ctx.save();
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.font = font(750);
        for (let key = hi; key >= lo; key -= 1) {
          if (key === f.entryKey) continue;
          const y = (f.topKey - key) * rh;
          ctx.fillStyle = ahead ? P.zoneAhead : P.zoneBehind;
          ctx.fillRect(priceCol.x + 1, y, Math.max(1, priceCol.w - 1), Math.max(1, rh - 1));
          ctx.fillStyle = P.ordersInk;
          safeText(ctx, rowText(key, f.step), priceCol.x + priceCol.w - pricePadR, y + rh / 2 + 0.5, priceCol.w - pricePadR - 2);
        }
        ctx.restore();
      }
    }
  }
  if (entry !== null) {
    const y = Math.round(entry * rh + rh / 2) + 0.5;
    ctx.strokeStyle = alpha(P.position, 0.85);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(stripX, y);
    ctx.stroke();
    if (ladder) {
      ctx.strokeStyle = P.position;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ladderX + 0.75, entry * rh + 0.75, Math.max(1, width - ladderX - 1.5), Math.max(1, rh - 1.5));
    }
  }
  if (held && entry === null && priceCol) {
    const above = f.entryKey! > f.topKey;
    ctx.fillStyle = P.position;
    ctx.beginPath();
    const cx = priceCol.x + priceCol.w - 9;
    const yy = above ? 3 : bottom - 3;
    ctx.moveTo(cx - 5, above ? yy + 6 : yy - 6);
    ctx.lineTo(cx + 5, above ? yy + 6 : yy - 6);
    ctx.lineTo(cx, yy);
    ctx.closePath();
    ctx.fill();
  }

  /* 11. Newest print triangle marker at the ladder edge. */
  const last = rowY(f.lastKey);
  if (last !== null && f.lastSide && f.lastAgoMs < 2_500 && ladder && ladderX >= 7) {
    ctx.globalAlpha = Math.max(0.35, 1 - f.lastAgoMs / 2_500);
    ctx.fillStyle = f.lastSide === 'buy' ? P.rimBuy : P.rimSell;
    ctx.beginPath();
    ctx.moveTo(ladderX - 6, last * rh + 2);
    ctx.lineTo(ladderX - 1, last * rh + rh / 2);
    ctx.lineTo(ladderX - 6, last * rh + rh - 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /* 12. Density signal pulse animation. */
  for (const [key, ago] of f.signals) {
    const i = rowY(key);
    if (i === null || ago > f.signalMs) continue;
    const left = 1 - ago / Math.max(1, f.signalMs);
    const beat = 0.55 + 0.45 * Math.cos((ago / 260) * Math.PI);
    ctx.fillStyle = alpha(P.wall2, 0.06 + 0.16 * left * beat);
    ctx.fillRect(0, i * rh, width, rh);
    ctx.strokeStyle = alpha(P.wall2, 0.35 + 0.55 * left);
    ctx.lineWidth = 1.25;
    ctx.strokeRect(ladderX + 0.5, i * rh + 0.5, Math.max(1, width - ladderX - 1), Math.max(1, rh - 1));
  }

  /* 13. Rich interactive drag ghost (Limit / SL / TP / Entry→Bracket / Signal Level with live PnL & distance!). */
  const ghost = f.dragGhost;
  const drop = rowY(ghost ? ghost.dropKey : f.dropKey);
  if (drop !== null && (ghost || f.dragSide)) {
    const tone = ghost?.color ?? P.orders;
    const gy = Math.round(drop * rh + rh / 2) + 0.5;
    ctx.save();
    ctx.fillStyle = alpha(tone, 0.14);
    ctx.fillRect(0, drop * rh, width, rh);
    ctx.strokeStyle = tone;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
    ctx.restore();
    if (ordersCol && ordersCol.w >= 10) {
      const bx = ordersCol.x + 2;
      const bw = ordersCol.w - 3;
      if (roundRect(ctx, bx, drop * rh + 1, bw, rh - 2, 3)) {
        ctx.fillStyle = tone;
        ctx.fill();
        ctx.fillStyle = '#090b10';
        ctx.font = font(800, Math.max(8, size - 1.5));
        ctx.textAlign = 'center';
        safeText(ctx, ghost?.badge ?? '→', bx + bw / 2, gy, bw - 3);
      }
    }
    if (ghost?.detail && stripX > 64) {
      ctx.font = font(750, Math.max(9, size - 0.5));
      const tw = Math.min(stripX - 10, ctx.measureText(ghost.detail).width + 14);
      const px = Math.max(4, stripX - tw - 6);
      const py = drop * rh;
      if (roundRect(ctx, px, py, tw, rh, 4)) {
        ctx.fillStyle = tone;
        ctx.fill();
        ctx.fillStyle = '#090b10';
        ctx.textAlign = 'center';
        safeText(ctx, ghost.detail, px + tw / 2, py + rh / 2 + 0.5, tw - 8);
      }
    }
  }

  /* 14. Column structural edges & themed resize hover handle. */
  ctx.fillStyle = P.divider;
  if (ladder) ctx.fillRect(ladderX, 0, 1, bottom);
  if (pullCol) ctx.fillRect(pullCol.x, 0, 1, bottom);
  if (ordersCol) ctx.fillRect(ordersCol.x, 0, 1, bottom);
  ctx.fillStyle = alpha(P.bg, 0.6);
  if (bookCol && priceCol) ctx.fillRect(priceCol.x, 0, 1, bottom);
  ctx.fillStyle = P.divider;
  for (const c of [volCol, deltaCol]) if (c && c.x > 0) ctx.fillRect(c.x, 0, 1, bottom);

  if (f.edgeX !== null) {
    const ex = Math.round(f.edgeX);
    ctx.fillStyle = P.accent;
    ctx.fillRect(ex - 1, 0, 2, bottom);
    ctx.fillStyle = alpha(P.accent, 0.22);
    ctx.fillRect(ex - 5, 0, 10, bottom);
  }

  /* 15. Hover mouse action chips & precision scalper ruler (suppressed during drag). */
  const hover = !ghost ? rowY(f.hoverKey) : null;
  if (hover !== null && stripX > 82) {
    const key = f.hoverKey!;
    const y = hover * rh;
    let edge = stripX - 6;
    const mouseH = Math.max(8, Math.min(12, rh - 5));
    const mouseW = Math.round(mouseH * 0.72);
    ctx.font = font(800, size - 1);
    if (!f.watchOnly) {
      for (let i = f.hoverActs.length - 1; i >= 0; i -= 1) {
        const act = f.hoverActs[i]!;
        const label = act.text.toLocaleUpperCase();
        const w = Math.ceil(ctx.measureText(label).width) + mouseW + 16;
        const x = edge - w;
        if (x < 2) break;
        const ink = act.tone === 'quiet' ? 'rgba(238, 241, 255, 0.85)' : WHITE;
        if (roundRect(ctx, x, y, w, rh, 4)) {
          ctx.fillStyle = act.tone === 'buy' ? P.bestBid : act.tone === 'sell' ? P.bestAsk : 'rgba(52, 48, 78, 0.97)';
          ctx.fill();
        }
        const mx = x + 6;
        const my = y + (rh - mouseH) / 2;
        ctx.save();
        if (roundRect(ctx, mx + 0.5, my + 0.5, mouseW - 1, mouseH - 1, mouseW / 2 - 0.5)) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.clip();
          ctx.fillStyle = ink;
          ctx.fillRect(act.button === 'left' ? mx : mx + mouseW / 2, my, mouseW / 2, mouseH * 0.46);
        }
        ctx.restore();
        ctx.fillStyle = ink;
        ctx.textAlign = 'left';
        safeText(ctx, label, mx + mouseW + 5, y + rh / 2 + 0.5);
        edge = x - 4;
      }
    }
    if (f.hoverTag) {
      const parts = [f.hoverTag];
      const side = f.askKey !== null && key >= f.askKey ? f.asks : f.bidKey !== null && key <= f.bidKey ? f.bids : null;
      if (side) {
        let sum = 0;
        for (const [k, v] of side) if (side === f.asks ? k <= key : k >= key) sum += worth(v, k);
        for (const [k, v] of side === f.asks ? f.deepAsks : f.deepBids) if (side === f.asks ? k <= key : k >= key) sum += worth(v, k);
        if (sum > 0) parts.push(`Σ ${f.number(sum)}`);
      }
      if (f.positionSize !== 0 && f.entryPrice !== null) {
        const made = (priceAt(key) - f.entryPrice) * f.positionSize;
        parts.push(`${made >= 0 ? '+' : '−'}$${f.number(Math.abs(made))}`);
      }
      ctx.font = font(650, size - 0.5);
      const room = edge - 2;
      let text = parts.join('  ·  ');
      while (parts.length > 1 && ctx.measureText(text).width + 14 > room) {
        parts.pop();
        text = parts.join('  ·  ');
      }
      const tw = ctx.measureText(text).width + 14;
      if (tw <= room && tw > 8) {
        const x = edge - tw;
        if (roundRect(ctx, x, y, tw, rh, 4)) {
          ctx.fillStyle = P.orders;
          ctx.fill();
          ctx.fillStyle = P.ordersInk;
          ctx.textAlign = 'center';
          safeText(ctx, text, x + tw / 2, y + rh / 2 + 0.5, tw - 8);
        }
      }
    }
  }
}
