import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureCustomLayout, carryCustomLayout, parseCustomLayouts, sanitizeName } from './custom-layouts.ts';

const AREA = { x: 16, y: 108, width: 1408, height: 776 };

test('captureCustomLayout + parseCustomLayouts round-trip cleanly and sanitize names', () => {
  assert.equal(sanitizeName('   My   Desk   Setup   '), 'My Desk Setup');
  const layout = {
    area: AREA,
    full: null,
    windows: [
      { id: 'chart', rect: { x: 16, y: 108, width: 900, height: 776 }, min: { width: 320, height: 220 } },
      { id: 'trade', rect: { x: 924, y: 108, width: 500, height: 776 }, min: { width: 280, height: 340 } },
    ],
  };
  const saved = captureCustomLayout('  Morning  Scalp ', 'trade', layout, 1700000000000);
  assert.ok(saved);
  assert.equal(saved.name, 'Morning Scalp');
  assert.equal(saved.windows.length, 2);

  const parsed = parseCustomLayouts(JSON.stringify([saved]));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, 'Morning Scalp');
  assert.equal(parsed[0].windows[0].id, 'chart');
});

test('carryCustomLayout preserves edge-to-edge docking when scaling to 1920x1080', () => {
  const saved = {
    id: 'c_1',
    name: '2-pane',
    view: 'simple',
    area: AREA,
    savedAt: 1,
    windows: [
      { id: 'chart', rect: { x: 16, y: 108, width: 1060, height: 776 }, full: false },
      { id: 'trade', rect: { x: 1084, y: 108, width: 340, height: 776 }, full: false },
    ],
  };
  const wide = { x: 16, y: 108, width: 1888, height: 956 };
  const carried = carryCustomLayout(saved, wide);
  assert.deepEqual(carried.order, ['chart', 'trade']);
  const c = carried.rects.get('chart');
  const t = carried.rects.get('trade');
  assert.equal(c.x, wide.x);
  assert.equal(t.x + t.width, wide.x + wide.width);
  assert.equal(c.x + c.width + 8, t.x);
  assert.equal(c.height, wide.height);
});
