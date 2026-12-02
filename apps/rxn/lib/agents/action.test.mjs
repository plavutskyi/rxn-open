import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ACTION_WORDS, actionHref, actionOf, idleOf } from './action.ts';
import { LIVE_LOCALES } from '../../i18n/config.ts';
import { DICTIONARIES } from '../../i18n/messages/index.ts';

/** Every agent's card has its one action — the same one as the top of its page — and idle agents wait folded. */

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = (path) => readFileSync(`${ROOT}${path}`, 'utf8');

test("an agent's one action: Run only while a run can start, else its replay, else Demo; a withdrawn one shows its passport", () => {
  assert.deepEqual(actionOf({ runnable: true, trades: true, canRun: true, replay: true }), { kind: 'run', hash: '#run' });
  assert.deepEqual(actionOf({ runnable: true, trades: true, canRun: false, replay: true }), { kind: 'watch', hash: '#demo' });
  assert.deepEqual(actionOf({ runnable: true, trades: false, canRun: false, replay: false }), { kind: 'use', hash: '#run' });
  assert.deepEqual(actionOf({ runnable: true, trades: true, canRun: false, replay: false }), { kind: 'demo', hash: null });
  assert.deepEqual(actionOf({ runnable: false, trades: true, canRun: true, replay: false }), { kind: 'passport', hash: '#passport' });
  assert.deepEqual(actionOf({ runnable: false, trades: true, canRun: true, replay: true }), { kind: 'watch', hash: '#demo' }, 'one that withdrew itself still shows its replay');
  // Every state leads somewhere.
  for (const runnable of [true, false]) for (const trades of [true, false]) for (const canRun of [true, false]) for (const replay of [true, false]) assert.ok(actionOf({ runnable, trades, canRun, replay }).kind in ACTION_WORDS);
});

test('where it leads from the shelf, and the words on it in every language', () => {
  assert.equal(actionHref({ kind: 'run', hash: '#run' }, '/agents/trend-rider'), '/agents/trend-rider#run');
  assert.equal(actionHref({ kind: 'watch', hash: '#demo' }, '/agents/trend-rider'), '/agents/trend-rider#demo');
  assert.equal(actionHref({ kind: 'demo', hash: null }, '/agents/trend-rider'), '/trade?practice=1');
  for (const locale of LIVE_LOCALES) {
    for (const key of Object.values(ACTION_WORDS)) {
      const [group, word] = key.split('.');
      assert.ok(DICTIONARIES[locale].agents[group][word].length > 0, `${locale}: ${key}`);
    }
    assert.equal('idleMore' in DICTIONARIES[locale].agents.market, false, `${locale}: no line counts the agents that have not traded`);
    assert.ok(DICTIONARIES[locale].agents.market.how.length > 0, `${locale}: the phone's fold over the three terms`);
  }
});

test('idle: no number from real fills, and no order in its replay — or, with no replay, an agent that trades', () => {
  assert.equal(idleOf({ trades: true, number: false, replay: { lastOrderAt: null } }), true, 'a replay with no order yet');
  assert.equal(idleOf({ trades: false, number: false, replay: { lastOrderAt: null } }), true, 'the league replays agents whatever their mode');
  assert.equal(idleOf({ trades: true, number: false, replay: { lastOrderAt: 1_700_000_000_000 } }), false, 'its replay has traded');
  assert.equal(idleOf({ trades: true, number: false, replay: null }), true, 'no replay, and no record yet');
  assert.equal(idleOf({ trades: false, number: false, replay: null }), false, 'one that only reads the market has no trade to wait for');
  assert.equal(idleOf({ trades: true, number: true, replay: { lastOrderAt: null } }), false, 'a record from real fills');
});

test("the card and the agent's page draw the action from the one rule", () => {
  const card = read('components/agents/AgentCard.tsx');
  assert.match(card, /const action = actionOf\(\{ runnable: standing === 'open', trades: mode === 'trade', canRun, replay: replay !== null \}\);/);
  assert.match(card, /href=\{localePath\(locale, actionHref\(action, `\/agents\/\$\{listing\.id\}`\)\)\}/);
  assert.match(card, /\{t\(ACTION_WORDS\[action\.kind\]\)\}/);
  const page = read('components/agents/AgentPage.tsx');
  assert.match(page, /const action = actionOf\(\{ runnable, trades: mode === 'trade', canRun: runs0, replay: replay !== null \}\);/);
  assert.match(page, /\{t\(ACTION_WORDS\[action\.kind\]\)\}/);
  // The shelf holds only agents with a trade to show — the withdrawn ones too — and one example card when none has.
  const shelf = read('components/agents/Agents.tsx');
  assert.match(shelf, /const shown = cards\.filter\(traded\);/);
  assert.match(shelf, /const gone = withdrawn\.filter\(traded\);/);
  assert.match(shelf, /shown\.length \? shown\.map\([\s\S]*: <ExampleCard /);
  // The button stands over the card's own link, which covers the whole card.
  assert.match(read('components/agents/agents.module.css'), /\.cardGo \{[^}]*position: relative;[^}]*z-index: 1;/);
});
