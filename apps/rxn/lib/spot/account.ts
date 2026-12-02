import { parseSpotFills, type SpotFill } from '../../engine/spot.ts';
import { parseSpotHoldings, type SpotHolding } from '../../engine/spot-holdings.ts';
import { INFO_URL, isSpotCoin } from '../market/hyperliquid.ts';
import { hlFetch } from '../market/info.ts';

/**
 * An account's spot as the spot market page shows it, from Hyperliquid's public info API by the account's
 * address — nothing signed: its holdings with what they cost (`spotClearinghouseState`, weight 2, read by the engine's
 * `parseSpotHoldings`), its spot fills (`userFills`, weight 20, the engine's `parseSpotFills`) and how its spot orders
 * ended (`historicalOrders`, weight 20). The page reads the holdings on the clock and after each trade, the history only
 * while its tab is open.
 */

export type { SpotFill, SpotHolding };

async function info(body: unknown): Promise<unknown> {
  const res = await hlFetch(INFO_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  if (!res.ok) throw new Error(`Hyperliquid answered ${res.status}`);
  return res.json();
}

/** The account's spot holdings by token name; throws when the answer is not the venue's. */
export async function readSpotHoldings(user: string): Promise<ReadonlyMap<string, SpotHolding>> {
  const holdings = parseSpotHoldings(await info({ type: 'spotClearinghouseState', user: user.toLowerCase() }));
  if (!holdings) throw new Error('spot');
  return holdings;
}

/** The account's newest spot fills on the pairs given (by coin), newest first. */
export async function readSpotFills(user: string, pairs: ReadonlyMap<string, Readonly<{ pair: string; base: string; quote: string }>>): Promise<readonly SpotFill[]> {
  const fills = parseSpotFills(await info({ type: 'userFills', user: user.toLowerCase() }), pairs);
  if (!fills) throw new Error('fills');
  return fills;
}

/** What became of a spot order, in the page's four words: the venue's own words (`iocCancelRejected`…) never reach the screen. */
export type SpotOrderStatus = 'open' | 'filled' | 'canceled' | 'rejected';

/** How one spot order ended. */
export type SpotOrderRow = Readonly<{
  oid: number;
  coin: string;
  side: 'buy' | 'sell';
  /** «Limit», «Market»… as the venue names it. */
  type: string;
  price: number;
  /** Its size as placed. */
  size: number;
  /** What of it filled. */
  filled: number;
  status: SpotOrderStatus;
  placedAt: number;
  endAt: number | null;
}>;

const num = (value: unknown): number => (typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN);

/**
 * The venue's word for an order's state in the page's four: `open`, `filled`, any of its cancels (`canceled`,
 * `selfTradeCanceled`, `scheduledCancel`…) and any of its refusals (`rejected`, `iocCancelRejected`,
 * `minTradeNtlRejected`…). A word that is none of these is null: that row says nothing the page can show.
 */
export function spotOrderStatus(word: string): SpotOrderStatus | null {
  if (word === 'open' || word === 'filled') return word;
  if (/rejected$/i.test(word)) return 'rejected';
  if (/cancel/i.test(word)) return 'canceled';
  return null;
}

/**
 * `historicalOrders` as the spot history reads it: the spot pairs' orders only, one row an order, newest first; a row
 * that cannot be read whole is left out. Hyperliquid writes one record per state of an order — «open» when it was
 * placed, then how it ended — so each order stands once, by its last word: the newest record, and at the same moment
 * the one that is not «open».
 */
export function parseSpotOrders(body: unknown): readonly SpotOrderRow[] | null {
  if (!Array.isArray(body)) return null;
  const latest = new Map<number, SpotOrderRow>();
  for (const raw of body) {
    const r = raw as { order?: Record<string, unknown>; status?: unknown; statusTimestamp?: unknown } | null;
    const o = r?.order;
    if (!o || typeof o !== 'object') continue;
    const coin = typeof o.coin === 'string' ? o.coin : '';
    if (!isSpotCoin(coin)) continue;
    const oid = num(o.oid);
    const price = num(o.limitPx);
    const size = num(o.origSz ?? o.sz);
    const left = num(o.sz);
    const placedAt = num(o.timestamp);
    const status = spotOrderStatus(typeof r?.status === 'string' ? r.status : '');
    const said = num(r?.statusTimestamp);
    if (!Number.isFinite(oid) || (o.side !== 'B' && o.side !== 'A') || !(price > 0) || !(size > 0) || !Number.isFinite(placedAt) || !status) continue;
    const row: SpotOrderRow = {
      oid,
      coin,
      side: o.side === 'B' ? 'buy' : 'sell',
      type: typeof o.orderType === 'string' ? o.orderType : 'Limit',
      price,
      size,
      filled: status === 'filled' ? size : Number.isFinite(left) ? Math.max(0, size - left) : 0,
      status,
      placedAt,
      endAt: status === 'open' || !Number.isFinite(said) ? null : said,
    };
    const at = Number.isFinite(said) ? said : placedAt;
    const kept = latest.get(oid);
    const keptAt = kept ? (kept.endAt ?? kept.placedAt) : -Infinity;
    if (!kept || at > keptAt || (at === keptAt && kept.status === 'open')) latest.set(oid, row);
  }
  return [...latest.values()].sort((a, b) => (b.endAt ?? b.placedAt) - (a.endAt ?? a.placedAt));
}

/**
 * What of each order still resting has filled. Hyperliquid's history keeps a resting order's «open» record as it was
 * placed — nothing filled — until the order ends; so while it rests, what it has filled is the live order's own (its
 * size as placed less what still rests, as the open orders read it) or its fills summed, whichever knows more. An order
 * that ended keeps its own record's word.
 */
export function withRestingFills(
  rows: readonly SpotOrderRow[],
  live: readonly Readonly<{ oid: number; originalSize: number; size: number }>[] | null,
  fills: readonly Readonly<{ orderId: number; size: number }>[] | null,
): readonly SpotOrderRow[] {
  const open = new Map((live ?? []).map((o) => [o.oid, o]));
  const filledBy = new Map<number, number>();
  for (const fill of fills ?? []) if (Number.isFinite(fill.size) && fill.size > 0) filledBy.set(fill.orderId, (filledBy.get(fill.orderId) ?? 0) + fill.size);
  return rows.map((row) => {
    if (row.status !== 'open') return row;
    const o = open.get(row.oid);
    const fromLive = o && o.originalSize > 0 ? Math.max(0, o.originalSize - o.size) : 0;
    const filled = Math.min(row.size, Math.max(row.filled, fromLive, filledBy.get(row.oid) ?? 0));
    return filled === row.filled ? row : { ...row, filled };
  });
}

/** The account's spot orders as they ended, newest first. */
export async function readSpotOrders(user: string): Promise<readonly SpotOrderRow[]> {
  const rows = parseSpotOrders(await info({ type: 'historicalOrders', user: user.toLowerCase() }));
  if (!rows) throw new Error('orders');
  return rows;
}
