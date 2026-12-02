/**
 * The results card drawn on a canvas in the person's browser, in the PnL card's own look (`draw.ts`): the tile of
 * the mark as its outline, «the cross» large and quiet behind, the mark and «Every market. One terminal.» on top. Then
 * whose results and the period as chips, the result as one large number with what it is of under it, the running net of
 * the period as a quiet line (no axis: its shape, not its sizes), and the figures as a grid of tiles — volume and fees
 * first, since every fee is in the result. The source and the days at the foot, and rxn.gg. A practice card wears the
 * practice colour on its edge, its sign and «PRACTICE» across it.
 *
 * Nothing is fetched here and nothing leaves the page: the words come from `results.ts`, the faces are the site's own.
 * Written against the few calls of the 2D context `draw.ts` uses, so a test can check every word stays inside its box.
 * Words are sized for the picture a timeline shows, about half this size: nothing under 18 px.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { background, chip, COLORS, font, FORMATS, masthead, practiceMark, roundRect, spacedText, spacedWidth, toneColor, toneRgb, toneTop, type Box, type Ctx, type Drawn, type Faces, type Format } from './draw.ts';
import type { ResultsWords } from './results.ts';

type Layout = Readonly<{
  pad: number;
  brand: Readonly<{ y: number; h: number }>;
  /** The chips, the number, its caption. */
  text: Box;
  /** The running net's line. */
  curve: Box;
  /** The tiles: columns × rows. */
  grid: Box & Readonly<{ cols: number; rows: number; gap: number }>;
  foot: Readonly<{ y: number; h: number }>;
  figure: number;
  value: number;
}>;

export const RESULT_LAYOUTS: Readonly<Record<Exclude<Format, '16x9'>, Layout>> = {
  wide: { pad: 56, brand: { y: 44, h: 40 }, text: { x: 56, y: 104, w: 500, h: 250 }, curve: { x: 56, y: 372, w: 500, h: 148 }, grid: { x: 584, y: 104, w: 560, h: 416, cols: 2, rows: 3, gap: 12 }, foot: { y: 548, h: 52 }, figure: 132, value: 36 },
  '4x5': { pad: 72, brand: { y: 64, h: 52 }, text: { x: 72, y: 150, w: 936, h: 370 }, curve: { x: 72, y: 520, w: 936, h: 200 }, grid: { x: 72, y: 744, w: 936, h: 440, cols: 2, rows: 3, gap: 16 }, foot: { y: 1216, h: 70 }, figure: 224, value: 50 },
  '1x1': { pad: 72, brand: { y: 56, h: 48 }, text: { x: 72, y: 126, w: 936, h: 330 }, curve: { x: 72, y: 470, w: 936, h: 120 }, grid: { x: 72, y: 616, w: 936, h: 290, cols: 3, rows: 2, gap: 16 }, foot: { y: 938, h: 70 }, figure: 184, value: 44 },
};

export type ResultFormat = keyof typeof RESULT_LAYOUTS;
export const RESULT_FORMAT_IDS: readonly ResultFormat[] = ['4x5', '1x1', 'wide'];

/** A point of the running net: ms and the net then, from zero at the period's start. */
export type NetPoint = Readonly<{ t: number; v: number }>;

export type ResultsInput = Readonly<{ format: ResultFormat; words: ResultsWords; faces: Faces; curve: readonly NetPoint[]; from: number; to: number }>;

/** The chips, the large number and its caption — the number as large as its box allows. */
function textBlock(ctx: Ctx, out: Drawn, L: Layout, faces: Faces, w: ResultsWords): boolean {
  const B = L.text;
  const small = L.figure < 180;
  const chipH = small ? 40 : 46;
  const chipFont = font(faces, 'display', 800, small ? 20 : 22, 'expanded');
  let y = B.y;
  let x = B.x;
  const row = (text: string, o: Parameters<typeof chip>[7]) => {
    // A chip that would leave the box starts the next row.
    ctx.save();
    ctx.font = o.font;
    const wide = spacedWidth(ctx, text, o.spacing ?? 0) + (o.padX ?? 16) * 2;
    ctx.restore();
    if (x > B.x && x + wide > B.x + B.w) {
      x = B.x;
      y += chipH + 10;
    }
    x += chip(ctx, out, 'text', x, y, chipH, text, o) + 10;
  };
  if (w.practice) row(w.practice.toLocaleUpperCase(w.locale), { font: chipFont, fg: COLORS.tile, bg: COLORS.practice, spacing: 1.6 });
  row(w.scope, { font: chipFont, fg: COLORS.violetSoft, bg: 'rgba(153,69,255,0.14)', edge: 'rgba(153,69,255,0.45)', spacing: 1.8 });
  if (w.name) row(w.name, { font: font(faces, 'ui', 700, small ? 20 : 22), fg: COLORS.text, bg: 'rgba(238,241,255,0.07)', edge: 'rgba(238,241,255,0.18)', padX: 14 });
  row(w.period, { font: chipFont, fg: COLORS.text, bg: 'rgba(238,241,255,0.07)', edge: 'rgba(238,241,255,0.18)', spacing: 1.8 });
  y += chipH + (small ? 18 : 26);

  const capSize = small ? 24 : 28;
  // A caption too long for one line at a little under its size goes on two, split where its parts meet (« · »).
  ctx.save();
  ctx.font = font(faces, 'ui', 500, capSize - 4);
  const long = ctx.measureText(w.caption).width > B.w;
  ctx.restore();
  const cut = long ? w.caption.lastIndexOf(' · ') : -1;
  const captions = cut > 0 ? [w.caption.slice(0, cut), w.caption.slice(cut + 3)] : [w.caption];
  const lines = captions.length + (w.second ? 1 : 0);
  const room = B.y + B.h - y - lines * (capSize + 12);
  ctx.save();
  ctx.font = font(faces, 'ui', 800, L.figure, 'semi-expanded');
  const atSize = ctx.measureText(w.figure).width;
  ctx.restore();
  let figure = Math.min(L.figure, Math.floor((L.figure * B.w) / Math.max(1, atSize)), Math.floor(room / 0.86));
  const fits = figure >= L.figure * 0.55;
  figure = Math.max(figure, Math.round(L.figure * 0.55));
  out.figure = figure;
  ctx.save();
  ctx.font = font(faces, 'ui', 800, figure, 'semi-expanded');
  const base = y + figure * 0.76;
  const fill = ctx.createLinearGradient(0, base - figure * 0.74, 0, base);
  fill.addColorStop(0, toneTop(w.tone));
  fill.addColorStop(0.75, toneColor(w.tone));
  ctx.fillStyle = fill;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText(w.figure, B.x - figure * 0.03, base);
  const fw = ctx.measureText(w.figure).width;
  out.texts.push({ text: w.figure, box: { x: B.x, y, w: fw - figure * 0.03, h: figure * 0.84 }, area: 'text' });
  ctx.restore();
  y += figure * 0.86 + 6;

  let over = false;
  const say = (text: string, size: number, color: string, weight: number) => {
    ctx.save();
    let s = size;
    ctx.font = font(faces, 'ui', weight, s);
    while (s > 18 && ctx.measureText(text).width > B.w) {
      s -= 1;
      ctx.font = font(faces, 'ui', weight, s);
    }
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, B.x, y + (capSize + 8) / 2);
    const tw = ctx.measureText(text).width;
    out.texts.push({ text, box: { x: B.x, y, w: tw, h: capSize + 8 }, area: 'text' });
    if (tw > B.w + 1) over = true;
    ctx.restore();
    y += capSize + 12;
  };
  for (const line of captions) say(line, capSize, w.practice ? COLORS.text : COLORS.dim, 500);
  if (w.second) say(w.second, capSize, toneColor(w.tone), 700);
  return fits && !over && y <= B.y + B.h + 4;
}

/** The period's running net as a quiet line from zero, with the zero dashed: its shape over the days, no figure on it. */
function curve(ctx: Ctx, C: Box, tone: ResultsWords['tone'], points: readonly NetPoint[], from: number, to: number): boolean {
  const pts = [{ t: from, v: 0 }, ...points.filter((p) => p.t >= from && p.t <= to && Number.isFinite(p.v))];
  if (pts.length < 3 || to <= from) return false;
  const lo = Math.min(0, ...pts.map((p) => p.v));
  const hi = Math.max(0, ...pts.map((p) => p.v));
  if (hi - lo <= 0) return false;
  const X = (t: number) => C.x + ((t - from) / (to - from)) * C.w;
  const Y = (v: number) => C.y + 8 + (1 - (v - lo) / (hi - lo)) * (C.h - 16);
  const rgb = toneRgb(tone);
  ctx.save();
  // A step line: the net changes at a fill or an hour of funding, and holds between them.
  const trace = () => {
    ctx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(X(p.t), Y(p.v));
      else {
        ctx.lineTo(X(p.t), Y(pts[i - 1]!.v));
        ctx.lineTo(X(p.t), Y(p.v));
      }
    });
    ctx.lineTo(X(to), Y(pts[pts.length - 1]!.v));
  };
  trace();
  ctx.lineTo(X(to), Y(0));
  ctx.lineTo(X(from), Y(0));
  ctx.closePath();
  const g = ctx.createLinearGradient(0, C.y, 0, C.y + C.h);
  g.addColorStop(0, `rgba(${rgb},0.16)`);
  g.addColorStop(1, `rgba(${rgb},0.02)`);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(238,241,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(C.x, Y(0));
  ctx.lineTo(C.x + C.w, Y(0));
  ctx.stroke();
  ctx.setLineDash([]);
  trace();
  ctx.strokeStyle = toneColor(tone);
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
  return true;
}

/**
 * The foot: rxn.gg at the right, the source and the days right beside it — X writes the page's title over the card's
 * lower left, so that corner keeps only the rule.
 */
function footRight(ctx: Ctx, out: Drawn, L: Layout, W: number, faces: Faces, w: ResultsWords, wide: boolean) {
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
  // On the wide card X writes the page's title over the lower left: the words keep to the right of the left column.
  const left = wide ? L.grid.x : L.pad;
  const room = W - L.pad - sw - 28 - left;
  const fit = (text: string) => {
    let size = 22;
    ctx.font = font(faces, 'ui', 500, size);
    while (size > 18 && ctx.measureText(text).width > room) {
      size -= 1;
      ctx.font = font(faces, 'ui', 500, size);
    }
    return ctx.measureText(text).width <= room;
  };
  // The whole line when it fits; else the days and what is left out — the font set for whichever is drawn.
  let text = w.source;
  if (!fit(text)) {
    text = w.sourceShort;
    fit(text);
  }
  const tw = ctx.measureText(text).width;
  const x = Math.max(left, W - L.pad - sw - 28 - tw);
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(text, x, y + h / 2 + 2);
  out.texts.push({ text, box: { x, y, w: tw, h }, area: 'foot' });
  ctx.restore();
}

/** The figures as tiles: a small capital label over a large value, the value in its tone where it has one. */
function tiles(ctx: Ctx, out: Drawn, L: Layout, faces: Faces, w: ResultsWords): boolean {
  const G = L.grid;
  const n = w.stats.length;
  if (n === 0) return true;
  const rows = Math.min(G.rows, Math.ceil(n / G.cols));
  const cw = (G.w - G.gap * (G.cols - 1)) / G.cols;
  const ch = (G.h - G.gap * (G.rows - 1)) / G.rows;
  // Fewer tiles stand higher: the grid keeps its top.
  let ok = true;
  w.stats.forEach((s, i) => {
    const c = i % G.cols;
    const r = Math.floor(i / G.cols);
    if (r >= rows) return;
    const x = G.x + c * (cw + G.gap);
    const y = G.y + r * (ch + G.gap);
    // The last tile of a short row takes the row's rest: no empty cell at the end.
    const span = i === n - 1 ? G.cols - c : 1;
    const tw = cw * span + G.gap * (span - 1);
    ctx.save();
    roundRect(ctx, x, y, tw, ch, 10);
    ctx.fillStyle = 'rgba(238,241,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(238,241,255,0.10)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const padX = 20;
    ctx.font = font(faces, 'display', 700, 18, 'expanded');
    ctx.fillStyle = COLORS.dim;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const label = s.label.toLocaleUpperCase(w.locale);
    let spacing = 2;
    while (spacing > 0 && spacedWidth(ctx, label, spacing) > tw - padX * 2) spacing -= 0.5;
    spacedText(ctx, label, x + padX, y + 18, spacing);
    const lw = spacedWidth(ctx, label, spacing);
    out.texts.push({ text: label, box: { x: x + padX, y: y + 18, w: lw, h: 22 }, area: 'stats' });
    if (lw > tw - padX * 2) ok = false;
    let size = L.value;
    ctx.font = font(faces, 'ui', 800, size, 'semi-expanded');
    while (size > 22 && ctx.measureText(s.value).width > tw - padX * 2) {
      size -= 2;
      ctx.font = font(faces, 'ui', 800, size, 'semi-expanded');
    }
    ctx.fillStyle = s.tone === 'up' ? COLORS.long : s.tone === 'down' ? COLORS.short : COLORS.text;
    ctx.textBaseline = 'alphabetic';
    const vy = y + ch - Math.max(18, (ch - 22 - size) / 2.4);
    ctx.fillText(s.value, x + padX, vy);
    const vw = ctx.measureText(s.value).width;
    out.texts.push({ text: s.value, box: { x: x + padX, y: vy - size * 0.78, w: vw, h: size * 0.78 }, area: 'stats' });
    if (vw > tw - padX * 2 || vy - size * 0.78 < y + 44) ok = false;
    ctx.restore();
  });
  return ok;
}

/** Draws the results card at `scale` on a canvas of `FORMATS[format]` × scale. `ok` — every word stood inside its box. */
export function drawResults(ctx: Ctx, input: ResultsInput, scale: number = FORMATS[input.format].scale): Drawn {
  const { format, words, faces } = input;
  const F = FORMATS[format];
  const L = RESULT_LAYOUTS[format];
  const out: Drawn = { ok: true, texts: [], figure: L.figure };
  ctx.save();
  ctx.scale(scale, scale);
  background(ctx, F.width, F.height, words.practice !== null, words.tone);
  masthead(ctx, out, L, F.width, faces, words.tagline);
  const drawn = curve(ctx, L.curve, words.tone, input.curve, input.from, input.to);
  // No line to draw (an agent's few weeks): the words take its room, and the number may grow into it.
  const room = L.curve.y + L.curve.h - L.text.y;
  const T = drawn ? L : { ...L, text: { ...L.text, y: L.text.y + Math.round((room - L.text.h) / 2), h: L.text.h }, figure: L.figure };
  const fits = textBlock(ctx, out, T, faces, words);
  const grid = tiles(ctx, out, L, faces, words);
  footRight(ctx, out, L, F.width, faces, words, format === 'wide');
  if (words.practice) practiceMark(ctx, F.width, F.height, faces, words.stamp);
  ctx.restore();
  // Inside the picture's pad, and the words of the left column inside their own column (never under the tiles).
  out.ok = fits && grid && out.texts.every((t) => t.box.x >= L.pad - 1 && t.box.x + t.box.w <= F.width - L.pad + 1 && t.box.y >= 0 && t.box.y + t.box.h <= F.height && (t.area !== 'text' || t.box.x + t.box.w <= L.text.x + L.text.w + 1));
  return out;
}
