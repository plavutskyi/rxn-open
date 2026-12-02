import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BLOCK_MIN, POSITIONS_BAND, presetOf, QUIET_BAND, TICKET_ROOM } from './blocks.ts';

const GAP = 8;
const area = (width, height) => ({ x: 16, y: 64, width, height });
const trade = (width, height) => presetOf('trade', area(width, height)).rects;

test('Trade on a big desk: the positions in a band across the foot, two positions high, the chart and the book over it', () => {
  const r = trade(2500, 1300);
  assert.ok(r.get('positions').height >= POSITIONS_BAND, 'two positions and the way to reset stand in it');
  assert.equal(r.get('positions').width, 2500, 'across the whole desk');
  assert.equal(r.get('chart').height, 1300 - r.get('positions').height - GAP);
  assert.equal(r.get('trade').height, r.get('chart').height, 'the ticket gives up the height it only half filled');
  assert.ok(r.get('trade').height >= TICKET_ROOM, 'and still shows a filled ticket whole');
});

test('Trade on 1920×1080 and on a laptop: the ticket keeps the whole height, the band — never under two positions — under the chart and the book', () => {
  for (const [w, h] of [[1888, 960], [1408, 820], [1248, 720]]) {
    const r = trade(w, h);
    assert.equal(r.get('trade').height, h);
    assert.ok(r.get('positions').height >= POSITIONS_BAND, `${w}×${h}: the band is ${r.get('positions').height} high (150 at 1440×900 showed one row)`);
    assert.equal(r.get('positions').width, r.get('chart').width + GAP + r.get('book').width);
    assert.ok(r.get('chart').height >= h * 0.65, `${w}×${h}: the chart keeps ${r.get('chart').height} px`);
  }
});

test('every block of Trade stands inside the desk, none under the least it shrinks to, none over another', () => {
  for (const [w, h] of [[1888, 960], [1408, 820], [1250, 688], [2500, 1300], [1000, 600]]) {
    const r = trade(w, h);
    const list = [...r.entries()];
    for (const [id, rect] of list) {
      assert.ok(rect.x >= 16 && rect.y >= 64 && rect.x + rect.width <= 16 + w && rect.y + rect.height <= 64 + h, `${w}×${h}: ${id} stands inside`);
      assert.ok(rect.height >= BLOCK_MIN[id].height, `${w}×${h}: ${id} is ${rect.height} high`);
    }
    for (const [a, ra] of list) {
      for (const [b, rb] of list) {
        if (a >= b) continue;
        const apart = ra.x + ra.width <= rb.x || rb.x + rb.width <= ra.x || ra.y + ra.height <= rb.y || rb.y + rb.height <= ra.y;
        assert.ok(apart, `${w}×${h}: ${a} and ${b} do not overlap`);
      }
    }
  }
});

test('Scalp with several markets: the book block wider, the chart wide enough for its ladder beside the candles', () => {
  for (const [w, h] of [[1408, 820], [1888, 960], [2500, 1300], [1000, 600]]) {
    const one = presetOf('scalp', area(w, h)).rects;
    const multi = presetOf('scalp', area(w, h), true).rects;
    assert.ok(multi.get('book').width >= one.get('book').width, `${w}: never narrower`);
    assert.ok(multi.get('trade').width >= BLOCK_MIN.trade.width, `${w}: the ticket at its least or more`);
    assert.equal(multi.get('book').x + multi.get('book').width + GAP, multi.get('chart').x, `${w}: the chart beside the book`);
    assert.equal(multi.get('chart').x + multi.get('chart').width + GAP, multi.get('trade').x, `${w}: the ticket beside the chart`);
    assert.equal(multi.get('trade').x + multi.get('trade').width, 16 + w, `${w}: edge to edge`);
    for (const id of ['book', 'chart', 'positions', 'trade']) assert.equal(multi.get(id).height, one.get(id).height, `${w}: ${id}'s height`);
  }
  // On a 1440 laptop: two books of at least 212 px each (the tiles' own least, `components/scalp/scalp.module.css`), and a
  // chart over 640 px inside the core chart's own padding (10 px a side) — the core lays its ladder under the candles in a
  // narrower one.
  for (const w of [1408, 1888, 2500]) {
    const r = presetOf('scalp', area(w, 820), true).rects;
    assert.ok(r.get('book').width >= 2 * 212 + 1 + 2, `${w}: two books side by side (${r.get('book').width})`);
    assert.ok(r.get('chart').width - 20 > 640, `${w}: the ladder beside the candles (${r.get('chart').width})`);
  }
  assert.ok(presetOf('scalp', area(2500, 1300), true).rects.get('book').width >= 4 * 212 + 3, 'four in a row on a wide screen');
  assert.deepEqual(presetOf('scalp', area(1408, 820), false), presetOf('scalp', area(1408, 820)), 'off, Scalp stands as it did');
});

test('Scalp with the ladder: the book block holds the tape, narrower, and the chart keeps its ladder beside the candles', () => {
  for (const [w, h] of [[1248, 740], [1408, 820], [1888, 960], [2500, 1300]]) {
    const plain = presetOf('scalp', area(w, h)).rects;
    const r = presetOf('scalp', area(w, h), false, true).rects;
    assert.ok(r.get('book').width <= plain.get('book').width, `${w}: never wider than without the ladder`);
    assert.ok(r.get('book').width >= BLOCK_MIN.book.width, `${w}: the tape at its least or more`);
    // The core lays its ladder under the candles in a chart of 640 px or less inside its own padding (10 px a side).
    assert.ok(r.get('chart').width - 20 > 640, `${w}: the ladder beside the candles (${r.get('chart').width})`);
    assert.equal(r.get('trade').x + r.get('trade').width, 16 + w, `${w}: edge to edge`);
    for (const id of ['book', 'chart', 'positions', 'trade']) assert.equal(r.get(id).height, plain.get(id).height, `${w}: ${id}'s height`);
  }
  assert.deepEqual(presetOf('scalp', area(1408, 820), true, true), presetOf('scalp', area(1408, 820), true), 'several markets: as they stand');
  assert.deepEqual(presetOf('trade', area(1408, 820), false, true), presetOf('trade', area(1408, 820)), 'Trade: as it stands');
});

test('with nothing to show, the positions band stands at its least and the chart and the book take the height', () => {
  assert.equal(QUIET_BAND, BLOCK_MIN.positions.height);
  for (const view of ['trade', 'scalp']) {
    for (const [w, h] of [[1408, 776], [1248, 700], [1888, 1000], [2528, 1300]]) {
      const usual = presetOf(view, area(w, h)).rects;
      const quiet = presetOf(view, area(w, h), false, false, true).rects;
      assert.equal(quiet.get('positions').height, QUIET_BAND, `${view} ${w}×${h}: the band at its least`);
      assert.ok(quiet.get('positions').height < usual.get('positions').height, `${view} ${w}×${h}: lower than with positions`);
      assert.ok(quiet.get('chart').height > usual.get('chart').height, `${view} ${w}×${h}: the chart takes the height`);
      assert.equal(quiet.get('chart').height + 8 + quiet.get('positions').height, h, `${view} ${w}×${h}: the column is whole`);
      // Nothing but heights and the band's own place moves: every block keeps its column.
      for (const id of ['chart', 'book', 'trade', 'positions']) {
        assert.equal(quiet.get(id).x, usual.get(id).x, `${view} ${w}×${h}: ${id} keeps its left edge`);
        if (id !== 'positions' && id !== 'trade') assert.equal(quiet.get(id).width, usual.get(id).width, `${view} ${w}×${h}: ${id} keeps its width`);
        assert.ok(quiet.get(id).height >= BLOCK_MIN[id].height, `${view} ${w}×${h}: ${id} at or over its least`);
      }
    }
  }
  // The 1440 × 900 laptop of the designer's frame: 220 px of an empty table become 150, and the chart and the book grow by 70.
  const usual = trade(1408, 776);
  const quiet = presetOf('trade', area(1408, 776), false, false, true).rects;
  assert.equal(usual.get('positions').height - quiet.get('positions').height, 70);
  assert.equal(quiet.get('book').height - usual.get('book').height, 70);
  // Research has no positions block: it stands as it did.
  assert.deepEqual(presetOf('research', area(1408, 776), false, false, true), presetOf('research', area(1408, 776)));
  // Unsaid, every view stands as it did.
  for (const view of ['trade', 'scalp', 'research']) assert.deepEqual(presetOf(view, area(1408, 776), false, false, false), presetOf(view, area(1408, 776)));
});

test('PRO views (simple, multichart, screener) stand inside the desk with zero overlap across screen sizes', () => {
  for (const view of ['simple', 'multichart', 'screener']) {
    for (const [w, h] of [[1888, 960], [1408, 820], [1248, 720], [2500, 1300]]) {
      const preset = presetOf(view, area(w, h));
      assert.ok(preset.order.length >= 2);
      const list = [...preset.rects.entries()];
      for (const [id, rect] of list) {
        assert.ok(rect.x >= 16 && rect.y >= 64 && rect.x + rect.width <= 16 + w && rect.y + rect.height <= 64 + h, `${view} ${w}×${h}: ${id} inside`);
        assert.ok(rect.width >= 240 && rect.height >= 150, `${view} ${w}×${h}: ${id} readable (${rect.width}×${rect.height})`);
      }
      for (const [a, ra] of list) {
        for (const [b, rb] of list) {
          if (a >= b) continue;
          const apart = ra.x + ra.width <= rb.x || rb.x + rb.width <= ra.x || ra.y + ra.height <= rb.y || rb.y + rb.height <= ra.y;
          assert.ok(apart, `${view} ${w}×${h}: ${a} and ${b} do not overlap`);
        }
      }
    }
  }
  const multi = presetOf('multichart', area(1888, 960));
  assert.deepEqual(multi.order, ['chart', 'chart:2', 'chart:3', 'chart:4', 'trade']);
});
