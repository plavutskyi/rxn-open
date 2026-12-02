/**
 * The order book as RXN reads it: Hyperliquid's `l2Book` as a ladder — the asks above, the spread, the bids below —
 * its groupings, and the best bid and ask (`bbo`) laid over the last whole book. Read only.
 *
 * The reading half of the engine's book (`engine/book.ts`), copied word for word where it is the same: the engine stays
 * as it is, and its types reach the signing module, whose package the app does not take. What the trader's own orders,
 * position and fills add to the ladder comes with the wallet, from the engine itself.
 *
 * What Hyperliquid gives, as documented and as it answered:
 * - at most 20 levels a side (`l2Book`), whatever the grouping — the ladder never invents a row the venue did not give;
 * - a wider view only by a coarser step: `nSigFigs` 2–5 rounds every price to that many significant figures, and at 5
 *   `mantissa` 2 or 5 doubles or quintuples the step. Bids round down, asks up, so the sides never cross;
 * - the whole book comes every few seconds, while the best bid and ask with their sizes (`bbo`) come every block — so
 *   the ladder's top is the `bbo`'s and its depth the last whole book's: drawn with every level the top has not passed
 *   (`shownBook`), priced only on what is known to be there (`withBbo`, `isShort`, `topOverDepth`);
 * - a book message does not say at which grouping it was asked, so a message whose prices do not fall on the grouping's
 *   step is not this grouping's (`fitsGrouping`).
 *
 * Pure: tested by `book.test.mjs`.
 */

import { displayNow, figure } from '../bar/display.ts';

/** How many levels a side Hyperliquid's book gives — at any grouping. */
export const BOOK_DEPTH = 20;

export type BookLevel = Readonly<{ price: number; size: number; orders: number }>;
export type Book = Readonly<{
  coin: string;
  time: number;
  bids: readonly BookLevel[];
  asks: readonly BookLevel[];
  /**
   * The sides a newer top has left short of the venue's depth (`withBbo`): past their levels the book is not known
   * until the next whole book — a ladder draws the rest as waiting, never as the old levels or a hole.
   */
  partial?: Readonly<{ bids: boolean; asks: boolean }>;
  /** How many levels each side of the whole book had before a newer top cut it: a thin market waits for no more. */
  depth?: Readonly<{ bids: number; asks: number }>;
}>;

const num = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const clean = (value: number) => Number(value.toPrecision(12));

/** The venue's price step at a price: five significant figures, at most six decimals less the size decimals (`engine/chart-trading.ts`). */
export function priceStep(price: number, szDecimals: number): number {
  if (!positive(price)) return 0;
  const decimals = Math.max(0, Math.min(Math.max(0, 6 - szDecimals), 4 - Math.floor(Math.log10(price))));
  return 10 ** -decimals;
}

function levelsOf(raw: unknown): BookLevel[] {
  if (!Array.isArray(raw)) return [];
  const out: BookLevel[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const price = num(row.px);
    const size = num(row.sz);
    if (!positive(price) || !positive(size)) continue;
    out.push({ price, size, orders: Math.max(0, Math.floor(num(row.n) ?? 0)) });
  }
  return out;
}

/** A `l2Book` message: `{ coin, time, levels: [bids, asks] }`; null when it is not one. Bids best first (highest), asks best first (lowest). */
export function parseBook(data: unknown): Book | null {
  if (!data || typeof data !== 'object') return null;
  const item = data as Record<string, unknown>;
  if (typeof item.coin !== 'string' || !Array.isArray(item.levels) || item.levels.length !== 2) return null;
  const bids = levelsOf(item.levels[0]).sort((a, b) => b.price - a.price).slice(0, BOOK_DEPTH);
  const asks = levelsOf(item.levels[1]).sort((a, b) => a.price - b.price).slice(0, BOOK_DEPTH);
  // A crossed book is not a book: it is a message out of its time.
  if (bids.length && asks.length && bids[0]!.price >= asks[0]!.price) return null;
  return { coin: item.coin, time: num(item.time) ?? 0, bids, asks };
}

// ---------- The top ----------

export type Bbo = Readonly<{ coin: string; time: number; bid: BookLevel | null; ask: BookLevel | null }>;

/** A `bbo` message: `{ coin, time, bbo: [bid | null, ask | null] }`; null when it is not one. */
export function parseBbo(data: unknown): Bbo | null {
  if (!data || typeof data !== 'object') return null;
  const item = data as Record<string, unknown>;
  if (typeof item.coin !== 'string' || !Array.isArray(item.bbo) || item.bbo.length !== 2) return null;
  const [bid] = levelsOf([item.bbo[0]]);
  const [ask] = levelsOf([item.bbo[1]]);
  if (bid && ask && bid.price >= ask.price) return null;
  return { coin: item.coin, time: num(item.time) ?? 0, bid: bid ?? null, ask: ask ?? null };
}

/**
 * How far past the whole book's best price a newer top may stand and the book's levels behind it still be read as the
 * side's depth: one step left between them. Further, what lies between is not known — the side is the top alone.
 */
export const TOP_REACH_STEPS = 2;

/**
 * The last whole book with a newer top: levels the new best prices have passed are gone, and the best level is the
 * top's — its size too at the venue's own step; at a coarser step the top only clears what it passed (a grouped level
 * holds more than the best price alone). An older top changes nothing.
 *
 * The whole book comes every few seconds and the top every block, so in a fast move a top runs past the book. A side
 * whose top moved further out than `TOP_REACH_STEPS` past its last best is the top alone (the levels between were never
 * read); a side that lost levels to the top keeps the rest. Either is `partial`: its depth past what is left is not
 * known until the next whole book — never the old levels with a hole before them.
 *
 * This is the book an order is priced on (`isShort`, `topOverDepth`) and the one that says when to read the whole book
 * again. A ladder draws `shownBook`.
 */
export function withBbo(book: Book, top: Bbo | null, step: number | ((price: number) => number), grouped: boolean): Book {
  if (!top || top.coin !== book.coin || top.time < book.time) return book;
  // The venue groups level by level: a price is rounded with its own step (it changes across a power of ten).
  const stepAt = (price: number) => (typeof step === 'function' ? step(price) : step);
  const bucket = (price: number, side: 'bid' | 'ask') => {
    const s = stepAt(price);
    return grouped && s > 0 ? clean((side === 'bid' ? Math.floor(price / s + 1e-9) : Math.ceil(price / s - 1e-9)) * s) : price;
  };
  /** Whether a best price stands further out than the book's own best by more than the reach. */
  const beyond = (best: number, was: number | undefined, side: 'bid' | 'ask') => {
    if (was === undefined) return true;
    const reach = TOP_REACH_STEPS * Math.max(stepAt(best), 1e-12) + Math.max(1, best) * 1e-12;
    return side === 'bid' ? best - was > reach : was - best > reach;
  };
  let bids = book.bids;
  let asks = book.asks;
  let shortBids = false;
  let shortAsks = false;
  if (top.bid) {
    const best = bucket(top.bid.price, 'bid');
    const level = (same?: BookLevel) => (grouped ? (same ?? { ...top.bid!, price: best }) : top.bid!);
    if (beyond(best, bids[0]?.price, 'bid')) {
      bids = [level()];
      shortBids = true;
    } else {
      const rest = bids.filter((l) => l.price < best - 1e-12);
      const same = bids.find((l) => Math.abs(l.price - best) <= Math.max(1, best) * 1e-12);
      const next = [level(same), ...rest].slice(0, BOOK_DEPTH);
      shortBids = next.length < Math.min(book.bids.length, BOOK_DEPTH);
      bids = next;
    }
  }
  if (top.ask) {
    const best = bucket(top.ask.price, 'ask');
    const level = (same?: BookLevel) => (grouped ? (same ?? { ...top.ask!, price: best }) : top.ask!);
    if (beyond(best, asks[0]?.price, 'ask')) {
      asks = [level()];
      shortAsks = true;
    } else {
      const rest = asks.filter((l) => l.price > best + 1e-12);
      const same = asks.find((l) => Math.abs(l.price - best) <= Math.max(1, best) * 1e-12);
      const next = [level(same), ...rest].slice(0, BOOK_DEPTH);
      shortAsks = next.length < Math.min(book.asks.length, BOOK_DEPTH);
      asks = next;
    }
  }
  // The top is newer than the depth: a side's level the other side's new best has passed is gone too.
  if (top.bid) {
    const kept = asks.filter((l) => l.price > top.bid!.price);
    if (kept.length < asks.length) shortAsks = true;
    asks = kept;
  }
  if (top.ask) {
    const kept = bids.filter((l) => l.price < top.ask!.price);
    if (kept.length < bids.length) shortBids = true;
    bids = kept;
  }
  const partial = shortBids || shortAsks ? { bids: shortBids, asks: shortAsks } : undefined;
  return partial ? { coin: book.coin, time: top.time, bids, asks, partial, depth: { bids: book.bids.length, asks: book.asks.length } } : { coin: book.coin, time: top.time, bids, asks };
}

/**
 * Whether a whole book newer than the top still has the top's best prices — each side's best level where the top's price
 * falls at the book's step (bids rounded down, asks up, as the venue groups them), an empty side where the top has none.
 * A top newer than the book stands by itself. A newer whole book that disagrees means the top the stream sent last is
 * not the market's any more.
 */
export function topAgrees(book: Book, top: Bbo | null, step: number | ((price: number) => number), grouped: boolean): boolean {
  if (!top || top.coin !== book.coin || top.time >= book.time) return true;
  const stepAt = (price: number) => (typeof step === 'function' ? step(price) : step);
  const bucket = (price: number, side: 'bid' | 'ask') => {
    const s = stepAt(price);
    return grouped && s > 0 ? clean((side === 'bid' ? Math.floor(price / s + 1e-9) : Math.ceil(price / s - 1e-9)) * s) : price;
  };
  const same = (level: BookLevel | undefined, at: BookLevel | null, side: 'bid' | 'ask') => {
    if (!at) return level === undefined;
    if (!level) return false;
    const best = bucket(at.price, side);
    return Math.abs(level.price - best) <= Math.max(1, best) * 1e-12;
  };
  return same(book.bids[0], top.bid, 'bid') && same(book.asks[0], top.ask, 'ask');
}

/**
 * How far each best price has gone since the last whole book: the lowest best bid and the highest best ask a top has
 * shown. A level either went through is gone from the ladder until the next whole book, though the price came back.
 */
export type Passed = Readonly<{ bid: number | null; ask: number | null }>;

/** The farthest a top has taken each side since the whole book, with a newer top: what `shownBook` keeps out. */
export function passedWith(passed: Passed | null, top: Bbo): Passed {
  const bid = top.bid ? Math.min(top.bid.price, passed?.bid ?? Infinity) : (passed?.bid ?? null);
  const ask = top.ask ? Math.max(top.ask.price, passed?.ask ?? -Infinity) : (passed?.ask ?? null);
  return { bid, ask };
}

/**
 * The book as a ladder draws it: the newest top over the last whole book, and every level of that book the
 * tops since have not passed kept in its place — orders a few seconds old, as Hyperliquid's own book shows them until
 * its next whole book. The best level is the top's (at a coarser step its bucket keeps the whole book's size, as in
 * `withBbo`); a level either best price has gone through since the whole book (`passed`) is gone, also once the price
 * has come back — its old size is no longer there; nothing is put between the top and the next level the whole book
 * holds. A level a best price only stood on is not gone through: the lowest best bid since the whole book, and the
 * highest best ask, stay, as `withBbo` keeps them — a top a step off the whole book's best and back does not open a hole
 * next to it. A top with a side empty (`bid: null`) empties that side: the venue has no orders there now.
 *
 * So once a market's first whole book has come, each side stays as deep as that book was, less only the levels the price
 * went through. How old those kept levels may grow before they are drawn quieter, then as waiting, is the feed's
 * (`OLD_AFTER_MS`, `GONE_AFTER_MS`). Only for drawing: an order is priced on `withBbo` (`isShort`, `topOverDepth`), which
 * keeps apart what is known from what is a few seconds old.
 */
export function shownBook(whole: Book, top: Bbo | null, step: number | ((price: number) => number), grouped: boolean, passed: Passed | null = null): Book {
  if (!top || top.coin !== whole.coin || top.time < whole.time) return whole;
  const stepAt = (price: number) => (typeof step === 'function' ? step(price) : step);
  const bucket = (price: number, side: 'bid' | 'ask') => {
    const s = stepAt(price);
    return grouped && s > 0 ? clean((side === 'bid' ? Math.floor(price / s + 1e-9) : Math.ceil(price / s - 1e-9)) * s) : price;
  };
  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, b) * 1e-12;
  const reach = passedWith(passed, top);
  let bids: readonly BookLevel[] = [];
  let asks: readonly BookLevel[] = [];
  if (top.bid) {
    const best = bucket(top.bid.price, 'bid');
    // The lowest the best bid has been since the whole book: every bid above it was gone through; the one it stood on was not.
    const floor = Math.min(best, bucket(reach.bid ?? top.bid.price, 'bid'));
    const same = grouped && near(floor, best) ? whole.bids.find((l) => near(l.price, best)) : undefined;
    const kept = whole.bids.filter((l) => l.price < best && !near(l.price, best) && (l.price < floor || near(l.price, floor)));
    bids = [same ?? (grouped ? { ...top.bid, price: best } : top.bid), ...kept];
  }
  if (top.ask) {
    const best = bucket(top.ask.price, 'ask');
    const ceiling = Math.max(best, bucket(reach.ask ?? top.ask.price, 'ask'));
    const same = grouped && near(ceiling, best) ? whole.asks.find((l) => near(l.price, best)) : undefined;
    const kept = whole.asks.filter((l) => l.price > best && !near(l.price, best) && (l.price > ceiling || near(l.price, ceiling)));
    asks = [same ?? (grouped ? { ...top.ask, price: best } : top.ask), ...kept];
  }
  // The top is newer than the depth: a level the other side's new best has passed is gone too.
  if (top.ask) bids = bids.filter((l) => l.price < top.ask!.price);
  if (top.bid) asks = asks.filter((l) => l.price > top.bid!.price);
  return { coin: whole.coin, time: top.time, bids: bids.slice(0, BOOK_DEPTH), asks: asks.slice(0, BOOK_DEPTH) };
}

/**
 * How long the levels a ladder keeps past a moved top (`shownBook`) — or every level, once the socket is down — are drawn
 * as they are. A book on screen is read again within about a second and a half of its top leaving the whole book
 * (`READ_EVERY_MS` from the last answer, and the answer itself), so three seconds is a read missed or timed out
 * (the page's read gives up after three): the kept levels are drawn quieter (`old`).
 */
export const OLD_AFTER_MS = 3_000;
/**
 * The socket's own whole book comes every few seconds (about five); ten seconds without one and without a read is two
 * of them missed — the levels kept are no longer a book: a side is drawn as before (`withBbo`), what it does not know as
 * waiting rows, and with the socket down every row waits.
 */
export const GONE_AFTER_MS = 10_000;

/** How fresh a ladder's kept levels are: drawn as they are, quieter, or no longer. */
export type BookAge = 'live' | 'old' | 'gone';

/** The age of levels kept since `since` (null: nothing kept — the whole book stands under its top). */
export function ageOf(since: number | null, now: number): BookAge {
  if (since === null) return 'live';
  const age = now - since;
  return age >= GONE_AFTER_MS ? 'gone' : age >= OLD_AFTER_MS ? 'old' : 'live';
}

/**
 * A ladder whose rows the book that is known (`withBbo`) does not hold are marked old: kept from a whole book a newer top
 * has left. With no known book (the socket is down), every row.
 */
export function markOld(ladder: Ladder, known: Book | null): Ladder {
  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, b) * 1e-12;
  const has = (levels: readonly BookLevel[], price: number) => levels.some((l) => near(l.price, price));
  const mark = (rows: readonly LadderRow[], levels: readonly BookLevel[] | null) => rows.map((row) => (levels && has(levels, row.price) ? row : { ...row, old: true }));
  return { ...ladder, asks: mark(ladder.asks, known?.asks ?? null), bids: mark(ladder.bids, known?.bids ?? null) };
}

/**
 * For pricing an order while a side is short: the newest top over the last whole book's depth — the best prices
 * of now (a chase starts there, a cap is set from there), the deeper levels the last whole book read, none past the top.
 * Walking it can only cost more than the market (what lies between is not counted), never less.
 */
export function topOverDepth(whole: Book, now: Book): Book {
  const bid = now.bids[0];
  const ask = now.asks[0];
  const bids = bid ? [bid, ...whole.bids.filter((l) => l.price < bid.price && (!ask || l.price < ask.price))] : whole.bids;
  const asks = ask ? [ask, ...whole.asks.filter((l) => l.price > ask.price && (!bid || l.price > bid.price))] : whole.asks;
  return { coin: whole.coin, time: now.time, bids: bids.slice(0, BOOK_DEPTH), asks: asks.slice(0, BOOK_DEPTH) };
}

/** A side a newer top has left with fewer known levels than this is short: too few to fill a ladder or walk an order. */
export const SHORT_LEVELS = 12;

/**
 * Whether a newer top has left a side of the book short (`partial`): under `SHORT_LEVELS` known, and more than one level
 * under what the side had — a thin market whose trade took one level is not short.
 */
export function isShort(book: Book): boolean {
  const partial = book.partial;
  const short = (side: 'bids' | 'asks') => !!partial?.[side] && book[side].length < Math.min(SHORT_LEVELS, (book.depth?.[side] ?? SHORT_LEVELS) - 1);
  return short('bids') || short('asks');
}

// ---------- Grouping ----------

/** The groupings the venue offers, finest first: its own step, then five significant figures (×1, ×2, ×5), four, three, two. */
export const GROUPINGS = ['full', '5', '5x2', '5x5', '4', '3', '2'] as const;
export type GroupingId = (typeof GROUPINGS)[number];

export const isGroupingId = (value: unknown): value is GroupingId => typeof value === 'string' && (GROUPINGS as readonly string[]).includes(value);

/** The grouping as the subscription asks for it. */
export function groupingWire(id: GroupingId): Readonly<{ nSigFigs: number | null; mantissa: number | null }> {
  switch (id) {
    case 'full':
      return { nSigFigs: null, mantissa: null };
    case '5x2':
      return { nSigFigs: 5, mantissa: 2 };
    case '5x5':
      return { nSigFigs: 5, mantissa: 5 };
    default:
      return { nSigFigs: Number(id), mantissa: null };
  }
}

/** The step between the levels of a grouping at this price: never finer than the market's own price step. */
export function groupStep(price: number, id: GroupingId, szDecimals: number): number {
  const native = priceStep(price, szDecimals);
  if (id === 'full' || !positive(price)) return native;
  const { nSigFigs, mantissa } = groupingWire(id);
  const sig = clean(10 ** (Math.floor(Math.log10(price)) - (nSigFigs ?? 5) + 1) * (mantissa ?? 1));
  return Math.max(native, sig);
}

export type Grouping = Readonly<{ id: GroupingId; step: number }>;

/** The groupings that differ at this price, finest first: two ids giving the same step are one choice (the finer-asked kept). */
export function groupingsAt(price: number | null, szDecimals: number | null): readonly Grouping[] {
  if (!positive(price) || szDecimals === null) return [{ id: 'full', step: 0 }];
  const out: Grouping[] = [];
  for (const id of GROUPINGS) {
    const step = groupStep(price, id, szDecimals);
    if (!out.some((entry) => Math.abs(entry.step - step) <= step * 1e-9)) out.push({ id, step });
  }
  return out.sort((a, b) => a.step - b.step);
}

const onStep = (price: number, step: number) => {
  if (!(step > 0)) return true;
  const ratio = price / step;
  return Math.abs(ratio - Math.round(ratio)) < 1e-6 * Math.max(1, Math.abs(ratio));
};

/** Whether every price of a book falls on the grouping's step — what tells a message of this grouping from one asked before it. */
export function fitsGrouping(book: Book, id: GroupingId, szDecimals: number): boolean {
  if (id === 'full') return true;
  for (const level of [...book.bids, ...book.asks]) if (!onStep(level.price, groupStep(level.price, id, szDecimals))) return false;
  return true;
}

/** The decimals a price of this step is written with. */
export function stepDecimals(step: number): number {
  if (!(step > 0) || step >= 1) return 0;
  return Math.min(8, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
}

// ---------- The ladder ----------

export type LadderRow = Readonly<{
  kind: 'ask' | 'bid';
  price: number;
  size: number;
  /** Coins from the best price of its side out to this level, this one included. */
  cum: number;
  /** Kept from a whole book a newer top has left, and older than `OLD_AFTER_MS`: drawn quieter (`markOld`). */
  old?: boolean;
}>;

/** What a book block draws: the levels nearest the spread on each side, the spread, and the depth the bars are measured against. */
export type Ladder = Readonly<{
  /** Highest first: the farthest shown ask on top, the best ask last. */
  asks: readonly LadderRow[];
  /** Best first. */
  bids: readonly LadderRow[];
  bestBid: number | null;
  bestAsk: number | null;
  mid: number | null;
  spread: number | null;
  /** The spread as a fraction of the middle. */
  spreadShare: number | null;
  /** The deepest shown side's whole depth in coins: what a depth bar is measured against. */
  maxCum: number;
  /**
   * Rows of a side a newer top has left short (`Book.partial`) that wait for the next whole book. None for the book the
   * blocks draw while it is fresh (`shownBook`): its sides are never partial.
   */
  waitAsks: number;
  waitBids: number;
}>;

/**
 * The ladder of a book, `rows` levels a side (never more than the venue gave). `top` — the venue's own best prices: at
 * the venue's own step, when newer than the book; at a coarser step (`stepAt` given) the rows are buckets and a grouped
 * book keeps coming while the top stays still, so the top is taken whatever its time when it lies in the best buckets —
 * the best bid and ask, the spread and the middle are then the real ones; a top that does not fit them gives no spread
 * and no middle rather than a bucket's width and a bucket's middle.
 */
export function ladderOf(book: Book, rows: number, top: Bbo | null = null, stepAt: ((price: number) => number) | null = null): Ladder {
  const side = (levels: readonly BookLevel[], kind: 'ask' | 'bid') => {
    let cum = 0;
    return levels.slice(0, Math.max(0, rows)).map((level): LadderRow => {
      cum += level.size;
      return { kind, price: level.price, size: level.size, cum };
    });
  };
  const asks = side(book.asks, 'ask');
  const bids = side(book.bids, 'bid');
  let bestBid: number | null;
  let bestAsk: number | null;
  if (stepAt) {
    const bucketBid = book.bids[0]?.price;
    const bucketAsk = book.asks[0]?.price;
    const inBid = (p: number | undefined) => p !== undefined && bucketBid !== undefined && p >= bucketBid - 1e-9 && p < bucketBid + stepAt(bucketBid) - 1e-9;
    const inAsk = (p: number | undefined) => p !== undefined && bucketAsk !== undefined && p <= bucketAsk + 1e-9 && p > bucketAsk - stepAt(bucketAsk) + 1e-9;
    const fits = top !== null && top.coin === book.coin && inBid(top.bid?.price) && inAsk(top.ask?.price);
    bestBid = fits ? top!.bid!.price : null;
    bestAsk = fits ? top!.ask!.price : null;
  } else {
    const usable = top !== null && top.coin === book.coin && top.time >= book.time;
    bestBid = (usable ? top.bid?.price : undefined) ?? book.bids[0]?.price ?? null;
    bestAsk = (usable ? top.ask?.price : undefined) ?? book.asks[0]?.price ?? null;
  }
  const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
  // The middle of the real best prices only: a bucket's middle is no price anyone quoted.
  const mid = bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : (bestBid ?? bestAsk);
  return {
    asks: [...asks].reverse(),
    bids,
    bestBid,
    bestAsk,
    mid,
    spread,
    spreadShare: spread !== null && mid ? spread / mid : null,
    maxCum: Math.max(asks.at(-1)?.cum ?? 0, bids.at(-1)?.cum ?? 0),
    waitAsks: book.partial?.asks ? Math.max(0, Math.min(rows, Math.max(book.depth?.asks ?? rows, 1)) - asks.length) : 0,
    waitBids: book.partial?.bids ? Math.max(0, Math.min(rows, Math.max(book.depth?.bids ?? rows, 1)) - bids.length) : 0,
  };
}

/**
 * Dollars as a size column writes them, in the page's number format and «Compact numbers» as every
 * figure of RXN (`../bar/display.ts`): cents under ten dollars — «0.42», never «0» — whole dollars up to ten thousand,
 * then K and M where compact numbers are on. The column's head says the unit.
 */
export function usdSize(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '—';
  const compact = displayNow().compact;
  if (value >= 999_500 && compact) return figure(`${(value / 1e6).toFixed(2)}M`);
  if (value >= 9_999.5 && compact) return figure(`${(value / 1e3).toFixed(value >= 99_950 ? 0 : 1)}K`);
  if (value >= 9.995) return figure(Math.round(value).toLocaleString('en-US'));
  return figure(value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}

/**
 * The same ladder in dollars (as Hyperliquid's «USD» and Binance's «USDT» sizes): each level's size times
 * its price, and the sum so far from the best price of its side out — a coin total times one price would be no level's
 * sum. The depth bars measure against the deepest side in dollars.
 */
export function ladderInUsd(ladder: Ladder): Ladder {
  const side = (rows: readonly LadderRow[]): LadderRow[] => {
    let cum = 0;
    return rows.map((row) => {
      const size = row.size * row.price;
      cum += size;
      return { ...row, size, cum };
    });
  };
  // The asks stand highest first: summed from the best, the last of them, and drawn back in their own order.
  const asks = side([...ladder.asks].reverse()).reverse();
  const bids = side(ladder.bids);
  return { ...ladder, asks, bids, maxCum: Math.max(asks[0]?.cum ?? 0, bids.at(-1)?.cum ?? 0) };
}

/**
 * The bids' share of the depth shown, in dollars — the «B 45% · 55% S» under the book of Bybit, OKX and Binance; null
 * while either side is empty.
 */
export function bidShare(ladder: Ladder): number | null {
  const worth = (rows: readonly LadderRow[]) => rows.reduce((sum, row) => sum + row.size * row.price, 0);
  const bids = worth(ladder.bids);
  const asks = worth(ladder.asks);
  return bids > 0 && asks > 0 ? bids / (bids + asks) : null;
}
