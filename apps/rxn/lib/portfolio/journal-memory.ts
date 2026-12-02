'use client';

import { create } from 'zustand';
import {
  buildDeviceFocusSnapshot,
  parseDeviceFocusSnapshot,
  sanitizePendingIntents,
  type DeviceFocusSnapshot,
  type PendingTradeIntent,
  type TraderMemoryReport,
} from '@/engine/trader-memory';

/**
 * Browser-local bridge between Journal, Screener, and Terminal Ticket:
 * - `rxn.journal.memory.v1`: compact sanitized focus snapshot (Live or Demo) shared with Screener's Day Brief.
 * - `rxn.journal.pending-plan.v1`: pre-trade strategy + entry tag + 1-line plan selected in Ticket2,
 *   automatically carried into the closed trade when it appears in `/journal`.
 *
 * Both keys fall under the pre-approved `rxn.journal.*` Cookie Policy prefix and never leave this browser.
 */
export const JOURNAL_MEMORY_KEY = 'rxn.journal.memory.v1';
export const PENDING_PLAN_KEY = 'rxn.journal.pending-plan.v1';

export function saveDeviceFocusSnapshot(report: TraderMemoryReport, source: 'live' | 'demo'): void {
  if (typeof window === 'undefined') return;
  const snap = buildDeviceFocusSnapshot(report, source, Date.now());
  if (!snap) return;
  try {
    // Keep Live memory above Demo if Live was already saved recently (within 7 days).
    if (source === 'demo') {
      const existing = readDeviceFocusSnapshot();
      if (existing && existing.source === 'live' && Date.now() - existing.updatedAt < 7 * 86_400_000) {
        return;
      }
    }
    window.localStorage.setItem(JOURNAL_MEMORY_KEY, JSON.stringify(snap));
  } catch {
    /* ignore storage quota errors */
  }
}

export function readDeviceFocusSnapshot(): DeviceFocusSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(JOURNAL_MEMORY_KEY);
    if (!raw) return null;
    return parseDeviceFocusSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}

function readPending(): Record<string, PendingTradeIntent> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PENDING_PLAN_KEY);
    if (!raw) return {};
    return sanitizePendingIntents(JSON.parse(raw), Date.now());
  } catch {
    return {};
  }
}

function writePending(map: Readonly<Record<string, PendingTradeIntent>>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_PLAN_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

type PendingState = Readonly<{
  byCoin: Readonly<Record<string, PendingTradeIntent>>;
  loaded: boolean;
  load: () => void;
  setForCoin: (
    coin: string,
    intent: Readonly<{ strategyId: string | null; version: string; adherence: 'on' | 'off'; enterTag: string | null; note: string }> | null,
  ) => void;
  clearForCoin: (coin: string) => void;
}>;

export const usePendingIntents = create<PendingState>((set, get) => ({
  byCoin: {},
  loaded: false,
  load: () => {
    if (get().loaded) return;
    set({ byCoin: readPending(), loaded: true });
  },
  setForCoin: (coin, intent) => {
    const key = coin.toUpperCase();
    const cur = { ...get().byCoin };
    if (!intent || (!intent.strategyId && !intent.enterTag && !intent.note.trim())) {
      delete cur[key];
    } else {
      cur[key] = {
        coin,
        strategyId: intent.strategyId,
        version: intent.version || 'v1.0',
        adherence: intent.adherence,
        enterTag: intent.enterTag,
        note: intent.note.trim().slice(0, 140),
        updatedAt: Date.now(),
      };
    }
    set({ byCoin: cur, loaded: true });
    writePending(cur);
  },
  clearForCoin: (coin) => {
    const key = coin.toUpperCase();
    const cur = { ...get().byCoin };
    if (!(key in cur)) return;
    delete cur[key];
    set({ byCoin: cur, loaded: true });
    writePending(cur);
  },
}));
