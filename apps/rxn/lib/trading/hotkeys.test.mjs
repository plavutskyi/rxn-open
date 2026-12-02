/**
 * The terminal's keys at the best price (gap 4 of the desk's table, `RXN_SPEED`): a buy at the best bid and a
 * sell at the best ask — which keys they take, how a set kept before them reads, and what a press sends or why not.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { passivePrice } from '../../engine/smart-order.ts';
import { FORM_DEFAULT } from './form.ts';
import { ALL_HOTKEY_ACTIONS, BEST_TOP_STALE_MS, bestOrderOf, bindHotkey, hotkeyActionsFor, HOTKEY_ACTIONS, hotkeyOf, hotkeyOpens, hotkeysDefaultFor, HOTKEYS_DEFAULT, keyLabel, sanitizeHotkeys } from './hotkeys.ts';

const SPEED = hotkeyActionsFor(true);
const press = (code, over = {}) => ({ code, ctrl: false, alt: false, meta: false, shift: false, repeat: false, ...over });
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('without RXN_SPEED the keys are as they were: eight actions, none at the best price', () => {
  assert.deepEqual(HOTKEY_ACTIONS, ['chaseBuy', 'chaseSell', 'stopChase', 'flatten', 'flip', 'breakeven', 'reduceHalf', 'cancelMarket'], 'this test’s process names no flag');
  assert.equal(HOTKEYS_DEFAULT.bidBuy, undefined);
  assert.equal(hotkeyOf(HOTKEYS_DEFAULT, press('KeyQ')), null);
  assert.equal(hotkeyOf({ ...HOTKEYS_DEFAULT, bidBuy: 'KeyQ' }, press('KeyQ')), null, 'a key kept for it does nothing in a build without the flag');
});

test('with RXN_SPEED: Q buys at the best bid, W sells at the best ask — last in the terminal’s order, both open', () => {
  assert.deepEqual(SPEED, ALL_HOTKEY_ACTIONS);
  assert.deepEqual(SPEED.slice(-2), ['bidBuy', 'askSell'], 'after every older action: a key kept twice goes to the older one');
  const keys = hotkeysDefaultFor(SPEED);
  assert.equal(keys.bidBuy, 'KeyQ');
  assert.equal(keys.askSell, 'KeyW');
  assert.equal(new Set(Object.values(keys)).size, SPEED.length, 'one key an action');
  assert.equal(hotkeyOf(keys, press('KeyQ'), SPEED), 'bidBuy');
  assert.equal(hotkeyOf(keys, press('KeyW'), SPEED), 'askSell');
  assert.equal(hotkeyOf(keys, press('KeyQ', { shift: true }), SPEED), null, 'Shift is the desk’s');
  assert.equal(hotkeyOf(keys, press('KeyW', { ctrl: true }), SPEED), null, 'Ctrl W is the browser’s');
  assert.equal(hotkeyOf(keys, press('KeyQ', { repeat: true }), SPEED), null, 'a held key places one order, never a stream');
  assert.ok(hotkeyOpens('bidBuy') && hotkeyOpens('askSell'));
  assert.equal(keyLabel('KeyQ'), 'Q');
  assert.equal(keyLabel(null), '—');
});

test('a set kept before the keys at the best price: no key for them — a person whose keys trade never gets a new order key by itself', () => {
  const before = { chaseBuy: 'KeyB', chaseSell: 'KeyS', stopChase: 'KeyC', flatten: 'KeyF', flip: 'KeyR', breakeven: 'KeyE', reduceHalf: 'KeyH', cancelMarket: 'KeyX' };
  const read = sanitizeHotkeys(before, SPEED);
  assert.equal(read.bidBuy, null, 'not given Q');
  assert.equal(read.askSell, null, 'not given W');
  assert.equal(hotkeyOf(read, press('KeyQ'), SPEED), null);
  assert.equal(hotkeyOf(read, press('KeyW'), SPEED), null);
  /* The person gives them keys under «?» — or takes the defaults — and they stay. */
  const given = bindHotkey(bindHotkey(read, 'bidBuy', 'KeyQ'), 'askSell', 'KeyW');
  const reloaded = sanitizeHotkeys(JSON.parse(JSON.stringify(given)), SPEED);
  assert.equal(hotkeyOf(reloaded, press('KeyQ'), SPEED), 'bidBuy');
  assert.equal(hotkeyOf(reloaded, press('KeyW'), SPEED), 'askSell');
  assert.deepEqual(sanitizeHotkeys(JSON.parse(JSON.stringify(hotkeysDefaultFor(SPEED))), SPEED), hotkeysDefaultFor(SPEED), 'the defaults: Q and W');
  /* No keys kept at all — keys never turned on here: the defaults, Q and W among them. */
  assert.equal(sanitizeHotkeys(null, SPEED).bidBuy, 'KeyQ');
  /* A key taken or disallowed: none, kept so; freed later, it never becomes an order key by itself. */
  const qTaken = sanitizeHotkeys({ ...before, flatten: 'KeyQ', bidBuy: 'KeyQ' }, SPEED);
  assert.equal(qTaken.flatten, 'KeyQ', 'the person’s own key stays theirs');
  assert.equal(qTaken.bidBuy, null);
  const moved = sanitizeHotkeys(JSON.parse(JSON.stringify(bindHotkey(qTaken, 'flatten', 'KeyG'))), SPEED);
  assert.equal(hotkeyOf(moved, press('KeyQ'), SPEED), null);
  assert.equal(sanitizeHotkeys({ ...before, bidBuy: 'Space' }, SPEED).bidBuy, null, 'a key it may not take: none');
  /* An older action left without a key reads as none — as it always did. */
  const { flip: _gone, ...noFlip } = before;
  assert.equal(sanitizeHotkeys(noFlip, SPEED).flip, undefined);
});

test('a key at the best price taken away, or given to another action, stays so after a reload', () => {
  const keys = sanitizeHotkeys(null, SPEED);
  const cleared = bindHotkey(keys, 'bidBuy', null);
  assert.equal(cleared.bidBuy, null, 'kept as taken away');
  assert.equal(sanitizeHotkeys(JSON.parse(JSON.stringify(cleared)), SPEED).bidBuy, null, 'not given Q again');
  assert.equal(hotkeyOf(sanitizeHotkeys(cleared, SPEED), press('KeyQ'), SPEED), null);
  const moved = bindHotkey(keys, 'flatten', 'KeyW');
  assert.equal(moved.flatten, 'KeyW');
  assert.equal(moved.askSell, null, 'W left the sell at the ask');
  const back = sanitizeHotkeys(JSON.parse(JSON.stringify(moved)), SPEED);
  assert.equal(back.askSell, null);
  assert.equal(hotkeyOf(back, press('KeyW'), SPEED), 'flatten');
  /* An older action moved off its key reads as before: absent, no key. */
  const old = bindHotkey(keys, 'cancelMarket', null);
  assert.equal(Object.hasOwn(old, 'cancelMarket'), false);
  assert.equal(bindHotkey(keys, 'bidBuy', 'KeyJ').bidBuy, 'KeyJ');
});

test('a build without RXN_SPEED keeps what the set says of Q and W, for a build that offers them', () => {
  const EIGHT = hotkeyActionsFor(false);
  const kept = { ...hotkeysDefaultFor(EIGHT), bidBuy: null, askSell: 'KeyJ' };
  const off = sanitizeHotkeys(kept, EIGHT);
  assert.equal(off.bidBuy, null);
  assert.equal(off.askSell, 'KeyJ');
  assert.equal(hotkeyOf(off, press('KeyJ'), EIGHT), null, 'no key at the best price in this build');
  /* A change of another key there keeps them; the build with the flag reads them as the person left them. */
  const changed = bindHotkey(off, 'flatten', 'KeyG');
  const on = sanitizeHotkeys(JSON.parse(JSON.stringify(changed)), SPEED);
  assert.equal(on.bidBuy, null);
  assert.equal(on.askSell, 'KeyJ');
  assert.equal(sanitizeHotkeys({ ...kept, askSell: 'Tab' }, EIGHT).askSell, undefined, 'a key it may never take is not kept');
});

const MARKET = { coin: 'ETH', maxLeverage: 25, szDecimals: 4, isolatedOnly: false };
const TOP = { bid: 3999.9, ask: 4000.1, at: 1_000_000 };
const at = (over = {}) => ({ side: 'long', coin: 'ETH', form: { ...FORM_DEFAULT, amount: '50' }, market: MARKET, held: null, top: TOP, live: true, now: TOP.at + 200, ...over });

test('a press at the best price: one post-only limit of the ticket’s size, priced at the press by the engine’s Passive', () => {
  const buy = bestOrderOf(at());
  assert.equal(buy.ok, true);
  assert.deepEqual(buy.rest, { bid: 3999.9, ask: 4000.1 }, 'the top it was pressed on goes with it: the tools price it there');
  assert.equal(buy.request.type, 'limit');
  assert.equal(buy.request.tif, 'Alo', 'post-only: it rests or is cancelled, it never takes');
  assert.equal(buy.request.side, 'long');
  assert.equal(buy.request.price, 3999.9, 'it starts at the best bid');
  assert.deepEqual(buy.request.size, { margin: 50 });
  assert.equal(buy.request.tp, null);
  assert.equal(buy.request.sl, null);
  assert.equal(buy.request.algo, undefined, 'a manual post-only: RXN takes no fee on it');
  assert.equal(buy.request.leverage, 2, 'the ticket’s leverage — 2× until chosen');
  const sell = bestOrderOf(at({ side: 'short' }));
  assert.equal(sell.request.side, 'short');
  assert.equal(sell.request.price, 4000.1, 'it starts at the best ask');
  /* The tools set the price from the same top and the middle they read: never at or through it. */
  assert.equal(passivePrice('long', TOP.bid, TOP.ask, 4000, 4), 3999.9);
  assert.equal(passivePrice('short', TOP.bid, TOP.ask, 4000, 4), 4000.1);
});

test('a press at the best price carries the ticket’s coins, reduce-only and a held position’s terms; never TP or SL', () => {
  const coins = bestOrderOf(at({ form: { ...FORM_DEFAULT, unit: 'coins', amount: '0.25', tpsl: true, tp: '4200', sl: '3900' } }));
  assert.deepEqual(coins.request.size, { coins: 0.25 });
  assert.equal(coins.request.tp, null, 'the ticket’s TP and SL are not this order’s');
  assert.equal(coins.request.sl, null);
  const reduce = bestOrderOf(at({ side: 'short', form: { ...FORM_DEFAULT, amount: '50', reduceOnly: true } }));
  assert.equal(reduce.request.reduceOnly, true);
  const held = bestOrderOf(at({ held: { leverage: 10, margin: 'cross' } }));
  assert.equal(held.request.leverage, 10);
  assert.equal(held.request.margin, 'cross');
  const isolated = bestOrderOf(at({ market: { ...MARKET, isolatedOnly: true }, form: { ...FORM_DEFAULT, amount: '50', margin: 'cross' } }));
  assert.equal(isolated.request.margin, 'isolated', 'where Hyperliquid allows only isolated');
});

test('nothing goes without a top, from an old or crossed one, with the socket down, by risk or without an amount', () => {
  assert.deepEqual(bestOrderOf(at({ top: null })), { ok: false, why: 'NO_PRICE' });
  assert.deepEqual(bestOrderOf(at({ top: { ...TOP, bid: null } })), { ok: false, why: 'NO_PRICE' });
  assert.deepEqual(bestOrderOf(at({ top: { ...TOP, ask: TOP.bid } })), { ok: false, why: 'NO_PRICE' }, 'a crossed book is not a book');
  assert.deepEqual(bestOrderOf(at({ now: TOP.at + BEST_TOP_STALE_MS + 1 })), { ok: false, why: 'STALE' });
  assert.equal(bestOrderOf(at({ now: TOP.at + BEST_TOP_STALE_MS })).ok, true);
  assert.deepEqual(bestOrderOf(at({ live: false })), { ok: false, why: 'STALE' }, 'the socket is down: the top is as old as it is');
  assert.deepEqual(bestOrderOf(at({ form: { ...FORM_DEFAULT, unit: 'risk', amount: '20' } })), { ok: false, why: 'RISK' });
  assert.deepEqual(bestOrderOf(at({ form: { ...FORM_DEFAULT, amount: '' } })), { ok: false, why: 'NO_AMOUNT' });
});

test('the terminal sends a key at the best price through the order’s own path — place with the top it was pressed on', () => {
  const hotkeys = read('../../components/trading/Hotkeys.tsx');
  assert.match(hotkeys, /case 'bidBuy':\n\s+return bestFromKey\('long', PLAN_ASK\);/);
  assert.match(hotkeys, /case 'askSell':\n\s+return bestFromKey\('short', PLAN_ASK\);/);
  assert.match(hotkeys, /if \(!trading\.armed\) return trading\.tell\(say\('hotkeys\.needsOneClick'/, 'no key sends without one-click');
  const best = read('./best-keys.ts');
  assert.match(best, /const book = seen\.view\?\.book \?\? null;\n\s+if \(!ask\.lets\(verdict\.request, book\)\) return;\n\s+void trading\.place\(verdict\.request, \{ book, rest: verdict\.rest \}\)/);
  /* The words each refusal says are the terminal's, in every language. */
  for (const lang of ['en', 'uk', 'es', 'tr', 'ru', 'zh', 'ko', 'pt', 'vi', 'ja', 'id', 'fr']) {
    const words = read(`../../i18n/messages/${lang}/trade.ts`);
    for (const key of ['bidBuy', 'askSell']) assert.match(words, new RegExp(`\\n      ${key}: '[^']+',`), `${lang}: ${key}`);
    assert.match(words, /\n    bestRisk: '[^']+',/, `${lang}: bestRisk`);
  }
});
