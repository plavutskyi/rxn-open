/**
 * The REST client on rxn.gg/v1's recorded answers (`fixtures/rest.json`, made by RXN's own handler): each method asks the
 * address and query its OpenAPI operation names, gives back RXN's answer untouched, and says a failure in RXN's words.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { check, DOC, recordedFetch, REST } from './helpers.mjs';

const { createRest, DEFAULT_BASE_URL, OPERATIONS, RxnApiError } = await import('../src/index.ts');

const A = REST.answers;

test('the default address is the production document’s own', () => {
  assert.equal(DEFAULT_BASE_URL, DOC.servers[0].url);
  assert.equal(createRest().baseUrl, 'https://rxn.gg/v1');
  assert.equal(createRest({ baseUrl: 'http://127.0.0.1:3000/v1/' }).baseUrl, 'http://127.0.0.1:3000/v1');
});

test('every read answers RXN’s recorded answer as it is — the same numbers, nothing added', async () => {
  const { fetch, asked } = recordedFetch();
  const rxn = createRest({ fetch });
  assert.deepEqual(await rxn.getIndex(), A.index.body);
  assert.deepEqual(await rxn.listMarkets({ class: 'crypto', limit: 3 }), A.markets.body);
  assert.deepEqual(await rxn.getMarket({ coin: 'BTC' }), A.market.body);
  assert.deepEqual(await rxn.getMarket({ coin: 'xyz:TSLA' }), A.hip3.body);
  assert.deepEqual(await rxn.getOrderBook({ coin: 'BTC', levels: 3 }), A.book.body);
  assert.deepEqual(await rxn.getCandles({ coin: 'BTC', interval: '1h', count: 24 }), A.candles.body);
  assert.deepEqual(await rxn.getFunding({ coin: 'BTC', hours: 24 }), A.funding.body);
  assert.deepEqual(await rxn.sizeForRisk({ coin: 'BTC', side: 'long', stop: 107000, riskUsd: 25, leverage: 3 }), A.size.body);
  assert.deepEqual(await rxn.getRecentTrades({ coin: 'BTC', limit: 5 }), A.trades.body);
  assert.deepEqual(await rxn.getSpotBasis({ coin: 'BTC' }), A.basis.body);
  assert.deepEqual(await rxn.getEvents({ coin: 'xyz:TSLA' }), A.events.body);
  assert.deepEqual(await rxn.screenMarkets({ view: 'movers', limit: 3 }), A.screener.body);
  // A market's colon is encoded in the path; RXN's route reads it back.
  assert.ok(asked.some((a) => a.url === 'https://rxn.gg/v1/markets/xyz%3ATSLA'));
  assert.ok(asked.every((a) => a.method === 'GET' && !('authorization' in a.headers)), 'reads carry no key');
});

test('each recorded answer fits its operation’s schema, so the generated types say what RXN answers', () => {
  const ofPath = Object.fromEntries(Object.entries(DOC.paths).map(([path, item]) => [path, item.get]));
  const route = { index: '/', markets: '/markets', market: '/markets/{coin}', hip3: '/markets/{coin}', book: '/markets/{coin}/book', candles: '/markets/{coin}/candles', funding: '/markets/{coin}/funding', size: '/markets/{coin}/size', trades: '/markets/{coin}/trades', basis: '/markets/{coin}/basis', events: '/events', screener: '/screener', noMarket: '/markets/{coin}', badQuery: '/markets/{coin}/size' };
  for (const [name, said] of Object.entries(A)) {
    const op = ofPath[route[name]];
    const schema = op.responses[String(said.status)].content['application/json'].schema;
    assert.equal(check(schema, said.body), null, name);
    if (said.status === 200) assert.equal(OPERATIONS[op.operationId].path, route[name]);
  }
});

test('a failure is RxnApiError with RXN’s words and status; the limit headers are kept', async () => {
  const rxn = createRest({ fetch: recordedFetch().fetch });
  await assert.rejects(rxn.getMarket({ coin: 'NOPE' }), (error) => error instanceof RxnApiError && error.status === 404 && error.operation === 'getMarket' && /No market "NOPE"/.test(error.message));
  await assert.rejects(rxn.sizeForRisk({ coin: 'BTC', side: 'up', stop: 1, riskUsd: 1 }), (error) => error instanceof RxnApiError && error.status === 400 && /side must be one of/.test(error.message));
  assert.deepEqual(rxn.rateLimit(), { limit: 60, remaining: 47, resetSeconds: 60, policy: '60;w=60' });
});

test('parameters: a required one missing, one the operation does not take, a number that is none — refused before asking', async () => {
  const { fetch, asked } = recordedFetch();
  const rxn = createRest({ fetch });
  await assert.rejects(rxn.getMarket({}), /coin is required/);
  await assert.rejects(rxn.getMarket({ coin: 'BTC', depth: true }), /depth is not one of its parameters/);
  await assert.rejects(rxn.sizeForRisk({ coin: 'BTC', side: 'long', stop: Number.NaN, riskUsd: 1 }), /not a finite number/);
  assert.equal(asked.length, 0);
});

test('429 and 503 are asked again after the wait RXN names — only with retries, and never past maxWaitS', async () => {
  let calls = 0;
  const slow = async () => {
    calls += 1;
    if (calls === 1) return new Response(JSON.stringify({ error: 'Too many requests.', retryInSeconds: 1 }), { status: 429, headers: { 'retry-after': '1', 'content-type': 'application/json' } });
    return new Response(JSON.stringify(A.market.body), { status: 200, headers: A.market.headers });
  };
  const started = Date.now();
  assert.deepEqual(await createRest({ fetch: slow, retries: 1 }).getMarket({ coin: 'BTC' }), A.market.body);
  assert.ok(Date.now() - started >= 950, 'it waited the second RXN named');
  calls = 0;
  await assert.rejects(createRest({ fetch: slow }).getMarket({ coin: 'BTC' }), (e) => e.status === 429 && e.retryInSeconds === 1);
  calls = 0;
  await assert.rejects(createRest({ fetch: slow, retries: 3, maxWaitS: 0 }).getMarket({ coin: 'BTC' }), (e) => e.status === 429);
});

test('webhooks: the subscription is the one body sent; its secret goes as a bearer, only on its own calls', async () => {
  const asked = [];
  const made = { id: 'wh_0123456789abcdef0123', url: 'https://example.com/rxn', events: [{ type: 'listing' }], status: 'pending', createdAt: '2026-11-03T15:00:00.000Z', expiresAt: '2026-12-03T15:00:00.000Z', failures: 0, lastDelivery: null, secret: `whsec_${'a'.repeat(43)}`, note: 'Keep the secret.' };
  const fetch = async (url, init) => {
    asked.push({ url: String(url), method: init.method, headers: Object.fromEntries(new Headers(init.headers).entries()), body: init.body ?? null });
    if (init.method === 'POST' && String(url).endsWith('/webhooks')) return new Response(JSON.stringify(made), { status: 201 });
    if (init.method === 'DELETE') return new Response(null, { status: 204 });
    if (String(url).endsWith('/ping')) return new Response(JSON.stringify({ queued: true, note: 'within a minute' }), { status: 202 });
    return new Response(JSON.stringify({ error: 'No such subscription for this secret.' }), { status: 404 });
  };
  const rxn = createRest({ fetch });
  const sub = await rxn.createWebhook({ body: { url: 'https://example.com/rxn', events: [{ type: 'listing' }, { type: 'price', coin: 'BTC', above: 120000 }] } });
  assert.equal(check(DOC.components.schemas.CreatedSubscription, sub), null);
  assert.equal(asked[0].headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(asked[0].body), { url: 'https://example.com/rxn', events: [{ type: 'listing' }, { type: 'price', coin: 'BTC', above: 120000 }] });
  assert.equal(asked[0].headers.authorization, undefined);
  assert.deepEqual(await rxn.pingWebhook({ id: sub.id, secret: sub.secret }), { queued: true, note: 'within a minute' });
  assert.equal(await rxn.deleteWebhook({ id: sub.id, secret: sub.secret }), null);
  assert.deepEqual(asked.slice(1).map((a) => [a.method, a.url, a.headers.authorization]), [
    ['POST', 'https://rxn.gg/v1/webhooks/wh_0123456789abcdef0123/ping', `Bearer ${sub.secret}`],
    ['DELETE', 'https://rxn.gg/v1/webhooks/wh_0123456789abcdef0123', `Bearer ${sub.secret}`],
  ]);
  await assert.rejects(rxn.getWebhook({ id: sub.id }), /secret is required/);
  await assert.rejects(rxn.getWebhook({ id: sub.id, secret: 'whsec_wrong' }), (e) => e.status === 404);
});
