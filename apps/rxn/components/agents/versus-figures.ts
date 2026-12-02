import type { Format } from '@/i18n/format';

/**
 * A Versus row's figures as the table writes them, the same on the server's rows and one's own row in the
 * browser (`VersusYou`). Pure.
 */

/** Dollars as micro-USDC, as the agents' formats take them. */
export const micro = (usd: number): number => Math.round(usd * 1_000_000);
/** Basis points as a share: «1.4%». */
export const pct = (bps: number, f: Format): string => f.percent(bps / 10_000, { maximumFractionDigits: 1 });
/** A score as the table says it: two decimals — one that close to zero is «0.00», never «−0.00» nor «−0.00081». */
export const scoreOf = (score: number, f: Format): string => f.number(Math.abs(score) < 0.005 ? 0 : score, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
