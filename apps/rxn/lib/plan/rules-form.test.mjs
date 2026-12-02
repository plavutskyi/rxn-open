import { test } from 'node:test';
import assert from 'node:assert/strict';

import { changedRules, count, defaultRisk, digits, formNotes, formOf, ownOfRules, PAUSE_HOURS, rulesAtGlance, rulesOfForm, STREAK_LOSSES, STREAK_PAUSE_HOURS } from './rules-form.ts';
import { OWN_RULES_DEFAULT } from './rules-kept.ts';
import { DAY_LIMIT_NONE } from '../../engine/day-limit.ts';
import { PLAN, RULES_DEFAULT } from '../../engine/plan.ts';

const EMPTY = formOf(OWN_RULES_DEFAULT, DAY_LIMIT_NONE);

test('an untouched form is the engine’s defaults: «plan only» off, the trend said, nothing else set', () => {
  assert.deepEqual(EMPTY, { budget: '', risk: '', planOnly: false, warnAgainstTrend: true, pause: null, dayLoss: '', dayVolume: '', dayLeverage: '', trades: '', streak: null, streakPause: 1, strict: false });
  assert.deepEqual(rulesOfForm(EMPTY), RULES_DEFAULT);
  assert.deepEqual(rulesAtGlance(rulesOfForm(EMPTY)), [], 'nothing to say of rules never set');
});

test('the fields as typed, read by the engine: dollars to the cent, a comma a point, empty or zero «not set»', () => {
  assert.equal(digits('1,5'), '1.5');
  assert.equal(digits('$2 0.5.0'), '20.50');
  const rules = rulesOfForm({ ...EMPTY, budget: '20', risk: '0', dayLoss: '7.555', dayLeverage: '5' });
  assert.equal(rules.weeklyBudgetUsd, 20);
  assert.equal(rules.riskPerTradeUsd, null, 'zero is not set: the default share of the budget');
  assert.deepEqual(rules.dayLimit, { lossUsd: 7.56, volumeUsd: null, leverage: 5 });
  assert.deepEqual(formOf(ownOfRules(rules), rules.dayLimit), { ...EMPTY, budget: '20', dayLoss: '7.56', dayLeverage: '5' }, 'and back to the fields');
});

test('a trade’s risk with no field of its own is the engine’s share of the week: $1 of $20', () => {
  const rules = rulesOfForm({ ...EMPTY, budget: '20' });
  assert.deepEqual(defaultRisk(rules), { usd: 1, share: PLAN.riskShare });
  assert.equal(defaultRisk(rulesOfForm(EMPTY)), null, 'no budget, no default');
  assert.equal(defaultRisk(rulesOfForm({ ...EMPTY, budget: '20', risk: '2' })), null, 'its own risk: no default to say');
});

test('a risk typed above the week’s budget is the budget, and the screen says so', () => {
  const form = { ...EMPTY, budget: '20', risk: '50' };
  const rules = rulesOfForm(form);
  assert.equal(rules.riskPerTradeUsd, 20);
  assert.deepEqual(formNotes(form, rules), ['RISK_OVER_BUDGET']);
  assert.deepEqual(formNotes({ ...form, risk: '5' }, rulesOfForm({ ...form, risk: '5' })), []);
  assert.deepEqual(formNotes({ ...form, budget: '' }, rulesOfForm({ ...form, budget: '' })), [], 'no budget: nothing to cut it to');
});

test('the pause offered is within the engine’s own range, and kept as chosen', () => {
  for (const hours of PAUSE_HOURS) {
    assert.ok(hours >= 1 && hours <= PLAN.pauseMaxHours, String(hours));
    assert.equal(rulesOfForm({ ...EMPTY, pause: hours }).pauseAfterGuardHours, hours);
  }
});

test('at a glance: each rule set, in the screen’s order; the trend said only when it is turned off', () => {
  const rules = rulesOfForm({ budget: '20', risk: '', planOnly: true, warnAgainstTrend: false, pause: 4, dayLoss: '100', dayVolume: '', dayLeverage: '' });
  assert.deepEqual(rulesAtGlance(rules), [
    { key: 'budget', usd: 20 },
    { key: 'risk', usd: 1, fromBudget: true },
    { key: 'day', limit: { lossUsd: 100, volumeUsd: null, leverage: null } },
    { key: 'planOnly' },
    { key: 'trendOff' },
    { key: 'pause', hours: 4 },
  ]);
  assert.deepEqual(rulesAtGlance(rulesOfForm({ ...EMPTY, risk: '3' })), [{ key: 'risk', usd: 3, fromBudget: false }], 'a trade’s risk alone, with no week');
});

test('what waits for Monday: the rules that differ, the day limit among them', () => {
  const now = rulesOfForm({ ...EMPTY, budget: '20', planOnly: true });
  assert.deepEqual(changedRules(now, now), []);
  assert.deepEqual(changedRules(now, rulesOfForm({ ...EMPTY, budget: '50', dayLoss: '10' })), ['budget', 'day', 'planOnly']);
});

test('the safety catch in the form: trades a day, losses in a row and their pause, «Strict» — read by the engine', () => {
  assert.equal(count('1a2'), '12');
  assert.equal(count('12345'), '123', 'three digits at most');
  const rules = rulesOfForm({ ...EMPTY, trades: '4', streak: 3, streakPause: 4, strict: true });
  assert.deepEqual(rules.safety, { tradesPerDay: 4, lossStreak: 3, streakPauseHours: 4, strict: true });
  assert.deepEqual(formOf(ownOfRules(rules), rules.dayLimit), { ...EMPTY, trades: '4', streak: 3, streakPause: 4, strict: true }, 'and back to the fields');
  assert.deepEqual(rulesOfForm({ ...EMPTY, trades: '0', streakPause: 24 }).safety, RULES_DEFAULT.safety, 'zero trades and a pause with no run: nothing set');
  assert.deepEqual(rulesAtGlance(rules).map((p) => p.key), ['trades', 'streak', 'strict']);
  assert.deepEqual(changedRules(rulesOfForm(EMPTY), rules), ['safety']);
  for (const n of STREAK_LOSSES) assert.equal(rulesOfForm({ ...EMPTY, streak: n }).safety.lossStreak, n, `${n} losses: the engine's own`);
  for (const h of STREAK_PAUSE_HOURS) assert.equal(rulesOfForm({ ...EMPTY, streak: 2, streakPause: h }).safety.streakPauseHours, h);
});
