/** A grid that leads its range says each move in one sentence — in the page's language, or not at all. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import uk from '../../i18n/messages/uk/grid.ts';
import { translator } from '../../i18n/t.ts';
import { gridMoveWords, gridSay, gridSpeaks, speakGrid } from './grid-words.ts';

const move = (over = {}) => ({ at: Date.UTC(2026, 10, 12, 14, 5), way: 'up', stopped: false, from: { lower: 1_900, upper: 2_100 }, to: { lower: 2_280, upper: 2_520 }, lossLeft: 30, orders: 10, of: 10, share: 1, ...over });
const px = (v) => v.toLocaleString('en-US');
const at = () => '14:05';

test('a move in one sentence: which way and the new range; after a stop, what it risks of the loss left — and fewer orders when cut', () => {
  assert.equal(gridMoveWords(move(), px, gridSay, at), 'At 14:05 the price left the range above, and the range moved to 2,280–2,520.');
  assert.equal(gridMoveWords(move({ way: 'down', stopped: true, lossLeft: 12.5 }), px, gridSay, at), 'At 14:05 the stop closed the position; the new range 2,280–2,520 risks only the $12.50 of loss left.');
  assert.equal(gridMoveWords(move({ way: 'down', stopped: true, lossLeft: 3, orders: 4, share: 0.4 }), px, gridSay, at), 'At 14:05 the stop closed the position; the new range 2,280–2,520 holds 4 of 10 orders to fit the $3.00 of loss left.');
  assert.doesNotMatch(gridMoveWords(move(), px, gridSay, at), /[{}]|undefined|NaN/, 'no technical text');
});

test('the page’s language or nothing: English on an English page; on a Ukrainian one only once its panel handed its words', () => {
  const was = globalThis.document;
  try {
    globalThis.document = { documentElement: { lang: 'en' } };
    assert.equal(gridSpeaks(), true, 'English page, English words');
    globalThis.document = { documentElement: { lang: 'uk' } };
    assert.equal(gridSpeaks(), false, 'a Ukrainian page before the grid’s panel drew: not English');
    speakGrid(translator('uk', { grid: uk }, 'grid'), 'uk-UA');
    assert.equal(gridSpeaks(), true);
    assert.match(gridMoveWords(move(), px), /ціна вийшла з діапазону угору/);
  } finally {
    globalThis.document = was;
  }
});
