import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choiceOf, favBarShown } from './favbar.ts';
import { useFavourites } from './favourites.ts';
import { useFavBar } from './favbar.ts';

test('not chosen yet, the strip stands only once a market is starred — never coins nobody picked', () => {
  assert.equal(favBarShown(null, 0), false);
  assert.equal(favBarShown(null, 1), true);
  assert.equal(favBarShown('on', 0), true, 'switched on by hand: it stands, with markets to start from');
  assert.equal(favBarShown('off', 5), false, 'switched off: it stays off whatever is starred');
});

test('the choice kept on the device: «1» on, «0» off, anything else none', () => {
  assert.equal(choiceOf('1'), 'on');
  assert.equal(choiceOf('0'), 'off');
  assert.equal(choiceOf(null), null);
  assert.equal(choiceOf('true'), null);
});

test('a star given moves the strip in while no choice was made', () => {
  useFavBar.getState().load();
  assert.equal(useFavBar.getState().on, false);
  useFavourites.setState({ coins: new Set(['ETH']) });
  assert.equal(useFavBar.getState().on, true);
  useFavourites.setState({ coins: new Set() });
  assert.equal(useFavBar.getState().on, false);
  useFavBar.getState().set(true);
  assert.equal(useFavBar.getState().on, true, 'switched on by hand: it stands with no star');
});
