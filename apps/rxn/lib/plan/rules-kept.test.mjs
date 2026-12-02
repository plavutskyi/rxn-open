import { test } from 'node:test';
import assert from 'node:assert/strict';

import { OWN_RULES_DEFAULT, ownRulesFor, RULES_STORE, rulesKept, rulesWith, saveRules } from './rules-kept.ts';
import { DAY_LIMIT_NONE } from '../../engine/day-limit.ts';
import { RULES_DEFAULT, rulesMandate, rulesSet, weekBounds } from '../../engine/plan.ts';

const STAND = '0x4B118f6e1D1b19437D8f07074684a3cb2b2b0EA7';
const OTHER = '0x1111111111111111111111111111111111111111';
/** Friday 13 November 2026, noon UTC; the next Monday's midnight, UTC. */
const FRIDAY = Date.UTC(2026, 10, 13, 12, 0);
const MONDAY = Date.UTC(2026, 10, 16);

const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), map };
};

/** The safety catch never set: what rules kept before it read as. */
const NO_SAFETY = { tradesPerDay: null, lossStreak: null, streakPauseHours: 1, strict: false };

test('nothing set: the engine’s defaults — no rule restrains, the trend is said, «plan only» is off', () => {
  const store = memory();
  const own = ownRulesFor(STAND, FRIDAY, store);
  assert.deepEqual(own, OWN_RULES_DEFAULT);
  assert.deepEqual(rulesWith(own, DAY_LIMIT_NONE), RULES_DEFAULT, 'with no day limit: exactly the engine’s defaults');
  assert.equal(rulesSet(rulesWith(own, DAY_LIMIT_NONE)), false, 'nothing set restrains nothing: the ticket as before');
  assert.equal(own.planOnly, false);
  assert.equal(own.warnAgainstTrend, true);
  assert.equal(rulesMandate(rulesWith(own, DAY_LIMIT_NONE)), null, 'no budget: nothing a bot may lose');
});

test('a first set of rules and a stricter one hold at once, by wallet whatever its case', () => {
  const store = memory();
  const first = saveRules(STAND, { weeklyBudgetUsd: 20, riskPerTradeUsd: null, planOnly: false, warnAgainstTrend: true, pauseAfterGuardHours: null }, FRIDAY, 0, store);
  assert.equal(first.next, null);
  assert.equal(ownRulesFor(STAND, FRIDAY, store).weeklyBudgetUsd, 20);
  saveRules(STAND.toLowerCase(), { weeklyBudgetUsd: 10, riskPerTradeUsd: 0.5, planOnly: true, warnAgainstTrend: true, pauseAfterGuardHours: 4 }, FRIDAY, 0, store);
  assert.deepEqual(ownRulesFor(STAND, FRIDAY, store), { weeklyBudgetUsd: 10, riskPerTradeUsd: 0.5, planOnly: true, warnAgainstTrend: true, pauseAfterGuardHours: 4, safety: NO_SAFETY });
  assert.equal(rulesKept(STAND, FRIDAY, store).next, null);
  assert.deepEqual(ownRulesFor(OTHER, FRIDAY, store), OWN_RULES_DEFAULT, 'another wallet keeps its own');
});

test('a looser rule, or none, waits for the next local Monday: this week the stricter, rule by rule', () => {
  const store = memory();
  saveRules(STAND, { weeklyBudgetUsd: 20, riskPerTradeUsd: 1, planOnly: true, warnAgainstTrend: true, pauseAfterGuardHours: 4 }, FRIDAY, 0, store);
  const kept = saveRules(STAND, { weeklyBudgetUsd: 50, riskPerTradeUsd: null, planOnly: false, warnAgainstTrend: false, pauseAfterGuardHours: 1 }, FRIDAY, 0, store);
  assert.equal(kept.from, MONDAY);
  assert.equal(kept.from, weekBounds(FRIDAY, 0).until);
  assert.deepEqual(kept.rules, { weeklyBudgetUsd: 20, riskPerTradeUsd: 1, planOnly: true, warnAgainstTrend: false, pauseAfterGuardHours: 4, safety: NO_SAFETY }, '«warn against the trend» is a warning: it changes at once');
  assert.deepEqual(kept.next, { weeklyBudgetUsd: 50, riskPerTradeUsd: null, planOnly: false, warnAgainstTrend: false, pauseAfterGuardHours: 1, safety: NO_SAFETY });
  assert.deepEqual(ownRulesFor(STAND, MONDAY - 1, store), kept.rules);
  assert.deepEqual(ownRulesFor(STAND, MONDAY, store), kept.next);
  assert.equal(rulesKept(STAND, MONDAY, store).next, null);
  // Saving the waiting rules again changes nothing: the form shows them, and the person may press Save twice.
  assert.deepEqual(saveRules(STAND, kept.next, FRIDAY, 0, store), kept);
});

test('the week is the device’s: Monday is the local one', () => {
  const store = memory();
  saveRules(STAND, { weeklyBudgetUsd: 20 }, FRIDAY, 0, store);
  // UTC+3 (offset −180): the local Monday begins three hours before the UTC one.
  const kept = saveRules(STAND, {}, FRIDAY, -180, store);
  assert.equal(kept.from, MONDAY - 3 * 3_600_000);
});

test('what is typed or kept goes through the engine’s own reading: a trade never risks more than its week', () => {
  const store = memory();
  const kept = saveRules(STAND, { weeklyBudgetUsd: '20', riskPerTradeUsd: '35', planOnly: 'yes', warnAgainstTrend: 'no', pauseAfterGuardHours: 900 }, FRIDAY, 0, store);
  assert.deepEqual(kept.rules, { weeklyBudgetUsd: 20, riskPerTradeUsd: 20, planOnly: false, warnAgainstTrend: true, pauseAfterGuardHours: 168, safety: NO_SAFETY });
  // Stricter this week, looser later: a smaller budget this week cuts the trade's risk with it.
  saveRules(OTHER, { weeklyBudgetUsd: 100, riskPerTradeUsd: 50 }, FRIDAY, 0, store);
  assert.deepEqual(saveRules(OTHER, { weeklyBudgetUsd: 20, riskPerTradeUsd: null }, FRIDAY, 0, store).rules, { weeklyBudgetUsd: 20, riskPerTradeUsd: null, planOnly: false, warnAgainstTrend: true, pauseAfterGuardHours: null, safety: NO_SAFETY });
});

test('the day limit is never kept here: the rules take the account’s own, whatever was typed beside them', () => {
  const store = memory();
  saveRules(STAND, { weeklyBudgetUsd: 20, dayLimit: { lossUsd: 5, volumeUsd: null, leverage: null } }, FRIDAY, 0, store);
  const saved = JSON.parse(store.map.get(RULES_STORE))[STAND.toLowerCase()];
  assert.equal('dayLimit' in saved.rules, false, 'one limit a day, in one place');
  assert.equal(saved.version, 1);
  const day = { lossUsd: 100, volumeUsd: null, leverage: 5 };
  const rules = rulesWith(ownRulesFor(STAND, FRIDAY, store), day);
  assert.deepEqual(rules.dayLimit, day);
  // What a bot's or an agent's mandate takes, by the engine's own names.
  assert.deepEqual(rulesMandate(rules), { maxLossUsd: 20, riskPerTradeUsd: 1, dailyLossUsd: 20, leverageCap: 5 });
});

test('what the browser kept is read with care: nonsense is the defaults; no storage holds for the visit', () => {
  const store = memory();
  store.setItem(RULES_STORE, '{"0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7":{"rules":{"weeklyBudgetUsd":"x","riskPerTradeUsd":-1,"planOnly":true},"next":{"planOnly":false}}}');
  assert.deepEqual(rulesKept(STAND, FRIDAY, store), { version: 1, rules: { ...OWN_RULES_DEFAULT, planOnly: true }, next: null, from: null }, 'a waiting change with no Monday is no change');
  store.setItem(RULES_STORE, 'not json');
  assert.deepEqual(ownRulesFor(STAND, FRIDAY, store), OWN_RULES_DEFAULT);
  saveRules(STAND, { weeklyBudgetUsd: 40 }, FRIDAY, 0, null);
  assert.equal(ownRulesFor(STAND, FRIDAY, null).weeklyBudgetUsd, 40);
});

test('the safety catch is kept with the rules: set at once, loosened from Monday; rules kept before it read as none', () => {
  /* A wallet of its own: nothing an earlier test kept for this visit stands over its store. */
  const SAFE = '0x2222222222222222222222222222222222222222';
  const store = memory();
  store.setItem(RULES_STORE, JSON.stringify({ [SAFE]: { version: 1, rules: { weeklyBudgetUsd: 20, riskPerTradeUsd: null, planOnly: false, warnAgainstTrend: true, pauseAfterGuardHours: null }, next: null, from: null } }));
  assert.equal(ownRulesFor(SAFE, FRIDAY, store).weeklyBudgetUsd, 20, 'the old record is read');
  assert.deepEqual(ownRulesFor(SAFE, FRIDAY, store).safety, NO_SAFETY, 'kept before the safety catch: none');
  const strict = { tradesPerDay: 3, lossStreak: 2, streakPauseHours: 4, strict: true };
  const on = saveRules(SAFE, { weeklyBudgetUsd: 20, safety: strict }, FRIDAY, 0, store);
  assert.deepEqual(on.rules.safety, strict, 'stricter: at once');
  assert.equal(on.next, null);
  const off = saveRules(SAFE, { weeklyBudgetUsd: 20 }, FRIDAY, 0, store);
  assert.deepEqual(off.rules.safety, strict, 'turned off: it holds to the week’s end');
  assert.deepEqual(off.next.safety, NO_SAFETY);
  assert.deepEqual(ownRulesFor(SAFE, MONDAY, store).safety, NO_SAFETY, 'from Monday: off');
});
