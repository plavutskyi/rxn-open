/**
 * A partner's picture badge for the places that allow no frame — a README, a forum, a mail: an SVG picture,
 * linked to RXN by the partner's own `<a>` (`link.ts` `badgeHtml`). «Trade on RXN» alone, or a market's ticker, price and
 * day beside it. A picture runs nothing and loads nothing: no script, no style block, no font file — attributes only,
 * each text's width fixed by `textLength`, so any face the reader has fits it. Pure.
 */

import { esc } from '../news/markdown.ts';

/** About how wide a face at 11px draws a letter: a wide one (CJK, Hangul, kana) about twice a Latin one. */
function widthOf(text: string): number {
  let w = 0;
  for (const ch of text) w += /[⺀-鿿가-힯＀-￯]/.test(ch) ? 11.5 : /[il.,:;|'!·]/.test(ch) ? 3.6 : /[mwMW%]/.test(ch) ? 9.4 : 6.9;
  return Math.ceil(w);
}

const H = 20;
const PAD = 7;

/** One badge: the market's words on ink (when there are any), then the action on RXN's orange. */
export function badgeSvg(action: string, market: Readonly<{ words: string; tone: 'up' | 'down' | null }> | null, title: string): string {
  const aw = widthOf(action) + PAD * 2;
  const mw = market ? widthOf(market.words) + PAD * 2 : 0;
  const w = aw + mw;
  const text = (x: number, width: number, words: string, fill: string, weight = 'normal') =>
    `<text x="${x}" y="14" fill="${fill}" font-weight="${weight}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${esc(words)}</text>`;
  const left = market ? `<rect width="${mw}" height="${H}" fill="#16122b"/>${text(PAD, mw - PAD * 2, market.words, '#eef1ff')}` : '';
  const right = `<rect x="${mw}" width="${aw}" height="${H}" fill="#ff681c"/>${text(mw + PAD, aw - PAD * 2, action, '#160a03', 'bold')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><clipPath id="r"><rect width="${w}" height="${H}" rx="4"/></clipPath><g clip-path="url(#r)" font-family="Verdana,'DejaVu Sans',system-ui,sans-serif" font-size="11">${left}${right}</g></svg>`;
}
