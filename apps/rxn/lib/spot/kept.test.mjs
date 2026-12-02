import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { DAY_FOR_MS, keepList, KEPT_FOR_MS, KEPT_KEY, keptMarketOf, keptOf, keptText, PRICE_FOR_MS, readKept } from './kept.ts';

const NOW = 1_800_000_000_000;
const btc = { coin: '@142', asset: 10142, name: 'BTC', base: 'UBTC', quote: 'USDC', fullName: 'Unit Bitcoin', perp: 'BTC', unit: true, szDecimals: 5, stable: false, pxSz: 3, mid: 60_000.5, prevDay: 59_000, change: 1.7, volume24h: 37_200_000 };
const purr = { coin: 'PURR/USDC', asset: 10000, name: 'PURR', base: 'PURR', quote: 'USDC', fullName: null, perp: null, unit: false, szDecimals: 0, stable: false, pxSz: -2, mid: 0.07128, prevDay: 0.067, change: 6.2, volume24h: 2_190_000 };
const store = (text = null) => {
  const kept = new Map(text === null ? [] : [[KEPT_KEY, text]]);
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value), kept };
};

test('the list the device kept opens the next page: the same pairs, in the same order', () => {
  const s = store();
  keepList([btc, purr], NOW, s);
  const kept = readKept(NOW + 5_000, s);
  assert.deepEqual(kept, { at: NOW, list: [btc, purr] });
  assert.deepEqual(keptMarketOf(kept, '@142'), { coin: '@142', szDecimals: 3, symbol: 'UBTC/USDC', price: 60_000.5 }, 'the pair as the book and the chart are asked for it');
  assert.equal(keptMarketOf(kept, '@999'), null);
  assert.equal(keptMarketOf(null, '@142'), null);
});

test('what moves is said only while it is young: a price a few seconds, the day two minutes', () => {
  const text = keptText([btc, purr], NOW);
  const young = keptOf(text, NOW + PRICE_FOR_MS).list[0];
  assert.equal(young.mid, 60_000.5);
  const minute = keptOf(text, NOW + PRICE_FOR_MS + 1).list[0];
  assert.equal(minute.mid, null, 'an old price is never shown as the price');
  assert.equal(minute.volume24h, 37_200_000);
  assert.equal(minute.change, btc.change);
  const hour = keptOf(text, NOW + DAY_FOR_MS + 1).list[0];
  assert.deepEqual([hour.mid, hour.prevDay, hour.change, hour.volume24h], [null, null, null, null]);
  assert.deepEqual([hour.coin, hour.asset, hour.name, hour.base, hour.szDecimals, hour.pxSz, hour.perp, hour.unit], ['@142', 10142, 'BTC', 'UBTC', 5, 3, 'BTC', true], 'what does not move stands');
  assert.equal(keptMarketOf(keptOf(text, NOW + DAY_FOR_MS + 1), '@142').price, null);
});

test('a list too old, from a clock ahead, or not a list is no list: the page reads as it did', () => {
  const text = keptText([btc], NOW);
  assert.equal(keptOf(text, NOW + KEPT_FOR_MS + 1), null, 'a day old');
  assert.ok(keptOf(text, NOW + KEPT_FOR_MS), 'a day to the millisecond still opens');
  assert.equal(keptOf(text, NOW - 5 * 60_000), null, 'written by a clock ahead of this one');
  for (const raw of [null, undefined, '', 'null', '{', '[]', '{"at":1}', JSON.stringify({ at: NOW, list: [] }), JSON.stringify({ at: 'now', list: [btc] })]) assert.equal(keptOf(raw, NOW), null, String(raw));
});

test('a list is taken whole or not at all: one row that is not a pair refuses it', () => {
  const bad = (change) => keptOf(JSON.stringify({ at: NOW, list: [btc, { ...purr, ...change }] }), NOW);
  assert.ok(bad({}));
  assert.equal(bad({ coin: '' }), null);
  assert.equal(bad({ asset: 142 }), null, 'an order id that is not a spot pair’s');
  assert.equal(bad({ asset: '10000' }), null);
  assert.equal(bad({ szDecimals: 2.5 }), null);
  assert.equal(bad({ pxSz: undefined }), null);
  assert.equal(bad({ unit: 'yes' }), null);
  assert.equal(bad({ perp: 7 }), null);
  assert.equal(bad({ name: 'x'.repeat(41) }), null);
  assert.equal(bad({ coin: '@142' }), null, 'the same pair twice');
  assert.equal(bad({ mid: 'free' }).list[1].mid, null, 'a figure that is not one is blank, the pair stands');
  assert.equal(bad({ mid: -1 }).list[1].mid, null);
  assert.equal(keptOf(JSON.stringify({ at: NOW, list: [btc, null] }), NOW), null);
  assert.equal(keptOf(JSON.stringify({ at: NOW, list: Array.from({ length: 1001 }, (_, n) => ({ ...purr, coin: `@${n}` })) }), NOW), null, 'longer than any list of ours');
});

test('a device that keeps nothing, or throws, changes nothing', () => {
  assert.equal(readKept(NOW, null), null);
  keepList([btc], NOW, null);
  const refusing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
  assert.equal(readKept(NOW, refusing), null);
  keepList([btc], NOW, refusing);
  const s = store(keptText([btc], NOW));
  keepList([], NOW + 1_000, s);
  assert.deepEqual(readKept(NOW + 1_000, s).list.map((p) => p.coin), ['@142'], 'an empty list is never kept over a good one');
});

test('the page opens on the kept list, and both pages keep it for the next', () => {
  const feed = readFileSync(new URL('./feed.ts', import.meta.url), 'utf8');
  assert.match(feed, /keepList\(listOf\(read, pairs\)\)/, 'kept from the terminal too: the first switch to the spot page opens on it');
  assert.match(feed, /useSpot\.getState\(\)\.read \? null : keptMarketOf\(keptHere\(\), coin\)/, 'the venue’s own list, once here, is the only word');
  const hooks = readFileSync(new URL('../../components/spot/pro/hooks.ts', import.meta.url), 'utf8');
  assert.match(hooks, /const list = live \? own : kept;/);
  const page = readFileSync(new URL('../../components/spot/pro/SpotPro.tsx', import.meta.url), 'utf8');
  assert.match(page, /if \(!wanted && asked\.current && !live\) return;/, 'a pair the kept list does not hold waits for the venue’s list');
  assert.match(page, /if \(!pair \|\| wide === null\) return <Shell \/>;/, 'the frame stands until the market is known');
});
