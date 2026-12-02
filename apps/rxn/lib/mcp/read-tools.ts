/**
 * The twelve read tools of RXN's MCP servers — the package's (`apps/rxn-mcp`) and the hosted one at rxn.gg/mcp
 * — each one of RXN's shared reads (`lib/reads/read.ts`, the same functions the public REST at rxn.gg/v1 runs) under the
 * name, title, words and schema a model reads in `tools/list`: markets by class, the screener, price, book, trades and
 * candles, funding and open interest, spot and basis, an account's positions and risk by its public address, the size
 * for a risk, the quote of an order, and the calendar of events. Nothing signs, nothing sends, no key is read.
 *
 * Paid calls (history past the free window, the screener's depth) exist only on a server that takes them: the package
 * started with x402 passes `paid` and how a call pays (`apps/rxn-mcp/src/x402.ts`); every other server serves the free
 * window, and its tools say only that.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { FREE, PAID, READS, readInputs, type Pay, type ReadDeps, type ReadName } from '../reads/read.ts';
import type { CallContext, Tool, ToolResult } from './protocol.ts';

/** How a server takes paid calls: whether it does, and how one call pays in its own context. */
export type ReadToolOptions = Readonly<{
  paid: boolean;
  payIn: (context: CallContext) => Pay;
}>;

const FREE_ONLY: ReadToolOptions = { paid: false, payIn: () => null };

export const READ_ANNOTATIONS = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

export function readTools(deps: ReadDeps, options: ReadToolOptions = FREE_ONLY): readonly Tool[] {
  /* A tool offers only what this server can do: the paid range and depth exist only while paid calls are on. */
  const { paid, payIn } = options;
  const inputs = readInputs(paid);
  const tool = (name: ReadName, title: string, description: string): Tool => ({
    name,
    title,
    description,
    inputSchema: inputs[name],
    annotations: READ_ANNOTATIONS,
    run: (args, context): Promise<ToolResult> => READS[name](deps, args, payIn(context)),
  });

  const listMarkets = tool(
    'list_markets',
    'List markets',
    'List the perpetual futures markets on Hyperliquid that RXN trades — crypto, stocks, indices, commodities, FX, pre-IPO and rates (HIP-3 markets such as "xyz:TSLA" included) — with price, 24h change, volume, open interest, funding and leverage. Filter by class, dex or a search word. Returns the busiest first and a count of markets per class. Use it to find a market’s exact name or to browse a class.',
  );

  const screenMarkets = tool(
    'screen_markets',
    'Screen markets',
    `The RXN screener: rank every market by a view — "volume" (busiest), "movers" (largest 24h move among markets trading $1M+ a day), "funding" (largest funding either way among markets with $1M+ open interest) or "equities" (stocks and indices, open 24/7 here) — with floors on volume, open interest and leverage. Use it to rank or filter many markets at once.${paid ? ' With depth=true (a paid call, x402) the top rows also get the last hour’s move and the dollars resting within 1% of the price.' : ''}`,
  );

  const getMarket = tool(
    'get_market',
    'Get market',
    'Everything about one market now: price (mid, mark, oracle), 24h change and volume, open interest, funding per hour and per year with the next payment time, leverage limits (Hyperliquid’s and RXN’s), the best bid and ask with the spread, and the fees an order pays — Hyperliquid’s and RXN’s. Use it for one market’s full picture now.',
  );

  const getBook = tool(
    'get_order_book',
    'Get order book',
    'The live order book of a market: the best bids and asks with size, the spread, and the dollars resting within 0.5%, 1% and 2% of the middle on each side. Use it to judge liquidity and spread.',
  );

  const getTrades = tool(
    'get_recent_trades',
    'Get recent trades',
    'The latest trades of a market — price, size, side (buy = a taker bought) and time — with the buy and sell volume among them. Use it to see who is pushing the price right now.',
  );

  const getCandles = tool(
    'get_candles',
    'Get candles',
    `Price candles of a market (open, high, low, close, volume in dollars) for an interval, newest last. Use it for price history and chart levels. ${paid ? `Up to ${FREE.candles} candles free; up to ${PAID.candles} is history — a paid call (x402).` : `Up to ${FREE.candles} candles a call.`}`,
  );

  const getFunding = tool(
    'get_funding',
    'Get funding and open interest',
    `Funding of a market: the rate now (per hour, per 8h, per year — positive means longs pay shorts), the next payment, the predicted rate on Hyperliquid, Binance and Bybit with the widest gap, the settled history with its average and range, and open interest. Use it for the cost of holding a position and for carry. ${paid ? `History up to ${FREE.fundingHours} hours free; up to ${PAID.fundingHours} hours (90 days) is a paid call (x402).` : `History up to ${FREE.fundingHours} hours (7 days).`}`,
  );

  const getBasis = tool(
    'get_spot_basis',
    'Get spot and basis',
    'Spot beside the perp: the market’s spot pair on Hyperliquid (BTC → UBTC/USDC), its price, the basis (perp minus spot) in bps, the day’s usual basis (median of 5-minute closes) and whether the basis stands 15+ bps away from it now. HIP-3 markets and coins without a liquid spot pair have none. Use it to compare a perp with its spot.',
  );

  const getAccount = tool(
    'get_account',
    'Get positions and risk',
    'An account’s positions and risk by its public address — read only, nothing signed: account value and free margin (unified accounts counted once), every position on every dex with entry, mark, PnL, liquidation price and distance to it, margin, leverage, funding now, its stop-loss and RXN Guard, open orders, and flags (close to liquidation, no stop, paying high funding). Use it when someone asks about a wallet address’s positions or risk.',
  );

  const sizeTool = tool(
    'size_for_risk',
    'Size for risk',
    'Turn "I can lose $X if my stop is hit" into a position size: given the market, side, stop price and the dollars at risk, returns the size in coins, its value, the margin it needs at the leverage, and the loss at the stop with both fees on both sides — RXN’s own ticket arithmetic. Use it to size a trade from a stop and a loss limit. Read only.',
  );

  const quoteTool = tool(
    'quote_order',
    'Quote an order',
    'What an order would be before anyone signs it — read only: size, value, margin, both fees (Hyperliquid’s and RXN’s), where it would be liquidated and how far that is, the dollars at risk, an hour of funding, and RXN’s round-trip cost guard (RXN does not open an order whose open-and-close costs more than a tenth of its margin). Give an address to quote against that account’s free margin and held position. Use it to check an order before deciding; it places nothing.',
  );

  const eventsTool = tool(
    'get_events',
    'Get event calendar',
    'The calendar that moves stock, index, commodity and FX markets on Hyperliquid (HIP-3): company earnings, US CPI and jobs reports, Fed decisions and US market closures (nights, weekends, holidays) for the coming days, with RXN’s suggested leverage through each and whether the US market is open now. Crypto has no calendar here. Use it before holding a stock, index, commodity or FX position through news or a closed market.',
  );

  return [listMarkets, screenMarkets, getMarket, getBook, getTrades, getCandles, getFunding, getBasis, getAccount, sizeTool, quoteTool, eventsTool];
}
