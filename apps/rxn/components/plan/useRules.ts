'use client';

import { create } from 'zustand';
import { DAY_LIMIT_NONE, type DayLimit } from '../../engine/day-limit.ts';
import type { Rules } from '../../engine/plan.ts';
import { DAY_LIMIT } from '@/lib/network';
import { rulesKept, rulesWith, saveRules, type OwnRules, type RulesKept } from '@/lib/plan/rules-kept';
import { dayLimitKept, saveDayLimit, type DayLimitKept } from '@/lib/trading/day-limit-kept';
import { useDay } from '../trading/ticket/day';

/**
 * «My rules» of a wallet as the page holds them: what this device keeps (`lib/plan/rules-kept.ts`) and the
 * account's day limit from its own place (`lib/trading/day-limit-kept.ts`) — read when a way in shows them, written by
 * the screen, so the ticket's line, the portfolio's card and a phone's Me say the same the moment the screen saves.
 * The day limit is the one every order of RXN already asks: this build without it (`RXN_DAY_LIMIT`) neither shows nor
 * saves one.
 */

type RulesState = Readonly<{
  owner: string | null;
  kept: RulesKept | null;
  day: DayLimitKept | null;
  read: (owner: string | null) => void;
  save: (owner: string, own: OwnRules, day: DayLimit | null) => void;
}>;

const same = (a: string | null, b: string | null) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase();

export const useRules = create<RulesState>((set, get) => ({
  owner: null,
  kept: null,
  day: null,
  read(owner) {
    if (!owner) return set({ owner: null, kept: null, day: null });
    set({ owner, kept: rulesKept(owner), day: DAY_LIMIT ? dayLimitKept(owner) : null });
  },
  save(owner, own, day) {
    const kept = saveRules(owner, own);
    const dayKept = DAY_LIMIT && day ? saveDayLimit(owner, day) : DAY_LIMIT ? dayLimitKept(owner) : null;
    if (same(get().owner, owner) || get().owner === null) set({ owner, kept, day: dayKept });
    /* The ticket's own line of the day limit reads the same place again. */
    if (DAY_LIMIT && day) void useDay.getState().read();
  },
}));

/**
 * The rules in force for a wallet now, as the engine takes them: what the ticket's plan card checks before an
 * order and what a bot's or an agent's mandate takes through `rulesMandate`.
 */
export function rulesNow(owner: string, now: number = Date.now()): Rules {
  return rulesWith(rulesKept(owner, now).rules, DAY_LIMIT ? dayLimitKept(owner, now).limit : DAY_LIMIT_NONE);
}

/** The rules the page holds for `owner`, in force now; null before they are read, or while another wallet's are held. */
export function heldRules(state: Readonly<{ owner: string | null; kept: RulesKept | null; day: DayLimitKept | null }>, owner: string | null): Rules | null {
  return state.kept && owner && same(state.owner, owner) ? rulesWith(state.kept.rules, state.day?.limit ?? DAY_LIMIT_NONE) : null;
}
