import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_PLAYBOOKS, sampleBundle } from './journal-extra.ts';
import { cloudExtraDiffers, EMPTY_CLOUD_EXTRA, mergeCloudExtra, parseCloudExtra, trimExtraToBudget } from './journal-extra-wire.ts';
import { extraGetRoute, extraPutRoute, hashOf, newDeviceKey } from './journal-serve.ts';
import { memoryJournalStore } from './journal-store.ts';

const ME = '0x' + '7a'.repeat(20);
const NOW = Date.UTC(2026, 10, 29, 15, 0);
const deps = (store, more = {}) => ({ on: true, store, recover: async () => ME, host: 'rxn.gg', caller: 'here', now: NOW, ...more });
const req = (method, body, key) =>
  new Request('https://rxn.gg/api/journal/extra', {
    method,
    headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Journal-Key': key } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test('sampleBundle produces 48 ready-to-render trades with kept 1m bars, notes, ways and diary entries', () => {
  const b = sampleBundle(Date.UTC(2026, 10, 29, 12, 0));
  assert.equal(b.rows.length, 48);
  assert.equal(Object.keys(b.kept).length, 48);
  assert.equal(Object.keys(b.notes).length, 48);
  assert.equal(Object.keys(b.ways).length, 48);
  assert.ok(Object.keys(b.diary).length >= 2);
  assert.equal(DEFAULT_PLAYBOOKS.length, 3);
  const first = b.rows[0];
  assert.ok(b.kept[first.id].minutes.bars.length >= 60);
});

test('parseCloudExtra sanitizes diary keys, playbooks, emotions, images and rejects bad versions', () => {
  assert.equal(parseCloudExtra(null), null);
  assert.equal(parseCloudExtra({ v: 2 }), null);
  const parsed = parseCloudExtra({
    v: 1,
    updatedAt: NOW,
    diary: {
      '2026-11-29': { plan: 'Wait for NY open', review: 'Kept stops tight', mood: 'focused', updatedAt: NOW },
      'week:2026-11-23': { plan: 'No overtrading', review: '', mood: 'calm', updatedAt: NOW - 1_000 },
      '../evil': { plan: 'drop me', review: '', mood: 'calm', updatedAt: NOW },
    },
    playbooks: [
      { id: 'pb-custom-1', name: '  NY Sweep  ', tag: 'bounce', rules: ['Sweep low', '', 'Reclaim on volume'] },
      { id: 'bad id!', name: 'Skip', tag: 'trend', rules: [] },
    ],
    removedPlaybooks: ['pb-old', 'pb-custom-1'],
    meta: {
      'SOL:long:1795741999871': {
        playbookId: 'pb-custom-1',
        emotions: ['focused', 'focused', 'calm'],
        images: ['data:image/webp;base64,AAAA', 'https://evil.example/x.png'],
        updatedAt: NOW,
      },
      'bad-trade-key': { playbookId: 'pb-custom-1', emotions: ['calm'], images: [] },
    },
  });
  assert.ok(parsed);
  assert.deepEqual(Object.keys(parsed.diary).sort(), ['2026-11-29', 'week:2026-11-23']);
  assert.equal(parsed.playbooks.length, 1);
  assert.equal(parsed.playbooks[0].name, 'NY Sweep');
  assert.deepEqual(parsed.removedPlaybooks, ['pb-old'], 'live playbook id stripped from removedPlaybooks');
  assert.deepEqual(Object.keys(parsed.meta), ['SOL:long:1795741999871']);
  assert.deepEqual(parsed.meta['SOL:long:1795741999871'].emotions, ['focused', 'calm']);
  assert.deepEqual(parsed.meta['SOL:long:1795741999871'].images, ['data:image/webp;base64,AAAA']);
});

test('mergeCloudExtra merges Desktop and Seeker edits conflict-free and propagates deletions', () => {
  const desktop = parseCloudExtra({
    v: 1,
    updatedAt: NOW - 10_000,
    diary: {
      '2026-11-28': { plan: 'Desktop plan', review: 'Done', mood: 'calm', updatedAt: NOW - 20_000 },
      '2026-11-29': { plan: 'Morning plan', review: '', mood: 'focused', updatedAt: NOW - 10_000 },
    },
    playbooks: [
      { id: 'pb-breakout', name: 'breakout', tag: 'breakout', rules: ['breakout1'] },
      { id: 'pb-desktop', name: 'London Open', tag: 'breakout', rules: ['Wait 15m'] },
      { id: 'pb-drop-me', name: 'Old Setup', tag: 'trend', rules: [] },
    ],
    removedPlaybooks: [],
    meta: {
      'BTC:long:1795741900000': { playbookId: 'pb-desktop', emotions: ['focused'], images: [], updatedAt: NOW - 10_000 },
    },
  });
  const seeker = parseCloudExtra({
    v: 1,
    updatedAt: NOW,
    diary: {
      '2026-11-28': { plan: '', review: '', mood: null, updatedAt: NOW },
      '2026-11-29': { plan: 'Morning plan', review: 'Reviewed on Seeker', mood: 'calm', updatedAt: NOW },
    },
    playbooks: [
      { id: 'pb-breakout', name: 'breakout', tag: 'breakout', rules: ['breakout1'] },
      { id: 'pb-seeker', name: 'HIP-3 Earnings', tag: 'news', rules: ['Check IV'] },
    ],
    removedPlaybooks: ['pb-drop-me'],
    meta: {
      'SOL:short:1795741999871': { playbookId: 'pb-seeker', emotions: ['calm'], images: [], updatedAt: NOW },
    },
  });
  const merged = mergeCloudExtra(desktop, seeker);
  assert.equal(merged.diary['2026-11-28'].plan, '', 'newer clear tombstone propagates across devices');
  assert.equal(merged.diary['2026-11-29'].review, 'Reviewed on Seeker', 'newer Seeker edit wins');
  assert.deepEqual(merged.playbooks.map((p) => p.id).sort(), ['pb-breakout', 'pb-desktop', 'pb-seeker']);
  assert.ok(merged.removedPlaybooks.includes('pb-drop-me'), 'deleted playbook stays deleted');
  assert.ok(merged.meta['BTC:long:1795741900000'] && merged.meta['SOL:short:1795741999871'], 'meta from both devices preserved');
  assert.equal(cloudExtraDiffers(EMPTY_CLOUD_EXTRA, merged), true);
  assert.equal(cloudExtraDiffers(merged, merged), false);
});

test('trimExtraToBudget drops oldest screenshots first while preserving diary and playbooks', () => {
  const bigImg = 'data:image/webp;base64,' + 'A'.repeat(40_000);
  const extra = parseCloudExtra({
    v: 1,
    updatedAt: NOW,
    diary: { '2026-11-29': { plan: 'Keep this text', review: 'Always', mood: 'calm', updatedAt: NOW } },
    playbooks: [{ id: 'pb-1', name: 'Keep Playbook', tag: 'trend', rules: ['R1'] }],
    removedPlaybooks: [],
    meta: {
      'BTC:long:1795700000001': { playbookId: 'pb-1', emotions: ['calm'], images: [bigImg], updatedAt: 100 },
      'ETH:long:1795700000002': { playbookId: 'pb-1', emotions: ['focused'], images: [bigImg], updatedAt: 200 },
    },
  });
  const trimmed = trimExtraToBudget(extra, 50_000);
  assert.equal(trimmed.diary['2026-11-29'].plan, 'Keep this text');
  assert.equal(trimmed.meta['BTC:long:1795700000001'].images.length, 0, 'older screenshot trimmed first');
  assert.equal(trimmed.meta['ETH:long:1795700000002'].images.length, 1, 'newer screenshot kept');
});

test('extraGetRoute and extraPutRoute authenticate with X-Journal-Key and merge multi-device writes', async () => {
  const store = memoryJournalStore();
  const desktopKey = newDeviceKey();
  const seekerKey = newDeviceKey();
  await store.open(hashOf(desktopKey), ME);
  await store.open(hashOf(seekerKey), ME);

  assert.equal((await extraGetRoute(deps(store, { on: false }), req('GET', undefined, desktopKey))).status, 404);
  assert.equal((await extraGetRoute(deps(null), req('GET', undefined, desktopKey))).status, 503);
  assert.equal((await extraGetRoute(deps(store), req('GET'))).status, 401);
  assert.equal((await extraPutRoute(deps(store), req('PUT', { extra: { v: 2 } }, desktopKey))).status, 400);

  const initial = await (await extraGetRoute(deps(store), req('GET', undefined, desktopKey))).json();
  assert.equal(initial.account, ME);
  assert.equal(initial.extra, null);

  const put1 = await extraPutRoute(
    deps(store, { now: NOW - 5_000 }),
    req('PUT', { extra: { v: 1, updatedAt: NOW - 5_000, diary: { '2026-11-29': { plan: 'From PC', review: '', mood: 'focused', updatedAt: NOW - 5_000 } }, playbooks: [], removedPlaybooks: [], meta: {} } }, desktopKey),
  );
  assert.equal(put1.status, 200);

  const put2 = await extraPutRoute(
    deps(store, { now: NOW }),
    req('PUT', { extra: { v: 1, updatedAt: NOW, diary: { 'week:2026-11-23': { plan: 'From Seeker', review: 'Good week', mood: 'calm', updatedAt: NOW } }, playbooks: [], removedPlaybooks: [], meta: { 'SOL:long:1795741999871': { playbookId: 'pb-breakout', emotions: ['calm'], images: [], updatedAt: NOW } } } }, seekerKey),
  );
  assert.equal(put2.status, 200);
  const after = await (await extraGetRoute(deps(store), req('GET', undefined, desktopKey))).json();
  assert.equal(after.extra.diary['2026-11-29'].plan, 'From PC', 'PC diary stays after Seeker write');
  assert.equal(after.extra.diary['week:2026-11-23'].plan, 'From Seeker', 'Seeker weekly diary synced back to PC');
  assert.deepEqual(after.extra.meta['SOL:long:1795741999871'].emotions, ['calm']);
});
