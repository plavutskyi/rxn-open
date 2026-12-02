/**
 * The PnL card drawn on a canvas in the person's browser, in RXN's own look (`app/globals.css`, `components/Mark.tsx`): the tile of the mark as the card's own outline, cut at the same two corners, with the mark's edge
 * on it and «the cross» standing large and quiet behind everything; the mark and the word, «Every market. One terminal.»,
 * the side, the leverage and the market, the result as one large number, the market's real price path running across the
 * card with the trade's own stretch lit (its entry and exit tagged on it only once the person shows the exact prices: a dot
 * on public candles reads off as a price), the figures under it, the source and the day small at the foot, and rxn.gg. A practice card wears the practice colour on its edge, its sign above
 * everything and a quiet «PRACTICE» across it.
 *
 * Nothing is fetched here and nothing leaves the page: the words come from `card.ts`, the path from `path.ts`, the faces
 * are the site's own. Written against a few calls of the 2D context, so a test can draw it on a recording stand-in and
 * check that every word stays inside its box (`draw.test.mjs`).
 *
 * Words on the card are sized for the picture a timeline shows, about half this size: nothing under 18 px here.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { CardWords } from './card.ts';

/**
 * The shapes of a post, in CSS pixels; the PNG is drawn at `scale` times that. The wide shape is the one X shows a link
 * with — a large card of 1.91:1, 1200 × 630, drawn at ×2: the picture of rxn.gg/s/<id> is this shape, so X shows
 * the whole card, never a crop of a tall one. X writes the page's title over the card's lower left, where only the source
 * line stands. The tall shapes are for a picture posted as itself. 16:9 at ×1.5 stays for the points card
 * (`lib/points/card.ts`); the PnL card offers `FORMAT_IDS`.
 */
export const FORMATS = {
  '4x5': { width: 1080, height: 1350, label: '4:5', scale: 2 },
  '1x1': { width: 1080, height: 1080, label: '1:1', scale: 2 },
  wide: { width: 1200, height: 630, label: '1.91:1', scale: 2 },
  '16x9': { width: 1600, height: 900, label: '16:9', scale: 1.5 },
} as const;

export type Format = keyof typeof FORMATS;
/** The PnL card's shapes, in the order the dialog offers them. */
export const FORMAT_IDS: readonly Format[] = ['4x5', '1x1', 'wide'];

export type Box = Readonly<{ x: number; y: number; w: number; h: number }>;

type Layout = Readonly<{
  pad: number;
  brand: Readonly<{ y: number; h: number }>;
  /** The practice sign, the side, the market, the number and its caption, stacked from the top. */
  text: Box;
  /** The band of the price path. */
  panel: Box;
  stats: Box;
  foot: Readonly<{ y: number; h: number }>;
  figure: number;
  symbol: number;
  stat: number;
}>;

export const LAYOUTS: Readonly<Record<Format, Layout>> = {
  '4x5': { pad: 72, brand: { y: 64, h: 52 }, text: { x: 72, y: 150, w: 936, h: 450 }, panel: { x: 72, y: 618, w: 936, h: 424 }, stats: { x: 72, y: 1076, w: 936, h: 104 }, foot: { y: 1216, h: 70 }, figure: 224, symbol: 92, stat: 44 },
  '1x1': { pad: 72, brand: { y: 56, h: 48 }, text: { x: 72, y: 126, w: 936, h: 372 }, panel: { x: 72, y: 508, w: 936, h: 262 }, stats: { x: 72, y: 800, w: 936, h: 96 }, foot: { y: 938, h: 70 }, figure: 176, symbol: 72, stat: 38 },
  '16x9': { pad: 72, brand: { y: 56, h: 48 }, text: { x: 72, y: 136, w: 640, h: 452 }, panel: { x: 744, y: 136, w: 784, h: 630 }, stats: { x: 72, y: 636, w: 640, h: 104 }, foot: { y: 776, h: 70 }, figure: 176, symbol: 72, stat: 38 },
  wide: { pad: 56, brand: { y: 44, h: 40 }, text: { x: 56, y: 104, w: 504, h: 304 }, panel: { x: 588, y: 104, w: 556, h: 430 }, stats: { x: 56, y: 432, w: 504, h: 88 }, foot: { y: 548, h: 52 }, figure: 136, symbol: 56, stat: 32 },
};

/** How far the card's outline stands in from the picture's edge, and the cut of its two corners. */
export const EDGE = 24;
const CUT = 44;

export const COLORS = {
  ink: '#06050C',
  tile: '#0B0A14',
  glassTop: '#161228',
  glassBottom: '#09080F',
  text: '#EEF1FF',
  dim: 'rgba(238,241,255,0.66)',
  line: 'rgba(238,241,255,0.1)',
  violet: '#9945FF',
  violetSoft: '#C9A2FF',
  warm: '#FFE7C2',
  orange: '#FF681C',
  amber: '#FFB23F',
  long: '#14F195',
  longTop: '#7DFFCB',
  short: '#FF4B3A',
  shortTop: '#FF8E82',
  practice: '#4FD1FF',
} as const;

/** The few calls of the 2D context the card uses. */
export type Gradient = { addColorStop(offset: number, color: string): void };
export type Ctx = {
  font: string;
  fillStyle: string | Gradient;
  strokeStyle: string | Gradient;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  textBaseline: string;
  textAlign: string;
  globalAlpha: number;
  save(): void;
  restore(): void;
  scale(x: number, y: number): void;
  translate(x: number, y: number): void;
  rotate(a: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  clip(): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  setLineDash(segments: number[]): void;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): Gradient;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): Gradient;
};

/**
 * The site's two faces as CSS stacks: Hubot Sans for the card's words, Mona Sans for the rest — figures too: Hubot's zero
 * has a bar through it, and on a number read at a glance «−0.34%» reads as a theta.
 */
export type Faces = Readonly<{ display: string; ui: string }>;

/** A point of the market's price path: ms and the close. */
export type PathPoint = Readonly<{ t: number; p: number }>;

/**
 * Where the trade stands on the path: its first fill (null when not read) and its last, at their prices. `exact`: the
 * person shows the prices, so they may stand on the path; otherwise the path carries the trade's stretch of time alone.
 */
export type PathMarks = Readonly<{ openedAt: number | null; entry: number; at: number; exit: number; open: boolean; exact: boolean }>;

export type CardInput = Readonly<{ format: Format; words: CardWords; faces: Faces; path: readonly PathPoint[] | null; marks: PathMarks }>;

/** What was drawn where — for the test and for the page to know the card holds together. */
export type Drawn = { ok: boolean; texts: { text: string; box: Box; area: string }[]; figure: number };

type Stretch = 'normal' | 'semi-expanded' | 'expanded';

/** The width goes in the font itself: Safari's canvas has no `fontStretch`, and every canvas reads this. */
export const font = (faces: Faces, face: 'display' | 'ui', weight: number, size: number, width: Stretch = 'normal') => `${weight} ${width === 'normal' ? '' : `${width} `}${size}px ${faces[face]}`;

/** Width of text with extra space between letters (canvas `letterSpacing` is not everywhere yet). */
export function spacedWidth(ctx: Ctx, text: string, spacing: number): number {
  if (!spacing) return ctx.measureText(text).width;
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + spacing;
  return w - spacing;
}

export function spacedText(ctx: Ctx, text: string, x: number, y: number, spacing: number) {
  if (!spacing) {
    ctx.fillText(text, x, y);
    return;
  }
  let at = x;
  for (const ch of text) {
    ctx.fillText(ch, at, y);
    at += ctx.measureText(ch).width + spacing;
  }
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

/** The mark, «the cross»: the tile with cut corners on the 64 grid, the short violet leg and the long orange one. */
export function drawMark(ctx: Ctx, x: number, y: number, size: number, alpha = 1) {
  const k = size / 72;
  const at = (px: number, py: number) => [x + (px + 4) * k, y + (py + 4) * k] as const;
  const grad = (stops: [number, string][], x0: number, y0: number, x1: number, y1: number) => {
    const [ax, ay] = at(x0, y0);
    const [bx, by] = at(x1, y1);
    const g = ctx.createLinearGradient(ax, ay, bx, by);
    for (const [o, c] of stops) g.addColorStop(o, c);
    return g;
  };
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (const [i, [px, py]] of ([[14, 4], [60, 4], [60, 50], [50, 60], [4, 60], [4, 14]] as const).entries()) {
    const [ax, ay] = at(px, py);
    if (i === 0) ctx.moveTo(ax, ay);
    else ctx.lineTo(ax, ay);
  }
  ctx.closePath();
  ctx.fillStyle = COLORS.tile;
  ctx.fill();
  ctx.strokeStyle = grad([[0, COLORS.violet], [0.6, COLORS.violetSoft], [1, COLORS.warm]], -4, 68, 68, -4);
  ctx.lineWidth = 2 * k;
  ctx.stroke();
  ctx.lineCap = 'square';
  ctx.strokeStyle = grad([[0, COLORS.violetSoft], [1, COLORS.violet]], -4, -4, 68, 68);
  ctx.lineWidth = 6.5 * k;
  ctx.beginPath();
  for (const [[ax0, ay0], [ax1, ay1]] of [
    [at(17, 17), at(27, 27)],
    [at(37, 37), at(47, 47)],
  ]) {
    ctx.moveTo(ax0, ay0);
    ctx.lineTo(ax1, ay1);
  }
  ctx.stroke();
  ctx.strokeStyle = grad([[0, COLORS.orange], [0.7, COLORS.amber], [1, COLORS.warm]], -4, 68, 68, -4);
  ctx.lineWidth = 7.5 * k;
  ctx.beginPath();
  ctx.moveTo(...at(12, 52));
  ctx.lineTo(...at(62, 2));
  ctx.stroke();
  ctx.restore();
}

/** The tile's outline: the card's own shape and the mark's, cut at the top left and the bottom right. */
export function outline(ctx: Ctx, W: number, H: number) {
  ctx.beginPath();
  ctx.moveTo(EDGE + CUT, EDGE);
  ctx.lineTo(W - EDGE, EDGE);
  ctx.lineTo(W - EDGE, H - EDGE - CUT);
  ctx.lineTo(W - EDGE - CUT, H - EDGE);
  ctx.lineTo(EDGE, H - EDGE);
  ctx.lineTo(EDGE, EDGE + CUT);
  ctx.closePath();
}

/** A chip: words in a small well. Returns its width. */
export function chip(ctx: Ctx, out: Drawn, area: string, x: number, y: number, h: number, text: string, o: { font: string; fg: string; bg: string; edge?: string; spacing?: number; padX?: number }): number {
  ctx.save();
  ctx.font = o.font;
  const padX = o.padX ?? 16;
  const w = spacedWidth(ctx, text, o.spacing ?? 0) + padX * 2;
  roundRect(ctx, x, y, w, h, 4);
  ctx.fillStyle = o.bg;
  ctx.fill();
  if (o.edge) {
    ctx.strokeStyle = o.edge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = o.fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  spacedText(ctx, text, x + padX, y + h / 2 + 1, o.spacing ?? 0);
  ctx.restore();
  out.texts.push({ text, box: { x, y, w, h }, area });
  return w;
}

/** «The cross», large and quiet behind everything, drawn as glass: its long leg leaves the card up and to the right, as on the mark. */
function emblem(ctx: Ctx, W: number, H: number, practice: boolean) {
  const size = Math.max(W, H) * (W > H ? 0.86 : 0.96);
  const k = size / 64;
  const x = W - size * 0.76;
  const y = -size * 0.2;
  const leg = (x0: number, y0: number, x1: number, y1: number, width: number, stops: readonly (readonly [number, string])[], edge: readonly (readonly [number, string])[]) => {
    const [ax, ay, bx, by] = [x + x0 * k, y + y0 * k, x + x1 * k, y + y1 * k];
    const len = Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(-(by - ay) / len) * (width * k) * 0.5, ((bx - ax) / len) * (width * k) * 0.5];
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(ax + nx, ay + ny);
      ctx.lineTo(bx + nx, by + ny);
      ctx.lineTo(bx - nx, by - ny);
      ctx.lineTo(ax - nx, ay - ny);
      ctx.closePath();
    };
    const paint = (list: readonly (readonly [number, string])[]) => {
      const g = ctx.createLinearGradient(ax, ay, bx, by);
      for (const [o, c] of list) g.addColorStop(o, c);
      return g;
    };
    shape();
    ctx.fillStyle = paint(stops);
    ctx.fill();
    shape();
    ctx.strokeStyle = paint(edge);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  };
  ctx.save();
  const hot = practice ? '79,209,255' : '255,104,28';
  const warm = practice ? '134,225,255' : '255,178,63';
  const shortEdge = [[0, 'rgba(201,162,255,0.26)'], [1, 'rgba(153,69,255,0.1)']] as const;
  const shortFill = [[0, 'rgba(201,162,255,0.045)'], [1, 'rgba(153,69,255,0.02)']] as const;
  leg(17, 17, 27, 27, 6.5, shortFill, shortEdge);
  leg(37, 37, 47, 47, 6.5, shortFill, shortEdge);
  leg(12, 52, 62, 2, 7.5, [[0, `rgba(${hot},0)`], [0.6, `rgba(${hot},0.05)`], [1, `rgba(${warm},0.11)`]], [[0, `rgba(${hot},0)`], [0.5, `rgba(${hot},0.26)`], [1, `rgba(${warm},0.5)`]]);
  ctx.restore();
}

export function background(ctx: Ctx, W: number, H: number, practice: boolean, tone: CardWords['tone']) {
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  outline(ctx, W, H);
  ctx.clip();
  const glass = ctx.createLinearGradient(0, 0, W * 0.42, H);
  glass.addColorStop(0, COLORS.glassTop);
  glass.addColorStop(0.72, COLORS.glassBottom);
  glass.addColorStop(1, COLORS.glassBottom);
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, W, H);
  const glow = (cx: number, cy: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  glow(W * 0.96, -H * 0.06, Math.max(W, H) * 0.7, practice ? 'rgba(79,209,255,0.22)' : 'rgba(153,69,255,0.30)');
  glow(-W * 0.08, H * 1.08, Math.max(W, H) * 0.6, 'rgba(255,104,28,0.12)');
  // The result's own light, low behind the number.
  glow(W * 0.24, H * 0.36, Math.max(W, H) * 0.42, tone === 'up' ? 'rgba(20,241,149,0.075)' : tone === 'down' ? 'rgba(255,75,58,0.07)' : 'rgba(255,104,28,0.06)');
  emblem(ctx, W, H, practice);
  ctx.restore();
  // The edge: the mark's own light; on practice the practice colour, thicker, with its glow.
  outline(ctx, W, H);
  if (practice) {
    ctx.strokeStyle = 'rgba(79,209,255,0.35)';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = COLORS.practice;
    ctx.lineWidth = 2.5;
  } else {
    const edge = ctx.createLinearGradient(0, H, W, 0);
    edge.addColorStop(0, 'rgba(153,69,255,0.55)');
    edge.addColorStop(0.6, 'rgba(201,162,255,0.42)');
    edge.addColorStop(1, 'rgba(255,231,194,0.72)');
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
  }
  ctx.stroke();
}

export function masthead(ctx: Ctx, out: Drawn, L: Pick<Layout, 'pad' | 'brand'>, W: number, faces: Faces, tagline: string) {
  const { y, h } = L.brand;
  drawMark(ctx, L.pad, y, h);
  ctx.save();
  const word = Math.round(h * 0.74);
  ctx.font = font(faces, 'display', 900, word, 'expanded');
  ctx.fillStyle = COLORS.text;
  ctx.textBaseline = 'middle';
  const spacing = Math.round(word * 0.06);
  const wx = L.pad + h + 12;
  spacedText(ctx, 'RXN', wx, y + h / 2 + 1, spacing);
  out.texts.push({ text: 'RXN', box: { x: wx, y, w: spacedWidth(ctx, 'RXN', spacing), h }, area: 'brand' });
  ctx.font = font(faces, 'ui', 500, 24);
  ctx.fillStyle = COLORS.dim;
  ctx.textAlign = 'right';
  ctx.fillText(tagline, W - L.pad, y + h / 2 + 1);
  const tw = ctx.measureText(tagline).width;
  out.texts.push({ text: tagline, box: { x: W - L.pad - tw, y, w: tw, h }, area: 'brand' });
  ctx.restore();
}

export const toneColor = (tone: CardWords['tone']) => (tone === 'up' ? COLORS.long : tone === 'down' ? COLORS.short : COLORS.orange);
export const toneTop = (tone: CardWords['tone']) => (tone === 'up' ? COLORS.longTop : tone === 'down' ? COLORS.shortTop : COLORS.amber);
export const toneRgb = (tone: CardWords['tone']) => (tone === 'up' ? '20,241,149' : tone === 'down' ? '255,75,58' : '255,104,28');

/** The practice sign, the side and the market, the number and its caption — the number as large as its box allows. */
function textBlock(ctx: Ctx, out: Drawn, L: Layout, faces: Faces, w: CardWords): boolean {
  const B = L.text;
  const small = L.symbol < 80;
  const chipH = small ? 40 : 44;
  const chipFont = font(faces, 'display', 800, small ? 20 : 22, 'expanded');
  const plan = (figure: number) => {
    const rows: number[] = [];
    if (w.practice) rows.push(chipH, small ? 12 : 16);
    rows.push(chipH, small ? 14 : 20, L.symbol * 1.02, small ? 4 : 8, figure * 0.84, small ? 10 : 16, small ? 34 : 38);
    return rows.reduce((a, b) => a + b, 0);
  };
  // The number as large as both its width and the box's height allow, never under 60 % of its size.
  ctx.save();
  ctx.font = font(faces, 'ui', 800, L.figure, 'semi-expanded');
  const atSize = ctx.measureText(w.figure).width;
  ctx.restore();
  let figure = Math.min(L.figure, Math.floor((L.figure * B.w) / Math.max(1, atSize)));
  while (figure > L.figure * 0.6 && plan(figure) > B.h) figure -= 4;
  const fits = plan(figure) <= B.h && figure >= L.figure * 0.6;
  out.figure = figure;

  let y = B.y;
  if (w.practice) {
    chip(ctx, out, 'text', B.x, y, chipH, w.practice.toUpperCase(), { font: chipFont, fg: COLORS.tile, bg: COLORS.practice, spacing: 1.6 });
    y += chipH + (small ? 12 : 16);
  }
  let x = B.x;
  const long = w.sideTone === 'long';
  x += chip(ctx, out, 'text', x, y, chipH, w.side, { font: chipFont, fg: long ? COLORS.long : COLORS.short, bg: long ? 'rgba(20,241,149,0.12)' : 'rgba(255,75,58,0.12)', edge: long ? 'rgba(20,241,149,0.42)' : 'rgba(255,75,58,0.42)', spacing: 1.8 }) + 10;
  if (w.leverage) x += chip(ctx, out, 'text', x, y, chipH, w.leverage, { font: font(faces, 'ui', 800, small ? 22 : 24, 'semi-expanded'), fg: COLORS.text, bg: 'rgba(238,241,255,0.07)', edge: 'rgba(238,241,255,0.18)' }) + 10;
  ctx.save();
  ctx.font = chipFont;
  ctx.fillStyle = COLORS.dim;
  ctx.textBaseline = 'middle';
  spacedText(ctx, w.state, x + 8, y + chipH / 2 + 1, 2);
  out.texts.push({ text: w.state, box: { x: x + 8, y, w: spacedWidth(ctx, w.state, 2), h: chipH }, area: 'text' });
  ctx.restore();
  y += chipH + (small ? 14 : 20);

  // The market.
  ctx.save();
  ctx.font = font(faces, 'ui', 800, L.symbol, 'semi-expanded');
  ctx.fillStyle = COLORS.text;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const symbolBase = y + L.symbol * 0.86;
  ctx.fillText(w.symbol, B.x, symbolBase);
  const sw = ctx.measureText(w.symbol).width;
  out.texts.push({ text: w.symbol, box: { x: B.x, y, w: sw, h: L.symbol }, area: 'text' });
  ctx.restore();
  let beside = B.x + sw + 18;
  if (w.dex) beside += chip(ctx, out, 'text', beside, symbolBase - L.symbol * 0.62, chipH - 4, w.dex, { font: font(faces, 'display', 700, small ? 20 : 22), fg: COLORS.dim, bg: 'rgba(153,69,255,0.12)', edge: 'rgba(153,69,255,0.32)', padX: 12 }) + 10;
  // One practice stamp: the sign above; a crop to the market and the number still keeps «PRACTICE» across the
  // card and the caption's «Practice» under the number.
  y += L.symbol * 1.02 + (small ? 4 : 8);

  // The number: its figures stand about 0.74 of its size, and its line takes a little more.
  ctx.save();
  ctx.font = font(faces, 'ui', 800, figure, 'semi-expanded');
  const figBase = y + figure * 0.76;
  const fill = ctx.createLinearGradient(0, figBase - figure * 0.74, 0, figBase);
  fill.addColorStop(0, toneTop(w.tone));
  fill.addColorStop(0.75, toneColor(w.tone));
  ctx.fillStyle = fill;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(w.figure, B.x - figure * 0.03, figBase);
  const fw = ctx.measureText(w.figure).width;
  out.texts.push({ text: w.figure, box: { x: B.x, y, w: fw - figure * 0.03, h: figure * 0.84 }, area: 'text' });
  ctx.restore();
  y += figure * 0.84 + (small ? 10 : 16);

  // Dollars (when asked for) and the caption.
  let cx = B.x;
  const lineH = small ? 34 : 38;
  if (w.money) {
    ctx.save();
    ctx.font = font(faces, 'ui', 800, small ? 32 : 36, 'semi-expanded');
    ctx.fillStyle = toneColor(w.tone);
    ctx.textBaseline = 'middle';
    ctx.fillText(w.money, cx, y + lineH / 2);
    const mw = ctx.measureText(w.money).width;
    out.texts.push({ text: w.money, box: { x: cx, y, w: mw, h: lineH }, area: 'text' });
    cx += mw + 20;
    ctx.restore();
  }
  ctx.save();
  let captionSize = small ? 26 : 28;
  ctx.font = font(faces, 'ui', 500, captionSize);
  while (captionSize > 18 && cx + ctx.measureText(w.caption).width > B.x + B.w) {
    captionSize -= 1;
    ctx.font = font(faces, 'ui', 500, captionSize);
  }
  ctx.fillStyle = w.practice ? COLORS.text : COLORS.dim;
  ctx.textBaseline = 'middle';
  ctx.fillText(w.caption, cx, y + lineH / 2);
  out.texts.push({ text: w.caption, box: { x: cx, y, w: ctx.measureText(w.caption).width, h: lineH }, area: 'text' });
  ctx.restore();
  return fits;
}

/** A price's tag on the path: its word in a small well, kept inside the band. */
function tag(ctx: Ctx, out: Drawn, P: Box, faces: Faces, text: string, x: number, y: number, o: { fg: string; bg: string; edge?: string }) {
  ctx.save();
  ctx.font = font(faces, 'display', 800, 18, 'expanded');
  const padX = 10;
  const h = 32;
  const w = spacedWidth(ctx, text, 1.4) + padX * 2;
  const bx = Math.min(Math.max(x - w / 2, P.x), P.x + P.w - w);
  const by = Math.min(Math.max(y - h / 2, P.y), P.y + P.h - h);
  roundRect(ctx, bx, by, w, h, 4);
  ctx.fillStyle = o.bg;
  ctx.fill();
  if (o.edge) {
    ctx.strokeStyle = o.edge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = o.fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  spacedText(ctx, text, bx + padX, by + h / 2 + 1, 1.4);
  ctx.restore();
  out.texts.push({ text, box: { x: bx, y: by, w, h }, area: 'panel' });
}

/**
 * Without the market's path (the venue did not answer): the trade's two real prices as two levels with the move between
 * them lit — the entry dashed, the exit (or the mark) in the trade's colour, the higher one above. Their order is the only
 * thing the heights say; no line between them pretends to be the market, and the figures stand under the band.
 */
function levels(ctx: Ctx, out: Drawn, P: Box, faces: Faces, W: number, w: CardWords, marks: PathMarks) {
  const color = toneColor(w.tone);
  const up = marks.exit > marks.entry;
  const same = marks.exit === marks.entry;
  const left = P.x > W * 0.3 ? P.x : EDGE;
  const top = P.y + P.h * 0.3;
  const bottom = P.y + P.h * 0.7;
  const yEntry = same ? P.y + P.h * 0.5 : up ? bottom : top;
  const yExit = same ? P.y + P.h * 0.5 : up ? top : bottom;
  if (!same) {
    const band = ctx.createLinearGradient(0, yEntry, 0, yExit);
    band.addColorStop(0, `rgba(${toneRgb(w.tone)},0.02)`);
    band.addColorStop(1, `rgba(${toneRgb(w.tone)},0.22)`);
    ctx.fillStyle = band;
    ctx.fillRect(left, Math.min(yEntry, yExit), W - EDGE - left, Math.abs(yExit - yEntry));
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(left, yExit);
    ctx.lineTo(W - EDGE, yExit);
    ctx.stroke();
  }
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = 'rgba(255,104,28,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, yEntry);
  ctx.lineTo(W - EDGE, yEntry);
  ctx.stroke();
  ctx.setLineDash([]);
  tag(ctx, out, P, faces, w.tags.entry, P.x, yEntry, { fg: COLORS.orange, bg: 'rgba(11,10,20,0.92)', edge: 'rgba(255,104,28,0.6)' });
  if (!same) tag(ctx, out, P, faces, marks.open ? w.tags.mark : w.tags.exit, P.x + P.w, yExit, { fg: COLORS.tile, bg: color });
}

/**
 * The market's price path across the card, out to its edge with no box round it: quiet where the person was not in the
 * trade, in the trade's colour where they were, that stretch lit, the entry's level dashed across, the entry and the exit
 * (or the mark) as dots with their tags.
 */
function panel(ctx: Ctx, out: Drawn, P: Box, faces: Faces, W: number, H: number, w: CardWords, path: readonly PathPoint[] | null, marks: PathMarks) {
  ctx.save();
  outline(ctx, W, H);
  ctx.clip();
  const market = (path ?? []).filter((p) => Number.isFinite(p.t) && p.p > 0);
  if (market.length < 2) {
    levels(ctx, out, P, faces, W, w, marks);
    ctx.restore();
    return;
  }
  // A candle says where its hour closed; the person's fills are real prices, and the path goes through them, on their candles.
  const fills = marks.exact ? [...(marks.openedAt !== null ? [{ t: marks.openedAt, p: marks.entry }] : []), { t: marks.at, p: marks.exit }] : [];
  const points = [...market.filter((p) => !fills.some((f) => f.t === p.t)), ...fills].sort((a, b) => a.t - b.t);
  // On the wide shape the path stands to the right of the words, and comes out of the card's dark on its left.
  const wide = P.x > W * 0.3;
  const left = wide ? P.x - 16 : EDGE;
  const right = W - EDGE;
  const melt = left + 120;
  // Room above the highest dot and below the lowest for their tags.
  const inner = { y: P.y + 56, h: P.h - 112 };
  const t0 = Math.min(points[0]!.t, marks.openedAt ?? marks.at);
  // The last dot and its tag need room: when the path ends with the trade, it stops short of the edge.
  const room = 96;
  const t1 = Math.max(points[points.length - 1]!.t, marks.at + ((marks.at - t0) * room) / Math.max(1, right - left - room));
  // Its first fill not read, the entry stands on no candle of the path: the scale holds it, so its level stays on the band.
  const prices = [...points.map((p) => p.p), ...(marks.exact && marks.openedAt === null ? [marks.entry] : [])];
  let lo = Math.min(...prices);
  let hi = Math.max(...prices);
  if (hi - lo < hi * 1e-6) {
    lo -= hi * 0.001;
    hi += hi * 0.001;
  }
  const X = (t: number) => left + ((t - t0) / Math.max(1, t1 - t0)) * (right - left);
  const Y = (p: number) => inner.y + (1 - (p - lo) / (hi - lo)) * inner.h;
  const color = toneColor(w.tone);
  const rgb = toneRgb(w.tone);
  // On the wide shape the path's floor is the line of the foot.
  const floor = wide ? P.y + P.h + 10 : P.y + P.h;
  /** Paint that comes out of nothing across the left end, on the wide shape; plain elsewhere. */
  const fromDark = (rgba: (alpha: number) => string, alpha: number) => {
    if (!wide) return rgba(alpha);
    const g = ctx.createLinearGradient(left, 0, melt, 0);
    g.addColorStop(0, rgba(0));
    g.addColorStop(1, rgba(alpha));
    return g;
  };

  // The trade's own stretch of time, lit, from its first fill; when that fill was not read, no stretch is named.
  const from = marks.openedAt !== null ? X(marks.openedAt) : left;
  // A trade inside one candle still shows as a stretch, standing on that candle.
  const span = Math.max(14, X(marks.at) - from);
  const start = from - (span - (X(marks.at) - from)) / 2;
  if (marks.openedAt !== null) {
    const lit = ctx.createLinearGradient(0, P.y, 0, floor);
    lit.addColorStop(0, `rgba(${rgb},0)`);
    lit.addColorStop(1, `rgba(${rgb},0.13)`);
    ctx.fillStyle = lit;
    ctx.fillRect(start, P.y, span, floor - P.y);
  }

  // The path and the light under it.
  const trace = () => {
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(X(p.t), Y(p.p)) : ctx.lineTo(X(p.t), Y(p.p))));
  };
  trace();
  ctx.lineTo(X(points[points.length - 1]!.t), floor);
  ctx.lineTo(X(points[0]!.t), floor);
  ctx.closePath();
  if (wide) ctx.fillStyle = fromDark((a) => `rgba(238,241,255,${a})`, 0.045);
  else {
    const under = ctx.createLinearGradient(0, inner.y, 0, floor);
    under.addColorStop(0, 'rgba(238,241,255,0.09)');
    under.addColorStop(1, 'rgba(238,241,255,0)');
    ctx.fillStyle = under;
  }
  ctx.fill();
  trace();
  ctx.strokeStyle = fromDark((a) => `rgba(238,241,255,${a})`, 0.46);
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // The same path while the trade was held, in the trade's colour, with its light — where its first fill says when that was.
  if (marks.openedAt !== null) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(start, P.y - 40, span, floor - P.y + 40);
    ctx.clip();
    trace();
    ctx.strokeStyle = fromDark((a) => `rgba(${rgb},${a})`, 0.25);
    ctx.lineWidth = 12;
    ctx.stroke();
    trace();
    ctx.strokeStyle = fromDark((a) => `rgba(${rgb},${a})`, 1);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // The floor the path stands on.
  if (!wide) {
    ctx.fillStyle = COLORS.line;
    ctx.fillRect(left, floor, right - left, 1);
  }

  if (!marks.exact) {
    // No price on the line: only which stretch of it was the trade, where its first fill says when that was.
    if (marks.openedAt !== null) {
      const inStretch = points.filter((p) => X(p.t) >= start && X(p.t) <= start + span);
      const high = Math.min(...(inStretch.length ? inStretch : points).map((p) => Y(p.p)));
      tag(ctx, out, P, faces, w.tags.trade, start + span / 2, high - 38, { fg: COLORS.tile, bg: color });
    }
    ctx.restore();
    return;
  }

  // The entry's level.
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = fromDark((a) => `rgba(255,104,28,${a})`, 0.62);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, Y(marks.entry));
  ctx.lineTo(right, Y(marks.entry));
  ctx.stroke();
  ctx.setLineDash([]);

  const dot = (x: number, y: number, fill: string, ring: string) => {
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
  };
  // The entry's dot stands at its fill; without that fill read, the entry is its level alone, named at the left.
  const ex = marks.openedAt !== null ? X(marks.openedAt) : P.x + 40;
  const ey = Y(marks.entry);
  const xx = X(marks.at);
  const xy = Y(marks.exit);
  if (marks.openedAt !== null) dot(ex, ey, COLORS.orange, 'rgba(255,104,28,0.28)');
  dot(xx, xy, color, `rgba(${rgb},0.3)`);

  // Their tags, off the dots and off each other: above the higher, below the lower.
  const exitAbove = xy <= ey;
  const off = 36;
  tag(ctx, out, P, faces, w.tags.entry, ex, exitAbove ? ey + off : ey - off, { fg: COLORS.orange, bg: 'rgba(11,10,20,0.92)', edge: 'rgba(255,104,28,0.6)' });
  tag(ctx, out, P, faces, marks.open ? w.tags.mark : w.tags.exit, xx, exitAbove ? xy - off : xy + off, { fg: COLORS.tile, bg: color });
  ctx.restore();
}

function statsRow(ctx: Ctx, out: Drawn, L: Layout, faces: Faces, w: CardWords) {
  const S = L.stats;
  const col = S.w / w.stats.length;
  w.stats.forEach((s, i) => {
    const x = S.x + i * col + (i > 0 ? 8 : 0);
    ctx.save();
    ctx.font = font(faces, 'display', 700, 18, 'expanded');
    ctx.fillStyle = COLORS.dim;
    ctx.textBaseline = 'top';
    const label = s.label.toUpperCase();
    spacedText(ctx, label, x, S.y, 2);
    out.texts.push({ text: label, box: { x, y: S.y, w: spacedWidth(ctx, label, 2), h: 22 }, area: 'stats' });
    let size = L.stat;
    ctx.font = font(faces, 'ui', 800, size, 'semi-expanded');
    while (size > 20 && ctx.measureText(s.value).width > col - 24) {
      size -= 2;
      ctx.font = font(faces, 'ui', 800, size, 'semi-expanded');
    }
    ctx.fillStyle = COLORS.text;
    ctx.fillText(s.value, x, S.y + 36);
    out.texts.push({ text: s.value, box: { x, y: S.y + 36, w: ctx.measureText(s.value).width, h: size }, area: 'stats' });
    ctx.restore();
    if (i > 0) {
      ctx.fillStyle = COLORS.line;
      ctx.fillRect(x - 24, S.y + 2, 1, S.h - 22);
    }
  });
}

export function foot(ctx: Ctx, out: Drawn, L: Pick<Layout, 'pad' | 'foot'>, W: number, faces: Faces, w: Pick<CardWords, 'site' | 'source'>) {
  const { y, h } = L.foot;
  ctx.fillStyle = COLORS.line;
  ctx.fillRect(L.pad, y, W - L.pad * 2, 1);
  ctx.save();
  ctx.font = font(faces, 'display', 800, 28, 'expanded');
  ctx.fillStyle = COLORS.text;
  ctx.textBaseline = 'middle';
  const sw = spacedWidth(ctx, w.site, 1.5);
  spacedText(ctx, w.site, W - L.pad - sw, y + h / 2 + 2, 1.5);
  out.texts.push({ text: w.site, box: { x: W - L.pad - sw, y, w: sw, h }, area: 'foot' });
  let size = 22;
  ctx.font = font(faces, 'ui', 500, size);
  ctx.fillStyle = COLORS.dim;
  while (size > 18 && ctx.measureText(w.source).width > W - L.pad * 2 - sw - 32) {
    size -= 1;
    ctx.font = font(faces, 'ui', 500, size);
  }
  ctx.fillText(w.source, L.pad, y + h / 2 + 2);
  out.texts.push({ text: w.source, box: { x: L.pad, y, w: ctx.measureText(w.source).width, h }, area: 'foot' });
  ctx.restore();
}

/** «PRACTICE» across the card, quiet, in the practice colour. */
export function practiceMark(ctx: Ctx, W: number, H: number, faces: Faces, stamp: string) {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate((-24 * Math.PI) / 180);
  ctx.font = font(faces, 'display', 900, Math.round(Math.min(W, H) * 0.17), 'expanded');
  ctx.fillStyle = 'rgba(79,209,255,0.11)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(stamp, 0, 0);
  ctx.restore();
}

/** Draws the card at `scale` on a canvas of `FORMATS[format]` × scale. `ok` — every word stood inside its box. */
export function drawCard(ctx: Ctx, input: CardInput, scale: number = FORMATS[input.format].scale): Drawn {
  const { format, words, faces } = input;
  const F = FORMATS[format];
  const L = LAYOUTS[format];
  const out: Drawn = { ok: true, texts: [], figure: L.figure };
  ctx.save();
  ctx.scale(scale, scale);
  background(ctx, F.width, F.height, words.practice !== null, words.tone);
  masthead(ctx, out, L, F.width, faces, words.tagline);
  panel(ctx, out, L.panel, faces, F.width, F.height, words, input.path, input.marks);
  const fits = textBlock(ctx, out, L, faces, words);
  statsRow(ctx, out, L, faces, words);
  foot(ctx, out, L, F.width, faces, words);
  if (words.practice) practiceMark(ctx, F.width, F.height, faces, words.stamp);
  ctx.restore();
  out.ok = fits && out.texts.every((t) => t.box.x >= L.pad - 1 && t.box.x + t.box.w <= F.width - L.pad + 1 && t.box.y >= 0 && t.box.y + t.box.h <= F.height);
  return out;
}
