/**
 * RXN's reads of Elysium for agents and developers — one implementation, two doors, as RXN's other reads
 * (`../read.ts`): five tools of RXN's MCP server (`apps/rxn-mcp/src/tools/elysium.ts`) and five routes of the public
 * REST at rxn.gg/v1/elysium (`lib/v1`). Read only: nothing signs, nothing sends, no key is read — the RPC's own address
 * included, which no answer ever says. Behind `RXN_ELYSIUM_READS` (`switch.ts`), off by default.
 *
 * - `elysium_network` — the chain now: the time a block, transactions in 24 hours (an estimate from sampled blocks, said
 *   as one), the HYPE in the bridge, the TVL.
 * - `elysium_new_tokens` — the newest pools and their tokens: age, the pool's price, liquidity, 24h volume and trades,
 *   FDV, and flags as facts with their numbers.
 * - `elysium_token` — one token: its pools on both sources, liquidity, holders when the source gives them, flags.
 * - `elysium_bridge_flows` — what came in and went out through the bridge, day by day.
 * - `elysium_price_gap` — HYPE's price in a DEX pool on Elysium against HYPE's mark on HyperCore, and the way out of
 *   Elysium as it is: a Relay quote of the amount at the moment, or its own bridge's days with no fee for speed — never a
 *   percent of RXN's own, never «larger» or «smaller» than what leaving costs.
 *
 * **Every answer says where it stands** (`stampOf`): `asOf` — when its sources were asked — `block` — Elysium's latest
 * block by its RPC then, its height, time and age — and its `source`. An answer that cannot be trusted says so in words
 * (`warnings`), never in zeros: the RPC silent (no block height), its latest block older than a minute (the RPC lags or
 * the chain stands), a day's figure or the holders older than they should be. A source that fails is named in
 * `unanswered`, its part null. Nothing read at all is an error in words. A source's budget spent throws
 * `ElysiumSpentError` (the REST's 503, the MCP's «ask again in N s») when nothing could be read.
 *
 * **A price is a DEX pool's, not an oracle's** (`POOL_PRICE_WORDS`): every price field is `poolPriceUsd`. Elysium has no
 * price oracle yet — its documentation ships the HyperCore read precompile in a later upgrade (`ELYSIUM_DOCS.marketData`).
 *
 * The arithmetic is the engine's (`engine/elysium.ts`) — the way out's words too. Each source is read within its own
 * budget (`sources.ts`), apart from Hyperliquid's weight.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { ageMsOf, blockTimeOf, bridgeFlows, canonicalAt, dayChangePct, ELYSIUM_STALE, poolTotals, priceGap, sampleAnchor, sampleBlocks, spanWords, staleBy, tokenFacts, TX_SAMPLE_BLOCKS, TX_SAMPLE_BLOCKS_PUBLIC, txPerDayEstimate, wayOutWords } from '../../../engine/elysium.ts';
import { ReadError } from '../error.ts';
import type { HlReader } from '../hl.ts';
import { round, usd } from '../market.ts';
import { ADDRESS_PATTERN, int, num, obj, str, type JsonSchema } from '../schema.ts';
import { ELYSIUM_CHAIN, ELYSIUM_DOCS, ELYSIUM_NATIVE, ELYSIUM_TOKENS, HYPE_ADDRESSES, lowerOf, tokenOf } from './chain.ts';
import { hexOf, hypeOnCore, parseBlock, parseBridge, parseChainTvl, parseDsPairs, parseGtHolders, parseGtInfo, parseGtPools, parseGtPrices, type PoolRow } from './parse.ts';
import { ElysiumSpentError, SOURCE_NAMES, SourceError, type ElysiumSources, type HttpSource } from './sources.ts';

export type ElysiumDeps = Readonly<{
  sources: ElysiumSources;
  /** Hyperliquid's reader — HYPE's mark for the gap, within Hyperliquid's own weight. */
  hl: HlReader;
  now: () => number;
}>;

export type ElysiumResult = Readonly<{ data: unknown; error?: boolean }>;

export const ELYSIUM_READ_NAMES = ['elysium_network', 'elysium_new_tokens', 'elysium_token', 'elysium_bridge_flows', 'elysium_price_gap'] as const;
export type ElysiumReadName = (typeof ELYSIUM_READ_NAMES)[number];

/** How long each source's answer is kept: pools a half-minute, holders five minutes, DefiLlama's daily series ten. */
export const ELYSIUM_KEEP = { pools: 30_000, holders: 300_000, prices: 15_000, llama: 600_000, head: 5_000, blocks: 60_000, counts: 600_000, network: 30_000 } as const;
/** At most this many pools a call: GeckoTerminal lists the newest 20 a page. */
export const MAX_POOLS = 20;
export const MAX_FLOW_DAYS = 30;

/** Each read's arguments, as JSON Schema — the MCP tool's `inputSchema` and the REST route's parameters alike. */
export function elysiumInputs(): Readonly<Record<ElysiumReadName, JsonSchema>> {
  return {
    elysium_network: obj({}),
    elysium_new_tokens: obj({
      limit: int(`How many pools (default 10, at most ${MAX_POOLS}).`, { minimum: 1, maximum: MAX_POOLS }),
      maxAgeHours: int('Only pools created at most this many hours ago (1–168).', { minimum: 1, maximum: 168 }),
      minLiquidityUsd: num('Only pools with at least this much liquidity, in dollars.', { minimum: 0, maximum: 1e12 }),
    }),
    elysium_token: obj({ address: str('The token’s contract address on Elysium (0x followed by 40 hex characters).', { pattern: ADDRESS_PATTERN }) }, ['address']),
    elysium_bridge_flows: obj({ days: int(`Days of flows, newest last (default 7, at most ${MAX_FLOW_DAYS}).`, { minimum: 1, maximum: MAX_FLOW_DAYS }) }),
    elysium_price_gap: obj({}),
  };
}

type Args = Readonly<Record<string, unknown>>;

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
/** Elysium's canonical tokens by its documentation, and HYPE itself — the gas, the zero address in a pool (`ELYSIUM_NATIVE`). */
export const CANONICAL = [{ symbol: ELYSIUM_NATIVE.symbol, address: ELYSIUM_NATIVE.address }, ...ELYSIUM_TOKENS.map((t) => ({ symbol: t.symbol, address: t.address }))];
const canonicalSymbol = (address: string) => canonicalAt(address, CANONICAL)?.symbol ?? null;
/** The symbols RXN holds a canonical address for, as an answer names them. */
const CANONICAL_SYMBOLS = `HYPE (native), ${ELYSIUM_TOKENS.map((t) => t.symbol).join(', ')}`;

/**
 * What a source listed of Elysium's and could not be read, in words — never left to read as «none»: an id or a token in a
 * form RXN's reader does not know. Null when everything listed was read.
 */
function unreadWords(source: string, unread: number, what: string): string | null {
  if (unread <= 0) return null;
  return `${source} listed ${unread} ${what}${unread === 1 ? '' : 's'} of Elysium that RXN could not read — an id or a token in a form its reader does not know: not counted here, and not «none».`;
}

/**
 * What a price in these answers is, said in every answer that gives one: a DEX pool's — never an oracle's. Elysium's
 * own documentation ships HyperCore's prices on chain in a later upgrade (`ELYSIUM_DOCS.marketData`).
 */
export const POOL_PRICE_WORDS = 'A price here is a DEX pool’s on Elysium — what that pool trades at, moved by each swap and only as deep as its liquidity — not an oracle’s: Elysium has no price oracle yet.';

/**
 * A source's own refusal — it failed, or RXN's budget of it is spent — whose words an answer may say and stand without.
 * Anything else is thrown on: a caller's own share spent (`lib/v1/elysium.ts`) is that caller's 429, never an answer
 * kept for everyone with a part missing.
 */
export const ownRefusal = (error: unknown): error is SourceError | ElysiumSpentError => error instanceof SourceError || error instanceof ElysiumSpentError;

/** What a source's failure says in an answer — never an address: the deployment's RPC may carry its key in it. */
const why = (error: unknown): string => (ownRefusal(error) ? error.message : 'A source did not answer.');

/**
 * Reads that may fail one by one: each answer or its failure. A spent budget among the failures is thrown when nothing
 * at all was read — the caller asks again then — and said in `unanswered` when something was.
 */
async function settle<T extends readonly unknown[]>(work: { [K in keyof T]: Promise<T[K]> }): Promise<{ values: { [K in keyof T]: T[K] | undefined }; unanswered: string[]; spent: ElysiumSpentError | null }> {
  const settled = await Promise.allSettled(work);
  const failed = settled.filter((s): s is PromiseRejectedResult => s.status === 'rejected').map((s) => s.reason as unknown);
  for (const error of failed) if (!(error instanceof SourceError) && !(error instanceof ElysiumSpentError)) throw error;
  const spent = failed.find((e): e is ElysiumSpentError => e instanceof ElysiumSpentError) ?? null;
  if (failed.length === settled.length && spent) throw spent;
  return {
    values: settled.map((s) => (s.status === 'fulfilled' ? s.value : undefined)) as { [K in keyof T]: T[K] | undefined },
    unanswered: [...new Set(failed.map(why))],
    spent,
  };
}

/** A sentence ends as one: a source's own words may come without their full stop. */
const sentence = (words: string) => (/[.!?…]$/.test(words.trim()) ? words.trim() : `${words.trim()}.`);
const unansweredOf = (list: readonly string[]) => (list.length > 0 ? { unanswered: [...new Set(list.map(sentence))] } : {});

const RPC_CHAIN_ID = `0x${ELYSIUM_CHAIN.chainId.toString(16)}`;
const hex = (n: number) => `0x${n.toString(16)}`;

/** Elysium's head as its RPC says it: the latest block's height and time, which RPC answered and when it was asked. */
type Head = Readonly<{ height: number; at: number; via: 'own' | 'public'; readAt: number }>;
/** The head, or in words why there is none — a read never fails for the want of it. */
export type HeadRead = Readonly<{ head: Head; why: null } | { head: null; why: string }>;

/**
 * The chain's head — one batch of two calls, kept five seconds — the block every answer is stamped with. Asked for
 * everyone (`forAll`): the same head serves every caller and its rate is bounded by how long it is kept, so it is not
 * taken from a caller's own share. An RPC of another chain (Vulcan Forged's Elysium is 1339) is never read as this one;
 * a call the RPC refused is no answer.
 */
async function headOf(sources: ElysiumSources): Promise<Head> {
  const read = await sources.rpc([{ method: 'eth_chainId', params: [] }, { method: 'eth_getBlockByNumber', params: ['latest', false] }], ELYSIUM_KEEP.head, true);
  const [chainId, latest] = read.results;
  if (typeof chainId !== 'string') throw new SourceError('rpc', null);
  if (chainId.toLowerCase() !== RPC_CHAIN_ID) throw new SourceError('rpc', null, `Elysium RPC answered for chain ${hexOf(chainId) ?? '?'}, not Elysium’s ${ELYSIUM_CHAIN.chainId}: its blocks are not read.`);
  const block = parseBlock(latest);
  if (!block) throw new SourceError('rpc', null);
  return { height: block.number, at: block.timestamp * 1000, via: read.via, readAt: read.at };
}

/**
 * The head for an answer's stamp, read beside the answer's own sources: the RPC's refusal is kept as words — a read
 * never fails for the want of a block height. Whoever awaits it gets any other error; one nobody awaits (the read
 * ended in words before its stamp) is not left unhandled.
 */
export function readHead(deps: ElysiumDeps): Promise<HeadRead> {
  const reading = headOf(deps.sources).then(
    (head): HeadRead => ({ head, why: null }),
    (error: unknown): HeadRead => {
      if (!ownRefusal(error)) throw error;
      return { head: null, why: error.message };
    },
  );
  reading.catch(() => undefined);
  return reading;
}

/**
 * Where an answer stands: `asOf` — when the oldest of its sources, the RPC among them, was asked — and `block` —
 * Elysium's latest block by its RPC then. What makes it less than «now» is said in words (`warnings`), with the number: no block height, a head
 * older than a minute, and whatever else the read found old (`more`).
 */
export function stampOf(deps: ElysiumDeps, head: HeadRead, readAt: readonly (number | null)[], more: readonly string[] = []) {
  const now = deps.now();
  const warnings = [...more];
  let block: Readonly<{ height: number; at: string | null; ageSec: number | null; rpc: 'own' | 'public' }> | null = null;
  if (head.head) {
    const age = staleBy(head.head.at, now, ELYSIUM_STALE.headMs);
    block = { height: head.head.height, at: iso(head.head.at), ageSec: age ? Math.round(age.ageMs / 100) / 10 : null, rpc: head.head.via };
    if (age?.stale) warnings.unshift(`Elysium’s latest block by its RPC (${head.head.height}) is ${spanWords(age.ageMs)} old: the RPC lags or the chain stands, so nothing here is as of now.`);
  } else {
    warnings.unshift(`${head.why} No block height: this answer is not placed on the chain.`);
  }
  const times = [...readAt, head.head?.readAt ?? null].filter((t): t is number => typeof t === 'number' && t > 0);
  return { asOf: new Date(times.length > 0 ? Math.min(...times) : now).toISOString(), block, warnings };
}

const warningsOf = (list: readonly string[]) => (list.length > 0 ? { warnings: [...new Set(list)] } : {});

/** A figure of a source too old to stand for «now», in words — or nothing. */
function oldWords(what: string, at: number | null, now: number, limitMs: number): string[] {
  const age = staleBy(at, now, limitMs);
  return age?.stale ? [`${what} is of ${new Date(at!).toISOString().slice(0, 16).replace('T', ' ')} UTC, ${spanWords(age.ageMs)} old.`] : [];
}

/** A pool as the tools say it: the token on one side, its quote on the other, the pool's price of the token, and the facts. */
function poolView(row: PoolRow, side: 'base' | 'quote', now: number, top10Pct: number | null = null) {
  const token = side === 'base' ? row.base : row.quote;
  const other = side === 'base' ? row.quote : row.base;
  const age = ageMsOf(row.createdAt, now);
  const trades = poolTotals([row]);
  return {
    pool: row.pool,
    name: row.name,
    dex: row.dex,
    createdAt: iso(row.createdAt),
    ageMinutes: age === null ? null : Math.floor(age / 60_000),
    token: { address: token.address, symbol: token.symbol, name: token.name, canonical: canonicalSymbol(token.address) },
    quote: { address: other.address, symbol: other.symbol, canonical: canonicalSymbol(other.address) },
    poolPriceUsd: round(side === 'base' ? row.basePriceUsd : row.quotePriceUsd, 8),
    liquidityUsd: usd(row.liquidityUsd),
    volume24hUsd: usd(row.volume24hUsd),
    trades24h: { buys: trades.buys24h, sells: trades.sells24h, total: trades.trades24h },
    fdvUsd: side === 'base' ? usd(row.fdvUsd) : null,
    marketCapUsd: side === 'base' ? usd(row.marketCapUsd) : null,
    change24hPct: side === 'base' ? round(row.change24hPct, 4) : null,
    flags: tokenFacts({ address: token.address, symbol: token.symbol, liquidityUsd: row.liquidityUsd, createdAt: row.createdAt, top10Pct, now, canonical: CANONICAL }),
    source: SOURCE_NAMES[row.source],
  };
}

const BRIDGE_PATH = `/protocol/${ELYSIUM_CHAIN.defillamaBridge}`;
const TVL_PATH = `/v2/historicalChainTvl/${encodeURIComponent(ELYSIUM_CHAIN.defillamaChain)}`;
const readAtOf = (deps: ElysiumDeps, source: HttpSource, path: string) => deps.sources.readAt(source, path);

/** The chain now: blocks and transactions from the RPC, the bridge's HYPE and the TVL from DefiLlama. */
export async function elysiumNetwork(deps: ElysiumDeps): Promise<ElysiumResult> {
  const { sources } = deps;
  return sources.memo('network', ELYSIUM_KEEP.network, async () => {
    const heading = readHead(deps);
    /* The time a block and the day's transactions, from the head back; each part that fails is null, said in words. */
    const chain = async () => {
      const { head, why: silent } = await heading;
      if (!head) return { blockTime: null, tx: null, asked: 0, said: [] as string[], silent };
      const said: string[] = [];
      /* The earlier blocks from the head rounded to a stride: readings within one stride ask the same blocks, kept. */
      const anchor = sampleAnchor(head.height);
      const span = Math.min(anchor - 1, 10_000);
      let blockTime: number | null = null;
      let tx: ReturnType<typeof txPerDayEstimate> = null;
      let asked = 0;
      try {
        /* The stride's own two ends, kept with it: the time a block over them, and so the same sample, for the whole stride. */
        const ends = span > 0 ? (await sources.rpc([{ method: 'eth_getBlockByNumber', params: [hex(anchor), false] }, { method: 'eth_getBlockByNumber', params: [hex(anchor - span), false] }], ELYSIUM_KEEP.counts)).results.map(parseBlock) : [null, null];
        const [end, older] = ends;
        blockTime = end && older ? blockTimeOf(end, older) : null;
        if (blockTime === null) said.push('Elysium’s RPC gave no earlier block: the time a block and the day’s transactions are not worked out.');
        /* The public RPC is shared and throttles: fewer blocks are asked of it, and the answer says how many it stands on. */
        const sample = blockTime === null ? [] : sampleBlocks(anchor, blockTime, head.via === 'public' ? TX_SAMPLE_BLOCKS_PUBLIC : TX_SAMPLE_BLOCKS);
        const counts = sample.length > 0 ? (await sources.rpc(sample.map((n) => ({ method: 'eth_getBlockTransactionCountByNumber', params: [hex(n)] })), ELYSIUM_KEEP.counts)).results.map(hexOf) : [];
        asked = sample.length;
        tx = txPerDayEstimate(counts.filter((c): c is number => c !== null), blockTime, head.height);
        if (blockTime !== null && !tx) said.push('Elysium’s RPC gave no block’s transactions: the day’s estimate is not worked out.');
        else if (tx && tx.sampled < asked) said.push(`Elysium’s RPC answered ${tx.sampled} of the ${asked} blocks asked for the day’s transactions: the estimate stands on those alone.`);
      } catch (error) {
        if (!ownRefusal(error)) throw error;
        said.push(error.message);
      }
      return { blockTime, tx, asked, said, silent: null };
    };
    const { values, unanswered, spent } = await settle([chain(), sources.get('defillama', BRIDGE_PATH, ELYSIUM_KEEP.llama), sources.get('defillama', TVL_PATH, ELYSIUM_KEEP.llama)] as const);
    const head = await heading;
    const [rpc, bridgeBody, tvlBody] = values;
    const bridge = bridgeBody === undefined ? null : parseBridge(bridgeBody);
    const lastHeld = bridge?.days.at(-1) ?? null;
    const tvl = tvlBody === undefined ? [] : parseChainTvl(tvlBody);
    const lastTvl = tvl.at(-1) ?? null;
    if (rpc) unanswered.push(...(rpc.silent ? [rpc.silent] : []), ...rpc.said);
    if (bridgeBody !== undefined && !bridge) unanswered.push('DefiLlama has no figures for the bridge.');
    if (tvlBody !== undefined && !lastTvl) unanswered.push('DefiLlama has no TVL for the chain.');
    if (!head.head && !lastHeld && !lastTvl) {
      if (spent) throw spent;
      return { data: `Nothing about Elysium could be read now: ${[...new Set([head.why, ...unanswered])].filter(Boolean).join(' ')} Ask again in a minute.`, error: true };
    }
    const now = deps.now();
    const old = [...oldWords('DefiLlama’s last figure for the bridge', lastHeld ? lastHeld.date * 1000 : null, now, ELYSIUM_STALE.dayFigureMs), ...oldWords('DefiLlama’s last TVL of the chain', lastTvl ? lastTvl.date * 1000 : null, now, ELYSIUM_STALE.dayFigureMs)];
    const stamp = stampOf(deps, head, [lastHeld ? readAtOf(deps, 'defillama', BRIDGE_PATH) : null, lastTvl ? readAtOf(deps, 'defillama', TVL_PATH) : null], old);
    return {
      data: {
        chain: { name: ELYSIUM_CHAIN.name, by: ELYSIUM_CHAIN.by, chainId: ELYSIUM_CHAIN.chainId, gas: ELYSIUM_CHAIN.gas },
        asOf: stamp.asOf,
        block: stamp.block,
        blockTimeSec: round(rpc?.blockTime ?? null, 4),
        transactions24h: rpc?.tx
          ? { estimate: rpc.tx.estimate, meanPerBlock: rpc.tx.meanPerBlock, blocksIn24h: rpc.tx.blocksIn24h, sampledBlocks: rpc.tx.sampled, method: `An estimate: ${rpc.tx.sampled === rpc.asked ? `${rpc.tx.sampled} blocks sampled evenly` : `${rpc.tx.sampled} blocks answered of ${rpc.asked} asked evenly`} over the last 24 hours, their mean times the blocks in 24 hours. Every transaction a block lists counts.` }
          : null,
        bridge: lastHeld ? { hypeHeld: round(lastHeld.hype, 8), usdHeld: usd(lastHeld.usd), asOf: iso(lastHeld.date * 1000), source: `DefiLlama · ${ELYSIUM_CHAIN.defillamaBridge}` } : null,
        tvl: lastTvl ? { usd: usd(lastTvl.value), change24hPct: dayChangePct(tvl), asOf: iso(lastTvl.date * 1000), source: `DefiLlama · ${ELYSIUM_CHAIN.defillamaChain}` } : null,
        source: 'Elysium RPC · blocks; DefiLlama · the bridge and the TVL',
        ...warningsOf(stamp.warnings),
        ...unansweredOf(unanswered),
      },
    };
  });
}

/** The newest pools on Elysium and their tokens, newest first, with the facts about each. */
export async function elysiumNewTokens(deps: ElysiumDeps, args: Args): Promise<ElysiumResult> {
  const now = deps.now();
  const heading = readHead(deps);
  const path = `/networks/${ELYSIUM_CHAIN.geckoterminal}/new_pools?include=base_token,quote_token,dex&page=1`;
  let body: unknown;
  try {
    body = await deps.sources.get('geckoterminal', path, ELYSIUM_KEEP.pools);
  } catch (error) {
    if (error instanceof SourceError) return { data: `${error.message} Ask again in a minute.`, error: true };
    throw error;
  }
  if (body === null) return { data: 'GeckoTerminal lists no network "elysium" now; ask again later.', error: true };
  const limit = typeof args.limit === 'number' ? args.limit : 10;
  const maxAge = typeof args.maxAgeHours === 'number' ? args.maxAgeHours * 3_600_000 : null;
  const minLiquidity = typeof args.minLiquidityUsd === 'number' ? args.minLiquidityUsd : null;
  const listed = parseGtPools(body);
  const unread = unreadWords('GeckoTerminal', listed.unread, 'new pool');
  /* Nothing read of what was listed: that is not «nothing new», and no list stands for it. */
  if (listed.rows.length === 0 && unread) return { data: `${unread} Nothing else was listed. Ask again later.`, error: true };
  const rows = listed.rows
    .filter((r) => maxAge === null || (ageMsOf(r.createdAt, now) ?? Infinity) <= maxAge)
    .filter((r) => minLiquidity === null || (r.liquidityUsd ?? -1) >= minLiquidity)
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  /* The new token is the base, unless the base is one of Elysium's own — HYPE itself included — and the quote is not. */
  const sideOf = (r: PoolRow): 'base' | 'quote' => (canonicalSymbol(r.base.address) && !canonicalSymbol(r.quote.address) ? 'quote' : 'base');
  const stamp = stampOf(deps, await heading, [readAtOf(deps, 'geckoterminal', path)], unread ? [unread] : []);
  return {
    data: {
      chain: ELYSIUM_CHAIN.name,
      asOf: stamp.asOf,
      block: stamp.block,
      pools: rows.slice(0, limit).map((r) => poolView(r, sideOf(r), now)),
      total: rows.length,
      ...(listed.unread > 0 ? { unread: listed.unread } : {}),
      source: 'GeckoTerminal · new pools',
      note: `${POOL_PRICE_WORDS} Flags are facts with their numbers, not advice; a symbol is checked against the canonical ${CANONICAL_SYMBOLS} only. The ten largest holders’ share is read per token (elysium_token; on the REST, /v1/elysium/tokens/<address>).`,
      ...warningsOf(stamp.warnings),
    },
  };
}

/** One token on Elysium: its pools on GeckoTerminal and DexScreener, liquidity, holders when given, the facts. */
export async function elysiumToken(deps: ElysiumDeps, args: Args): Promise<ElysiumResult> {
  const now = deps.now();
  const address = lowerOf(String(args.address));
  const heading = readHead(deps);
  const poolsPath = `/networks/${ELYSIUM_CHAIN.geckoterminal}/tokens/${address}/pools?include=base_token,quote_token,dex&page=1`;
  const infoPath = `/networks/${ELYSIUM_CHAIN.geckoterminal}/tokens/${address}/info`;
  const pairsPath = `/token-pairs/v1/${ELYSIUM_CHAIN.dexscreener}/${address}`;
  const { values, unanswered, spent } = await settle([deps.sources.get('geckoterminal', poolsPath, ELYSIUM_KEEP.pools), deps.sources.get('geckoterminal', infoPath, ELYSIUM_KEEP.holders), deps.sources.get('dexscreener', pairsPath, ELYSIUM_KEEP.pools)] as const);
  const [gtBody, infoBody, dsBody] = values;
  if (gtBody === undefined && dsBody === undefined) return { data: `Neither GeckoTerminal nor DexScreener answered for this token: ${unanswered.join(' ')} Ask again in a minute.`, error: true };
  const mine = (r: PoolRow) => r.base.address === address || r.quote.address === address;
  const byPool = new Map<string, PoolRow>();
  const gtPools = parseGtPools(gtBody ?? null);
  const dsPairs = parseDsPairs(dsBody ?? null);
  for (const r of gtPools.rows.filter(mine)) byPool.set(r.pool, r);
  /* DexScreener's pairs add the pools GeckoTerminal does not list; one it lists is GeckoTerminal's. */
  for (const r of dsPairs.rows.filter(mine)) if (!byPool.has(r.pool)) byPool.set(r.pool, r);
  /* A pool listed for this token and not read is said, never dropped: the token's figures stand without it. */
  const unread = [unreadWords('GeckoTerminal', gtPools.unread, 'pool'), unreadWords('DexScreener', dsPairs.unread, 'pair')].filter((w): w is string => w !== null);
  const info = infoBody ? parseGtInfo(infoBody) : null;
  const holders = infoBody ? parseGtHolders(infoBody) : null;
  /* «No such token» only when every source answered and read all it listed: a silent one may list it, an unread pool may be it — and a spent budget says when to ask again. */
  if (byPool.size === 0 && !info && spent) throw spent;
  if (byPool.size === 0 && !info && unanswered.length > 0) return { data: `No pool of this token was read, and not every source answered: ${unanswered.join(' ')} Ask again in a minute.`, error: true };
  if (byPool.size === 0 && !info && unread.length > 0) return { data: `No pool of this token was read: ${unread.join(' ')} Not read is not «no such token».`, error: true };
  if (byPool.size === 0 && !info) throw new ReadError(`No token at ${address} on Elysium in GeckoTerminal or DexScreener — no pool trades it. elysium_new_tokens lists the newest pools.`, undefined, 404);
  const pools = [...byPool.values()].sort((a, b) => (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1));
  const views = pools.map((r) => poolView(r, r.base.address === address ? 'base' : 'quote', now));
  const ref = pools.map((r) => (r.base.address === address ? r.base : r.quote)).find((t) => t.symbol) ?? null;
  const symbol = info?.symbol ?? ref?.symbol ?? null;
  const totals = poolTotals(pools);
  const liquidity = totals.liquidityUsd;
  const deepestBase = pools.find((r) => r.base.address === address) ?? null;
  const first = totals.firstAt;
  const age = ageMsOf(first, now);
  const priced = views.find((v) => v.poolPriceUsd !== null) ?? null;
  const stamp = stampOf(
    deps,
    await heading,
    [gtBody === undefined ? null : readAtOf(deps, 'geckoterminal', poolsPath), infoBody ? readAtOf(deps, 'geckoterminal', infoPath) : null, dsBody === undefined ? null : readAtOf(deps, 'dexscreener', pairsPath)],
    [...unread, ...oldWords('GeckoTerminal’s count of the holders', holders?.asOf ?? null, now, ELYSIUM_STALE.holdersMs)],
  );
  return {
    data: {
      address,
      symbol,
      name: info?.name ?? ref?.name ?? null,
      canonical: canonicalSymbol(address),
      asOf: stamp.asOf,
      block: stamp.block,
      poolPriceUsd: priced?.poolPriceUsd ?? null,
      pricePool: priced?.pool ?? null,
      liquidityUsd: usd(liquidity),
      volume24hUsd: usd(totals.volume24hUsd),
      trades24h: { buys: totals.buys24h, sells: totals.sells24h, total: totals.trades24h },
      fdvUsd: usd(deepestBase?.fdvUsd),
      marketCapUsd: usd(deepestBase?.marketCapUsd),
      firstPoolAt: iso(first),
      ageMinutes: age === null ? null : Math.floor(age / 60_000),
      holders: holders ? { count: holders.count, top10Pct: holders.top10Pct === null ? null : round(holders.top10Pct, 4), asOf: iso(holders.asOf), source: 'GeckoTerminal' } : null,
      flags: tokenFacts({ address, symbol, liquidityUsd: liquidity, createdAt: first, top10Pct: holders?.top10Pct ?? null, now, canonical: CANONICAL }),
      pools: views.slice(0, MAX_POOLS),
      totalPools: views.length,
      ...(gtPools.unread + dsPairs.unread > 0 ? { unread: gtPools.unread + dsPairs.unread } : {}),
      source: 'GeckoTerminal · the token’s pools and holders; DexScreener · its pairs',
      note: `${POOL_PRICE_WORDS} poolPriceUsd is the price in the deepest pool that gives one (pricePool). Liquidity is the sum over the pools listed (each pool’s both sides). Flags are facts with their numbers, not advice; a symbol is checked against the canonical ${CANONICAL_SYMBOLS} only.`,
      ...warningsOf(stamp.warnings),
      ...unansweredOf(unanswered),
    },
  };
}

/** What came in and went out through Kinetiq's bridge to Elysium, day by day, as DefiLlama counts what it holds. */
export async function elysiumBridgeFlows(deps: ElysiumDeps, args: Args): Promise<ElysiumResult> {
  const heading = readHead(deps);
  let body: unknown;
  try {
    body = await deps.sources.get('defillama', BRIDGE_PATH, ELYSIUM_KEEP.llama);
  } catch (error) {
    if (error instanceof SourceError) return { data: `${error.message} Ask again in a minute.`, error: true };
    throw error;
  }
  const held = body === null ? null : parseBridge(body);
  if (!held || held.days.length === 0) return { data: `DefiLlama has no figures for ${ELYSIUM_CHAIN.defillamaBridge} now; ask again later.`, error: true };
  const days = typeof args.days === 'number' ? args.days : 7;
  const flows = bridgeFlows(held.days, days);
  const last = held.days.at(-1)!;
  const stamp = stampOf(deps, await heading, [readAtOf(deps, 'defillama', BRIDGE_PATH)], oldWords('DefiLlama’s last figure for the bridge', last.date * 1000, deps.now(), ELYSIUM_STALE.dayFigureMs));
  return {
    data: {
      bridge: held.name ?? 'Kinetiq Elysium bridge',
      asOf: stamp.asOf,
      block: stamp.block,
      held: { hype: round(last.hype, 8), usd: usd(last.usd), asOf: iso(last.date * 1000) },
      days: flows.days,
      window: { days: flows.days.length, inHype: flows.inHype, outHype: flows.outHype, netHype: flows.netHype, netUsd: flows.netUsd },
      source: `DefiLlama · ${ELYSIUM_CHAIN.defillamaBridge}`,
      note: `Each day is the change of the HYPE the bridge holds: deposits and withdrawals within one day net out. «in» sums the days that rose, «out» those that fell. A withdrawal through this bridge pays out about ${ELYSIUM_CHAIN.exitDays} days after it is asked, so «out» lags the decision to leave; ways in and out that do not pass this bridge (Relay and other routes) are not in these figures.`,
      ...warningsOf(stamp.warnings),
    },
  };
}

/**
 * HYPE's price in a DEX pool on Elysium — native HYPE's pools, which Uniswap v4 and Montra quote, and WHYPE's — against
 * its mark on HyperCore, on both sources, and the way out said as it is.
 */
export async function elysiumPriceGap(deps: ElysiumDeps): Promise<ElysiumResult> {
  const hype = new Set(HYPE_ADDRESSES);
  const symbolAt = (address: string) => (address === ELYSIUM_NATIVE.address ? 'HYPE' : 'WHYPE');
  const heading = readHead(deps);
  const gtPath = `/simple/networks/${ELYSIUM_CHAIN.geckoterminal}/token_price/${HYPE_ADDRESSES.join(',')}`;
  const dsPath = `/tokens/v1/${ELYSIUM_CHAIN.dexscreener}/${HYPE_ADDRESSES.join(',')}`;
  const { values, unanswered } = await settle([deps.sources.get('geckoterminal', gtPath, ELYSIUM_KEEP.prices), deps.sources.get('dexscreener', dsPath, ELYSIUM_KEEP.prices)] as const);
  const [gtBody, dsBody] = values;
  let core: ReturnType<typeof hypeOnCore> = null;
  let coreAt: number | null = null;
  try {
    core = hypeOnCore(await deps.hl.info({ type: 'metaAndAssetCtxs' }));
    coreAt = deps.now();
    if (!core) unanswered.push('Hyperliquid did not answer with HYPE’s mark.');
  } catch (error) {
    unanswered.push(sentence(error instanceof Error ? error.message : 'Hyperliquid did not answer.'));
  }
  const mark = core?.mark ?? null;
  const gt = gtBody ? parseGtPrices(gtBody) : new Map<string, number>();
  const pairs = dsBody ? parseDsPairs(dsBody) : { rows: [], unread: 0 };
  const unread = unreadWords('DexScreener', pairs.unread, 'pair');
  /*
   * HYPE's price on DexScreener: its deepest pair where HYPE — native or WHYPE — is the base (the price DexScreener gives
   * is the base's), and only without one, its deepest pair on the other side.
   */
  const isBase = (p: PoolRow) => hype.has(p.base.address);
  const pair = pairs.rows
    .filter((p) => isBase(p) || hype.has(p.quote.address))
    .sort((a, b) => Number(isBase(b)) - Number(isBase(a)) || (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1))[0];
  const dsPrice = pair ? (isBase(pair) ? pair.basePriceUsd : pair.quotePriceUsd) : null;
  const dsHype = pair && dsPrice !== null ? { priceUsd: dsPrice, token: symbolAt(isBase(pair) ? pair.base.address : pair.quote.address), pool: pair.pool, dex: pair.dex, liquidityUsd: pair.liquidityUsd } : null;
  /* GeckoTerminal's price of HYPE: native HYPE's — the new pools quote it — and WHYPE's only without it. */
  const gtAt = HYPE_ADDRESSES.find((a) => gt.has(a)) ?? null;
  const gtHype = gtAt === null ? null : { priceUsd: gt.get(gtAt)!, token: symbolAt(gtAt) };
  if (gtHype === null && !dsHype) return { data: `Neither GeckoTerminal nor DexScreener gave HYPE’s price in a pool on Elysium now: ${unanswered.join(' ') || 'no pool prices it.'} Ask again in a minute.`, error: true };
  const gap = (price: number | null) => {
    const g = priceGap(price, mark);
    return { gapPct: g?.pct ?? null, gapBps: g?.bps ?? null };
  };
  /* The gap the words speak of: the named pool's — DexScreener's deepest pair — and GeckoTerminal's without one. */
  const said = priceGap(dsHype?.priceUsd ?? gtHype?.priceUsd ?? null, mark)?.pct ?? null;
  const stamp = stampOf(deps, await heading, [gtBody ? readAtOf(deps, 'geckoterminal', gtPath) : null, dsBody ? readAtOf(deps, 'dexscreener', dsPath) : null, coreAt], unread ? [unread] : []);
  return {
    data: {
      asOf: stamp.asOf,
      block: stamp.block,
      hypercore: core ? { coin: 'HYPE', mark: round(core.mark, 8), oracle: round(core.oracle, 8), source: 'Hyperliquid · metaAndAssetCtxs' } : null,
      hype: {
        tokens: { HYPE: ELYSIUM_NATIVE.address, WHYPE: tokenOf('WHYPE').address },
        geckoterminal: gtHype === null ? null : { token: gtHype.token, poolPriceUsd: round(gtHype.priceUsd, 8), ...gap(gtHype.priceUsd) },
        dexscreener: dsHype ? { token: dsHype.token, poolPriceUsd: round(dsHype.priceUsd, 8), pool: dsHype.pool, dex: dsHype.dex, liquidityUsd: usd(dsHype.liquidityUsd), ...gap(dsHype.priceUsd) } : null,
      },
      wayOut: {
        relay: 'A Relay quote of the amount, asked at the moment: a route’s price, moving with the amount, the hour and the direction. RXN gives no figure for it.',
        bridgeDays: ELYSIUM_CHAIN.exitDays,
        words: wayOutWords(ELYSIUM_CHAIN.exitDays, said),
        source: `The bridge’s days: Kinetiq’s own word for a withdrawal back, about a week — longer than the challenge period alone (${ELYSIUM_DOCS.about})`,
      },
      source: 'GeckoTerminal · HYPE’s price from its pools (native HYPE, else WHYPE); DexScreener · HYPE’s deepest pair (native or WHYPE); Hyperliquid · HYPE’s mark',
      note: `The gap is HYPE’s price in a DEX pool on Elysium (native HYPE’s pools — the zero address — or WHYPE’s; token says which) against HyperCore’s mark; the mark and oracle under hypercore are HyperCore’s own. ${POOL_PRICE_WORDS} A gap is not profit: what is left of it is what a Relay quote of the amount at the moment and the pool’s depth leave (wayOut) — RXN gives no figure of its own for leaving through Relay, and weighs the gap against none.`,
      ...warningsOf(stamp.warnings),
      ...unansweredOf(unanswered),
    },
  };
}

/** Each read by its name: a server runs `ELYSIUM_READS[name](deps, args)` on arguments its schema let through. */
export const ELYSIUM_READS: Readonly<Record<ElysiumReadName, (deps: ElysiumDeps, args: Args) => Promise<ElysiumResult>>> = {
  elysium_network: (deps) => elysiumNetwork(deps),
  elysium_new_tokens: elysiumNewTokens,
  elysium_token: elysiumToken,
  elysium_bridge_flows: elysiumBridgeFlows,
  elysium_price_gap: (deps) => elysiumPriceGap(deps),
};

export const isElysiumRead = (name: string): name is ElysiumReadName => (ELYSIUM_READ_NAMES as readonly string[]).includes(name);
