import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { TODAY_FLAG, TODAY_PATH, todayOn } from './flag.ts';
import { mainOf, moreHolds, placeOf, rowsOf, tabsOf } from '../bar/nav.ts';
import { rowOf } from '../bar/groups.ts';
import { browserMessages, DICTIONARIES } from '../../i18n/messages/index.ts';
import { LIVE_LOCALES } from '../../i18n/config.ts';

const APP = resolve(import.meta.dirname, '../..');
const read = (rel) => readFileSync(resolve(APP, rel), 'utf8');

test('Today stands behind its own switch, off unless it says on', () => {
  assert.equal(TODAY_FLAG, 'RXN_TODAY');
  assert.equal(TODAY_PATH, '/today');
  assert.equal(todayOn({}), false);
  assert.equal(todayOn({ RXN_TODAY: 'on' }), true);
  assert.equal(todayOn({ RXN_TODAY: ' ON ' }), true);
  assert.equal(todayOn({ RXN_TODAY: 'yes' }), false);
  // The page answers the site's 404 while it is off, and is not indexed while it is behind its switch.
  const page = read('components/today/TodayPage.tsx');
  assert.match(page, /if \(!todayOn\(process\.env\)\) notFound\(\);/);
  assert.match(page, /robots: \{ index: false, follow: false \}/);
});

test('the bar links Today only where its page is served: after Trade on a desk, More’s first row on a phone', () => {
  assert.ok(!mainOf({ predictions: true }).some((l) => l.id === 'today'), 'no link while off');
  assert.deepEqual(mainOf({ predictions: true, today: true }).slice(0, 2).map((l) => l.id), ['trade', 'today']);
  assert.ok(!rowOf({ predictions: true, groups: true }).some((e) => e.kind === 'link' && e.link.id === 'today'));
  const row = rowOf({ predictions: true, groups: true, today: true });
  assert.equal(row[0].kind, 'group');
  assert.deepEqual(row[1], { kind: 'link', link: { id: 'today', href: '/today' } }, 'right after Trade, where the day starts');
  // The phone's foot keeps its four tabs: Today stands first among More's rows, and lights More.
  assert.deepEqual(tabsOf({ predictions: true, screener: true, today: true }).map((tab) => tab.id), ['markets', 'trade', 'screener', 'predictions']);
  assert.deepEqual(rowsOf({ predictions: true, today: true }).map((l) => l.id), ['today', 'learn', 'support']);
  assert.deepEqual(rowsOf({ predictions: true }).map((l) => l.id), ['learn', 'support']);
  assert.ok(moreHolds({ predictions: true, today: true }).includes('today'));
  assert.equal(placeOf('/today', '', { predictions: true, today: true }), 'today');
  assert.equal(placeOf('/today', '', { predictions: true }), null, 'an address the build does not serve stands under nothing');
});

test('Today’s words: every live language has them, and they ride to the browser only with the page', () => {
  const en = DICTIONARIES.en.today;
  for (const locale of LIVE_LOCALES) {
    const own = DICTIONARIES[locale]?.today;
    assert.ok(own && typeof own.title === 'string' && own.title.length > 0, `${locale}: today.title`);
    assert.equal(Object.keys(own.picks.why).join(), Object.keys(en.picks.why).join(), `${locale}: the same reasons`);
  }
  assert.deepEqual(browserMessages('en', false, false, true, false, false, false, false, false, false, false, false, false, false, false, false, false).today, {});
  assert.equal(browserMessages('en', false, false, true, false, false, false, false, false, false, false, false, false, false, false, false, true).today.title, 'Today');
});

test('no promise and no signal in Today’s English words', () => {
  const words = JSON.stringify(DICTIONARIES.en.today).toLowerCase();
  for (const banned of ['guarantee', 'profit', 'will rise', 'will fall', 'sure', 'x10', '100x', 'moon', 'idea is wrong', 'buy now', 'sell now']) assert.ok(!words.includes(banned), banned);
  // The list lives on this device: no word may say it follows the person to another one.
  assert.match(DICTIONARIES.en.today.list.pinned, /on this device/);
  assert.doesNotMatch(JSON.stringify(DICTIONARIES.en.today.list), /your phone/);
  assert.match(DICTIONARIES.en.today.picks.note, /Not a signal to buy or sell/);
  assert.match(DICTIONARIES.en.today.disclaimer, /no result is promised/);
  // Plain words: none of the screener's own jargon on the simple layer.
  for (const jargon of ['fvg', 'sweep', 'bos', 'smart money', 'hottest funding', '4-hour low', 'level’s edge']) assert.ok(!words.includes(jargon), jargon);
});

test('the day’s list is pinned in the terminal, on the desk and on a phone wherever Today is served', () => {
  for (const file of ['components/desk/DayPlanPill.tsx', 'components/workspace/DeskDayPlanPill.tsx', 'components/phone/PhoneDayPlanStrip.tsx']) {
    const src = read(file);
    assert.match(src, /!SCREENER && !TODAY/, `${file}: drawn with the screener or with Today`);
    assert.match(src, /TODAY \? TODAY_PATH : SCREENER_PATH/, `${file}: leads to Today where it is served`);
  }
  // The day's events and the candles of Today's charts are read from RXN's server with either page on.
  for (const route of ['app/api/movers/news/route.ts', 'app/api/movers/day/route.ts']) assert.match(read(route), /todayOn\(\)/, route);
});
