/**
 * Made-up accounts on Hyperliquid for the trader score's tests and eyes, in the venue's own shapes — fills
 * (`userFills`, `userFillsByTime`), orders (`historicalOrders`), history (`portfolio`), funding (`userFunding`) and
 * candles (`candleSnapshot`) — never a request to the venue. Every price walks one path of time (`priceAt`), so a fill
 * stands on its candle and a stop fires where the path crosses it.
 *
 * - `STEADY` — 28 trades over two months, most with a stop placed with the opening; no liquidation.
 * - `LOOSE` — 34 trades, few stops, two liquidations, a deep fall of the account.
 * - `NEWCOMER` — four trades: not enough fills for a share.
 * - `EMPTY` — never traded.
 * - `UNREAD` — 14 trades whose orders and history do not answer: the page says they were not read, never zeros.
 *
 * Served only where a deployment that is not Production names `RXN_SCORE_FIXTURES=on` (`serve.ts`). Pure.
 */


export const STEADY = '0x1111111111111111111111111111111111111111';
export const LOOSE = '0x2222222222222222222222222222222222222222';
export const NEWCOMER = '0x3333333333333333333333333333333333333333';
export const EMPTY = '0x4444444444444444444444444444444444444444';
export const UNREAD = '0x5555555555555555555555555555555555555555';

/** The moment the made-up accounts were «read». */
export const RECORDED_AT = Date.UTC(2026, 10, 17, 12);

const MIN = 60_000;
const H = 3_600_000;
const DAY = 24 * H;

const BASE: Readonly<Record<string, number>> = { BTC: 91_000, ETH: 3_050, SOL: 142, HYPE: 38 };
const COINS = Object.keys(BASE);

/** The one path of a market's price: slow waves, a faster ripple, and a day's drift. */
export function priceAt(coin: string, t: number): number {
  const base = BASE[coin] ?? 100;
  const k = coin.length;
  const x = t / H;
  const v = 1 + 0.06 * Math.sin(x / (40 + k)) + 0.025 * Math.sin(x / 5.3 + k) + 0.012 * Math.sin(x * 1.7 + k * 2);
  const px = base * v;
  return Number(px.toPrecision(5));
}

/** A small seeded generator: the same account every time. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Fill = Record<string, unknown> & { time: number };
type Order = Record<string, unknown>;
type Account = { fills: Fill[]; orders: Order[]; closes: [number, number][] };

/** One account of `n` trades from `from`, with a stop placed at the opening for a share `stopShare` of them. */
function account(user: string, seed: number, n: number, from: number, stopShare: number, liquidations: readonly number[], risk: number): Account {
  const r = rng(seed);
  const fills: Fill[] = [];
  const orders: Order[] = [];
  const closes: [number, number][] = [];
  let tid = seed * 1_000_000;
  let oid = seed * 10_000_000;
  let t = from;
  const hash = () => `0x${(tid += 1).toString(16).padStart(64, '0')}`;
  const fill = (coin: string, time: number, side: 'B' | 'A', px: number, sz: number, start: number, o: number, liq = false): Fill => ({
    coin,
    px: String(px),
    sz: String(sz),
    side,
    time,
    startPosition: String(start),
    dir: side === 'B' ? (start < 0 ? 'Close Short' : 'Open Long') : start > 0 ? 'Close Long' : 'Open Short',
    closedPnl: '0',
    hash: hash(),
    oid: o,
    crossed: true,
    fee: String(Number((px * sz * 0.00045).toFixed(6))),
    builderFee: '0',
    tid,
    feeToken: 'USDC',
    twapId: null,
    ...(liq ? { liquidation: { liquidatedUser: user, markPx: String(px), method: 'market' } } : {}),
  });
  const order = (coin: string, side: 'B' | 'A', px: number, sz: number, at: number, end: number, status: string, o: number, kind: 'Stop Market' | 'Take Profit Market'): Order => ({
    order: { coin, side, limitPx: String(px), sz: '0', oid: o, timestamp: at, triggerCondition: side === 'A' ? 'Price below' : 'Price above', isTrigger: true, triggerPx: String(px), children: [], isPositionTpsl: false, reduceOnly: true, orderType: kind, origSz: String(sz), tif: null, cloid: null },
    status,
    statusTimestamp: end,
  });
  for (let i = 0; i < n; i += 1) {
    t += Math.round((0.6 + r() * 2.4) * DAY);
    const coin = COINS[Math.floor(r() * COINS.length)]!;
    const long = r() < 0.6;
    const open = Math.round(t / MIN) * MIN + 7_000;
    const hold = Math.round((2 + r() * 18) * H);
    if (open + hold > RECORDED_AT - H) break;
    const entry = priceAt(coin, open);
    const notional = 400 + Math.round(r() * 1_600);
    const sz = Number((notional / entry).toPrecision(4));
    const openOid = (oid += 1);
    fills.push(fill(coin, open, long ? 'B' : 'A', entry, sz, 0, openOid));
    const withStop = r() < stopShare;
    const stopPx = Number((entry * (long ? 1 - 0.02 * risk : 1 + 0.02 * risk)).toPrecision(5));
    // Where the path crosses the stop first, if it does before the planned close.
    let close = open + hold;
    let byStop = false;
    if (withStop) {
      for (let s = open + 5 * MIN; s < open + hold; s += 5 * MIN) {
        const p = priceAt(coin, s);
        if (long ? p <= stopPx : p >= stopPx) {
          close = s;
          byStop = true;
          break;
        }
      }
    }
    const liq = liquidations.includes(i);
    let exit = byStop ? stopPx : priceAt(coin, close);
    if (liq) exit = Number((entry * (long ? 0.9 : 1.1)).toPrecision(5));
    const closeOid = (oid += 1);
    const stopOid = byStop ? closeOid : (oid += 1);
    fills.push(fill(coin, close, long ? 'A' : 'B', exit, sz, long ? sz : -sz, closeOid, liq));
    if (withStop) orders.push(order(coin, long ? 'A' : 'B', stopPx, sz, open + 400, close, byStop ? 'triggered' : 'canceled', stopOid, 'Stop Market'));
    else if (r() < 0.3) orders.push(order(coin, long ? 'A' : 'B', stopPx, sz, open + 45 * MIN, close, 'canceled', (oid += 1), 'Stop Market'));
    if (r() < 0.4) orders.push(order(coin, long ? 'A' : 'B', Number((entry * (long ? 1.04 : 0.96)).toPrecision(5)), sz, open + 400, close, 'canceled', (oid += 1), 'Take Profit Market'));
    const net = (long ? exit - entry : entry - exit) * sz - (entry + exit) * sz * 0.00045;
    closes.push([close, net]);
    t = close;
  }
  // As Hyperliquid tells an order: an `open` row at the moment it was placed, then the row of how it ended.
  const told = orders.flatMap((o): Order[] => [{ ...o, status: 'open', statusTimestamp: (o.order as { timestamp: number }).timestamp }, o]);
  return { fills, orders: told, closes };
}

/** `portfolio` of an account that started with `deposit`: its PnL line steps at each close. */
function portfolioOf(a: Account, deposit: number, from: number): unknown {
  const points: [number, number, number][] = [[from, deposit, 0]];
  let pnl = 0;
  for (const [at, net] of a.closes) {
    pnl += net;
    points.push([at, deposit + pnl, pnl]);
  }
  points.push([RECORDED_AT, deposit + pnl, pnl]);
  const w = (start: number) => {
    const inside = points.filter(([t]) => t >= start);
    const before = points.filter(([t]) => t < start).at(-1);
    const all = before ? [[start, before[1], before[2]] as [number, number, number], ...inside] : inside;
    return { accountValueHistory: all.map(([t, v]) => [t, v.toFixed(2)]), pnlHistory: all.map(([t, , p]) => [t, p.toFixed(2)]), vlm: '0.0' };
  };
  return [
    ['day', w(RECORDED_AT - DAY)],
    ['week', w(RECORDED_AT - 7 * DAY)],
    ['month', w(RECORDED_AT - 30 * DAY)],
    ['allTime', w(0)],
  ];
}

type Book = Readonly<{ fills: readonly Fill[]; orders: readonly Order[] | null; portfolio: unknown; synthetic: boolean }>;

let books: Map<string, Book> | null = null;

function booksOf(): Map<string, Book> {
  if (books) return books;
  const steady = account(STEADY, 11, 28, RECORDED_AT - 62 * DAY, 0.86, [], 1);
  const loose = account(LOOSE, 22, 34, RECORDED_AT - 75 * DAY, 0.18, [9, 27], 3);
  const fresh = account(NEWCOMER, 33, 4, RECORDED_AT - 9 * DAY, 1, [], 1);
  const unread = account(UNREAD, 55, 14, RECORDED_AT - 40 * DAY, 0.5, [], 2);
  books = new Map<string, Book>([
    [STEADY, { fills: steady.fills, orders: steady.orders, portfolio: portfolioOf(steady, 5_000, RECORDED_AT - 62 * DAY), synthetic: true }],
    [LOOSE, { fills: loose.fills, orders: loose.orders, portfolio: portfolioOf(loose, 1_200, RECORDED_AT - 75 * DAY), synthetic: true }],
    [NEWCOMER, { fills: fresh.fills, orders: fresh.orders, portfolio: portfolioOf(fresh, 300, RECORDED_AT - 9 * DAY), synthetic: true }],
    [UNREAD, { fills: unread.fills, orders: null, portfolio: null, synthetic: true }],
    [EMPTY, { fills: [], orders: [], portfolio: portfolioOf({ fills: [], orders: [], closes: [] }, 0, RECORDED_AT - DAY), synthetic: true }],
  ]);
  return books;
}

const INTERVALS: Readonly<Record<string, number>> = { '1m': MIN, '3m': 3 * MIN, '5m': 5 * MIN, '15m': 15 * MIN, '30m': 30 * MIN, '1h': H, '2h': 2 * H, '4h': 4 * H, '8h': 8 * H, '12h': 12 * H, '1d': DAY };

/** `candleSnapshot` along the path: each candle's open, close, and the path's extremes inside it. */
function candlesOf(coin: string, interval: string, start: number, end: number): unknown[] {
  const ms = INTERVALS[interval];
  if (!ms || !BASE[coin]) return [];
  const out: unknown[] = [];
  for (let t = Math.floor(start / ms) * ms; t <= end; t += ms) {
    const step = Math.max(MIN, ms / 12);
    const ps: number[] = [];
    for (let s = t; s <= t + ms; s += step) ps.push(priceAt(coin, s));
    out.push({ t, T: t + ms - 1, s: coin, i: interval, o: String(ps[0]), c: String(ps.at(-1)), h: String(Math.max(...ps)), l: String(Math.min(...ps)), v: '1', n: 1 });
  }
  return out;
}

/** Hourly funding of each trade that was open, as `userFunding` writes it. */
function fundingOf(fills: readonly Fill[], start: number, end: number): unknown[] {
  const out: unknown[] = [];
  const opens = fills.filter((f) => f.startPosition === '0');
  for (const o of opens) {
    const close = fills.find((f) => f.coin === o.coin && f.time > o.time && f.startPosition !== '0');
    if (!close) continue;
    const szi = o.side === 'B' ? Number(o.sz) : -Number(o.sz);
    for (let t = Math.ceil(o.time / H) * H; t < close.time; t += H) {
      if (t < start || t > end) continue;
      const usdc = -szi * priceAt(String(o.coin), t) * 0.0000125;
      out.push({ time: t, hash: '0x0000000000000000000000000000000000000000000000000000000000000000', delta: { type: 'funding', coin: o.coin, usdc: usdc.toFixed(6), szi: String(szi), fundingRate: '0.0000125', nSamples: null } });
    }
  }
  return out;
}

/** What Hyperliquid would answer about these accounts; a read not recorded throws, as a venue that does not answer. */
export async function recordedInfo(body: Readonly<Record<string, unknown>>): Promise<unknown> {
  const type = body.type;
  if (type === 'candleSnapshot') {
    const req = body.req as { coin: string; interval: string; startTime: number; endTime: number };
    return candlesOf(req.coin, req.interval, req.startTime, req.endTime);
  }
  const user = typeof body.user === 'string' ? body.user.toLowerCase() : '';
  const book = booksOf().get(user) ?? { fills: [], orders: [], portfolio: portfolioOf({ fills: [], orders: [], closes: [] }, 0, RECORDED_AT - DAY), synthetic: true };
  if (type === 'userFills') return [...book.fills].sort((a, b) => b.time - a.time).slice(0, 2_000);
  if (type === 'userFillsByTime') {
    const from = Number(body.startTime);
    const to = Number(body.endTime ?? Number.POSITIVE_INFINITY);
    return [...book.fills].filter((f) => f.time >= from && f.time <= to).sort((a, b) => a.time - b.time).slice(0, 2_000);
  }
  if (type === 'historicalOrders') {
    if (!book.orders) throw new Error('not recorded');
    return book.orders;
  }
  if (type === 'portfolio') {
    if (!book.portfolio) throw new Error('not recorded');
    return book.portfolio;
  }
  if (type === 'userFunding') {
    if (!book.synthetic) throw new Error('not recorded');
    return fundingOf(book.fills, Number(body.startTime), Number(body.endTime ?? Number.POSITIVE_INFINITY));
  }
  throw new Error(`not recorded: ${String(type)}`);
}
