/**
 * The new market maker on one screen: the person's few choices made into the terms the server's key signs for
 * (`engine/server-bots.ts` `ServerMmTerms`) and the figures said before the wallet is asked — its band, each order, the
 * most it can lose to the cent, the margin it needs, and what $100 000 of volume costs in fees at Hyperliquid's base
 * rate. The simple layer is what it may hold and where its orders rest; every other number has a default the full
 * layer shows.
 *
 * - **Its loss limit** is the engine's (`engine/server-mm.ts` `serverMmLossLimit`): its worst case with a tenth over it
 *   and the server's reserve for a gap on top, to the cent, at least a twentieth of all it may hold. Over the beta's $100:
 *   refused here, before any signature.
 * - **Each order** is a fifth of what it may hold, at least $11 (so it stays over Hyperliquid's $10 as the price moves)
 *   and at most $500.
 * - **The fees** are arithmetic on the rates, not a forecast (`mmFeePerMillion`): what its inventory makes or loses is
 *   apart, and only its fills say it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { mmBand, mmFeePerMillion, MM_OFFSETS, MM_START, type MmBias } from '../../engine/bots/mm.ts';
import { SERVER_LIMITS, type ServerMmTerms } from '../../engine/server-bots.ts';
import { SERVER_MM_RATES, serverMmCheck, serverMmLossLimit, serverMmMargin, type ServerMmProblem } from '../../engine/server-mm.ts';

/** What it may hold, as the page offers it, dollars. */
export const MM_BUDGETS = [100, 250, 500] as const;
/** Where its orders rest: at the best price, close to the middle, a step wider — basis points from the middle. */
export const MM_NEAR = { touch: MM_OFFSETS[0], close: MM_OFFSETS[1], wide: MM_OFFSETS[2] } as const;
export type MmNear = keyof typeof MM_NEAR;
export const MM_NEAR_IDS = Object.keys(MM_NEAR) as MmNear[];

/** The rates its worst case and its fees are counted at: the engine's (`SERVER_MM_RATES`), Hyperliquid's base tier. */
export const MM_RATES = SERVER_MM_RATES;

export type NewMmFields = Readonly<{
  /** What it may hold, dollars, as typed. */
  budget: string;
  near: MmNear;
  /** Each side of its band, percent, as typed. */
  widthPct: string;
  /** Each order, dollars, as typed; empty — a fifth of what it may hold. */
  quote: string;
  bias: MmBias;
  /** The move that pauses it, percent, as typed. */
  pausePct: string;
  /** A volume target, dollars, as typed; empty — none. */
  target: string;
  leverage: 1 | 2;
}>;

export const NEW_MM: NewMmFields = { budget: String(MM_BUDGETS[1]), near: 'touch', widthPct: String(MM_START.band * 100), quote: '', bias: 'neutral', pausePct: String(MM_START.pauseBps / 100), target: '', leverage: 1 };

export type NewMmInput = Readonly<{
  coin: string;
  price: number | null;
  szDecimals: number;
  /** The funding rate an hour on its market now: against it either way in its worst case. */
  fundingPerHour: number;
  /** When the server's key for the account stops being taken, as the page knows it. */
  keyUntil: number;
  now: number;
}>;

export type NewMmProblem = ServerMmProblem;

export type NewMm = Readonly<{
  /** What the wallet signs; null while there is a problem. */
  terms: ServerMmTerms | null;
  problem: NewMmProblem | null;
  lower: number | null;
  upper: number | null;
  quoteUsd: number | null;
  /** The most it can lose, to the cent: its loss limit. */
  lossUsd: number | null;
  /** All it may hold at the top of its band, and the margin it needs at its leverage. */
  notionalUsd: number | null;
  marginUsd: number | null;
  /** What $100 000 of its volume costs in fees at the base rate. */
  feesPer100k: number;
}>;

const num = (text: string): number | null => {
  const v = Number(String(text).replace(',', '.').trim());
  return text.trim() !== '' && Number.isFinite(v) ? v : null;
};

/** Each order when the person typed none: a fifth of what it may hold, $11 to $500, whole dollars. */
export const quoteOf = (budget: number): number => Math.min(500, Math.max(11, Math.round(budget / 5)));

/** The person's choices as the server would take them, and the figures the page says before anything is signed. */
export function newMmOf(fields: NewMmFields, input: NewMmInput): NewMm {
  const feesPer100k = mmFeePerMillion(MM_RATES.makerRate, MM_RATES.rxnRate) / 10;
  const none = (problem: NewMmProblem, part: Partial<NewMm> = {}): NewMm => ({ terms: null, problem, lower: null, upper: null, quoteUsd: null, lossUsd: null, notionalUsd: null, marginUsd: null, feesPer100k, ...part });
  const budget = num(fields.budget);
  if (budget === null || !(budget > 0)) return none('AMOUNT');
  if (input.price === null || !(input.price > 0)) return none('NO_PRICE');
  const width = num(fields.widthPct);
  if (width === null) return none('BAND');
  const typed = num(fields.quote);
  const quoteUsd = typed ?? quoteOf(budget);
  const pause = num(fields.pausePct);
  const target = fields.target.trim() === '' ? 0 : num(fields.target);
  if (pause === null) return none('PAUSE');
  if (target === null) return none('VOLUME');
  const band = mmBand(input.price, width / 100, input.szDecimals);
  const draft: ServerMmTerms = {
    coin: input.coin,
    quoteUsd,
    maxInventoryUsd: budget,
    lower: band.lower,
    upper: band.upper,
    offsetBps: MM_NEAR[fields.near],
    bias: fields.bias,
    pauseBps: Math.round(pause * 100),
    volumeUsd: target,
    leverage: fields.leverage,
    maxLossUsd: SERVER_LIMITS.maxLossUsd,
  };
  const at = { price: input.price, szDecimals: input.szDecimals, rates: { entryRate: MM_RATES.entryRate, exitRate: MM_RATES.exitRate, fundingPerHour: input.fundingPerHour }, keyUntil: input.keyUntil, now: input.now };
  const first = serverMmCheck(draft, at);
  const part = { lower: band.lower, upper: band.upper, quoteUsd };
  if (!first.ok) return none(first.problem, part);
  /* The engine's loss limit and margin (`serverMmLossLimit`, `serverMmMargin`). */
  const lossUsd = serverMmLossLimit(first.worstUsd, first.notionalUsd);
  const figures = { ...part, lossUsd, notionalUsd: first.notionalUsd, marginUsd: serverMmMargin(first.notionalUsd, fields.leverage) };
  if (lossUsd > SERVER_LIMITS.maxLossUsd) return none('LOSS', figures);
  const terms: ServerMmTerms = { ...draft, maxLossUsd: lossUsd };
  const checked = serverMmCheck(terms, at);
  if (!checked.ok) return none(checked.problem, figures);
  return { terms, problem: null, ...figures, feesPer100k };
}
