import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { SPOT_PAGE_SWITCH, SPOT_PATH, spotDoorOf, spotMarketOf, spotPageOn, spotPageSwitchOf } from './switch.ts';

test('RXN_SPOT_PAGE: the page is off unless a deployment names it, and only where the build has spot trading', () => {
  assert.equal(SPOT_PAGE_SWITCH, 'RXN_SPOT_PAGE');
  for (const word of ['1', 'true', 'yes', 'on', ' ON ', 'True']) assert.equal(spotPageSwitchOf(word), true, word);
  for (const word of [undefined, '', '0', 'false', 'no', 'off']) assert.equal(spotPageSwitchOf(word), false, String(word));
  for (const word of ['onn', 'spot', '2']) assert.equal(spotPageSwitchOf(word), null, word);
  assert.equal(spotPageOn({}, true), false, 'a deployment that names nothing: off');
  assert.equal(spotPageOn({ RXN_SPOT_PAGE: 'onn' }, true), false, 'a typo reads as off');
  assert.equal(spotPageOn({ RXN_SPOT_PAGE: 'on' }, false), false, 'no spot trading code: no ticket to put on the page');
  assert.equal(spotPageOn({ RXN_SPOT_PAGE: 'on' }, true), true);
});

test('the page names its market by a perp or a pair, in the path or the query', () => {
  assert.equal(spotMarketOf('HYPE', null), 'HYPE');
  assert.equal(spotMarketOf('hype', null), 'HYPE');
  assert.equal(spotMarketOf(null, 'BTC'), 'BTC');
  assert.equal(spotMarketOf('HYPE%2FUSDC', null), 'HYPE');
  assert.equal(spotMarketOf(null, 'UBTC-USDC'), 'UBTC');
  assert.equal(spotMarketOf('PURR', 'BTC'), 'PURR', 'the path before the query');
  assert.equal(spotMarketOf(null, null), null);
  assert.equal(spotMarketOf('%E0%A4%A', null), null, 'a broken escape is no market');
  assert.equal(spotMarketOf('<script>', null), null);
});

test('off on this deployment, an address of the page goes to the terminal on the same market — never a 404', () => {
  assert.equal(SPOT_PATH, '/spot');
  assert.equal(spotDoorOf('/trade', 'HYPE'), '/trade?market=HYPE');
  assert.equal(spotDoorOf('/uk/trade', null), '/uk/trade');
  const route = readFileSync(new URL('../../components/spot/SpotPage.tsx', import.meta.url), 'utf8');
  assert.match(route, /redirect\(spotDoorOf\(localePath\(locale, '\/trade'\), market\)\)/, 'the page redirects to the terminal when off');
  assert.doesNotMatch(route, /notFound\(/, 'and never answers 404');
  for (const page of ['spot/page.tsx', 'spot/[pair]/page.tsx']) assert.match(readFileSync(new URL(`../../app/(site)/${page}`, import.meta.url), 'utf8'), /spotRoute\('en'/, page);
});

test('RXN_SPOT_PRO: the page is drawn as the spot market only where a deployment names it and the page stands', async () => {
  const { SPOT_PRO_SWITCH } = await import('./switch.ts');
  const { spotProOf } = await import('../network.ts');
  assert.equal(SPOT_PRO_SWITCH, 'RXN_SPOT_PRO');
  for (const word of ['1', 'true', 'yes', 'on', ' ON ']) assert.equal(spotProOf(word, true), true, word);
  for (const word of [undefined, '', '0', 'off', 'onn']) assert.equal(spotProOf(word, true), false, `${word}: as it was`);
  assert.equal(spotProOf('on', false), false, 'no page: nothing to draw');
});

test('the terminal asks the page in the visitor’s language: a redirect to that language is the page answering', async () => {
  const { spotPageAnswered } = await import('./switch.ts');
  assert.equal(spotPageAnswered(true, 'https://rxn.gg/spot'), true);
  assert.equal(spotPageAnswered(true, 'https://rxn.gg/uk/spot'), true, 'a visitor who chose Ukrainian is sent here from /spot');
  assert.equal(spotPageAnswered(true, 'https://rxn.gg/ja/spot/BTC'), true);
  assert.equal(spotPageAnswered(true, '/spot'), true, 'an address without a host');
  assert.equal(spotPageAnswered(true, 'https://rxn.gg/trade'), false, 'the page is off: its address went to the terminal');
  assert.equal(spotPageAnswered(true, 'https://rxn.gg/uk/trade?market=BTC'), false);
  assert.equal(spotPageAnswered(true, 'https://rxn.gg/spotlight'), false, 'another page whose name only starts the same');
  assert.equal(spotPageAnswered(false, 'https://rxn.gg/spot'), false, 'an answer that is not good is no page');
  assert.equal(spotPageAnswered(true, ''), false);
  const ask = readFileSync(new URL('./page-open.ts', import.meta.url), 'utf8');
  assert.match(ask, /localePath\(locale, SPOT_PATH\)/, 'asked at the page in the visitor’s own language');
  assert.doesNotMatch(ask, /redirect:\s*'manual'/, 'a redirect is followed and judged by where it lands, never read as «off»');
  assert.match(ask, /asked\.delete\(path\)/, 'an ask that failed is asked again, and says nothing meanwhile');
});
