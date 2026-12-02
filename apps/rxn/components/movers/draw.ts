import type { Candle } from '@/engine/movers';
import type { BookWall } from '@/engine/screener-pro';
import type { FormationHit, FormationKind } from '@/engine/workspace-day';

/**
 * Screener canvas charts: crisp high-DPI candlestick & volume charts for grid tiles, live setup cards,
 * and the linked Quick-Inspect panel (with auto-levels, 24h range bounds, and live order-book bid/ask walls drawn
 * directly onto price). Drawn on a canvas — zero external chart-bundle overhead, sub-millisecond per redraw.
 */

export type Palette = Readonly<{
  up: string;
  down: string;
  upSoft: string;
  downSoft: string;
  line: string;
  label: string;
  labelBack: string;
  level: string;
  levelSoft: string;
  grid: string;
}>;

/** The colours of the site's own tokens (`app/globals.css`), read once from the page. */
export function paletteOf(el: Element): Palette {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const up = v('--long', '#14f195');
  const down = v('--short', '#ff4b3a');
  const soft = (hex: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}3d` : fallback);
  const level = v('--amber', '#ffb23f');
  return {
    up,
    down,
    upSoft: soft(up, 'rgba(20,241,149,.24)'),
    downSoft: soft(down, 'rgba(255,75,58,.24)'),
    line: 'rgba(238,241,255,.35)',
    label: v('--text', '#eef1ff'),
    labelBack: 'rgba(238,241,255,.12)',
    level,
    levelSoft: /^#[0-9a-f]{6}$/i.test(level) ? `${level}1f` : 'rgba(255,178,63,.12)',
    grid: 'rgba(238,241,255,.055)',
  };
}

/** Room at the right edge for the last price. */
const LABEL_W = 54;
/** The narrowest a candle is drawn, px: one of body and a gap. */
const MIN_STEP = 2.6;

/** A level drawn across a tile's picture: its middle turn as a line, the band its touches lie in shaded. */
export type TileLevel = Readonly<{ price: number; low: number; high: number; touches?: number }>;

const levelOk = (level: TileLevel | null | undefined): level is TileLevel =>
  level != null && [level.price, level.low, level.high].every((p) => Number.isFinite(p) && p > 0);

/**
 * Draws a compact candlestick + volume tile with optional nearest level band.
 */
export function drawTile(
  canvas: HTMLCanvasElement,
  candles: readonly Candle[],
  palette: Palette,
  price: string | null,
  step: number,
  level: TileLevel | null = null,
): void {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  const labelW = 48;
  const room = w - labelW;
  const pitch = Math.min(step, Math.max(MIN_STEP, room / Math.max(1, candles.length)));
  const shown = candles.slice(-Math.max(2, Math.floor(room / pitch)));
  if (!shown.length) return;

  let hi = -Infinity;
  let lo = Infinity;
  let vmax = 0;
  for (const c of shown) {
    hi = Math.max(hi, c[2]);
    lo = Math.min(lo, c[3]);
    vmax = Math.max(vmax, c[5]);
  }
  if (levelOk(level)) {
    hi = Math.max(hi, level.high, level.price);
    lo = Math.min(lo, level.low, level.price);
  }
  const pad = (hi - lo) * 0.07 || hi * 0.001;
  const top = 3;
  const priceH = h * 0.78;
  const volumeH = h * 0.19;
  const y = (p: number) => top + ((hi + pad - p) / (hi - lo + 2 * pad)) * (priceH - top);
  const body = Math.max(1.5, pitch - 1.4);

  // Subtle horizontal guide lines
  g.strokeStyle = palette.grid;
  g.lineWidth = 1;
  for (let i = 1; i <= 2; i += 1) {
    const gy = Math.round((priceH * i) / 3) + 0.5;
    g.beginPath();
    g.moveTo(0, gy);
    g.lineTo(room, gy);
    g.stroke();
  }

  shown.forEach((c, i) => {
    const x = i * pitch + 1;
    const rising = c[4] >= c[1];
    if (vmax > 0) {
      g.fillStyle = rising ? palette.upSoft : palette.downSoft;
      const vh = (c[5] / vmax) * volumeH;
      g.fillRect(x, h - vh, body, vh);
    }
    g.fillStyle = rising ? palette.up : palette.down;
    g.fillRect(x + body / 2 - 0.5, y(c[2]), 1, Math.max(1, y(c[3]) - y(c[2])));
    const yo = y(c[1]);
    const yc = y(c[4]);
    g.fillRect(x, Math.min(yo, yc), body, Math.max(1, Math.abs(yc - yo)));
  });

  if (levelOk(level)) {
    const bandTop = y(level.high);
    g.fillStyle = palette.levelSoft;
    g.fillRect(0, bandTop, room, Math.max(1.5, y(level.low) - bandTop));
    g.strokeStyle = palette.level;
    g.lineWidth = 1;
    g.setLineDash([5, 3]);
    g.beginPath();
    g.moveTo(0, Math.round(y(level.price)) + 0.5);
    g.lineTo(room, Math.round(y(level.price)) + 0.5);
    g.stroke();
    g.setLineDash([]);
  }

  const last = shown[shown.length - 1]![4];
  const yl = Math.min(Math.max(y(last), 9), priceH - 9);
  g.strokeStyle = palette.line;
  g.setLineDash([2, 3]);
  g.beginPath();
  g.moveTo(0, yl);
  g.lineTo(room, yl);
  g.stroke();
  g.setLineDash([]);
  if (price) {
    g.fillStyle = palette.labelBack;
    g.fillRect(room + 1, yl - 8, labelW - 1, 16);
    g.fillStyle = palette.label;
    g.font = '600 10px system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText(price, w - 3, yl + 3.5);
  }
}

export type InspectChartOverlay = Readonly<{
  levels?: readonly TileLevel[];
  walls?: readonly BookWall[];
  formations?: readonly FormationHit[];
  formationLabels?: Readonly<Partial<Record<FormationKind, string>>>;
  dayHigh?: number | null;
  dayLow?: number | null;
  formatPx: (p: number) => string;
  formatUsd: (u: number) => string;
  frameTag?: string;
}>;

/**
 * Rich canvas chart for the Quick-Inspect panel: draws candlesticks, volume bars, subtle price grid,
 * multiple horizontal support/resistance levels, day high/low bounds, AND live order-book liquidity walls
 * (Bid green / Ask red lines with `$size · %dist` tags directly on the price canvas, anti-collided).
 */
export function drawInspectChart(
  canvas: HTMLCanvasElement,
  candles: readonly Candle[],
  palette: Palette,
  price: number | null,
  overlay: InspectChartOverlay,
): void {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  const room = w - LABEL_W;
  const maxPitch = candles.length <= 36 ? 13 : 6.2;
  const desiredPitch = w > 420 ? 5.8 : 4.6;
  const fitPitch = (room - 12) / Math.max(1, candles.length);
  const pitch = Math.min(maxPitch, Math.max(3, Math.max(desiredPitch, fitPitch)));
  const shown = candles.slice(-Math.max(2, Math.floor((room - 8) / pitch)));
  if (!shown.length) return;

  let hi = -Infinity;
  let lo = Infinity;
  let vmax = 0;
  for (const c of shown) {
    hi = Math.max(hi, c[2]);
    lo = Math.min(lo, c[3]);
    vmax = Math.max(vmax, c[5]);
  }
  const span = Math.max(hi - lo, hi * 0.002);
  // Include nearby levels, walls & formation zones within a reasonable visual envelope so chart never squashes candles flat.
  const maxEnv = hi + span * 0.28;
  const minEnv = lo - span * 0.28;
  const visibleLevels = (overlay.levels ?? []).filter((lv) => levelOk(lv) && lv.price >= minEnv && lv.price <= maxEnv);
  const visibleWalls = (overlay.walls ?? []).filter((wl) => Number.isFinite(wl.price) && wl.price >= minEnv && wl.price <= maxEnv);
  const visibleFormations = (overlay.formations ?? []).filter(
    (fm) => Number.isFinite(fm.levelPx) && fm.levelPx >= minEnv && fm.levelPx <= maxEnv,
  );
  for (const lv of visibleLevels) {
    hi = Math.max(hi, lv.high, lv.price);
    lo = Math.min(lo, lv.low, lv.price);
  }
  for (const wl of visibleWalls) {
    hi = Math.max(hi, wl.price);
    lo = Math.min(lo, wl.price);
  }
  for (const fm of visibleFormations.slice(0, 2)) {
    if (fm.zoneHigh <= maxEnv) hi = Math.max(hi, fm.zoneHigh);
    if (fm.zoneLow >= minEnv) lo = Math.min(lo, fm.zoneLow);
    if (fm.invalidationPx >= minEnv && fm.invalidationPx <= maxEnv) {
      hi = Math.max(hi, fm.invalidationPx);
      lo = Math.min(lo, fm.invalidationPx);
    }
  }

  const pad = (hi - lo) * 0.08 || hi * 0.001;
  const top = 8;
  const priceH = h * 0.78;
  const volumeH = h * 0.18;
  const y = (p: number) => top + ((hi + pad - p) / (hi - lo + 2 * pad)) * (priceH - top);
  const body = Math.max(2, pitch - 1.8);

  // Price grid + right axis ticks
  g.strokeStyle = palette.grid;
  g.lineWidth = 1;
  g.fillStyle = 'rgba(180,188,218,.48)';
  g.font = '500 10px system-ui, sans-serif';
  g.textAlign = 'right';
  const gridRows = 4;
  for (let i = 0; i <= gridRows; i += 1) {
    const gy = Math.round(top + ((priceH - top) * i) / gridRows) + 0.5;
    g.beginPath();
    g.moveTo(0, gy);
    g.lineTo(room, gy);
    g.stroke();
    const gp = hi + pad - ((hi - lo + 2 * pad) * i) / gridRows;
    if (i > 0 && i < gridRows) g.fillText(overlay.formatPx(gp), w - 4, gy + 3);
  }

  // Right price-axis hairline
  g.strokeStyle = 'rgba(238,241,255,.09)';
  g.beginPath();
  g.moveTo(room + 0.5, 0);
  g.lineTo(room + 0.5, h);
  g.stroke();

  // On compact dual charts, cap overlays to keep candles crisp and prevent label clutter.
  const compact = h < 155;
  const maxFormations = compact ? 1 : 2;
  const maxLevels = compact ? 2 : 3;
  const maxWalls = compact ? 2 : 3;

  // Structural formation zones (FVG boxes, Sweep/BOS lines, Grid channels) drawn cleanly behind candles.
  const leftLabels: number[] = [18];
  const placeLeftTagY = (py: number): number | null => {
    for (const shift of [0, -17, 17, -34, 34]) {
      const c = py + shift;
      if (c < 28 || c > priceH - 12) continue;
      if (leftLabels.some((u) => Math.abs(u - c) < 17)) continue;
      leftLabels.push(c);
      return c;
    }
    return null;
  };

  for (const fm of visibleFormations.slice(0, maxFormations)) {
    const isGrid = fm.kind === 'grid_channel';
    const isUp = fm.side === 'up';
    const isDown = fm.side === 'down';
    const fill = isGrid
      ? 'rgba(153, 69, 255, 0.13)'
      : isUp
        ? 'rgba(20, 241, 149, 0.11)'
        : isDown
          ? 'rgba(255, 75, 58, 0.11)'
          : 'rgba(255, 178, 63, 0.1)';
    const stroke = isGrid
      ? 'rgba(201, 162, 255, 0.72)'
      : isUp
        ? 'rgba(20, 241, 149, 0.72)'
        : isDown
          ? 'rgba(255, 75, 58, 0.72)'
          : 'rgba(255, 178, 63, 0.72)';
    const textCol = isGrid ? '#dfc4ff' : isUp ? '#79f7c4' : isDown ? '#ff9a8f' : '#ffd089';

    const zoneTop = Math.max(top, y(Math.max(fm.zoneHigh, fm.zoneLow)));
    const zoneBot = Math.min(priceH, y(Math.min(fm.zoneHigh, fm.zoneLow)));
    const xStart = isGrid ? 0 : Math.round(room * 0.42);
    const boxW = Math.max(16, room - xStart);
    const boxH = Math.max(3, zoneBot - zoneTop);

    // Draw shaded zone box for FVG, Grid Channel, or Sweep wick pocket
    if (fm.kind === 'fvg_up' || fm.kind === 'fvg_down' || isGrid || fm.kind === 'sweep_low' || fm.kind === 'sweep_high') {
      g.fillStyle = fill;
      g.fillRect(xStart, zoneTop, boxW, boxH);
      g.strokeStyle = stroke;
      g.lineWidth = 1;
      g.setLineDash(isGrid ? [4, 3] : []);
      g.beginPath();
      g.moveTo(xStart, Math.round(zoneTop) + 0.5);
      g.lineTo(room, Math.round(zoneTop) + 0.5);
      g.moveTo(xStart, Math.round(zoneBot) + 0.5);
      g.lineTo(room, Math.round(zoneBot) + 0.5);
      g.stroke();
      g.setLineDash([]);
    }

    // Draw anchor structural line (BOS break line, Sweep swept level, Grid mid)
    const anchorY = Math.round(y(fm.levelPx)) + 0.5;
    if (anchorY >= top && anchorY <= priceH) {
      g.strokeStyle = stroke;
      g.lineWidth = fm.kind === 'bos_up' || fm.kind === 'bos_down' ? 1.4 : 1;
      g.setLineDash(isGrid ? [2, 4] : fm.kind === 'sweep_low' || fm.kind === 'sweep_high' ? [6, 3] : []);
      g.beginPath();
      g.moveTo(xStart, anchorY);
      g.lineTo(room, anchorY);
      g.stroke();
      g.setLineDash([]);

      const label = overlay.formationLabels?.[fm.kind] ?? fm.kind.replace('_', ' ');
      const ty = placeLeftTagY(anchorY);
      if (ty !== null) {
        g.font = '700 9.5px system-ui, sans-serif';
        const tw = g.measureText(label).width + 10;
        const bx = 6;
        g.fillStyle = 'rgba(10, 8, 20, 0.86)';
        g.fillRect(bx, ty - 7.5, tw, 14);
        g.strokeStyle = stroke;
        g.lineWidth = 0.8;
        g.strokeRect(bx + 0.4, ty - 7.1, tw - 0.8, 13.2);
        g.fillStyle = textCol;
        g.textAlign = 'left';
        g.fillText(label, bx + 5, ty + 3);
      }
    }
  }

  // Candles + volume
  const xOffset = Math.max(4, room - shown.length * pitch - 6);
  shown.forEach((c, i) => {
    const x = xOffset + i * pitch;
    const rising = c[4] >= c[1];
    if (vmax > 0) {
      g.fillStyle = rising ? palette.upSoft : palette.downSoft;
      const vh = (c[5] / vmax) * volumeH;
      g.fillRect(x, h - vh - 2, body, vh);
    }
    g.fillStyle = rising ? palette.up : palette.down;
    g.fillRect(x + body / 2 - 0.5, y(c[2]), 1, Math.max(1, y(c[3]) - y(c[2])));
    const yo = y(c[1]);
    const yc = y(c[4]);
    g.fillRect(x, Math.min(yo, yc), body, Math.max(1.2, Math.abs(yc - yo)));
  });

  // Compute last-price y first so level & wall pill labels never collide with the live price line.
  const lastPx = price ?? shown[shown.length - 1]![4];
  const lastCandle = shown[shown.length - 1]!;
  const upNow = lastCandle[4] >= lastCandle[1];
  const yl = Math.min(Math.max(y(lastPx), 10), priceH - 10);

  // Track occupied tag y-positions on the right side of the canvas to avoid label collisions.
  const usedY: number[] = [yl];
  const placeTagY = (py: number): number | null => {
    for (const shift of [0, -16, 16]) {
      const candidate = py + shift;
      if (candidate < 12 || candidate > priceH - 10) continue;
      if (usedY.some((u) => Math.abs(u - candidate) < 16)) continue;
      usedY.push(candidate);
      return candidate;
    }
    return null;
  };

  // Auto horizontal levels (amber band + dashed line), nearest to live price first
  const rankedLevels = [...visibleLevels].sort((a, b) => Math.abs(a.price - lastPx) - Math.abs(b.price - lastPx)).slice(0, maxLevels);
  for (const lv of rankedLevels) {
    const py = Math.round(y(lv.price)) + 0.5;
    const bandTop = y(lv.high);
    g.fillStyle = palette.levelSoft;
    g.fillRect(0, bandTop, room, Math.max(1.5, y(lv.low) - bandTop));
    g.strokeStyle = 'rgba(255,178,63,.78)';
    g.lineWidth = 1;
    g.setLineDash([5, 3]);
    g.beginPath();
    g.moveTo(0, py);
    g.lineTo(room, py);
    g.stroke();
    g.setLineDash([]);
    const ty = placeTagY(py);
    if (ty !== null) {
      // The price alone: how many times it held is said beside the chart («Why in play»), in words.
      const txt = overlay.formatPx(lv.price);
      g.font = '600 9.5px system-ui, sans-serif';
      const tw = g.measureText(txt).width + 10;
      g.fillStyle = 'rgba(255,178,63,.18)';
      g.fillRect(room - tw - 4, ty - 7.5, tw, 14);
      g.fillStyle = '#ffd089';
      g.textAlign = 'right';
      g.fillText(txt, room - 9, ty + 3);
    }
  }

  // Live order-book liquidity walls (solid translucent green/red beam + `$size · %` tag)
  for (const wl of visibleWalls.slice(0, maxWalls)) {
    const py = Math.round(y(wl.price)) + 0.5;
    const isBid = wl.side === 'bid';
    g.strokeStyle = isBid ? 'rgba(20,241,149,.72)' : 'rgba(255,75,58,.72)';
    g.lineWidth = wl.tier === 3 ? 1.5 : 1;
    g.beginPath();
    g.moveTo(room * 0.42, py);
    g.lineTo(room, py);
    g.stroke();
    const ty = placeTagY(py);
    if (ty !== null) {
      const sign = wl.distPct > 0 ? '+' : '';
      const txt = `${overlay.formatUsd(wl.usd)} · ${sign}${wl.distPct.toFixed(1)}%`;
      g.font = '700 9.5px system-ui, sans-serif';
      const tw = g.measureText(txt).width + 10;
      g.fillStyle = isBid ? 'rgba(20,241,149,.2)' : 'rgba(255,75,58,.22)';
      g.fillRect(room - tw - 4, ty - 7.5, tw, 14);
      g.fillStyle = isBid ? '#79f7c4' : '#ff9a8f';
      g.textAlign = 'right';
      g.fillText(txt, room - 9, ty + 3);
    }
  }

  // Structural invalidation hairline for the primary formation (clearly shows where the observed setup breaks)
  const primaryFm = visibleFormations[0] ?? null;
  if (
    primaryFm &&
    primaryFm.kind !== 'grid_channel' &&
    primaryFm.invalidationPx >= minEnv &&
    primaryFm.invalidationPx <= maxEnv &&
    Math.abs(primaryFm.invalidationPx - primaryFm.levelPx) / Math.max(1e-9, primaryFm.levelPx) > 0.0008
  ) {
    const iy = Math.round(y(primaryFm.invalidationPx)) + 0.5;
    if (iy >= top && iy <= priceH) {
      g.strokeStyle = 'rgba(255, 118, 92, 0.72)';
      g.lineWidth = 1;
      g.setLineDash([2, 3]);
      g.beginPath();
      g.moveTo(room * 0.52, iy);
      g.lineTo(room, iy);
      g.stroke();
      g.setLineDash([]);
      const ty = placeTagY(iy);
      if (ty !== null) {
        const txt = `✕ ${overlay.formatPx(primaryFm.invalidationPx)}`;
        g.font = '700 9.5px system-ui, sans-serif';
        const tw = g.measureText(txt).width + 10;
        g.fillStyle = 'rgba(255, 75, 58, 0.2)';
        g.fillRect(room - tw - 4, ty - 7.5, tw, 14);
        g.fillStyle = '#ffaba2';
        g.textAlign = 'right';
        g.fillText(txt, room - 9, ty + 3);
      }
    }
  }

  // Last price dotted line + right-axis pill
  g.strokeStyle = upNow ? 'rgba(20,241,149,.55)' : 'rgba(255,75,58,.55)';
  g.setLineDash([2, 3]);
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, yl);
  g.lineTo(room, yl);
  g.stroke();
  g.setLineDash([]);

  g.fillStyle = upNow ? palette.up : palette.down;
  g.fillRect(room + 1, yl - 8.5, LABEL_W - 1, 17);
  g.fillStyle = '#090710';
  g.font = '700 10px system-ui, sans-serif';
  g.textAlign = 'right';
  g.fillText(overlay.formatPx(lastPx), w - 4, yl + 3.5);

  // Subtle top-left timeframe pill
  if (overlay.frameTag) {
    g.font = '700 10px system-ui, sans-serif';
    const tw = g.measureText(overlay.frameTag).width + 12;
    g.fillStyle = 'rgba(13,10,24,.78)';
    g.fillRect(6, 6, tw, 18);
    g.strokeStyle = 'rgba(153,69,255,.35)';
    g.lineWidth = 1;
    g.strokeRect(6.5, 6.5, tw - 1, 17);
    g.fillStyle = '#c9a2ff';
    g.textAlign = 'left';
    g.fillText(overlay.frameTag, 12, 18.5);
  }
}
