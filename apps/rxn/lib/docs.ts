/**
 * The figures rxn.gg/docs says, in one place. Each is what the code does on rxn.gg: `lib/trading/docs-facts.test.mjs`
 * holds them to the engine, the Guard, the key and the deposits — from trading code, the only code that reaches those.
 * RXN's own fees come from `lib/landing.ts`, the landing's and this page's one list. The words are in the dictionaries
 * (`i18n/messages/en/docs.ts`).
 */

import { POINTS_RULE_NAMES } from './points/rules-switch.ts';

/** RXN's builder on mainnet: the public address every RXN fee goes to (`RXN_BUILDER` on the deployment). */
export const BUILDER_ADDRESS = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';

/** The ceiling a person's wallet approves for it, once. */
export const BUILDER_CEILING_BPS = 5;

/** Hyperliquid's own rule: it pays a builder only while the builder holds this much in its perps account. */
export const BUILDER_MINIMUM_USDC = 100;

/** How long the RXN key lives: the choices, the one until the person picks another. */
export const KEY_DAYS = { choices: [1, 3, 7], default: 7 } as const;

/** Where the Guard stands: this share of the way from the entry to the liquidation price, never nearer to it than `room`. */
export const GUARD_FACTS = { way: 0.8, room: 0.005 } as const;

/** Leverage: the market's own maximum on Hyperliquid, and where the ticket asks for consent. */
export const LEVERAGE = { consentAbove: 20 } as const;

/** RXN's advice on leverage through an event — the calendar's. */
export const EVENT_LEVERAGE = { earnings: 3, macro: 5, closed: 5 } as const;

/** Under this, Hyperliquid's bridge loses the deposit. */
export const BRIDGE_MIN_USDC = 5;

/** Hyperliquid's base rates on perps, in percent. */
export const HYPERLIQUID_BASE = { taker: 0.045, maker: 0.015 } as const;

/** Practice: the balance it starts with. */
export const PRACTICE_BALANCE = 10_000;

/** What Unit takes on rxn.gg, by the coin's own chain and the tokens on Solana and Base. */
export const UNIT_COINS = ['BTC', 'ETH', 'SOL', 'ZEC', 'AVAX', 'XPL', 'MON'] as const;
export const UNIT_TOKENS = { Solana: ['PUMP', 'FARTCOIN', 'SPX', 'BONK', '2Z', 'ANSEM'], Base: ['VIRTUAL'] } as const;

/**
 * RXN for agents: the MCP server's read tools, the ceiling on what an agent holds (its notional, as a multiple of
 * the loss limit the person signs), the longest mandate — held to `apps/rxn-mcp` by `lib/trading/docs-facts.test.mjs`.
 * `package` — the npm name of RXN's agent package (`apps/rxn-mcp`) once the operator publishes it; null until then.
 * It is the one switch: set, it turns on the commands on /docs/agents (`agentPackage`), the run card's commands
 * (`components/agents/RunAgent.tsx`), the landing's line and «Connect an agent» (`lib/agents/connect.ts`).
 * `lib/trading/docs-facts.test.mjs` holds it to
 * `apps/rxn-mcp/package.json`'s name, the package's one constant.
 */
export const AGENTS: Readonly<{ readTools: number; notionalPerLoss: number; maxDays: number; package: string | null }> = { readTools: 12, notionalPerLoss: 20, maxDays: 30, package: null };

/**
 * The rest of what the chapters of rxn.gg/docs say, each the code's own figure or Hyperliquid's published rule —
 * held to its source by `lib/trading/docs-facts.test.mjs` where the source is code this module may not import.
 */

/** The ticket (`engine/market.ts`, `lib/trading/cost-guard.ts`): Hyperliquid's least order, the slippage a market order may
 * take, and the share of the margin a round trip may cost before the ticket refuses it. */
export const TICKET = { minOrderUsd: 10, marketSlippage: 0.02, costShare: 0.1, defaultLeverage: 2 } as const;

/** The smart order (`engine/smart-order.ts`): Balanced takes the rest after this many seconds, its chase never past this share from the best price. */
export const SMART = { takeAfterS: 30, chaseCap: 0.01 } as const;

/** The best venue (`engine/best-venue.ts`): a price further than this share from the reference is another contract. */
export const VENUE = { apart: 0.02 } as const;

/** Hyperliquid's own TWAP as the ticket offers it (`lib/trading/tools/tools.ts`): shortest, longest (minutes), least size. */
export const TWAP = { minMinutes: 5, maxMinutes: 10_080, minUsd: 100 } as const;

/** The day limit (`lib/trading/tools/day.ts` `DAY_MOVED_MS`): a Chase or a Grid already running reads what moved the day once in this many seconds at most — so much later than an order a person sends it may see the limit reached. */
export const DAY_LIMIT_FACTS = { algoLagS: 10 } as const;

/**
 * «My rules» (`engine/plan.ts` `PLAN.riskShare`, `lib/plan/rules-form.ts` `PAUSE_HOURS`): a trade's risk with no
 * field of its own — this share of the weekly budget — and the pauses after the Guard the screen offers, in hours. The
 * ticket's plan (`engine/plan.ts` `PLAN`, `lib/plan/ticket-plan.ts` `PLAN_KEEP_MS`): the slippage a size reserves
 * each way, how long a card stands untouched, the Guard's closes that make a re-entry and in how many hours, the night's
 * local hours and how early its check begins, and the nights its worst move is read over.
 */
export const PLAN_FACTS = { riskShare: 0.05, pauseHours: [1, 4, 24], slippage: 0.001, keepMinutes: 30, reentryGuards: 2, reentryHours: 6, nightFrom: 22, nightTo: 8, nightLead: 4, nightDays: 30 } as const;

/**
 * A plan held by a bot (`engine/hold.ts`): how long it waits for its entry, the most days it holds, the highest
 * leverage it takes, and how many times its loss limit the position may be worth.
 */
export const HOLD_FACTS = { entryHours: 24, holdDays: 7, maxLeverage: 3, notionalPerLoss: 20 } as const;

/** Alerts (`lib/pwa/notes.ts`): the share of the way to liquidation that warns, and the hourly funding against a position. */
export const ALERTS = { riskWay: 0.6, fundingHourly: 0.0001 } as const;

/** What Hyperliquid's own bridge to Arbitrum takes on a withdrawal (`withdraw3`), in USDC — Hyperliquid's fee, not RXN's. */
export const HL_WITHDRAW_FEE_USDC = 1;

/** Hyperliquid's limit on a unified account's actions a day (`engine/dex-money.ts`); standard mode has none. */
export const UNIFIED_ACTIONS_A_DAY = 50_000;

/** Predictions through AGG (`lib/predictions/agg/settings.ts`, `ticket.ts`): RXN's rate on a buy without a stated one, and
 * the most one order may spend, fees included, while the deployment sets no other. */
export const AGG = { feeBips: 50, maxUsd: 25 } as const;

/** Season 1 of RXN points (`lib/points/view.ts` `SEASON`): its first day is the deployment's word (`RXN_SEASON_START`). */
export const SEASON_FACTS = { n: 1, weeks: 12 } as const;

/**
 * Points rules 1.2, being prepared beside 1.1 (`apps/rxn-points/src/rules.ts` `s12With`; a test holds the two): points for
 * one USDC of RXN fee, the mission levels where the bonus starts and tops out with its top share, and the share of what
 * passes a soft cap that still counts. The cap itself is the deployment's setting (`RXN_POINTS_CAP`, `lib/points/rules-switch.ts`):
 * none unless it names one.
 */
export const POINTS_12 = { pointsPerUsdc: 1_000, levelFrom: 3, levelTop: 8, levelBonus: 0.1, softShare: 0.25 } as const;

/** Every name the season's round takes in `RXN_POINTS_RULES` (`apps/rxn-points/src/rules.ts` `RULE_NAMES`; a test holds the two). */
export const POINTS_VERSIONS = POINTS_RULE_NAMES;

/**
 * Whether `RXN_POINTS_RULES` names rules from 1.2 on that the round counts by: a name it takes (any other closes the round,
 * `rulesChoiceOf`) whose number is 1.2 or later — so 1.2 and any version after it, not only `s1.2` itself.
 */
export function pointsFrom12(name: string | undefined): boolean {
  const v = name?.trim() ?? '';
  const m = /^s(\d+)\.(\d+)$/.exec(v);
  if (!m || !(POINTS_VERSIONS as readonly string[]).includes(v)) return false;
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return major > 1 || (major === 1 && minor >= 2);
}
