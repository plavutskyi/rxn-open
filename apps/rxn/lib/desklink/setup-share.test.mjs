import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeSetupUrl, parseSetupSearch } from './setup-share.ts';

test('encodeSetupUrl & parseSetupSearch round-trip coin, tag, levels and color cleanly', () => {
  const href = encodeSetupUrl({
    origin: 'https://rxn.gg',
    path: '/uk/desk',
    coin: 'SOL',
    tag: 'breakout',
    levels: [184.5, 186.25, -5, Number.NaN, 190],
    color: '#14F195',
  });
  assert.equal(href, 'https://rxn.gg/uk/desk?market=SOL&tag=breakout&levels=184.5%2C186.25%2C190&color=14f195');
  const parsed = parseSetupSearch(new URL(href).search);
  assert.deepEqual(parsed, {
    coin: 'SOL',
    tag: 'breakout',
    levels: [184.5, 186.25, 190],
    color: '#14f195',
  });
});

test('parseSetupSearch returns null for plain ?market= links without tag or levels and caps levels at 8', () => {
  assert.equal(parseSetupSearch('?market=BTC'), null);
  assert.equal(parseSetupSearch(''), null);
  const many = parseSetupSearch('?market=BTC&levels=1,2,3,4,5,6,7,8,9,10');
  assert.equal(many?.levels.length, 8);
  assert.equal(many?.tag, null);
});
