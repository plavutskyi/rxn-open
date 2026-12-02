/**
 * RXN's trade tools — the one surface the ticket, the chart, the book and an agent through MCP trade through.
 * The contract is `types.ts`; the quote before the button is `quote.ts`; the actions are `tools.ts`.
 *
 *   const tools = createTradeTools({ io, builder, rates });
 *   await tools.placeOrder({ coin: 'BTC', side: 'long', type: 'limit', price: 99_500, sl: 99_000, size: { risk: 20 }, leverage: 5, margin: 'isolated' });
 *   await tools.setGuard({ coin: 'BTC', on: true });       // the Guard: a stop ahead of the liquidation (`guard.ts`)
 *   await tools.keepGuards({ coins: ['BTC'] });            // moved with the margin, the leverage and the size
 *   await tools.placeOutcome({ outcome: 1473, side: 0, action: 'buy', type: 'market', amount: { usd: 50 } }, { quote: 'USDC', feeScale: 1 }); // HIP-4
 *
 * Relative imports only: `node --test` imports these modules directly.
 */

export type * from './types.ts';
export { EXIT_TAG, exitId, firstToFire, isExitCloid, positionExits, standingExits, waitingLegsOf, type ExitKind } from './exits.ts';
export { GUARD, GUARD_TAG, guardId, guardOrders, guardOwed, guardPlace, guardPlan, guardViews, isGuardCloid, type GuardConfig, type GuardPlace, type GuardProblem, type GuardStep, type GuardView } from './guard.ts';
export { OUTCOME_MAX_PRICE, OUTCOME_MIN_PRICE, OUTCOME_TICK, outcomeHyperliquidRate, parseOutcomeHoldings, quoteOutcome, type OutcomeAction, type OutcomeHoldings, type OutcomeOrderType, type OutcomeProblem, type OutcomeQuote, type OutcomeRequest, type OutcomeSideRef, type OutcomeTif } from './outcome.ts';
export { spotTools, type SpotDeps, type SpotLive, type SpotOutcome } from './spot.ts';
export { atHeldTerms, heldTerms, impactUsd, quoteOrder, sizeForRisk, type DepthBook, type DepthLevel, type OrderQuote, type QuoteProblem, type QuoteRates } from './quote.ts';
export {
  builderRides,
  createTradeTools,
  orderViews,
  outcomeOf,
  parseTwaps,
  positionViews,
  readTwapAnswer,
  ORDER_TENTHS,
  TWAP_MAX_MINUTES,
  TWAP_MIN_MINUTES,
  TWAP_MIN_USD,
  withTwapIds,
  type BuilderStanding,
  type KnownTwap,
  type ToolsOptions,
  type TradeIo,
  type TradeReads,
  type TradeTools,
} from './tools.ts';
