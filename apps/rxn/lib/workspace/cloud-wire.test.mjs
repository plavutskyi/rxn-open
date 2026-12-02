import assert from 'node:assert/strict';
import test from 'node:test';
import { DESK_CLOUD_LIMITS, EMPTY_DESK_CLOUD, deskKeyMessageOf, deskKeySignedFresh, mergeDeskCloud, parseDeskCloud } from './cloud-wire.ts';

test('deskKeyMessageOf and deskKeySignedFresh enforce safe non-trading message & ±10m window', () => {
  const msg = deskKeyMessageOf({ host: 'rxn.gg', address: '0xAbCd000000000000000000000000000000000001', keyId: '0123456789abcdef', signedAt: '2026-11-29T20:00:00.000Z' });
  assert.match(msg, /rxn\.gg/);
  assert.match(msg, /0xabcd000000000000000000000000000000000001/);
  assert.match(msg, /No trade, no transfer, no withdrawal/);
  const now = Date.parse('2026-11-29T20:05:00.000Z');
  assert.equal(deskKeySignedFresh('2026-11-29T20:00:00.000Z', now), true);
  assert.equal(deskKeySignedFresh('2026-11-29T19:40:00.000Z', now), false);
});

test('parseDeskCloud validates levels, colors, push flags and enforces 100-level cap', () => {
  const bigLevels = Array.from({ length: 120 }, (_, i) => ({
    id: `lvl-${String(i).padStart(4, '0')}`,
    coin: `C${Math.floor(i / 20)}`,
    price: 100 + i,
    color: i % 2 === 0 ? '#14F195' : 'bad-color',
    push: i % 3 === 0,
    label: 'Breakout'.repeat(10),
    createdAt: 1000 + i,
    updatedAt: 2000 + i,
  }));
  const byCoin = {};
  for (const lv of bigLevels) (byCoin[lv.coin] ??= []).push(lv);
  const parsed = parseDeskCloud({ v: 1, levels: byCoin, deletedLevels: { 'old-1': 500 }, globalDom: { theme: 'cobalt' }, globalDomAt: 3000, updatedAt: 3000 });
  assert.ok(parsed);
  const total = Object.values(parsed.levels).reduce((acc, l) => acc + l.length, 0);
  assert.equal(total, DESK_CLOUD_LIMITS.levelsTotal);
  const sample = Object.values(parsed.levels).flat().find((l) => l.id === 'lvl-0118');
  assert.ok(sample);
  assert.equal(sample.color, '#14f195');
  assert.equal(sample.label?.length, DESK_CLOUD_LIMITS.labelMost);
  assert.equal(parseDeskCloud({ v: 2 }), null);
});

test('mergeDeskCloud resolves level edits, deletion tombstones and independent globalDom/layout timestamps', () => {
  const desktop = parseDeskCloud({
    v: 1,
    levels: {
      BTC: [
        { id: 'l-move', coin: 'BTC', price: 68_000, color: '#ff9f1c', createdAt: 100, updatedAt: 100 },
        { id: 'l-del', coin: 'BTC', price: 67_000, createdAt: 100, updatedAt: 100 },
      ],
    },
    deletedLevels: {},
    globalDom: { theme: 'cobalt' },
    globalDomAt: 500,
    savedLayouts: [{ id: 's1', name: 'Main' }],
    savedLayoutsAt: 400,
    updatedAt: 500,
  });

  const phone = parseDeskCloud({
    v: 1,
    levels: {
      BTC: [{ id: 'l-move', coin: 'BTC', price: 68_450, color: '#f43f5e', push: true, createdAt: 100, updatedAt: 900 }],
      SOL: [{ id: 'l-sol', coin: 'SOL', price: 184.5, label: 'Breakout', push: true, createdAt: 800, updatedAt: 800 }],
    },
    deletedLevels: { 'l-del': 700 },
    globalDom: { theme: 'rxn' },
    globalDomAt: 200,
    savedLayouts: null,
    savedLayoutsAt: 0,
    updatedAt: 900,
  });

  const merged = mergeDeskCloud(desktop, phone);
  assert.equal(merged.levels.BTC?.length, 1);
  assert.equal(merged.levels.BTC?.[0]?.price, 68_450);
  assert.equal(merged.levels.BTC?.[0]?.color, '#f43f5e');
  assert.equal(merged.levels.BTC?.[0]?.push, true);
  assert.equal(merged.levels.SOL?.[0]?.price, 184.5);
  assert.deepEqual(merged.globalDom, { theme: 'cobalt' });
  assert.equal(merged.globalDomAt, 500);
  assert.deepEqual(merged.savedLayouts, [{ id: 's1', name: 'Main' }]);
  assert.deepEqual(mergeDeskCloud(EMPTY_DESK_CLOUD, merged).levels, merged.levels);
});

test('parseDeskCloud and mergeDeskCloud sync Day Plan, Strategies, Journal Strategy Tags (union) and Screener Alerts', () => {
  const desktop = parseDeskCloud({
    v: 1,
    levels: {},
    deletedLevels: {},
    focusPlan: [
      { coin: 'BTC', bias: 'long', setup: 'breakout', note: 'Break 70k', addedAt: 1000, refPrice: 69800 },
      { coin: 'SOL', bias: 'watch', setup: 'level_bounce', note: '', addedAt: 1005, refPrice: 185 },
    ],
    focusPlanAt: 2000,
    strategies: [
      {
        id: 'strat-my-1',
        name: 'Morning Breakout',
        builtin: false,
        style: 'scalper',
        scope: 'crypto',
        version: 'v1.1',
        updatedAt: 1800,
        history: [
          { version: 'v1.0', at: 1000, note: 'created' },
          { version: 'v1.1', at: 1800, note: 'tightened stop' },
        ],
        entry: { minVolumeUsd: 25_000_000, minBurst: 1.5, minNatr: null, nearLevelPct: 0.6, regimes: ['trend_up'], formations: ['breakout_up'], maxAbsFundingPct: 0.05 },
        avoid: { skipChop: true, skipExtremeFunding: true, minRangePosPct: null, maxRangePosPct: null },
        risk: { maxRiskPct: 0.75, minRr: 2, maxTradesPerDay: 3 },
      },
    ],
    strategiesAt: 1800,
    strategyTags: {
      'trade-1': { strategyId: 'strat-my-1', version: 'v1.1', adherence: 'on' },
    },
    strategyTagsAt: 1900,
    screenerAlerts: [
      {
        id: 'al-1',
        enabled: true,
        kind: 'volume_burst',
        coin: 'SOL',
        threshold: 2.5,
        cooldownMin: 15,
        createdAt: 1500,
        lastFired: {},
      },
    ],
    screenerAlertsAt: 1500,
    updatedAt: 2000,
  });
  assert.ok(desktop);
  assert.equal(desktop.focusPlan?.length, 2);
  assert.equal(desktop.strategies?.[0]?.version, 'v1.1');

  // Fresh phone has never touched Focus Plan or Strategies, but tagged a second trade in Journal and edited alerts later.
  const phone = parseDeskCloud({
    v: 1,
    levels: {},
    deletedLevels: {},
    focusPlan: null,
    focusPlanAt: 0,
    strategies: null,
    strategiesAt: 0,
    strategyTags: {
      'trade-2': { strategyId: 'strat-my-1', version: 'v1.1', adherence: 'off' },
    },
    strategyTagsAt: 2500,
    screenerAlerts: [
      {
        id: 'al-1',
        enabled: false,
        kind: 'volume_burst',
        coin: 'SOL',
        threshold: 2.5,
        cooldownMin: 15,
        createdAt: 1500,
        lastFired: {},
      },
    ],
    screenerAlertsAt: 2600,
    updatedAt: 2600,
  });
  assert.ok(phone);

  const merged = mergeDeskCloud(desktop, phone);
  // Untouched phone never overwrites desktop Focus Plan or Strategies:
  assert.equal(merged.focusPlan?.length, 2);
  assert.equal(merged.focusPlanAt, 2000);
  assert.equal(merged.strategies?.length, 1);
  assert.equal(merged.strategiesAt, 1800);
  // Strategy tags union-merge across devices:
  assert.equal(merged.strategyTags?.['trade-1']?.adherence, 'on');
  assert.equal(merged.strategyTags?.['trade-2']?.adherence, 'off');
  assert.equal(merged.strategyTagsAt, 2500);
  // Newer phone alert edit wins:
  assert.equal(merged.screenerAlerts?.[0]?.enabled, false);
  assert.equal(merged.screenerAlertsAt, 2600);
});
