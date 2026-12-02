import { NOT_ENOUGH, type NotEnough } from '@/engine/discipline';
import type { FeedTrade } from '@/lib/score/feed';

/**
 * What the trader score and the honest feed show, before anyone has asked: made-up accounts, each marked
 * «Example» on the page. Static: they read nothing from the venue and spend none of the score's budget. The addresses
 * are made up on their face. Each figure is written as the engine would write it from its own parts — the share is
 * `fromOpen / known`, and under `DISCIPLINE.minTrades` known stops it is «not enough fills», never a figure.
 */

export type ScoreExample = Readonly<{
  id: 'steady' | 'loose' | 'newcomer';
  address: string;
  /** Trades whose stop stood from the opening, over those whose stop is known. */
  share: number | NotEnough;
  /** The deepest fall of the account's PnL line, as a share of the money at stake. */
  drawdown: number;
  liquidations: number;
  trades: number;
}>;

export const SCORE_EXAMPLES: readonly ScoreExample[] = [
  { id: 'steady', address: '0x1111111111111111111111111111111111111111', share: 24 / 28, drawdown: 0.062, liquidations: 0, trades: 28 },
  { id: 'loose', address: '0x2222222222222222222222222222222222222222', share: 5 / 34, drawdown: 0.41, liquidations: 2, trades: 34 },
  { id: 'newcomer', address: '0x3333333333333333333333333333333333333333', share: NOT_ENOUGH, drawdown: 0.035, liquidations: 0, trades: 4 },
];

/**
 * One closed trade as a card of the feed shows it, for the feed with nobody in it yet: a loss, said as plainly as a gain
 * would be, with its stop from the opening — what showing one's trades looks like. Entered near 3,050, stopped at 3,031:
 * the price went 0.66 % against the entry, and after both fees the trade lost 0.72 % of the $2,560 at its peak, $18.43.
 */
export const FEED_EXAMPLE: FeedTrade = {
  address: '0x1111111111111111111111111111111111111111',
  key: 'example',
  coin: 'ETH',
  side: 'long',
  openedAt: Date.UTC(2026, 10, 12, 9, 40),
  closedAt: Date.UTC(2026, 10, 12, 13, 5),
  net: -18.43,
  netPct: -0.0072,
  peakValue: 2_560,
  end: 'stop',
  stop: 'from-open',
  stopPx: 3_031,
  drawdown: { pct: 0.0066, usd: 16.9 },
  liquidated: false,
};
