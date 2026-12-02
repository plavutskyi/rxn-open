/**
 * A trade's replay: one account's trade on one market — from the fill that opened it out of flat to the fill
 * that brought it back to flat — told by Hyperliquid's own answers and nothing else:
 *
 * - **the fills** (`userFillsByTime`): every open, add, partial close and the close, each at its price, with its fee —
 *   Hyperliquid's `fee` holds the builder's part too, so it is the whole cost; a rebate is a fee below zero. A fill that
 *   flips the position through zero closes this trade with the part that reached zero and opens the next with the rest,
 *   its fee shared by size. Fills of one market in one millisecond (a market order taking several makers) go in the chain
 *   of their `startPosition` from where the position stood before that millisecond, never by `tid` — a hash, not a count:
 *   one walk through every fill, found in one pass however often they come back to the same position, the way at a fork
 *   the answer's — the order they ran (`replayOrder`);
 * - **the funding** (`userFunding`): every hourly payment on the market between the open and the close — paid below
 *   zero, received above;
 * - **the stop and the take-profit** (`historicalOrders`): each protective trigger order on the market against the
 *   position, from when it was placed to when it filled, was cancelled or the trade ended; the close was the stop's when
 *   the closing fill is that order's (`oid`), the venue's liquidation when the fill says so. The venue keeps an account's
 *   last 2 000 orders only: a trade older than them has its stop and take-profit unknown, and the replay says so
 *   (`ordersReach`, `levelsKnown`) rather than call its close a plain one;
 * - **the market around it** (`candleSnapshot`): candles of the finest interval the venue still keeps for those days that
 *   shows the whole trade with room on both sides in at most `REPLAY_MOST` candles (`replaySpan`).
 *
 * The money is counted as the venue counts it: the average entry of what is held moves on an add and stays on a reduce,
 * each reduce realises (price − that entry) × size; net = that − fees + funding. A percent is of the most the position
 * held at its entry (`peakValue`): the trade's own size, never a leverage the fills do not say.
 *
 * The replay plays candle by candle: each candle's frame is the net so far at its close — what was realised, the fees
 * and funding paid by then, and what was still held at that close (`frames`). The page only shows frames; it counts
 * nothing.
 *
 * **What a replay keeps** (`replayOf` → `ReplayView`): the market, the side, the candles, the marks of the fills on their
 * candles (their size as a part of the most held, never in coins), the levels, the averages, the result in percent — the
 * dollars only when the person shows them, the address and the fills' transactions only when the person shows the
 * address. Times are kept to the minute, and nothing finer than a candle marks a fill.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type ReplayNetwork = 'mainnet' | 'testnet';
export type ReplaySide = 'long' | 'short';
/** How the trade ended: the protective stop, the take-profit, the venue's liquidation, or any other close. */
export type ReplayEnd = 'close' | 'stop' | 'take-profit' | 'liquidation';

/** Hyperliquid's explorer on each network: a fill's transaction. */
export const REPLAY_EXPLORER: Readonly<Record<ReplayNetwork, string>> = { mainnet: 'https://app.hyperliquid.xyz/explorer/tx/', testnet: 'https://app.hyperliquid-testnet.xyz/explorer/tx/' };

const MINUTE = 60_000;
/** The candle intervals the venue serves, finest first. */
export const REPLAY_INTERVALS: readonly (readonly [string, number])[] = [
  ['1m', MINUTE],
  ['3m', 3 * MINUTE],
  ['5m', 5 * MINUTE],
  ['15m', 15 * MINUTE],
  ['30m', 30 * MINUTE],
  ['1h', 60 * MINUTE],
  ['2h', 120 * MINUTE],
  ['4h', 240 * MINUTE],
  ['8h', 480 * MINUTE],
  ['12h', 720 * MINUTE],
  ['1d', 1_440 * MINUTE],
];
/** At most this many candles: a replay of a few seconds a candle, and a light record. */
export const REPLAY_MOST = 160;
/** How far back the venue keeps an interval, in candles of it: a read further back answers nothing. */
export const REPLAY_KEPT = 5_000;
/** The longest trade a replay tells: past it, a day's candle is too coarse to show anything. */
export const REPLAY_LONGEST_MS = 120 * 1_440 * MINUTE;
/** At most this many marks and levels on the chart: a trade of hundreds of fills is drawn by its candles. */
export const REPLAY_MARKS = 48;
export const REPLAY_LEVELS = 24;

/* -------------------------------------------------------------- fills -- */

/** One fill as the replay reads it. */
export type ReplayFill = Readonly<{
  coin: string;
  time: number;
  side: 'B' | 'A';
  px: number;
  /** Coins, above zero. */
  sz: number;
  /** The position before the fill, signed; null when the answer does not say. */
  start: number | null;
  /** The whole cost in dollars — the venue's and the builder's; below zero, a rebate. */
  fee: number;
  oid: number | null;
  tid: number | null;
  hash: string | null;
  /** The venue liquidated this account with this fill. */
  liquidation: boolean;
}>;

const num = (value: unknown): number => (typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN);
const intOf = (value: unknown): number | null => {
  const n = num(value);
  return Number.isSafeInteger(n) ? n : null;
};

/**
 * A market's name as a replay takes it — a perp of Hyperliquid's own dex («BTC», «kPEPE») or of a HIP-3 dex
 * («xyz:TSLA») — the one filter of the portfolio's button, the server's ask and the kept record alike: a market the server
 * would refuse is never offered. A spot fill (`@107`, `PURR/USDC`) is none.
 */
export const REPLAY_COIN = /^(?:[a-z][a-z0-9]{0,9}:)?[A-Za-z0-9]{1,16}$/;

const tiny = (n: number, of: number) => Math.abs(n) <= 1e-9 * Math.max(1, Math.abs(of));

/** Where a fill leaves the position: its start and its size, signed by its side. */
const afterOf = (f: Pick<ReplayFill, 'start' | 'side' | 'sz'>): number | null => (f.start === null ? null : f.start + (f.side === 'B' ? f.sz : -f.sz));

/**
 * The positions one moment's fills move between: each fill an edge from the position it starts at (`from`) to the one it
 * leaves (`to`), each position a vertex. A position is a sum of decimals, never exact, so values within the tolerance a
 * fill's start is held to (`tiny` of the larger of the value and the moment's largest fill) are one vertex; `lo` and `hi`
 * are each vertex's least and greatest value, in order. The edges out of a vertex are kept in the answer's order.
 */
type Moves = Readonly<{
  from: readonly number[];
  to: readonly number[];
  out: readonly (readonly number[])[];
  into: readonly number[];
  lo: readonly number[];
  hi: readonly number[];
  scale: number;
}>;

function movesOf(group: readonly ReplayFill[]): Moves {
  const scale = group.reduce((most, f) => Math.max(most, f.sz), 0);
  const ends = group.flatMap((f, i) => [{ x: f.start!, i, to: false }, { x: afterOf(f)!, i, to: true }]).sort((a, b) => a.x - b.x);
  const from = new Array<number>(group.length).fill(0);
  const to = new Array<number>(group.length).fill(0);
  const lo: number[] = [];
  const hi: number[] = [];
  for (const end of ends) {
    const last = hi.length - 1;
    if (last < 0 || !tiny(end.x - hi[last]!, Math.max(Math.abs(hi[last]!), scale))) {
      lo.push(end.x);
      hi.push(end.x);
    } else hi[last] = end.x;
    (end.to ? to : from)[end.i] = hi.length - 1;
  }
  const out = lo.map((): number[] => []);
  const into = lo.map(() => 0);
  group.forEach((_, i) => {
    out[from[i]!]!.push(i);
    into[to[i]!]! += 1;
  });
  return { from, to, out, into, lo, hi, scale };
}

/** The vertex a position is, or −1 when it is none of the moment's. */
function vertexAt(m: Moves, x: number | null): number {
  if (x === null) return -1;
  const near = (y: number) => tiny(x - y, Math.max(Math.abs(y), m.scale));
  // The last vertex whose least value is at or below the position, and the one after it.
  let a = 0;
  let b = m.lo.length - 1;
  while (a < b) {
    const mid = (a + b + 1) >> 1;
    if (m.lo[mid]! <= x) a = mid;
    else b = mid - 1;
  }
  for (const v of [a, a + 1]) if (v < m.lo.length && ((x >= m.lo[v]! && x <= m.hi[v]!) || near(m.lo[v]!) || near(m.hi[v]!))) return v;
  return -1;
}

/**
 * Where a chain through every edge may start, by the edges in and out of each vertex: the one vertex that has an edge out
 * more than in, when there is one (the chain must end at the one that has an edge in more); any vertex with an edge out,
 * when every vertex has as many in as out (the chain comes back to where it began); none, when the edges do not balance
 * so — then no chain runs through them all.
 */
function startsOf(m: Moves): number[] {
  let start = -1;
  let end = -1;
  for (let v = 0; v < m.lo.length; v += 1) {
    const d = m.out[v]!.length - m.into[v]!;
    if (d === 0) continue;
    if (d === 1 && start < 0) start = v;
    else if (d === -1 && end < 0) end = v;
    else return [];
  }
  if (start >= 0) return [start];
  return m.lo.map((_, v) => v).filter((v) => m.out[v]!.length > 0);
}

/**
 * The chain from `start` through every edge it reaches, each once (Hierholzer's): from the vertex the walk stands at, its
 * first edge not yet taken, in the answer's order; at a vertex with none left, the walk steps back, and the edges it steps
 * back over are the chain's end, last first. Each edge is taken once and stepped back over once: as many steps as edges,
 * twice. Fills the answer gives in the order they ran come out in that order. Fewer edges than the moment's: some are out
 * of reach.
 */
function eulerFrom(m: Moves, start: number): number[] {
  const taken = m.out.map(() => 0);
  const at = [start];
  const by: number[] = [];
  const back: number[] = [];
  while (at.length > 0) {
    const v = at[at.length - 1]!;
    const out = m.out[v]!;
    if (taken[v]! < out.length) {
      const e = out[taken[v]!++]!;
      by.push(e);
      at.push(m.to[e]!);
    } else {
      at.pop();
      const e = by.pop();
      if (e !== undefined) back.push(e);
    }
  }
  return back.reverse();
}

/**
 * The fills of one market at one moment in the order they moved the position. One market order that takes several
 * makers fills them all in one millisecond, and Hyperliquid's `tid` is a hash, not a count — so the order is the chain of
 * `startPosition`: each fill starts where the one before it left the position, and the chain holds every fill of the
 * moment once — a walk through every edge of the moment's positions (`movesOf`), found in one pass (`eulerFrom`), however
 * often the fills come back to the same position.
 *
 * Where it starts: where the position stood before the moment (`before`, what the market's last fill left it at) — fills
 * of one moment that add up to nothing (a buy 5 → 6 and a sell 6 → 5) each lead to the other, and only that says which
 * came first. When the edges leave one start only (`startsOf`), there. When the moment comes back to where it began and
 * `before` is not known (the first moment read) or is none of its positions, where the market's next moment begins
 * (`next`): the chain ends where it began, and the next fills start there. Else the start of its first fill in the
 * answer's order.
 *
 * Which way at a fork — a buy 5 → 5.5 → 6 and a sell 6 → 5.5 → 5 in one millisecond have two fills that start at 5.5 —
 * the fill that comes first in the answer: Hyperliquid writes one moment's fills in the order they ran, and the price PnL
 * of a chain that forks hangs on which way it went. Fills that come in another order still make a whole chain.
 *
 * A moment no chain runs through whole is followed a step at a time (`stepByStep`). A moment whose chain cannot be
 * followed at all (a fill that does not say its start) keeps the answer's order.
 */
function chainOf(group: readonly ReplayFill[], before: number | null = null, next: readonly ReplayFill[] | null = null): ReplayFill[] {
  if (group.length < 2 || group.some((f) => f.start === null)) return [...group];
  const m = movesOf(group);
  const starts = new Set(startsOf(m));
  if (starts.size > 0) {
    const known = vertexAt(m, before);
    const start = starts.has(known) ? known : [starts.size > 1 ? endOf(m, starts, next) : -1, ...m.from].find((v) => starts.has(v));
    const path = start === undefined ? [] : eulerFrom(m, start);
    if (path.length === group.length) return path.map((i) => group[i]!);
  }
  return stepByStep(group, m, vertexAt(m, before));
}

/**
 * The vertex of `starts` where the market's next moment begins, when it says so: where its own chain must start
 * (`startsOf`) is one vertex of this moment's; else −1.
 */
function endOf(m: Moves, starts: ReadonlySet<number>, next: readonly ReplayFill[] | null): number {
  if (!next || next.length === 0 || next.some((f) => f.start === null)) return -1;
  const n = movesOf(next);
  const met = new Set(startsOf(n).map((v) => vertexAt(m, n.lo[v]!)).filter((v) => starts.has(v)));
  return met.size === 1 ? [...met][0]! : -1;
}

/**
 * A moment no chain runs through whole, as far as one goes: the first fill one that starts where the position stood, else
 * one that starts where no fill of the moment leads, else the answer's first; each next fill the first in the answer that
 * starts where the last left the position, else the first left.
 */
function stepByStep(group: readonly ReplayFill[], m: Moves, before: number): ReplayFill[] {
  const rank = (i: number) => (m.from[i] === before ? 0 : m.into[m.from[i]!] === 0 ? 1 : 2);
  let e = 0;
  for (let i = 1; i < group.length; i += 1) if (rank(i) < rank(e)) e = i;
  const used = new Array<boolean>(group.length).fill(false);
  const taken = m.out.map(() => 0);
  const out: ReplayFill[] = [];
  let any = 0;
  for (;;) {
    used[e] = true;
    out.push(group[e]!);
    if (out.length === group.length) return out;
    const v = m.to[e]!;
    const ways = m.out[v]!;
    while (taken[v]! < ways.length && used[ways[taken[v]!]!]) taken[v]! += 1;
    if (taken[v]! < ways.length) e = ways[taken[v]!]!;
    else {
      while (used[any]) any += 1;
      e = any;
    }
  }
}

/**
 * Fills oldest first; those of one market at one moment as their chain of positions runs (`chainOf`), from where that
 * market's fills before the moment left the position — and, when that is not known, toward where its next moment begins.
 */
export function replayOrder(fills: readonly ReplayFill[]): ReplayFill[] {
  const byTime = [...fills].sort((a, b) => a.time - b.time);
  const moments: ReplayFill[][] = [];
  for (let i = 0; i < byTime.length; ) {
    let j = i;
    while (j < byTime.length && byTime[j]!.time === byTime[i]!.time) j += 1;
    const moment = byTime.slice(i, j);
    for (const coin of new Set(moment.map((f) => f.coin))) moments.push(moment.filter((f) => f.coin === coin));
    i = j;
  }
  const nexts = new Array<ReplayFill[] | null>(moments.length).fill(null);
  const later = new Map<string, ReplayFill[]>();
  for (let k = moments.length - 1; k >= 0; k -= 1) {
    const coin = moments[k]![0]!.coin;
    nexts[k] = later.get(coin) ?? null;
    later.set(coin, moments[k]!);
  }
  const out: ReplayFill[] = [];
  const left = new Map<string, number | null>();
  moments.forEach((group, k) => {
    const coin = group[0]!.coin;
    const chain = chainOf(group, left.get(coin) ?? null, nexts[k] ?? null);
    out.push(...chain);
    left.set(coin, afterOf(chain[chain.length - 1]!));
  });
  return out;
}

/** The perp fills of `userFills` / `userFillsByTime`, oldest first (`replayOrder`); anything that is not one is left out. */
export function parseReplayFills(body: unknown, user: string | null = null): ReplayFill[] {
  if (!Array.isArray(body)) return [];
  const out: ReplayFill[] = [];
  for (const raw of body) {
    if (!raw || typeof raw !== 'object') continue;
    const f = raw as Record<string, unknown>;
    const px = num(f.px);
    const sz = num(f.sz);
    const time = num(f.time);
    const fee = f.fee === undefined || f.fee === null ? 0 : num(f.fee);
    // A spot fill (`@107`, `PURR/USDC`), a name the server would refuse, or one paid in another token is no replay's.
    if (typeof f.coin !== 'string' || !REPLAY_COIN.test(f.coin) || (typeof f.feeToken === 'string' && f.feeToken !== 'USDC')) continue;
    if (!(px > 0) || !(sz > 0) || !Number.isFinite(time) || !Number.isFinite(fee) || (f.side !== 'B' && f.side !== 'A')) continue;
    const start = f.startPosition === undefined || f.startPosition === null ? Number.NaN : num(f.startPosition);
    const liq = f.liquidation && typeof f.liquidation === 'object' ? String((f.liquidation as { liquidatedUser?: unknown }).liquidatedUser ?? '').toLowerCase() : '';
    out.push({
      coin: f.coin,
      time,
      side: f.side,
      px,
      sz,
      start: Number.isFinite(start) ? start : null,
      fee,
      oid: intOf(f.oid),
      tid: intOf(f.tid),
      hash: typeof f.hash === 'string' && /^0x[0-9a-f]{64}$/i.test(f.hash) && !/^0x0+$/.test(f.hash) ? f.hash.toLowerCase() : null,
      liquidation: liq !== '' && (user === null || liq === user.toLowerCase()),
    });
  }
  return replayOrder(out);
}

/* ------------------------------------------------------------- trades -- */

export type ReplayPieceKind = 'open' | 'add' | 'reduce' | 'close';

/** A fill's part in one trade: the coins it moved there and its fee in that share. */
export type ReplayPiece = Readonly<{ fill: ReplayFill; qty: number; kind: ReplayPieceKind; fee: number }>;

export type ReplayTrade = Readonly<{
  coin: string;
  side: ReplaySide;
  openedAt: number;
  /** The closing fill's time; null while the position is still held. */
  closedAt: number | null;
  pieces: readonly ReplayPiece[];
  /** The average price of everything opened or added; of everything reduced (null while nothing was). */
  entry: number;
  exit: number | null;
  /** The most held, in coins and in dollars at its entry. */
  peak: number;
  peakValue: number;
  /** Price PnL of what was reduced, before fees. */
  pnl: number;
  fees: number;
  /** The fill that closed it; null while open. */
  closing: ReplayFill | null;
}>;

type Building = {
  coin: string;
  side: ReplaySide;
  openedAt: number;
  pieces: ReplayPiece[];
  held: number;
  heldEntry: number;
  openedQty: number;
  openedValue: number;
  exitQty: number;
  exitValue: number;
  peak: number;
  peakValue: number;
  pnl: number;
  fees: number;
};

function begin(f: ReplayFill, side: ReplaySide): Building {
  return { coin: f.coin, side, openedAt: f.time, pieces: [], held: 0, heldEntry: 0, openedQty: 0, openedValue: 0, exitQty: 0, exitValue: 0, peak: 0, peakValue: 0, pnl: 0, fees: 0 };
}

function grow(t: Building, f: ReplayFill, qty: number, fee: number) {
  const held = t.held + qty;
  t.heldEntry = (t.heldEntry * t.held + f.px * qty) / held;
  t.held = held;
  t.openedQty += qty;
  t.openedValue += f.px * qty;
  t.peak = Math.max(t.peak, held);
  t.peakValue = Math.max(t.peakValue, held * t.heldEntry);
  t.fees += fee;
  t.pieces.push({ fill: f, qty, kind: t.pieces.length === 0 ? 'open' : 'add', fee });
}

function shrink(t: Building, f: ReplayFill, qty: number, fee: number): boolean {
  const dir = t.side === 'long' ? 1 : -1;
  t.pnl += (f.px - t.heldEntry) * qty * dir;
  t.held -= qty;
  t.exitQty += qty;
  t.exitValue += f.px * qty;
  t.fees += fee;
  const closed = tiny(t.held, t.peak);
  if (closed) t.held = 0;
  t.pieces.push({ fill: f, qty, kind: closed ? 'close' : 'reduce', fee });
  return closed;
}

function done(t: Building, closing: ReplayFill | null): ReplayTrade {
  return {
    coin: t.coin,
    side: t.side,
    openedAt: t.openedAt,
    closedAt: closing ? closing.time : null,
    pieces: t.pieces,
    entry: t.openedValue / t.openedQty,
    exit: t.exitQty > 0 ? t.exitValue / t.exitQty : null,
    peak: t.peak,
    peakValue: t.peakValue,
    pnl: t.pnl,
    fees: t.fees,
    closing,
  };
}

/**
 * Every trade of one market's fills (in any order: they are put in `replayOrder` here — pages of an answer read one
 * after another come back merged), each from a fill that opened out of flat — or the part of a flip beyond zero — to the
 * fill that brought it back. A trade whose first fill is not among them is not one: the fills before it are only
 * followed, never counted. A gap in the chain (a fill whose position before is not what the last one left) drops the
 * trade being built; one still held at the end comes last, open.
 */
export function replayTradesOf(fills: readonly ReplayFill[], coin: string): ReplayTrade[] {
  const out: ReplayTrade[] = [];
  let pos: number | null = null;
  let t: Building | null = null;
  for (const f of replayOrder(fills.filter((x) => x.coin === coin))) {
    const d = f.side === 'B' ? f.sz : -f.sz;
    const before: number | null = f.start ?? pos;
    if (before === null) continue;
    if (pos !== null && !tiny(before - pos, Math.max(Math.abs(pos), f.sz))) t = null;
    const after: number = before + d;
    const flat = tiny(before, f.sz);
    if (t === null) {
      if (flat) {
        t = begin(f, d > 0 ? 'long' : 'short');
        grow(t, f, f.sz, f.fee);
      } else if (Math.sign(after) !== Math.sign(before) && !tiny(after, f.sz)) {
        // A flip of a position opened before the fills read: its part beyond zero opens a trade of its own.
        const rest = Math.abs(after);
        t = begin(f, after > 0 ? 'long' : 'short');
        grow(t, f, rest, (f.fee * rest) / f.sz);
      }
      pos = tiny(after, f.sz) ? 0 : after;
      continue;
    }
    if ((d > 0) === (t.side === 'long')) {
      grow(t, f, f.sz, f.fee);
    } else {
      const qty = Math.min(f.sz, t.held);
      const rest = tiny(f.sz - qty, f.sz) ? 0 : f.sz - qty;
      if (shrink(t, f, qty, (f.fee * qty) / f.sz)) {
        out.push(done(t, f));
        t = null;
        if (rest > 0) {
          t = begin(f, d > 0 ? 'long' : 'short');
          grow(t, f, rest, (f.fee * rest) / f.sz);
        }
      }
    }
    pos = tiny(after, f.sz) ? 0 : after;
  }
  if (t) out.push(done(t, null));
  return out;
}

/** The closed trade on `coin` that opened at `openedAt` and closed at `closedAt` exactly; null when the fills hold none. */
export function replayTradeAt(fills: readonly ReplayFill[], coin: string, openedAt: number, closedAt: number): ReplayTrade | null {
  return replayTradesOf(fills, coin).find((t) => t.openedAt === openedAt && t.closedAt === closedAt) ?? null;
}

/** A closed trade a replay can be made of: the market, the side, when it opened and closed, and its closing fill's id. */
export type ReplayTarget = Readonly<{ coin: string; side: ReplaySide; openedAt: number; closedAt: number; key: string }>;

/**
 * The closing fill's id as `lib/portfolio/view.ts` names a fill row (`<oid>:<tid>:<time>`), so a row knows it closed a
 * trade that can be replayed.
 */
export const fillKeyOf = (f: Pick<ReplayFill, 'oid' | 'tid' | 'time'>): string => `${f.oid ?? 0}:${f.tid ?? 0}:${f.time}`;

/** Every closed trade in a list of fills (any order) whose opening fill is among them, keyed by its closing fill. */
export function replayTargets(body: unknown, user: string | null = null): Map<string, ReplayTarget> {
  const fills = parseReplayFills(body, user);
  const out = new Map<string, ReplayTarget>();
  for (const coin of new Set(fills.map((f) => f.coin))) {
    for (const t of replayTradesOf(fills, coin)) {
      if (!t.closing || t.closedAt === null || t.closedAt - t.openedAt > REPLAY_LONGEST_MS) continue;
      const key = fillKeyOf(t.closing);
      out.set(key, { coin, side: t.side, openedAt: t.openedAt, closedAt: t.closedAt, key });
    }
  }
  return out;
}

/* ------------------------------------------------------------ funding -- */

export type ReplayFunding = Readonly<{ time: number; coin: string; usdc: number; szi: number }>;

/** `userFunding`'s payments, oldest first: above zero received, below zero paid. */
export function parseReplayFunding(body: unknown): ReplayFunding[] {
  if (!Array.isArray(body)) return [];
  const out: ReplayFunding[] = [];
  for (const raw of body) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const delta = r.delta && typeof r.delta === 'object' ? (r.delta as Record<string, unknown>) : null;
    const time = num(r.time);
    if (!delta || delta.type !== 'funding' || typeof delta.coin !== 'string' || !Number.isFinite(time)) continue;
    const usdc = num(delta.usdc);
    const szi = num(delta.szi);
    if (!Number.isFinite(usdc)) continue;
    out.push({ time, coin: delta.coin, usdc, szi: Number.isFinite(szi) ? szi : 0 });
  }
  return out.sort((a, b) => a.time - b.time);
}

/** The payments of the trade: its market, after the open and up to the close, on a position of its side. */
export function fundingOfTrade(rows: readonly ReplayFunding[], trade: Pick<ReplayTrade, 'coin' | 'side' | 'openedAt' | 'closedAt'>): ReplayFunding[] {
  const end = trade.closedAt ?? Number.POSITIVE_INFINITY;
  return rows.filter((r) => r.coin === trade.coin && r.time > trade.openedAt && r.time <= end && (r.szi === 0 || (r.szi > 0) === (trade.side === 'long')));
}

/* ------------------------------------------------------------- levels -- */

export type ReplayLevelKind = 'stop' | 'take-profit';
export type ReplayLevel = Readonly<{ kind: ReplayLevelKind; px: number; from: number; to: number; oid: number }>;

/**
 * How each order of a `historicalOrders` answer ended: its last word that is not `open`, by its id. Hyperliquid tells an
 * order more than once — an `open` row at the moment it was placed, then a row with how it ended (`canceled`,
 * `reduceOnlyCanceled`, `triggered`, `filled`…; a triggered stop also comes back as the market order it became). An order
 * here has ended, whatever its `open` row says; one that is not here still stands.
 */
export function orderEndsOf(body: unknown): Map<number, Readonly<{ at: number; status: string }>> {
  const out = new Map<number, { at: number; status: string }>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const o = r?.order && typeof r.order === 'object' ? (r.order as Record<string, unknown>) : null;
    const oid = intOf(o?.oid);
    const status = typeof r?.status === 'string' ? r.status : '';
    const at = num(r?.statusTimestamp);
    if (oid === null || status === '' || status === 'open' || !Number.isFinite(at)) continue;
    const was = out.get(oid);
    if (!was || at >= was.at) out.set(oid, { at, status });
  }
  return out;
}

/**
 * The stop and the take-profit that stood over the trade, from `historicalOrders`: each trigger order on its market
 * against the position — a sell over a long, a buy over a short — from when it was placed (or the open) to when it
 * filled, was cancelled, or the trade closed. The same order told twice (placed, then triggered, then filled) is one
 * level, to its last word (`orderEndsOf`): its `open` row stands to the close only while no row says how it ended.
 */
export function levelsOfTrade(body: unknown, trade: Pick<ReplayTrade, 'coin' | 'side' | 'openedAt' | 'closedAt'>): ReplayLevel[] {
  if (!Array.isArray(body) || trade.closedAt === null) return [];
  const closedAt = trade.closedAt;
  const against = trade.side === 'long' ? 'A' : 'B';
  const ends = orderEndsOf(body);
  const byOid = new Map<number, { kind: ReplayLevelKind; px: number; from: number; to: number; live: boolean }>();
  for (const raw of body) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const o = r.order && typeof r.order === 'object' ? (r.order as Record<string, unknown>) : null;
    if (!o || o.coin !== trade.coin || o.side !== against || o.isTrigger !== true) continue;
    const type = typeof o.orderType === 'string' ? o.orderType : '';
    const kind: ReplayLevelKind | null = /^stop/i.test(type) ? 'stop' : /^take profit/i.test(type) ? 'take-profit' : null;
    const px = num(o.triggerPx);
    const oid = intOf(o.oid);
    const placed = num(o.timestamp);
    const said = num(r.statusTimestamp);
    if (!kind || !(px > 0) || oid === null || !Number.isFinite(placed)) continue;
    const ended = ends.get(oid);
    const live = r.status === 'open' && !ended;
    const was = byOid.get(oid);
    const end = live ? Number.POSITIVE_INFINITY : r.status === 'open' ? ended!.at : Number.isFinite(said) ? said : placed;
    byOid.set(oid, was ? { ...was, from: Math.min(was.from, placed), to: Math.max(was.to, end), live: was.live || live } : { kind, px, from: placed, to: end, live });
  }
  const out: ReplayLevel[] = [];
  for (const [oid, l] of byOid) {
    const from = Math.max(l.from, trade.openedAt);
    const to = Math.min(l.to, closedAt);
    if (from > closedAt || to < trade.openedAt || to < from) continue;
    out.push({ kind: l.kind, px: l.px, from, to, oid });
  }
  return out.sort((a, b) => a.from - b.from || a.oid - b.oid);
}

/** `historicalOrders` answers an account's most recent orders only — at most this many rows. */
export const REPLAY_ORDERS_KEPT = 2_000;

/**
 * Whether the account's orders as read reach back to the trade's open: `historicalOrders` holds only the last
 * `REPLAY_ORDERS_KEPT` of them, so a full answer whose oldest word is after the open may have lost a stop or a
 * take-profit that stood over an older trade — and the order that closed it. Not an answer at all reaches nothing.
 */
export function ordersReach(body: unknown, trade: Pick<ReplayTrade, 'openedAt'>): boolean {
  if (!Array.isArray(body)) return false;
  if (body.length < REPLAY_ORDERS_KEPT) return true;
  let oldest = Number.POSITIVE_INFINITY;
  for (const raw of body) {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const said = num(r?.statusTimestamp);
    if (Number.isFinite(said)) oldest = Math.min(oldest, said);
  }
  return oldest <= trade.openedAt;
}

/** How the trade ended: the venue's liquidation, its stop's order, its take-profit's, or any other close. */
export function endOfTrade(trade: ReplayTrade, levels: readonly ReplayLevel[]): ReplayEnd {
  const c = trade.closing;
  if (!c) return 'close';
  if (c.liquidation) return 'liquidation';
  const level = c.oid === null ? undefined : levels.find((l) => l.oid === c.oid);
  return level ? level.kind : 'close';
}

/* ------------------------------------------------------------ candles -- */

export type ReplayCandle = readonly [t: number, o: number, h: number, l: number, c: number];

/** `candleSnapshot`'s candles, oldest first; anything that is not one is left out. */
export function parseReplayCandles(body: unknown): ReplayCandle[] {
  if (!Array.isArray(body)) return [];
  const out = new Map<number, ReplayCandle>();
  for (const raw of body) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const [t, o, h, l, c] = [num(r.t), num(r.o), num(r.h), num(r.l), num(r.c)];
    if (!Number.isFinite(t) || !(o > 0) || !(h > 0) || !(l > 0) || !(c > 0)) continue;
    out.set(t, [t, o, Math.max(h, o, c), Math.min(l, o, c), c]);
  }
  return [...out.values()].sort((a, b) => a[0] - b[0]);
}

export type ReplaySpan = Readonly<{ interval: string; grain: number; start: number; end: number }>;

/**
 * Which candles to read: the trade with room on both sides — a fifth of it before, a tenth after, a dozen candles before
 * and half a dozen after at least — at the finest interval that fits `REPLAY_MOST` and that the venue still keeps for
 * that day; a day's candle past them all.
 */
export function replaySpan(openedAt: number, closedAt: number, now: number): ReplaySpan {
  const span = Math.max(0, closedAt - openedAt);
  for (const [interval, ms] of REPLAY_INTERVALS) {
    const start = Math.floor((openedAt - Math.max(span * 0.2, 12 * ms)) / ms) * ms;
    const end = Math.min(now, Math.ceil((closedAt + Math.max(span * 0.1, 6 * ms)) / ms) * ms);
    const kept = start >= now - REPLAY_KEPT * ms;
    if (((end - start) / ms <= REPLAY_MOST && kept) || interval === '1d') return { interval, grain: ms, start, end };
  }
  throw new Error('unreachable');
}

/* ------------------------------------------------------------- replay -- */

export type ReplayMark = Readonly<{
  /** The candle it stands on. */
  i: number;
  px: number;
  kind: ReplayPieceKind;
  /** Its size as a part of the most the trade held, to four digits: 1 — all of it; 0 — a fill too small to write so. */
  part: number;
  liquidation: boolean;
}>;

export type ReplayLevelView = Readonly<{ kind: ReplayLevelKind; px: number; from: number; to: number }>;

/** The money of the trade in one unit: price PnL, fees (a cost, so below zero when paid), funding, and the net of them. */
export type ReplayMoney = Readonly<{ net: number; price: number; fees: number; funding: number }>;

/** What a replay keeps and shows (`replayOf`): nothing about the account unless the person shows it. */
export type ReplayView = Readonly<{
  v: 1;
  network: ReplayNetwork;
  coin: string;
  side: ReplaySide;
  end: ReplayEnd;
  /** To the minute. */
  openedAt: number;
  closedAt: number;
  interval: string;
  grain: number;
  candles: readonly ReplayCandle[];
  /** The candles of the open and of the close. */
  open: number;
  close: number;
  marks: readonly ReplayMark[];
  levels: readonly ReplayLevelView[];
  /** The average entry and exit; the stop and the take-profit that stood last over the trade. */
  entry: number;
  exit: number;
  stop: number | null;
  target: number | null;
  /**
   * The account's orders as read reach back to the open (`ordersReach`): false — a trade older than the orders
   * Hyperliquid keeps, so its stop and take-profit are not known, and a close that names none may have been either.
   */
  levelsKnown: boolean;
  /** In percent of the most the position held at its entry. */
  pct: ReplayMoney;
  /** In dollars — only when shown. */
  usd: ReplayMoney | null;
  /** The net at each candle's close, in percent — and in dollars, when shown. */
  frames: readonly number[];
  framesUsd: readonly number[] | null;
  /** The account — only when shown, and then the fills' transactions too. */
  address: string | null;
  proof: readonly Readonly<{ hash: string; time: number }>[] | null;
  /**
   * A trade of Versus in Demo, never a fill on Hyperliquid: `person` — paper fills at Hyperliquid's live prices;
   * `agent` — one of RXN's agents replayed on Hyperliquid's candles. Its page and card say so; it has no account and no
   * transactions. Unsaid — a real trade.
   */
  demo?: 'person' | 'agent';
}>;

export type ReplayShow = Readonly<{ address: string | null; usd: boolean }>;

/** Eight significant digits: a price as the venue writes it, an average without float dust. */
const sig = (n: number) => Number(n.toPrecision(8));
const round = (n: number, digits: number) => {
  const r = Number(n.toFixed(digits));
  return Object.is(r, -0) ? 0 : r;
};

/** The candle a moment stands on: the last that starts at or before it (the first, before them all). */
export function candleIndexOf(candles: readonly ReplayCandle[], t: number): number {
  let lo = 0;
  let hi = candles.length - 1;
  if (hi < 0 || t < candles[0]![0]) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (candles[mid]![0] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * The net at each candle's close, in dollars: what the fills before that close realised, less their fees, with the
 * funding paid by then, and what was still held valued at that close from its average entry.
 */
export function framesOf(trade: ReplayTrade, funding: readonly ReplayFunding[], candles: readonly ReplayCandle[], grain: number): number[] {
  const dir = trade.side === 'long' ? 1 : -1;
  const events = [...trade.pieces.map((p) => ({ time: p.fill.time, p })), ...funding.map((f) => ({ time: f.time, f }))].sort((a, b) => a.time - b.time);
  let k = 0;
  let held = 0;
  let entry = 0;
  let realised = 0;
  let fees = 0;
  let paid = 0;
  const out: number[] = [];
  for (const [t, , , , c] of candles) {
    while (k < events.length && events[k]!.time < t + grain) {
      const e = events[k++]!;
      if ('p' in e && e.p) {
        const p = e.p;
        fees += p.fee;
        if (p.kind === 'open' || p.kind === 'add') {
          entry = (entry * held + p.fill.px * p.qty) / (held + p.qty);
          held += p.qty;
        } else {
          realised += (p.fill.px - entry) * p.qty * dir;
          held = p.kind === 'close' ? 0 : Math.max(0, held - p.qty);
        }
      } else if ('f' in e && e.f) paid += e.f.usdc;
    }
    out.push(realised - fees + paid + held * (c - entry) * dir);
  }
  return out;
}

/** The fills on their candles: one mark for a candle's opens and adds, one for its reduces and close, at their average. */
export function marksOf(trade: ReplayTrade, candles: readonly ReplayCandle[]): ReplayMark[] {
  const groups = new Map<string, { i: number; qty: number; value: number; kinds: Set<ReplayPieceKind>; liquidation: boolean }>();
  for (const p of trade.pieces) {
    const i = candleIndexOf(candles, p.fill.time);
    const way = p.kind === 'open' || p.kind === 'add' ? 'in' : 'out';
    const key = `${i}:${way}`;
    const g = groups.get(key) ?? { i, qty: 0, value: 0, kinds: new Set<ReplayPieceKind>(), liquidation: false };
    g.qty += p.qty;
    g.value += p.qty * p.fill.px;
    g.kinds.add(p.kind);
    g.liquidation ||= p.fill.liquidation;
    groups.set(key, g);
  }
  const marks = [...groups.values()].map((g) => ({
    i: g.i,
    px: sig(g.value / g.qty),
    kind: (g.kinds.has('open') ? 'open' : g.kinds.has('close') ? 'close' : g.kinds.has('add') ? 'add' : 'reduce') as ReplayPieceKind,
    part: round(Math.min(1, g.qty / trade.peak), 4),
    liquidation: g.liquidation,
  }));
  marks.sort((a, b) => a.i - b.i || (a.kind === 'open' || a.kind === 'add' ? -1 : 1));
  if (marks.length <= REPLAY_MARKS) return marks;
  // Hundreds of fills: the open and the close, and the largest of the rest.
  const ends = marks.filter((m) => m.kind === 'open' || m.kind === 'close');
  const rest = marks.filter((m) => m.kind !== 'open' && m.kind !== 'close').sort((a, b) => b.part - a.part).slice(0, REPLAY_MARKS - ends.length);
  return [...ends, ...rest].sort((a, b) => a.i - b.i);
}

export type ReplayInput = Readonly<{
  network: ReplayNetwork;
  trade: ReplayTrade;
  funding: readonly ReplayFunding[];
  levels: readonly ReplayLevel[];
  /** The orders reach back to the open (`ordersReach`); unsaid — they do. */
  levelsKnown?: boolean;
  candles: readonly ReplayCandle[];
  span: Pick<ReplaySpan, 'interval' | 'grain'>;
}>;

/**
 * The replay of a closed trade, as it is kept and shown: null when the trade is not closed or the candles do not reach
 * from its open to its close. `show.address` — the account, when the person shows it (the fills' transactions with it);
 * `show.usd` — the dollars.
 */
export function replayOf(input: ReplayInput, show: ReplayShow): ReplayView | null {
  const { trade, candles, span } = input;
  if (trade.closedAt === null || !trade.closing || trade.exit === null || !(trade.peakValue > 0)) return null;
  if (candles.length < 2 || candles[0]![0] > trade.openedAt || candles[candles.length - 1]![0] + span.grain <= trade.closedAt) return null;
  const funding = fundingOfTrade(input.funding, trade);
  const paid = funding.reduce((s, f) => s + f.usdc, 0);
  const net = trade.pnl - trade.fees + paid;
  const pctOf = (usd: number) => round((usd / trade.peakValue) * 100, 4);
  const frames = framesOf(trade, funding, candles, span.grain);
  // The last frame is the trade's own net, to the cent: a close inside a candle is the same as the count of every fill.
  const last = candleIndexOf(candles, trade.closedAt);
  for (let i = last; i < frames.length; i += 1) frames[i] = net;
  const levels = input.levels.filter((l) => l.to >= trade.openedAt && l.from <= trade.closedAt!);
  const lastOf = (kind: ReplayLevelKind) => {
    const of = levels.filter((l) => l.kind === kind);
    return of.length ? sig(of.reduce((a, b) => (b.to > a.to || (b.to === a.to && b.from >= a.from) ? b : a)).px) : null;
  };
  const minute = (t: number) => Math.floor(t / MINUTE) * MINUTE;
  const proof = show.address
    ? trade.pieces.filter((p) => p.fill.hash).map((p) => ({ hash: p.fill.hash!, time: p.fill.time })).filter((p, i, all) => all.findIndex((q) => q.hash === p.hash) === i).slice(0, 200)
    : null;
  return {
    v: 1,
    network: input.network,
    coin: trade.coin,
    side: trade.side,
    end: endOfTrade(trade, levels),
    openedAt: minute(trade.openedAt),
    closedAt: minute(trade.closedAt),
    interval: span.interval,
    grain: span.grain,
    candles: candles.map(([t, o, h, l, c]) => [t, sig(o), sig(h), sig(l), sig(c)] as const),
    open: candleIndexOf(candles, trade.openedAt),
    close: last,
    marks: marksOf(trade, candles),
    levels: levels.slice(0, REPLAY_LEVELS).map((l) => ({ kind: l.kind, px: sig(l.px), from: candleIndexOf(candles, l.from), to: candleIndexOf(candles, l.to) })),
    entry: sig(trade.entry),
    exit: sig(trade.exit),
    stop: lastOf('stop'),
    target: lastOf('take-profit'),
    levelsKnown: input.levelsKnown ?? true,
    pct: { net: pctOf(net), price: pctOf(trade.pnl), fees: pctOf(-trade.fees), funding: pctOf(paid) },
    usd: show.usd ? { net: round(net, 4), price: round(trade.pnl, 4), fees: round(-trade.fees, 4), funding: round(paid, 4) } : null,
    frames: frames.map(pctOf),
    framesUsd: show.usd ? frames.map((f) => round(f, 2)) : null,
    address: show.address ? show.address.toLowerCase() : null,
    proof,
  };
}

/* -------------------------------------------------------------- store -- */

const ADDRESS = /^0x[0-9a-f]{40}$/;
const HASH = /^0x[0-9a-f]{64}$/;
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isPos = (n: unknown): n is number => isNum(n) && n > 0;

/** A replay as a store holds it, checked field by field; anything else, or anything more, is null. */
export function parseReplayView(raw: unknown): ReplayView | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const keys = ['v', 'network', 'coin', 'side', 'end', 'openedAt', 'closedAt', 'interval', 'grain', 'candles', 'open', 'close', 'marks', 'levels', 'entry', 'exit', 'stop', 'target', 'levelsKnown', 'pct', 'usd', 'frames', 'framesUsd', 'address', 'proof', 'demo'];
  if (Object.keys(r).some((k) => !keys.includes(k))) return null;
  // A Demo trade names no account and no transaction.
  if (r.demo !== undefined && ((r.demo !== 'person' && r.demo !== 'agent') || r.address !== null || r.proof !== null)) return null;
  if (r.v !== 1 || (r.network !== 'mainnet' && r.network !== 'testnet') || typeof r.coin !== 'string' || !REPLAY_COIN.test(r.coin)) return null;
  if (r.side !== 'long' && r.side !== 'short') return null;
  if (r.end !== 'close' && r.end !== 'stop' && r.end !== 'take-profit' && r.end !== 'liquidation') return null;
  if (!isNum(r.openedAt) || !isNum(r.closedAt) || r.closedAt < r.openedAt) return null;
  const interval = REPLAY_INTERVALS.find(([name]) => name === r.interval);
  if (!interval || r.grain !== interval[1]) return null;
  if (!Array.isArray(r.candles) || r.candles.length < 2 || r.candles.length > REPLAY_MOST + 2) return null;
  const candles: ReplayCandle[] = [];
  for (const c of r.candles) {
    if (!Array.isArray(c) || c.length !== 5 || !isNum(c[0]) || !c.slice(1).every(isPos)) return null;
    candles.push([c[0], c[1], c[2], c[3], c[4]]);
  }
  const n = candles.length;
  const index = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
  if (!index(r.open) || !index(r.close) || r.close < r.open) return null;
  if (!Array.isArray(r.marks) || r.marks.length > REPLAY_MARKS) return null;
  const marks: ReplayMark[] = [];
  for (const m of r.marks as unknown[]) {
    const o = m as Record<string, unknown>;
    if (!o || typeof o !== 'object' || !index(o.i) || !isPos(o.px) || !['open', 'add', 'reduce', 'close'].includes(o.kind as string) || !isNum(o.part) || o.part < 0 || o.part > 1 || typeof o.liquidation !== 'boolean') return null;
    marks.push({ i: o.i, px: o.px, kind: o.kind as ReplayPieceKind, part: o.part as number, liquidation: o.liquidation });
  }
  if (!Array.isArray(r.levels) || r.levels.length > REPLAY_LEVELS) return null;
  const levels: ReplayLevelView[] = [];
  for (const l of r.levels as unknown[]) {
    const o = l as Record<string, unknown>;
    if (!o || typeof o !== 'object' || (o.kind !== 'stop' && o.kind !== 'take-profit') || !isPos(o.px) || !index(o.from) || !index(o.to) || (o.to as number) < (o.from as number)) return null;
    levels.push({ kind: o.kind, px: o.px, from: o.from as number, to: o.to as number });
  }
  if (!isPos(r.entry) || !isPos(r.exit) || (r.stop !== null && !isPos(r.stop)) || (r.target !== null && !isPos(r.target)) || typeof r.levelsKnown !== 'boolean') return null;
  const money = (m: unknown): ReplayMoney | null => {
    const o = m as Record<string, unknown>;
    return o && typeof o === 'object' && isNum(o.net) && isNum(o.price) && isNum(o.fees) && isNum(o.funding) && Object.keys(o).length === 4 ? { net: o.net, price: o.price, fees: o.fees, funding: o.funding } : null;
  };
  const pct = money(r.pct);
  const usd = r.usd === null ? null : money(r.usd);
  if (!pct || (r.usd !== null && !usd)) return null;
  if (!Array.isArray(r.frames) || r.frames.length !== n || !r.frames.every(isNum)) return null;
  if (r.framesUsd !== null && (!Array.isArray(r.framesUsd) || r.framesUsd.length !== n || !r.framesUsd.every(isNum) || usd === null)) return null;
  if (r.framesUsd === null && usd !== null) return null;
  if (r.address !== null && (typeof r.address !== 'string' || !ADDRESS.test(r.address))) return null;
  let proof: { hash: string; time: number }[] | null = null;
  if (r.proof !== null) {
    if (r.address === null || !Array.isArray(r.proof) || r.proof.length > 200) return null;
    proof = [];
    for (const p of r.proof as unknown[]) {
      const o = p as Record<string, unknown>;
      if (!o || typeof o !== 'object' || typeof o.hash !== 'string' || !HASH.test(o.hash) || !isNum(o.time)) return null;
      proof.push({ hash: o.hash, time: o.time });
    }
  }
  return {
    v: 1,
    network: r.network,
    coin: r.coin,
    side: r.side,
    end: r.end,
    openedAt: r.openedAt,
    closedAt: r.closedAt,
    interval: interval[0],
    grain: interval[1],
    candles,
    open: r.open,
    close: r.close,
    marks,
    levels,
    entry: r.entry,
    exit: r.exit,
    stop: r.stop as number | null,
    target: r.target as number | null,
    levelsKnown: r.levelsKnown,
    pct,
    usd,
    frames: r.frames as number[],
    framesUsd: r.framesUsd as number[] | null,
    address: r.address as string | null,
    proof,
    ...(r.demo !== undefined ? { demo: r.demo as 'person' | 'agent' } : {}),
  };
}

/** The explorer's page of a fill's transaction, on the replay's network. */
export const proofLinkOf = (network: ReplayNetwork, hash: string): string => `${REPLAY_EXPLORER[network]}${hash}`;
