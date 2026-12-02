/**
 * Strategy → Bot draft bridge: maps a backtested or rehearsed user strategy into a pre-filled
 * Grid or DCA bot builder URL (never auto-submitting orders — the trader reviews and confirms
 * every parameter inside their signed risk mandate).
 *
 * Pure module with relative imports only (`node --test` runnable).
 */

import type { UserStrategy } from './strategies.ts';

export type BotTargetKind = 'grid' | 'dca';
export type DcaDraftPreset = 'daily' | 'dips' | 'weekly';

export type StrategyBotDraft = Readonly<{
  kind: BotTargetKind;
  path: '/bots/new/grid' | '/bots/new/dca';
  coin: string;
  strategyLabel: string;
  side: 'long' | 'short';
  gridPreset: 'week' | 'month' | 'quarter' | null;
  lower: number | null;
  upper: number | null;
  follow: boolean;
  leverage: number;
  investmentUsd: number;
  maxLossUsd: number;
  dcaPreset: DcaDraftPreset;
  dcaAmountUsd: number;
}>;

export type StrategyBotInput = Readonly<{
  coin: string;
  strategy?: UserStrategy | null;
  strategyName?: string | null;
  riskUsd?: number | null;
  channelLow?: number | null;
  channelHigh?: number | null;
}>;

function cleanCoin(raw: string): string {
  const c = raw.trim().replace(/[^A-Za-z0-9:_-]/g, '').slice(0, 24);
  return c || 'BTC';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function finitePos(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

/**
 * Computes a conservative, review-ready Grid or DCA draft from a user strategy and risk budget.
 */
export function strategyToBotDraft(input: StrategyBotInput): StrategyBotDraft {
  const coin = cleanCoin(input.coin);
  const strat = input.strategy ?? null;
  const rawLabel = (input.strategyName?.trim() || (strat ? `${strat.name} ${strat.version}` : '')).slice(0, 64);
  const strategyLabel = rawLabel || `${coin} strategy`;

  const riskUsd = Math.round(clamp(finitePos(input.riskUsd) ? input.riskUsd : 100, 10, 2_500));
  const hasChannel =
    finitePos(input.channelLow) &&
    finitePos(input.channelHigh) &&
    input.channelHigh > input.channelLow * 1.003;

  const regimes = strat?.entry.allowedRegimes ?? [];
  const formations = strat?.entry.requiredFormations ?? [];
  const shortOnly = regimes.length > 0 && regimes.every((r) => r === 'trend_down');
  const rangeBias = strat?.style === 'bots' || regimes.includes('range_grid') || formations.includes('grid_channel') || hasChannel;

  const kind: BotTargetKind = !rangeBias && !shortOnly && strat?.style === 'plan' ? 'dca' : 'grid';
  const side: 'long' | 'short' = shortOnly ? 'short' : 'long';
  const follow = hasChannel ? false : strat?.style !== 'bots' || regimes.includes('trend_up') || regimes.includes('trend_down');
  const leverage = strat?.style === 'scalper' ? 3 : 2;
  const investmentUsd = Math.round(clamp(riskUsd * 4, 100, 2_000));
  const dcaPreset: DcaDraftPreset =
    formations.includes('sweep_low') || formations.includes('level_retest') ? 'dips' : 'daily';
  const dcaAmountUsd = Math.round(clamp(riskUsd / 2, 10, 200));

  return {
    kind,
    path: kind === 'dca' ? '/bots/new/dca' : '/bots/new/grid',
    coin,
    strategyLabel,
    side,
    gridPreset: hasChannel ? null : 'month',
    lower: hasChannel ? Number(input.channelLow!.toPrecision(6)) : null,
    upper: hasChannel ? Number(input.channelHigh!.toPrecision(6)) : null,
    follow,
    leverage,
    investmentUsd,
    maxLossUsd: riskUsd,
    dcaPreset,
    dcaAmountUsd,
  };
}

/**
 * Serializes a strategy bot draft into a clean `/bots/new/grid?...` or `/bots/new/dca?...` URL.
 */
export function strategyToBotHref(draft: StrategyBotDraft): string {
  const qs = new URLSearchParams();
  qs.set('coin', draft.coin);
  if (draft.kind === 'dca') {
    qs.set('preset', draft.dcaPreset);
    qs.set('amount', String(draft.dcaAmountUsd));
  } else {
    qs.set('side', draft.side);
    if (draft.lower !== null && draft.upper !== null) {
      qs.set('lower', String(draft.lower));
      qs.set('upper', String(draft.upper));
    } else if (draft.gridPreset) {
      qs.set('preset', draft.gridPreset);
    }
    qs.set('follow', draft.follow ? '1' : '0');
    qs.set('leverage', String(draft.leverage));
    qs.set('investment', String(draft.investmentUsd));
    qs.set('maxLoss', String(draft.maxLossUsd));
  }
  qs.set('fromStrategy', draft.strategyLabel);
  return `${draft.path}?${qs.toString()}`;
}

export type ParsedStrategyBotParams = Readonly<{
  fromStrategy: string | null;
  maxLoss: string;
  dcaPreset: DcaDraftPreset | null;
  dcaAmount: string;
}>;

const VALID_DCA_PRESETS = new Set<string>(['daily', 'dips', 'weekly']);

/**
 * Safely parses optional strategy-bridge query parameters on `/bots/new/grid` and `/bots/new/dca`.
 */
export function parseStrategyBotParams(params: Pick<URLSearchParams, 'get'> | null | undefined): ParsedStrategyBotParams {
  const rawStrat = params?.get('fromStrategy')?.replace(/\s+/g, ' ').trim().slice(0, 64) ?? '';
  const rawMaxLoss = params?.get('maxLoss')?.trim() ?? '';
  const maxLoss = /^\d+(\.\d{1,2})?$/.test(rawMaxLoss) && Number(rawMaxLoss) > 0 ? rawMaxLoss : '';
  const rawPreset = params?.get('preset')?.trim() ?? '';
  const dcaPreset = VALID_DCA_PRESETS.has(rawPreset) ? (rawPreset as DcaDraftPreset) : null;
  const rawAmount = params?.get('amount')?.trim() ?? '';
  const dcaAmount = /^\d+(\.\d{1,2})?$/.test(rawAmount) && Number(rawAmount) >= 10 ? rawAmount : '';
  return {
    fromStrategy: rawStrat || null,
    maxLoss,
    dcaPreset,
    dcaAmount,
  };
}
