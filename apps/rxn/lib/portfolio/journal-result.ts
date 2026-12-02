/**
 * The words of the trader journal that depend on how much of the account was read: a closed trade's result in
 * parts, and whether the week's plan verdicts are final. Every figure is the engine's; this only picks the sentence.
 *
 * Pure: tested by `journal-result.test.mjs`. Relative imports only.
 */

import type { DayOffset } from '../../engine/day-limit.ts';
import { planBreaks, weekBounds } from '../../engine/plan.ts';
import { inWeek, ownFundingKnown, type JournalRow } from '../../engine/trade-journal.ts';
import type { JournalTrade } from '../../engine/journal-trades.ts';
import type { FundingState } from './trader-journal.ts';
import { fundingWhole } from './funding-whole.ts';

export { fundingWhole };
import { usdWord } from './view.ts';

/**
 * Which sentence a closed trade's result takes. Each is whole on its own — the funding's slot never takes another
 * phrase, so no language says «funding» twice:
 * - `funded` — every hour of it was read, or it held none (`fundingWhole`): «PnL · fees · funding +$0.12»;
 * - `hip3` — a HIP-3 market, whose hours `userFunding` is not known to give: funding not counted there;
 * - `reading` — its hours are still being read;
 * - `unread` — its hours did not load this visit.
 */
export type ResultWords = 'funded' | 'hip3' | 'reading' | 'unread';

export function resultWords(trade: Pick<JournalTrade, 'id' | 'coin' | 'openedAt' | 'closedAt'>, funded: ReadonlySet<string>, state: FundingState, known: (coin: string) => boolean = ownFundingKnown): ResultWords {
  if (fundingWhole(trade, funded)) return 'funded';
  if (!known(trade.coin)) return 'hip3';
  return state === 'reading' ? 'reading' : 'unread';
}

type Say = (key: `resultLine.${ResultWords}`, values: Record<string, string>) => string;

/** A closed trade's result in parts, in the language of `t`: PnL, both fees, and its funding or why there is none. */
export function resultLine(t: Say, trade: Pick<JournalTrade, 'id' | 'coin' | 'openedAt' | 'closedAt' | 'closedPnl' | 'feeHyperliquid' | 'feeRyntra' | 'funding'>, funded: ReadonlySet<string>, state: FundingState, known?: (coin: string) => boolean): string {
  const words = resultWords(trade, funded, state, known);
  return t(`resultLine.${words}`, {
    pnl: usdWord(trade.closedPnl, { sign: true }),
    fees: usdWord(-(trade.feeHyperliquid + trade.feeRyntra), { sign: true }),
    funding: usdWord(trade.funding, { sign: true }),
  });
}

/**
 * Whether a closed trade's verdict against its plan waits for its funding: only one the funding could still turn. A plan
 * broken by the loss (`PLAN.brokenLoss`) stands on the result after funding, so until those hours are read it could turn
 * either way; a plan broken by the size — the position grew past the plan's (`ADDED`, `engine/plan.ts` `planBreaks`) — is
 * broken whatever the funding, and stands at once. A HIP-3 trade is not waited for: its hours are never read. Pure.
 */
export function verdictWaits(row: JournalRow, funded: ReadonlySet<string>, known: (coin: string) => boolean = ownFundingKnown): boolean {
  const { entry, trade } = row;
  if (!entry.plan || trade.closedAt === null || fundingWhole(trade, funded) || !known(trade.coin)) return false;
  return !planBreaks(entry.plan, trade).includes('ADDED');
}

/**
 * Whether «Plan kept» and «Plan broken» may be shown as a verdict: no closed trade of the week with a plan still waits for
 * funding being read (`verdictWaits`), so a verdict shown never turns once it is. Pure.
 */
export function planVerdictSettled(rows: readonly JournalRow[], funded: ReadonlySet<string>, state: FundingState, now: number, offset: DayOffset, known: (coin: string) => boolean = ownFundingKnown): boolean {
  if (state !== 'reading') return true;
  const week = weekBounds(now, offset);
  return rows.every((row) => !inWeek(row.trade, week) || !verdictWaits(row, funded, known));
}
