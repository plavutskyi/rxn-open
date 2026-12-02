import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedBuilderSignRequest, signPolymarketBuilderHeaders } from './builder-sign.ts';
import { parseClobOrderBook } from './clob.ts';
import { classifyPolymarketCategory, parseGammaEvents } from './gamma.ts';
import { DIRECT_POLYMARKET_PROVEN, polymarketBuilderCreds, polymarketModeOf, polymarketModeWord, polymarketPublicConfig, polymarketServerMode } from './switch.ts';

test('direct Polymarket stays off on every build until its proof run, whatever the switch says', () => {
  assert.equal(DIRECT_POLYMARKET_PROVEN, false);
  for (const word of [undefined, '', 'off', 'read', 'on', 'true', '1', 'trade', 'TRADE']) {
    for (const trading of [true, false]) assert.equal(polymarketModeOf(word, trading), 'off', `${word} / ${trading}`);
  }
  assert.equal(polymarketServerMode({ RXN_PAUSED: 'false', RXN_PREDICT_POLYMARKET: 'trade' }), 'off');
  const cfg = polymarketPublicConfig({ RXN_PAUSED: 'false', RXN_PREDICT_POLYMARKET: 'trade', POLY_BUILDER_API_KEY: 'k', POLY_BUILDER_SECRET: 's', POLY_BUILDER_PASSPHRASE: 'p' });
  assert.equal(cfg.mode, 'off', 'the config route answers 404 and the sign route signs nothing');
});

test('RXN_PREDICT_POLYMARKET word enforces trading guard and Golden Middle defaults (50/10 bps)', () => {
  assert.equal(polymarketModeWord(undefined, true), 'off');
  assert.equal(polymarketModeWord('read', false), 'read');
  assert.equal(polymarketModeWord('on', true), 'read');
  assert.equal(polymarketModeWord('trade', false), 'read', 'paused build falls back from trade to read');
  assert.equal(polymarketModeWord('trade', true), 'trade');

  const cfg = polymarketPublicConfig({ RXN_PAUSED: 'false', RXN_PREDICT_POLYMARKET: 'trade' });
  assert.equal(cfg.builderReady, false);
  assert.equal(cfg.takerBps, 50);
  assert.equal(cfg.makerBps, 10);

  const creds = polymarketBuilderCreds({
    POLY_BUILDER_API_KEY: 'k1',
    POLY_BUILDER_SECRET: 'c2VjcmV0',
    POLY_BUILDER_PASSPHRASE: 'p1',
    POLY_BUILDER_CODE: `0x${'ab'.repeat(32)}`,
  });
  assert.ok(creds);
  assert.equal(creds.apiKey, 'k1');
});

test('Gamma parser maps Politics, Macro, and Multi-outcome Sports events cleanly into PredictionEvent', () => {
  assert.equal(classifyPolymarketCategory('Politics', ['US Elections'], 'Who will win the 2028 US Presidential Election?'), 'politics');
  assert.equal(classifyPolymarketCategory('Economics', ['Fed'], 'Fed cuts rates in December FOMC?'), 'economics');
  assert.equal(classifyPolymarketCategory('Sports', ['Premier League'], 'EPL 2026/2027 Winner'), 'sports');

  const raw = [
    {
      id: '9001',
      slug: 'us-midterms-senate-2026',
      title: 'Which party controls the US Senate after 2026 midterms?',
      category: 'Politics',
      active: true,
      closed: false,
      negRisk: true,
      volume24hr: 420000,
      liquidity: 1800000,
      endDate: '2026-11-04T00:00:00Z',
      description: 'Resolves to the party holding majority seats.',
      markets: [
        {
          id: 'm1',
          conditionId: `0x${'11'.repeat(32)}`,
          groupItemTitle: 'Republican',
          clobTokenIds: '["111111","222222"]',
          outcomes: '["Yes","No"]',
          outcomePrices: '["0.62","0.38"]',
          oneDayPriceChange: 0.04,
          bestBid: 0.61,
          bestAsk: 0.63,
          volume24hr: 250000,
          liquidityNum: 900000,
          orderPriceMinTickSize: 0.01,
          orderMinSize: 5,
          protocolVersion: 'v2',
          active: true,
          closed: false,
        },
        {
          id: 'm2',
          conditionId: `0x${'22'.repeat(32)}`,
          groupItemTitle: 'Democrat',
          clobTokenIds: '["333333","444444"]',
          outcomes: '["Yes","No"]',
          outcomePrices: '["0.38","0.62"]',
          volume24hr: 170000,
          active: true,
          closed: false,
        },
      ],
    },
    {
      id: '9002',
      slug: 'closed-market',
      title: 'Already closed',
      active: false,
      closed: true,
      markets: [],
    },
  ];

  const events = parseGammaEvents(raw);
  assert.equal(events.length, 1);
  assert.equal(events[0].id, 'pm:us-midterms-senate-2026');
  assert.equal(events[0].cls, 'politics');
  assert.equal(events[0].kind, 'multi');
  assert.equal(events[0].markets.length, 2);
  assert.equal(events[0].markets[0].label, 'Republican');
  assert.equal(events[0].markets[0].yes.coin, 'pm:111111');
  assert.equal(events[0].markets[0].pm?.protocol, 'v2');
  assert.equal(events[0].markets[0].pm?.bestAsk, 0.63);
  assert.equal(events[0].pm?.url, 'https://polymarket.com/event/us-midterms-senate-2026');
});

test('CLOB book parser normalizes bids descending, asks ascending, mid, and spread', () => {
  const book = parseClobOrderBook('111111', {
    bids: [
      { price: '0.58', size: '200' },
      { price: '0.60', size: '500' },
    ],
    asks: [
      { price: '0.64', size: '300' },
      { price: '0.62', size: '400' },
    ],
    tick_size: '0.01',
    min_order_size: '5',
    neg_risk: true,
  });
  assert.ok(book);
  assert.equal(book.bestBid, 0.6);
  assert.equal(book.bestAsk, 0.62);
  assert.equal(book.mid, 0.61);
  assert.equal(book.spreadCents, 2);
  assert.equal(book.negRisk, true);
});

test('Remote Builder Signer allows strictly Polymarket CLOB/Relayer paths and rejects arbitrary paths', () => {
  assert.equal(isAllowedBuilderSignRequest({ method: 'POST', path: '/order', body: '{}' }), true);
  assert.equal(isAllowedBuilderSignRequest({ method: 'POST', path: '/submit', body: '{}' }), true);
  assert.equal(isAllowedBuilderSignRequest({ method: 'GET', path: '/nonce?address=0x1&type=WALLET' }), true);
  assert.equal(isAllowedBuilderSignRequest({ method: 'POST', path: '/admin/withdraw' }), false);
  assert.equal(isAllowedBuilderSignRequest({ method: 'POST', path: '/order/../secret' }), false);
  assert.equal(isAllowedBuilderSignRequest({ method: 'PUT', path: '/order' }), false);

  const creds = {
    apiKey: 'test-key',
    secret: Buffer.from('test-secret-bytes').toString('base64'),
    passphrase: 'test-pass',
    builderCode: `0x${'ab'.repeat(32)}`,
  };
  const h1 = signPolymarketBuilderHeaders(creds, { method: 'POST', path: '/order', body: '{"a":1}' }, 1_796_000_000);
  const h2 = signPolymarketBuilderHeaders(creds, { method: 'POST', path: '/order', body: '{"a":1}' }, 1_796_000_000);
  assert.equal(h1.POLY_BUILDER_API_KEY, 'test-key');
  assert.equal(h1.POLY_BUILDER_PASSPHRASE, 'test-pass');
  assert.equal(h1.POLY_BUILDER_TIMESTAMP, '1796000000');
  assert.equal(h1.POLY_BUILDER_SIGNATURE, h2.POLY_BUILDER_SIGNATURE);
  assert.doesNotMatch(h1.POLY_BUILDER_SIGNATURE, /[+/]/, 'URL-safe base64');
  assert.throws(() => signPolymarketBuilderHeaders(creds, { method: 'GET', path: '/evil' }));
});
