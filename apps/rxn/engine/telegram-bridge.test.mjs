import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY_LIMIT_NONE } from './day-limit.ts';
import { RULES_DEFAULT } from './plan.ts';
import { evaluateRuleReminders, formatTelegramBridgeMessage, parseTelegramBridgeEvent } from './telegram-bridge.ts';

test('parseTelegramBridgeEvent validates screener and rule_reminder payloads strictly', () => {
  assert.equal(parseTelegramBridgeEvent(null), null);
  assert.equal(parseTelegramBridgeEvent({ kind: 'screener', alertKind: 'bad', coin: 'BTC', value: 1 }), null);
  assert.equal(parseTelegramBridgeEvent({ kind: 'screener', alertKind: 'price_cross', coin: 'BAD COIN!', value: 1 }), null);

  const scr = parseTelegramBridgeEvent({
    kind: 'screener',
    alertKind: 'strategy_match',
    coin: 'SOL',
    symbol: 'SOL',
    value: 4,
    total: 5,
    label: 'Scalp <Breakout>',
    locale: 'uk',
  });
  assert.ok(scr && scr.kind === 'screener');
  const fmt = formatTelegramBridgeMessage(scr, 'https://rxn.gg');
  assert.match(fmt.text, /RXN Скринер/);
  assert.match(fmt.text, /Scalp &lt;Breakout&gt;/);
  assert.equal(fmt.buttonUrl, 'https://rxn.gg/uk/trade?market=SOL');
  assert.equal(fmt.urgent, false);

  const rr = parseTelegramBridgeEvent({
    kind: 'rule_reminder',
    ruleKind: 'day_loss_hit',
    current: 105.5,
    limit: 100,
    locale: 'uk',
  });
  assert.ok(rr && rr.kind === 'rule_reminder');
  const rrFmt = formatTelegramBridgeMessage(rr, 'https://rxn.gg');
  assert.match(rrFmt.text, /\$105\.5/);
  assert.equal(rrFmt.buttonUrl, 'https://rxn.gg/uk/journal');
  assert.equal(rrFmt.urgent, true);
});

test('evaluateRuleReminders triggers at 80% / 100% loss, trade cap, loss streak, and guard pause once per day', () => {
  const rules = {
    ...RULES_DEFAULT,
    dayLimit: { ...DAY_LIMIT_NONE, lossUsd: 100 },
    pauseAfterGuardHours: 2,
    safety: { tradesPerDay: 5, lossStreak: 3, streakPauseHours: 2, strict: true },
  };
  const now = Date.UTC(2026, 10, 30, 14, 0, 0);

  const near = evaluateRuleReminders({
    rules,
    dayLossUsd: 82,
    dayTrades: 4,
    lossStreak: 1,
    guardPausedUntil: null,
    alreadySent: {},
    dayKey: '2026-11-30',
    locale: 'en',
    now,
  });
  assert.deepEqual(
    near.map((x) => x.event.ruleKind),
    ['day_loss_near', 'trades_near'],
  );

  // Already sent keys are deduplicated cleanly:
  const dedup = evaluateRuleReminders({
    rules,
    dayLossUsd: 85,
    dayTrades: 4,
    lossStreak: 3,
    guardPausedUntil: now + 45 * 60_000,
    alreadySent: { '2026-11-30:day_loss_near': now - 1000, '2026-11-30:trades_near': now - 1000 },
    dayKey: '2026-11-30',
    locale: 'uk',
    now,
  });
  assert.deepEqual(
    dedup.map((x) => x.event.ruleKind),
    ['loss_streak', 'guard_pause'],
  );
  assert.equal(dedup[0]?.event.pauseMinutes, 120);
  assert.equal(dedup[1]?.event.pauseMinutes, 45);
});
