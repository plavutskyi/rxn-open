import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  briefCacheKeyOf,
  coinCacheKeyOf,
  sanitizeBriefRequest,
  sanitizeCoinRequest,
  validateAiBrief,
  validateAiCoin,
} from './ai-analyst.ts';
import { journalFocusOf } from './workspace-day.ts';

test('sanitizeBriefRequest bounds candidates, strips control chars, and rejects empty payloads', () => {
  assert.equal(sanitizeBriefRequest(null), null);
  assert.equal(sanitizeBriefRequest({ candidates: [] }), null);

  const req = sanitizeBriefRequest({
    locale: 'UK',
    lens: 'smart_money',
    verdict: 'trend_active',
    btcPrice: 60000,
    btcChange24h: 2.1,
    candidates: [
      {
        coin: 'SOL',
        symbol: 'SOL',
        price: 142.5,
        change24h: 8.4,
        volumeUsd: 55_000_000,
        regime: 'trend_up',
        fit: 'trend_setup',
        formation: 'fvg_up',
        formationFrame: '1h',
        levelPx: 140,
        invalidationPx: 136.5,
        inPlay: 78,
        catalyst: 'Fresh\nheadline\twith\u0000ctrl',
      },
      { coin: 'SOL', price: 142.5 }, // duplicate dropped
      { coin: 'BAD COIN!', price: 10 }, // invalid ticker dropped
      { coin: 'ETH', price: -5 }, // invalid price dropped
    ],
    catalysts: [{ market: 'BTC', kind: 'macro', title: 'US CPI release' }],
  });

  assert.ok(req);
  assert.equal(req.locale, 'uk');
  assert.equal(req.lens, 'smart_money');
  assert.equal(req.candidates.length, 1);
  assert.equal(req.candidates[0].catalyst, 'Fresh headline with ctrl');
  assert.equal(req.catalysts.length, 1);
  assert.ok(briefCacheKeyOf(req).startsWith('brief:uk:smart_money:trend_active:SOL:trend_up:fvg_up'));
});

test('validateAiBrief strips hallucinated tickers and blocks direct trade advice', () => {
  const req = sanitizeBriefRequest({
    locale: 'uk',
    lens: 'plan',
    verdict: 'range_bots',
    candidates: [
      { coin: 'BTC', symbol: 'BTC', price: 60000, volumeUsd: 3_000_000_000, regime: 'range_grid', fit: 'grid_bot', inPlay: 44 },
      { coin: 'SOL', symbol: 'SOL', price: 140, volumeUsd: 200_000_000, regime: 'trend_up', fit: 'trend_setup', inPlay: 68 },
    ],
  });

  const badAdvice = (txt) => /buy now|купуй зараз/i.test(txt);

  // Rejects direct advice in headline
  assert.equal(
    validateAiBrief({ headline: 'Buy now BTC guaranteed!', actionMode: 'grid_range', picks: [], avoidNote: '' }, req, 1000, badAdvice),
    null,
  );

  // Filters hallucinated DOGE ticker & keeps valid BTC pick
  const ok = validateAiBrief(
    {
      headline: 'BTC у чистому каналі — фокус на сітку та вибіркові рівні.',
      actionMode: 'grid_range',
      picks: [
        { coin: 'DOGE', fit: 'trend_setup', why: 'Invented coin not in input.' },
        { coin: 'BTC', fit: 'grid_bot', why: 'Стійкий боковик 58 400–60 700 із 6 дотиками меж.', keyZone: '58,400–60,700', invalidation: '58,100' },
        { coin: 'SOL', fit: 'trend_setup', why: 'Купуй зараз на 20x!' }, // blocked by advice guard
      ],
      avoidNote: 'Дрібні неліквідні ринки у запилі краще пропустити.',
    },
    req,
    12345,
    badAdvice,
  );

  assert.ok(ok);
  assert.equal(ok.picks.length, 1);
  assert.equal(ok.picks[0].coin, 'BTC');
  assert.equal(ok.picks[0].fit, 'grid_bot');
});

test('validateAiCoin snaps levels to observable engine anchors and rejects advice', () => {
  const req = sanitizeCoinRequest({
    locale: 'en',
    lens: 'smart_money',
    coin: 'ETH',
    symbol: 'ETH',
    price: 2000,
    volumeUsd: 500_000_000,
    openInterestUsd: 1_200_000_000,
    regime: 'trend_up',
    fit: 'trend_setup',
    formations: [
      { kind: 'sweep_low', side: 'up', frame: '1h', levelPx: 1960, zoneLow: 1945, zoneHigh: 1960, invalidationPx: 1945 },
    ],
    levels: [{ price: 2050, touches: 4 }],
    walls: [{ side: 'bid', price: 1950, usd: 1_200_000, distPct: -2.5, eatMin: 14 }],
  });

  assert.ok(coinCacheKeyOf(req).startsWith('coin:en:smart_money:ETH:trend_up:sweep_low:'));

  // Invented prices (e.g. 9999) fall back to observable engine anchors (1960 / 1945)
  const out = validateAiCoin(
    {
      toolFit: 'trend_setup',
      now: 'ETH holds above the swept 1h low with steady volume.',
      structure: 'Liquidity sweep at 1,960 backed by a $1.2M bid wall at 1,950.',
      workflow: 'Fits structured trend pullback workflow; confirm reaction before acting.',
      risk: 'Structure invalidates below 1,945; watch 2,050 overhead resistance.',
      keyLevelPx: 9999,
      invalidationPx: 1234,
    },
    req,
    5000,
    () => false,
  );

  assert.ok(out);
  assert.equal(out.keyLevelPx, 1960);
  assert.equal(out.invalidationPx, 1945);

  // Exact near anchor (within 0.5%) is preserved
  const anchored = validateAiCoin(
    {
      toolFit: 'trend_setup',
      now: 'ETH tests upper level.',
      structure: '4-touch level at 2,050.',
      workflow: 'Wait for clean break or rejection.',
      risk: 'Invalid below 1,945.',
      keyLevelPx: 2052,
      invalidationPx: 1946,
    },
    req,
    5000,
  );
  assert.ok(anchored);
  assert.equal(anchored.keyLevelPx, 2050);
  assert.equal(anchored.invalidationPx, 1945);
});

test('journalFocusOf computes honest best/weak markets and 4h blocks only with sufficient sample size', () => {
  assert.equal(journalFocusOf([{ coin: 'BTC', at: 1000, netUsd: 50 }]), null);

  const base = Date.UTC(2026, 10, 29, 9, 0, 0); // 09:00 UTC -> block 08-12
  const late = Date.UTC(2026, 10, 29, 21, 0, 0); // 21:00 UTC -> block 20-24
  const focus = journalFocusOf(
    [
      { coin: 'SOL', at: base, netUsd: 45 },
      { coin: 'SOL', at: base + 60_000, netUsd: 60 },
      { coin: 'SOL', at: base + 120_000, netUsd: 35 },
      { coin: 'PEPE', at: late, netUsd: -30 },
      { coin: 'PEPE', at: late + 60_000, netUsd: -25 },
      { coin: 'PEPE', at: late + 120_000, netUsd: -20 },
    ],
    0,
  );

  assert.ok(focus);
  assert.equal(focus.totalTrades, 6);
  assert.equal(focus.winRatePct, 50);
  assert.equal(focus.netUsd, 65);
  assert.equal(focus.bestCoin?.coin, 'SOL');
  assert.equal(focus.bestCoin?.netUsd, 140);
  assert.equal(focus.weakCoin?.coin, 'PEPE');
  assert.equal(focus.weakCoin?.netUsd, -75);
  assert.equal(focus.bestBlock?.block, '08-12');
  assert.equal(focus.weakBlock?.block, '20-24');
  assert.equal(focus.byCoin['SOL']?.trades, 3);
});
