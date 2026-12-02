/**
 * The public REST described in OpenAPI 3.1, served at rxn.gg/v1/openapi.json. Drawn from the route table
 * (`routes.ts`) and the reads' own argument schemas (`lib/reads/read.ts`, `readInputs(false)`) — never a second
 * description of a parameter — with the schema of each answer said here. A test answers every route on recorded
 * Hyperliquid data and checks each answer against its schema (`v1.test.mjs`).
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import { MARKET_CLASSES } from '../market/classes.ts';
import { INTERVALS } from '../reads/read.ts';
import type { JsonSchema } from '../reads/schema.ts';
import { isVerdict } from '../reads/verdicts.ts';
import { ELYSIUM_SCHEMAS } from './elysium-openapi.ts';
import { RECEIPT_SCHEMAS, verifyPath, withReceipts } from './receipts-openapi.ts';
import { pathParamsOf, routesOf, V1_INPUTS, V1_LIMITS, type V1Route, type V1Switches } from './routes.ts';
import { SKILL_SCHEMAS, SKILLS_TAG } from './skills-openapi.ts';
import { VERDICT_SCHEMAS, VERDICTS_TAG } from './verdicts-openapi.ts';
import { WIRE_SCHEMAS } from './wire-openapi.ts';
import { WEBHOOK_SCHEMAS, WEBHOOK_SECURITY, webhookDeliveries, webhookPaths } from './webhooks/openapi.ts';

/** The API's version as its document says it; a change that breaks a caller is a new `/v2`, never a change here. */
export const V1_VERSION = '1.1.0';

type Schema = Readonly<Record<string, unknown>>;

const nullable = (type: 'number' | 'integer' | 'string' | 'boolean'): Schema => ({ type: [type, 'null'] });
const NUM = { type: 'number' } as const;
const INT = { type: 'integer' } as const;
const STR = { type: 'string' } as const;
const BOOL = { type: 'boolean' } as const;
const TIME = { type: 'string', format: 'date-time' } as const;
const N_NUM = nullable('number');
const obj = (properties: Readonly<Record<string, unknown>>, optional: readonly string[] = []): Schema => ({
  type: 'object',
  properties,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
  additionalProperties: false,
});
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const orNull = (schema: Schema): Schema => ({ oneOf: [schema, { type: 'null' }] });
const NETWORK = { type: 'string', enum: ['mainnet', 'testnet'] } as const;
const SIDES = { type: 'object', properties: { bids: N_NUM, asks: N_NUM }, required: ['bids', 'asks'], additionalProperties: false } as const;

const MARKET_FIELDS = {
  coin: { type: 'string', description: 'The market as Hyperliquid names it: `BTC`, `xyz:TSLA`.' },
  name: STR,
  dex: { type: 'string', description: '`hyperliquid` for Hyperliquid’s own perps, else the HIP-3 dex.' },
  class: { type: ['string', 'null'], enum: [...MARKET_CLASSES, null] },
  className: nullable('string'),
  preipo: { type: 'boolean', const: true, description: 'Present on a pre-IPO contract, whatever its class: a price the venue sets for a company with its own oracle, in a unit of its own — never a share’s price. Once the company lists, its contract stands among the stocks (`class: "stocks"`) and still says this.' },
  price: N_NUM,
  mark: N_NUM,
  oracle: N_NUM,
  change24hPct: N_NUM,
  volume24hUsd: N_NUM,
  openInterestUsd: N_NUM,
  fundingHourlyPct: N_NUM,
  fundingAnnualPct: N_NUM,
  maxLeverage: NUM,
  rxnMaxLeverage: NUM,
  isolatedOnly: BOOL,
  growthMode: BOOL,
  rxnFeeBps: { type: 'object', properties: { taker: NUM, postOnly: NUM }, required: ['taker', 'postOnly'], additionalProperties: false },
} as const;

/** The answers' schemas, by the name each route gives (`routes.ts`, `answer`). */
export const V1_SCHEMAS: Readonly<Record<string, Schema>> = {
  MarketSummary: obj(MARKET_FIELDS, ['preipo']),
  MarketList: obj(
    {
      network: NETWORK,
      asOf: TIME,
      markets: { type: 'array', items: ref('MarketSummary') },
      total: INT,
      classes: { type: 'object', additionalProperties: obj({ name: STR, markets: INT }) },
      allMarkets: obj({ markets: INT, volume24hUsd: N_NUM, openInterestUsd: N_NUM }),
      unanswered: { type: 'array', items: STR, description: 'HIP-3 dexes that did not answer: their markets are left out, never guessed.' },
    },
    ['unanswered'],
  ),
  Screener: obj(
    {
      network: NETWORK,
      asOf: TIME,
      view: { type: 'string', enum: ['volume', 'movers', 'funding', 'equities'] },
      rows: { type: 'array', items: ref('MarketSummary') },
      total: INT,
    },
  ),
  Market: obj({
    ...MARKET_FIELDS,
    bestBid: N_NUM,
    bestAsk: N_NUM,
    spreadBps: N_NUM,
    nextFunding: TIME,
    fees: obj({ hyperliquidTakerPct: N_NUM, hyperliquidMakerPct: N_NUM, rxnTakerPct: NUM, rxnPostOnlyPct: NUM, note: STR }),
    minOrderUsd: NUM,
  }, ['preipo']),
  OrderBook: obj({
    coin: STR,
    time: TIME,
    mid: N_NUM,
    spreadBps: N_NUM,
    bids: { type: 'array', items: obj({ price: NUM, size: NUM, orders: INT }) },
    asks: { type: 'array', items: obj({ price: NUM, size: NUM, orders: INT }) },
    depthUsd: orNull(obj({ 'within0.5Pct': SIDES, within1Pct: SIDES, within2Pct: SIDES })),
    note: STR,
  }),
  Candles: obj({
    coin: STR,
    interval: { type: 'string', enum: [...INTERVALS] },
    candles: { type: 'array', items: obj({ time: TIME, open: NUM, high: NUM, low: NUM, close: NUM, volume: NUM }) },
  }),
  Funding: obj({
    coin: STR,
    now: obj({ hourlyPct: N_NUM, per8hPct: N_NUM, annualPct: N_NUM, nextPayment: TIME }),
    openInterest: obj({ usd: N_NUM, coins: N_NUM }),
    predicted: orNull(
      obj({
        hyperliquidHourlyPct: N_NUM,
        binanceHourlyPct: N_NUM,
        bybitHourlyPct: N_NUM,
        widestGap: orNull(obj({ hourlyPct: N_NUM, paysMost: { type: 'string', enum: ['hyperliquid', 'binance', 'bybit'] }, paysLeast: { type: 'string', enum: ['hyperliquid', 'binance', 'bybit'] } })),
      }),
    ),
    history: orNull(obj({ hours: NUM, meanHourlyPct: N_NUM, medianHourlyPct: N_NUM, minHourlyPct: N_NUM, maxHourlyPct: N_NUM, longsPaidShare: N_NUM })),
    note: STR,
  }),
  Size: obj({
    coin: STR,
    side: { type: 'string', enum: ['long', 'short'] },
    entry: N_NUM,
    stop: NUM,
    leverage: NUM,
    size: { type: 'string', description: 'The size in coins as Hyperliquid takes it: the market’s lot.' },
    coins: NUM,
    valueUsd: N_NUM,
    marginUsd: N_NUM,
    lossAtStopUsd: N_NUM,
    problem: { type: ['string', 'null'], description: 'Why no size fits, in words; null when it does.' },
    note: STR,
  }),
  Trades: obj({
    coin: STR,
    trades: { type: 'array', items: obj({ price: NUM, size: NUM, side: { type: 'string', enum: ['buy', 'sell'] }, time: TIME, valueUsd: N_NUM }) },
    buyUsd: N_NUM,
    sellUsd: N_NUM,
  }),
  Basis: {
    oneOf: [
      obj({ coin: STR, spot: { type: 'null' }, note: STR }),
      obj({
        coin: STR,
        spot: obj({ pair: STR, coin: STR, price: N_NUM, volume24hUsd: N_NUM }),
        perpPrice: N_NUM,
        basis: orNull(obj({ bps: N_NUM, pct: N_NUM, usd: N_NUM })),
        dayMedianBps: N_NUM,
        awayFromUsualBps: N_NUM,
        signal: BOOL,
        historyBars: INT,
      }),
    ],
  },
  Events: {
    oneOf: [
      obj({ coin: STR, events: { type: 'array', maxItems: 0 }, note: STR }),
      obj({
        coin: nullable('string'),
        usMarket: { oneOf: [obj({ open: { const: true }, closes: TIME }), obj({ open: { const: false }, opens: TIME, why: { type: 'string', enum: ['night', 'weekend', 'holiday'] } }), { type: 'null' }] },
        events: {
          type: 'array',
          items: obj({
            kind: { type: 'string', enum: ['earnings', 'cpi', 'jobs', 'fomc', 'eia', 'opec', 'closed'] },
            title: STR,
            at: TIME,
            until: { oneOf: [TIME, { type: 'null' }] },
            soon: BOOL,
            suggestedMaxLeverage: NUM,
            aboveAdvice: BOOL,
            source: STR,
          }),
        },
      }),
    ],
  },
  Index: obj({ name: STR, version: STR, readOnly: { const: true }, openapi: { type: 'string', format: 'uri' }, docs: { type: 'string', format: 'uri' }, routes: { type: 'array', items: STR }, limits: obj({ requestsPerMinute: INT }) }),
  Error: obj({ error: STR, retryInSeconds: { type: 'integer', minimum: 1 } }, ['retryInSeconds']),
};

/** A parameter's own schema: the read's, without the words that go on the parameter itself. */
const paramSchema = (schema: JsonSchema): Schema => {
  const { description: _description, ...rest } = schema;
  return rest;
};

const LIMIT_HEADERS = {
  'RateLimit-Limit': { description: `Requests an address may make a minute (${V1_LIMITS.perMinute}).`, schema: INT },
  'RateLimit-Remaining': { description: 'Requests left in the current minute.', schema: INT },
  'RateLimit-Reset': { description: 'Seconds until the oldest request of the minute stops counting.', schema: INT },
  'RateLimit-Policy': { description: `The limit and its window: \`${V1_LIMITS.perMinute};w=60\`.`, schema: STR },
} as const;

const failure = (description: string, headers: Readonly<Record<string, unknown>> = LIMIT_HEADERS) => ({ description, headers, content: { 'application/json': { schema: ref('Error') } } });

const METHODS = 'Read only: `GET` and `HEAD` (and `OPTIONS` for a browser); any other method answers 405 with `Allow: GET, HEAD, OPTIONS`. An address under `/v1` that is not a route answers 404.';

const isElysium = (route: V1Route) => route.read.startsWith('elysium_');

/** A route's failures past 400: Hyperliquid's routes' and Elysium's each in their own words. */
function failuresOf(route: V1Route, schema: JsonSchema): Readonly<Record<string, unknown>> {
  const wait = (description: string) => ({ ...LIMIT_HEADERS, 'Retry-After': { description, schema: INT } });
  if (isElysium(route)) {
    return {
      ...('address' in (schema.properties ?? {}) ? { '404': failure('No pool on Elysium trades this token, on GeckoTerminal or on DexScreener; `/elysium/new-tokens` lists the newest pools.') } : {}),
      '429': failure(`This address asked more than ${V1_LIMITS.perMinute} times this minute, or its misses asked a source more than its share (a quarter of RXN’s budget of that source a minute); \`Retry-After\` and \`retryInSeconds\` say when to ask again.`, wait('Seconds until one more request fits.')),
      '502': failure('No source of this read answered as it should; ask again.'),
      '503': failure('RXN’s budget of a source — GeckoTerminal, DexScreener, DefiLlama or Elysium’s RPC — is spent for now; `Retry-After` says when to ask again.', wait('Seconds until the budget frees.')),
    };
  }
  return {
    ...('coin' in (schema.properties ?? {}) || 'asset' in (schema.properties ?? {}) ? { '404': failure('No such market on Hyperliquid; `/markets` lists every name.') } : {}),
    ...(route.read === 'get_passport' ? { '404': failure('No such agent on rxn.gg.') } : {}),
    '429': failure(`This address asked more than ${V1_LIMITS.perMinute} times this minute, or its misses cost Hyperliquid more than its share (${V1_LIMITS.callerWeightPerMinute} of weight a minute); \`Retry-After\` and \`retryInSeconds\` say when to ask again.`, wait('Seconds until one more request fits.')),
    '502': failure('Hyperliquid did not answer as it should; ask again.'),
    '503': failure('The server’s share of Hyperliquid’s request weight is spent for now; `Retry-After` says when to ask again.', wait('Seconds until the weight frees.')),
  };
}

/** The switches the deployment serves its routes by (`routes.ts`): the document describes the routes they serve, no more. */
export type OpenApiOptions = V1Switches;

/** The whole document, for a deployment at `origin` (`https://rxn.gg` on production): the routes it serves, no more. */
export function openApiOf(origin = 'https://rxn.gg', options: OpenApiOptions = {}): Schema {
  const verdicts = options.verdicts === true;
  const skills = options.skills === true;
  const elysium = options.elysium === true;
  const wire = options.wire === true;
  const receipts = options.receipts === true;
  const paths: Record<string, unknown> = {};
  for (const route of routesOf(options)) {
    const schema = V1_INPUTS[route.read];
    const inPath = new Set(pathParamsOf(route));
    const required = new Set(schema.required ?? []);
    const parameters = Object.entries(schema.properties ?? {}).map(([name, field]) => ({
      name,
      in: inPath.has(name) ? 'path' : 'query',
      required: inPath.has(name) || required.has(name),
      description: field.description,
      schema: paramSchema(field),
    }));
    paths[route.path] = {
      description: METHODS,
      get: {
        operationId: route.operationId,
        summary: route.summary,
        description: route.description,
        tags: [route.read === 'get_passport' ? SKILLS_TAG.name : isVerdict(route.read) ? VERDICTS_TAG.name : isElysium(route) ? 'Elysium' : 'Markets'],
        parameters,
        responses: {
          '200': { description: 'The answer — the same as the MCP tool `' + route.read + '` gives.', headers: LIMIT_HEADERS, content: { 'application/json': { schema: ref(route.answer) } } },
          '400': failure('A parameter the route does not take, or a value it cannot read; `error` says which.'),
          ...failuresOf(route, schema),
        },
      },
    };
  }
  paths['/'] = {
    description: METHODS,
    get: { operationId: 'getIndex', summary: 'The API at a glance', description: 'Its name, version, routes and limit, and where this document is. Not counted against the limit.', tags: ['About'], responses: { '200': { description: 'The index.', content: { 'application/json': { schema: ref('Index') } } } } },
  };
  /* The receipts: the check of one, while the deployment puts them on its answers. */
  if (receipts) paths['/verify'] = verifyPath(failure);
  paths['/openapi.json'] = {
    description: METHODS,
    get: { operationId: 'getOpenApi', summary: 'This document', description: 'OpenAPI 3.1. Not counted against the limit.', tags: ['About'], responses: { '200': { description: 'The document.', content: { 'application/json': { schema: { type: 'object', required: ['openapi', 'info', 'paths'] } } } } } },
  };
  return {
    openapi: '3.1.0',
    info: {
      title: 'RXN public API',
      version: V1_VERSION,
      summary: 'Read-only Hyperliquid perps data, worked out with RXN’s own functions.',
      description: `Markets, the screener, one market, its order book, trades, candles, funding, spot and basis, a position size for a risk and the event calendar — the same reads as RXN’s MCP server, with the same answers — and webhooks for market events. Read only: there is no route that signs, sends an order, takes a key or reads an account. Free, with no key: ${V1_LIMITS.perMinute} requests a minute per address, said in the \`RateLimit-*\` headers, and a share of Hyperliquid’s request weight per address for answers not kept on the server; past either, 429 with \`Retry-After\`. Read only: any method but GET and HEAD answers 405; an address that is no route, 404. Answers are kept a few seconds on the server, and every read shares one budget of Hyperliquid’s request weight. Prices are Hyperliquid’s own; this is information, not financial advice. When you show these numbers, please name RXN (rxn.gg) as the source.`,
      contact: { name: 'RXN', url: `${origin}/docs/developers#rest` },
    },
    externalDocs: { description: 'RXN for developers', url: `${origin}/docs/developers#rest` },
    servers: [{ url: `${origin}/v1` }],
    tags: [
      { name: 'Markets', description: 'Hyperliquid perps — Hyperliquid’s own and every HIP-3 dex.' },
      ...(verdicts ? [VERDICTS_TAG] : []),
      ...(skills ? [SKILLS_TAG] : []),
      ...(elysium ? [{ name: 'Elysium', description: 'Elysium, Kinetiq’s L2 for Hyperliquid (chain 99901): the chain, new pools and tokens with their facts, the bridge’s flows, HYPE against HyperCore — from GeckoTerminal, DexScreener, DefiLlama and its RPC, read only.' }] : []),
      { name: 'About', description: 'The API itself.' },
      { name: 'Webhooks', description: 'Market events sent to your address, signed: new listings, funding records, price levels.' },
    ],
    paths: { ...paths, ...webhookPaths() },
    webhooks: webhookDeliveries(),
    components: { schemas: schemasOf(options), securitySchemes: WEBHOOK_SECURITY },
  };
}

/** The document's schemas for the routes a deployment serves — each answer with its receipt while receipts are on. */
function schemasOf(options: OpenApiOptions): Record<string, Schema> {
  const all = { ...V1_SCHEMAS, ...(options.verdicts ? VERDICT_SCHEMAS : {}), ...(options.skills ? SKILL_SCHEMAS : {}), ...(options.elysium ? ELYSIUM_SCHEMAS : {}), ...(options.wire ? WIRE_SCHEMAS : {}), ...WEBHOOK_SCHEMAS };
  return options.receipts ? { ...withReceipts(all, routesOf(options).map((r) => r.answer)), ...RECEIPT_SCHEMAS } : all;
}
