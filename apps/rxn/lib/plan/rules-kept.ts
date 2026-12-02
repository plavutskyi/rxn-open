/**
 * «My rules» on this device: what the person set, by wallet, kept in this browser — the week's budget, the
 * risk of one trade, «plan only», «warn against the trend» and the pause after the Guard. The account's day limit is one
 * of the rules but is not kept here: it has its own place (`lib/trading/day-limit-kept.ts`), the one every order of RXN
 * already asks, so there is never a second limit a day. `rulesWith` puts the two together as the engine's `Rules`.
 *
 * The rule is the engine's (`engine/plan.ts`): a stricter rule holds at once, a looser one — or none — from the next
 * local Monday (`tighterRules`, `weekBounds`), so a week a rule stopped is never opened again by turning it down.
 * «Warn against the trend» is a warning, not a restraint: it changes at once either way.
 *
 * What is kept is the engine's shape and nothing else (`RulesKept`, version 1): a bot's or an agent's mandate takes it
 * as it is (`rulesMandate`), and a copy on a server would keep the same.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { DAY_LIMIT_NONE, type DayLimit, type DayOffset } from '../../engine/day-limit.ts';
import { RULES_DEFAULT, sameRules, sanitizeRules, tighterRules, tradeRisk, weekBounds, type Rules } from '../../engine/plan.ts';

export const RULES_STORE = 'rxn.rules.v1';

/** The rules this device keeps for a wallet: every rule but the day limit, which keeps its own place. */
export type OwnRules = Omit<Rules, 'dayLimit'>;

/** What is kept for a wallet: the rules in force, and looser ones waiting for the next Monday. */
export type RulesKept = Readonly<{ version: 1; rules: OwnRules; next: OwnRules | null; from: number | null }>;

const ownOf = ({ dayLimit: _day, ...own }: Rules): OwnRules => own;
/** Through the engine's own reading, whatever was typed or kept: the day limit is not this module's, so it stands as none. */
const clean = (raw: unknown): OwnRules => ownOf(sanitizeRules({ ...(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}), dayLimit: DAY_LIMIT_NONE }));
const asRules = (own: OwnRules): Rules => ({ ...own, dayLimit: DAY_LIMIT_NONE });

export const OWN_RULES_DEFAULT: OwnRules = ownOf(RULES_DEFAULT);
const NOTHING: RulesKept = { version: 1, rules: OWN_RULES_DEFAULT, next: null, from: null };

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const local = (): Store | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

function readAll(store: Store | null): Record<string, unknown> {
  try {
    const all = JSON.parse(store?.getItem(RULES_STORE) ?? '{}') as unknown;
    return all && typeof all === 'object' && !Array.isArray(all) ? (all as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Rules this browser would not keep (no storage, or full): they hold for this visit, over what it keeps. */
const visit = new Map<string, RulesKept>();

function sanitizeKept(raw: unknown): RulesKept {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!value) return NOTHING;
  const rules = clean(value.rules);
  const from = typeof value.from === 'number' && Number.isFinite(value.from) ? value.from : null;
  const next = from !== null && value.next && typeof value.next === 'object' ? clean(value.next) : null;
  return { version: 1, rules, next: next && from !== null ? next : null, from: next ? from : null };
}

/** What is kept for the wallet, a waiting change applied once its Monday has come. */
export function rulesKept(owner: string, now: number = Date.now(), store: Store | null = local()): RulesKept {
  const key = owner.toLowerCase();
  const kept = visit.get(key) ?? sanitizeKept(readAll(store)[key]);
  if (kept.next && kept.from !== null && now >= kept.from) return { version: 1, rules: kept.next, next: null, from: null };
  return kept;
}

/** The wallet's rules in force now, the day limit aside. */
export function ownRulesFor(owner: string, now: number = Date.now(), store: Store | null = local()): OwnRules {
  return rulesKept(owner, now, store).rules;
}

/** The engine's `Rules`: what this device keeps, with the account's day limit from its own place. */
export function rulesWith(own: OwnRules, dayLimit: DayLimit): Rules {
  return sanitizeRules({ ...own, dayLimit });
}

/**
 * The person's new rules: what holds this week is the stricter of the rules in force and the new, rule by rule; the new
 * ones whole from the next real local Monday (`offset` — the device's `Date#getTimezoneOffset()`, at each moment), when
 * any of them is looser. The day limit is saved where it is kept (`saveDayLimit`), never here.
 */
export function saveRules(owner: string, wanted: unknown, now: number = Date.now(), offset: DayOffset = (at) => new Date(at).getTimezoneOffset(), store: Store | null = local()): RulesKept {
  const key = owner.toLowerCase();
  const asked = clean(wanted);
  const tight = clean(tighterRules(asRules(ownRulesFor(owner, now, store)), asRules(asked)));
  // A risk left empty stays empty when the engine holds exactly the risk the new rules give: nothing of it waits.
  const today = asked.riskPerTradeUsd === null && tight.riskPerTradeUsd === tradeRisk(asRules(asked)) ? { ...tight, riskPerTradeUsd: null } : tight;
  const kept: RulesKept = sameRules(asRules(today), asRules(asked)) ? { version: 1, rules: asked, next: null, from: null } : { version: 1, rules: today, next: asked, from: weekBounds(now, offset).until };
  try {
    if (!store) throw new Error('no storage');
    store.setItem(RULES_STORE, JSON.stringify({ ...readAll(store), [key]: kept }));
    visit.delete(key);
  } catch {
    visit.set(key, kept);
  }
  return kept;
}
