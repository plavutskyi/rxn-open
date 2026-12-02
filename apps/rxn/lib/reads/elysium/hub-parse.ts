/**
 * The sources' answers the Elysium section reads beyond the agents' five reads, into RXN's own
 * shapes: the share of a pool's liquidity GeckoTerminal says is locked, a pool's swaps, and what Elysium's RPC answers
 * of a token's contract and a wallet's balances. As in `parse.ts`: a field that is not what it should be is null — never
 * a zero, never a guess — and another network's item is left out.
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import type { BoardTrade } from '../../../engine/elysium-board.ts';
import { ELYSIUM_CHAIN, lowerOf } from './chain.ts';
import { numberOf } from './parse.ts';

type Rec = Record<string, unknown>;
const rec = (value: unknown): Rec | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const POOL_ID = /^0x(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/;
const addressOf = (value: unknown): string | null => (typeof value === 'string' && ADDRESS.test(value) ? lowerOf(value) : null);

/** A GeckoTerminal id's network and the rest, as `parse.ts` reads them: `elysium_0x…`. */
function gtRest(id: unknown): Readonly<{ elysium: boolean; rest: string }> | null {
  if (typeof id !== 'string') return null;
  const at = id.indexOf('_');
  return at < 0 ? null : { elysium: id.slice(0, at) === ELYSIUM_CHAIN.geckoterminal, rest: id.slice(at + 1) };
}

/**
 * The share of each pool's liquidity GeckoTerminal says is locked (`locked_liquidity_percentage`, 0–100), by pool id in
 * lower case. A pool it says nothing of is not in the map: not «0 %».
 */
export function parseGtLocked(body: unknown): Map<string, number> {
  const out = new Map<string, number>();
  for (const item of list(rec(body)?.data)) {
    const r = rec(item);
    if (!r || r.type !== 'pool') continue;
    const named = gtRest(r.id);
    if (named && !named.elysium) continue;
    const a = rec(r.attributes) ?? {};
    const pool = typeof a.address === 'string' && POOL_ID.test(a.address) ? lowerOf(a.address) : named && POOL_ID.test(named.rest) ? lowerOf(named.rest) : null;
    const pct = numberOf(a.locked_liquidity_percentage);
    if (pool && pct !== null && pct >= 0 && pct <= 100) out.set(pool, pct);
  }
  return out;
}

/**
 * A pool's swaps as GeckoTerminal lists them (`/networks/elysium/pools/<pool>/trades`: its last 300 of the day): the
 * address that sent each, the token bought or sold against the pool's quote, how much and for how many dollars. A
 * swap that is not whole — no sender, no amount, no dollars, a time that is not one — is counted in `unread`, never
 * guessed at.
 */
export function parseGtTrades(body: unknown, pool: string): Readonly<{ trades: BoardTrade[]; unread: number }> {
  const trades: BoardTrade[] = [];
  let unread = 0;
  for (const item of list(rec(body)?.data)) {
    const r = rec(item);
    if (!r || r.type !== 'trade') continue;
    const named = gtRest(r.id);
    if (named && !named.elysium) continue;
    const a = rec(r.attributes) ?? {};
    const kind = a.kind === 'buy' || a.kind === 'sell' ? a.kind : null;
    /* Bought: the token is what the swap gave; sold: what it took. */
    const token = kind === 'buy' ? addressOf(a.to_token_address) : kind === 'sell' ? addressOf(a.from_token_address) : null;
    const tokenAmount = numberOf(kind === 'buy' ? a.to_token_amount : a.from_token_amount);
    const usd = numberOf(a.volume_in_usd);
    const trader = addressOf(a.tx_from_address);
    const at = typeof a.block_timestamp === 'string' ? Date.parse(a.block_timestamp) : Number.NaN;
    const id = typeof r.id === 'string' ? r.id : typeof a.tx_hash === 'string' ? `${a.tx_hash}:${trades.length}` : null;
    if (!kind || !token || tokenAmount === null || tokenAmount <= 0 || usd === null || usd <= 0 || !trader || !Number.isFinite(at) || !id) {
      unread += 1;
      continue;
    }
    const tx = typeof a.tx_hash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(a.tx_hash) ? lowerOf(a.tx_hash) : null;
    trades.push({ id, tx, trader, pool: lowerOf(pool), token, kind, tokenAmount, usd, at });
  }
  return { trades, unread };
}

/** An unsigned integer as the RPC answers it (hex), or null. */
export function uintOf(value: unknown): bigint | null {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{1,64}$/.test(value)) return null;
  return BigInt(value);
}

/** `balanceOf(owner)` — the call's data. */
export const balanceOfData = (owner: string): string => `0x70a08231${lowerOf(owner).slice(2).padStart(64, '0')}`;
/** `decimals()` — the call's data. */
export const DECIMALS_DATA = '0x313ce567';

/** A token's decimals from `decimals()`'s answer: 0–36, or null. */
export function decimalsOf(value: unknown): number | null {
  const n = uintOf(value);
  return n !== null && n <= 36n ? Number(n) : null;
}

/** An amount of units as a decimal number, for dollars beside it; exact text is `unitsText`. */
export function unitsNumber(units: bigint, decimals: number): number {
  return Number(units) / 10 ** decimals;
}

/** An amount of units as exact decimal text, trailing zeros cut: `1500000`, 6 → `1.5`. */
export function unitsText(units: bigint, decimals: number): string {
  const negative = units < 0n;
  const digits = (negative ? -units : units).toString().padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals) || '0';
  const fraction = decimals > 0 ? digits.slice(digits.length - decimals).replace(/0+$/, '') : '';
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}
