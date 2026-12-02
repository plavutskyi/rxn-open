/**
 * The newcomer's funnel in the browser: the mark a browser keeps, the words it says — each step once, the
 * cohort from what the browser held before, a return once a day — and nothing in the mark that names a person.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { earlierOf, FIRST_FIELDS, FIRSTS, isFirstField, onDeposit, onPath, onStep, onView, parseFirst } from './first.ts';

const D1 = '2026-11-14';
const D2 = '2026-11-15';

test('a new browser: its first view says the visit; the terminal once; nothing more on the same day', () => {
  const a = onView(null, D1, false, false);
  assert.deepEqual(a.fields, ['n:visit']);
  assert.deepEqual(a.mark, { c: 'n', l: D1, s: ['visit'] });
  const b = onView(a.mark, D1, true, false);
  assert.deepEqual(b.fields, ['n:terminal']);
  assert.deepEqual(onView(b.mark, D1, true, false).fields, [], 'the same day, the same page: nothing new');
  const first = onView(null, D1, true, false);
  assert.deepEqual(first.fields, ['n:visit', 'n:terminal'], 'a first view of the terminal says both');
});

test('a return on another day says so once that day; the steps already said stay said', () => {
  const a = onView(null, D1, true, false).mark;
  const next = onView(a, D2, true, false);
  assert.deepEqual(next.fields, ['back']);
  assert.equal(next.mark.l, D2);
  assert.deepEqual(onView(next.mark, D2, false, false).fields, []);
});

test('a browser that held the site\'s data before is counted apart, as one that came back', () => {
  const a = onView(null, D1, false, true);
  assert.deepEqual(a.fields, ['r:visit', 'back']);
  assert.equal(a.mark.c, 'r');
  assert.deepEqual(onStep(a.mark, 'wallet').fields, ['r:wallet']);
});

test('the terminal\'s steps: each once, in its cohort, and none without a counted visit', () => {
  let mark = onView(null, D1, true, false).mark;
  const said = [];
  for (const step of ['wallet', 'ready', 'wallet', 'funded', 'order', 'trade', 'order']) {
    const next = onStep(mark, step);
    if (!next) continue;
    said.push(...next.fields);
    mark = next.mark;
  }
  assert.deepEqual(said, ['n:wallet', 'n:ready', 'n:funded', 'n:order', 'n:trade']);
  assert.deepEqual(mark.s, FIRSTS, 'kept in the funnel\'s order');
  assert.equal(onStep(null, 'wallet'), null, 'no mark — the visit was not counted — no step');
});

test('the mark holds only a cohort, a day and steps of the list — anything else is no mark', () => {
  const kept = JSON.stringify(onView(null, D1, true, false).mark);
  assert.deepEqual(Object.keys(JSON.parse(kept)).sort(), ['c', 'l', 's']);
  assert.deepEqual(parseFirst(kept), { c: 'n', l: D1, s: ['visit', 'terminal'] });
  assert.deepEqual(parseFirst(JSON.stringify({ c: 'n', l: D1, s: ['trade', 'visit', '0xabc'] })).s, ['visit', 'trade']);
  for (const bad of [null, '', '{', '[]', JSON.stringify({ c: 'x', l: D1, s: [] }), JSON.stringify({ c: 'n', l: 'today', s: [] }), JSON.stringify({ c: 'n', l: D1 })]) assert.equal(parseFirst(bad), null, String(bad));
});

test('what makes a browser one that was here before: the site\'s own data, not what a link just brought', () => {
  assert.equal(earlierOf([], false), false);
  assert.equal(earlierOf(['rxn.ref.v1', 'rxn.partner.v1', 'rxn.first.v1', 'wc@2:core:0.3//keychain'], false), false);
  assert.equal(earlierOf(['rxn.settings.v1'], false), true);
  assert.equal(earlierOf(['rxn:playbook:v1'], false), true);
  assert.equal(earlierOf([], true), true, 'the trader\'s mark');
});

test('the words a page may say: two cohorts of seven steps, eight of the path in Demo and two of the deposit card, and a return — a closed list', () => {
  assert.equal(FIRST_FIELDS.length, 35);
  assert.ok(isFirstField('n:trade') && isFirstField('r:visit') && isFirstField('back'));
  assert.ok(isFirstField('n:path-seen') && isFirstField('r:path-bot') && isFirstField('n:path-finished') && isFirstField('n:path-closed'));
  assert.ok(isFirstField('n:dep-card') && isFirstField('n:dep-tap') && isFirstField('r:dep-tap'));
  for (const bad of ['n:', 'trade', 'n:position', 'x:visit', 'N:visit', 'path-seen', 'n:path-', 'n:path-wallet', 'n:dep-', 'n:dep-wallet', 'dep-tap', 7, null]) assert.equal(isFirstField(bad), false, String(bad));
});

test('the deposit card: seen and pressed, each once a browser, only with a counted visit', () => {
  assert.equal(onDeposit(null, 'card'), null, 'no mark: nothing of the card is said');
  const mark = onView(null, D1, true, false).mark;
  const a = onDeposit(mark, 'card');
  assert.deepEqual(a.fields, ['n:dep-card']);
  assert.equal(onDeposit(a.mark, 'card'), null, 'said once');
  const b = onDeposit(a.mark, 'tap');
  assert.deepEqual(b.fields, ['n:dep-tap']);
  assert.deepEqual(b.mark.d, ['card', 'tap']);
  assert.deepEqual(b.mark.s, mark.s, "the funnel's steps untouched");
  assert.deepEqual(onDeposit(onView(null, D1, true, true).mark, 'tap').fields, ['r:dep-tap'], "in the browser's cohort");
  assert.deepEqual(parseFirst(JSON.stringify(b.mark)), b.mark, 'kept and read back whole');
  assert.equal(parseFirst(JSON.stringify({ ...mark, d: ['wallet', 7] })).d, undefined, 'a word the card has not is dropped');
});

test('the path in Demo: each word once a browser, in the path\'s order, only with a counted visit', () => {
  assert.equal(onPath(null, ['seen']), null, 'no mark: the visit was not counted, so nothing of the path is');
  const mark = onView(null, D1, true, false).mark;
  const a = onPath(mark, ['seen']);
  assert.deepEqual(a.fields, ['n:path-seen']);
  assert.deepEqual(a.mark.p, ['seen']);
  assert.equal(onPath(a.mark, ['seen']), null, 'said once');
  const b = onPath(a.mark, ['stop', 'seen', 'trade']);
  assert.deepEqual(b.fields, ['n:path-trade', 'n:path-stop'], 'new words only, in order');
  assert.deepEqual(b.mark.p, ['seen', 'trade', 'stop']);
  assert.deepEqual(b.mark.s, mark.s, 'the funnel\'s steps untouched');
  const r = onPath(onView(null, D1, true, true).mark, ['seen']);
  assert.deepEqual(r.fields, ['r:path-seen'], 'counted in the browser\'s cohort');
  assert.deepEqual(parseFirst(JSON.stringify(b.mark)), b.mark, 'kept and read back whole');
  assert.equal(parseFirst(JSON.stringify({ ...mark, p: ['wallet', 7] })).p, undefined, 'a word the path has not is dropped');
});
