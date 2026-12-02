'use client';

import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { dayBounds, dayTally } from '../../engine/day-limit.ts';
import { lossRun } from '../../engine/safety.ts';
import { evaluateRuleReminders, formatTelegramBridgeMessage } from '../../engine/telegram-bridge.ts';
import { useFormat, useLocale, useT } from '@/i18n/client';
import { sendTelegramBridgeAlert } from '@/lib/movers/telegram-bridge-client';
import { SAFETY } from '@/lib/network';
import { safetyBookOf } from '@/lib/plan/safety-read';
import { guardExitsOfFills } from '@/lib/plan/ticket-plan';
import { permissionNow } from '@/lib/pwa/notify';
import { useTrading } from '@/lib/trading/store';
import { usePlanGate } from '../trading/ticket/plan-gate';
import { planKeeper } from './keeper';
import { usePlanReads } from './PlanTicket';
import { deviceOffset } from './usePlanTicket';
import { heldRules, useRules } from './useRules';

const REMINDED_KEY = 'rxn.plan.reminded.v1';

function readReminded(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(REMINDED_KEY) ?? 'null') as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const now = Date.now();
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && now - v < 3 * 86_400_000) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeReminded(map: Readonly<Record<string, number>>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REMINDED_KEY, JSON.stringify(map));
  } catch {
    /* Private mode or full quota. */
  }
}

function localDayKeyOf(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * The keeper of the person's own rules for every order sent from outside the ticket,
 * plus Circle-2 Personal Rule Reminders (`RXN-286`): quietly checks daily loss, daily trade count,
 * loss streak, and Guard pause against already-loaded fills and delivers once-per-day reminders to
 * browser notifications and linked `@rxn_gg_bot` Telegram without blocking closes/exits.
 */
export function PlanKeeper() {
  const t = useT('plan');
  const ts = useT('safety');
  const f = useFormat();
  const locale = useLocale();
  const owner = useTrading((st) => st.owner);
  const fills = useTrading((st) => st.fills);
  const held = useRules(useShallow((st) => ({ owner: st.owner, kept: st.kept, day: st.day })));
  usePlanReads(owner);

  const words = useRef({ t, ts, f });
  words.current = { t, ts, f };
  useEffect(() => {
    usePlanGate.getState().setKeeper(planKeeper(() => words.current));
    return () => usePlanGate.getState().setKeeper(null);
  }, []);

  // Circle-2 Personal Rule Reminders: pure engine check on already-loaded fills, once per rule per day.
  useEffect(() => {
    if (!SAFETY || !owner || !fills || fills.length === 0) return;
    const rules = heldRules(held, owner);
    if (!rules) return;
    const now = Date.now();
    const offset = deviceOffset;
    const { since, until } = dayBounds(now, offset);
    const tally = dayTally(fills, [], now, offset);
    const dayLossUsd = tally.result < 0 ? Math.abs(tally.result) : 0;
    const book = safetyBookOf(fills, owner);
    const trades = book.trades ?? [];
    const dayTrades = trades.filter((tr) => tr.openedAt >= since && tr.openedAt < until).length;
    const run = lossRun(trades, now);
    const guards = guardExitsOfFills(fills);
    const latestGuard = guards.length ? Math.max(...guards.map((g) => g.at)) : null;
    const guardPausedUntil =
      latestGuard !== null && rules.pauseAfterGuardHours !== null && rules.pauseAfterGuardHours > 0
        ? latestGuard + rules.pauseAfterGuardHours * 3_600_000
        : null;

    const alreadySent = readReminded();
    const due = evaluateRuleReminders({
      rules,
      dayLossUsd,
      dayTrades,
      lossStreak: run.losses,
      guardPausedUntil,
      alreadySent,
      dayKey: localDayKeyOf(now),
      locale,
      now,
    });
    if (due.length === 0) return;

    const nextSent: Record<string, number> = { ...alreadySent };
    for (const item of due) {
      nextSent[item.key] = now;
      void sendTelegramBridgeAlert(owner, item.event);
      if (permissionNow() === 'granted' && typeof Notification !== 'undefined') {
        try {
          const fmt = formatTelegramBridgeMessage(item.event);
          const plain = fmt.text.replace(/<[^>]+>/g, '');
          const [head, ...rest] = plain.split('\n');
          new Notification(head || 'RXN · My rules', { body: rest.join(' '), tag: `rxn-rule:${item.key}` });
        } catch {
          /* Ignore notification API restrictions outside SW. */
        }
      }
    }
    writeReminded(nextSent);
  }, [owner, fills, held, locale]);

  return null;
}
