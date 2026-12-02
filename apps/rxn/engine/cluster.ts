/**
 * Footprint clusters and the taker tape: a market's trades folded into price levels inside each candle — what buyers
 * took by lifting the ask and what sellers took by hitting the bid at every price — with each candle's delta, volume,
 * point of control and imbalances, the volume profile of a stretch of candles, the joins that make the prints of one
 * aggressor one trade on the tape, and the bounded buffer a page keeps the trades in.
 *
 * Sizes are coins, as the venue prints them; a view turns them into dollars at the level's price.
 *
 * A price is kept as a whole number of the market's own steps (`levelKey`) — the tick of `tick.ts`, the one rule the order
 * book keeps too — and a print lands on a row as the book's does (`tick.ts` `printRow`): a buy (it lifted the ask) on the
 * row at or over its price, a sale (it hit the bid) on the row at or under it. A coarser grouping (×2 … ×25) is the keys
 * divided again by the same rule — never a second pass over the trades — so the book's volume column and a cluster put
 * one print on one row at any grouping.
 *
 * Pure: no DOM, no socket, no clock. Relative imports only: `node --test` imports this module directly.
 */

import { tickFor } from "./tick.ts";

export type Side = "buy" | "sell";

/**
 * One print of the market: its id, its moment, its price and size, the taker's side, and the taker's order — the
 * venue's transaction hash, or any key the prints of one taker order share (null when unknown).
 */
export type ClusterTrade = Readonly<{ id: number; time: number; price: number; size: number; side: Side; order?: string | number | null }>;

/* ------------------------------------------------------------ frames -- */

/** The candle lengths of the footprint: seconds for a fast market, up to an hour. */
export const CLUSTER_FRAMES = ["15s", "30s", "1m", "5m", "15m", "1h"] as const;
export type ClusterFrame = (typeof CLUSTER_FRAMES)[number];

export const FRAME_MS: Readonly<Record<ClusterFrame, number>> = {
  "15s": 15_000,
  "30s": 30_000,
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
};

export function isClusterFrame(value: unknown): value is ClusterFrame {
  return typeof value === "string" && (CLUSTER_FRAMES as readonly string[]).includes(value);
}

/**
 * The venue's own candle for a frame, read for the stretch before the page heard any trade: its open, high, low, close
 * and volume — never the prices inside, which no public answer gives. Hyperliquid has no candle under a minute.
 */
export const HISTORY_INTERVAL: Readonly<Partial<Record<ClusterFrame, string>>> = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h" };

/** The start of the candle a moment falls in. */
export const frameStart = (time: number, frameMs: number): number => Math.floor(time / frameMs) * frameMs;

/* ------------------------------------------------------------ levels -- */

/** The groupings of the price: the market's own step times one of these. */
export const GROUP_MULTIPLES = [1, 2, 5, 10, 25] as const;
export type GroupMultiple = (typeof GROUP_MULTIPLES)[number];

export function isGroupMultiple(value: unknown): value is GroupMultiple {
  return typeof value === "number" && (GROUP_MULTIPLES as readonly number[]).includes(value);
}

/**
 * The market's own price step at a price — the tick of `tick.ts`: five significant figures, never finer than the decimals
 * the venue allows (`maxDecimals` — six less the size decimals on a perp, eight less on spot), and never coarser than a
 * whole unit — the venue takes any whole price. ETH at 3 012.4 steps by 0.1; BTC by 1, at 76 816 as at 121 510.
 */
export function baseStep(price: number, maxDecimals: number): number {
  if (!(price > 0) || !Number.isFinite(price)) return 1;
  return tickFor(price, Math.min(12, maxDecimals));
}

/** How many decimals a price on this step shows. */
export function stepDecimals(step: number): number {
  if (!(step > 0) || step >= 1) return 0;
  return Math.min(12, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
}

/**
 * The level a price falls on, in whole steps: a buy's on the step at or over it, a sale's at or under it (the book's rule,
 * `tick.ts` `printRow`); with no side, the step at or under it. A price on the grid is its own level either way.
 */
export function levelKey(price: number, step: number, side?: Side): number {
  const units = price / step;
  return side === "buy" ? Math.ceil(units - 1e-7) : Math.floor(units + 1e-7);
}

/** The lowest price of a level, written on the step's decimals. */
export function levelPrice(key: number, step: number): number {
  return Number((key * step).toFixed(stepDecimals(step)));
}

/** What buyers (lifting the ask) and sellers (hitting the bid) took at one level, in coins. */
export type Level = { buy: number; sell: number };

/**
 * Levels on a step `factor` times coarser, by the book's rule: a level's buyers go to the coarse row at or over it, its
 * sellers to the one at or under it — so a print stands on the same row here as in the book's volume column.
 */
export function regroup(levels: ReadonlyMap<number, Level>, factor: number): Map<number, Level> {
  const out = new Map<number, Level>();
  const f = Math.max(1, Math.floor(factor));
  const put = (k: number, buy: number, sell: number) => {
    const at = out.get(k);
    if (at) {
      at.buy += buy;
      at.sell += sell;
    } else out.set(k, { buy, sell });
  };
  for (const [key, level] of levels) {
    if (f === 1) {
      put(key, level.buy, level.sell);
      continue;
    }
    const up = Math.ceil(key / f);
    const down = Math.floor(key / f);
    if (up === down) put(up, level.buy, level.sell);
    else {
      if (level.buy > 0) put(up, level.buy, 0);
      if (level.sell > 0) put(down, 0, level.sell);
    }
  }
  return out;
}

/* ----------------------------------------------------------- candles -- */

export type FootprintCandle = {
  /** The frame's start. */
  readonly start: number;
  open: number;
  high: number;
  low: number;
  close: number;
  /** When the first and the last trade of the candle happened: a trade heard late still lands where it belongs. */
  openAt: number;
  closeAt: number;
  buy: number;
  sell: number;
  trades: number;
  /** Levels on the footprint's own step. */
  readonly levels: Map<number, Level>;
  /** Grows with every trade: a view's cache of the candle knows when it is stale. */
  version: number;
};

export const deltaOf = (c: Pick<FootprintCandle, "buy" | "sell">): number => c.buy - c.sell;
export const volumeOf = (c: Pick<FootprintCandle, "buy" | "sell">): number => c.buy + c.sell;

/** At most this many candles a footprint keeps by default: a day of minutes, two days of 15 s… whatever comes first, the oldest go. */
export const FOOTPRINT_CANDLES = 2_000;

/**
 * The footprint of one market on one frame: candles by start, each with its levels on one step. Trades may come in any
 * order — the socket's live ones, then the venue's last few, read later — and land in their own candle; past
 * `maxCandles` the oldest candle goes, and a trade older than every candle kept is not taken back.
 */
export class Footprint {
  readonly frameMs: number;
  readonly step: number;
  readonly maxCandles: number;
  private readonly list: FootprintCandle[] = [];
  private readonly byStart = new Map<number, FootprintCandle>();

  constructor(options: Readonly<{ frameMs: number; step: number; maxCandles?: number }>) {
    if (!(options.frameMs > 0) || !(options.step > 0)) throw new Error("frame and step must be positive");
    this.frameMs = options.frameMs;
    this.step = options.step;
    this.maxCandles = Math.max(1, Math.floor(options.maxCandles ?? FOOTPRINT_CANDLES));
  }

  get size(): number {
    return this.list.length;
  }

  /** Every candle, oldest first. */
  candles(): readonly FootprintCandle[] {
    return this.list;
  }

  last(): FootprintCandle | null {
    return this.list.at(-1) ?? null;
  }

  /** The candle that starts at `start`, if any trade fell in it. */
  at(start: number): FootprintCandle | null {
    return this.byStart.get(start) ?? null;
  }

  /** The candles starting at `from` or later and before `to`, oldest first. */
  between(from: number, to: number): FootprintCandle[] {
    let lo = 0;
    let hi = this.list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.list[mid]!.start < from) lo = mid + 1;
      else hi = mid;
    }
    const out: FootprintCandle[] = [];
    for (let i = lo; i < this.list.length && this.list[i]!.start < to; i += 1) out.push(this.list[i]!);
    return out;
  }

  /** Takes a trade into its candle; returns the candle, or null when the trade is older than every candle a full footprint keeps. */
  add(trade: ClusterTrade): FootprintCandle | null {
    if (!(trade.size > 0) || !(trade.price > 0)) return null;
    const start = frameStart(trade.time, this.frameMs);
    let candle = this.byStart.get(start);
    if (!candle) {
      if (this.list.length >= this.maxCandles && start < this.list[0]!.start) return null;
      candle = { start, open: trade.price, high: trade.price, low: trade.price, close: trade.price, openAt: trade.time, closeAt: trade.time, buy: 0, sell: 0, trades: 0, levels: new Map(), version: 0 };
      this.insert(candle);
    } else {
      if (trade.price > candle.high) candle.high = trade.price;
      if (trade.price < candle.low) candle.low = trade.price;
      if (trade.time < candle.openAt) {
        candle.openAt = trade.time;
        candle.open = trade.price;
      }
      /* A later print of the same moment is the newer one: the venue sends a moment's prints in their order. */
      if (trade.time >= candle.closeAt) {
        candle.closeAt = trade.time;
        candle.close = trade.price;
      }
    }
    const key = levelKey(trade.price, this.step, trade.side);
    let level = candle.levels.get(key);
    if (!level) {
      level = { buy: 0, sell: 0 };
      candle.levels.set(key, level);
    }
    if (trade.side === "buy") {
      level.buy += trade.size;
      candle.buy += trade.size;
    } else {
      level.sell += trade.size;
      candle.sell += trade.size;
    }
    candle.trades += 1;
    candle.version += 1;
    return candle;
  }

  clear(): void {
    this.list.length = 0;
    this.byStart.clear();
  }

  private insert(candle: FootprintCandle): void {
    const last = this.list.at(-1);
    if (!last || candle.start > last.start) this.list.push(candle);
    else {
      let lo = 0;
      let hi = this.list.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.list[mid]!.start < candle.start) lo = mid + 1;
        else hi = mid;
      }
      this.list.splice(lo, 0, candle);
    }
    this.byStart.set(candle.start, candle);
    while (this.list.length > this.maxCandles) {
      const gone = this.list.shift()!;
      this.byStart.delete(gone.start);
    }
  }
}

/* ------------------------------------------------------- what a candle says -- */

/** The level with the most volume — the point of control; of two equal, the lower price. Null without levels. */
export function pocOf(levels: ReadonlyMap<number, Level>): number | null {
  let best: number | null = null;
  let most = -1;
  for (const [key, level] of levels) {
    const v = level.buy + level.sell;
    if (v > most || (v === most && best !== null && key < best)) {
      best = key;
      most = v;
    }
  }
  return best;
}

export type Imbalance = Readonly<{ buy: boolean; sell: boolean }>;

/**
 * Diagonal imbalances, as footprint charts read them: buyers at a level against sellers one level lower (a buyer lifts
 * the ask, which stands a step above the bid a seller hits), sellers at a level against buyers one level higher. A side
 * is in imbalance where it took at least `ratio` times the other — and at least `minSize`; a level whose diagonal
 * neighbour inside the candle traded nothing counts as one. The candle's lowest level has no level under it to weigh
 * its buyers against, its highest none over it for its sellers. Only levels in imbalance are returned.
 */
export function imbalancesOf(levels: ReadonlyMap<number, Level>, ratio: number, minSize = 0): Map<number, Imbalance> {
  const out = new Map<number, Imbalance>();
  if (!levels.size) return out;
  const r = Math.max(1, ratio);
  let low = Infinity;
  let high = -Infinity;
  for (const key of levels.keys()) {
    if (key < low) low = key;
    if (key > high) high = key;
  }
  for (const [key, level] of levels) {
    const under = levels.get(key - 1);
    const over = levels.get(key + 1);
    const buy = key > low && level.buy > 0 && level.buy >= minSize && level.buy >= r * (under?.sell ?? 0);
    const sell = key < high && level.sell > 0 && level.sell >= minSize && level.sell >= r * (over?.buy ?? 0);
    if (buy || sell) out.set(key, { buy, sell });
  }
  return out;
}

export type Stack = Readonly<{ side: Side; from: number; to: number }>;

/** Runs of at least `minRun` levels in a row in imbalance on one side — stacked imbalances, lowest first. */
export function stacksOf(imbalances: ReadonlyMap<number, Imbalance>, minRun = 3): Stack[] {
  const out: Stack[] = [];
  const keys = [...imbalances.keys()].sort((a, b) => a - b);
  for (const side of ["buy", "sell"] as const) {
    let from: number | null = null;
    let prev: number | null = null;
    const close = () => {
      if (from !== null && prev !== null && prev - from + 1 >= minRun) out.push({ side, from, to: prev });
    };
    for (const key of keys) {
      if (!imbalances.get(key)![side]) continue;
      if (prev !== null && key === prev + 1) prev = key;
      else {
        close();
        from = key;
        prev = key;
      }
    }
    close();
  }
  return out.sort((a, b) => a.from - b.from || (a.side === "buy" ? -1 : 1));
}

/* ----------------------------------------------------------- profile -- */

/** The volume profile of candles: every level's buyers and sellers added, on the candles' step times `factor`. */
export function profileOf(candles: readonly Pick<FootprintCandle, "levels">[], factor = 1): Map<number, Level> {
  const out = new Map<number, Level>();
  const f = Math.max(1, Math.floor(factor));
  for (const candle of candles) {
    for (const [key, level] of candle.levels) {
      const k = f === 1 ? key : Math.floor(key / f);
      const at = out.get(k);
      if (at) {
        at.buy += level.buy;
        at.sell += level.sell;
      } else out.set(k, { buy: level.buy, sell: level.sell });
    }
  }
  return out;
}

export type ValueArea = Readonly<{ poc: number; low: number; high: number; volume: number; total: number }>;

/**
 * The value area: from the point of control, the next level above or below — whichever traded more, the upper of two
 * equal — is taken in, again and again, until `share` of the whole volume is inside. Levels that never traded count as
 * empty steps. Null for an empty profile.
 */
export function valueAreaOf(profile: ReadonlyMap<number, Level>, share = 0.7): ValueArea | null {
  const poc = pocOf(profile);
  if (poc === null) return null;
  let total = 0;
  let low = Infinity;
  let high = -Infinity;
  for (const [key, level] of profile) {
    total += level.buy + level.sell;
    if (key < low) low = key;
    if (key > high) high = key;
  }
  const volumeAt = (key: number) => {
    const level = profile.get(key);
    return level ? level.buy + level.sell : 0;
  };
  const target = total * Math.min(1, Math.max(0, share));
  let inside = volumeAt(poc);
  let lo = poc;
  let hi = poc;
  while (inside < target && (lo > low || hi < high)) {
    const up = hi < high ? volumeAt(hi + 1) : -1;
    const down = lo > low ? volumeAt(lo - 1) : -1;
    if (up >= down) {
      hi += 1;
      inside += up;
    } else {
      lo -= 1;
      inside += down;
    }
  }
  return { poc, low: lo, high: hi, volume: inside, total };
}

/* -------------------------------------------------------------- joins -- */

/**
 * How the tape joins prints: `none` — every print is a trade; `order` — the prints of one taker order (one transaction,
 * one side) are one trade, as the order swept the book; `burst` — besides, prints on the same side that follow each
 * other within `ms` are one, the way an aggressor firing order after order reads as one push.
 */
export const JOIN_BY = ["none", "order", "burst"] as const;
export type JoinBy = (typeof JOIN_BY)[number];
export const JOIN_MS = [50, 100, 250, 500, 1_000] as const;
export type JoinRule = Readonly<{ by: JoinBy; ms: number }>;
export const JOIN_DEFAULT: JoinRule = { by: "order", ms: 100 };

/** A trade of the tape: one print, or the prints joined into it. */
export type Taker = {
  /** The first print's id and moment. */
  readonly id: number;
  readonly time: number;
  readonly side: Side;
  /** The moment of the last print joined. */
  until: number;
  size: number;
  /** Dollars: every print's price times its size. */
  usd: number;
  /** The average price, the first and the last, the lowest and the highest. */
  price: number;
  readonly first: number;
  last: number;
  low: number;
  high: number;
  prints: number;
};

/* Open orders remembered to join a late print of theirs: far more than one moment's orders. */
const OPEN_ORDERS = 256;

/**
 * Joins prints as they come (oldest first) under one rule: each print either opens a trade or adds to one still open.
 * The same prints, in the same order, give the same trades as `joinTrades`.
 */
export class TakerJoin {
  readonly rule: JoinRule;
  private lastTaker: Taker | null = null;
  private readonly open = new Map<string, Taker>();

  constructor(rule: JoinRule = JOIN_DEFAULT) {
    this.rule = { by: rule.by, ms: Math.max(0, rule.ms) };
  }

  /** The trade the print went into, and whether it is a new one. */
  push(trade: ClusterTrade): Readonly<{ taker: Taker; fresh: boolean }> {
    const usd = trade.price * trade.size;
    const by = this.rule.by;
    let into: Taker | null = null;
    const key = by !== "none" && trade.order !== undefined && trade.order !== null ? `${trade.order}:${trade.side}` : null;
    if (key !== null) into = this.open.get(key) ?? null;
    if (!into && by === "burst" && this.lastTaker && this.lastTaker.side === trade.side && trade.time >= this.lastTaker.until && trade.time - this.lastTaker.until <= this.rule.ms) into = this.lastTaker;
    if (into) {
      into.size += trade.size;
      into.usd += usd;
      into.price = into.usd / into.size;
      into.prints += 1;
      if (trade.time >= into.until) {
        into.until = trade.time;
        into.last = trade.price;
      }
      if (trade.price < into.low) into.low = trade.price;
      if (trade.price > into.high) into.high = trade.price;
      if (key !== null && !this.open.has(key)) this.remember(key, into);
      if (by === "burst") this.lastTaker = into;
      return { taker: into, fresh: false };
    }
    const taker: Taker = { id: trade.id, time: trade.time, side: trade.side, until: trade.time, size: trade.size, usd, price: trade.price, first: trade.price, last: trade.price, low: trade.price, high: trade.price, prints: 1 };
    if (key !== null) this.remember(key, taker);
    this.lastTaker = taker;
    return { taker, fresh: true };
  }

  private remember(key: string, taker: Taker): void {
    this.open.set(key, taker);
    if (this.open.size > OPEN_ORDERS) this.open.delete(this.open.keys().next().value as string);
  }
}

/** The tape's trades of a list of prints, oldest first. */
export function joinTrades(trades: readonly ClusterTrade[], rule: JoinRule = JOIN_DEFAULT): Taker[] {
  const join = new TakerJoin(rule);
  const out: Taker[] = [];
  for (const trade of trades) {
    const { taker, fresh } = join.push(trade);
    if (fresh) out.push(taker);
  }
  return out;
}

/* ------------------------------------------------------------- buffer -- */

/** What one trade costs the buffer: its moment, price, size, id and order as 8-byte numbers, its side as one byte. */
export const RING_BYTES_PER_TRADE = 41;
/** The trades a market keeps by default: about 8 MB at most, hours of a busy market. */
export const RING_CAPACITY = 200_000;
/** The room a buffer starts with; it doubles as trades come, up to its capacity — a quiet market stays small. */
export const RING_START = 4_096;
/* Trade ids remembered to drop a repeat: well past what a reconnect or the venue's last trades repeat. */
const SEEN_LIMIT = 8_192;
/* Taker orders remembered to give a late print its order's number. */
const ORDER_LIMIT = 1_024;

/**
 * A market's trades in a bounded block of memory: at most `capacity`, the oldest overwritten. The block starts small
 * and doubles as trades come, never past `capacity`. Every trade taken gets the next sequence number, so a reader holds
 * a cursor and reads what came after it (`forEachSince`); a cursor older than the oldest trade kept reads from the
 * oldest. A trade heard twice is taken once, by its id. A taker order's hash is kept as a small number, the same for
 * each of its prints, so the buffer never holds the hash itself.
 */
export class TradeRing {
  readonly capacity: number;
  private room: number;
  private times: Float64Array;
  private prices: Float64Array;
  private sizes: Float64Array;
  private ids: Float64Array;
  private orders: Float64Array;
  private sides: Uint8Array;
  private head = 0;
  private count = 0;
  private seq = 0;
  private readonly seen = new Set<number>();
  private readonly seenOrder: number[] = [];
  private readonly orderNumbers = new Map<string, number>();
  private nextOrder = 1;
  /** The earliest and latest moments taken, whatever has been overwritten since. */
  firstTime: number | null = null;
  lastTime: number | null = null;

  constructor(capacity: number = RING_CAPACITY, start: number = RING_START) {
    this.capacity = Math.max(1, Math.floor(capacity));
    this.room = Math.max(1, Math.min(this.capacity, Math.floor(start)));
    this.times = new Float64Array(this.room);
    this.prices = new Float64Array(this.room);
    this.sizes = new Float64Array(this.room);
    this.ids = new Float64Array(this.room);
    this.orders = new Float64Array(this.room);
    this.sides = new Uint8Array(this.room);
  }

  /** The capacity that fits a budget of bytes. */
  static capacityFor(bytes: number): number {
    return Math.max(1, Math.floor(bytes / RING_BYTES_PER_TRADE));
  }

  /** The memory the buffer holds now; never more than `capacity` trades' worth. */
  get bytes(): number {
    return this.room * RING_BYTES_PER_TRADE;
  }

  get size(): number {
    return this.count;
  }

  /** The sequence number of the oldest trade kept, and the one the next trade gets. */
  get firstSeq(): number {
    return this.seq - this.count;
  }

  get nextSeq(): number {
    return this.seq;
  }

  /** Takes a trade; false for one already taken or one that is no trade. */
  push(trade: ClusterTrade): boolean {
    if (!(trade.size > 0) || !(trade.price > 0) || !Number.isFinite(trade.time)) return false;
    if (this.seen.has(trade.id)) return false;
    this.seen.add(trade.id);
    this.seenOrder.push(trade.id);
    if (this.seenOrder.length > SEEN_LIMIT) this.seen.delete(this.seenOrder.shift()!);
    if (this.count === this.room && this.room < this.capacity) this.grow();
    const at = (this.head + this.count) % this.room;
    this.times[at] = trade.time;
    this.prices[at] = trade.price;
    this.sizes[at] = trade.size;
    this.ids[at] = trade.id;
    this.orders[at] = this.orderNumber(trade);
    this.sides[at] = trade.side === "buy" ? 1 : 0;
    if (this.count < this.room) this.count += 1;
    else this.head = (this.head + 1) % this.room;
    this.seq += 1;
    if (this.firstTime === null || trade.time < this.firstTime) this.firstTime = trade.time;
    if (this.lastTime === null || trade.time > this.lastTime) this.lastTime = trade.time;
    return true;
  }

  /** The trade with this sequence number, or null when it has been overwritten or has not come. */
  at(seq: number): ClusterTrade | null {
    if (seq < this.firstSeq || seq >= this.seq) return null;
    return this.read((this.head + (seq - this.firstSeq)) % this.room);
  }

  /** Every trade from `seq` on (from the oldest kept, if `seq` is older), in the order taken; returns the next cursor. */
  forEachSince(seq: number, visit: (trade: ClusterTrade, seq: number) => void): number {
    const from = Math.max(seq, this.firstSeq);
    for (let s = from; s < this.seq; s += 1) visit(this.read((this.head + (s - this.firstSeq)) % this.room), s);
    return this.seq;
  }

  /* Doubles the block, never past the capacity, the oldest trade first in the new one. */
  private grow(): void {
    const room = Math.min(this.capacity, this.room * 2);
    const move = <A extends Float64Array | Uint8Array>(old: A, fresh: A): A => {
      for (let i = 0; i < this.count; i += 1) fresh[i] = old[(this.head + i) % this.room]!;
      return fresh;
    };
    this.times = move(this.times, new Float64Array(room));
    this.prices = move(this.prices, new Float64Array(room));
    this.sizes = move(this.sizes, new Float64Array(room));
    this.ids = move(this.ids, new Float64Array(room));
    this.orders = move(this.orders, new Float64Array(room));
    this.sides = move(this.sides, new Uint8Array(room));
    this.head = 0;
    this.room = room;
  }

  private read(i: number): ClusterTrade {
    const order = this.orders[i]!;
    return { id: this.ids[i]!, time: this.times[i]!, price: this.prices[i]!, size: this.sizes[i]!, side: this.sides[i] === 1 ? "buy" : "sell", order: order > 0 ? order : null };
  }

  private orderNumber(trade: ClusterTrade): number {
    if (trade.order === undefined || trade.order === null) return 0;
    const key = `${trade.order}:${trade.side}`;
    const known = this.orderNumbers.get(key);
    if (known !== undefined) return known;
    const n = this.nextOrder++;
    this.orderNumbers.set(key, n);
    if (this.orderNumbers.size > ORDER_LIMIT) this.orderNumbers.delete(this.orderNumbers.keys().next().value as string);
    return n;
  }
}

/* --------------------------------------------------------- auto grouping -- */

/**
 * The grouping that fits candles into a footprint's rows: the smallest multiple at which the typical candle (the median
 * of their ranges, in the market's steps) spans no more than `rows` levels. The largest multiple when none fits.
 */
export function autoGroup(ranges: readonly number[], rows = 24): GroupMultiple {
  const spans = ranges.filter((r) => r >= 0 && Number.isFinite(r)).sort((a, b) => a - b);
  if (!spans.length) return GROUP_MULTIPLES[0];
  const median = spans[Math.floor((spans.length - 1) / 2)]!;
  for (const multiple of GROUP_MULTIPLES) if (Math.floor(median / multiple) + 1 <= rows) return multiple;
  return GROUP_MULTIPLES[GROUP_MULTIPLES.length - 1]!;
}
