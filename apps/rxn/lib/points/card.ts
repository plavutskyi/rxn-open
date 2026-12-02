/**
 * The points card: the season's standing of one wallet as a picture to post — in the PnL card's look
 * (`lib/share/draw.ts`): the tile with its two cut corners and its edge of light, the mark and the word, one large
 * number, the rank and the week under it, rxn.gg/points and the note at the foot. No address on it: the person shares
 * their standing, not their wallet. Drawn against the same few calls of the 2D context, so `points.test.mjs` draws it on a
 * recording stand-in and checks every word stays inside the card.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { COLORS, drawMark, FORMATS, type Box, type Ctx, type Faces } from '../share/draw.ts';
import { pointsIn, weekWord, type Say, type Standing, type View } from './view.ts';

export type PointsFormat = '1x1' | '16x9';
export const POINTS_FORMATS: readonly PointsFormat[] = ['1x1', '16x9'];

export type PointsWords = Readonly<{
  /** «SEASON 1 · POINTS». */
  kicker: string;
  /** «12,345». */
  figure: string;
  /** «Rank 12 of 340». */
  rank: string;
  /** «Week 3 of 12 · Nov 16 – Nov 22». */
  week: string;
  /** «+1,234 this week», or null. */
  gain: string | null;
  site: string;
  note: string;
}>;

/** The card's words for a wallet's standing in a snapshot, in the language of `say`. */
export function pointsCardWords(view: Pick<View, 'season' | 'week' | 'weeks' | 'from' | 'to'>, me: Standing, say: Say): PointsWords {
  const { t } = say;
  return {
    kicker: t('card.kicker', { season: view.season }),
    figure: pointsIn(say, me.points),
    rank: t('card.rank', { rank: me.rank, of: me.of }),
    week: weekWord(view, say),
    gain: me.week > 0 ? t('card.gain', { gain: `+${pointsIn(say, me.week)}` }) : null,
    site: 'rxn.gg/points',
    note: t('disclaimer'),
  };
}

export type PointsDrawn = { ok: boolean; texts: { text: string; box: Box }[] };

const EDGE = 24;
const CUT = 44;
const PAD = 72;

const font = (faces: Faces, face: 'display' | 'ui', weight: number, size: number, width = '') => `${weight} ${width ? `${width} ` : ''}${size}px ${faces[face]}`;

function outline(ctx: Ctx, W: number, H: number) {
  ctx.beginPath();
  ctx.moveTo(EDGE + CUT, EDGE);
  ctx.lineTo(W - EDGE, EDGE);
  ctx.lineTo(W - EDGE, H - EDGE - CUT);
  ctx.lineTo(W - EDGE - CUT, H - EDGE);
  ctx.lineTo(EDGE, H - EDGE);
  ctx.lineTo(EDGE, EDGE + CUT);
  ctx.closePath();
}

function background(ctx: Ctx, W: number, H: number) {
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
  glow(W * 0.96, -H * 0.06, Math.max(W, H) * 0.7, 'rgba(153,69,255,0.30)');
  glow(-W * 0.08, H * 1.08, Math.max(W, H) * 0.6, 'rgba(255,104,28,0.14)');
  glow(W * 0.3, H * 0.5, Math.max(W, H) * 0.42, 'rgba(255,104,28,0.07)');
  // «The cross», large and quiet: its long leg leaves the card up and to the right, as on the mark.
  drawMark(ctx, W - Math.max(W, H) * 0.62, H * 0.1, Math.max(W, H) * 0.7, 0.07);
  ctx.restore();
  outline(ctx, W, H);
  const edge = ctx.createLinearGradient(0, H, W, 0);
  edge.addColorStop(0, 'rgba(153,69,255,0.55)');
  edge.addColorStop(0.6, 'rgba(201,162,255,0.42)');
  edge.addColorStop(1, 'rgba(255,231,194,0.72)');
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Draws the card in CSS pixels × `scale`. */
export function drawPointsCard(ctx: Ctx, format: PointsFormat, words: PointsWords, faces: Faces, scale: number = FORMATS[format].scale): PointsDrawn {
  const { width: W, height: H } = FORMATS[format];
  const wide = format === '16x9';
  const out: PointsDrawn = { ok: true, texts: [] };
  const put = (text: string, x: number, y: number, h: number, align: 'left' | 'right' = 'left') => {
    const w = ctx.measureText(text).width;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    out.texts.push({ text, box: { x: align === 'right' ? x - w : x, y: y - h, w, h } });
  };
  ctx.save();
  ctx.scale(scale, scale);
  background(ctx, W, H);

  // Masthead: the mark and the word.
  const mh = wide ? 48 : 52;
  drawMark(ctx, PAD, 60, mh);
  ctx.font = font(faces, 'display', 900, Math.round(mh * 0.74), 'expanded');
  ctx.fillStyle = COLORS.text;
  ctx.textBaseline = 'alphabetic';
  put('RXN', PAD + mh + 14, 60 + mh * 0.76, mh * 0.74);

  // The kicker, the number as large as the width allows, the rank and the week.
  const top = wide ? 250 : 330;
  ctx.font = font(faces, 'display', 800, 26, 'expanded');
  ctx.fillStyle = COLORS.amber;
  put(words.kicker, PAD, top, 26);
  const room = W - 2 * PAD;
  let size = wide ? 220 : 236;
  ctx.font = font(faces, 'ui', 800, size, 'semi-expanded');
  while (size > 96 && ctx.measureText(words.figure).width > room) {
    size -= 8;
    ctx.font = font(faces, 'ui', 800, size, 'semi-expanded');
  }
  const figureBase = top + 30 + size * 0.86;
  const shine = ctx.createLinearGradient(PAD, figureBase - size, PAD + room, figureBase);
  shine.addColorStop(0, COLORS.text);
  shine.addColorStop(0.7, COLORS.warm);
  shine.addColorStop(1, COLORS.amber);
  ctx.fillStyle = shine;
  put(words.figure, PAD, figureBase, size * 0.74);
  ctx.font = font(faces, 'ui', 700, wide ? 40 : 44, 'semi-expanded');
  ctx.fillStyle = COLORS.text;
  const rankBase = figureBase + (wide ? 76 : 92);
  put(words.rank, PAD, rankBase, 40);
  ctx.font = font(faces, 'ui', 500, 30);
  ctx.fillStyle = COLORS.dim;
  put(words.week, PAD, rankBase + 56, 30);
  if (words.gain) {
    ctx.fillStyle = COLORS.long;
    ctx.font = font(faces, 'ui', 700, 30, 'semi-expanded');
    put(words.gain, PAD, rankBase + 104, 30);
  }

  // The foot: the site and the note.
  const foot = H - 74;
  ctx.font = font(faces, 'display', 800, 26, 'expanded');
  ctx.fillStyle = COLORS.text;
  put(words.site, PAD, foot, 26);
  ctx.font = font(faces, 'ui', 500, 22);
  ctx.fillStyle = COLORS.dim;
  put(words.note, W - PAD, foot, 22, 'right');
  ctx.restore();

  for (const t of out.texts) if (t.box.x < EDGE || t.box.x + t.box.w > W - EDGE || t.box.y < EDGE || t.box.y + t.box.h > H - EDGE) out.ok = false;
  const siteBox = out.texts.find((t) => t.text === words.site)!.box;
  const noteBox = out.texts.find((t) => t.text === words.note)!.box;
  if (siteBox.x + siteBox.w + 24 > noteBox.x) out.ok = false;
  return out;
}

/** The file a card is saved as: «rxn-points-s1-w3-1x1.png». */
export const pointsFileName = (season: number, week: number, format: PointsFormat): string => `rxn-points-s${season}-w${week}-${format}.png`;
