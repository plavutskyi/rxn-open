/**
 * The public REST at rxn.gg/v1: its routes, each one of RXN's shared reads
 * (`lib/reads/read.ts`) — the same function, arguments and answer as the MCP tool of the same name — at an address of its
 * own. Read only: no route signs, sends, takes a key or reads anything about an account. This table is the one place a
 * route is said: the server answers from it (`serve.ts`) and the OpenAPI document is drawn from it (`openapi.ts`), so the
 * two never part.
 *
 * Arguments: the market goes in the path, everything else in the query, under the MCP tool's own names and schema
 * (`readInputs(false)` — the free window: no paid history, no paid depth). A query is checked against that schema before
 * the read runs: a field the route does not take, a number that is not one, a value out of range — 400 with why.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import { ELYSIUM_CHAIN } from '../reads/elysium/chain.ts';
import { elysiumInputs, type ElysiumReadName } from '../reads/elysium/read.ts';
import { readInputs, type ReadName } from '../reads/read.ts';
import { checkValue, type JsonSchema } from '../reads/schema.ts';
import { verdictInputs, type VerdictName } from '../reads/verdicts.ts';
import { wireInputs, type WireReadName } from '../reads/wire.ts';

export { V1_LIMITS } from './limits.ts';

/**
 * A route's read: one of RXN's reads (`lib/reads/read.ts`), of its verdicts (`lib/reads/verdicts.ts`), an
 * agent's skill passport (`get_passport`, `lib/skills/passport.ts`), of Elysium's (`lib/reads/elysium/read.ts`) or
 * the market wire (`lib/reads/wire.ts`).
 */
export type V1Read = ReadName | VerdictName | 'get_passport' | ElysiumReadName | WireReadName;

export type V1Route = Readonly<{
  /** The address under `/v1`, its path parameters in braces: `/markets/{coin}/book`. */
  path: string;
  /** The shared read it answers with — the MCP tool of the same name. */
  read: V1Read;
  operationId: string;
  summary: string;
  description: string;
  /** How long its answer is kept on the server (`cache.ts`): how fresh the thing it reads is. */
  ttlMs: number;
  /** The name of its answer's schema in the OpenAPI document (`openapi.ts`). */
  answer: string;
}>;

export const V1_ROUTES: readonly V1Route[] = [
  {
    path: '/markets',
    read: 'list_markets',
    operationId: 'listMarkets',
    summary: 'List markets',
    description: 'Every perpetual market on Hyperliquid that RXN trades — crypto, stocks, indices, commodities, FX, pre-IPO and rates (HIP-3 markets such as `xyz:TSLA` included) — with price, 24h change, volume, open interest, funding, leverage and RXN’s fee. Filter by class, dex or a search word; the busiest first, with a count of markets per class.',
    ttlMs: 15_000,
    answer: 'MarketList',
  },
  {
    path: '/markets/{coin}',
    read: 'get_market',
    operationId: 'getMarket',
    summary: 'One market now',
    description: 'One market now: price (mid, mark, oracle), 24h change and volume, open interest, funding per hour and per year with the next payment, leverage limits (Hyperliquid’s and RXN’s), the best bid and ask with the spread, and the fees an order pays — Hyperliquid’s and RXN’s.',
    ttlMs: 3_000,
    answer: 'Market',
  },
  {
    path: '/markets/{coin}/book',
    read: 'get_order_book',
    operationId: 'getOrderBook',
    summary: 'Order book',
    description: 'The live order book: the best bids and asks with size and orders, the spread, and the dollars resting within 0.5%, 1% and 2% of the middle on each side. Hyperliquid sends 20 levels a side.',
    ttlMs: 2_000,
    answer: 'OrderBook',
  },
  {
    path: '/markets/{coin}/candles',
    read: 'get_candles',
    operationId: 'getCandles',
    summary: 'Candles',
    description: 'Price candles of an interval — open, high, low, close and volume — newest last, up to 500 a call.',
    ttlMs: 10_000,
    answer: 'Candles',
  },
  {
    path: '/markets/{coin}/funding',
    read: 'get_funding',
    operationId: 'getFunding',
    summary: 'Funding and open interest',
    description: 'Funding now — per hour, per 8 hours, per year; positive means longs pay shorts — the next payment, the predicted rate on Hyperliquid, Binance and Bybit with the widest gap, the settled history (up to 7 days) with its average and range, and open interest. A gap between venues is not profit.',
    ttlMs: 30_000,
    answer: 'Funding',
  },
  {
    path: '/markets/{coin}/size',
    read: 'size_for_risk',
    operationId: 'sizeForRisk',
    summary: 'Size for a risk',
    description: '«I can lose $X if my stop is hit» as a position size: the size in coins, its value, the margin it needs at the leverage, and the loss at the stop with Hyperliquid’s and RXN’s fees on the way in and out — RXN’s own ticket arithmetic. Places nothing.',
    ttlMs: 3_000,
    answer: 'Size',
  },
  {
    path: '/markets/{coin}/trades',
    read: 'get_recent_trades',
    operationId: 'getRecentTrades',
    summary: 'Recent trades',
    description: 'The latest trades — price, size, side (`buy`: a taker bought) and time — with the buy and sell volume among them.',
    ttlMs: 2_000,
    answer: 'Trades',
  },
  {
    path: '/markets/{coin}/basis',
    read: 'get_spot_basis',
    operationId: 'getSpotBasis',
    summary: 'Spot and basis',
    description: 'Spot beside the perp: the spot pair on Hyperliquid (BTC → UBTC/USDC), its price, the basis (perp minus spot) in bps, the day’s usual basis (median of 5-minute closes) and whether it stands 15+ bps away from it now. HIP-3 markets and coins without a liquid spot pair have none (`spot: null`).',
    ttlMs: 15_000,
    answer: 'Basis',
  },
  {
    path: '/events',
    read: 'get_events',
    operationId: 'getEvents',
    summary: 'Event calendar',
    description: 'What moves stock, index, commodity and FX markets on Hyperliquid (HIP-3): company earnings, US CPI and jobs reports, Fed decisions and US market closures for the coming days, with RXN’s suggested leverage through each and whether the US market is open now. Give `coin` for one market’s own events; crypto has no calendar here.',
    ttlMs: 60_000,
    answer: 'Events',
  },
  {
    path: '/screener',
    read: 'screen_markets',
    operationId: 'screenMarkets',
    summary: 'Screener',
    description: 'The RXN screener: every market ranked by a view — `volume` (busiest), `movers` (largest 24h move among markets trading $1M+ a day), `funding` (largest funding either way among markets with $1M+ open interest) or `equities` (stocks and indices) — with floors on volume, open interest and leverage.',
    ttlMs: 15_000,
    answer: 'Screener',
  },
];

/**
 * The verdicts' routes: a ready answer in one call — what holding costs, an order checked before signing, the
 * cheapest venue of an asset — each the MCP tool of the same name (`lib/reads/verdicts.ts`). Served, and in the document,
 * only while the deployment's `RXN_VERDICTS` is on (`serve.ts`, `verdicts`); otherwise each is no route (404). An account's
 * risk (`position_risk`) stays the MCP server's: no route here reads an account.
 */
export const VERDICT_ROUTES: readonly V1Route[] = [
  {
    path: '/markets/{coin}/cost-to-hold',
    read: 'cost_to_hold',
    operationId: 'costToHold',
    summary: 'Cost to hold a position',
    description: 'What holding a position costs for a number of days: a market order in and one out on the book now — Hyperliquid’s fee there, RXN’s builder fee, the slippage — and funding at this hour’s rate, at the rate Hyperliquid predicts (its own perps) and as the past week ran, in dollars and as a percent of the position’s value, with the total and a `verdict` in one sentence. Give one of `sizeUsd` or `coins`.',
    ttlMs: 3_000,
    answer: 'CostToHold',
  },
  {
    path: '/markets/{coin}/pretrade',
    read: 'pretrade_check',
    operationId: 'pretradeCheck',
    summary: 'Check an order before signing',
    description: 'A market order on isolated margin checked before anyone signs it: its full price with Hyperliquid’s fee and RXN’s builder fee, the margin, where it would be liquidated and how far that is, the round trip RXN’s ticket guards, this hour’s funding, the oracle and who sets it, a HIP-3 market’s deployer, growth mode and open-interest cap, the calendar’s events — `ok`, what would block it, and warnings as facts with numbers. Places nothing.',
    ttlMs: 2_000,
    answer: 'PretradeCheck',
  },
  {
    path: '/assets/{asset}/best-venue',
    read: 'best_venue',
    operationId: 'bestVenue',
    summary: 'Cheapest venue for an asset',
    description: 'The cheapest dex to enter the same asset on for the same dollars — each venue’s entry at the market now (fees, the book’s slippage, how far its price stands from one reference), the cheapest, by how much and why, funding this hour and the depth on each. `asset` is a market (`xyz:TSLA` — compared from it) or a symbol or name (`TSLA` — from its busiest venue). Another contract or a margin in another token is said, never compared.',
    ttlMs: 2_000,
    answer: 'BestVenue',
  },
];

/**
 * The skills' route: an agent's skill passport — per skill and version, what its trades did, from public
 * fills only, with every request to Hyperliquid it was counted from and its hash, so anyone recounts it (the MCP
 * tool `get_passport` and the package's `verify-passport` do). Served, and in the document, only while the
 * deployment's `RXN_SKILLS` is on (`lib/skills/flag.ts`); otherwise no route (404).
 */
export const SKILL_ROUTES: readonly V1Route[] = [
  {
    path: '/agents/{id}/passport',
    read: 'get_passport',
    operationId: 'getPassport',
    summary: 'An agent’s skill passport',
    description: 'Per skill and version of an agent: its trades, markets, the share that lost, the worst trade, the deepest fall, the average time in a position, the fees and funding paid, whether a trade went outside the skill’s limits (with the fill), and the skill’s age — counted only from public fills of the accounts that signed a run of it, within their runs, that paid a builder fee and carry the agent’s tag (a fill does not name its builder: that is not checked), an open trade at the last whole hour’s price, with every Hyperliquid request it was counted from and the SHA-256 of each answer, and its own hash. Too few trades: «not enough fills», not a number. Hyperliquid answers only an account’s last 10,000 fills: where it no longer answers all of a run, or not every account is read, the passport says «Part of history» and from when it sees each. No rating or score. The past; it promises nothing.',
    ttlMs: 600_000,
    answer: 'Passport',
  },
];

/**
 * Elysium's routes: Kinetiq's L2 for Hyperliquid, read from GeckoTerminal, DexScreener, DefiLlama and its RPC
 * within budgets of their own (`lib/reads/elysium/`). Served — and in the document — only while the deployment's
 * `RXN_ELYSIUM_READS` is on (`serve.ts`, `elysium`); otherwise each is no route (404). Every answer is stamped (`asOf`,
 * `block`, `source`) and says in `warnings` what makes it less than «now»; a price is a DEX pool's (`poolPriceUsd`),
 * never an oracle's.
 */
export const ELYSIUM_ROUTES: readonly V1Route[] = [
  {
    path: '/elysium/network',
    read: 'elysium_network',
    operationId: 'getElysiumNetwork',
    summary: 'Elysium now',
    description: 'Elysium (Kinetiq’s L2 for Hyperliquid, chain 99901, gas in HYPE) now: the latest block (`block`) and the time a block from its RPC, transactions in 24 hours — an estimate from blocks sampled evenly over the day (24; 8 when only the public RPC answers), said as one — the HYPE held in Kinetiq’s bridge and the chain’s TVL from DefiLlama. A source that did not answer is named in `unanswered` and its part is null; what is old or has no block height is said in `warnings`.',
    ttlMs: 30_000,
    answer: 'ElysiumNetwork',
  },
  {
    path: '/elysium/new-tokens',
    read: 'elysium_new_tokens',
    operationId: 'getElysiumNewTokens',
    summary: 'New pools and tokens on Elysium',
    description: 'The newest pools on Elysium (GeckoTerminal), newest first: the new token and its quote, age, the pool’s price (`poolPriceUsd` — a DEX pool’s, not an oracle’s: Elysium has no price oracle yet), liquidity, 24h volume and trades, FDV, and flags as facts with their numbers — liquidity under $1 000, created under an hour ago, a canonical token’s symbol (HYPE, WHYPE, USDC, KNTQ) at another address. Facts, not advice: no flag says whether to trade. Stamped with `asOf`, Elysium’s `block` and `source`.',
    ttlMs: 30_000,
    answer: 'ElysiumNewTokens',
  },
  {
    path: '/elysium/tokens/{address}',
    read: 'elysium_token',
    operationId: 'getElysiumToken',
    summary: 'One token on Elysium',
    description: 'One token on Elysium by its contract address: its pools on GeckoTerminal and DexScreener, the price in its deepest pool (`poolPriceUsd`, `pricePool` — a DEX pool’s, not an oracle’s), liquidity summed over them, 24h volume and trades, FDV, its first pool’s age, its holders and the ten largest’s share when GeckoTerminal gives them, and its flags as facts. Stamped with `asOf`, Elysium’s `block` and `source`.',
    ttlMs: 30_000,
    answer: 'ElysiumToken',
  },
  {
    path: '/elysium/bridge',
    read: 'elysium_bridge_flows',
    operationId: 'getElysiumBridgeFlows',
    summary: 'Flows through the bridge to Elysium',
    description: 'What came in and went out through Kinetiq’s bridge to Elysium, day by day (DefiLlama, `kinetiq-elysium-bridge`): the HYPE and dollars it held and each day’s change — deposits and withdrawals within one day net out — with the window’s days that rose and fell summed. A withdrawal through this bridge is claimable about ' + ELYSIUM_CHAIN.exitDays + ' days after it is asked, so «out» lags; routes that do not pass it (Relay) are not counted. Stamped with `asOf`, Elysium’s `block` and `source`.',
    ttlMs: 300_000,
    answer: 'ElysiumBridgeFlows',
  },
  {
    path: '/elysium/price-gap',
    read: 'elysium_price_gap',
    operationId: 'getElysiumPriceGap',
    summary: 'HYPE on Elysium against HyperCore',
    description: 'HYPE’s price in a DEX pool on Elysium (native HYPE’s pools — which Uniswap v4 and Montra quote — else WHYPE’s; on GeckoTerminal and in DexScreener’s deepest pair — a pool’s price, not an oracle’s) against HYPE’s mark on HyperCore, in percent and bps, with the way out of Elysium (`wayOut`): a Relay quote of the amount at the moment — RXN gives no figure for it — or about ' + ELYSIUM_CHAIN.exitDays + ' days through Elysium’s own bridge. A gap is not profit, and no answer says whether it is larger or smaller than leaving costs. Stamped with `asOf`, Elysium’s `block` and `source`.',
    ttlMs: 15_000,
    answer: 'ElysiumPriceGap',
  },
];

/**
 * The market wire's route: what is new on one market — its earnings and US releases from RXN's calendar, a
 * listing, unusual funding and a big move from Hyperliquid, and on rxn.gg the articles of rxn.gg/news and the SEC filings
 * RXN's editor read — each with its time and source (`lib/reads/wire.ts`, the MCP tool `get_market_wire`). Served, and in
 * the document, only while the deployment's `RXN_WIRE` is on; otherwise no route (404).
 */
export const WIRE_ROUTES: readonly V1Route[] = [
  {
    path: '/markets/{coin}/wire',
    read: 'get_market_wire',
    operationId: 'getMarketWire',
    summary: 'What is new on a market',
    description: 'What is new on one market, each fact with its time and source, the most pressing first in `line`: the company’s earnings and US CPI, jobs and Fed decisions (from RXN’s calendar: Nasdaq, BLS, the Federal Reserve; oil’s EIA and OPEC+ dates; US holidays from NYSE — none for crypto), a listing in its first week, funding past the highest or below the lowest of the settled week, the day’s move of a HIP-3 market that is not crypto past 5% on $1M traded, and the articles of rxn.gg/news and SEC filings RXN’s editor read for it. Recent items go back up to 7 days, scheduled ones up to 7 days ahead. Facts, not advice.',
    ttlMs: 60_000,
    answer: 'MarketWire',
  },
];

/** The deployment's switches its routes stand behind (`serve.ts`): each set of routes beyond the reads behind its own. */
export type V1Switches = Readonly<{
  /** The verdicts' routes (`RXN_VERDICTS`). */
  verdicts?: boolean;
  /** The skills' route (`RXN_SKILLS`). */
  skills?: boolean;
  /** Elysium's routes (`RXN_ELYSIUM_READS`). */
  elysium?: boolean;
  /** The market wire's route (`RXN_WIRE`). */
  wire?: boolean;
  /** A receipt on every answer and `POST /v1/verify` (`RXN_RECEIPTS`) — no route of the table: `serve.ts` answers it. */
  receipts?: boolean;
}>;

/** The routes a deployment serves: the reads always, each set beyond them while its switch is on. */
export const routesOf = (on: V1Switches = {}): readonly V1Route[] => [...V1_ROUTES, ...(on.verdicts ? VERDICT_ROUTES : []), ...(on.skills ? SKILL_ROUTES : []), ...(on.elysium ? ELYSIUM_ROUTES : []), ...(on.wire ? WIRE_ROUTES : [])];

/**
 * Bounds the REST holds numbers to, above the reads' own schema — a price, a sum of dollars, a floor — so `1e300` is a
 * 400, not arithmetic. Only here: the MCP server's schema stays as it is.
 */
export const REST_BOUNDS: Readonly<Record<string, number>> = {
  stop: 1e9,
  entry: 1e9,
  riskUsd: 1e9,
  minVolumeUsd: 1e13,
  minOpenInterestUsd: 1e13,
};

const bounded = (schema: JsonSchema): JsonSchema => ({
  ...schema,
  properties: Object.fromEntries(Object.entries(schema.properties ?? {}).map(([name, field]) => [name, REST_BOUNDS[name] !== undefined && field.maximum === undefined ? { ...field, maximum: REST_BOUNDS[name] } : field])),
});

/** Each read's arguments as the REST takes them: the free window only, numbers within `REST_BOUNDS`; the verdicts' as the MCP's. */
export const V1_INPUTS: Readonly<Record<V1Read, JsonSchema>> = {
  ...(Object.fromEntries(Object.entries(readInputs(false)).map(([name, schema]) => [name, bounded(schema)])) as Record<ReadName, JsonSchema>),
  ...verdictInputs(),
  ...elysiumInputs(),
  ...wireInputs(),
  get_passport: { type: 'object', properties: { id: { type: 'string', pattern: '^[a-z0-9-]{3,20}$', description: 'The agent’s address on rxn.gg: `trend-rider` for rxn.gg/agents/trend-rider.' } }, required: ['id'], additionalProperties: false },
};

/** The route a path under `/v1` names, with its path parameters; null — no such route (a set's too while its switch is off). */
export function routeOf(segments: readonly string[], on: V1Switches = {}): Readonly<{ route: V1Route; params: Readonly<Record<string, string>> }> | null {
  for (const route of routesOf(on)) {
    const parts = route.path.split('/').slice(1);
    if (parts.length !== segments.length) continue;
    const params: Record<string, string> = {};
    const fits = parts.every((part, i) => {
      const name = /^\{(.+)\}$/.exec(part)?.[1];
      if (!name) return part === segments[i];
      params[name] = segments[i]!;
      return segments[i] !== '';
    });
    if (fits) return { route, params };
  }
  return null;
}

/** The names of a route's path parameters, in order. */
export const pathParamsOf = (route: V1Route): readonly string[] => [...route.path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);

const NUMBER = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;

/**
 * A route's arguments from its path and query, checked against its read's schema: the arguments, or why not. A query's
 * text is read by the field's type — a number, a whole number, `true`/`false` — and a field given twice is refused.
 */
export function argsOf(route: V1Route, params: Readonly<Record<string, string>>, query: URLSearchParams): Readonly<{ args: Readonly<Record<string, unknown>> } | { problem: string }> {
  const schema = V1_INPUTS[route.read];
  const fields = schema.properties ?? {};
  const inPath = new Set(pathParamsOf(route));
  const args: Record<string, unknown> = { ...params };
  const seen = new Set<string>();
  for (const [key, text] of query) {
    if (seen.has(key)) return { problem: `${key} is given twice` };
    seen.add(key);
    if (inPath.has(key)) return { problem: `${key} goes in the path, not the query` };
    const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
    if (!field) return { problem: `${key} is not a parameter of this route${Object.keys(fields).some((k) => !inPath.has(k)) ? ` (it takes: ${Object.keys(fields).filter((k) => !inPath.has(k)).join(', ')})` : ''}` };
    if (field.type === 'number' || field.type === 'integer') {
      if (!NUMBER.test(text.trim())) return { problem: `${key} must be a number` };
      args[key] = Number(text.trim());
    } else if (field.type === 'boolean') {
      if (text !== 'true' && text !== 'false') return { problem: `${key} must be true or false` };
      args[key] = text === 'true';
    } else args[key] = text;
  }
  const problem = checkValue(schema, args, 'arguments');
  return problem ? { problem: problem.replace(/^arguments\./, '') } : { args };
}
