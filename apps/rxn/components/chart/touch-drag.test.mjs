import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { crossedTouchDrag, FINGER_MS, isFingerMove, isMovableTouchTarget, movedByFinger, TOUCH_DRAG_PX } from './touch-drag.ts';

test('mobile touch-drag bridge only engages for primary touch pointers', () => {
  assert.equal(isMovableTouchTarget('touch', true, 0), true);
  assert.equal(isMovableTouchTarget('mouse', true, 0), false);
  assert.equal(isMovableTouchTarget('pen', true, 0), false);
  assert.equal(isMovableTouchTarget('touch', false, 0), false);
  assert.equal(isMovableTouchTarget('touch', true, 2), false);
});

test('mobile touch-drag threshold keeps taps crisp and engages smooth vertical drag at 8px', () => {
  assert.equal(TOUCH_DRAG_PX, 8);
  assert.equal(crossedTouchDrag(200, 200), false);
  assert.equal(crossedTouchDrag(200, 205), false);
  assert.equal(crossedTouchDrag(200, 193), false);
  assert.equal(crossedTouchDrag(200, 208), true);
  assert.equal(crossedTouchDrag(200, 192), true);
});

test('a line a finger moved is reviewed before it is sent, one-click or not', () => {
  // While the finger holds the line, and for a moment after it lets go — the chart's own «sent» comes within a frame.
  assert.equal(isFingerMove(true, Number.NEGATIVE_INFINITY, 1_000), true);
  assert.equal(isFingerMove(false, 1_000, 1_000), true);
  assert.equal(isFingerMove(false, 1_000, 1_000 + FINGER_MS - 1), true);
  assert.equal(isFingerMove(false, 1_000, 1_000 + FINGER_MS), false, 'a mouse a moment later is a mouse');
  assert.equal(isFingerMove(false, Number.NEGATIVE_INFINITY, 1_000), false, 'no finger has moved a line: one-click as the person set it');
  assert.equal(movedByFinger(), false);
  // The terminal asks before it sends: a cancel is a tap of its own and goes at once, as it did.
  const chart = readFileSync(new URL('../trading/TradingChart.tsx', import.meta.url), 'utf8');
  assert.match(chart, /action\.kind === 'cancel' \|\| \(!movedByFinger\(\) && sendsAtOnce\(now\.armed,/);
});
