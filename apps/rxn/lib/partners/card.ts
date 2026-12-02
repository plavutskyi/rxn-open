/**
 * The partner's card to share: a square picture in RXN's own look (`lib/share/draw.ts` — the same tile, edge, glow and
 * mark as the PnL card) with a line about RXN, its three promises, and the partner's link as words and as a QR code, so a
 * person in a chat or on a stream opens the site with the partner's code. Nothing about anyone's money is on it: it is
 * what the partner posts in public.
 *
 * Drawn in the partner's browser on a canvas, with the site's own faces; written against the few calls of the 2D context
 * `draw.ts` names, so a test draws it on a recording stand-in and checks every word stays inside the card.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { background, COLORS, font, masthead, roundRect, type Ctx, type Drawn, type Faces } from '../share/draw.ts';

/** The picture: a square a chat shows whole, in CSS pixels; the canvas is drawn at this size. */
export const PARTNER_CARD = { width: 1080, height: 1080 } as const;

export type PartnerCardWords = Readonly<{
  /** The masthead's quiet words beside the mark. */
  tagline: string;
  /** The large line. */
  head: string;
  promises: readonly [string, string, string];
  /** Over the link, beside the QR. */
  scan: string;
  /** The link as a person types it: `rxn.gg/r/<code>`. */
  link: string;
}>;

/** A QR code as `uqr` gives it: a square of dark modules, no border. */
export type Qr = Readonly<{ size: number; data: readonly (readonly boolean[])[] }>;

const PAD = 88;
const BRAND = { y: 76, h: 56 };

/** Words broken into lines that fit `width` in the font set on `ctx`; at most `most` lines, or null when they do not fit. */
export function linesOf(ctx: Ctx, text: string, width: number, most: number): string[] | null {
  const words = text.split(/\s+/).filter(Boolean);
  // A language written without spaces (Chinese, Japanese) breaks between any two characters.
  const pieces = words.length === 1 && ctx.measureText(text).width > width ? [...text] : words;
  const glue = pieces === words ? ' ' : '';
  const out: string[] = [];
  let line = '';
  for (const piece of pieces) {
    const next = line ? `${line}${glue}${piece}` : piece;
    if (ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (!line) return null;
    out.push(line);
    line = piece;
    if (ctx.measureText(line).width > width) return null;
  }
  if (line) out.push(line);
  return out.length <= most ? out : null;
}

/** Draws the card; `ok` — every word stood inside its box at a size it could take. */
export function drawPartnerCard(ctx: Ctx, words: PartnerCardWords, faces: Faces, qr: Qr): Drawn {
  const W = PARTNER_CARD.width;
  const H = PARTNER_CARD.height;
  const out: Drawn = { ok: true, texts: [], figure: 0 };
  const inner = W - PAD * 2;
  background(ctx, W, H, false, 'flat');
  masthead(ctx, out, { pad: PAD, brand: BRAND }, W, faces, words.tagline);

  // The large line: as large as two lines of the card's width allow.
  ctx.save();
  ctx.fillStyle = COLORS.text;
  ctx.textBaseline = 'alphabetic';
  let size = 88;
  let head: string[] | null = null;
  for (; size >= 48; size -= 4) {
    ctx.font = font(faces, 'display', 900, size, 'expanded');
    head = linesOf(ctx, words.head, inner, 2);
    if (head) break;
  }
  if (!head) {
    out.ok = false;
    head = [words.head];
  }
  let y = 250;
  for (const line of head) {
    ctx.fillText(line, PAD, y);
    out.texts.push({ text: line, box: { x: PAD, y: y - size, w: ctx.measureText(line).width, h: size }, area: 'head' });
    y += Math.round(size * 1.08);
  }
  ctx.restore();

  // The three promises, each behind an orange tick: one size for all three, the largest that leaves the QR its room.
  const tile = 300;
  const tx = PAD;
  const ty = H - PAD - tile;
  ctx.save();
  y += 34;
  const GAP = 18;
  let s = 34;
  let set: string[][] | null = null;
  for (; s >= 22; s -= 2) {
    ctx.font = font(faces, 'ui', 500, s);
    const each = words.promises.map((promise) => linesOf(ctx, promise, inner - 56, 2));
    if (each.some((l) => l === null)) continue;
    const lines = each as string[][];
    const tall = lines.reduce((h, l) => h + l.length * Math.round(s * 1.3), 0) + GAP * (lines.length - 1);
    if (y + tall <= ty - 28) {
      set = lines;
      break;
    }
  }
  if (!set) {
    out.ok = false;
    s = 22;
    ctx.font = font(faces, 'ui', 500, s);
    set = words.promises.map((promise) => [promise]);
  }
  for (const lines of set) {
    ctx.strokeStyle = COLORS.orange;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(PAD + 4, y - s * 0.36);
    ctx.lineTo(PAD + 14, y - s * 0.12);
    ctx.lineTo(PAD + 32, y - s * 0.66);
    ctx.stroke();
    ctx.fillStyle = COLORS.text;
    for (const line of lines) {
      ctx.fillText(line, PAD + 56, y);
      out.texts.push({ text: line, box: { x: PAD + 56, y: y - s, w: ctx.measureText(line).width, h: s }, area: 'promise' });
      y += Math.round(s * 1.3);
    }
    y += GAP;
  }
  ctx.restore();

  // The QR on a light tile, the link beside it.
  ctx.save();
  roundRect(ctx, tx, ty, tile, tile, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  const quiet = 22;
  const cell = (tile - quiet * 2) / qr.size;
  ctx.fillStyle = COLORS.ink;
  for (let r = 0; r < qr.size; r += 1) for (let c = 0; c < qr.size; c += 1) if (qr.data[r]?.[c]) ctx.fillRect(tx + quiet + c * cell, ty + quiet + r * cell, Math.ceil(cell), Math.ceil(cell));
  ctx.restore();

  ctx.save();
  const lx = tx + tile + 44;
  const room = W - PAD - lx;
  ctx.font = font(faces, 'ui', 500, 30);
  ctx.fillStyle = COLORS.dim;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(words.scan, lx, ty + 96);
  out.texts.push({ text: words.scan, box: { x: lx, y: ty + 66, w: ctx.measureText(words.scan).width, h: 30 }, area: 'scan' });
  if (ctx.measureText(words.scan).width > room) out.ok = false;
  let ls = 56;
  for (; ls >= 30; ls -= 2) {
    ctx.font = font(faces, 'display', 800, ls, 'expanded');
    if (ctx.measureText(words.link).width <= room) break;
  }
  if (ctx.measureText(words.link).width > room) out.ok = false;
  const gold = ctx.createLinearGradient(lx, 0, lx + room, 0);
  gold.addColorStop(0, COLORS.amber);
  gold.addColorStop(1, COLORS.warm);
  ctx.fillStyle = gold;
  ctx.fillText(words.link, lx, ty + 96 + ls + 18);
  out.texts.push({ text: words.link, box: { x: lx, y: ty + 114, w: ctx.measureText(words.link).width, h: ls }, area: 'link' });
  ctx.restore();
  return out;
}
