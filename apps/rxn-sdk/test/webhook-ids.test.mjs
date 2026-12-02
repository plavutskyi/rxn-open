/**
 * Webhook ids across instances. `recentIds()` is one process's memory: two instances — or one after a cold start — each
 * hand the same delivery to `onEvent`. `redisIds()` keeps them in one Redis every instance shares: one atomic reservation
 * (`SET … NX PX`), a reservation that lapses, a release that never takes another's, a cold start that still knows a
 * repeat. The rules run on an in-memory stand-in of those commands everywhere, and on a real `redis-server` where one is
 * installed. `upstashCommand` is Upstash's REST: one POST per command, its words as JSON, the token sent to the URL only.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { WEBHOOK } from './helpers.mjs';
import { hasRedis, localRedis } from './redis-local.mjs';

const { recentIds, redisIds, RELEASE_SCRIPT, upstashCommand, webhookHandler } = await import('../src/index.ts');

const { secret, nowS } = WEBHOOK;
const request = () => new Request('https://example.com/rxn', { method: 'POST', headers: WEBHOOK.price.headers, body: WEBHOOK.price.body });
const HELD = { timeout: 5_000 };

/** The few commands `redisIds` sends, as Redis answers them — with a clock of its own for the expiries. */
function memoryRedis() {
  const keys = new Map();
  const clock = { at: 0 };
  const live = (key) => {
    const kept = keys.get(key);
    if (kept && kept.until <= clock.at) keys.delete(key);
    return keys.get(key);
  };
  const sent = [];
  const command = async (args) => {
    sent.push(args);
    const [name, key] = args;
    if (name === 'SET') {
      const [, , value, ...rest] = args;
      const nx = rest.includes('NX');
      const px = rest.includes('PX') ? Number(rest[rest.indexOf('PX') + 1]) : Infinity;
      if (nx && live(key)) return null;
      keys.set(key, { value, until: clock.at + px });
      return 'OK';
    }
    if (name === 'GET') return live(key)?.value ?? null;
    if (name === 'EVAL') {
      assert.equal(args[1], RELEASE_SCRIPT);
      const [, , , target, token] = args;
      if (live(target)?.value !== token) return 0;
      keys.delete(target);
      return 1;
    }
    throw new Error(`not a command redisIds sends: ${name}`);
  };
  return { command, clock, keys, sent };
}

/** Two instances of one endpoint, each with its own `seen` — what a serverless function is. */
function instances(seenOf, onEvent) {
  return [0, 1].map((n) => webhookHandler({ secret, nowS: () => nowS, seen: seenOf(n), onEvent: (d) => onEvent(d, n) }));
}

test('recentIds is one process’s memory: two instances, or one after a cold start, each hand the same id to onEvent', HELD, async () => {
  const handled = [];
  const [a, b] = instances(() => recentIds(), (d, n) => handled.push(n));
  assert.equal((await a(request())).status, 200);
  assert.equal((await b(request())).status, 200);
  const cold = webhookHandler({ secret, nowS: () => nowS, onEvent: () => handled.push('cold') });
  assert.equal((await cold(request())).status, 200);
  assert.deepEqual(handled, [0, 1, 'cold'], 'three times: this is why several instances need one store');
});

test('redisIds: two instances share one store — the same id handled once, at once or one after the other, after a cold start too', HELD, async () => {
  const redis = memoryRedis();
  const handled = [];
  const [a, b] = instances(() => redisIds(redis.command), async (d, n) => {
    handled.push(n);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  const both = await Promise.all([a(request()), b(request())]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], 'one handled it; the other found it in hand');
  assert.equal(handled.length, 1);
  assert.deepEqual(await (await b(request())).json(), { ok: true, repeat: true });
  const cold = webhookHandler({ secret, nowS: () => nowS, seen: redisIds(redis.command), onEvent: () => handled.push('cold') });
  assert.deepEqual(await (await cold(request())).json(), { ok: true, repeat: true }, 'a new instance knows the repeat');
  assert.equal(handled.length, 1);
  assert.equal(redis.keys.get(`rxn:webhook:${JSON.parse(WEBHOOK.price.body).id}`).value, 'done');
});

test('redisIds: a reservation lapses if its instance dies; release frees only its own; done is remembered for doneMs', async () => {
  const redis = memoryRedis();
  const dead = redisIds(redis.command, { handlingMs: 1_000, doneMs: 5_000, prefix: 't:' });
  const alive = redisIds(redis.command, { handlingMs: 1_000, doneMs: 5_000, prefix: 't:' });
  assert.equal(await dead.reserve('a'), 'reserved');
  assert.equal(await alive.reserve('a'), 'handling');
  redis.clock.at = 1_000;
  assert.equal(await alive.reserve('a'), 'reserved', 'the dead instance’s reservation lapsed: RXN’s next try is handled');
  await dead.release('a');
  assert.equal(await dead.reserve('a'), 'handling', 'a release never takes another instance’s reservation');
  await alive.release('a');
  assert.equal(await dead.reserve('a'), 'reserved', 'its own, it frees');
  await dead.done('a');
  assert.equal(await alive.reserve('a'), 'done');
  redis.clock.at = 1_000 + 5_000;
  assert.equal(await alive.reserve('a'), 'reserved', 'forgotten after doneMs');
  assert.deepEqual(redis.sent[0], ['SET', 't:a', redis.sent[0][2], 'NX', 'PX', '1000']);
  assert.match(redis.sent[0][2], /^handling:[0-9a-f-]{36}$/);
  assert.throws(() => redisIds(redis.command, { handlingMs: 0 }), RangeError);
  assert.throws(() => redisIds(redis.command, { doneMs: 1.5 }), RangeError);
});

test('a store that does not answer: 503 and nothing handled — RXN tries again; a done that fails after onEvent is still 200', HELD, async () => {
  let handled = 0;
  const down = webhookHandler({ secret, nowS: () => nowS, seen: redisIds(async () => Promise.reject(new Error('ECONNREFUSED'))), onEvent: () => (handled += 1) });
  const answer = await down(request());
  assert.equal(answer.status, 503);
  assert.match((await answer.json()).error, /could not be checked/);
  assert.equal(handled, 0, 'never handled without the reservation');

  const redis = memoryRedis();
  const flaky = async (args) => (args[0] === 'SET' && args[2] === 'done' ? Promise.reject(new Error('timeout')) : redis.command(args));
  const handle = webhookHandler({ secret, nowS: () => nowS, seen: redisIds(flaky), onEvent: () => (handled += 1) });
  assert.equal((await handle(request())).status, 200, 'handled: an error after it would only have RXN send it again');
  assert.equal(handled, 1);
});

test('upstashCommand: one POST per command to the database’s URL, the words as JSON, the token as a bearer — and Upstash’s error thrown', async () => {
  const asked = [];
  const fetch = async (url, init) => {
    asked.push({ url, init });
    const args = JSON.parse(init.body);
    if (args[0] === 'GET') return new Response(JSON.stringify({ result: null }));
    if (args[0] === 'NOPE') return new Response(JSON.stringify({ error: 'ERR unknown command' }), { status: 400 });
    return new Response(JSON.stringify({ result: 'OK' }));
  };
  const command = upstashCommand({ url: 'https://eu1-rxn.upstash.io/', token: 'tok_test', fetch });
  assert.equal(await command(['SET', 'k', 'v', 'NX', 'PX', '60000']), 'OK');
  assert.equal(await command(['GET', 'k']), null);
  await assert.rejects(command(['NOPE']), /Upstash answered 400: ERR unknown command/);
  assert.equal(asked[0].url, 'https://eu1-rxn.upstash.io');
  assert.equal(asked[0].init.method, 'POST');
  assert.equal(asked[0].init.headers.authorization, 'Bearer tok_test');
  assert.deepEqual(JSON.parse(asked[0].init.body), ['SET', 'k', 'v', 'NX', 'PX', '60000']);
  assert.throws(() => upstashCommand({ url: 'http://eu1-rxn.upstash.io', token: 't', fetch }), /https:\/\//);
  assert.throws(() => upstashCommand({ url: 'https://eu1-rxn.upstash.io', token: '', fetch }), /token/);
});

test('redisIds on a real Redis: the atomic reservation, the lapse, the release script and a cold start, as Redis runs them', { ...HELD, skip: !hasRedis && 'redis-server is not installed' }, async () => {
  const call = localRedis();
  const prefix = `rxn:sdk:test:${process.pid}:${Date.now()}:`;
  const one = redisIds(call, { prefix, handlingMs: 200 });
  const two = redisIds(call, { prefix, handlingMs: 200 });
  const taken = await Promise.all([one.reserve('a'), two.reserve('a')]);
  assert.deepEqual([...taken].sort(), ['handling', 'reserved'], 'one atomic step: never both');
  const [owner, other] = taken[0] === 'reserved' ? [one, two] : [two, one];
  await other.release('a');
  assert.equal(await other.reserve('a'), 'handling', 'the release script leaves another’s reservation');
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(await other.reserve('a'), 'reserved', 'lapsed after handlingMs');
  await other.done('a');
  assert.equal(await owner.reserve('a'), 'done');
  assert.equal(await redisIds(call, { prefix }).reserve('a'), 'done', 'a cold start knows it');
  assert.ok(Number(await call(['PTTL', `${prefix}a`])) > 86_000_000, 'remembered for a day');

  const handled = [];
  const [a, b] = instances(() => redisIds(call, { prefix: `${prefix}h:` }), async (d, n) => {
    handled.push(n);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  const both = await Promise.all([a(request()), b(request())]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  assert.equal(handled.length, 1);
});
