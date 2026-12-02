/**
 * The test on history of RXN's own agents, written by `scripts/rxn-170-agents.mjs` — never by hand: each agent's
 * rules run by the league's own replay (`engine/demo-league.ts`) on Hyperliquid's candles read on 5 Nov 2026. `chosen` —
 * the span its rules were chosen on, before the old league began on 12 Oct 2026; `checked` — the weeks after it, which
 * the choice never saw, to the end of that read. A test on history, not a record: the page says so beside the record that
 * starts on the league's day (`DEMO_LEAGUE.start`). A test runs the script's replay again and holds every number here
 * to it. `buys` — a DCA's, which closes nothing until its stop: its page says them.
 *
 * Pure.
 */

export type HistorySpan = Readonly<{ from: number; to: number; returnBps: number; holdBps: number; drawdownBps: number; trades: number; buys?: number }>;
export type AgentHistory = Readonly<{ chosen: HistorySpan; checked: HistorySpan }>;

export const DEMO_HISTORY: Readonly<Record<string, AgentHistory>> = {
  'trend-rider': {
    chosen: {
      from: 1782864000000,
      to: 1791763200000,
      returnBps: -225,
      holdBps: 5202,
      drawdownBps: 312,
      trades: 8
    },
    checked: {
      from: 1791763200000,
      to: 1793872800000,
      returnBps: -102,
      holdBps: -445,
      drawdownBps: 154,
      trades: 2
    }
  },
  'breakout-scout': {
    chosen: {
      from: 1782864000000,
      to: 1791763200000,
      returnBps: 191,
      holdBps: 5169,
      drawdownBps: 664,
      trades: 82
    },
    checked: {
      from: 1791763200000,
      to: 1793872800000,
      returnBps: -478,
      holdBps: -723,
      drawdownBps: 692,
      trades: 29
    }
  },
  'steady-stack': {
    chosen: {
      from: 1782864000000,
      to: 1791763200000,
      returnBps: 2248,
      holdBps: 4278,
      drawdownBps: 962,
      trades: 0,
      buys: 9
    },
    checked: {
      from: 1791763200000,
      to: 1793872800000,
      returnBps: -251,
      holdBps: -399,
      drawdownBps: 1031,
      trades: 0,
      buys: 9
    }
  },
  'range-keeper': {
    chosen: {
      from: 1782864000000,
      to: 1791763200000,
      returnBps: -337,
      holdBps: 5202,
      drawdownBps: 703,
      trades: 36
    },
    checked: {
      from: 1791763200000,
      to: 1793872800000,
      returnBps: -71,
      holdBps: -431,
      drawdownBps: 130,
      trades: 7
    }
  }
};
