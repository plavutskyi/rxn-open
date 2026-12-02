/**
 * The ladder bot's way into the trade tools on Hyperliquid, shut like the terminal's door
 * (`components/trading/door.tsx` `PredictionTicketDoor`): only a build that trades and whose Predictions tab trades
 * (`NEXT_PUBLIC_RXN_TRADING`, `NEXT_PUBLIC_RXN_PREDICTIONS`) loads the trading code a live run needs — the trading store
 * (RXN's key «RXN» for the account, its tools: the event ticket's own `placeOutcome`, the cancel «Panic» uses, an order
 * asked for by its id, the address's request budget), where the person stands with it (`accessOf`), RXN's fee on an
 * outcome order as the ticket quotes it (`outcomeRyntraTenths`) and the account's outcome orders and spot balance as the
 * ticket reads them — and then only when the bot's board opens. Any other build carries none of it: the board is Demo.
 *
 * The bot's own modules import none of it; this file alone does, by a dynamic import.
 */

export const loadHlTrade =
  process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade'
    ? () =>
        Promise.all([import('@/lib/trading/store'), import('@/lib/trading/tools/outcome'), import('@/lib/trading/account')]).then(([store, outcome, account]) => ({
          useTrading: store.useTrading,
          accessOf: store.accessOf,
          outcomeRyntraTenths: outcome.outcomeRyntraTenths,
          readOutcomeOrders: account.readOutcomeOrders,
          readOutcomeHoldings: account.readOutcomeHoldings,
        }))
    : null;

export type HlTrade = Awaited<ReturnType<NonNullable<typeof loadHlTrade>>>;
