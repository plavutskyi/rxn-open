/**
 * Made-up wallets on Hyperliquid for missions' tests and eyes, in the venue's own shapes — fills (`userFills`),
 * orders (`historicalOrders`, each order told twice: an `open` row when it was placed and a row of how it ended, as
 * Hyperliquid tells it) and deposits (`userNonFundingLedgerUpdates`) — never a request to the venue. Every moment is
 * counted back from `base`, the moment the answers are «read», so last week is always last week.
 *
 * - `READY` (and any wallet not named here — the one a person signs with on a machine of their own) — a month of trades:
 *   the first with a stop placed with the opening and RXN's Guard standing beside it, a clean week before this one.
 * - `LATE` — a young wallet (its first fill six days old): stops placed half an hour after the opening, a liquidation last
 *   week. Every trade mission says «not yet», with its reason.
 * - `FRIEND` — took `READY`'s invitation ten days ago: deposited $150 after it and traded on three days, one of them only
 *   against `READY` (the same trade id on both sides) — two days count.
 * - `EMPTY` — never traded.
 *
 * Served only where missions are on with fixtures, never on a deployment (`flag.ts`). Pure.
 */

import { GUARD_TAG } from '../../engine/discipline.ts';

export const READY = '0x7777777777777777777777777777777777777777';
export const LATE = '0x8888888888888888888888888888888888888888';
export const FRIEND = '0x9999999999999999999999999999999999999999';
export const EMPTY = '0x6666666666666666666666666666666666666666';

const MIN = 60_000;
const H = 3_600_000;
const DAY = 24 * H;
/** When `FRIEND` took `READY`'s invitation, counted back from the read. */
export const FRIEND_SINCE_MS = 10 * DAY;

type Row = Record<string, unknown>;
type Account = { fills: Row[]; orders: Row[]; ledger: Row[] };

const GUARD_CLOID = `${GUARD_TAG}0000000000000000a1`;

function builder(user: string, seed: number) {
  let tid = seed * 1_000_000;
  let oid = seed * 10_000_000;
  const fills: Row[] = [];
  const orders: Row[] = [];
  const fill = (coin: string, time: number, side: 'B' | 'A', px: number, sz: number, start: number, o: number, opts: { liq?: boolean; tid?: number } = {}): Row => {
    const id = opts.tid ?? (tid += 1);
    return {
      coin,
      px: String(px),
      sz: String(sz),
      side,
      time,
      startPosition: String(start),
      dir: side === 'B' ? (start < 0 ? 'Close Short' : 'Open Long') : start > 0 ? 'Close Long' : 'Open Short',
      closedPnl: '0.0',
      hash: `0x${id.toString(16).padStart(64, '0')}`,
      oid: o,
      crossed: true,
      fee: String(Number((px * sz * 0.00045).toFixed(6))),
      builderFee: '0.0',
      tid: id,
      feeToken: 'USDC',
      twapId: null,
      ...(opts.liq ? { liquidation: { liquidatedUser: user, markPx: String(px), method: 'market' } } : {}),
    };
  };
  /** A stop over a long, as Hyperliquid tells it: `open` when placed, then how it ended. */
  const stop = (coin: string, px: number, sz: number, from: number, to: number, status: string, cloid: string | null = null) => {
    const order = { coin, side: 'A', limitPx: String(px), sz: String(sz), oid: (oid += 1), timestamp: from, triggerCondition: 'Price below', isTrigger: true, triggerPx: String(px), children: [], isPositionTpsl: false, reduceOnly: true, orderType: 'Stop Market', origSz: String(sz), tif: null, cloid };
    orders.push({ order, status: 'open', statusTimestamp: from }, { order: { ...order, sz: '0.0' }, status, statusTimestamp: to });
  };
  /** A long opened at `at`, closed `hold` later. */
  const long = (coin: string, at: number, hold: number, px: number, exit: number, sz: number, opts: { liq?: boolean; tid?: [number, number] } = {}) => {
    fills.push(fill(coin, at, 'B', px, sz, 0, (oid += 1), { tid: opts.tid?.[0] }));
    fills.push(fill(coin, at + hold, 'A', exit, sz, sz, (oid += 1), { liq: opts.liq, tid: opts.tid?.[1] }));
  };
  return { fills, orders, fill, stop, long };
}

/** A UTC day's noon, `days` before the Monday of `base`'s week plus `day`. */
const lastWeekDay = (base: number, day: number): number => {
  const d = new Date(Math.floor(base / DAY) * DAY);
  const monday = d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY;
  return monday - 7 * DAY + day * DAY + 12 * H;
};

function ready(base: number): Account {
  const b = builder(READY, 7);
  const first = base - 30 * DAY;
  b.long('BTC', first, 4 * H, 90_500, 91_200, 0.01);
  b.stop('BTC', 89_100, 0.01, first + 400, first + 4 * H, 'canceled');
  b.stop('BTC', 88_400, 0.01, first + 900, first + 4 * H, 'canceled', GUARD_CLOID);
  b.long('ETH', base - 20 * DAY, 6 * H, 3_050, 3_010, 0.2);
  const lw = lastWeekDay(base, 2);
  b.long('SOL', lw, 3 * H, 142, 144.5, 3);
  b.stop('SOL', 138.5, 3, lw + 500, lw + 3 * H, 'canceled');
  return { fills: b.fills, orders: b.orders, ledger: [{ time: first - DAY, hash: `0x${'a1'.repeat(32)}`, delta: { type: 'deposit', usdc: '500.0' } }] };
}

function late(base: number): Account {
  const b = builder(LATE, 8);
  const first = base - 6 * DAY;
  b.long('BTC', first, 5 * H, 90_800, 90_100, 0.02);
  b.stop('BTC', 89_900, 0.02, first + 30 * MIN, first + 5 * H, 'canceled');
  const lw = lastWeekDay(base, 4);
  b.long('HYPE', lw, 2 * H, 38, 34.2, 40, { liq: true });
  return { fills: b.fills, orders: b.orders, ledger: [{ time: first - H, hash: `0x${'b2'.repeat(32)}`, delta: { type: 'deposit', usdc: '120.0' } }] };
}

/** `READY`'s side of the one trade it made against `FRIEND`: the same trade ids. */
const RING: [number, number] = [9_900_001, 9_900_002];

function friend(base: number): Account {
  const b = builder(FRIEND, 9);
  const since = base - FRIEND_SINCE_MS;
  b.long('BTC', since + DAY, 3 * H, 90_200, 90_600, 0.005);
  b.long('ETH', since + 3 * DAY, 2 * H, 3_020, 3_045, 0.1);
  b.long('SOL', since + 5 * DAY, H, 140, 141, 1, { tid: RING });
  return {
    fills: b.fills,
    orders: b.orders,
    ledger: [
      { time: since + H, hash: `0x${'c3'.repeat(32)}`, delta: { type: 'deposit', usdc: '150.0' } },
      { time: since + 2 * H, hash: `0x${'c4'.repeat(32)}`, delta: { type: 'internalTransfer', usdc: '40.0', user: READY, destination: FRIEND, fee: '0.0' } },
    ],
  };
}

/** `READY` with the other side of the ring trade. */
function readyWithRing(base: number): Account {
  const a = ready(base);
  const since = base - FRIEND_SINCE_MS;
  const at = since + 5 * DAY;
  const side = (time: number, s: 'A' | 'B', start: number, tid: number): Row => ({ coin: 'SOL', px: '140', sz: '1', side: s, time, startPosition: String(start), dir: s === 'A' ? 'Open Short' : 'Close Short', closedPnl: '0.0', hash: `0x${tid.toString(16).padStart(64, '0')}`, oid: tid, crossed: false, fee: '0.0', builderFee: '0.0', tid, feeToken: 'USDC', twapId: null });
  a.fills.push(side(at, 'A', 0, RING[0]), side(at + H, 'B', -1, RING[1]));
  return a;
}

const empty = (): Account => ({ fills: [], orders: [], ledger: [] });

function accountOf(user: string, base: number): Account {
  if (user === LATE) return late(base);
  if (user === FRIEND) return friend(base);
  if (user === EMPTY) return empty();
  return readyWithRing(base);
}

/** Hyperliquid's info, answered from the made-up wallets as they stand at `base`; newest first, as the venue answers. */
export function recordedInfoAt(base: number) {
  return async (body: Readonly<Record<string, unknown>>): Promise<unknown> => {
    const user = typeof body.user === 'string' ? body.user.toLowerCase() : '';
    const a = accountOf(user, base);
    if (body.type === 'userFills') return [...a.fills].sort((x, y) => Number(y.time) - Number(x.time));
    if (body.type === 'historicalOrders') return [...a.orders].sort((x, y) => Number(y.statusTimestamp) - Number(x.statusTimestamp));
    if (body.type === 'userNonFundingLedgerUpdates') return a.ledger.filter((r) => Number(r.time) >= Number(body.startTime ?? 0));
    throw new Error(`no recorded answer for ${String(body.type)}`);
  };
}
