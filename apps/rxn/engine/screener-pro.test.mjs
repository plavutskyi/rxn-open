import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CANDLE_MS } from './movers.ts';
import {
  analyzeBookWalls,
  btcCorrelationOf,
  candleSummaryOf,
  DEFAULT_PRO_FILTER,
  detectLiveSetups,
  filterProRows,
  inPlayScoreOf,
  isTradfiClass,
  marketPulseOf,
  MAX_FOCUS,
  nextProSort,
  parseFocusPlan,
  refMoveOf,
  removeFocusItem,
  sortProRows,
  squeezeSideOf,
  squarifyTreemap,
  upsertFocusItem,
} from './screener-pro.ts';

const T0 = Date.UTC(2026, 10, 29, 12, 0, 0);

function makeCandles(closes, vol = 100) {
  return closes.map((c, i) => {
    const o = i === 0 ? c : closes[i - 1];
    return [T0 + i * CANDLE_MS, o, Math.max(o, c) * 1.004, Math.min(o, c) * 0.996, c, vol, 20];
  });
}

test('candleSummaryOf computes 5m/1h move, 24h range position, avg 5m USD volume and sparkline', () => {
  const closes = Array.from({ length: 40 }, (_, i) => 100 + i * 0.5);
  const candles = makeCandles(closes, 10);
  const sum = candleSummaryOf(candles, 119.5);
  assert.ok(sum.move5m > 0);
  assert.ok(sum.move1h !== null && sum.move1h > 4 && sum.move1h < 7, `expected ~5.3% 1h move, got ${sum.move1h}`);
  assert.ok(sum.avgVol5mUsd > 1000);
  assert.ok(sum.rangePos > 0.9 && sum.rangePos <= 1);
  assert.equal(sum.spark.length, 32, 'downsampled to 32 points');
  assert.deepEqual(candleSummaryOf([], null).spark, []);
  assert.equal(candleSummaryOf([], null).move1h, null);
});

test('btcCorrelationOf detects strong positive, negative and decoupled returns', () => {
  const btcCloses = Array.from({ length: 30 }, (_, i) => 90_000 + Math.sin(i * 0.7) * 800 + i * 50);
  const sameCloses = btcCloses.map((p) => p / 1000);
  const invCloses = btcCloses.map((p) => 200 - p / 1000);
  const btc = makeCandles(btcCloses);
  const corrSame = btcCorrelationOf(makeCandles(sameCloses), btc);
  const corrInv = btcCorrelationOf(makeCandles(invCloses), btc);
  assert.ok(corrSame !== null && corrSame > 0.98, `expected ~1, got ${corrSame}`);
  assert.ok(corrInv !== null && corrInv < -0.98, `expected ~-1, got ${corrInv}`);
  assert.equal(btcCorrelationOf(makeCandles([1, 2, 3]), btc), null, 'too few candles');
});

test('refMoveOf measures bounce from pinned reference timestamp', () => {
  const candles = makeCandles([100, 95, 90, 92, 96, 108]);
  // Candle index 2 opened at 95, low ~89.64, at T0 + 2 * CANDLE_MS.
  const fromOpen = refMoveOf(candles, 108, T0 + 2 * CANDLE_MS, 'open');
  const fromLow = refMoveOf(candles, 108, T0 + 2 * CANDLE_MS, 'low');
  assert.ok(fromOpen !== null && Math.abs(fromOpen - ((108 - 95) / 95) * 100) < 0.01);
  assert.ok(fromLow !== null && fromLow > fromOpen);
  assert.equal(refMoveOf(candles, 108, null), null);
});

test('inPlayScoreOf ranks liquid active bursting markets above quiet or thin ones', () => {
  const hot = inPlayScoreOf({
    volume: 120_000_000,
    openInterest: 45_000_000,
    change24h: 14.5,
    change1h: 3.1,
    oiChange: 6.2,
    funding1h: -0.00025,
    natr: 0.9,
    burst: 3.8,
    rsVsBtc: 12,
    corrBtc: 0.25,
    nearLevelPct: 0.4,
  });
  const quiet = inPlayScoreOf({
    volume: 20_000_000,
    openInterest: 10_000_000,
    change24h: 0.3,
    change1h: 0.05,
    oiChange: 0,
    funding1h: 0.0000125,
    natr: 0.1,
    burst: 0.9,
    rsVsBtc: 0.2,
    corrBtc: 0.92,
    nearLevelPct: 6,
  });
  const thin = inPlayScoreOf({
    volume: 80_000,
    openInterest: 20_000,
    change24h: 20,
    change1h: 5,
    oiChange: 10,
    funding1h: -0.0003,
    natr: 1.2,
    burst: 4,
    rsVsBtc: 18,
    corrBtc: 0.1,
    nearLevelPct: 0.2,
  });
  assert.ok(hot >= 85 && hot <= 100, `hot=${hot}`);
  assert.ok(quiet < 30, `quiet=${quiet}`);
  assert.ok(thin < hot * 0.5, `thin markets penalized: thin=${thin} hot=${hot}`);
});

test('marketPulseOf summarizes BTC, breadth, totals, hottest funding and top mover', () => {
  const pulse = marketPulseOf([
    { coin: 'BTC', symbol: 'BTC', cls: 'crypto', price: 96_000, change: 2.1, volume: 2e9, openInterest: 3e9, funding: 0.00001 },
    { coin: 'ETH', symbol: 'ETH', cls: 'crypto', price: 3_400, change: -1.4, volume: 1e9, openInterest: 1.5e9, funding: 0.00002 },
    { coin: 'HYPE', symbol: 'HYPE', cls: 'crypto', price: 32, change: 18.4, volume: 4e8, openInterest: 5e8, funding: -0.00035 },
    { coin: 'xyz:NVDA', symbol: 'NVDA', cls: 'stocks', price: 142, change: 3.2, volume: 5e7, openInterest: 8e7, funding: 0.00001 },
  ]);
  assert.equal(pulse.btcPrice, 96_000);
  assert.equal(pulse.advancing, 3);
  assert.equal(pulse.declining, 1);
  assert.equal(pulse.breadthPct, 75);
  assert.equal(pulse.cryptoCount, 3);
  assert.equal(pulse.tradfiCount, 1);
  assert.equal(pulse.hottestFunding?.coin, 'HYPE');
  assert.equal(pulse.topMover?.coin, 'HYPE');
  assert.equal(isTradfiClass('stocks'), true);
  assert.equal(isTradfiClass('crypto'), false);
});

const mkRow = (coin, over = {}) => ({
  coin,
  symbol: coin.includes(':') ? coin.split(':')[1] : coin,
  name: coin,
  cls: coin.includes(':') ? 'stocks' : 'crypto',
  price: 10,
  szDecimals: 2,
  maxLeverage: 20,
  change5m: 0.2,
  change1h: 1.1,
  change24h: 5,
  refMove: null,
  volume: 10_000_000,
  openInterest: 5_000_000,
  oiChange: 2,
  funding: 0.00001,
  fundingYear: 0.0876,
  squeeze: null,
  natr: 0.4,
  burst: 1.2,
  trades: 12_000,
  corrBtc: 0.7,
  rsVsBtc: 3,
  rangePos: 0.5,
  dayHigh: 11,
  dayLow: 9,
  avgVol5mUsd: 100_000,
  spark: [9.5, 10],
  nearLevel: null,
  inPlay: 50,
  listedAt: null,
  fresh: false,
  favourite: false,
  pinned: false,
  ...over,
});

test('presets, abs sorting and live setups work deterministically without duplicates', () => {
  const rows = [
    mkRow('SOL', { change24h: 9, burst: 3.4, change5m: 1.8, inPlay: 82 }),
    mkRow('DOGE', { change24h: -12, funding: -0.0003, squeeze: squeezeSideOf(-0.0003), rsVsBtc: -14, corrBtc: 0.2, inPlay: 88 }),
    mkRow('HYPE', { nearLevel: { pct: 0.35, side: 'above', price: 32.1, low: 32, high: 32.2, touches: 4 }, inPlay: 79, pinned: true }),
    mkRow('xyz:TSLA', { cls: 'stocks', volume: 8_000_000, change24h: 6.2, rangePos: 0.97 }),
  ];

  assert.deepEqual(
    filterProRows(rows, { ...DEFAULT_PRO_FILTER, preset: 'squeeze' }).map((r) => r.coin),
    ['DOGE'],
  );
  assert.deepEqual(
    filterProRows(rows, { ...DEFAULT_PRO_FILTER, preset: 'plan' }).map((r) => r.coin),
    ['HYPE'],
  );
  assert.deepEqual(
    filterProRows(rows, { ...DEFAULT_PRO_FILTER, preset: 'tradfi' }).map((r) => r.coin),
    ['xyz:TSLA'],
  );
  assert.deepEqual(
    filterProRows(rows, { ...DEFAULT_PRO_FILTER, scope: 'crypto' }).map((r) => r.coin),
    ['SOL', 'DOGE', 'HYPE'],
  );

  // Abs sort puts -12 above +9.
  const absSorted = sortProRows(rows, { key: 'change24h', dir: 'abs_desc' });
  assert.equal(absSorted[0].coin, 'DOGE');
  assert.equal(absSorted[1].coin, 'SOL');

  // Cycle: desc -> asc -> abs_desc -> desc
  let s = nextProSort({ key: 'inPlay', dir: 'desc' }, 'change24h');
  assert.deepEqual(s, { key: 'change24h', dir: 'desc' });
  s = nextProSort(s, 'change24h');
  assert.deepEqual(s, { key: 'change24h', dir: 'asc' });
  s = nextProSort(s, 'change24h');
  assert.deepEqual(s, { key: 'change24h', dir: 'abs_desc' });
  s = nextProSort(s, 'change24h');
  assert.deepEqual(s, { key: 'change24h', dir: 'desc' });

  // Live setups: at most one primary card per coin.
  const setups = detectLiveSetups(rows);
  const uniqueCoins = new Set(setups.map((x) => x.coin));
  assert.equal(uniqueCoins.size, setups.length, 'no duplicate cards per coin');
  assert.ok(setups.some((x) => x.coin === 'HYPE' && x.kind === 'near_level'));
  assert.ok(setups.some((x) => x.coin === 'SOL' && x.kind === 'volume_burst'));
  assert.ok(setups.some((x) => x.coin === 'xyz:TSLA' && x.kind === 'range_break'));
});

test('analyzeBookWalls extracts imbalance, spread, top walls, tier and eat time', () => {
  const bids = [
    { price: 99.9, size: 10 },
    { price: 99.5, size: 500 }, // huge bid wall ($49,750)
    { price: 99.0, size: 12 },
    { price: 98.5, size: 15 },
  ];
  const asks = [
    { price: 100.1, size: 10 },
    { price: 100.5, size: 12 },
    { price: 101.0, size: 200 }, // ask wall ($20,200)
    { price: 101.5, size: 10 },
  ];
  // avgVol5mUsd = $50,000 => $10,000 / min -> $49,750 wall takes ~4.98 min to eat.
  const book = analyzeBookWalls(bids, asks, 50_000, 10_000_000, 3);
  assert.ok(book !== null);
  assert.equal(book.mid, 100);
  assert.ok(Math.abs(book.spreadBps - 20) < 0.01);
  assert.ok(book.bidSharePct > 65, 'bids dominate depth');
  const bigBid = book.topBids.find((w) => w.price === 99.5);
  assert.ok(bigBid !== undefined);
  assert.equal(bigBid.tier, 3);
  assert.ok(bigBid.eatMin !== null && Math.abs(bigBid.eatMin - 4.975) < 0.05);
});

test('squarifyTreemap tiles the full 100x100 box without overlap', () => {
  const rects = squarifyTreemap([
    { id: 'BTC', weight: 500 },
    { id: 'ETH', weight: 300 },
    { id: 'SOL', weight: 150 },
    { id: 'HYPE', weight: 100 },
    { id: 'DOGE', weight: 50 },
  ]);
  assert.equal(rects.length, 5);
  const totalArea = rects.reduce((s, r) => s + r.w * r.h, 0);
  assert.ok(Math.abs(totalArea - 10_000) < 1e-6, `area=${totalArea}`);
  for (const r of rects) {
    assert.ok(r.x >= -1e-6 && r.y >= -1e-6 && r.x + r.w <= 100.001 && r.y + r.h <= 100.001);
    assert.ok(r.w > 0 && r.h > 0);
  }
});

test('Focus Plan sanitizes, upserts, caps at MAX_FOCUS and removes cleanly', () => {
  let list = parseFocusPlan([
    { coin: 'BTC', bias: 'long', setup: 'breakout', note: '  Above 98k  ', addedAt: 1, refPrice: 96_000 },
    { coin: 'BTC', bias: 'short', setup: 'other', note: 'dup', addedAt: 2, refPrice: 96_000 },
    { coin: '<bad>', bias: 'long', setup: 'trend', note: 'x', addedAt: 3, refPrice: 1 },
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].note, 'Above 98k');

  for (let i = 0; i < MAX_FOCUS - 1; i += 1) {
    const res = upsertFocusItem(list, { coin: `C${i}`, bias: 'watch', setup: 'retest', note: '', addedAt: i + 10, refPrice: 10 });
    assert.equal(res.full, false);
    list = res.items;
  }
  assert.equal(list.length, MAX_FOCUS);
  // Adding a 6th distinct coin hits cap.
  const full = upsertFocusItem(list, { coin: 'EXTRA', bias: 'long', setup: 'burst', note: '', addedAt: 99, refPrice: 1 });
  assert.equal(full.full, true);
  assert.equal(full.items.length, MAX_FOCUS);
  // Updating an existing coin works even when full.
  const upd = upsertFocusItem(list, { coin: 'BTC', bias: 'short', setup: 'squeeze', note: 'Flipped', addedAt: 100, refPrice: 97_000 });
  assert.equal(upd.full, false);
  assert.equal(upd.items.find((x) => x.coin === 'BTC')?.bias, 'short');
  // Remove works.
  assert.equal(removeFocusItem(upd.items, 'BTC').length, MAX_FOCUS - 1);
});
