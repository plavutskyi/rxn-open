import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnalystModelError, humanizeEnumText } from './ai-model.ts';
import { memoryMoversAiCache, memoryRateWindow, serveJournalAiChat, serveJournalAiMemory, serveMoversAiBrief, serveMoversAiCoin } from './ai-serve.ts';
import { screenerCatalystsOf } from './catalysts.ts';

function sampleArticle(over = {}) {
  return {
    slug: 'btc-funding',
    title: 'BTC funding turns negative on Hyperliquid',
    description: 'Market note',
    rubric: 'rxn-data',
    category: 'crypto',
    status: 'published',
    published: '2026-11-29T10:00:00Z',
    market: 'BTC',
    author: 'rxn-data-desk',
    facts: [],
    sources: [],
    body: 'Body',
    ...over,
  };
}

test('screenerCatalystsOf strips tutorials/guides and includes verified macro & market news', () => {
  const now = new Date('2026-11-30T00:00:00Z');
  const out = screenerCatalystsOf({
    articles: [
      sampleArticle({ slug: 'phone-guide', title: 'How to use RXN on phone', rubric: 'guides', category: 'learn', market: 'BTC' }),
      sampleArticle({ slug: 'app-update', title: 'New version update', rubric: 'rxn-data', category: 'rxn-updates', market: 'BTC' }),
      sampleArticle({ slug: 'sol-volume', title: 'SOL volume surges on Hyperliquid', rubric: 'rxn-data', category: 'crypto', market: 'SOL' }),
    ],
    now,
    locale: 'en',
  });

  assert.equal(out.some((h) => h.id === 'phone-guide'), false, 'guides must never appear as market news');
  assert.equal(out.some((h) => h.id === 'app-update'), false, 'app updates must never appear as market news');
  assert.equal(out.some((h) => h.id === 'sol-volume' && h.kind === 'news'), true);
  assert.equal(out.some((h) => h.kind === 'macro'), true, 'upcoming US macro/EIA catalysts appear');
});

function makeDeps(over = {}) {
  return {
    on: true,
    onVercel: false,
    ready: true,
    model: {
      async analyzeBrief() {
        return {
          headline: 'BTC range dominates — selective levels and grid channels.',
          actionMode: 'grid_range',
          picks: [{ coin: 'BTC', fit: 'grid_bot', why: 'Clean 4% corridor with 6 touches.', keyZone: '58,400–60,700', invalidation: '58,100' }],
          avoidNote: 'Skip choppy low-volume pairs.',
        };
      },
      async analyzeCoin() {
        return {
          toolFit: 'grid_bot',
          now: 'BTC sits mid-channel with calm funding.',
          structure: 'Clean 58,400–60,700 range with 4-touch support.',
          workflow: 'Fits a range grid check rather than breakout chasing.',
          risk: 'Range breaks below 58,400; watch US jobs release.',
          keyLevelPx: 58400,
          invalidationPx: 58400,
        };
      },
    },
    window: memoryRateWindow(),
    cache: memoryMoversAiCache(),
    callerOf: () => 'caller-1',
    now: () => 1_700_000_000_000,
    ...over,
  };
}

function post(path, body, headers = {}) {
  return new Request(`https://rxn.gg${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers },
    body: JSON.stringify(body),
  });
}

test('movers AI routes enforce RXN_AI flag, same-origin, geo restrictions, cache reuse, and advice guard', async () => {
  const briefBody = {
    locale: 'en',
    lens: 'bots',
    verdict: 'range_bots',
    candidates: [{ coin: 'BTC', symbol: 'BTC', price: 59500, volumeUsd: 3_000_000_000, regime: 'range_grid', fit: 'grid_bot', inPlay: 42 }],
  };
  const coinBody = {
    locale: 'en',
    lens: 'bots',
    coin: 'BTC',
    symbol: 'BTC',
    price: 59500,
    volumeUsd: 3_000_000_000,
    openInterestUsd: 2_000_000_000,
    regime: 'range_grid',
    fit: 'grid_bot',
    channelLow: 58400,
    channelHigh: 60700,
    channelPct: 3.9,
    formations: [{ kind: 'grid_channel', side: 'range', frame: '1h', levelPx: 59550, zoneLow: 58400, zoneHigh: 60700, invalidationPx: 58400 }],
  };

  // Off -> 404
  assert.equal((await serveMoversAiBrief(makeDeps({ on: false }), post('/api/movers/ai-brief', briefBody))).status, 404);
  assert.equal((await serveMoversAiCoin(makeDeps({ on: false }), post('/api/movers/ai-coin', coinBody))).status, 404);

  // Cross-site -> 403
  assert.equal(
    (await serveMoversAiBrief(makeDeps(), post('/api/movers/ai-brief', briefBody, { 'sec-fetch-site': 'cross-site' }))).status,
    403,
  );

  // Restricted region on Vercel -> 451
  assert.equal(
    (await serveMoversAiBrief(makeDeps({ onVercel: true }), post('/api/movers/ai-brief', briefBody, { 'x-vercel-ip-country': 'US' }))).status,
    451,
  );

  // Cache hit reuses first model answer without calling model twice
  let calls = 0;
  const deps = makeDeps({
    model: {
      async analyzeBrief() {
        calls += 1;
        return {
          headline: 'Clean range day across majors.',
          actionMode: 'grid_range',
          picks: [{ coin: 'BTC', fit: 'grid_bot', why: 'Range corridor holds.', keyZone: '58,400–60,700', invalidation: '58,400' }],
          avoidNote: 'Skip illiquid chop.',
        };
      },
      async analyzeCoin() {
        calls += 1;
        return {
          toolFit: 'grid_bot',
          now: 'BTC trades mid-range.',
          structure: 'Channel 58,400–60,700 holds cleanly.',
          workflow: 'Fits grid corridor review.',
          risk: 'Invalidates below 58,400.',
          keyLevelPx: 58400,
          invalidationPx: 58400,
        };
      },
    },
  });

  const r1 = await serveMoversAiBrief(deps, post('/api/movers/ai-brief', briefBody));
  assert.equal(r1.status, 200);
  assert.equal((await r1.json()).brief.cached, undefined);
  const r2 = await serveMoversAiBrief(deps, post('/api/movers/ai-brief', briefBody));
  assert.equal(r2.status, 200);
  assert.equal((await r2.json()).brief.cached, true);
  assert.equal(calls, 1);

  const c1 = await serveMoversAiCoin(deps, post('/api/movers/ai-coin', coinBody));
  assert.equal(c1.status, 200);
  const c2 = await serveMoversAiCoin(deps, post('/api/movers/ai-coin', coinBody));
  assert.equal(c2.status, 200);
  assert.equal((await c2.json()).breakdown.cached, true);
  assert.equal(calls, 2);

  // Direct buy advice is rejected by guards.ts adviceIn -> 502
  const badModelDeps = makeDeps({
    model: {
      async analyzeBrief() {
        return { headline: 'You should buy BTC right now!', actionMode: 'selective_trend', picks: [], avoidNote: '' };
      },
      async analyzeCoin() {
        return { toolFit: 'trend_setup', now: 'Buy BTC now', structure: 'Strong', workflow: 'Go long BTC', risk: 'Low', keyLevelPx: 58400, invalidationPx: 58400 };
      },
    },
  });
  assert.equal((await serveMoversAiBrief(badModelDeps, post('/api/movers/ai-brief', briefBody))).status, 502);
  assert.equal((await serveMoversAiCoin(badModelDeps, post('/api/movers/ai-coin', coinBody))).status, 502);

  // Private Trader Memory AI route: enforces flag, validates sample >= 3, returns structured review, and blocks advice
  const memBody = {
    locale: 'uk',
    totalTrades: 14,
    sufficient: true,
    netUsd: 520,
    winRatePct: 64,
    currentBlock: '08-12',
    bestCoin: { coin: 'BTC', trades: 5, winRatePct: 80, netUsd: 420 },
    weakCoin: { coin: 'DOGE', trades: 3, winRatePct: 33, netUsd: -140 },
    bestHour: { block: '08-12', trades: 6, netUsd: 460 },
    weakHour: { block: '20-24', trades: 4, netUsd: -150 },
    bestTag: { tag: 'breakout', trades: 6, netUsd: 480 },
    onStrategy: { trades: 10, netUsd: 680, winRatePct: 70 },
    offStrategy: { trades: 4, netUsd: -160, winRatePct: 25 },
    topStrategyName: 'Пробій скальп',
    mistakes: [{ kind: 'off_strategy', subject: null, count: 4, netUsd: -160 }],
  };
  const memDeps = makeDeps({
    model: {
      async analyzeBrief() { return {}; },
      async analyzeCoin() { return {}; },
      async analyzeMemory() {
        return {
          headline: 'Дисципліна за стратегією забезпечила +$680 на 10 угодах.',
          strength: 'Найкраще працюють пробої на BTC у локальному вікні 08-12.',
          leak: 'Чотири угоди поза стратегією коштували -$160, переважно у вікні 20-24.',
          todayFocus: 'Фокус на вікні 08-12 та чеклісті стратегії «Пробій скальп».',
        };
      },
    },
  });
  assert.equal((await serveJournalAiMemory(makeDeps({ on: false }), post('/api/journal/ai-memory', memBody))).status, 404);
  assert.equal((await serveJournalAiMemory(memDeps, post('/api/journal/ai-memory', { ...memBody, totalTrades: 1 }))).status, 400);
  const mOk = await serveJournalAiMemory(memDeps, post('/api/journal/ai-memory', memBody));
  assert.equal(mOk.status, 200);
  assert.ok((await mOk.json()).review.headline.includes('+$680'));

  // Upstream model failure returns validated quantitative fallback (never dead 502) and never caches fallback
  const downDeps = makeDeps({
    model: {
      async analyzeBrief() { throw new AnalystModelError('upstream 529', false); },
      async analyzeCoin() { throw new AnalystModelError('upstream 529', false); },
      async analyzeMemory() { throw new AnalystModelError('upstream 529', false); },
      async chatJournal() { throw new AnalystModelError('upstream 529', false); },
    },
  });
  const fbBrief = await serveMoversAiBrief(downDeps, post('/api/movers/ai-brief', { ...briefBody, locale: 'uk' }));
  assert.equal(fbBrief.status, 200);
  const fbBriefJson = await fbBrief.json();
  assert.equal(fbBriefJson.brief.fallback, true);
  assert.doesNotMatch(JSON.stringify(fbBriefJson.brief), /chop_skip|bos_down|sweep_low/);

  const fbCoin = await serveMoversAiCoin(downDeps, post('/api/movers/ai-coin', { ...coinBody, locale: 'uk' }));
  assert.equal(fbCoin.status, 200);
  const fbCoinJson = await fbCoin.json();
  assert.equal(fbCoinJson.breakdown.fallback, true);
  assert.doesNotMatch(fbCoinJson.breakdown.structure, /grid_channel|bos_down/);

  const fbMem = await serveJournalAiMemory(downDeps, post('/api/journal/ai-memory', memBody));
  assert.equal(fbMem.status, 200);
  const fbMemJson = await fbMem.json();
  assert.equal(fbMemJson.review.fallback, true);

  // Interactive AI Journal Coach chat (advice-guarded + deterministic fallback)
  const chatBody = {
    locale: 'uk',
    question: 'Чому я втрачаю у слабкі години?',
    history: [],
    summary: memBody,
    coins: [{ coin: 'BTC', trades: 6, winRatePct: 83, netUsd: 420 }],
    hours: [{ block: '20-24', trades: 4, winRatePct: 25, netUsd: -180 }],
    strategies: [{ name: 'Пробій скальп', version: 'v1.1', onTrades: 10, onNetUsd: 680, offTrades: 4, offNetUsd: -160 }],
  };
  const chatDeps = makeDeps({
    model: {
      async analyzeBrief() { return {}; },
      async analyzeCoin() { return {}; },
      async chatJournal() {
        return {
          answer: 'Найслабше вікно 20-24 забрало -$180 за 4 угоди, переважно через входи поза стратегією.',
          takeaway: 'У години 20-24 скорочуйте частоту входів.',
          citedMetric: '20-24: -$180 (4 угоди)',
        };
      },
    },
  });
  const cOk = await serveJournalAiChat(chatDeps, post('/api/journal/ai-chat', chatBody));
  assert.equal(cOk.status, 200);
  assert.match((await cOk.json()).reply.answer, /20-24/);
  const cFb = await serveJournalAiChat(downDeps, post('/api/journal/ai-chat', chatBody));
  assert.equal(cFb.status, 200);
  assert.equal((await cFb.json()).reply.fallback, true);
});

test('humanizeEnumText removes raw internal snake_case enum tokens across locales', () => {
  const uk = humanizeEnumText('119 монет у chop_skip, WLFI: trend_down, bos_down на 1h', 'uk');
  assert.doesNotMatch(uk, /chop_skip|trend_down|bos_down/);
  assert.ok(uk.includes('запилі') && uk.includes('низхідний тренд') && uk.includes('злам структури вниз'));
  const en = humanizeEnumText('Mostly chop_skip, sweep_low near support', 'en');
  assert.doesNotMatch(en, /chop_skip|sweep_low/);
  assert.ok(en.includes('chop') && en.includes('low liquidity sweep'));
});
