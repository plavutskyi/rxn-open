/**
 * RXN's hosted MCP server, assembled: what rxn.gg/mcp answers. The twelve read tools of RXN's MCP package
 * (`read-tools.ts`) and its `preview_order` without a key (`preview.ts`) — the same tools, the same words, the same reads —
 * and nothing else: no trade tool, no `execute_preview`, no paper account, no key, no paid call. What a person decides to
 * trade, they send on rxn.gg themselves, from the link a preview gives: reviewed, with the ticket's button, signed by
 * the RXN key their wallet approved.
 *
 * Its answers are held to a chat's size (`MCP_LIMITS.maxResultChars`); its calls are paced per address by the transport
 * (`serve.ts`), not per connection: the server keeps no sessions.
 *
 * **Receipts** (`receipts`): while the deployment's `RXN_RECEIPTS` is on and it holds its key, every tool's
 * answer carries its signed receipt in its short form — the reads left out, held by their digest, the whole receipt at
 * its link — and its length is counted with that receipt before the answer is given: one that fits only without it is
 * answered as any answer too long is, so a receipt never pushes an answer past `maxResultChars`; a fourteenth tool,
 * `verify_receipt`, checks one
 * — its signature, then its figure with one read of Hyperliquid now (`receipts.ts`) — paced per address in the REST's
 * window. Off, or no key — the thirteen tools as they were.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { MarketReader } from '../reads/market.ts';
import type { ReadDeps } from '../reads/read.ts';
import { MCP_LIMITS } from './limits.ts';
import { hostedPreviewTool } from './preview.ts';
import { createMcpServer, type McpServer } from './protocol.ts';
import { readTools } from './read-tools.ts';
import { verifyTool, withReceipts, type VerifyPace } from './receipts.ts';
import type { VerifyDeps } from '../reads/verify.ts';
import type { Receipt, ReceiptShelf } from '../reads/receipt.ts';
import type { ReceiptSigner } from '../reads/receipt-key.ts';

/** The hosted server's own version: what it answers, apart from the package's releases. */
export const HOSTED_VERSION = '1.0.0';

export const HOSTED_INSTRUCTIONS = `RXN — perpetual futures on Hyperliquid (rxn.gg): crypto, stocks, indices, commodities, FX and pre-IPO markets in one terminal.
This is RXN's hosted server: it reads live public data and previews orders; it signs nothing, sends nothing and keeps nothing. list_markets and screen_markets find markets; get_market, get_order_book, get_recent_trades, get_candles show one market; get_funding and get_spot_basis show carry; get_account reads any public address's positions and risk; size_for_risk and quote_order check a trade; get_events gives earnings, US macro and market hours.
preview_order prices an order — its full price on the live book with both fees, the liquidation, the dollars at risk — and returns a link to rxn.gg with the ticket filled in. Give the person that link: rxn.gg prices the order again on live data, and the person reviews it and sends it with the ticket's button — the first order from a link always asks them to confirm; the RXN key their wallet approved when they turned trading on signs it. Never ask anyone for a private key or a seed phrase.
Calls are limited per address: ${MCP_LIMITS.callsPerMinute} a minute and ${MCP_LIMITS.callsPerHour} an hour. Past a limit a call says when to ask again (retryInSeconds): wait, do not loop. Prices are Hyperliquid's own. This is information, not financial advice; RXN makes no promise of profit; leverage can lose all of the margin.`;

/**
 * The markets as the hosted server reads them: a tool about one market reads that market's dex (`one`), a list of them
 * every dex. A server with nothing kept — an instance just started, with no Redis to read the lists from — previews an
 * order for the weight of one list, not of every dex's.
 */
export function oneDexAtATime(markets: MarketReader): MarketReader {
  return { ...markets, read: (coins = [], protective) => (coins.length === 1 ? markets.one(coins[0]!, protective) : markets.read(coins, protective)) };
}

/** The receipts on: the key they are signed with, where the whole ones are kept, the checks' reader and their pace per caller. */
export type HostedReceipts = Readonly<{ verify: VerifyDeps; pace: VerifyPace; signer: ReceiptSigner; shelf: ReceiptShelf; offer?: ((receipt: Receipt) => void) | null }>;

export function buildHostedServer(reads: ReadDeps, site: string, receipts: HostedReceipts | null = null): McpServer {
  const deps: ReadDeps = { ...reads, markets: oneDexAtATime(reads.markets) };
  const own = [...readTools(deps), hostedPreviewTool(deps, site)];
  const tools = receipts ? [...withReceipts(own, { network: deps.hl.network, api: deps.hl.api, verify: 'verify_receipt', signer: receipts.signer, shelf: receipts.shelf, offer: receipts.offer ?? null }, deps.now, MCP_LIMITS.maxResultChars), verifyTool(receipts.verify, receipts.pace)] : own;
  return createMcpServer(
    {
      name: 'rxn',
      title: 'RXN',
      version: HOSTED_VERSION,
      instructions: HOSTED_INSTRUCTIONS,
      description: 'Live Hyperliquid perps data from RXN — markets, screener, funding, books, any public account — and orders previewed with their full price and a link that fills the ticket on rxn.gg. Read only, no key.',
      websiteUrl: site,
    },
    tools,
    { maxResultChars: MCP_LIMITS.maxResultChars, callsPerMinute: null, now: deps.now },
  );
}
