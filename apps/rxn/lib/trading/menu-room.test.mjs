import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitOf } from './menu-room.ts';

const row = { top: 600, bottom: 640 };

test('a list that fits below opens down, whole', () => {
  assert.deepEqual(fitOf(250, row, { top: 0, bottom: 1080 }), { up: false, cap: null });
});

test('on a 900 px screen the five kinds no longer fit below the row: the list opens up, whole', () => {
  assert.deepEqual(fitOf(270, row, { top: 0, bottom: 900 }), { up: true, cap: null });
});

test('room on neither side: the larger side, cut to it and scrolled', () => {
  assert.deepEqual(fitOf(400, row, { top: 380, bottom: 900 }), { up: false, cap: 254 });
  assert.deepEqual(fitOf(400, { top: 700, bottom: 740 }, { top: 380, bottom: 900 }), { up: true, cap: 314 });
});

test('never cut below the least it may be', () => {
  assert.equal(fitOf(400, { top: 100, bottom: 140 }, { top: 60, bottom: 220 }).cap, 132);
});
