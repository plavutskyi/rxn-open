/**
 * The recorded answers stay RXN's: made again from RXN's own code in this repository, they are the files the tests
 * read. A change to the REST, its document or its webhooks' signature shows here first — then `npm run openapi --
 * --from-repo` and `node --no-warnings scripts/record.mjs` take the new ones, and the client's tests say what changed.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DOC, REST, SKIP_REPO, WEBHOOK } from './helpers.mjs';

test('openapi.json is the document RXN serves at rxn.gg/v1/openapi.json', { skip: SKIP_REPO }, async () => {
  const { openApiOf } = await import('../../rxn/lib/v1/openapi.ts');
  assert.deepEqual(DOC, JSON.parse(JSON.stringify(openApiOf('https://rxn.gg'))));
});

test('fixtures/rest.json is what RXN’s handler answers on the recorded data', { skip: SKIP_REPO }, async () => {
  const { recordRest } = await import('../scripts/record.mjs');
  assert.deepEqual(JSON.parse(JSON.stringify(await recordRest())), REST);
});

test('fixtures/webhook.json is signed as RXN signs a delivery', { skip: SKIP_REPO }, async () => {
  const { recordWebhook } = await import('../scripts/record.mjs');
  assert.deepEqual(JSON.parse(JSON.stringify(await recordWebhook())), WEBHOOK);
  const { verifySignature } = await import('../../rxn/lib/v1/webhooks/sign.ts');
  const { headers, body } = WEBHOOK.price;
  assert.equal(verifySignature(WEBHOOK.secret, headers['RXN-Webhook-Signature'], headers['RXN-Webhook-Timestamp'], body, WEBHOOK.nowS), true, 'RXN’s own check passes it too');
});
