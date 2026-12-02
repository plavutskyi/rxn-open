/**
 * The trader journal's one rule on a trade's funding that the list, the opened entry and the week share.
 *
 * Pure. Relative imports only.
 */

import type { JournalTrade } from '../../engine/journal-trades.ts';

/**
 * Whether a trade's result carries all its funding: every hour of it was read (`funded`), or it held no hour at all —
 * opened and closed in the same moment, with no funding to read and none to miss.
 */
export function fundingWhole(trade: Pick<JournalTrade, 'id' | 'openedAt' | 'closedAt'>, funded: ReadonlySet<string>): boolean {
  return funded.has(trade.id) || (trade.closedAt !== null && trade.closedAt <= trade.openedAt);
}
