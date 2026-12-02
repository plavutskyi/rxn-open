/**
 * Payouts out of the prize fund — each a transfer from the code owner's wallet, signed in that wallet and
 * written here after it went: when (ms), how much (micro-USDC), the transaction, what it was for. No page and no request
 * changes this list; a change is a commit. Nothing here pays: the fund counts what came in less what is written here
 * (`engine/prize-fund.ts`).
 *
 * Pure. Relative imports only.
 */

import type { FundPayout } from '../../engine/prize-fund.ts';

export const FUND_PAYOUTS: readonly FundPayout[] = [];
