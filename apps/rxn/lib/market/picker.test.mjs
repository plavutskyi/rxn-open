/**
 * The market picker: tabs, quick filters, any column in order (largest first, the other way, then
 * none), the market cap beside the price, the columns kept and fitted to the window's width — and the memes RXN names.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { clampSize, fitColumns, inTab, MEMES, nextPickerSort, opensSearch, PICKER_COLUMNS, PICKER_DEFAULTS, PICKER_SIZE, pickerRows, pickerTabs, readPicker, shownColumns } from './picker.ts';

const row = (coin, cls, over = {}) => ({ coin, symbol: coin.includes(':') ? coin.split(':')[1] : coin, dex: coin.includes(':') ? coin.split(':')[0] : '', cls, name: coin, named: false, group: null, szDecimals: 2, maxLeverage: 20, price: 1, change: 0, volume: 0, openInterest: 0, funding: 0, ...over });

const rows = [
  row('BTC', 'crypto', { price: 80_000, change: 4.27, volume: 5.6e9, openInterest: 3e9, funding: 0.00001 }),
  row('ETH', 'crypto', { price: 2420, change: 6.44, volume: 1.9e9, openInterest: 1.5e9, funding: 0.000013 }),
  row('HYPE', 'crypto', { price: 84, change: 0.34, volume: 9.7e8, openInterest: 1e9, funding: -0.00002 }),
  row('kPEPE', 'crypto', { price: 0.005, change: -3.1, volume: 6e7, openInterest: 4e7, funding: 0.00004, fresh: false }),
  row('xyz:SP500', 'indices', { price: 7688, change: 1.89, volume: 7.3e8, openInterest: 2e8, funding: null }),
  row('xyz:CL', 'commodities', { price: 87.7, change: -9.22, volume: 5.9e8, openInterest: 1e8, funding: 0.00001 }),
  row('xyz:SKHX', 'stocks', { price: 970, change: -9.16, volume: 5.2e8, openInterest: 9e7, funding: null, fresh: true, listed: { t: 2 } }),
  row('io:NEW', null, { price: 1, change: null, volume: 10, openInterest: 0, funding: null, fresh: true, listed: { t: 5 } }),
];
const q = (over = {}) => ({ tab: 'all', quick: null, query: '', sort: null, favourites: new Set(), notes: {}, capOf: (r) => (r.coin === 'HYPE' ? 25e9 : null), ...over });
const coins = (list) => list.map((r) => r.coin);

test('the tabs: favourites and All, Crypto then Memes, each class with a market, Other where the venue files none', () => {
  assert.deepEqual(pickerTabs(rows), ['favourites', 'all', 'crypto', 'memes', 'stocks', 'indices', 'commodities', 'other']);
  assert.deepEqual(coins(pickerRows(rows, q({ tab: 'memes' }))), ['kPEPE']);
  assert.deepEqual(coins(pickerRows(rows, q({ tab: 'favourites', favourites: new Set(['ETH', 'xyz:CL']) }))), ['ETH', 'xyz:CL']);
  assert.ok(inTab(rows[0], 'crypto', new Set()) && !inTab(rows[4], 'crypto', new Set()));
});

test('the busiest first until a head is pressed; a head orders by its column, again the other way, a third time not at all', () => {
  assert.deepEqual(coins(pickerRows(rows, q())).slice(0, 3), ['BTC', 'ETH', 'HYPE']);
  const byChange = nextPickerSort(null, 'change');
  assert.deepEqual(byChange, { key: 'change', dir: 'desc' });
  assert.deepEqual(coins(pickerRows(rows, q({ sort: byChange }))).slice(0, 2), ['ETH', 'BTC']);
  assert.equal(coins(pickerRows(rows, q({ sort: byChange }))).at(-1), 'io:NEW', 'no figure: last either way');
  assert.deepEqual(coins(pickerRows(rows, q({ sort: nextPickerSort(byChange, 'change') }))).slice(0, 2), ['xyz:CL', 'xyz:SKHX']);
  assert.deepEqual(coins(pickerRows(rows, q({ sort: { key: 'funding', dir: 'asc' } }))).slice(0, 1), ['HYPE']);
  assert.deepEqual(coins(pickerRows(rows, q({ sort: { key: 'cap', dir: 'desc' } }))).slice(0, 2), ['HYPE', 'BTC'], 'the cap where known, then the rest by volume');
  assert.deepEqual(nextPickerSort(null, 'symbol'), { key: 'symbol', dir: 'asc' });
  // The cycle, as the leading venues' tables turn: natural, reversed, off — and another column starts afresh.
  const cap1 = nextPickerSort(null, 'cap');
  const cap2 = nextPickerSort(cap1, 'cap');
  assert.deepEqual([cap1, cap2, nextPickerSort(cap2, 'cap')], [{ key: 'cap', dir: 'desc' }, { key: 'cap', dir: 'asc' }, null]);
  assert.deepEqual(nextPickerSort(cap2, 'price'), { key: 'price', dir: 'desc' });
  const name2 = nextPickerSort(nextPickerSort(null, 'symbol'), 'symbol');
  assert.deepEqual([name2, nextPickerSort(name2, 'symbol')], [{ key: 'symbol', dir: 'desc' }, null]);
});

test('a market without a cap stays at the bottom whichever way the cap is ordered', () => {
  const caps = { BTC: 1.5e12, ETH: 2.7e11, HYPE: 2.3e10, 'xyz:SKHX': 6e11 };
  const capOf = (r) => caps[r.coin] ?? null;
  const down = coins(pickerRows(rows, q({ capOf, sort: { key: 'cap', dir: 'desc' } })));
  const up = coins(pickerRows(rows, q({ capOf, sort: { key: 'cap', dir: 'asc' } })));
  assert.deepEqual(down.slice(0, 4), ['BTC', 'xyz:SKHX', 'ETH', 'HYPE']);
  assert.deepEqual(up.slice(0, 4), ['HYPE', 'ETH', 'xyz:SKHX', 'BTC']);
  assert.deepEqual(down.slice(4), up.slice(4), 'the rest, by volume, in the same place both ways');
  assert.deepEqual(down.slice(4), ['xyz:SP500', 'xyz:CL', 'kPEPE', 'io:NEW']);
});

test('the market cap stands right after the price and the day’s move; the window shows the columns that fit', () => {
  assert.deepEqual(PICKER_COLUMNS, ['cap', 'volume', 'openInterest', 'funding']);
  assert.deepEqual(fitColumns(PICKER_COLUMNS, PICKER_SIZE.width), [...PICKER_COLUMNS], 'the window as it opens holds them all');
  assert.deepEqual(fitColumns(PICKER_COLUMNS, 560), ['cap', 'volume']);
  assert.deepEqual(fitColumns(PICKER_COLUMNS, PICKER_SIZE.minWidth), [], 'the narrowest: the name, the price and the day');
  assert.deepEqual(fitColumns(['volume', 'funding'], 560), ['volume', 'funding'], 'a column put away leaves its room');
  assert.deepEqual(clampSize({ width: 100, height: 100 }, { width: 1400, height: 900 }), { width: PICKER_SIZE.minWidth, height: PICKER_SIZE.minHeight });
  assert.deepEqual(clampSize({ width: 5000, height: 5000 }, { width: 1400, height: 900 }), { width: PICKER_SIZE.maxWidth, height: 900 });
  assert.deepEqual(clampSize({ width: 900, height: 700 }, { width: 800, height: 600 }), { width: 800, height: 600 }, 'never past the screen');
});

test('quick filters: gainers by the rise, losers by the fall, New by the listing', () => {
  assert.deepEqual(coins(pickerRows(rows, q({ quick: 'gainers' }))), ['ETH', 'BTC', 'xyz:SP500', 'HYPE']);
  assert.deepEqual(coins(pickerRows(rows, q({ quick: 'losers' }))), ['xyz:CL', 'xyz:SKHX', 'kPEPE']);
  assert.deepEqual(coins(pickerRows(rows, q({ quick: 'new' }))), ['io:NEW', 'xyz:SKHX']);
  assert.deepEqual(coins(pickerRows(rows, q({ quick: 'losers', tab: 'stocks' }))), ['xyz:SKHX']);
});

test('a search keeps its own order of matches until a head is pressed', () => {
  assert.deepEqual(coins(pickerRows(rows, q({ query: 'e' }))).slice(0, 1), ['ETH']);
  assert.deepEqual(coins(pickerRows(rows, q({ query: 'sp' }))), ['xyz:SP500']);
});

test('what the device kept: field by field, the defaults for the rest', () => {
  assert.deepEqual(readPicker(null), PICKER_DEFAULTS);
  assert.deepEqual(readPicker('{'), PICKER_DEFAULTS);
  assert.deepEqual(shownColumns(PICKER_DEFAULTS), [...PICKER_COLUMNS], 'every column shows until put away, the cap first');
  const kept = readPicker(JSON.stringify({ tab: 'memes', sort: { key: 'cap', dir: 'asc' }, hidden: ['funding', 'x'], size: { width: 900, height: 500 } }));
  assert.deepEqual(kept, { tab: 'memes', sort: { key: 'cap', dir: 'asc' }, hidden: ['funding'], size: { width: 900, height: 500 } });
  assert.deepEqual(shownColumns(kept), ['cap', 'volume', 'openInterest']);
  assert.deepEqual(readPicker(JSON.stringify({ tab: 'mars', sort: { key: 'hack', dir: 'up' }, size: { width: 'wide' } })), { ...PICKER_DEFAULTS });
  assert.deepEqual(readPicker(JSON.stringify({ size: { width: 50, height: 99999 } })).size, { width: PICKER_SIZE.minWidth, height: 4000 }, 'a size within bounds');
});

test('a device that kept v1 keeps its tab, order and columns — and now sees the market cap', () => {
  const v1 = JSON.stringify({ tab: 'stocks', sort: { key: 'change', dir: 'desc' }, columns: ['volume', 'funding'] });
  const kept = readPicker(null, v1);
  assert.deepEqual(kept, { tab: 'stocks', sort: { key: 'change', dir: 'desc' }, hidden: ['openInterest'], size: null });
  assert.deepEqual(shownColumns(kept), ['cap', 'volume', 'funding']);
  assert.deepEqual(readPicker(JSON.stringify({ tab: 'all' }), v1).tab, 'all', 'v2, once written, is what counts');
});

test('every meme RXN names is a perp the venue listed on 5.11.2026', () => {
  const perps = JSON.parse(readFileSync(new URL('./fixtures/perps-2026-11-05.json', import.meta.url), 'utf8'));
  for (const coin of MEMES) assert.ok(perps.includes(coin), coin);
});

test('the search opens by Ctrl+K or ⌘K in any layout and by «/» outside a field — never over a dialog open', () => {
  const press = (over) => ({ key: 'k', code: 'KeyK', ctrl: false, meta: false, alt: false, shift: false, repeat: false, typing: false, overDialog: false, ...over });
  assert.equal(opensSearch(press({ ctrl: true })), true);
  assert.equal(opensSearch(press({ meta: true })), true, '⌘K on a Mac');
  assert.equal(opensSearch(press({ ctrl: true, key: 'л' })), true, 'a Cyrillic layout writes «л» on the K key');
  assert.equal(opensSearch(press({ ctrl: true, key: 'к', code: 'KeyR' })), false, 'another key, whatever its letter');
  assert.equal(opensSearch(press({ ctrl: true, typing: true })), true, 'Ctrl+K from a field too');
  assert.equal(opensSearch(press({ key: '/', code: 'Slash' })), true);
  assert.equal(opensSearch(press({ key: '/', code: 'Slash', typing: true })), false, '«/» types in a field');
  assert.equal(opensSearch(press({ ctrl: true, overDialog: true })), false, "the order's Confirm or Keys open: nothing opens under it");
  assert.equal(opensSearch(press({ key: '/', code: 'Slash', overDialog: true })), false);
  assert.equal(opensSearch(press({ ctrl: true, shift: true })), false);
  assert.equal(opensSearch(press({ ctrl: true, repeat: true })), false);
  assert.equal(opensSearch(press({ key: 'k' })), false, "a plain k is a trader's key");
});
