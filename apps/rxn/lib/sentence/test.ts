import { backtest, FRAME_MS, type Bar, type BacktestReport, type BotFrame, type FundingRow, type SimBot } from '../../engine/backtest.ts';
import { dcaSimBot } from '../../engine/bots/dca.ts';
import { trendSimBot, trendWarmup } from '../../engine/bots/trend.ts';
import { wirePrice } from '../../engine/market.ts';
import { SENTENCE, type SentenceBot } from '../../engine/sentence.ts';
import { gridSimBot } from '../trading/algo/grid-sim.ts';
import { SENTENCE_GRID } from './grid.ts';

/**
 * The test on history of a bot made from a sentence: the engine's own test (`engine/backtest.ts`) with the bots'
 * own players — nothing counted here. A DCA's cap and stop line and a grid's range are prices of today, so they are set
 * at the same distance from the price 30 days ago as from the price now (the panels' own rule, `BotPanels.tsx`); a
 * trend's rules are not prices and are played as they are. A simulation, never a result.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const SENTENCE_TEST_DAYS = SENTENCE.testDays;

/** The candles a bot's test reads: a trend's own frame, an hour for the rest — and the candles before them a trend warms on. */
export function testFrame(bot: SentenceBot): Readonly<{ frame: BotFrame; warm: number }> {
  return bot.template === 'trend' ? { frame: bot.params.frame, warm: trendWarmup(bot.params) + 2 } : { frame: '1h', warm: 0 };
}

export type SentenceHistory = Readonly<{ bars: readonly Bar[]; funding: readonly FundingRow[]; from: number }>;

/** The bot over the candles — or null when it could not be set on that past (a grid whose range does not plan there). */
export function sentenceTest(bot: SentenceBot, h: SentenceHistory, rates: Readonly<{ maker: number }>, equityUsd: number): BacktestReport | null {
  const first = h.bars.find((b) => b.t >= h.from) ?? h.bars[0];
  if (!first) return null;
  const then = (price: number) => Number(wirePrice((first.o * price) / bot.price, bot.szDecimals));
  let player: SimBot | null = null;
  if (bot.template === 'dca') player = dcaSimBot({ ...bot.params, priceCap: then(bot.params.priceCap), stopLine: then(bot.params.stopLine) });
  else if (bot.template === 'trend') player = trendSimBot(bot.params, Math.min(equityUsd, bot.params.maxNotionalUsd));
  else {
    const planned = SENTENCE_GRID.plan({ ...bot.params, lower: then(bot.params.lower), upper: then(bot.params.upper) }, first.o, { makerRate: rates.maker, leverage: bot.leverage, maxLeverage: bot.leverage });
    player = planned.plan ? gridSimBot({ ...planned.plan }) : null;
  }
  if (!player) return null;
  const bot0 = player;
  const { frame } = testFrame(bot);
  /* Candles before `from` only warm a trend's averages: the bot decides nothing on them. */
  const inside: SimBot = { onBar: (ctx) => void (ctx.t >= h.from && bot0.onBar(ctx)), onFill: (fill, ctx) => bot0.onFill(fill, ctx) };
  return backtest({ bars: h.bars, funding: h.funding, bot: inside, step: FRAME_MS[frame], from: h.from });
}

/** When the test would have reached the run's loss limit — a live run stops there — and the result then; null — it never did. */
export function limitReached(report: BacktestReport, maxLossUsd: number): Readonly<{ at: number; net: number }> | null {
  const hit = maxLossUsd > 0 ? report.equity.find(([, value]) => value <= -maxLossUsd) : undefined;
  return hit ? { at: hit[0], net: hit[1] } : null;
}
