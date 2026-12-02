/**
 * A copy of a bot as a grid the person starts: the bot's own rule laid at the price now — its side, its range as the same
 * shares under and over the price, its lines and their spacing, whether its range moves — with the figures that are the
 * person's own: the money in it, the loss it stops at, and its leverage up to the bot's own (`engine/copy-limits.ts`).
 * What it comes to, and every refusal, is the new grid's own (`lib/bots/grid-new.ts` `newGridOf`): a copy is held to the same limits as
 * any grid in the tab.
 *
 * - **What a copy starts with** (`copyStart`): a quarter of what is free, $1 000 at most (nothing free — nothing; not
 *   read yet — $1 000) — and a fifth of that as its loss limit, a dollar at least. The person changes both; nothing else
 *   of the rule but the leverage, which the person may only lower.
 * - **What its loss limit does** (`copyLossWords`): a grid that leads its range closes what it holds at its loss limit;
 *   one that does not — the bot's rule stops at its ends, or the build's grid does not lead ranges — takes its orders
 *   off there and leaves what it holds open with its stops. The words say which, never more than it does.
 * - **RXN's part of a paper fee** (`practicePairs`): the pairs of rates Demo charges a fill — Hyperliquid's and RXN's —
 *   so the engine can tell RXN's part of each paper fee (`engine/copy-share.ts` `rxnPartMicro`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { copyLeverageOf } from '../../engine/copy-limits.ts';
import type { RatePair } from '../../engine/copy-share.ts';
import { wirePrice, HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import type { NewGridFields } from '../bots/grid-new.ts';
import { HYPERLIQUID_BASE_MAKER_RATE, RXN_PRACTICE_ALGO_RATE, RXN_PRACTICE_RATE } from '../practice/rules.ts';
import type { BotRule } from './bots.ts';

/** The money a copy starts with: a quarter of what is free, at most this much. */
export const COPY_START = { freeShare: 0.25, maxUsd: 1_000, lossShare: 0.2, minLossUsd: 1 } as const;

/** What the person sets: the money in the copy and the loss it stops at, dollars as typed, and its leverage (none — the bot's own). */
export type CopyInputs = Readonly<{ investment: string; maxLoss: string; leverage?: number | null }>;

/** The figures a copy's window opens with, from what is free (null — not read: $1 000 is counted on). */
export function copyStart(free: number | null): Readonly<{ investment: number; maxLoss: number }> {
  const room = free === null || !Number.isFinite(free) ? COPY_START.maxUsd : Math.floor(Math.max(0, free) * COPY_START.freeShare);
  const investment = Math.max(0, Math.min(COPY_START.maxUsd, room));
  return { investment, maxLoss: Math.max(COPY_START.minLossUsd, Math.round(investment * COPY_START.lossShare)) };
}

/**
 * The bot's rule at the price now as the new grid's fields: its range on the market's tick, its lines, spacing and side,
 * the leverage the person picked — never above the bot's own nor the market's maximum — its moving range where
 * `canFollow` (Demo always; with real money where the build's grid leads its range) — and the person's own money and
 * loss limit, always a stop of their own.
 */
export function copyFields(rule: BotRule, market: Readonly<{ price: number; szDecimals: number; maxLeverage: number }>, inputs: CopyInputs, canFollow: boolean): NewGridFields {
  const lower = market.price > 0 ? wirePrice(market.price * (1 - rule.below), market.szDecimals) : '';
  const upper = market.price > 0 ? wirePrice(market.price * (1 + rule.above), market.szDecimals) : '';
  return {
    side: rule.side,
    preset: null,
    lower,
    upper,
    lines: rule.lines,
    spacing: rule.spacing,
    investment: inputs.investment,
    leverage: copyLeverageOf(inputs.leverage ?? null, rule.leverage, market.maxLeverage),
    follow: rule.follows && canFollow,
    stopLoss: true,
    maxLoss: inputs.maxLoss,
  };
}

/** The pairs of rates a paper fill is charged: a grid's resting order, an order that rests without being an algorithm's, one that takes. */
export function practicePairs(): readonly RatePair[] {
  return [
    { total: HYPERLIQUID_BASE_MAKER_RATE + RXN_PRACTICE_ALGO_RATE, rxn: RXN_PRACTICE_ALGO_RATE },
    { total: HYPERLIQUID_BASE_MAKER_RATE + RXN_PRACTICE_RATE, rxn: RXN_PRACTICE_RATE },
    { total: HYPERLIQUID_BASE_TAKER_RATE + RXN_PRACTICE_RATE, rxn: RXN_PRACTICE_RATE },
  ];
}

/** The words of a copy's loss limit: whether the grid it starts leads its range — then it closes what it holds there. */
export const copyLossWords = (rule: Pick<BotRule, 'follows'>, canFollow: boolean): 'lossCloses' | 'lossKeeps' => (rule.follows && canFollow ? 'lossCloses' : 'lossKeeps');
