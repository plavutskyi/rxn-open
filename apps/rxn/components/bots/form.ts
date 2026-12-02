import { create } from 'zustand';
import { DCA_START } from '../../engine/bots/dca.ts';
import { TREND_START } from '../../engine/bots/trend.ts';
import { tabStore, takeHandoff } from '../../lib/bots/handoff.ts';

/**
 * The practice bots' forms, as typed: kept across the ticket's tabs; prices forgotten when the market changes —
 * a price belongs to the market it was typed on. `algo` — what the ticket's «Algo» shows.
 *
 * Relative imports only: `node --test` imports this module directly.
 */
/** Practice's Chase and TWAP are in its «Algo» too, and Earnings Guard and two legs. */
export type Algo = 'grid' | 'dca' | 'trend' | 'earnings' | 'legs' | 'chase' | 'twap';

export type DcaForm = Readonly<{
  amount: string;
  everyHours: number;
  buys: string;
  cap: string;
  stopLine: string;
  dipSteps: number;
  dipShare: string;
  dipMultiplier: string;
  maxLoss: string;
  dips: boolean;
}>;

export type TrendForm = Readonly<{
  mode: 'breakout' | 'cross';
  frame: '15m' | '1h' | '4h';
  lookback: string;
  atrStop: string;
  trail: boolean;
  sides: 'long' | 'short' | 'both';
  perTrade: string;
  leverage: number;
  maxLoss: string;
}>;

export type GuardForm = Readonly<{
  action: 'reduce' | 'close' | 'protect';
  cap: number;
  stopShare: string;
  leadHours: number;
  /** The rehearsal position: practice holds no HIP-3 position of its own. */
  side: 'long' | 'short';
  usd: string;
  leverage: number;
  maxLoss: string;
}>;

export type LegsForm = Readonly<{
  /** The second leg's market; the first is the ticket's. */
  other: string;
  sideA: 'long' | 'short';
  usd: string;
  leverage: number;
  thin: 'a' | 'b';
  /** The second leg's cap past the price, in percent as typed («0.1»): the engine reads it in basis points. */
  slip: string;
  spreadStop: string;
  hours: string;
  maxLoss: string;
}>;

export const GUARD_FORM: GuardForm = { action: 'reduce', cap: 2, stopShare: '3', leadHours: 24, side: 'long', usd: '200', leverage: 5, maxLoss: '' };
export const LEGS_FORM: LegsForm = { other: '', sideA: 'long', usd: '100', leverage: 1, thin: 'b', slip: '0.1', spreadStop: '3', hours: '72', maxLoss: '' };

/* What a DCA and a trend start with is the engine's (`DCA_START`, `TREND_START`): the words → bot check reads the same. */
export const DCA_FORM: DcaForm = { amount: String(DCA_START.amountUsd), everyHours: DCA_START.everyHours, buys: String(DCA_START.buys), cap: '', stopLine: '', dipSteps: 0, dipShare: '5', dipMultiplier: '1', maxLoss: '', dips: false };
export const TREND_FORM: TrendForm = { mode: TREND_START.mode, frame: TREND_START.frame, lookback: String(TREND_START.lookback), atrStop: String(TREND_START.atrStop), trail: TREND_START.trail, sides: TREND_START.sides, perTrade: String(TREND_START.riskPerTradeUsd), leverage: TREND_START.leverage, maxLoss: String(TREND_START.maxLossUsd) };

/** A bot handed to the autopilot's five steps by «one sentence → a bot»: which bot, on which market — its numbers are the forms'. */
export type LaunchPreset = Readonly<{ bot: 'dca' | 'trend'; coin: string }>;

/**
 * The market the autopilot's steps open on: a bot handed over from a sentence opens on its own market — from the first
 * moment, so the forms' numbers, typed for that market, are not forgotten as for a change of market (`on`); otherwise the
 * terminal's market when it is one of Hyperliquid's own perps, else BTC.
 */
export const launchCoin = (preset: LaunchPreset | null, deskCoin: string | null | undefined): string => preset?.coin ?? (deskCoin && !deskCoin.includes(':') ? deskCoin : 'BTC');

type State = {
  coin: string | null;
  algo: Algo;
  /** Waiting for the launch to take it; taken once. */
  preset: LaunchPreset | null;
  hand(preset: LaunchPreset | null): void;
  dca: DcaForm;
  trend: TrendForm;
  guard: GuardForm;
  legs: LegsForm;
  pick(algo: Algo): void;
  setDca(patch: Partial<DcaForm>): void;
  setTrend(patch: Partial<TrendForm>): void;
  setGuard(patch: Partial<GuardForm>): void;
  setLegs(patch: Partial<LegsForm>): void;
  on(coin: string): void;
};

export const useBotForm = create<State>((set, get) => ({
  coin: null,
  /* A start the bots page handed over (`lib/bots/handoff.ts`) opens «Algo» on its algorithm. */
  algo: takeHandoff(tabStore(), Date.now())?.algo ?? 'grid',
  preset: null,
  hand: (preset) => set({ preset }),
  dca: DCA_FORM,
  trend: TREND_FORM,
  guard: GUARD_FORM,
  legs: LEGS_FORM,
  pick: (algo) => set({ algo }),
  setDca: (patch) => set({ dca: { ...get().dca, ...patch } }),
  setTrend: (patch) => set({ trend: { ...get().trend, ...patch } }),
  setGuard: (patch) => set({ guard: { ...get().guard, ...patch } }),
  setLegs: (patch) => set({ legs: { ...get().legs, ...patch } }),
  on: (coin) => {
    if (get().coin === coin) return;
    set({ coin, dca: { ...get().dca, cap: '', stopLine: '', maxLoss: '' }, guard: { ...get().guard, maxLoss: '' }, legs: { ...get().legs, other: '', maxLoss: '' } });
  },
}));
