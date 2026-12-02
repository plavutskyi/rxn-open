/**
 * The answers of Elysium's routes described in OpenAPI 3.1 — `openapi.ts` adds them to the document only
 * while the deployment serves the routes (`RXN_ELYSIUM_READS`). The answers are the shared reads' own
 * (`lib/reads/elysium/read.ts`); a test answers every route on recorded sources and checks each against its schema
 * (`elysium-v1.test.mjs`).
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import type { TokenFactCode } from '../../engine/elysium.ts';
import { ELYSIUM_CHAIN } from '../reads/elysium/chain.ts';
import { POOL_ID_PATTERN } from '../reads/elysium/parse.ts';

type Schema = Readonly<Record<string, unknown>>;

const obj = (properties: Readonly<Record<string, unknown>>, optional: readonly string[] = []): Schema => ({
  type: 'object',
  properties,
  required: Object.keys(properties).filter((k) => !optional.includes(k)),
  additionalProperties: false,
});
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const orNull = (schema: Schema): Schema => ({ oneOf: [schema, { type: 'null' }] });
const NUM = { type: 'number' } as const;
const INT = { type: 'integer' } as const;
const STR = { type: 'string' } as const;
const TIME = { type: 'string', format: 'date-time' } as const;
const N_NUM = { type: ['number', 'null'] } as const;
const N_INT = { type: ['integer', 'null'] } as const;
const N_STR = { type: ['string', 'null'] } as const;
const N_TIME = { type: ['string', 'null'], format: 'date-time' } as const;
const ADDRESS = { type: 'string', pattern: '^0x[0-9a-f]{40}$', description: 'A contract address, in lower case; native HYPE — the gas, with no contract — is the zero address.' } as const;
const POOL = { type: 'string', pattern: POOL_ID_PATTERN, description: 'A pool’s id, in lower case: its contract’s address, or — on a DEX that keeps every pool in one contract, such as Uniswap v4 or Montra — its 32-byte id.' } as const;
const UNREAD = { ...INT, description: 'How many pools or pairs of Elysium the sources listed that RXN could not read — an id or a token in a form its reader does not know; said in warnings too. Absent when everything listed was read: not read is never «none».' } as const;
const UNANSWERED = { type: 'array', items: STR, description: 'The sources that did not answer, in words; their parts are null — never a zero.' } as const;
const WARNINGS = { type: 'array', items: STR, description: 'What makes this answer less than «now», in words with the number: no block height (the RPC did not answer), a latest block older than a minute (the RPC lags or the chain stands), a source’s figure older than it should be. Absent when there is nothing to say.' } as const;
const AS_OF = { ...TIME, description: 'When the oldest of this answer’s sources was asked — not when the answer was told.' } as const;
const POOL_PRICE = { ...N_NUM, description: 'The price in a DEX pool on Elysium, in dollars: what that pool trades at — not an oracle’s. Elysium has no price oracle yet.' } as const;

const HYPE_TOKEN = { type: 'string', enum: ['HYPE', 'WHYPE'], description: 'Which HYPE the price is of: native HYPE’s pools, or WHYPE’s.' } as const;
const FACT_CODES: readonly TokenFactCode[] = ['liquidity-under-1k', 'created-under-1h', 'top10-holders', 'symbol-of-canonical'];
const TRADES = obj({ buys: N_NUM, sells: N_NUM, total: N_NUM });

export const ELYSIUM_SCHEMAS: Readonly<Record<string, Schema>> = {
  ElysiumBlock: {
    ...obj({
      height: { ...INT, description: 'Elysium’s latest block by its RPC when the answer was put together.' },
      at: { ...N_TIME, description: 'That block’s own time.' },
      ageSec: { ...N_NUM, description: 'How old that block was then, in seconds; a block is 100 ms.' },
      rpc: { type: 'string', enum: ['own', 'public'], description: 'Which RPC answered: the deployment’s own, or the public one it falls back on.' },
    }),
    description: 'The stamp of an answer: Elysium’s block height. The figures of GeckoTerminal, DexScreener and DefiLlama are theirs as of about then — not read at that block.',
  },
  ElysiumFlag: {
    ...obj({
      code: { type: 'string', enum: [...FACT_CODES] },
      value: { type: ['number', 'string'], description: 'The fact’s number: dollars, minutes, a percent — or the canonical address a symbol copies.' },
      fact: STR,
    }),
    description: 'A fact about a token with its number — never a verdict.',
  },
  ElysiumPool: obj({
    pool: POOL,
    name: N_STR,
    dex: N_STR,
    createdAt: N_TIME,
    ageMinutes: N_INT,
    token: obj({ address: ADDRESS, symbol: N_STR, name: N_STR, canonical: { ...N_STR, description: 'Elysium’s canonical token at this address, by Elysium’s own documentation (WHYPE, USDC, KNTQ) — or HYPE for native HYPE, the zero address — or null.' } }),
    quote: obj({ address: ADDRESS, symbol: N_STR, canonical: N_STR }),
    poolPriceUsd: POOL_PRICE,
    liquidityUsd: N_NUM,
    volume24hUsd: N_NUM,
    trades24h: TRADES,
    fdvUsd: N_NUM,
    marketCapUsd: N_NUM,
    change24hPct: N_NUM,
    flags: { type: 'array', items: ref('ElysiumFlag') },
    source: { type: 'string', enum: ['GeckoTerminal', 'DexScreener'] },
  }),
  ElysiumNetwork: obj(
    {
      chain: obj({ name: STR, by: STR, chainId: INT, gas: STR }),
      asOf: AS_OF,
      block: orNull(ref('ElysiumBlock')),
      blockTimeSec: { ...N_NUM, description: 'Seconds a block, measured over the last blocks (10 000 at most).' },
      transactions24h: orNull({ ...obj({ estimate: INT, meanPerBlock: NUM, blocksIn24h: INT, sampledBlocks: INT, method: STR }), description: 'An estimate from sampled blocks, never a count.' }),
      bridge: orNull(obj({ hypeHeld: N_NUM, usdHeld: N_NUM, asOf: TIME, source: STR })),
      tvl: orNull(obj({ usd: N_NUM, change24hPct: N_NUM, asOf: TIME, source: STR })),
      source: STR,
      warnings: WARNINGS,
      unanswered: UNANSWERED,
    },
    ['warnings', 'unanswered'],
  ),
  ElysiumNewTokens: obj({ chain: STR, asOf: AS_OF, block: orNull(ref('ElysiumBlock')), pools: { type: 'array', items: ref('ElysiumPool') }, total: INT, unread: UNREAD, source: STR, note: STR, warnings: WARNINGS }, ['unread', 'warnings']),
  ElysiumToken: obj(
    {
      address: ADDRESS,
      symbol: N_STR,
      name: N_STR,
      canonical: N_STR,
      asOf: AS_OF,
      block: orNull(ref('ElysiumBlock')),
      poolPriceUsd: POOL_PRICE,
      pricePool: { type: ['string', 'null'], pattern: POOL_ID_PATTERN, description: 'The pool `poolPriceUsd` is from: the deepest that gives a price.' },
      liquidityUsd: N_NUM,
      volume24hUsd: N_NUM,
      trades24h: TRADES,
      fdvUsd: N_NUM,
      marketCapUsd: N_NUM,
      firstPoolAt: N_TIME,
      ageMinutes: N_INT,
      holders: orNull(obj({ count: N_INT, top10Pct: N_NUM, asOf: N_TIME, source: STR })),
      flags: { type: 'array', items: ref('ElysiumFlag') },
      pools: { type: 'array', items: ref('ElysiumPool') },
      totalPools: INT,
      unread: UNREAD,
      source: STR,
      note: STR,
      warnings: WARNINGS,
      unanswered: UNANSWERED,
    },
    ['unread', 'warnings', 'unanswered'],
  ),
  ElysiumBridgeFlows: obj(
    {
      bridge: STR,
      asOf: AS_OF,
      block: orNull(ref('ElysiumBlock')),
      held: obj({ hype: N_NUM, usd: N_NUM, asOf: { ...N_TIME, description: 'The day of DefiLlama’s last figure.' } }),
      days: {
        type: 'array',
        items: obj({ date: { type: 'string', format: 'date' }, hypeHeld: N_NUM, usdHeld: N_NUM, netHype: N_NUM, netUsd: N_NUM, direction: { type: ['string', 'null'], enum: ['in', 'out', 'flat', null] } }),
      },
      window: obj({ days: INT, inHype: N_NUM, outHype: N_NUM, netHype: N_NUM, netUsd: N_NUM }),
      source: STR,
      note: STR,
      warnings: WARNINGS,
    },
    ['warnings'],
  ),
  ElysiumPriceGap: obj(
    {
      asOf: AS_OF,
      block: orNull(ref('ElysiumBlock')),
      hypercore: orNull({ ...obj({ coin: STR, mark: N_NUM, oracle: N_NUM, source: STR }), description: 'HYPE on HyperCore: its perp’s mark and HyperCore’s own oracle price, from Hyperliquid.' }),
      hype: obj({
        tokens: { ...obj({ HYPE: ADDRESS, WHYPE: STR }), description: 'HYPE on Elysium as a pool holds it: native HYPE (the zero address) — which the pools of Uniswap v4 and Montra quote — and WHYPE, at the address Elysium’s documentation gives.' },
        geckoterminal: orNull(obj({ token: HYPE_TOKEN, poolPriceUsd: POOL_PRICE, gapPct: N_NUM, gapBps: N_NUM })),
        dexscreener: orNull(obj({ token: HYPE_TOKEN, poolPriceUsd: POOL_PRICE, pool: POOL, dex: N_STR, liquidityUsd: N_NUM, gapPct: N_NUM, gapBps: N_NUM })),
      }),
      wayOut: {
        ...obj({
          relay: { ...STR, description: 'Relay’s side of the way out, in words: a quote of the amount asked at the moment. RXN gives no figure for it — a route’s price moves with the amount, the hour and the direction.' },
          bridgeDays: { ...NUM, description: 'Elysium’s own bridge: about how many days a withdrawal waits before it pays out, with no fee for speed.' },
          words: STR,
          source: STR,
        }),
        description: `The way out of Elysium a gap is weighed against: a Relay quote of the amount at the moment — no figure of RXN’s own — or about ${ELYSIUM_CHAIN.exitDays} days through Elysium’s own bridge. No answer says whether the gap is larger or smaller than leaving costs.`,
      },
      source: STR,
      note: STR,
      warnings: WARNINGS,
      unanswered: UNANSWERED,
    },
    ['warnings', 'unanswered'],
  ),
};
