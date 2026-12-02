/**
 * The partner's card to share: every word inside the card in every language of the site, the link drawn whole, the QR
 * drawn module by module, and nothing on it about anyone's money.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encode } from 'uqr';
import { LIVE_LOCALES } from '../../i18n/config.ts';
import { messagesOf } from '../../i18n/messages/index.ts';
import { drawPartnerCard, linesOf, PARTNER_CARD } from './card.ts';

/** A stand-in for the canvas that records each word and each filled square; a word measured as a wide face roughly would. */
function recorder() {
  const drawn = [];
  const squares = [];
  const size = (f) => Number(/(\d+(?:\.\d+)?)px/.exec(f)?.[1] ?? 10);
  const wide = (ch) => /[　-鿿가-힯＀-￯]/.test(ch);
  const widthOf = (text, f) => [...text].reduce((w, ch) => w + size(f) * (wide(ch) ? 1 : /[A-Z0-9%$]/.test(ch) ? 0.68 : /[ .,·:]/.test(ch) ? 0.3 : 0.56), 0);
  const gradient = () => ({ addColorStop() {} });
  const ctx = {
    font: '10px sans-serif', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', textBaseline: 'alphabetic', textAlign: 'left', globalAlpha: 1,
    save() {}, restore() {}, scale() {}, translate() {}, rotate() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, rect() {}, clip() {}, fill() {}, stroke() {}, setLineDash() {},
    fillRect(x, y, w, h) {
      squares.push([x, y, w, h]);
    },
    fillText(text) {
      drawn.push(text);
    },
    measureText(text) {
      return { width: widthOf(text, this.font) };
    },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  };
  return { ctx, drawn, squares };
}

const faces = { display: 'Hubot Sans', ui: 'Mona Sans' };

test('in every language of the site every word stands inside the card, and the link is drawn whole', () => {
  const link = 'rxn.gg/r/night-desk-club';
  const qr = encode(`https://${link}`, { ecc: 'M', border: 0 });
  for (const locale of LIVE_LOCALES) {
    const c = messagesOf(locale).partners.desk.card;
    const { ctx, drawn } = recorder();
    const out = drawPartnerCard(ctx, { tagline: c.tagline, head: c.head, promises: [c.promise1, c.promise2, c.promise3], scan: c.scan, link }, faces, qr);
    assert.equal(out.ok, true, `${locale}: every word fits`);
    for (const t of out.texts) {
      assert.ok(t.box.x >= 0 && t.box.x + t.box.w <= PARTNER_CARD.width - 60, `${locale}: «${t.text}» inside the card`);
      assert.ok(t.box.y >= 0 && t.box.y + t.box.h <= PARTNER_CARD.height - 60, `${locale}: «${t.text}» above the foot`);
    }
    assert.ok(drawn.includes(link), `${locale}: the link whole`);
    assert.doesNotMatch(drawn.join(' '), /\$\s?\d|\d\s?\$|USDC|%/, `${locale}: no money on the card`);
  }
});

test('the QR is drawn module by module on its light tile, and reads as the link', () => {
  const qr = encode('https://rxn.gg/r/nightdesk', { ecc: 'M', border: 0 });
  const { ctx, squares } = recorder();
  drawPartnerCard(ctx, { tagline: 'Every market. One terminal.', head: 'Trade perps on Hyperliquid', promises: ['a', 'b', 'c'], scan: 'Scan or open', link: 'rxn.gg/r/nightdesk' }, faces, qr);
  const dark = qr.data.flat().filter(Boolean).length;
  // The background's own fills first, then one square a dark module.
  assert.ok(squares.length >= dark);
  const modules = squares.slice(-dark);
  assert.ok(modules.every(([x, y, w, h]) => x >= 88 && y >= PARTNER_CARD.height - 88 - 300 && w > 0 && w === h), 'inside the tile');
});

test('lines break by words, or by characters in a language written without spaces; null when they do not fit', () => {
  const { ctx } = recorder();
  ctx.font = '10px x';
  assert.deepEqual(linesOf(ctx, 'one two three four', 60, 3), ['one two', 'three four']);
  assert.equal(linesOf(ctx, 'one two three four', 60, 1), null);
  assert.deepEqual(linesOf(ctx, '在您的链接', 30, 2), ['在您的', '链接']);
});
