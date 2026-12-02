/**
 * Cash out's way into the trade tools, shut like the terminal's door (`components/trading/door.tsx`
 * `PredictionTicketDoor`): only a build that trades and whose Predictions tab trades (`NEXT_PUBLIC_RXN_TRADING`,
 * `NEXT_PUBLIC_RXN_PREDICTIONS`) loads the trading code a sale of outcome shares needs — the trading store, whose
 * `placeOutcome` is the one the event's ticket sends «Sell all» through (RXN's key, its engine, RXN's builder on a sale),
 * where the person stands with it (`accessOf`), whether RXN's builder rides (`builderRides`), the order «Sell all» sends
 * for a plan (`sellAllRequest`) and the wallet's store — and, for a position in the person's own Polymarket wallet
 *, the run through AGG that the event's ticket buys with (`components/trading/agg-own.ts`) — and then only
 * when a cash out is opened. Any other build carries none of it: the sheet says trading opens soon.
 *
 * The types are the trading code's own, said once here so the sheet never imports it itself.
 */

export type { ToolOutcome } from '@/lib/trading/tools/types';

export const loadSale =
  process.env.NEXT_PUBLIC_RXN_TRADING === 'on' && process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade'
    ? () =>
        Promise.all([import('@/lib/trading/store'), import('@/lib/trading/tools/tools'), import('@/lib/trading/tools/outcome'), import('@/lib/wallet/store'), import('@/components/trading/agg-own')]).then(([store, tools, outcome, wallet, own]) => ({
          useTrading: store.useTrading,
          accessOf: store.accessOf,
          builderRides: tools.builderRides,
          sellAllRequest: outcome.sellAllRequest,
          useWallet: wallet.useWallet,
          fillOwn: own.fillOwn,
          toPolygon: own.toPolygon,
          declined: own.declined,
        }))
    : null;

export type Sale = Awaited<ReturnType<NonNullable<typeof loadSale>>>;
