/**
 * Elysium — read only. Five tools over RXN's Elysium reads (`apps/rxn/lib/reads/elysium/read.ts`, the same
 * functions the public REST at rxn.gg/v1/elysium runs): Kinetiq's L2 for Hyperliquid, chain 99901, gas in HYPE —
 * the chain now, new pools and tokens with their facts, one token, the bridge's flows, HYPE's pool price against
 * HyperCore with the way out as it is. Nothing signs, nothing sends, no key is read; each source within its own budget,
 * apart from Hyperliquid's weight (`RXN_MCP_WEIGHT`). Only when the server was started with `RXN_ELYSIUM_READS` on — the
 * catalog build included, since they only read.
 *
 * What every description says, because every answer does: its source, its time (`asOf`) and Elysium's block height
 * (`block`); what cannot be trusted in words (`warnings`); a price as a DEX pool's (`poolPriceUsd`), never an oracle's —
 * Elysium has none yet; and the way out of Elysium as it is, never «fast and cheap»: a Relay quote of the amount at the
 * moment — no figure of RXN's own — or Elysium's own bridge, its days and no fee for speed.
 *
 * **Each caller its share** (`shares`, `apps/rxn/lib/reads/elysium/share.ts`): a server served beyond its own machine
 * answers many callers from one address, within one budget of each source — GeckoTerminal's about 30 calls a minute
 * whoever asks — so each network address may spend a quarter of each source's minute; past it, a call says when to ask
 * again, and what is kept is still answered. Over stdio or on 127.0.0.1 the server is one person's: no share — unless
 * it stands behind a proxy it trusts to name each caller (`RXN_MCP_TRUST_PROXY`), which listens on 127.0.0.1 and serves
 * the world: then each forwarded address its share as well (`sharesPerCaller`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { ELYSIUM_CHAIN } from '../../../rxn/lib/reads/elysium/chain.ts';
import { ELYSIUM_READS, elysiumInputs, type ElysiumDeps, type ElysiumReadName } from '../../../rxn/lib/reads/elysium/read.ts';
import { ElysiumShareSpentError, reserveOf, type ElysiumShare } from '../../../rxn/lib/reads/elysium/share.ts';
import type { Tool, ToolResult } from '../protocol.ts';

export { createElysiumSources, ELYSIUM_BUDGETS, rpcUrlOf, type ElysiumSources } from '../../../rxn/lib/reads/elysium/sources.ts';
export { callerLimitOf, memoryShares, type ElysiumShare } from '../../../rxn/lib/reads/elysium/share.ts';
export { ELYSIUM_CHAIN } from '../../../rxn/lib/reads/elysium/chain.ts';
export { ELYSIUM_READ_NAMES } from '../../../rxn/lib/reads/elysium/read.ts';
export { ELYSIUM_RPC, ELYSIUM_SWITCH } from '../../../rxn/lib/reads/elysium/switch.ts';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);

/**
 * Whether the server gives each caller a share of every source: over HTTP served beyond this machine, or on it behind
 * a proxy trusted to name each caller (the address its `X-Forwarded-For` gives). Over stdio, or on 127.0.0.1 with no
 * proxy, the server is one person's.
 */
export function sharesPerCaller(o: Readonly<{ http: boolean; host: string; trustProxy: boolean }>): boolean {
  return o.http && (!LOOPBACK.has(o.host) || o.trustProxy);
}

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

/**
 * The five tools. `shares` — each caller's share of the sources, by the network address a call comes from: a call over
 * HTTP reads the sources as that caller (`sources.as`); none — the whole budget is the one person's who runs the server.
 */
export function elysiumTools(deps: ElysiumDeps, shares: ((caller: string) => ElysiumShare) | null = null): readonly Tool[] {
  const inputs = elysiumInputs();
  const tool = (name: ElysiumReadName, title: string, description: string): Tool => ({
    name,
    title,
    description,
    inputSchema: inputs[name],
    annotations: READ,
    run: async (args, context): Promise<ToolResult> => {
      if (!shares || !context?.caller) return ELYSIUM_READS[name](deps, args);
      try {
        return await ELYSIUM_READS[name]({ ...deps, sources: deps.sources.as(reserveOf(shares(context.caller))) }, args);
      } catch (error) {
        /* This caller's share is spent: its words and when to ask again — another caller is still answered. */
        if (error instanceof ElysiumShareSpentError) return { data: { error: error.message, retryInSeconds: Math.max(1, Math.ceil(error.retryInMs / 1000)) }, error: true };
        throw error;
      }
    },
  });
  return [
    tool(
      'elysium_network',
      'Elysium network now',
      'Elysium — Kinetiq’s L2 for Hyperliquid (chain 99901, gas in HYPE) — now: the latest block and the time a block from its RPC, transactions in the last 24 hours (an estimate from sampled blocks, said as one), the HYPE held in Kinetiq’s bridge and the chain’s TVL from DefiLlama. Like every Elysium answer it carries its source, asOf and Elysium’s block height (block), and says in warnings what is old or has no block. Use it for the state of Elysium as a whole.',
    ),
    tool(
      'elysium_new_tokens',
      'New tokens on Elysium',
      'The newest pools on Elysium (GeckoTerminal), newest first: the new token and its quote, age, the pool’s price (poolPriceUsd — a DEX pool’s price, not an oracle’s: Elysium has no price oracle yet), liquidity, 24h volume and trades, FDV, and flags as facts with their numbers — liquidity under $1,000, created under an hour ago, a canonical token’s symbol (HYPE, WHYPE, USDC, KNTQ) at another address. Flags are facts, not advice. With source, asOf and Elysium’s block height. Use it to see what launched on Elysium and how much trades behind it.',
    ),
    tool(
      'elysium_token',
      'Token on Elysium',
      'One token on Elysium by its contract address: its pools on GeckoTerminal and DexScreener, the price in its deepest pool (poolPriceUsd — a DEX pool’s price, not an oracle’s), liquidity summed over them, 24h volume and trades, FDV, the first pool’s age, the holders and the ten largest’s share of the supply when GeckoTerminal gives them, and its flags as facts. With source, asOf and Elysium’s block height. Use it before anyone decides about one token.',
    ),
    tool(
      'elysium_bridge_flows',
      'Elysium bridge flows',
      `What came in and went out through Kinetiq’s bridge to Elysium, day by day (DefiLlama): the HYPE and dollars it held and each day’s change — deposits and withdrawals within a day net out — with the days that rose and fell summed over the window. A withdrawal through this bridge pays out about ${ELYSIUM_CHAIN.exitDays} days after it is asked, so «out» lags, and routes that do not pass it (Relay) are not counted. With source, asOf and Elysium’s block height. Use it to see whether HYPE is flowing into Elysium or out through its own bridge.`,
    ),
    tool(
      'elysium_price_gap',
      'HYPE on Elysium vs HyperCore',
      `HYPE’s price in a DEX pool on Elysium (native HYPE’s pools — which Uniswap v4 and Montra quote — else WHYPE’s; on GeckoTerminal and in DexScreener’s deepest pair — a pool’s price, not an oracle’s: Elysium has no price oracle yet) against HYPE’s mark on HyperCore, in percent and bps, with the way out of Elysium (wayOut): a Relay quote of the amount at the moment — RXN gives no figure for it — or about ${ELYSIUM_CHAIN.exitDays} days through Elysium’s own bridge. A gap is not profit, and the answer does not say whether it is larger or smaller than leaving costs. With source, asOf and Elysium’s block height. Use it to compare HYPE on Elysium with HyperCore.`,
    ),
  ];
}
