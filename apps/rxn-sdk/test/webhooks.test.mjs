/**
 * Webhook signatures as RXN makes them (`fixtures/webhook.json`, signed by RXN's own delivery code): a delivery RXN
 * signed passes; a body changed by a byte, another secret, an old timestamp do not. The handler switches a subscription
 * on by answering its challenge, hands each delivery id over once in this process — two deliveries of it at once
 * included: the id is reserved before `onEvent` — and answers 2xx only when it was handled. Across instances:
 * `webhook-ids.test.mjs`.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { check, DOC, WEBHOOK } from './helpers.mjs';

const { readWebhook, recentIds, signWebhook, verifyWebhook, webhookHandler, WebhookError, SIGNATURE_HEADER, TIMESTAMP_HEADER, ID_HEADER, TOLERANCE_S } = await import('../src/index.ts');

const { secret, nowS } = WEBHOOK;
const request = (signed, overrides = {}) => new Request('https://example.com/rxn', { method: 'POST', headers: { ...signed.headers, ...overrides.headers }, body: overrides.body ?? signed.body });

test('the headers and the tolerance are RXN’s', () => {
  assert.deepEqual([SIGNATURE_HEADER, TIMESTAMP_HEADER, ID_HEADER], ['RXN-Webhook-Signature', 'RXN-Webhook-Timestamp', 'RXN-Webhook-Id']);
  assert.equal(TOLERANCE_S, 300);
  assert.ok(Object.keys(WEBHOOK.price.headers).includes(SIGNATURE_HEADER));
});

test('a delivery RXN signed passes; a changed body, another secret, an old or a missing timestamp do not', async () => {
  const { headers, body } = WEBHOOK.price;
  const signature = headers[SIGNATURE_HEADER];
  const timestamp = headers[TIMESTAMP_HEADER];
  assert.equal(await signWebhook(secret, Number(timestamp), body), signature, 'the same HMAC RXN computes');
  assert.equal(await verifyWebhook({ secret, body, signature, timestamp, nowS }), true);
  assert.equal(await verifyWebhook({ secret, body: body.replace('120010', '120011'), signature, timestamp, nowS }), false);
  assert.equal(await verifyWebhook({ secret: `${secret}x`, body, signature, timestamp, nowS }), false);
  assert.equal(await verifyWebhook({ secret, body, signature, timestamp, nowS: nowS + TOLERANCE_S + 1 }), false);
  assert.equal(await verifyWebhook({ secret, body, signature, timestamp, nowS: nowS + TOLERANCE_S }), true);
  assert.equal(await verifyWebhook({ secret, body, signature, timestamp: null, nowS }), false);
  assert.equal(await verifyWebhook({ secret, body, signature: null, timestamp, nowS }), false);
  // Several signatures (a secret being changed): any one that holds.
  assert.equal(await verifyWebhook({ secret, body, signature: `v1=${'0'.repeat(64)}, ${signature}`, timestamp, nowS }), true);
});

test('readWebhook: the delivery as RXN sent it, or WebhookError with the status to answer', async () => {
  const delivery = await readWebhook(request(WEBHOOK.price), secret, { nowS });
  assert.equal(check(DOC.components.schemas.WebhookDelivery, delivery), null);
  assert.deepEqual(delivery.data, { coin: 'BTC', price: 120010, above: 120000 });
  await assert.rejects(readWebhook(request(WEBHOOK.price, { body: WEBHOOK.price.body.replace('BTC', 'ETH') }), secret, { nowS }), (e) => e instanceof WebhookError && e.status === 401);
  await assert.rejects(readWebhook(request(WEBHOOK.price), secret, { nowS: nowS + 3600 }), (e) => e.status === 401);
});

test('the handler answers verify with its challenge, hands each event over once, and answers 500 when it was not handled', async () => {
  const got = [];
  let fail = false;
  const handle = webhookHandler({
    secret,
    nowS: () => nowS,
    onEvent: (d) => {
      if (fail) throw new Error('down');
      got.push(d.id);
    },
  });
  const verify = await handle(request(WEBHOOK.verify));
  assert.equal(verify.status, 200);
  assert.ok((await verify.text()).includes('chal_sdk_fixture'), 'RXN switches the subscription on when the body carries its challenge');
  assert.deepEqual(got, [], 'verify is not an event');

  fail = true;
  assert.equal((await handle(request(WEBHOOK.price))).status, 500);
  fail = false;
  assert.equal((await handle(request(WEBHOOK.price))).status, 200);
  const again = await handle(request(WEBHOOK.price));
  assert.equal(again.status, 200);
  assert.deepEqual(await again.json(), { ok: true, repeat: true });
  assert.deepEqual(got, ['evt_000000000000000000000002'], 'once, though RXN sent it three times');

  assert.equal((await handle(request(WEBHOOK.price, { headers: { [SIGNATURE_HEADER]: `v1=${'0'.repeat(64)}` } }))).status, 401);
  assert.equal((await handle(new Request('https://example.com/rxn'))).status, 405);
});

/** A promise and its resolve, to hold `onEvent` open while another delivery arrives. */
function gate() {
  let open;
  const opened = new Promise((resolve) => (open = resolve));
  return { opened, open };
}

/** A test that holds onEvent open: a regression fails here within five seconds, never hangs the run. */
const HELD = { timeout: 5_000 };

test('two deliveries of one event at once: handled once — the id is reserved before onEvent, the second answers 409 until the first is done', HELD, async () => {
  const got = [];
  const held = gate();
  const entered = [gate(), gate()];
  const handle = webhookHandler({
    secret,
    nowS: () => nowS,
    onEvent: async (d) => {
      entered[got.length]?.open();
      got.push(d.id);
      await held.opened;
    },
  });
  const first = handle(request(WEBHOOK.price));
  await entered[0].opened;
  // While the first is in hand: the second either answers at once, or — the fault — goes into onEvent as well.
  const second = handle(request(WEBHOOK.price));
  const what = await Promise.race([second.then(() => 'answered'), entered[1].opened.then(() => 'handled twice')]);
  held.open();
  assert.equal(what, 'answered');
  const answer = await second;
  assert.equal(answer.status, 409, 'not 2xx: had the first failed, RXN’s next try must still be handled');
  assert.match((await answer.json()).error, /being handled/);
  assert.equal((await first).status, 200);
  const later = await handle(request(WEBHOOK.price));
  assert.deepEqual(await later.json(), { ok: true, repeat: true });
  assert.deepEqual(got, ['evt_000000000000000000000002'], 'onEvent ran once');
});

test('two deliveries of one event in the same instant (Promise.all), onEvent taking a while: it runs once', HELD, async () => {
  let runs = 0;
  const handle = webhookHandler({
    secret,
    nowS: () => nowS,
    onEvent: async () => {
      runs += 1;
      await new Promise((resolve) => setTimeout(resolve, 50));
    },
  });
  const answers = await Promise.all([handle(request(WEBHOOK.price)), handle(request(WEBHOOK.price))]);
  assert.equal(runs, 1);
  const said = await Promise.all(answers.map(async (a) => [a.status, await a.json()]));
  assert.equal(said.filter(([status, body]) => status === 200 && body.ok && !body.repeat).length, 1, 'one handled it');
  // The other found it in hand (409) or already handled (a repeat), as the two happened to interleave — never handled twice.
  assert.equal(said.filter(([status, body]) => status === 409 || (status === 200 && body.repeat)).length, 1, JSON.stringify(said));
});

test('a delivery that failed frees its id: the next try is handled, and a second delivery during the failed one was not lost', HELD, async () => {
  const got = [];
  const held = gate();
  let entered;
  const inside = new Promise((resolve) => (entered = resolve));
  let fail = true;
  const handle = webhookHandler({
    secret,
    nowS: () => nowS,
    onEvent: async (d) => {
      if (!fail) return void got.push(d.id);
      entered();
      await held.opened;
      throw new Error('down');
    },
  });
  const first = handle(request(WEBHOOK.price));
  await inside;
  assert.equal((await handle(request(WEBHOOK.price))).status, 409);
  held.open();
  assert.equal((await first).status, 500);
  fail = false;
  assert.equal((await handle(request(WEBHOOK.price))).status, 200, 'RXN’s next try is handled');
  assert.deepEqual(got, ['evt_000000000000000000000002']);
});

test('recentIds: reserve once, done is a repeat, release frees, the oldest handled forgotten first — never one in hand', () => {
  const seen = recentIds(2);
  assert.equal(seen.reserve('a'), 'reserved');
  assert.equal(seen.reserve('a'), 'handling');
  seen.release('a');
  assert.equal(seen.reserve('a'), 'reserved');
  seen.done('a');
  assert.equal(seen.reserve('a'), 'done');
  seen.release('a');
  assert.equal(seen.reserve('a'), 'done', 'release frees only an id in hand');
  assert.equal(seen.reserve('b'), 'reserved');
  seen.done('b');
  assert.equal(seen.reserve('c'), 'reserved');
  seen.done('c');
  assert.equal(seen.reserve('a'), 'reserved', 'a, the oldest handled, forgotten');
  assert.equal(seen.reserve('b'), 'done');
  assert.equal(seen.reserve('c'), 'done');
  assert.equal(seen.reserve('d'), 'reserved');
  seen.done('a');
  assert.equal(seen.reserve('d'), 'handling', 'an id in hand is never forgotten to make room');
});
