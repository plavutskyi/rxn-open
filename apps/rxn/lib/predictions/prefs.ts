'use client';

import { create } from 'zustand';
import { askCents, cents, payoutTimes } from './chance';

/**
 * User display preferences for RXN Predictions (local to this browser):
 * - `oddsFormat`: 'cents' (e.g. "55.0¢" + "1.82x" sub) or 'decimal' (e.g. "1.82x" primary + "55.0¢" sub)
 * - `quickStake`: default quick stake in USD for Fast / Quick-Buy payout previews ($10, $25, $50, $100)
 */
export type OddsFormat = 'cents' | 'decimal';

const PREFS_KEY = 'rxn.predictions.prefs.v1';

export const QUICK_STAKES = [10, 25, 50, 100] as const;

type PrefsState = {
  oddsFormat: OddsFormat;
  quickStake: number;
  liveFlowOpen: boolean;
  hydrated: boolean;
  hydrate(): void;
  setOddsFormat(fmt: OddsFormat): void;
  toggleOddsFormat(): void;
  setQuickStake(usd: number): void;
  setLiveFlowOpen(open: boolean): void;
  toggleLiveFlow(): void;
};

function readStored(): Partial<Pick<PrefsState, 'oddsFormat' | 'quickStake'>> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { oddsFormat?: unknown; quickStake?: unknown };
    const out: Partial<Pick<PrefsState, 'oddsFormat' | 'quickStake'>> = {};
    if (parsed.oddsFormat === 'cents' || parsed.oddsFormat === 'decimal') out.oddsFormat = parsed.oddsFormat;
    if (typeof parsed.quickStake === 'number' && Number.isFinite(parsed.quickStake) && parsed.quickStake >= 10 && parsed.quickStake <= 10_000) {
      out.quickStake = Math.round(parsed.quickStake);
    }
    return out;
  } catch {
    return {};
  }
}

function writeStored(next: Pick<PrefsState, 'oddsFormat' | 'quickStake'>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    /* ignore private storage restrictions */
  }
}

export const usePredictPrefs = create<PrefsState>((set, get) => ({
  oddsFormat: 'cents',
  quickStake: 25,
  liveFlowOpen: false,
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return;
    const saved = readStored();
    set({ ...saved, hydrated: true });
  },
  setOddsFormat: (oddsFormat) => {
    set({ oddsFormat });
    writeStored({ oddsFormat, quickStake: get().quickStake });
  },
  toggleOddsFormat: () => {
    const next: OddsFormat = get().oddsFormat === 'cents' ? 'decimal' : 'cents';
    get().setOddsFormat(next);
  },
  setQuickStake: (usd) => {
    const quickStake = Math.max(10, Math.min(10_000, Math.round(usd)));
    set({ quickStake });
    writeStored({ oddsFormat: get().oddsFormat, quickStake });
  },
  setLiveFlowOpen: (liveFlowOpen) => set({ liveFlowOpen }),
  toggleLiveFlow: () => set((s) => ({ liveFlowOpen: !s.liveFlowOpen })),
}));

/** Primary price label on a buy button according to the active odds format (`55.0¢` vs `1.82x`). */
export function formatAskPrice(price: number | null, fmt: OddsFormat): string {
  if (price === null || !Number.isFinite(price) || price <= 0) return '—';
  return fmt === 'decimal' ? payoutTimes(price) : askCents(price);
}

/** Secondary line under a buy button: multiplier in cents mode, cents in decimal mode. */
export function formatAskSub(price: number | null, fmt: OddsFormat): string {
  if (price === null || !Number.isFinite(price) || price <= 0) return '—';
  return fmt === 'decimal' ? askCents(price) : payoutTimes(price);
}

/** Mid/chance label in either percent (`55%`) or decimal implied odds (`1.82x`). */
export function formatChanceDisplay(p: number | null, fmt: OddsFormat): string {
  if (p === null || !Number.isFinite(p) || p <= 0 || p >= 1) return '—';
  if (fmt === 'decimal') return payoutTimes(p);
  const pct = Math.min(99, Math.max(1, Math.round(p * 100)));
  return `${pct}%`;
}

/** Formats a quick stake payout preview (`$25 → $45`) for Fast/Quick-Buy buttons. */
export function formatStakePayout(stakeUsd: number, askPrice: number | null): string | null {
  if (askPrice === null || !Number.isFinite(askPrice) || askPrice <= 0 || askPrice >= 1) return null;
  const payout = stakeUsd / askPrice;
  if (!Number.isFinite(payout)) return null;
  const rounded = payout >= 100 ? Math.round(payout).toLocaleString('en-US') : payout.toFixed(1).replace(/\.0$/, '');
  return `$${stakeUsd} → $${rounded}`;
}

export { cents, askCents, payoutTimes };
