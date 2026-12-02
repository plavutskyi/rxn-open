/**
 * Pure Market Replay Trainer & Historical Custom Strategy Backtester Engine.
 *
 * - Bar-by-bar interactive replay simulator (`initTrainerSession`, `openTrainerPosition`,
 *   `closeTrainerPosition`, `stepTrainer`) with honest OHLC stop/take/liquidation checking,
 *   real Hyperliquid + RXN taker fees and slippage (`DEFAULT_COSTS`), and past-only auto-levels
 *   (`frameLevels` / `turnsOf`, zero future lookahead).
 * - Historical backtester for custom user strategies (`backtestUserStrategy`) over real
 *   Hyperliquid candles with zero lookahead, conservative OHLC stop-first tie-breaking,
 *   and exact fee + slippage accounting.
 *
 * Pure module: zero DOM, React, storage, or network dependencies. Relative imports only.
 */

import { DEFAULT_COSTS, type Bar, type Costs } from './backtest.ts';
import {
  frameLevels,
  LEVEL_FRAME_MS,
  LEVEL_RULES,
  levelsNear,
  toleranceOf,
  turnsOf,
  type Level,
  type LevelFrame,
  type Turn,
} from './levels.ts';
import type { Candle } from './movers.ts';
import type { NearLevel } from './near-level.ts';
import type { ProRow } from './screener-pro.ts';
import { evaluateStrategy, type UserStrategy } from './strategies.ts';
import { coinRegimeOf, detectFormations } from './workspace-day.ts';

const round2 = (n: number) => Math.round(n * 100) / 100;
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const positive = (n: unknown): n is number => finite(n) && n > 0;

export const TRAINER_DEFAULT_EQUITY = 10_000;
export const TRAINER_MIN_WARMUP = 48;

export type TrainerSide = 'long' | 'short';
export type TrainerCloseReason = 'manual' | 'sl' | 'tp' | 'liquidation' | 'end';

export type TrainerPosition = Readonly<{
  side: TrainerSide;
  entryPx: number;
  sizeCoins: number;
  marginUsd: number;
  leverage: number;
  notionalUsd: number;
  entryFeeUsd: number;
  entrySlippageUsd: number;
  stopPx: number | null;
  targetPx: number | null;
  liquidationPx: number;
  openedAt: number;
  openedIdx: number;
  strategyId: string | null;
  strategyVersion: string;
  note: string;
}>;

export type TrainerTrade = Readonly<{
  id: string;
  coin: string;
  side: TrainerSide;
  openedAt: number;
  closedAt: number;
  entryPx: number;
  exitPx: number;
  sizeCoins: number;
  notionalUsd: number;
  marginUsd: number;
  leverage: number;
  stopPx: number | null;
  targetPx: number | null;
  riskUsd: number | null;
  grossUsd: number;
  feesUsd: number;
  slippageUsd: number;
  netUsd: number;
  reason: TrainerCloseReason;
  strategyId: string | null;
  strategyVersion: string;
  note: string;
  barsHeld: number;
}>;

export type TrainerState = Readonly<{
  coin: string;
  candles: readonly Candle[];
  cursor: number;
  startCursor: number;
  startEquityUsd: number;
  cashUsd: number;
  costs: Costs;
  position: TrainerPosition | null;
  trades: readonly TrainerTrade[];
  equityCurve: readonly Readonly<{ t: number; equity: number }>[];
}>;

export type TrainerSummary = Readonly<{
  trades: number;
  wins: number;
  winRatePct: number;
  netUsd: number;
  grossUsd: number;
  feesUsd: number;
  slippageUsd: number;
  profitFactor: number | null;
  maxDrawdownUsd: number;
  avgR: number | null;
  equityUsd: number;
}>;

function candleToBar(c: Candle): Bar {
  return { t: c[0], o: c[1], h: c[2], l: c[3], c: c[4] };
}

function takerRate(costs: Costs): number {
  return costs.hyperliquidTaker + costs.rxnTaker;
}

function applySlippage(px: number, isBuy: boolean, costs: Costs): Readonly<{ fillPx: number; slipUsdPerCoin: number }> {
  const slip = px * (costs.slippageBps / 10_000);
  const fillPx = isBuy ? px + slip : Math.max(px * 0.0001, px - slip);
  return { fillPx, slipUsdPerCoin: Math.abs(fillPx - px) };
}

export function trainerFloatingPnl(pos: TrainerPosition | null, markPx: number): number {
  if (!pos || !positive(markPx)) return 0;
  const dir = pos.side === 'long' ? 1 : -1;
  return round2((markPx - pos.entryPx) * pos.sizeCoins * dir);
}

export function trainerEquityNow(state: TrainerState): number {
  const bar = state.candles[state.cursor];
  const mark = bar ? bar[4] : 0;
  const posVal = state.position ? Math.max(0, state.position.marginUsd + trainerFloatingPnl(state.position, mark)) : 0;
  return round2(state.cashUsd + posVal);
}

/**
 * Computes honest past-only auto-levels from visible replay candles (zero lookahead).
 * Uses `frameLevels` directly for 1h+ bars and `turnsOf` + `toleranceOf` from `engine/levels.ts`
 * for intraday 5m/15m replay bars so levels remain crisp on every trainer timeframe.
 */
export function trainerLevelsAt(candles: readonly Candle[], cursor: number, frame: LevelFrame = '1h'): readonly Level[] {
  const slice = candles.slice(0, Math.min(candles.length, cursor + 1));
  if (slice.length < 30) return [];
  const bars = slice.map(candleToBar);
  const last = bars.at(-1)!;
  const stepMs = bars.length >= 2 ? bars[1]!.t - bars[0]!.t : LEVEL_FRAME_MS[frame];

  let all: readonly Level[] = [];
  if (stepMs >= LEVEL_FRAME_MS[frame] * 0.8) {
    const res = frameLevels(bars, frame, last.t + LEVEL_FRAME_MS[frame]);
    if (res.state === 'ok') all = res.levels;
  } else {
    const rule = LEVEL_RULES['1h'];
    const win = 4;
    const tol = toleranceOf(bars, last.c, rule);
    const turns = turnsOf(bars, win).sort((a, b) => a.price - b.price || a.i - b.i);
    const built: Level[] = [];
    let band: Turn[] = [];
    const flush = () => {
      const sortedByIdx = [...band].sort((a, b) => a.i - b.i);
      const touches: Turn[] = [];
      for (const turn of sortedByIdx) {
        const prev = touches.at(-1);
        if (prev && turn.i - prev.i < win) continue;
        touches.push(turn);
      }
      if (touches.length >= 2) {
        const prices = touches.map((x) => x.price).sort((a, b) => a - b);
        const mid = Math.floor(prices.length / 2);
        const med = prices.length % 2 ? prices[mid]! : (prices[mid - 1]! + prices[mid]!) / 2;
        built.push({
          price: med,
          low: prices[0]!,
          high: prices.at(-1)!,
          touches: touches.length,
          highs: touches.filter((x) => x.kind === 'high').length,
          lows: touches.filter((x) => x.kind === 'low').length,
          first: touches[0]!.t,
          last: touches.at(-1)!.t,
          frames: [frame],
        });
      }
      band = [];
    };
    for (const turn of turns) {
      if (band.length && turn.price - band[0]!.price > 2 * tol) flush();
      band.push(turn);
    }
    flush();
    all = built;
  }

  const near = levelsNear(all, last.c, { each: 3, withinPct: 14 });
  return [...near.above, ...near.below].slice(0, 6);
}

export function initTrainerSession(input: Readonly<{
  coin: string;
  candles: readonly Candle[];
  startCursor?: number;
  startEquityUsd?: number;
  costs?: Costs;
}>): TrainerState {
  const sorted = [...input.candles].filter((c) => positive(c[4])).sort((a, b) => a[0] - b[0]);
  const minCur = Math.min(Math.max(0, sorted.length - 1), TRAINER_MIN_WARMUP);
  const startCursor =
    input.startCursor !== undefined
      ? Math.min(Math.max(minCur, Math.floor(input.startCursor)), Math.max(0, sorted.length - 1))
      : minCur;
  const startEquityUsd = positive(input.startEquityUsd) ? input.startEquityUsd : TRAINER_DEFAULT_EQUITY;
  const t0 = sorted[startCursor]?.[0] ?? 0;
  return {
    coin: input.coin,
    candles: sorted,
    cursor: startCursor,
    startCursor,
    startEquityUsd,
    cashUsd: startEquityUsd,
    costs: input.costs ?? DEFAULT_COSTS,
    position: null,
    trades: [],
    equityCurve: t0 > 0 ? [{ t: t0, equity: startEquityUsd }] : [],
  };
}

export function openTrainerPosition(
  state: TrainerState,
  order: Readonly<{
    side: TrainerSide;
    marginUsd: number;
    leverage: number;
    stopPx?: number | null;
    targetPx?: number | null;
    strategyId?: string | null;
    strategyVersion?: string;
    note?: string;
  }>,
): TrainerState {
  if (state.position) return state;
  const bar = state.candles[state.cursor];
  if (!bar) return state;
  const marginUsd = Math.min(state.cashUsd, Math.max(10, order.marginUsd));
  const leverage = Math.min(50, Math.max(1, Math.round(order.leverage)));
  if (marginUsd < 10) return state;

  const isBuy = order.side === 'long';
  const { fillPx, slipUsdPerCoin } = applySlippage(bar[4], isBuy, state.costs);
  const notionalUsd = marginUsd * leverage;
  const sizeCoins = notionalUsd / fillPx;
  const entryFeeUsd = round2(notionalUsd * takerRate(state.costs));
  const entrySlippageUsd = round2(sizeCoins * slipUsdPerCoin);
  if (marginUsd + entryFeeUsd > state.cashUsd + 0.01) return state;

  // Conservative isolated liquidation buffer (~90% of margin)
  const liqMove = 0.9 / leverage;
  const liquidationPx = isBuy ? Math.max(fillPx * 0.01, fillPx * (1 - liqMove)) : fillPx * (1 + liqMove);

  const stopPx =
    positive(order.stopPx) && (isBuy ? order.stopPx < fillPx : order.stopPx > fillPx) ? order.stopPx : null;
  const targetPx =
    positive(order.targetPx) && (isBuy ? order.targetPx > fillPx : order.targetPx < fillPx) ? order.targetPx : null;

  const pos: TrainerPosition = {
    side: order.side,
    entryPx: fillPx,
    sizeCoins,
    marginUsd,
    leverage,
    notionalUsd: round2(notionalUsd),
    entryFeeUsd,
    entrySlippageUsd,
    stopPx,
    targetPx,
    liquidationPx,
    openedAt: bar[0],
    openedIdx: state.cursor,
    strategyId: order.strategyId ?? null,
    strategyVersion: order.strategyVersion || 'v1.0',
    note: (order.note ?? '').trim().slice(0, 140),
  };

  return {
    ...state,
    cashUsd: round2(state.cashUsd - marginUsd - entryFeeUsd),
    position: pos,
  };
}

function settlePosition(
  state: TrainerState,
  exitRawPx: number,
  closedAt: number,
  reason: TrainerCloseReason,
  applyExitSlip: boolean,
): TrainerState {
  const pos = state.position;
  if (!pos) return state;
  const isLong = pos.side === 'long';
  const dir = isLong ? 1 : -1;
  const slipRes = applyExitSlip ? applySlippage(exitRawPx, !isLong, state.costs) : { fillPx: exitRawPx, slipUsdPerCoin: 0 };
  const exitPx = slipRes.fillPx;
  const grossUsd = round2((exitPx - pos.entryPx) * pos.sizeCoins * dir);
  const exitFeeUsd = round2(Math.abs(exitPx * pos.sizeCoins) * takerRate(state.costs));
  const exitSlipUsd = round2(pos.sizeCoins * slipRes.slipUsdPerCoin);
  const totalFees = round2(pos.entryFeeUsd + exitFeeUsd);
  const totalSlip = round2(pos.entrySlippageUsd + exitSlipUsd);

  // Isolated position cannot lose more than margin (capped at liquidation)
  const rawReturned = pos.marginUsd + grossUsd - exitFeeUsd;
  const returnedCash = reason === 'liquidation' ? 0 : Math.max(0, round2(rawReturned));
  const netUsd = round2(returnedCash - pos.marginUsd - pos.entryFeeUsd);
  const riskUsd = pos.stopPx ? round2(Math.abs(pos.entryPx - pos.stopPx) * pos.sizeCoins) : null;

  const trade: TrainerTrade = {
    id: `${state.coin}:${pos.side}:${pos.openedAt}`,
    coin: state.coin,
    side: pos.side,
    openedAt: pos.openedAt,
    closedAt,
    entryPx: pos.entryPx,
    exitPx,
    sizeCoins: pos.sizeCoins,
    notionalUsd: pos.notionalUsd,
    marginUsd: pos.marginUsd,
    leverage: pos.leverage,
    stopPx: pos.stopPx,
    targetPx: pos.targetPx,
    riskUsd,
    grossUsd,
    feesUsd: totalFees,
    slippageUsd: totalSlip,
    netUsd,
    reason,
    strategyId: pos.strategyId,
    strategyVersion: pos.strategyVersion,
    note: pos.note,
    barsHeld: Math.max(1, state.cursor - pos.openedIdx),
  };

  const nextCash = round2(state.cashUsd + returnedCash);
  return {
    ...state,
    cashUsd: nextCash,
    position: null,
    trades: [...state.trades, trade],
    equityCurve: [...state.equityCurve, { t: closedAt, equity: nextCash }],
  };
}

export function closeTrainerPosition(state: TrainerState, reason: TrainerCloseReason = 'manual'): TrainerState {
  const bar = state.candles[state.cursor];
  if (!bar || !state.position) return state;
  return settlePosition(state, bar[4], bar[0], reason, true);
}

/**
 * Advances replay cursor by `count` bars, checking liquidation -> stop loss -> take profit
 * conservatively on each candle (if both SL and TP fall inside one bar, SL wins).
 */
export function stepTrainer(state: TrainerState, count = 1): TrainerState {
  let cur = state;
  const steps = Math.max(1, Math.floor(count));
  for (let s = 0; s < steps; s += 1) {
    if (cur.cursor >= cur.candles.length - 1) break;
    const nextIdx = cur.cursor + 1;
    const bar = cur.candles[nextIdx]!;
    cur = { ...cur, cursor: nextIdx };

    if (cur.position) {
      const pos = cur.position;
      const isLong = pos.side === 'long';
      const [t, o, h, l] = bar;
      const liqHit = isLong ? l <= pos.liquidationPx : h >= pos.liquidationPx;
      const slHit = pos.stopPx !== null && (isLong ? l <= pos.stopPx : h >= pos.stopPx);
      const tpHit = pos.targetPx !== null && (isLong ? h >= pos.targetPx : l <= pos.targetPx);

      if (liqHit) {
        cur = settlePosition(cur, pos.liquidationPx, t, 'liquidation', false);
      } else if (slHit) {
        const trigger = isLong ? Math.min(o, pos.stopPx!) : Math.max(o, pos.stopPx!);
        cur = settlePosition(cur, trigger, t, 'sl', true);
      } else if (tpHit) {
        const trigger = isLong ? Math.max(o, pos.targetPx!) : Math.min(o, pos.targetPx!);
        cur = settlePosition(cur, trigger, t, 'tp', false);
      } else {
        const eq = trainerEquityNow(cur);
        cur = { ...cur, equityCurve: [...cur.equityCurve, { t, equity: eq }] };
      }
    } else {
      cur = { ...cur, equityCurve: [...cur.equityCurve, { t: bar[0], equity: cur.cashUsd }] };
    }
  }
  return cur;
}

export function trainerSummaryOf(trades: readonly TrainerTrade[], startEquityUsd = TRAINER_DEFAULT_EQUITY): TrainerSummary {
  let wins = 0;
  let winSum = 0;
  let lossSum = 0;
  let netUsd = 0;
  let grossUsd = 0;
  let feesUsd = 0;
  let slippageUsd = 0;
  let rSum = 0;
  let rCount = 0;
  let equity = startEquityUsd;
  let peak = startEquityUsd;
  let maxDrawdownUsd = 0;

  for (const t of trades) {
    netUsd += t.netUsd;
    grossUsd += t.grossUsd;
    feesUsd += t.feesUsd;
    slippageUsd += t.slippageUsd;
    if (t.netUsd > 0) {
      wins += 1;
      winSum += t.netUsd;
    } else if (t.netUsd < 0) {
      lossSum += Math.abs(t.netUsd);
    }
    if (t.riskUsd && t.riskUsd > 0) {
      rSum += t.netUsd / t.riskUsd;
      rCount += 1;
    }
    equity += t.netUsd;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDrawdownUsd) maxDrawdownUsd = dd;
  }

  return {
    trades: trades.length,
    wins,
    winRatePct: trades.length > 0 ? Math.round((wins / trades.length) * 100) : 0,
    netUsd: round2(netUsd),
    grossUsd: round2(grossUsd),
    feesUsd: round2(feesUsd),
    slippageUsd: round2(slippageUsd),
    profitFactor: lossSum > 0 ? round2(winSum / lossSum) : winSum > 0 ? 99 : null,
    maxDrawdownUsd: round2(maxDrawdownUsd),
    avgR: rCount > 0 ? Math.round((rSum / rCount) * 100) / 100 : null,
    equityUsd: round2(equity),
  };
}

export function sanitizeTrainerTrades(raw: unknown): TrainerTrade[] {
  if (!Array.isArray(raw)) return [];
  const out: TrainerTrade[] = [];
  for (const item of raw.slice(-300)) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const side = o.side === 'long' || o.side === 'short' ? o.side : null;
    const reason: TrainerCloseReason =
      o.reason === 'sl' || o.reason === 'tp' || o.reason === 'liquidation' || o.reason === 'end' ? o.reason : 'manual';
    if (
      typeof o.id !== 'string' ||
      typeof o.coin !== 'string' ||
      !side ||
      !finite(o.openedAt) ||
      !finite(o.closedAt) ||
      !positive(o.entryPx) ||
      !positive(o.exitPx) ||
      !positive(o.sizeCoins) ||
      !finite(o.netUsd)
    ) {
      continue;
    }
    out.push({
      id: o.id.slice(0, 64),
      coin: o.coin.slice(0, 32),
      side,
      openedAt: o.openedAt,
      closedAt: o.closedAt,
      entryPx: o.entryPx,
      exitPx: o.exitPx,
      sizeCoins: o.sizeCoins,
      notionalUsd: finite(o.notionalUsd) ? round2(o.notionalUsd) : round2(o.entryPx * o.sizeCoins),
      marginUsd: finite(o.marginUsd) ? round2(o.marginUsd) : round2((o.entryPx * o.sizeCoins) / 5),
      leverage: finite(o.leverage) ? Math.max(1, Math.round(o.leverage)) : 5,
      stopPx: positive(o.stopPx) ? o.stopPx : null,
      targetPx: positive(o.targetPx) ? o.targetPx : null,
      riskUsd: positive(o.riskUsd) ? round2(o.riskUsd) : null,
      grossUsd: finite(o.grossUsd) ? round2(o.grossUsd) : round2(o.netUsd),
      feesUsd: finite(o.feesUsd) ? round2(o.feesUsd) : 0,
      slippageUsd: finite(o.slippageUsd) ? round2(o.slippageUsd) : 0,
      netUsd: round2(o.netUsd),
      reason,
      strategyId: typeof o.strategyId === 'string' && o.strategyId ? o.strategyId.slice(0, 64) : null,
      strategyVersion: typeof o.strategyVersion === 'string' && o.strategyVersion ? o.strategyVersion.slice(0, 12) : 'v1.0',
      note: typeof o.note === 'string' ? o.note.slice(0, 140) : '',
      barsHeld: finite(o.barsHeld) ? Math.max(1, Math.round(o.barsHeld)) : 1,
    });
  }
  return out;
}

// ---------- Historical Custom Strategy Backtester ----------

export type StrategyBacktestTrade = Readonly<{
  side: TrainerSide;
  openedAt: number;
  closedAt: number;
  entryPx: number;
  exitPx: number;
  stopPx: number;
  targetPx: number;
  grossUsd: number;
  feesUsd: number;
  slippageUsd: number;
  netUsd: number;
  rMultiple: number;
  reason: 'tp' | 'sl' | 'timeout' | 'end';
  triggerKind: string;
}>;

export type StrategyBacktestReport = Readonly<{
  simulated: true;
  coin: string;
  interval: string;
  strategyId: string;
  strategyName: string;
  strategyVersion: string;
  from: number;
  to: number;
  barsTested: number;
  riskUsd: number;
  rrTarget: number;
  trades: readonly StrategyBacktestTrade[];
  netUsd: number;
  grossUsd: number;
  feesUsd: number;
  slippageUsd: number;
  winRatePct: number;
  profitFactor: number | null;
  maxDrawdownUsd: number;
  avgR: number | null;
  equityCurve: readonly Readonly<{ t: number; equity: number }>[];
}>;

function atrAt(candles: readonly Candle[], idx: number, period = 14): number {
  const start = Math.max(1, idx - period + 1);
  let sum = 0;
  let n = 0;
  for (let i = start; i <= idx; i += 1) {
    const cur = candles[i]!;
    const prev = candles[i - 1]!;
    const tr = Math.max(cur[2] - cur[3], Math.abs(cur[2] - prev[4]), Math.abs(cur[3] - prev[4]));
    sum += tr;
    n += 1;
  }
  return n > 0 ? sum / n : Math.max(0.0001, candles[idx]![4] * 0.005);
}

/**
 * Deterministic, zero-lookahead historical simulation of a custom `UserStrategy`
 * over Hyperliquid candles, charging exact Hyperliquid + RXN taker fees and slippage.
 * Conservative OHLC tie-break: if both SL and TP occur within the same bar, SL executes first.
 */
export function backtestUserStrategy(input: Readonly<{
  strategy: UserStrategy;
  coin: string;
  interval: string;
  candles: readonly Candle[];
  volume24hUsd?: number;
  fundingHourly?: number | null;
  riskUsd?: number;
  rrTarget?: number;
  maxHoldBars?: number;
  costs?: Costs;
}>): StrategyBacktestReport {
  const candles = [...input.candles].filter((c) => positive(c[4])).sort((a, b) => a[0] - b[0]);
  const costs = input.costs ?? DEFAULT_COSTS;
  const riskUsd = positive(input.riskUsd) ? input.riskUsd : 100;
  const rrTarget = positive(input.rrTarget) ? Math.min(6, Math.max(1, input.rrTarget)) : 2;
  const maxHoldBars = positive(input.maxHoldBars) ? Math.min(200, Math.max(6, Math.round(input.maxHoldBars))) : 48;
  const volUsd = positive(input.volume24hUsd) ? input.volume24hUsd : 25_000_000;
  const funding = finite(input.fundingHourly) ? input.fundingHourly : 0.0001;

  const warmup = Math.min(Math.max(48, Math.floor(candles.length * 0.2)), Math.max(0, candles.length - 1));
  const trades: StrategyBacktestTrade[] = [];
  const equityCurve: { t: number; equity: number }[] = [];
  let equity = 0;
  let peak = 0;
  let maxDrawdownUsd = 0;

  if (candles.length > 0) {
    equityCurve.push({ t: candles[warmup]?.[0] ?? candles[0]![0], equity: 0 });
  }

  let open: {
    side: TrainerSide;
    openedAt: number;
    openedIdx: number;
    entryPx: number;
    stopPx: number;
    targetPx: number;
    sizeCoins: number;
    entryFee: number;
    entrySlip: number;
    triggerKind: string;
  } | null = null;

  let cooldownUntil = warmup;
  // Precompute rolling stride to stay fast even on 2000+ candles (~15ms total)
  const evalStride = candles.length > 600 ? 2 : 1;

  for (let i = warmup; i < candles.length; i += 1) {
    const bar = candles[i]!;
    const [t, o, h, l, c] = bar;

    // 1. Manage open position first (conservative SL before TP)
    if (open) {
      const isLong = open.side === 'long';
      const slHit = isLong ? l <= open.stopPx : h >= open.stopPx;
      const tpHit = isLong ? h >= open.targetPx : l <= open.targetPx;
      const timedOut = i - open.openedIdx >= maxHoldBars;
      const atEnd = i === candles.length - 1;

      if (slHit || tpHit || timedOut || atEnd) {
        const reason: 'tp' | 'sl' | 'timeout' | 'end' = slHit ? 'sl' : tpHit ? 'tp' : timedOut ? 'timeout' : 'end';
        const rawExit =
          reason === 'sl'
            ? isLong
              ? Math.min(o, open.stopPx)
              : Math.max(o, open.stopPx)
            : reason === 'tp'
              ? isLong
                ? Math.max(o, open.targetPx)
                : Math.min(o, open.targetPx)
              : c;
        const exitSlipRes = reason === 'tp' ? { fillPx: rawExit, slipUsdPerCoin: 0 } : applySlippage(rawExit, !isLong, costs);
        const exitPx = exitSlipRes.fillPx;
        const dir = isLong ? 1 : -1;
        const grossUsd = round2((exitPx - open.entryPx) * open.sizeCoins * dir);
        const exitFee = round2(Math.abs(exitPx * open.sizeCoins) * takerRate(costs));
        const exitSlip = round2(open.sizeCoins * exitSlipRes.slipUsdPerCoin);
        const feesUsd = round2(open.entryFee + exitFee);
        const slippageUsd = round2(open.entrySlip + exitSlip);
        const netUsd = round2(grossUsd - feesUsd);
        const rMultiple = Math.round((netUsd / riskUsd) * 100) / 100;

        trades.push({
          side: open.side,
          openedAt: open.openedAt,
          closedAt: t,
          entryPx: open.entryPx,
          exitPx,
          stopPx: open.stopPx,
          targetPx: open.targetPx,
          grossUsd,
          feesUsd,
          slippageUsd,
          netUsd,
          rMultiple,
          reason,
          triggerKind: open.triggerKind,
        });
        equity = round2(equity + netUsd);
        if (equity > peak) peak = equity;
        if (peak - equity > maxDrawdownUsd) maxDrawdownUsd = round2(peak - equity);
        equityCurve.push({ t, equity });
        open = null;
        cooldownUntil = i + 3;
      }
      continue;
    }

    if (i < cooldownUntil || (i - warmup) % evalStride !== 0 || i >= candles.length - 2) continue;

    // 2. Evaluate strategy strictly from past candles `candles[start..i]` (zero lookahead!)
    const winStart = Math.max(0, i - 140);
    const past = candles.slice(winStart, i + 1);
    const atr = atrAt(candles, i, 14);
    const natrPct = c > 0 ? (atr / c) * 100 : 0.4;

    // 5-bar recent turnover vs prior 24-bar average -> burst multiple
    let avgVol = 0;
    const volLook = Math.min(24, past.length - 1);
    for (let k = past.length - 1 - volLook; k < past.length - 1; k += 1) avgVol += past[k]![5];
    avgVol = volLook > 0 ? avgVol / volLook : 1;
    const burst = avgVol > 0 ? bar[5] / avgVol : 1;

    // Past 24-bar range position (0..1)
    let hi = h;
    let lo = l;
    const rStart = Math.max(0, past.length - 24);
    for (let k = rStart; k < past.length; k += 1) {
      if (past[k]![2] > hi) hi = past[k]![2];
      if (past[k]![3] < lo) lo = past[k]![3];
    }
    const rangePos = hi > lo ? (c - lo) / (hi - lo) : 0.5;
    const distToHighPct = c > 0 ? ((hi - c) / c) * 100 : 2;
    const distToLowPct = c > 0 ? ((c - lo) / c) * 100 : 2;
    const nearDist = Math.min(distToHighPct, distToLowPct);
    const nearPx = distToHighPct <= distToLowPct ? hi : lo;
    const nearLevel: NearLevel | null =
      nearDist <= 2.5
        ? {
            pct: nearDist,
            side: nearDist < 0.08 ? 'at' : nearPx > c ? 'above' : 'below',
            price: nearPx,
            low: nearPx * 0.9985,
            high: nearPx * 1.0015,
            touches: 3,
          }
        : null;

    const regime = coinRegimeOf(past, c, natrPct, funding, volUsd, burst);
    const formations = detectFormations(past, { price: c, volume: volUsd, burst, nearLevel, natr: natrPct }, regime);

    const syntheticRow: ProRow = {
      coin: input.coin,
      symbol: input.coin,
      name: input.coin,
      cls: 'crypto',
      price: c,
      szDecimals: 2,
      maxLeverage: 20,
      change5m: null,
      change1h: null,
      change24h: past[0]![4] > 0 ? ((c - past[0]![4]) / past[0]![4]) * 100 : 0,
      refMove: null,
      volume: volUsd,
      openInterest: volUsd * 0.5,
      oiChange: null,
      funding,
      fundingYear: funding * 24 * 365,
      squeeze: null,
      natr: natrPct,
      burst,
      trades: 500,
      corrBtc: null,
      rsVsBtc: null,
      rangePos,
      dayHigh: hi,
      dayLow: lo,
      avgVol5mUsd: volUsd / 288,
      spark: [],
      nearLevel,
      inPlay: 50,
      listedAt: null,
      fresh: false,
      favourite: false,
      pinned: false,
    };

    const evalRes = evaluateStrategy(input.strategy, syntheticRow, regime, formations);
    if (!evalRes.fullMatch) continue;

    // Derive entry side and structural stop strictly from observable past signals
    const topForm = formations[0] ?? null;
    let side: TrainerSide;
    if (topForm?.side === 'up') side = 'long';
    else if (topForm?.side === 'down') side = 'short';
    else if (regime.kind === 'trend_up') side = 'long';
    else if (regime.kind === 'trend_down') side = 'short';
    else if (regime.kind === 'range_grid') side = rangePos <= 0.4 ? 'long' : rangePos >= 0.6 ? 'short' : 'long';
    else side = c >= o ? 'long' : 'short';

    const isLong = side === 'long';
    const { fillPx, slipUsdPerCoin } = applySlippage(c, isLong, costs);
    let stopDist = atr * 1.5;
    if (input.strategy.risk.stopRule === 'invalidation' && topForm && positive(topForm.invalidationPx)) {
      const invDist = isLong ? fillPx - topForm.invalidationPx : topForm.invalidationPx - fillPx;
      if (invDist > fillPx * 0.002 && invDist < fillPx * 0.08) stopDist = invDist;
    } else if (input.strategy.risk.stopRule === 'level' && nearLevel) {
      const lvlDist = Math.abs(fillPx - nearLevel.price) + atr * 0.5;
      if (lvlDist > fillPx * 0.002 && lvlDist < fillPx * 0.08) stopDist = lvlDist;
    }
    stopDist = Math.max(fillPx * 0.003, Math.min(fillPx * 0.08, stopDist));

    const stopPx = isLong ? fillPx - stopDist : fillPx + stopDist;
    const targetPx = isLong ? fillPx + stopDist * rrTarget : fillPx - stopDist * rrTarget;
    const sizeCoins = riskUsd / stopDist;
    const entryFee = round2(fillPx * sizeCoins * takerRate(costs));
    const entrySlip = round2(sizeCoins * slipUsdPerCoin);

    open = {
      side,
      openedAt: t,
      openedIdx: i,
      entryPx: fillPx,
      stopPx,
      targetPx,
      sizeCoins,
      entryFee,
      entrySlip,
      triggerKind: topForm?.kind ?? regime.kind,
    };
  }

  let wins = 0;
  let winSum = 0;
  let lossSum = 0;
  let netUsd = 0;
  let grossUsd = 0;
  let feesUsd = 0;
  let slippageUsd = 0;
  let rSum = 0;
  for (const tr of trades) {
    netUsd += tr.netUsd;
    grossUsd += tr.grossUsd;
    feesUsd += tr.feesUsd;
    slippageUsd += tr.slippageUsd;
    rSum += tr.rMultiple;
    if (tr.netUsd > 0) {
      wins += 1;
      winSum += tr.netUsd;
    } else if (tr.netUsd < 0) {
      lossSum += Math.abs(tr.netUsd);
    }
  }

  return {
    simulated: true,
    coin: input.coin,
    interval: input.interval,
    strategyId: input.strategy.id,
    strategyName: input.strategy.name,
    strategyVersion: input.strategy.version,
    from: candles[warmup]?.[0] ?? 0,
    to: candles.at(-1)?.[0] ?? 0,
    barsTested: Math.max(0, candles.length - warmup),
    riskUsd,
    rrTarget,
    trades,
    netUsd: round2(netUsd),
    grossUsd: round2(grossUsd),
    feesUsd: round2(feesUsd),
    slippageUsd: round2(slippageUsd),
    winRatePct: trades.length > 0 ? Math.round((wins / trades.length) * 100) : 0,
    profitFactor: lossSum > 0 ? round2(winSum / lossSum) : winSum > 0 ? 99 : null,
    maxDrawdownUsd: round2(maxDrawdownUsd),
    avgR: trades.length > 0 ? Math.round((rSum / trades.length) * 100) / 100 : null,
    equityCurve,
  };
}
