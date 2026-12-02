/**
 * The Elysium section of rxn.gg on RXN's reads of Elysium: the radar of new tokens, the
 * board of Elysium's traders by their real trades, and a wallet's balance on Elysium. Read only, server only: nothing
 * signs, nothing sends, and the deployment's RPC address is never said. Each part is read within the sources' own
 * budgets (`sources.ts`), on the same kept answers the agents' reads use — the same pools, the same holders, the same
 * chain head — so the site and an agent see one Elysium.
 *
 * - **Radar** (`hubRadar`) — Elysium's newest pools (GeckoTerminal), the newest token of each, with its pool's age,
 *   liquidity, 24h volume and trades, holders and the ten largest holders' share (GeckoTerminal's token info), what its
 *   contract says (Elysium's RPC: a mint function, a proxy and whether its code can be replaced — `engine/token-code.ts`,
 *   `codeOf`) and the share of its pool's liquidity GeckoTerminal says is locked. The flags are the engine's
 *   (`engine/elysium-radar.ts`): facts with their numbers; what was not read is each row's `unchecked`. Beside it, the
 *   chain now (`elysiumNetwork`: its TVL, the bridge, the latest block).
 * - **Board** (`hubBoard`) — the swaps GeckoTerminal lists in Elysium's busiest pools by 24h volume (each pool's last
 *   300 of the day), every trader's volume, trades and what their round trips left (`engine/elysium-board.ts`), in one
 *   window for every pool (a busy pool's cut list sets where it starts), Relay's solver left out, a routed swap once.
 * - **Balance** (`hubBalance`) — what a wallet holds on Elysium of HYPE, WHYPE, USDC and KNTQ (the tokens Elysium's
 *   documentation names, `chain.ts`), from Elysium's RPC, each priced by its DEX pools (GeckoTerminal) — a pool's price,
 *   not an oracle's. Other tokens are not counted: RXN reads no index of every token a wallet holds, and says so.
 *
 * **Who pays for what.** The radar and the board read the same few things for every visitor — the newest pools, their
 * tokens, the busiest pools' swaps — chosen by the server and kept minutes to hours: they are read for everyone, never
 * from one caller's share. A balance is of the address a caller names: its misses are that caller's (`sources.as`). And
 * all of the section's reads together are taken from its own part of each source's budget (`hub-serve.ts`), so the
 * agents' reads always have the rest.
 *
 * **Not read is said as not read.** A part that did not answer is named in `missing`, its figures null — never zeros.
 * Words are the page's, in its language: an answer carries codes, not sentences.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { traderBoard, windowFrom, type BoardRow } from '../../../engine/elysium-board.ts';
import { radarFlags, radarUnchecked, riskCount, type RadarFlag, type RadarUnchecked } from '../../../engine/elysium-radar.ts';
import { ageMsOf, ELYSIUM_STALE, poolTotals, staleBy } from '../../../engine/elysium.ts';
import { EIP1967_BEACON_SLOT, EIP1967_IMPLEMENTATION_SLOT, IMPLEMENTATION_CALL, readCode, type CodeFacts, type CodeInput } from '../../../engine/token-code.ts';
import { pct, round, usd } from '../market.ts';
import { ELYSIUM_CHAIN, ELYSIUM_NATIVE, lowerOf, tokenOf } from './chain.ts';
import { balanceOfData, DECIMALS_DATA, decimalsOf, parseGtLocked, parseGtTrades, uintOf, unitsNumber, unitsText } from './hub-parse.ts';
import { parseGtHolders, parseGtPools, parseGtPrices, type HolderShares, type PoolRow } from './parse.ts';
import { CANONICAL, ELYSIUM_KEEP, elysiumNetwork, ownRefusal, readHead, stampOf, type ElysiumDeps, type HeadRead } from './read.ts';
import { ElysiumSpentError } from './sources.ts';

/**
 * How long each part is kept: the radar a half-minute, the board a minute; an address's code six hours (code at an
 * address does not change), a proxy's slots and a token's facts ten minutes (a proxy's implementation may); a balance
 * a minute.
 */
export const HUB_KEEP = { radar: 30_000, board: 60_000, topPools: 300_000, trades: 300_000, code: 6 * 3_600_000, slots: 600_000, facts: 600_000, decimals: 24 * 3_600_000, balance: 60_000 } as const;
/** How many tokens the radar shows, how many of the busiest pools the board reads, how many traders it lists, and the source's cap of a pool's swaps. */
export const HUB_LIMITS = { radar: 12, boardPools: 6, boardRows: 25, tradesCap: 300 } as const;
/**
 * Who sends swaps for others, not as a trader: Relay's solver on EVM chains (Relay's «Solver Addresses», pinned in
 * `lib/bridge/check.ts` `EVM_SOLVER` — not imported here: the reads reach nothing of the bridge's signing code).
 */
export const NOT_TRADERS: readonly string[] = ['0xf70da97812cb96acdf810712aa562db8dfa3dbef'];

const GT = ELYSIUM_CHAIN.geckoterminal;
/** The agents' own request for the newest pools (`elysium_new_tokens`): one kept answer for both. */
export const NEW_POOLS_PATH = `/networks/${GT}/new_pools?include=base_token,quote_token,dex&page=1`;
export const TOP_POOLS_PATH = `/networks/${GT}/pools?include=base_token,quote_token,dex&page=1&sort=h24_volume_usd_desc`;
/** The agents' own request for a token's info (`elysium_token`): its holders. */
export const infoPath = (address: string) => `/networks/${GT}/tokens/${lowerOf(address)}/info`;
export const tradesPath = (pool: string) => `/networks/${GT}/pools/${lowerOf(pool)}/trades`;

/** The tokens a balance counts: HYPE itself, then those Elysium's documentation names. */
export const BALANCE_TOKENS = [
  { symbol: 'HYPE', address: ELYSIUM_NATIVE.address, native: true },
  { symbol: 'WHYPE', address: lowerOf(tokenOf('WHYPE').address), native: false },
  { symbol: 'USDC', address: lowerOf(tokenOf('USDC').address), native: false },
  { symbol: 'KNTQ', address: lowerOf(tokenOf('KNTQ').address), native: false },
] as const;
const PRICES_PATH = `/simple/networks/${GT}/token_price/${BALANCE_TOKENS.map((t) => t.address).join(',')}`;

export type Missing = 'network' | 'holders' | 'code' | 'trades' | 'prices' | 'balance' | 'head';
type Block = Readonly<{ height: number; at: string | null; ageSec: number | null; rpc: 'own' | 'public' }> | null;

/** An answer of the section: its data, or why there is none and when to ask again. */
export type HubAnswer<T> = Readonly<{ ok: true; data: T } | { ok: false; code: 'source' | 'spent' | 'unlisted'; retryInSec: number }>;

export type RadarToken = Readonly<{
  address: string;
  symbol: string | null;
  name: string | null;
  pool: string;
  dex: string | null;
  quote: string | null;
  createdAt: string | null;
  ageMinutes: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  trades24h: number | null;
  poolPriceUsd: number | null;
  change24hPct: number | null;
  holders: Readonly<{ count: number | null; top10Pct: number | null }> | null;
  /** `found` — a mint function; `none` — its readable code has none of those RXN knows; null — not read. */
  mint: 'found' | 'none' | null;
  upgradeable: boolean | null;
  lockedPct: number | null;
  flags: readonly RadarFlag[];
  /** How many of its flags are red. */
  risk: number;
  /** What its checks did not read: never «no flags» for those. */
  unchecked: readonly RadarUnchecked[];
}>;

export type Radar = Readonly<{
  asOf: string;
  block: Block;
  /** The latest block is older than a minute: nothing here is as of now. */
  stale: boolean;
  network: Readonly<{ tvlUsd: number | null; tvlChange24hPct: number | null; bridgeUsd: number | null; bridgeHype: number | null; transactions24h: number | null }> | null;
  tokens: readonly RadarToken[];
  /** Pools GeckoTerminal listed that RXN could not read: not counted, and not «none». */
  unread: number;
  missing: readonly Missing[];
}>;

export type Board = Readonly<{
  asOf: string;
  block: Block;
  stale: boolean;
  pools: readonly Readonly<{ pool: string; name: string | null; dex: string | null; volume24hUsd: number | null; read: number }>[];
  from: string | null;
  to: string | null;
  /** The window starts where a busy pool's list was cut by the source: swaps before it, in every pool, are left out. */
  cut: boolean;
  traders: number;
  trades: number;
  volumeUsd: number;
  byVolume: readonly BoardRow[];
  byRealized: readonly BoardRow[];
  /** Swaps listed that were not whole: not counted. */
  unread: number;
  missing: readonly Missing[];
}>;

export type Holding = Readonly<{ symbol: string; address: string; amount: string | null; usd: number | null; priceUsd: number | null }>;
export type Balance = Readonly<{
  address: string;
  asOf: string;
  block: Block;
  holdings: readonly Holding[];
  /** The dollars of what is priced; null — nothing held is priced. */
  totalUsd: number | null;
  /** Every counted token's amount read and every held one priced: `totalUsd` is the whole of them; false — at least that. */
  complete: boolean;
  /** Held, but no pool price read for it: not in `totalUsd`. */
  unpriced: readonly string[];
  missing: readonly Missing[];
}>;

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

/** A refusal of the sources as the section says it: what failed, and when to ask again. */
function refusal<T>(error: unknown): HubAnswer<T> {
  if (error instanceof ElysiumSpentError) return { ok: false, code: 'spent', retryInSec: Math.max(1, Math.ceil(error.retryInMs / 1000)) };
  return { ok: false, code: 'source', retryInSec: 60 };
}

function stamped(deps: ElysiumDeps, head: HeadRead, readAt: readonly (number | null)[]) {
  const stamp = stampOf(deps, head, readAt);
  const age = head.head ? staleBy(head.head.at, deps.now(), ELYSIUM_STALE.headMs) : null;
  return { asOf: stamp.asOf, block: stamp.block, stale: age?.stale ?? false };
}

/** The new token of a pool: the base, unless the base is one of Elysium's own — HYPE itself included — and the quote is not. */
const isCanonical = (address: string) => CANONICAL.some((t) => lowerOf(t.address) === lowerOf(address));
const newSide = (r: PoolRow): 'base' | 'quote' => (isCanonical(r.base.address) && !isCanonical(r.quote.address) ? 'quote' : 'base');

/** A token's holders from GeckoTerminal's info, kept as the agents' read keeps it; null — not given or not read. */
async function holdersOf(deps: ElysiumDeps, address: string): Promise<HolderShares | null | 'failed'> {
  try {
    const body = await deps.sources.get('geckoterminal', infoPath(address), ELYSIUM_KEEP.holders);
    return body ? parseGtHolders(body) : null;
  } catch (error) {
    if (ownRefusal(error)) return 'failed';
    throw error;
  }
}

/**
 * A token's code facts from Elysium's RPC (`engine/token-code.ts` `readCode`): its code (kept six hours), then only
 * what that code needs — a proxy's EIP-1967 slots, a beacon's implementation, the implementation's code. Read for
 * everyone; the facts are kept ten minutes, so a replaced implementation is read again. A read that did not answer
 * fails the whole — never kept, never a fact with a «no» in it.
 */
export async function codeOf(deps: ElysiumDeps, address: string): Promise<CodeFacts | 'failed'> {
  const token = lowerOf(address);
  const read = async (call: Readonly<{ method: string; params: readonly unknown[] }>, keepMs: number): Promise<unknown> => {
    const answer = (await deps.sources.rpc([call], keepMs, true)).results[0];
    if (typeof answer !== 'string') throw new Error('code not read');
    return answer;
  };
  const getCode = (at: string) => read({ method: 'eth_getCode', params: [lowerOf(at), 'latest'] }, HUB_KEEP.code);
  try {
    return await deps.sources.memo(`hub:code:${token}`, HUB_KEEP.facts, async () => {
      let input: CodeInput = { code: await getCode(token) };
      for (;;) {
        const { facts, need } = readCode(input);
        if (need.kind === 'none') return facts;
        if (need.kind === 'slots') {
          const slots = await deps.sources.rpc([{ method: 'eth_getStorageAt', params: [token, EIP1967_IMPLEMENTATION_SLOT, 'latest'] }, { method: 'eth_getStorageAt', params: [token, EIP1967_BEACON_SLOT, 'latest'] }], HUB_KEEP.slots, true);
          const [implementation, beacon] = slots.results;
          if (typeof implementation !== 'string' || typeof beacon !== 'string') throw new Error('code not read');
          input = { ...input, slots: { implementation, beacon } };
        } else if (need.kind === 'beacon') {
          input = { ...input, beaconAnswer: await read({ method: 'eth_call', params: [{ to: need.beacon, data: IMPLEMENTATION_CALL }, 'latest'] }, HUB_KEEP.slots) };
        } else {
          input = { ...input, implementationCode: await getCode(need.address) };
        }
      }
    });
  } catch (error) {
    if (ownRefusal(error) || (error instanceof Error && error.message === 'code not read')) return 'failed';
    throw error;
  }
}

/** The radar of new tokens: the newest pools' new tokens with their figures and flags, and the chain now beside them. */
export function hubRadar(deps: ElysiumDeps): Promise<HubAnswer<Radar>> {
  return deps.sources.memo('hub:radar', HUB_KEEP.radar, async (): Promise<HubAnswer<Radar>> => {
    const heading = readHead(deps);
    const networking = elysiumNetwork(deps).catch((error: unknown) => {
      if (ownRefusal(error)) return null;
      throw error;
    });
    let body: unknown;
    try {
      body = await deps.sources.get('geckoterminal', NEW_POOLS_PATH, ELYSIUM_KEEP.pools);
    } catch (error) {
      if (ownRefusal(error)) return refusal(error);
      throw error;
    }
    if (body === null) return { ok: false, code: 'unlisted', retryInSec: 300 };
    const now = deps.now();
    const listed = parseGtPools(body);
    const locked = parseGtLocked(body);
    /* One row a token: its newest pool. */
    const seen = new Set<string>();
    const rows = [...listed.rows]
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      .map((r) => ({ r, token: newSide(r) === 'base' ? r.base : r.quote, side: newSide(r) }))
      .filter(({ token }) => !isCanonical(token.address) && !seen.has(token.address) && seen.add(token.address))
      .slice(0, HUB_LIMITS.radar);
    const [holders, codes] = await Promise.all([Promise.all(rows.map(({ token }) => holdersOf(deps, token.address))), Promise.all(rows.map(({ token }) => codeOf(deps, token.address)))]);
    const missing = new Set<Missing>();
    const tokens: RadarToken[] = rows.map(({ r, token, side }, i) => {
      const held = holders[i] === 'failed' ? null : holders[i];
      const code = codes[i] === 'failed' ? null : codes[i];
      if (holders[i] === 'failed') missing.add('holders');
      if (codes[i] === 'failed') missing.add('code');
      const lockedPct = locked.get(r.pool) ?? null;
      const flags = radarFlags({
        address: token.address,
        symbol: token.symbol,
        liquidityUsd: r.liquidityUsd,
        createdAt: r.createdAt,
        top10Pct: held && typeof held === 'object' ? held.top10Pct : null,
        now,
        canonical: CANONICAL,
        mint: code ? code.mint : null,
        mintNames: code ? code.mintNames : [],
        upgradeable: code ? code.upgradeable : null,
        lockedPct,
      });
      const mint = code ? code.mint : null;
      const upgradeable = code ? code.upgradeable : null;
      const age = ageMsOf(r.createdAt, now);
      const totals = poolTotals([r]);
      return {
        address: token.address,
        symbol: token.symbol,
        name: token.name,
        pool: r.pool,
        dex: r.dex,
        quote: (side === 'base' ? r.quote : r.base).symbol,
        createdAt: iso(r.createdAt),
        ageMinutes: age === null ? null : Math.floor(age / 60_000),
        liquidityUsd: usd(r.liquidityUsd),
        volume24hUsd: usd(r.volume24hUsd),
        trades24h: totals.trades24h,
        poolPriceUsd: round(side === 'base' ? r.basePriceUsd : r.quotePriceUsd, 10),
        change24hPct: side === 'base' ? pct(r.change24hPct, 2) : null,
        holders: held && typeof held === 'object' ? { count: held.count, top10Pct: pct(held.top10Pct, 1) } : null,
        mint,
        upgradeable,
        lockedPct: pct(lockedPct, 1),
        flags,
        risk: riskCount(flags),
        unchecked: radarUnchecked({ mint, upgradeable, holdersRead: holders[i] !== 'failed' }),
      };
    });
    const network = await networking;
    const n = network && !network.error && typeof network.data === 'object' ? (network.data as { tvl?: { usd?: number | null; change24hPct?: number | null } | null; bridge?: { usdHeld?: number | null; hypeHeld?: number | null } | null; transactions24h?: { estimate?: number } | null }) : null;
    if (!n) missing.add('network');
    const head = await heading;
    if (!head.head) missing.add('head');
    return {
      ok: true,
      data: {
        ...stamped(deps, head, [deps.sources.readAt('geckoterminal', NEW_POOLS_PATH)]),
        network: n ? { tvlUsd: n.tvl?.usd ?? null, tvlChange24hPct: n.tvl?.change24hPct ?? null, bridgeUsd: n.bridge?.usdHeld ?? null, bridgeHype: n.bridge?.hypeHeld ?? null, transactions24h: n.transactions24h?.estimate ?? null } : null,
        tokens,
        unread: listed.unread,
        missing: [...missing],
      },
    };
  });
}

/** Elysium's traders by the swaps in its busiest pools: volume, trades and what their round trips left. */
export function hubBoard(deps: ElysiumDeps): Promise<HubAnswer<Board>> {
  return deps.sources.memo('hub:board', HUB_KEEP.board, async (): Promise<HubAnswer<Board>> => {
    const heading = readHead(deps);
    let body: unknown;
    try {
      body = await deps.sources.get('geckoterminal', TOP_POOLS_PATH, HUB_KEEP.topPools);
    } catch (error) {
      if (ownRefusal(error)) return refusal(error);
      throw error;
    }
    if (body === null) return { ok: false, code: 'unlisted', retryInSec: 300 };
    const pools = parseGtPools(body)
      .rows.sort((a, b) => (b.volume24hUsd ?? -1) - (a.volume24hUsd ?? -1))
      .slice(0, HUB_LIMITS.boardPools);
    const read = await Promise.all(
      pools.map(async (p) => {
        try {
          const answer = await deps.sources.get('geckoterminal', tradesPath(p.pool), HUB_KEEP.trades);
          return answer ? parseGtTrades(answer, p.pool) : { trades: [], unread: 0 };
        } catch (error) {
          if (ownRefusal(error)) return null;
          throw error;
        }
      }),
    );
    const all = read.flatMap((r) => r?.trades ?? []);
    if (pools.length > 0 && read.every((r) => r === null)) return { ok: false, code: 'source', retryInSec: 60 };
    /* One window for every pool: where the shortest list the source cut starts. */
    const from = windowFrom(read.map((r) => ({ read: r ? r.trades.length + r.unread : 0, oldest: r && r.trades.length > 0 ? Math.min(...r.trades.map((t) => t.at)) : null })), HUB_LIMITS.tradesCap);
    const options = { limit: HUB_LIMITS.boardRows, exclude: NOT_TRADERS, from };
    const byVolume = traderBoard(all, { ...options, by: 'volume' });
    const byRealized = traderBoard(all, { ...options, by: 'realized' });
    const missing: Missing[] = read.some((r) => r === null) ? ['trades'] : [];
    const head = await heading;
    if (!head.head) missing.push('head');
    return {
      ok: true,
      data: {
        ...stamped(deps, head, [deps.sources.readAt('geckoterminal', TOP_POOLS_PATH), ...pools.map((p) => deps.sources.readAt('geckoterminal', tradesPath(p.pool)))]),
        pools: pools.map((p, i) => ({ pool: p.pool, name: p.name, dex: p.dex, volume24hUsd: usd(p.volume24hUsd), read: read[i]?.trades.length ?? 0 })),
        from: iso(byVolume.from),
        to: iso(byVolume.to),
        cut: from !== null,
        traders: byVolume.traders,
        trades: byVolume.trades,
        volumeUsd: byVolume.volumeUsd,
        byVolume: byVolume.rows,
        byRealized: byRealized.rows.filter((r) => r.realizedUsd !== null),
        unread: read.reduce((s, r) => s + (r?.unread ?? 0), 0),
        missing,
      },
    };
  });
}

/** A token's decimals, read for everyone and kept a day. */
async function decimalsOfToken(deps: ElysiumDeps, address: string): Promise<number | null> {
  return deps.sources.memo(`hub:decimals:${address}`, HUB_KEEP.decimals, async () => {
    const read = await deps.sources.rpc([{ method: 'eth_call', params: [{ to: address, data: DECIMALS_DATA }, 'latest'] }], HUB_KEEP.decimals, true);
    const decimals = decimalsOf(read.results[0]);
    if (decimals === null) throw new Error('decimals not read');
    return decimals;
  });
}

/**
 * What a wallet holds on Elysium of HYPE, WHYPE, USDC and KNTQ, each priced by its pools. `deps.sources` is the caller's
 * view: a balance's misses are taken from that caller's share.
 */
export async function hubBalance(deps: ElysiumDeps, owner: string): Promise<HubAnswer<Balance>> {
  const address = lowerOf(owner);
  const heading = readHead(deps);
  const erc20 = BALANCE_TOKENS.filter((t) => !t.native);
  let results: readonly unknown[];
  try {
    const read = await deps.sources.rpc([{ method: 'eth_getBalance', params: [address, 'latest'] }, ...erc20.map((t) => ({ method: 'eth_call', params: [{ to: t.address, data: balanceOfData(address) }, 'latest'] }))], HUB_KEEP.balance);
    results = read.results;
  } catch (error) {
    if (ownRefusal(error)) return refusal(error);
    throw error;
  }
  const missing = new Set<Missing>();
  const decimals = await Promise.all(
    erc20.map((t) =>
      decimalsOfToken(deps, t.address).catch((error: unknown) => {
        if (ownRefusal(error) || (error instanceof Error && error.message === 'decimals not read')) return null;
        throw error;
      }),
    ),
  );
  let prices = new Map<string, number>();
  try {
    const body = await deps.sources.get('geckoterminal', PRICES_PATH, ELYSIUM_KEEP.prices);
    prices = body ? parseGtPrices(body) : prices;
  } catch (error) {
    if (!ownRefusal(error)) throw error;
    missing.add('prices');
  }
  const holdings: Holding[] = BALANCE_TOKENS.map((t, i) => {
    const units = uintOf(results[i]);
    const places = t.native ? 18 : decimals[i - 1] ?? null;
    if (units === null || places === null) {
      missing.add('balance');
      return { symbol: t.symbol, address: t.address, amount: null, usd: null, priceUsd: prices.get(t.address) ?? null };
    }
    const price = prices.get(t.address) ?? null;
    return { symbol: t.symbol, address: t.address, amount: unitsText(units, places), usd: price === null ? null : usd(unitsNumber(units, places) * price), priceUsd: price };
  });
  const held = holdings.filter((h) => h.amount !== null && Number(h.amount) > 0);
  const priced = held.filter((h) => h.usd !== null);
  const complete = holdings.every((h) => h.amount !== null) && priced.length === held.length;
  const head = await heading;
  if (!head.head) missing.add('head');
  return {
    ok: true,
    data: {
      address,
      ...stamped(deps, head, [deps.sources.readAt('geckoterminal', PRICES_PATH)]),
      holdings,
      totalUsd: held.length === 0 && holdings.every((h) => h.amount !== null) ? 0 : priced.length > 0 ? usd(priced.reduce((s, h) => s + (h.usd ?? 0), 0)) : null,
      complete,
      unpriced: held.filter((h) => h.usd === null).map((h) => h.symbol),
      missing: [...missing],
    },
  };
}
