/**
 * The person's Guard on this device: on by default — off with one tap per market,
 * the choice kept by account; and the keeper's pace after a refusal.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { GUARD } from './tools/guard.ts';
import { GUARD_RETRY_MS, GUARD_SETTLE_MS, GUARD_STORE, GuardPace, guardChoices, guardWanted, rememberGuard } from './guards.ts';

function memory() {
  const data = new Map();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
}

test('on by default: a market never chosen is guarded — the one place that says so is GUARD.defaultOn', () => {
  assert.equal(GUARD.defaultOn, true);
  assert.equal(guardWanted({}, 'ETH'), true);
  assert.equal(guardWanted({}, 'xyz:NVDA'), true);
  assert.equal(guardWanted({}, 'ETH', false), false, 'the default comes from one argument, and only from there');
});

test('off with one tap is remembered per market and per account; a broken store keeps nothing and breaks nothing', () => {
  const store = memory();
  const A = '0x4B118F6E1D1B19437D8F07074684A3CB2B2B0EA7';
  assert.deepEqual(rememberGuard(A, 'ETH', false, store), { ETH: false });
  assert.equal(guardWanted(guardChoices(A, store), 'ETH'), false);
  assert.equal(guardWanted(guardChoices(A, store), 'BTC'), true, 'another market keeps the default');
  assert.equal(guardWanted(guardChoices('0x0000000000000000000000000000000000000001', store), 'ETH'), true, 'another account keeps the default');
  rememberGuard(A.toLowerCase(), 'ETH', true, store);
  assert.deepEqual(guardChoices(A, store), { ETH: true });
  store.data.set(GUARD_STORE, '{"0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7":{"ETH":"yes","BTC":false}}');
  assert.deepEqual(guardChoices(A, store), { BTC: false }, 'only true and false are kept');
  store.data.set(GUARD_STORE, 'not json');
  assert.deepEqual(guardChoices(A, store), {});
  assert.deepEqual(guardChoices(A, null), {});
});

test('a browser that keeps nothing still keeps «off» for this visit — over what it keeps, never undone by the next read', () => {
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
  const B = '0x00000000000000000000000000000000000000b2';
  assert.deepEqual(rememberGuard(B, 'ETH', false, full), { ETH: false });
  assert.equal(guardWanted(guardChoices(B, full), 'ETH'), false);
  assert.equal(guardWanted(guardChoices(B, null), 'ETH'), false, 'no storage at all: the same');
  /* Once the browser keeps it, the stored choice is the one: this visit's goes. */
  const store = memory();
  rememberGuard(B, 'ETH', true, store);
  assert.deepEqual(guardChoices(B, store), { ETH: true });
});

test('a market the keeper had nothing to do for rests half a minute — a rest, not a refusal', () => {
  const pace = new GuardPace();
  pace.rest('ETH', 0);
  assert.equal(pace.due('ETH', GUARD_SETTLE_MS - 1), false);
  assert.equal(pace.due('ETH', GUARD_SETTLE_MS), true);
  pace.failed('ETH', GUARD_SETTLE_MS);
  assert.equal(pace.due('ETH', GUARD_SETTLE_MS + GUARD_RETRY_MS[0] - 1), false, 'the first refusal after a rest waits 30 s, not longer');
  assert.equal(pace.due('ETH', GUARD_SETTLE_MS + GUARD_RETRY_MS[0]), true);
});

test('the keeper waits after a refusal — 30 s, a minute, five — and tries at once after a success', () => {
  const pace = new GuardPace();
  assert.equal(pace.due('ETH', 0), true);
  pace.failed('ETH', 0);
  assert.equal(pace.due('ETH', GUARD_RETRY_MS[0] - 1), false);
  assert.equal(pace.due('ETH', GUARD_RETRY_MS[0]), true);
  assert.equal(pace.due('BTC', 1), true, 'one market waiting never holds another');
  pace.failed('ETH', 0);
  pace.failed('ETH', 0);
  pace.failed('ETH', 0);
  assert.equal(pace.due('ETH', GUARD_RETRY_MS[2] - 1), false, 'five minutes at most');
  assert.equal(pace.due('ETH', GUARD_RETRY_MS[2]), true);
  pace.went('ETH');
  assert.equal(pace.due('ETH', 1), true);
});
