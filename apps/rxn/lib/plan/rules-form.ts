/**
 * «My rules» as a form: what the screen's fields hold, what the engine makes of them, and what the screen and
 * its ways in say of the rules — in codes and numbers, never in words (the words are `i18n/messages/*\/plan.ts`).
 * Nothing here decides a rule: every number goes through the engine's own reading (`sanitizeRules`, `tradeRisk`), so a
 * risk typed above the week's budget is the budget, a pause of a thousand hours is a week, and an empty field is «not set».
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { dayLimitSet, sameDayLimit, type DayLimit } from '../../engine/day-limit.ts';
import { PLAN, sanitizeRules, tradeRisk, type Rules } from '../../engine/plan.ts';
import { sameSafety } from '../../engine/safety.ts';
import type { OwnRules } from './rules-kept.ts';

/** The pause after the Guard the screen offers, in hours: off, or one of these — each within the engine's own range. */
export const PAUSE_HOURS = [1, 4, 24] as const satisfies readonly number[];

/** The safety catch's choices: losses in a row before a pause, and the pause — each within the engine's range. */
export const STREAK_LOSSES = [2, 3, 5] as const satisfies readonly number[];
export const STREAK_PAUSE_HOURS = [1, 4, 24] as const satisfies readonly number[];

/** The screen's fields: dollars and leverage as typed, the switches as set. */
export type RulesForm = Readonly<{
  budget: string;
  risk: string;
  planOnly: boolean;
  warnAgainstTrend: boolean;
  pause: number | null;
  dayLoss: string;
  dayVolume: string;
  dayLeverage: string;
  /** The safety catch: trades a day as typed, the run of losses (null — off) and its pause, «Strict». */
  trades: string;
  streak: number | null;
  streakPause: number;
  strict: boolean;
}>;

const typed = (value: number | null): string => (value === null ? '' : String(value));

/** The fields for rules as they stand: what waits for Monday, if anything, else what holds now. */
export function formOf(own: OwnRules, day: DayLimit): RulesForm {
  return {
    budget: typed(own.weeklyBudgetUsd),
    risk: typed(own.riskPerTradeUsd),
    planOnly: own.planOnly,
    warnAgainstTrend: own.warnAgainstTrend,
    pause: own.pauseAfterGuardHours,
    dayLoss: typed(day.lossUsd),
    dayVolume: typed(day.volumeUsd),
    dayLeverage: typed(day.leverage),
    trades: typed(own.safety.tradesPerDay),
    streak: own.safety.lossStreak,
    streakPause: own.safety.streakPauseHours,
    strict: own.safety.strict,
  };
}

/** What a field takes: digits and one point, as the ticket's own fields take them — a comma is a point. */
export const digits = (value: string): string => value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');

/** The rules the fields say, as the engine reads them. */
export function rulesOfForm(form: RulesForm): Rules {
  return sanitizeRules({
    weeklyBudgetUsd: form.budget,
    riskPerTradeUsd: form.risk,
    planOnly: form.planOnly,
    warnAgainstTrend: form.warnAgainstTrend,
    pauseAfterGuardHours: form.pause,
    dayLimit: { lossUsd: form.dayLoss, volumeUsd: form.dayVolume, leverage: form.dayLeverage },
    safety: { tradesPerDay: form.trades, lossStreak: form.streak, streakPauseHours: form.streakPause, strict: form.strict },
  });
}

/** What a whole-number field takes: digits only. */
export const count = (value: string): string => value.replace(/[^0-9]/g, '').slice(0, 3);

export const ownOfRules = ({ dayLimit: _day, ...own }: Rules): OwnRules => own;

/**
 * What the engine changed of what was typed, for the screen to say beside its field: a trade's risk above the week's
 * budget is cut to it (`RISK_OVER_BUDGET`).
 */
export type FormNote = 'RISK_OVER_BUDGET';

export function formNotes(form: RulesForm, rules: Rules): readonly FormNote[] {
  const risk = Number(form.risk);
  const notes: FormNote[] = [];
  if (form.risk.trim() !== '' && rules.riskPerTradeUsd !== null && rules.weeklyBudgetUsd !== null && risk > rules.riskPerTradeUsd && rules.riskPerTradeUsd === rules.weeklyBudgetUsd) notes.push('RISK_OVER_BUDGET');
  return notes;
}

/** A trade's risk when its field is empty: the engine's share of the week's budget (`PLAN.riskShare`), or none without a budget. */
export function defaultRisk(rules: Rules): Readonly<{ usd: number; share: number }> | null {
  if (rules.riskPerTradeUsd !== null) return null;
  const usd = tradeRisk(rules);
  return usd === null ? null : { usd, share: PLAN.riskShare };
}

/** A rule of the screen by its key, in the order it reads them. */
export type RuleKey = 'budget' | 'risk' | 'day' | 'planOnly' | 'warnAgainstTrend' | 'pause' | 'safety';

/**
 * Which rules differ between two sets — what waits for Monday beside what holds now; the day limit is compared too,
 * for a screen that shows both, though it waits for its own midnight.
 */
export function changedRules(now: Rules, next: Rules): readonly RuleKey[] {
  const keys: RuleKey[] = [];
  if (now.weeklyBudgetUsd !== next.weeklyBudgetUsd) keys.push('budget');
  if (now.riskPerTradeUsd !== next.riskPerTradeUsd) keys.push('risk');
  if (!sameDayLimit(now.dayLimit, next.dayLimit)) keys.push('day');
  if (now.planOnly !== next.planOnly) keys.push('planOnly');
  if (now.warnAgainstTrend !== next.warnAgainstTrend) keys.push('warnAgainstTrend');
  if (now.pauseAfterGuardHours !== next.pauseAfterGuardHours) keys.push('pause');
  if (!sameSafety(now.safety, next.safety)) keys.push('safety');
  return keys;
}

/**
 * The rules at a glance, for a line and a card: each rule set, in the screen's order — the week's budget, a trade's risk
 * (its own, or the default share of the budget, `fromBudget`), the day's loss, «plan only», the pause, then the safety
 * catch's — trades a day, the run of losses, «Strict». «Warn against the trend» on is the default and is not said; off,
 * it is.
 */
export type RulePart =
  | Readonly<{ key: 'budget'; usd: number }>
  | Readonly<{ key: 'risk'; usd: number; fromBudget: boolean }>
  | Readonly<{ key: 'day'; limit: DayLimit }>
  | Readonly<{ key: 'planOnly' }>
  | Readonly<{ key: 'trendOff' }>
  | Readonly<{ key: 'pause'; hours: number }>
  | Readonly<{ key: 'trades'; n: number }>
  | Readonly<{ key: 'streak'; n: number; hours: number }>
  | Readonly<{ key: 'strict' }>;

export function rulesAtGlance(rules: Rules): readonly RulePart[] {
  const parts: RulePart[] = [];
  if (rules.weeklyBudgetUsd !== null) parts.push({ key: 'budget', usd: rules.weeklyBudgetUsd });
  const risk = tradeRisk(rules);
  if (risk !== null) parts.push({ key: 'risk', usd: risk, fromBudget: rules.riskPerTradeUsd === null });
  if (dayLimitSet(rules.dayLimit)) parts.push({ key: 'day', limit: rules.dayLimit });
  if (rules.planOnly) parts.push({ key: 'planOnly' });
  if (!rules.warnAgainstTrend) parts.push({ key: 'trendOff' });
  if (rules.pauseAfterGuardHours !== null) parts.push({ key: 'pause', hours: rules.pauseAfterGuardHours });
  const s = rules.safety;
  if (s.tradesPerDay !== null) parts.push({ key: 'trades', n: s.tradesPerDay });
  if (s.lossStreak !== null) parts.push({ key: 'streak', n: s.lossStreak, hours: s.streakPauseHours });
  if (s.strict) parts.push({ key: 'strict' });
  return parts;
}
