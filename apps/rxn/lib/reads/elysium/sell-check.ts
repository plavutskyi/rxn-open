/**
 * A sale of a token on Elysium, simulated on Elysium itself before a person buys it: «can it be sold» is
 * what the chain answers, not a second price.
 *
 * - **Where**: the token's deepest pool (GeckoTerminal's pools of the token, `tokenPoolsPath`) and the contract that
 *   holds its tokens — the pool itself when it is a contract of its own (Uniswap v2, v3), or, for a pool that is an id
 *   (Uniswap v4 and its kind), the singleton that holds every such pool's tokens. That singleton is not taken from
 *   anyone's word: it is the contract that emitted the pool's own `Swap` event (topic 1 — the pool's id) in the
 *   receipt of one of the pool's real swaps (`managerOf`, kept six hours). Not found — the sale is not simulated
 *   (`no-manager`), never «sellable».
 * - **How**: one `eth_call` to the pool with the RPC's state override — `SellCheck.sol`'s code at the pool and at two
 *   fresh wallets, for that call alone (`sell-check/runtime.ts`). It moves the token from the pool to a buyer, from the
 *   buyer to another wallet, and from that wallet back into the pool, measuring what arrives each time
 *   (`engine/elysium-sell-check.ts` reads it). The amount is what the person's buy would get, or half of what the pool
 *   holds when that is less.
 * - **What it proves and what it does not**: that the token lets an ordinary wallet receive it, pass it on and sell it
 *   into its pool, and what each of those moves takes as a tax. The pool's own swap arithmetic is not run (its code is
 *   the simulation's for the call): the price of the sale is the bridge's quote. An RPC that refuses the override, a
 *   call that reverts, an answer without the simulation's mark — all are «not checked», never «can be sold».
 * - **Who pays**: the caller who names the token — the pool list, a swap's receipt and the call are taken from that
 *   caller's share (`sources.as`), kept for anyone who asks the same.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { sellCheckOf, type SellCheck, type SellRun, type UncheckedWhy } from '../../../engine/elysium-sell-check.ts';
import { ELYSIUM_CHAIN, lowerOf } from './chain.ts';
import { parseGtTrades } from './hub-parse.ts';
import { parseGtPools } from './parse.ts';
import { ownRefusal, readHead, stampOf, type ElysiumDeps } from './read.ts';
import { SELL_CHECK_RUNTIME } from './sell-check/runtime.ts';
import { ElysiumSpentError } from './sources.ts';

/** How long a token's pools, a pool's swaps, a v4 pool's manager and a simulated run are kept. */
export const SELL_KEEP = { pools: 300_000, trades: 300_000, manager: 6 * 3_600_000, run: 120_000 } as const;

/** Uniswap v4's `Swap(PoolId indexed id, address indexed sender, int128, int128, uint160, uint128, int24, uint24)`. */
export const V4_SWAP_TOPIC = '0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f';
/** How many of a pool's swaps' receipts are read at most to find its manager. */
const MANAGER_TRIES = 2;

/** The two wallets of the simulation: made up, nobody's — the state override gives them the simulation's code. */
export const SELL_WALLETS = { buyer: '0x5e115e115e115e115e115e115e115e115e115e11', next: '0x5e125e125e125e125e125e125e125e125e125e12' } as const;

/** The first word of every run's answer: the keccak-256 of the words rxn.sell-check.v1 — the simulation answered, not the pool's own code. */
export const SELL_MARK = '0xcfeb1add21eee617ddcda141efa996953e52dca8093e46a3c7fa6846174818e0';

/** `run(address,address,address,uint256)`. */
const RUN_SELECTOR = '0x24499bae';
/** The gas the call may use: three transfers and their reads, with room for a token's own hooks. */
const RUN_GAS = '0x1c9c380';

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const word = (hex: string) => hex.padStart(64, '0');

export const tokenPoolsPath = (token: string) => `/networks/${ELYSIUM_CHAIN.geckoterminal}/tokens/${lowerOf(token)}/pools?include=base_token,quote_token,dex&page=1`;

/** The call's data: `run(token, buyer, next, amount)`; 0 — half of what the pool holds. */
export function runData(token: string, amount: bigint): string {
  return `${RUN_SELECTOR}${word(lowerOf(token).slice(2))}${word(SELL_WALLETS.buyer.slice(2))}${word(SELL_WALLETS.next.slice(2))}${word(amount.toString(16))}`;
}

/** The `eth_call` itself, with the simulation's code at the holder (the pool, or a v4 pool's singleton) and the two wallets. */
export function runCall(holder: string, token: string, amount: bigint) {
  const code = { code: SELL_CHECK_RUNTIME };
  return { method: 'eth_call', params: [{ from: SELL_WALLETS.buyer, to: lowerOf(holder), data: runData(token, amount), gas: RUN_GAS }, 'latest', { [lowerOf(holder)]: code, [SELL_WALLETS.buyer]: code, [SELL_WALLETS.next]: code }] } as const;
}

/** A run's answer: six words, the first the mark, a stage 0–4; anything else — not read (null). */
export function parseRun(value: unknown): SellRun | null {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{384}$/.test(value)) return null;
  const words = (value.slice(2).toLowerCase().match(/.{64}/g) ?? []).map((w) => BigInt(`0x${w}`));
  if (`0x${value.slice(2, 66).toLowerCase()}` !== SELL_MARK) return null;
  const [, stage, sent, bought, moved, sold] = words as [bigint, bigint, bigint, bigint, bigint, bigint];
  if (stage > 4n) return null;
  return { stage: Number(stage) as SellRun['stage'], sent, bought, moved, sold };
}

export type SellPool = Readonly<{ pool: string; dex: string | null; /** The pool is an id in a singleton (Uniswap v4 and its kind). */ singleton: boolean }>;

/** The pool a sale is simulated in: the token's deepest; null — the token has none. */
export function poolOf(body: unknown, token: string): SellPool | null {
  const key = lowerOf(token);
  const rows = parseGtPools(body)
    .rows.filter((r) => lowerOf(r.base.address) === key || lowerOf(r.quote.address) === key)
    .sort((a, b) => (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1));
  const best = rows[0];
  return best ? { pool: best.pool, dex: best.dex, singleton: !ADDRESS.test(best.pool) } : null;
}

/** The contract that emitted a v4 pool's own `Swap` in a receipt — the singleton holding its tokens — or null. */
export function managerIn(receipt: unknown, pool: string): string | null {
  const logs = receipt && typeof receipt === 'object' && Array.isArray((receipt as { logs?: unknown }).logs) ? ((receipt as { logs: unknown[] }).logs) : [];
  for (const log of logs) {
    const l = log as { address?: unknown; topics?: unknown };
    const topics = Array.isArray(l.topics) ? l.topics.map((x) => String(x).toLowerCase()) : [];
    if (topics[0] === V4_SWAP_TOPIC && topics[1] === lowerOf(pool) && typeof l.address === 'string' && ADDRESS.test(l.address)) return lowerOf(l.address);
  }
  return null;
}

/** A v4 pool's manager from its real swaps: the pool's trades (GeckoTerminal), then a swap's receipt (Elysium's RPC). */
async function managerOf(deps: ElysiumDeps, pool: string): Promise<string | null> {
  return deps.sources.memo(`hub:manager:${lowerOf(pool)}`, SELL_KEEP.manager, async () => {
    const body = await deps.sources.get('geckoterminal', `/networks/${ELYSIUM_CHAIN.geckoterminal}/pools/${lowerOf(pool)}/trades`, SELL_KEEP.trades);
    const txs = [...new Set((body ? parseGtTrades(body, pool).trades : []).map((t) => t.tx).filter((x): x is string => typeof x === 'string'))].slice(0, MANAGER_TRIES);
    for (const tx of txs) {
      const read = await deps.sources.rpc([{ method: 'eth_getTransactionReceipt', params: [tx] }], SELL_KEEP.manager);
      const manager = managerIn(read.results[0], pool);
      if (manager) return manager;
    }
    /* Not found is not kept: it may be found when the pool has swapped more. */
    throw new Error('manager not found');
  });
}

export type SellAnswer = Readonly<{
  token: string;
  pool: string | null;
  dex: string | null;
  /** The contract the sale was simulated at: the pool, or the singleton holding a v4 pool's tokens. */
  holder: string | null;
  check: SellCheck;
  /** The run's amounts in the token's units — sent from the pool, bought, passed on, sold back into the pool; null — no run. */
  run: Readonly<{ sent: string; bought: string; moved: string; sold: string }> | null;
  asOf: string;
  block: Readonly<{ height: number; at: string | null; ageSec: number | null; rpc: 'own' | 'public' }> | null;
}>;

export type SellReply = Readonly<{ ok: true; data: SellAnswer } | { ok: false; code: 'spent'; retryInSec: number }>;

/**
 * The simulated sale of `token`, for a buy that would get `amount` of it (0 — not known: half of the pool's). `deps.sources`
 * is the caller's view: what this asks is taken from that caller's share.
 */
export async function hubSellCheck(deps: ElysiumDeps, token: string, amount: bigint): Promise<SellReply> {
  const address = lowerOf(token);
  return deps.sources.memo(`hub:sell:${address}:${amount}`, SELL_KEEP.run, async (): Promise<SellReply> => {
    const heading = readHead(deps);
    const answer = async (check: SellCheck, pool: SellPool | null, holder: string | null, run: SellRun | null, readAt: number | null): Promise<SellReply> => {
      const head = await heading;
      const stamp = stampOf(deps, head, [readAt]);
      return { ok: true, data: { token: address, pool: pool?.pool ?? null, dex: pool?.dex ?? null, holder, check, run: run ? { sent: run.sent.toString(), bought: run.bought.toString(), moved: run.moved.toString(), sold: run.sold.toString() } : null, asOf: stamp.asOf, block: stamp.block } };
    };
    const unchecked = (why: UncheckedWhy, pool: SellPool | null = null) => answer(sellCheckOf(null, why), pool, null, null, null);
    const spent = (error: ElysiumSpentError): SellReply => ({ ok: false, code: 'spent', retryInSec: Math.max(1, Math.ceil(error.retryInMs / 1000)) });
    let body: unknown;
    try {
      body = await deps.sources.get('geckoterminal', tokenPoolsPath(address), SELL_KEEP.pools);
    } catch (error) {
      if (error instanceof ElysiumSpentError) return spent(error);
      if (ownRefusal(error)) return unchecked('not-read');
      throw error;
    }
    const pool = body === null ? null : poolOf(body, address);
    if (pool === null) return unchecked('no-pool');
    let holder = pool.pool;
    if (pool.singleton) {
      try {
        const manager = await managerOf(deps, pool.pool);
        if (!manager) return unchecked('no-manager', pool);
        holder = manager;
      } catch (error) {
        if (error instanceof ElysiumSpentError) return spent(error);
        if (ownRefusal(error) || (error instanceof Error && error.message === 'manager not found')) return unchecked('no-manager', pool);
        throw error;
      }
    }
    let read: Readonly<{ results: readonly unknown[]; at: number }>;
    try {
      read = await deps.sources.rpc([runCall(holder, address, amount)], SELL_KEEP.run);
    } catch (error) {
      if (error instanceof ElysiumSpentError) return spent(error);
      if (ownRefusal(error)) return unchecked('not-read', pool);
      throw error;
    }
    const run = parseRun(read.results[0]);
    return answer(sellCheckOf(run, 'not-read'), pool, holder, run, read.at);
  });
}
