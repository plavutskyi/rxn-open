/**
 * The SDK's recorded answers, made by RXN's own code in this repository — a developer's tool, never part of the package:
 *
 * - `test/fixtures/rest.json` — rxn.gg/v1 answering each request the tests make: the site's own handler
 *   (`apps/rxn/lib/v1/serve.ts`) on Hyperliquid's recorded answers (`apps/rxn/lib/v1/recorded.mjs`, the engine's fixtures),
 *   its clock at their moment. The same answers a deployment gives, as long as the handler and the data are these.
 * - `test/fixtures/webhook.json` — a delivery signed the way RXN signs one (`apps/rxn/lib/v1/webhooks/run.ts`), with a
 *   secret made for the test.
 *
 *   node --no-warnings scripts/record.mjs          write them again
 *
 * `test/drift.test.mjs` makes them again in memory and holds the files to what RXN's code answers now.
 */

import { writeFileSync } from 'node:fs';

const RXN = new URL('../../rxn/', import.meta.url);
const at = (path) => new URL(path, RXN).href;

/** The requests the tests make, by name. */
export const REQUESTS = {
  index: '/v1/',
  markets: '/v1/markets?class=crypto&limit=3',
  market: '/v1/markets/BTC',
  hip3: '/v1/markets/xyz:TSLA',
  book: '/v1/markets/BTC/book?levels=3',
  candles: '/v1/markets/BTC/candles?interval=1h&count=24',
  funding: '/v1/markets/BTC/funding?hours=24',
  size: '/v1/markets/BTC/size?side=long&stop=107000&riskUsd=25&leverage=3',
  trades: '/v1/markets/BTC/trades?limit=5',
  basis: '/v1/markets/BTC/basis',
  events: '/v1/events?coin=xyz:TSLA',
  screener: '/v1/screener?view=movers&limit=3',
  noMarket: '/v1/markets/NOPE',
  badQuery: '/v1/markets/BTC/size?side=up&stop=1&riskUsd=1',
};

const KEEP = ['content-type', 'ratelimit-limit', 'ratelimit-remaining', 'ratelimit-reset', 'ratelimit-policy', 'retry-after'];

export async function recordRest() {
  const { createHlReader } = await import(at('lib/reads/hl.ts'));
  const { createMarketData } = await import(at('lib/reads/market.ts'));
  const { memoryCache } = await import(at('lib/v1/cache.ts'));
  const { reserve, serveV1 } = await import(at('lib/v1/serve.ts'));
  const { sharedReader } = await import(at('lib/v1/fixed.ts'));
  const { memoryWindow } = await import(at('lib/v1/window.ts'));
  const { NOW, recordedHyperliquid } = await import(at('lib/v1/recorded.mjs'));
  const now = () => NOW;
  const window = memoryWindow();
  const base = createHlReader({ network: 'mainnet', fetch: recordedHyperliquid().fetch, now, budget: 1e9, reserve: 0, shared: null });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const deps = { on: true, reads: { hl, markets: createMarketData(hl, now), now }, window, cache: memoryCache(), now, callerOf: () => 'sdk-fixtures', origin: 'https://rxn.gg', webhooks: null };
  const out = {};
  for (const [name, path] of Object.entries(REQUESTS)) {
    const url = new URL(path, 'https://rxn.gg');
    const segments = url.pathname.split('/').slice(2).filter((s, i, all) => s !== '' || i < all.length - 1).map(decodeURIComponent);
    const response = await serveV1(new Request(url), segments, deps);
    const text = await response.text();
    const headers = Object.fromEntries(KEEP.filter((h) => response.headers.has(h)).map((h) => [h, response.headers.get(h)]));
    out[name] = { method: 'GET', path, status: response.status, headers, body: JSON.parse(text) };
  }
  return { recordedAt: new Date(NOW).toISOString(), source: 'apps/rxn/lib/v1/serve.ts on apps/rxn/lib/v1/recorded.mjs', answers: out };
}

/** A test secret: the shape RXN gives one (`whsec_` and 43 characters), made for these fixtures only. */
export const TEST_SECRET = `whsec_${'sdk-fixture-secret-not-for-use'.padEnd(43, '0')}`;

export async function recordWebhook() {
  const { bodyOf, headersOf } = await import(at('lib/v1/webhooks/run.ts'));
  const { NOW } = await import(at('lib/v1/recorded.mjs'));
  const delivery = (id, type, data) => ({ id, sub: 'wh_0123456789abcdef0123', type, data, createdAt: NOW, attempt: 0 });
  const signed = (d) => {
    const body = bodyOf(d);
    return { headers: headersOf(d, TEST_SECRET, body, NOW), body };
  };
  return {
    secret: TEST_SECRET,
    nowS: Math.floor(NOW / 1000),
    verify: signed(delivery('evt_000000000000000000000001', 'verify', { challenge: 'chal_sdk_fixture' })),
    price: signed(delivery('evt_000000000000000000000002', 'price', { coin: 'BTC', price: 120010, above: 120000 })),
  };
}

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

if (import.meta.url === new URL(process.argv[1] ?? '', 'file:').href) {
  writeFileSync(new URL('../test/fixtures/rest.json', import.meta.url), json(await recordRest()));
  writeFileSync(new URL('../test/fixtures/webhook.json', import.meta.url), json(await recordWebhook()));
}
