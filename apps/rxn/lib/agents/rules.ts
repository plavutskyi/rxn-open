/**
 * The agent market's numbers — the one place to change them. Anyone publishes an agent: a strategy in words
 * and the limits it runs under. A person runs it with a budget of their own; their own AI agent (RXN's MCP)
 * trades it on their own Hyperliquid account through a key that cannot withdraw. Every order that agent opens carries
 * RXN's builder fee as any order does — the engine and its rates are not touched — and a share of that fee is the
 * creator's, paid as the partners' are: weekly, in USDC, by the operator's own transfer, from $10.
 *
 * No token, no stake, no slot to buy. Ranked only by the results of real fills on Hyperliquid, never by a backtest.
 *
 * Pure. Relative imports only: `node --test` and `apps/rxn-partners` import this module directly.
 */

import type { Format } from '../../i18n/format.ts';
import { PARTNER } from '../partners/rules.ts';

const MICRO = 1_000_000;

export const AGENT = {
  /** Basis points of the RXN fee an agent's runs paid that are its creator's: 30 % (proposed). */
  creatorShareBps: 3_000,
  /** The least payout — the partners' own, since both are paid from one ledger. */
  payoutMinMicro: PARTNER.payoutMinMicro,
  /** Agents one wallet may publish. */
  perCreator: 5,
  /** The weeks an agent's results are counted over for its rank: the last four statements (≈ 30 days). */
  rankWeeks: 4,
  /** Fills an agent needs in those weeks to be ranked; fewer — «New». */
  rankMinTrades: 10,
  /** The longest run a person signs for, and the mandate's own limit (`apps/rxn-mcp`, 30 days). */
  maxDays: 30,
  /** The highest leverage an agent may name: the mandate's own ceiling; each market's maximum on Hyperliquid holds too. */
  maxLeverage: 50,
  /** A run's budget — the most the person's agent may lose (the mandate's `maxLossUsd`) — in dollars. */
  minLossUsd: 10,
  maxLossUsd: 100_000,
  /** Accounts the weekly job reads a week: each read is the account's own fills on Hyperliquid's public info. */
  accountsAWeek: 400,
} as const;

/** The money units of the rules, for the pages. */
export const payoutMinUsd = AGENT.payoutMinMicro / MICRO;

/**
 * Agents the operator took down — one that passes for someone, promises what it cannot, or should not be run: its page and
 * card are gone, a new run is refused, and what it earned waits for a manual decision. A change is a commit.
 */
export const HIDDEN_AGENTS: readonly string[] = [];

/** A share in words: «30%». */
export const shareOf = (bps: number, f?: Format): string => (f ? f.percent(Math.round(bps) / 10_000) : `${Math.round(bps) / 100}%`);
