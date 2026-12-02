/**
 * A trade as a PnL card tells it, rebuilt from the person's own fills and nothing else: from the fill that opened a
 * position out of flat to the fill that brought it back to flat (or the position still open). Adds, partial closes and a
 * flip through zero are counted as the venue counts them — the average entry of what is held moves on an add and stays
 * on a reduce, and each reduce realises (price − that entry) × size. Over a whole trade that is exactly what was sold
 * less what was bought.
 *
 * A trade whose first fill is not among the fills read (an older fill than the venue's list, or a gap in the chain of
 * positions) is not rebuilt: a card is never drawn from half a trade. Pure; tested by `trades.test.mjs`.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** One fill, the same for a live account (Hyperliquid's `userFills`) and the practice journal. */
export type ShareFill = Readonly<{
  id: string;
  coin: string;
  /** ms. */
  time: number;
  side: 'buy' | 'sell';
  price: number;
  /** Coins, above zero. */
  size: number;
  /** Everything the fill cost in dollars: the venue's fee and RXN's together; below zero — a rebate. */
  fee: number;
  /** The position before the fill, signed (above zero — long); null when the record does not say. */
  start: number | null;
  /** What the venue credited for what this fill closed (it counts from its own rounded entry); absent, it is counted here. */
  closedPnl?: number | null;
  /** The leverage of the order behind a fill that opened or added, where the record keeps it (practice). */
  leverage?: number | null;
  liquidation?: boolean;
}>;

export type ShareTrade = Readonly<{
  /** The market and the fill that opened it. */
  id: string;
  coin: string;
  side: 'long' | 'short';
  /** Still held after the last fill read. */
  open: boolean;
  openedAt: number;
  /** The last fill's time: the close, for a closed trade. */
  lastAt: number;
  /** The fill that closed it (or the last one, while open). */
  lastFill: string;
  /** The average price of every fill that opened or added. */
  entry: number;
  /** The average price of every fill that reduced; null while nothing was reduced. */
  exit: number | null;
  /** Coins and dollars of everything opened. */
  openedSize: number;
  openedValue: number;
  /** The largest size held, and the most dollars held at their entry: what a percent on the margin is of. */
  peak: number;
  peakValue: number;
  /** What is still held, in coins (0 once closed), and its average entry as the venue counts it. */
  held: number;
  heldEntry: number | null;
  /** Price P/L of what was reduced, before fees. */
  realised: number;
  /** Every fee of the trade's fills; a flip's fee shared by size between the trade it closed and the one it opened. */
  fees: number;
  /** The lowest leverage its fills name, so one late fill never multiplies the whole trade; null where the record keeps none. */
  leverage: number | null;
  liquidated: boolean;
  fills: number;
}>;

/** Two sizes the same within float noise. */
export function sameSize(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}

const flat = (n: number, scale: number) => (Math.abs(n) <= 1e-9 * Math.max(1, Math.abs(scale)) ? 0 : n);
const signed = (f: ShareFill) => (f.side === 'buy' ? f.size : -f.size);

type Building = {
  id: string;
  coin: string;
  side: 'long' | 'short';
  openedAt: number;
  lastAt: number;
  lastFill: string;
  openedSize: number;
  openedValue: number;
  exitSize: number;
  exitValue: number;
  peak: number;
  peakValue: number;
  held: number;
  heldEntry: number;
  realised: number;
  fees: number;
  leverage: number | null;
  liquidated: boolean;
  fills: number;
};

function begin(f: ShareFill, side: 'long' | 'short'): Building {
  return { id: `${f.coin}:${f.id}`, coin: f.coin, side, openedAt: f.time, lastAt: f.time, lastFill: f.id, openedSize: 0, openedValue: 0, exitSize: 0, exitValue: 0, peak: 0, peakValue: 0, held: 0, heldEntry: 0, realised: 0, fees: 0, leverage: null, liquidated: false, fills: 0 };
}

function touch(t: Building, f: ShareFill, fee: number) {
  t.fees += fee;
  t.lastAt = f.time;
  t.lastFill = f.id;
  t.fills += 1;
  // The fill that ended it says how it ended: a part liquidated and the rest closed by hand is not a liquidated trade.
  t.liquidated = f.liquidation === true;
}

function add(t: Building, f: ShareFill, size: number, fee: number) {
  const held = t.held + size;
  t.heldEntry = (t.heldEntry * t.held + f.price * size) / held;
  t.held = held;
  t.openedSize += size;
  t.openedValue += f.price * size;
  t.peak = Math.max(t.peak, held);
  t.peakValue = Math.max(t.peakValue, held * t.heldEntry);
  if (typeof f.leverage === 'number' && f.leverage > 0) t.leverage = t.leverage === null ? f.leverage : Math.min(t.leverage, f.leverage);
  touch(t, f, fee);
}

function reduce(t: Building, f: ShareFill, size: number, fee: number) {
  const dir = t.side === 'long' ? 1 : -1;
  t.realised += f.closedPnl ?? (f.price - t.heldEntry) * size * dir;
  t.exitSize += size;
  t.exitValue += f.price * size;
  t.held = flat(t.held - size, t.peak);
  touch(t, f, fee);
}

function done(t: Building): ShareTrade {
  return {
    id: t.id,
    coin: t.coin,
    side: t.side,
    open: t.held > 0,
    openedAt: t.openedAt,
    lastAt: t.lastAt,
    lastFill: t.lastFill,
    entry: t.openedValue / t.openedSize,
    exit: t.exitSize > 0 ? t.exitValue / t.exitSize : null,
    openedSize: t.openedSize,
    openedValue: t.openedValue,
    peak: t.peak,
    peakValue: t.peakValue,
    held: t.held,
    heldEntry: t.held > 0 ? t.heldEntry : null,
    realised: t.realised,
    fees: t.fees,
    leverage: t.leverage,
    liquidated: t.liquidated,
    fills: t.fills,
  };
}

/**
 * One market's fills in the order they happened. Fills of one instant (the parts of one order) are put in the chain
 * their positions make: each next is the one that starts where the last ended.
 */
function chained(fills: readonly ShareFill[]): ShareFill[] {
  const sorted = [...fills].sort((a, b) => a.time - b.time);
  const out: ShareFill[] = [];
  let pos: number | null = null;
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j < sorted.length && sorted[j]!.time === sorted[i]!.time) j += 1;
    const bucket = sorted.slice(i, j);
    while (bucket.length) {
      let k = pos === null ? -1 : bucket.findIndex((f) => f.start !== null && sameSize(f.start, pos as number));
      // Where the chain is not known yet (the oldest instant read): its head is the fill no other of the instant leads
      // to — one that starts from flat first. The venue lists the newest first, so the list's order says nothing here.
      if (k < 0 && pos === null) {
        const leadsTo = (f: ShareFill) => bucket.some((g) => g !== f && g.start !== null && f.start !== null && sameSize(g.start + signed(g), f.start));
        k = bucket.findIndex((f) => f.start !== null && sameSize(f.start, 0) && !leadsTo(f));
        if (k < 0) k = bucket.findIndex((f) => f.start !== null && !leadsTo(f));
      }
      if (k < 0) k = 0;
      const [f] = bucket.splice(k, 1) as [ShareFill];
      out.push(f);
      const before: number | null = f.start ?? pos;
      pos = before === null ? null : before + signed(f);
    }
    i = j;
  }
  return out;
}

/** Every trade one market's fills hold whole — the newest first. */
function tradesOfCoin(fills: readonly ShareFill[]): ShareTrade[] {
  const out: ShareTrade[] = [];
  let pos: number | null = null;
  let cur: Building | null = null;
  for (const f of chained(fills)) {
    if (!(f.size > 0) || !(f.price > 0) || !Number.isFinite(f.fee)) {
      // A fill that cannot be counted breaks the chain: what was building is not whole any more.
      cur = null;
      pos = null;
      continue;
    }
    let before = f.start ?? pos;
    if (before === null) {
      cur = null;
      continue;
    }
    // A gap: the position this fill starts from is not where the last one left it — fills are missing between.
    if (pos !== null && !sameSize(before, pos)) cur = null;
    before = flat(before, f.size);
    const delta = signed(f);
    const after = flat(before + delta, Math.max(Math.abs(before), f.size));
    if (before === 0) {
      cur = begin(f, delta > 0 ? 'long' : 'short');
      add(cur, f, f.size, f.fee);
    } else if (Math.sign(delta) === Math.sign(before)) {
      if (cur) add(cur, f, f.size, f.fee);
    } else {
      const reduced = Math.min(f.size, Math.abs(before));
      const flipped = flat(f.size - reduced, f.size);
      const feeReduced = (f.fee * reduced) / f.size;
      if (cur) reduce(cur, f, reduced, feeReduced);
      if (after === 0 || flipped > 0) {
        if (cur) out.push(done(cur));
        cur = null;
      }
      if (flipped > 0) {
        cur = begin(f, delta > 0 ? 'long' : 'short');
        add(cur, f, flipped, f.fee - feeReduced);
      }
    }
    pos = after;
  }
  if (cur && cur.held > 0) out.push(done(cur));
  return out.reverse();
}

/** Every trade the fills hold whole, of every market — the newest (by its last fill) first. */
export function tradesOf(fills: readonly ShareFill[]): ShareTrade[] {
  const byCoin = new Map<string, ShareFill[]>();
  for (const f of fills) {
    const list = byCoin.get(f.coin);
    if (list) list.push(f);
    else byCoin.set(f.coin, [f]);
  }
  return [...byCoin.values()].flatMap(tradesOfCoin).sort((a, b) => b.lastAt - a.lastAt);
}

/** The closed trades by the fill that closed each: where the fills list puts its «Share». */
export function closedByFill(trades: readonly ShareTrade[]): ReadonlyMap<string, ShareTrade> {
  return new Map(trades.filter((t) => !t.open).map((t) => [t.lastFill, t]));
}

/** The open trade of a market, rebuilt from fills, when it holds what the venue says is held. */
export function openTradeOf(trades: readonly ShareTrade[], coin: string, size: number): ShareTrade | null {
  const side = size > 0 ? 'long' : 'short';
  return trades.find((t) => t.open && t.coin === coin && t.side === side && sameSize(t.held, Math.abs(size))) ?? null;
}

/* ------------------------------------------------------------ sources -- */

/** A live fill as the trading code reads it (`engine/info.ts` `PerpFill`): the venue's fee and RXN's apart. */
export type LiveFill = Readonly<{
  coin: string;
  time: number;
  price: number;
  size: number;
  side: 'buy' | 'sell';
  direction: string;
  fee: number;
  builderFee: number;
  startPosition: number | null;
  closedPnl?: number;
  /** This account was the one liquidated: the venue's `liquidation` on the fill (its `dir` still says «Close Long»). */
  liquidated?: boolean;
  orderId: number;
  tradeId: number;
}>;

/** A live fill's id, the same in the trades and in the fills list. */
export function liveFillId(f: Pick<LiveFill, 'orderId' | 'tradeId' | 'time'>): string {
  return `${f.orderId}:${f.tradeId}:${f.time}`;
}

/** The fills of `userFills` in which `user` was the account liquidated, by the fill's id. */
export function liquidatedIds(body: unknown, user: string): ReadonlySet<string> {
  const who = user.toLowerCase();
  const out = new Set<string>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    const f = raw as { oid?: unknown; tid?: unknown; time?: unknown; liquidation?: { liquidatedUser?: unknown } | null } | null;
    const liquidated = f?.liquidation?.liquidatedUser;
    if (typeof liquidated === 'string' && liquidated.toLowerCase() === who) out.add(liveFillId({ orderId: Number(f?.oid), tradeId: Number(f?.tid), time: Number(f?.time) }));
  }
  return out;
}

export function fromLiveFills(fills: readonly LiveFill[]): ShareFill[] {
  return fills.map((f) => ({
    id: liveFillId(f),
    coin: f.coin,
    time: f.time,
    side: f.side,
    price: f.price,
    size: f.size,
    fee: f.fee + f.builderFee,
    start: f.startPosition,
    closedPnl: f.closedPnl ?? null,
    liquidation: f.liquidated === true || /liquidat/i.test(f.direction),
  }));
}

/** A line of the practice journal (`lib/practice/ledger.ts` `LedgerEntry`). */
export type PracticeLine = Readonly<{
  id: string;
  coin: string;
  t: number;
  what: string;
  side: 'buy' | 'sell' | null;
  price: string | null;
  size: string | null;
  fee: string;
  /** What the journal counted for what this line closed: a loss stops at what stood behind the position. */
  realised?: string;
  after: string;
  leverage: number | null;
}>;

/** The journal's fills: its funding and refusals are not fills. The position before each is the one after, less it. */
export function fromPracticeLines(lines: readonly PracticeLine[]): ShareFill[] {
  const out: ShareFill[] = [];
  for (const e of lines) {
    if (e.what === 'funding' || e.what === 'rejected' || !e.side || e.price === null || e.size === null) continue;
    const size = Number(e.size);
    const after = Number(e.after);
    const delta = e.side === 'buy' ? size : -size;
    out.push({
      id: e.id,
      coin: e.coin,
      time: e.t,
      side: e.side,
      price: Number(e.price),
      size,
      fee: Number(e.fee),
      start: Number.isFinite(after) && Number.isFinite(size) ? flat(after - delta, size) : null,
      closedPnl: e.realised !== undefined && Number.isFinite(Number(e.realised)) ? Number(e.realised) : null,
      leverage: e.leverage,
      liquidation: e.what === 'liquidation',
    });
  }
  return out;
}
