import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { companionArea, followOf, isCompanion, kindHref, kindWordOf, otherKind, WINDOW_NAME, windowFeatures } from './kind.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Perpetuals · Spot: each tab leads to the same market on the other page, in the page’s language', () => {
  assert.equal(otherKind('perps'), 'spot');
  assert.equal(otherKind('spot'), 'perps');
  assert.equal(kindHref('spot', '', 'BTC'), '/spot/BTC');
  assert.equal(kindHref('spot', '/uk', 'HYPE'), '/uk/spot/HYPE');
  assert.equal(kindHref('perps', '', 'BTC'), '/trade?market=BTC');
  assert.equal(kindHref('perps', '/ja', 'xyz:TSLA'), '/ja/trade?market=xyz%3ATSLA');
  assert.equal(kindHref('spot', '/uk', null), '/uk/spot', 'a perp with no spot: the spot page as it opens by itself');
  assert.equal(kindHref('perps', '', null), '/trade', 'a pair with no perp: the terminal as it opens by itself');
  assert.equal(kindHref('spot', '', 'BTC"><script>'), '/spot', 'a name that is not a market names none');
});

test('a companion’s window is a whole page: found again by its name, never taken for a block’s own window', () => {
  const key = read('../trading/key.ts');
  const prefix = /BLOCK_WINDOW_PREFIX = '([^']+)'/.exec(key)?.[1];
  assert.ok(prefix, 'the prefix of a block’s window is still said in lib/trading/key.ts');
  for (const name of Object.values(WINDOW_NAME)) assert.equal(name.startsWith(prefix), false, `${name}: a companion signs as any page does`);
  assert.notEqual(WINDOW_NAME.perps, WINDOW_NAME.spot);
  assert.equal(isCompanion(WINDOW_NAME.spot, 'spot'), true);
  assert.equal(isCompanion(WINDOW_NAME.spot, 'perps'), false, 'a companion that went to the other page is nobody’s companion');
  assert.equal(isCompanion('', 'spot'), false);
  assert.equal(isCompanion(undefined, 'perps'), false);
});

test('the window opens on the second screen when there is one, else beside its opener at a terminal’s size', () => {
  const here = { left: 0, top: 0, width: 1920, height: 1040 };
  const right = { left: 1920, top: 0, width: 2560, height: 1400 };
  const far = { left: 4480, top: 0, width: 1920, height: 1040 };
  assert.deepEqual(companionArea(here, [far, right]), right, 'the nearest other screen, whole');
  assert.deepEqual(companionArea(here, [{ left: 1920, top: 0, width: 480, height: 320 }]), companionArea(here), 'a strip of a screen is not a place for a terminal');
  const own = companionArea(here);
  assert.deepEqual(own, { left: 480, top: 70, width: 1440, height: 900 });
  assert.ok(own.left + own.width <= here.left + here.width && own.top + own.height <= here.top + here.height, 'inside the screen');
  const laptop = companionArea({ left: 0, top: 0, width: 1366, height: 728 });
  assert.deepEqual(laptop, { left: 120, top: 40, width: 1246, height: 648 });
  const small = companionArea({ left: 0, top: 0, width: 900, height: 600 });
  assert.ok(small.width <= 900 && small.height <= 600, 'never larger than the screen it opens on');
  assert.equal(windowFeatures(right), 'popup=yes,left=1920,top=0,width=2560,height=1400');
});

test('only ours is heard on the channel', () => {
  assert.deepEqual(kindWordOf({ k: 'market', kind: 'perps', perp: 'BTC', from: 'perps-1' }), { k: 'market', kind: 'perps', perp: 'BTC', from: 'perps-1' });
  assert.deepEqual(kindWordOf({ k: 'market', kind: 'spot', perp: null, from: 'spot-1' }), { k: 'market', kind: 'spot', perp: null, from: 'spot-1' });
  assert.deepEqual(kindWordOf({ k: 'hello', kind: 'spot', from: 'spot-1', extra: 1 }), { k: 'hello', kind: 'spot', from: 'spot-1' });
  assert.equal(kindWordOf({ k: 'market', kind: 'perps', perp: 'BTC<', from: 'x' }), null, 'a market that is not a name');
  assert.equal(kindWordOf({ k: 'market', kind: 'desk', perp: 'BTC', from: 'x' }), null);
  assert.equal(kindWordOf({ k: 'market', kind: 'perps', perp: 'BTC' }), null, 'nobody said it');
  assert.equal(kindWordOf({ k: 'go', kind: 'perps', from: 'x' }), null);
  assert.equal(kindWordOf('market'), null);
  assert.equal(kindWordOf(null), null);
});

test('a companion follows the other page’s market; the window it came from never moves by itself', () => {
  const said = (perp, kind = 'perps', from = 'perps-1') => ({ k: 'market', kind, perp, from });
  const companion = { kind: 'spot', id: 'spot-1', companion: true, linked: true, perp: 'BTC' };
  assert.equal(followOf(companion, said('ETH')), 'ETH');
  assert.equal(followOf(companion, said('BTC')), null, 'already there');
  assert.equal(followOf(companion, said(null)), null, 'the other stands on a market with no twin here');
  assert.equal(followOf(companion, said('ETH', 'spot', 'spot-2')), null, 'another window of the same page is not followed');
  assert.equal(followOf(companion, said('ETH', 'perps', 'spot-1')), null, 'never its own echo');
  assert.equal(followOf({ ...companion, linked: false }, said('ETH')), null, 'the person picked a market here: their choice stands');
  assert.equal(followOf({ ...companion, companion: false }, said('ETH')), null, 'a window nobody opened as a companion follows nothing');
  assert.equal(followOf(companion, { k: 'hello', kind: 'perps', from: 'perps-1' }), null);
  assert.equal(followOf(companion, null), null);
  const main = { kind: 'perps', id: 'perps-1', companion: false, linked: true, perp: 'BTC' };
  assert.equal(followOf(main, said('ETH', 'spot', 'spot-1')), null, 'an order half written on the terminal never changes its market');
});

test('the same two tabs stand in both rows, and the terminal’s spot ticket is gone where the spot has its page', () => {
  const tabs = read('../../components/kind/KindTabs.tsx');
  assert.match(tabs, /menu\.items\.perps\.name/, 'named as the menu names them');
  assert.match(tabs, /menu\.items\.spot\.name/);
  assert.match(tabs, /aria-current="page"/, 'the page on screen is said to be the one');
  assert.match(tabs, /<a key=\{kind\} className=\{s\.tab\} href=\{href\}/, 'the other is a plain link: a middle click opens it in a tab');
  assert.match(read('../../components/desk/Header.tsx'), /<KindTabs here="perps"/);
  assert.match(read('../../components/spot/pro/SpotPro.tsx'), /here="spot"/);
  const blocks = read('../../components/blocks/Blocks.tsx');
  assert.match(blocks, /const spotHere = spotPage === false && SpotSwitchDoor !== null;/, 'Perp · Spot over the ticket only where no spot page is served');
});

test('on a phone the two stand as one whole row at the top of both pages — one switch, the same place', () => {
  const phone = read('../../components/phone/Phone.tsx');
  assert.match(phone, /\{kindRow && <div className=\{s\.kindRow\}>\{spotPage === true && <KindTabs here="perps" wide market=\{spot \? coin : null\} perp=\{coin\} onFollow=\{followPerp\} \/>\}<\/div>\}\n\s+<header className=\{s\.header\}>/, 'the terminal: over the market\'s row, its room kept while the page is asked for');
  assert.match(phone, /const kindRow = SPOT_PAGE && spotPage !== false;/, 'only where the spot has a page of its own');
  assert.match(phone, /\.\.\.\(spot && !kindRow \? \(\[\['spot', t\('phone\.spot'\)\]\] as const\) : \[\]\),/, 'and then no second Spot beside the book\'s tabs');
  const spot = read('../../components/spot/pro/SpotPro.tsx');
  assert.match(spot, /<div className=\{s\.phoneKind\}>\n\s+<KindTabs\n\s+here="spot"\n\s+wide\n/, 'the spot\'s page: the same row, first');
  assert.doesNotMatch(read('../../components/spot/pro/PairHead.tsx'), /<div className=\{s\.headPhoneTop\}>[^]*?\{leverage\}[^]*?<\/div>\n\s+<div className=\{s\.headPhonePrice\}>/, 'no second way back beside the pair\'s name');
  const css = read('../../components/kind/kind.module.css');
  assert.match(css, /\.wide \.tabs \{\n\s+flex: 1;\n\s+display: grid;\n\s+grid-template-columns: 1fr 1fr;\n\s+height: 40px;/, 'two equal halves, a thumb\'s size');
});
