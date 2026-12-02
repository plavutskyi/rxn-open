/**
 * RXN's own agents in the Demo league, only in a build with the arena (`RXN_ARENA`): each
 * one's markets, budget, drawdown ceiling and the rules of the plan's bot it runs (`engine/bots/`, the grid's
 * arithmetic) under the professional's rules (`engine/agent-pro.ts`), which the league replays on Hyperliquid's candles
 * (`engine/demo-league.ts`). A rule here is the agent's whole rule: the page says it in plain lines from these very
 * numbers (`components/agents/Demo.tsx`), and its technical words — the strategy an AI follows — say the same.
 *
 * Every number below was chosen on Hyperliquid's candles **before** 12 Oct 2026, when the old league began, and only then
 * checked on the candles after it (`scripts/rxn-170-agents.mjs`): the regime —
 * ADX 20 on daily candles, the direction against the mean of 50 daily closes — is one for all four.
 *
 * - **Trend Rider** — the house agent to the plan (`house.ts` `housePlanned`): Trend on four-hour candles, the cross of the
 *   20- and 60-candle averages, a stop 3 ATR away, 1 % of the budget at risk a trade, at most 3×, only the regime's way.
 *   It takes runs on a person's account (`trade`); here it is replayed.
 * - **Breakout Scout** — Demo only (`practice`): hourly breakouts of 20 candles, a stop 2 ATR away, 0.5 % at risk a trade,
 *   only the regime's way.
 * - **Steady Stack** — Demo only: $10 of BTC a day while BTC trends up, ten buys — its whole budget — at most; one stop
 *   line 10 % under its average price, after which it is over for good.
 * - **Range Keeper** — Demo only: a neutral grid on BTC and ETH while they go sideways (`demo-grid.ts`).
 *
 * Each withdraws itself at its drawdown ceiling. Pure. Relative imports only.
 */

import agents from '../../i18n/messages/en/arena.ts';
import type { DemoAgent } from '../../engine/demo-league.ts';
import type { RegimeRule } from '../../engine/regime.ts';
import type { Listing } from './listing.ts';

/** The market's regime every agent of RXN's reads — chosen before 12 Oct 2026. */
export const DEMO_REGIME: RegimeRule = { adx: 20, days: 50 };

export const DEMO_AGENTS: readonly DemoAgent[] = [
  {
    id: 'trend-rider',
    markets: [
      { coin: 'BTC', szDecimals: 5 },
      { coin: 'ETH', szDecimals: 4 },
    ],
    budgetUsd: 100,
    ceilingShare: 0.15,
    bot: { kind: 'proTrend', frame: '4h', mode: 'cross', lookback: 60, atrStop: 3, riskShare: 0.01, leverage: 3, regime: DEMO_REGIME },
  },
  {
    id: 'breakout-scout',
    markets: [
      { coin: 'BTC', szDecimals: 5 },
      { coin: 'ETH', szDecimals: 4 },
      { coin: 'SOL', szDecimals: 2 },
    ],
    budgetUsd: 50,
    ceilingShare: 0.15,
    bot: { kind: 'proTrend', frame: '1h', mode: 'breakout', lookback: 20, atrStop: 2, riskShare: 0.005, leverage: 3, regime: DEMO_REGIME },
  },
  {
    id: 'steady-stack',
    markets: [{ coin: 'BTC', szDecimals: 5 }],
    budgetUsd: 100,
    ceilingShare: 0.2,
    bot: { kind: 'proDca', frame: '1h', amountUsd: 10, everyHours: 24, buys: 10, stopShare: 0.1, regime: DEMO_REGIME },
  },
  {
    id: 'range-keeper',
    markets: [
      { coin: 'BTC', szDecimals: 5 },
      { coin: 'ETH', szDecimals: 4 },
    ],
    budgetUsd: 200,
    ceilingShare: 0.1,
    bot: { kind: 'grid', frame: '1h', riskShare: 0.01, grid: { widthRanges: 2, slots: 4 }, regime: DEMO_REGIME },
  },
];

export const demoAgentOf = (id: string): DemoAgent | null => DEMO_AGENTS.find((a) => a.id === id) ?? null;

/**
 * The old league's record of the agents that had earlier rules, as rxn.gg/agents showed it on 12 Nov 2026 —
 * the day those rules were withdrawn and these chosen, read off the page that day: its result on the budget, in basis
 * points. Each one's page says it in one line, so the record under the same name never
 * just vanishes. Range Keeper is new.
 */
export const EARLIER_RULES: Readonly<{ from: number; withdrawn: number; returnBps: Readonly<Record<string, number>> }> = {
  from: Date.UTC(2026, 9, 12),
  withdrawn: Date.UTC(2026, 10, 12),
  returnBps: { 'trend-rider': -250, 'breakout-scout': -6_410, 'steady-stack': -2_630 },
};

/** Their markets, as the league reads them: one read of each market and frame, whatever the agents that share it. */
export function demoReads(list: readonly DemoAgent[] = DEMO_AGENTS): readonly Readonly<{ coin: string; frame: DemoAgent['bot']['frame'] }>[] {
  const seen = new Map<string, Readonly<{ coin: string; frame: DemoAgent['bot']['frame'] }>>();
  for (const a of list) for (const m of a.markets) seen.set(`${m.coin}|${a.bot.frame}`, { coin: m.coin, frame: a.bot.frame });
  return [...seen.values()];
}

const WORDS = agents.house;
const DEMO_LAUNCH = Date.UTC(2026, 10, 11);
/** The day the league restarted on the rules of Range Keeper's first. */
const RESTART = Date.UTC(2026, 10, 13);

/** The Demo-only agents' listings: RXN's own, placing no orders (`practice`), numbers after the house shelf's. */
export const DEMO_LISTINGS: readonly Listing[] = [
  {
    id: 'breakout-scout',
    n: 5,
    name: 'Breakout Scout',
    pitch: WORDS['breakout-scout'].pitch,
    strategy: WORDS['breakout-scout'].strategy,
    markets: ['BTC', 'ETH', 'SOL'],
    maxLeverage: 3,
    lossUsd: 50,
    days: 30,
    mode: 'practice',
    creator: null,
    at: DEMO_LAUNCH,
    plan: true,
  },
  {
    id: 'steady-stack',
    n: 6,
    name: 'Steady Stack',
    pitch: WORDS['steady-stack'].pitch,
    strategy: WORDS['steady-stack'].strategy,
    markets: ['BTC'],
    maxLeverage: 1,
    lossUsd: 100,
    days: 30,
    mode: 'practice',
    creator: null,
    at: DEMO_LAUNCH,
    plan: true,
  },
  {
    id: 'range-keeper',
    n: 7,
    name: 'Range Keeper',
    pitch: WORDS['range-keeper'].pitch,
    strategy: WORDS['range-keeper'].strategy,
    markets: ['BTC', 'ETH'],
    maxLeverage: 1,
    lossUsd: 200,
    days: 30,
    mode: 'practice',
    creator: null,
    at: RESTART,
    plan: true,
  },
];
