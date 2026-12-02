/**
 * The types are RXN's document, not words of our own: `src/openapi.ts` is exactly what the generator makes of
 * `openapi.json`, every operation of the document has its method, and every schema its type.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { DOC } from './helpers.mjs';

const { moduleOf, operationsOf, typeOf, typeName } = await import('../scripts/openapi-ts.mjs');
const { API_VERSION, OPERATIONS, createRest } = await import('../src/index.ts');

test('src/openapi.ts is what openapi.json gives — run `npm run openapi` after a new copy', () => {
  assert.equal(readFileSync(new URL('../src/openapi.ts', import.meta.url), 'utf8'), moduleOf(DOC));
  assert.equal(API_VERSION, DOC.info.version);
});

test('every operation of the document is a method of the client, with its method, path and parameters', () => {
  const ops = operationsOf(DOC);
  assert.deepEqual(Object.keys(OPERATIONS), ops.map((o) => o.id));
  const rest = createRest({ fetch: async () => new Response('{}') });
  for (const op of ops) {
    assert.equal(typeof rest[op.id], 'function', op.id);
    assert.equal(OPERATIONS[op.id].method, op.method);
    assert.equal(OPERATIONS[op.id].path, op.path);
    assert.deepEqual([...OPERATIONS[op.id].pathParams, ...OPERATIONS[op.id].query].sort(), op.params.map((p) => p.name).sort(), op.id);
  }
  // Read only but the webhooks: nothing else sends a body or takes a secret.
  for (const op of ops) if (op.body || op.secret) assert.match(op.path, /^\/webhooks/, op.id);
});

test('every schema of the document has its type, under a name that hides no global', () => {
  const made = moduleOf(DOC);
  for (const name of Object.keys(DOC.components.schemas)) assert.match(made, new RegExp(`export type ${typeName(name)} = `), name);
  assert.equal(typeName('Error'), 'ApiError');
  assert.equal(typeOf({ type: ['number', 'null'] }), 'number | null');
  assert.equal(typeOf({ oneOf: [{ type: 'string', format: 'date-time' }, { type: 'null' }] }), 'string | null');
  assert.equal(typeOf({ type: 'object', properties: { 'within0.5Pct': { type: 'number' } }, required: ['within0.5Pct'] }), '{\n  "within0.5Pct": number;\n}');
  assert.equal(typeOf({ type: 'array', maxItems: 0 }), '[]');
});
