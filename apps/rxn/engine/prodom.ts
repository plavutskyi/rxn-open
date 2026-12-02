/**
 * The professional order book (DOM) of the pro desk: every rule a press on its rows follows, decided here
 * before anything goes — so the window, the paper account, the testnet probe and `node --test` keep the same rules.
 *
 * - **Prices and rows** follow the one tick rule of the desk (`tick.ts`): five significant figures within the market's
 *   decimals, a row a whole number of steps (the tick times a grouping ×1 … ×25), the book grouped as the venue groups
 *   it, and a print on the row of the level it took — the clusters keep the same rule.
 * - **A left click** under the best ask buys, over the best bid sells, as a post-only limit at the row's price that never
 *   crosses the book (rounded down for a buy, up for a sale). Between the two (the spread) the side of the middle.
 *   **Shift and a click** goes at the market on that side.
 * - **The middle button** is a stop at the market: over the ask a buy stop, under the bid a sale stop. One against the
 *   position closes it (reduce-only, the whole position); otherwise it opens the size picked. Spot has no stops.
 * - **A drag** of the person's own order moves it to another row; a drop where it would take is refused.
 * - **Nothing opens from an old book.** The book is fresh while the socket is up and its subscription spoke within the
 *   limit — never judged by a still best bid and ask: a quiet market's top stands for seconds while the venue keeps
 *   sending the same book.
 * - **Size** is the quick size picked, in dollars or coins, cut to the market's lot and never under Hyperliquid's $10.
 * - **Densities** are the levels worth at least the threshold, in dollars or a multiple of the average level.
 *
 * Pure. Relative imports only: `node --test` imports this module directly, and it reaches nothing of signing.
 */

import { domPnl, type DomPosition, type DomSide } from "./dom.ts";
import { MIN_ORDER_USD, wireSize } from "./market.ts";

export type { ProKind, Step } from "./tick.ts";
export { PRICE_DECIMALS, maxDecimals, decimalsFor, priceDecimals, tickFor, tickAt, priceOnTick, priceText, validPrice, GROUPS, isGroup, nextGroup, stepAt, stepSize, rowPrice, rowText, rowOf, fineKey, rowOfFine, printRow } from "./tick.ts";
import { fineKey, priceOnTick, priceText, rowOf, rowOfFine, rowPrice, type Group, type ProKind, type Step } from "./tick.ts";
export type { Group } from "./tick.ts";

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

export type Level = Readonly<{ price: number; size: number }>;
export type Rows = ReadonlyMap<number, number>;

/** One side of the book grouped by row: the coins resting on each row of the step. */
export function groupSide(levels: readonly Level[], step: Step, side: DomSide): Map<number, number> {
  const rows = new Map<number, number>();
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    const key = rowOf(level.price, step, side);
    rows.set(key, (rows.get(key) ?? 0) + level.size);
  }
  return rows;
}

/* ---------------------------------------------------------------- freshness -- */

/**
 * How long the book may stay without a word from its subscription before nothing is placed from it, ms. Hyperliquid
 * sends a market's whole book every few seconds whether it changed or not — about 5 s measured on perpetuals, 8 s on
 * quiet spot-style books — so this is two of those missed, never a still top of the book.
 */
export const FRESH_LIMIT_MS = 15_000;

export type Fresh = Readonly<{ state: "live" | "none" | "down" | "stale"; ageMs: number | null }>;

/**
 * The book's freshness from the socket's life and the time its subscription last spoke: `none` — no word yet, `down` —
 * the socket dropped (nothing of the book is known now), `stale` — up but silent past the limit, `live` — else.
 */
export function freshness(input: Readonly<{ socketUp: boolean; lastAt: number | null; now: number; limitMs?: number }>): Fresh {
  const limit = input.limitMs ?? FRESH_LIMIT_MS;
  if (input.lastAt === null || !Number.isFinite(input.lastAt)) return { state: "none", ageMs: null };
  const ageMs = Math.max(0, input.now - input.lastAt);
  if (!input.socketUp) return { state: "down", ageMs };
  return { state: ageMs > limit ? "stale" : "live", ageMs };
}

/* ---------------------------------------------------------------- size -- */

export type SizeUnit = "usd" | "coin";
export type QuickSize = Readonly<{ value: number; unit: SizeUnit }>;

/** Five working sizes, in dollars by default: $20 · $50 · $100 · $250 · $500 — each the person's own to set. */
export const QUICK_SIZES: readonly QuickSize[] = [
  { value: 20, unit: "usd" },
  { value: 50, unit: "usd" },
  { value: 100, unit: "usd" },
  { value: 250, unit: "usd" },
  { value: 500, unit: "usd" },
];
export const QUICK_COUNT = 5;
/** The largest quick size, in dollars or the coins' worth: a click is a scalper's order, not a whole account. */
export const QUICK_MAX_USD = 1_000_000;

/** Coins for a quick size at `price`, cut to the lot; null under the lot or under Hyperliquid's $10 once cut. */
export function sizeAt(quick: QuickSize, price: number, szDecimals: number): Readonly<{ size: string; usd: number }> | null {
  if (!positive(quick.value) || !positive(price) || !Number.isInteger(szDecimals) || szDecimals < 0) return null;
  const coins = quick.unit === "usd" ? quick.value / price : quick.value;
  const size = wireSize(coins, szDecimals);
  const usd = Number(size) * price;
  return Number(size) > 0 && usd >= MIN_ORDER_USD - 1e-9 ? { size, usd } : null;
}

/** The quick size `delta` places along from `index` (Shift and the wheel), held at either end. */
export function nextQuick(index: number, delta: number, count: number = QUICK_COUNT): number {
  if (count <= 0) return 0;
  const at = Number.isInteger(index) ? index : 0;
  return Math.min(count - 1, Math.max(0, at + Math.sign(delta)));
}

/** A quick size a window kept: a positive number within the ceiling and a known unit; null else. */
export function quickOf(raw: unknown): QuickSize | null {
  if (!raw || typeof raw !== "object") return null;
  const { value, unit } = raw as Record<string, unknown>;
  if (unit !== "usd" && unit !== "coin") return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  if (unit === "usd" && value > QUICK_MAX_USD) return null;
  if (unit === "coin" && value > 1e12) return null;
  return { value, unit };
}

/* ---------------------------------------------------------------- the press -- */

/**
 * A book's columns, left to right: the cluster columns and the tape of circles beside the ladder, then the ladder's own
 * narrow strip — the size at each price (asks over the market, bids under it), the price, the person's orders — and the
 * session's volume and the delta when they are on.
 */
export type Column = "clusters" | "tape" | "pullStack" | "book" | "price" | "orders" | "volume" | "delta";
export type Top = Readonly<{ bid: number | null; ask: number | null }>;

/**
 * The side a press on a row means: at or under the best bid a buy, at or over the best ask a sale; in the spread the side
 * of the middle — null on the middle itself, or with no book at all. Every column of the row means the same: the size,
 * the price and the person's orders stand on one row.
 */
export function clickSide(price: number, top: Top, _column?: Column): DomSide | null {
  const { bid, ask } = top;
  if (!positive(price) || (bid === null && ask === null)) return null;
  if (bid !== null && price <= bid) return "buy";
  if (ask !== null && price >= ask) return "sell";
  if (ask === null) return "sell";
  if (bid === null) return "buy";
  const mid = (bid + ask) / 2;
  /* The middle within a float's noise: 3050.15 is the middle of 3050.1 and 3050.2 whatever the last bit says. */
  if (Math.abs(price - mid) <= Math.abs(mid) * 1e-12) return null;
  return price < mid ? "buy" : "sell";
}

export type ProRefusal =
  /** No book yet. */
  | "NO_BOOK"
  /** The socket is down: nothing of the book is known now. */
  | "DOWN"
  /** The subscription went silent past the limit. */
  | "STALE"
  /** A press on the middle of the spread: no side. */
  | "NO_SIDE"
  /** No price to place at (an empty side at the market). */
  | "NO_PRICE"
  /** The size is under the lot or Hyperliquid's $10 once cut. */
  | "MINIMUM"
  /** A limit there would take at once. */
  | "CROSSES"
  /** A stop at or inside the market would fire at once. */
  | "AT_MARKET"
  /** Spot has no stops on Hyperliquid. */
  | "SPOT_STOP"
  /** Spot cannot go short: nothing to reverse into. */
  | "SPOT_REVERSE"
  /** No position to close or reverse. */
  | "NO_POSITION"
  /** A drop on the order's own row. */
  | "SAME"
  /** A take-profit moves where it was set (the ticket, the chart): the book moves stops and stop-losses. */
  | "TP_MOVE"
  /** Nothing of the person's rests there. */
  | "NOTHING";

export type ProBook = Readonly<Top & { fresh: Fresh }>;

/** Why the book cannot be traded from now; null — it can. */
export function bookRefusal(book: ProBook | null): "NO_BOOK" | "DOWN" | "STALE" | null {
  if (!book || book.fresh.state === "none") return "NO_BOOK";
  if (book.fresh.state === "down") return "DOWN";
  return book.fresh.state === "stale" ? "STALE" : null;
}

export type ProMarket = Readonly<{ kind: ProKind; szDecimals: number }>;

export type ProPlan =
  | Readonly<{ kind: "limit"; side: DomSide; price: string; size: string; usd: number; reduceOnly?: boolean }>
  | Readonly<{ kind: "market"; side: DomSide; price: number; size: string; usd: number; reduceOnly: boolean }>
  | Readonly<{ kind: "stop"; side: DomSide; trigger: string; size: string; usd: number; reduceOnly: boolean; exit?: "sl" | "tp" }>
  | Readonly<{ kind: "refuse"; reason: ProRefusal }>;

const refuse = (reason: ProRefusal): ProPlan => ({ kind: "refuse", reason });

/** Whether a limit at `price` on `side` would take at once against the best prices. */
export function crosses(side: DomSide, price: number, top: Top): boolean {
  return side === "buy" ? top.ask !== null && price >= top.ask : top.bid !== null && price <= top.bid;
}

/**
 * A left press on a row: a post-only limit at the row's price on the side it means, or with Shift an order at the market
 * on that side, of the quick size. Refused from a book that is not fresh, on the spread's middle, where the limit would
 * take, or under the minimum.
 */
export function clickPlan(input: Readonly<{ price: number; column: Column; shift: boolean; book: ProBook | null; quick: QuickSize; market: ProMarket }>): ProPlan {
  const stale = bookRefusal(input.book);
  if (stale) return refuse(stale);
  const book = input.book as ProBook;
  const side = clickSide(input.price, book, input.column);
  if (!side) return refuse(book.bid === null && book.ask === null ? "NO_BOOK" : "NO_SIDE");
  const { kind, szDecimals } = input.market;
  if (input.shift) {
    /* At the market the order meets the other side's best: that is what its size is counted at. */
    const meets = side === "buy" ? book.ask : book.bid;
    if (!positive(meets)) return refuse("NO_PRICE");
    const sized = sizeAt(input.quick, meets, szDecimals);
    return sized ? { kind: "market", side, price: meets, size: sized.size, usd: sized.usd, reduceOnly: false } : refuse("MINIMUM");
  }
  if (!positive(input.price)) return refuse("NO_PRICE");
  /* Never more than the row: a buy rounds down, a sale up — and a post-only limit never names the other side. */
  const on = priceOnTick(input.price, kind, szDecimals, side === "buy" ? "down" : "up");
  if (!positive(on)) return refuse("NO_PRICE");
  if (crosses(side, on, book)) return refuse("CROSSES");
  const sized = sizeAt(input.quick, on, szDecimals);
  if (!sized) return refuse("MINIMUM");
  return { kind: "limit", side, price: priceText(on, kind, szDecimals), size: sized.size, usd: sized.usd };
}

/** A position as the ladder reads it: coins (above zero long, under short), its entry, and the funding paid since it opened. */
export type ProPosition = DomPosition;

/**
 * A middle press on a row: a stop at the market with its trigger at the row's price — over the ask a buy stop, under the
 * bid a sale stop. A stop against the person's position closes the whole of it (reduce-only); else it opens the quick
 * size. Refused on spot, from a book that is not fresh, and at or inside the market (it would fire at once).
 */
export function stopPlan(input: Readonly<{ price: number; book: ProBook | null; quick: QuickSize; market: ProMarket; position: ProPosition | null }>): ProPlan {
  const { kind, szDecimals } = input.market;
  if (kind === "spot") return refuse("SPOT_STOP");
  const stale = bookRefusal(input.book);
  if (stale) return refuse(stale);
  const book = input.book as ProBook;
  if (!positive(input.price)) return refuse("NO_PRICE");
  const side: DomSide | null = book.ask !== null && input.price > book.ask ? "buy" : book.bid !== null && input.price < book.bid ? "sell" : null;
  if (!side) return refuse("AT_MARKET");
  const trigger = priceOnTick(input.price, kind, szDecimals, side === "buy" ? "up" : "down");
  const held = input.position?.size ?? 0;
  const closes = (side === "sell" && held > 0) || (side === "buy" && held < 0);
  if (closes) {
    const size = wireSize(Math.abs(held), szDecimals);
    if (!(Number(size) > 0)) return refuse("MINIMUM");
    return { kind: "stop", side, trigger: priceText(trigger, kind, szDecimals), size, usd: Number(size) * trigger, reduceOnly: true };
  }
  const sized = sizeAt(input.quick, trigger, szDecimals);
  if (!sized) return refuse("MINIMUM");
  return { kind: "stop", side, trigger: priceText(trigger, kind, szDecimals), size: sized.size, usd: sized.usd, reduceOnly: false };
}

export type ProMove = Readonly<{ kind: "move"; oid: number; price: string }> | Readonly<{ kind: "refuse"; reason: ProRefusal }>;

/** The person's resting order dragged from its row to the row at `to`: moved there, unless it would take or the book is old. */
export function movePlan(input: Readonly<{ order: Readonly<{ oid: number; side: DomSide; price: number }>; to: number; step: Step; book: ProBook | null; market: ProMarket }>): ProMove {
  const { order, to, step } = input;
  const { kind, szDecimals } = input.market;
  if (!positive(to)) return { kind: "refuse", reason: "NO_PRICE" };
  if (rowOf(to, step, order.side) === rowOf(order.price, step, order.side)) return { kind: "refuse", reason: "SAME" };
  const stale = bookRefusal(input.book);
  if (stale) return { kind: "refuse", reason: stale };
  const on = priceOnTick(to, kind, szDecimals, order.side === "buy" ? "down" : "up");
  if (crosses(order.side, on, input.book as ProBook)) return { kind: "refuse", reason: "CROSSES" };
  return { kind: "move", oid: order.oid, price: priceText(on, kind, szDecimals) };
}

/** A working size past this many dollars is kept only on a second yes: a slip of the keys never becomes a click's size. */
export const SIZE_ASK_USD = 10_000;

/** A stop of the person's as a drag moves it: its side, kind, trigger, coins and whether it only reduces. */
export type MovedStop = Readonly<{ side: DomSide; kind: "stop" | "tp" | "sl"; trigger: number; size: number; reduceOnly: boolean }>;

/**
 * A stop, stop-loss or take-profit dragged from its row to the row at `to`: the same order — side, kind, coins,
 * reduce-only — with its trigger at the new row. For a take-profit (`kind === "tp"`), the profit side of the market is
 * checked (sell TP above ask, buy TP below bid); for stops and stop-losses, the breakout/loss side is checked (buy stop
 * above ask, sell stop below bid). Refused on its own row, from an old book, at or inside the market, or on spot.
 */
export function stopMovePlan(input: Readonly<{ stop: MovedStop; to: number; step: Step; book: ProBook | null; market: ProMarket }>): ProPlan {
  const { stop, to, step } = input;
  const { kind, szDecimals } = input.market;
  if (kind === "spot") return refuse("SPOT_STOP");
  if (!positive(to)) return refuse("NO_PRICE");
  const isTp = stop.kind === "tp";
  const roundSide: DomSide = isTp ? stop.side : stop.side === "buy" ? "sell" : "buy";
  if (rowOf(to, step, roundSide) === rowOf(stop.trigger, step, roundSide)) return refuse("SAME");
  const stale = bookRefusal(input.book);
  if (stale) return refuse(stale);
  const book = input.book as ProBook;
  const beyond = isTp
    ? stop.side === "sell"
      ? book.ask !== null && to > book.ask
      : book.bid !== null && to < book.bid
    : stop.side === "buy"
      ? book.ask !== null && to > book.ask
      : book.bid !== null && to < book.bid;
  if (!beyond) return refuse("AT_MARKET");
  const roundDir = isTp ? (stop.side === "sell" ? "up" : "down") : stop.side === "buy" ? "up" : "down";
  const trigger = priceOnTick(to, kind, szDecimals, roundDir);
  if (!positive(trigger)) return refuse("NO_PRICE");
  const size = wireSize(stop.size, szDecimals);
  if (!(Number(size) > 0)) return refuse("MINIMUM");
  return {
    kind: "stop",
    side: stop.side,
    trigger: priceText(trigger, kind, szDecimals),
    size,
    usd: Number(size) * trigger,
    reduceOnly: isTp ? true : stop.reduceOnly,
    ...(isTp ? { exit: "tp" as const } : stop.kind === "sl" ? { exit: "sl" as const } : {}),
  };
}

/** Projected position PnL at a target ladder price (for live TP/SL/limit drag preview on the DOM). */
export function dragPnlPreview(input: Readonly<{ positionSize: number; entryPrice: number | null; targetPrice: number }>): Readonly<{ usd: number; pct: number }> | null {
  const { positionSize, entryPrice, targetPrice } = input;
  if (!Number.isFinite(positionSize) || positionSize === 0 || !positive(entryPrice) || !positive(targetPrice)) return null;
  const usd = (targetPrice - entryPrice) * positionSize;
  const dir = positionSize > 0 ? 1 : -1;
  const pct = ((targetPrice - entryPrice) / entryPrice) * 100 * dir;
  return { usd, pct };
}

/** The whole position closed at the market: the other side, reduce-only, every coin of it. */
export function closePlan(position: ProPosition | null, book: ProBook | null, market: ProMarket): ProPlan {
  if (!position || position.size === 0) return refuse("NO_POSITION");
  const side: DomSide = position.size > 0 ? "sell" : "buy";
  const meets = side === "buy" ? book?.ask : book?.bid;
  const size = wireSize(Math.abs(position.size), market.szDecimals);
  if (!(Number(size) > 0)) return refuse("MINIMUM");
  /* A way out: an old book does not stop it — the venue's own slippage cap does. */
  return { kind: "market", side, price: positive(meets) ? meets : (position.entry ?? 0), size, usd: Number(size) * (positive(meets) ? meets : (position.entry ?? 0)), reduceOnly: true };
}

/** The position turned over at the market: twice its coins on the other side — out of it and into the same size the other way. Perpetuals only. */
export function reversePlan(position: ProPosition | null, book: ProBook | null, market: ProMarket): ProPlan {
  if (market.kind === "spot") return refuse("SPOT_REVERSE");
  if (!position || position.size === 0) return refuse("NO_POSITION");
  const stale = bookRefusal(book);
  if (stale) return refuse(stale);
  const side: DomSide = position.size > 0 ? "sell" : "buy";
  const meets = side === "buy" ? (book as ProBook).ask : (book as ProBook).bid;
  if (!positive(meets)) return refuse("NO_PRICE");
  const size = wireSize(Math.abs(position.size) * 2, market.szDecimals);
  const usd = Number(size) * meets;
  /* Twice the position at the market: under the lot or Hyperliquid's $10 it is refused here, never sent to be refused. */
  if (!(Number(size) > 0) || usd < MIN_ORDER_USD - 1e-9) return refuse("MINIMUM");
  return { kind: "market", side, price: meets, size, usd, reduceOnly: false };
}

/* ---------------------------------------------------------------- where the person stands -- */

/** What the position makes or loses if closed now at the market: the ticks it moved and dollars after the closing fee and funding paid. */
export function positionResult(position: ProPosition | null, top: Top, tick: number, exitRate: number): Readonly<{ ticks: number; usd: number; at: number }> | null {
  if (!position || position.size === 0 || !positive(position.entry) || !positive(tick)) return null;
  /* A long closes into the bid, a short into the ask: the price it would really get. */
  const at = position.size > 0 ? top.bid : top.ask;
  if (!positive(at)) return null;
  const usd = domPnl(position, at, exitRate);
  if (usd === null) return null;
  const moved = position.size > 0 ? at - position.entry : position.entry - at;
  return { ticks: Math.round(moved / tick), usd, at };
}

/* ---------------------------------------------------------------- densities -- */

export type DensityRule = Readonly<{ mode: "usd"; usd: number }> | Readonly<{ mode: "avg"; times: number }>;
export const DENSITY_DEFAULT: DensityRule = { mode: "avg", times: 5 };

/** The dollars a level must hold to be a density: the rule's own, or a multiple of the average level's worth on both sides. */
export function densityThreshold(levels: readonly Level[], rule: DensityRule): number | null {
  if (rule.mode === "usd") return positive(rule.usd) ? rule.usd : null;
  if (!positive(rule.times)) return null;
  let sum = 0;
  let count = 0;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    sum += level.price * level.size;
    count += 1;
  }
  return count > 0 ? (sum / count) * rule.times : null;
}

/** The rows of a grouped side whose worth at the row's price reaches the threshold. */
export function densityRows(rows: Rows, step: Step, threshold: number | null): Set<number> {
  const found = new Set<number>();
  if (threshold === null || !(threshold > 0)) return found;
  for (const [key, size] of rows) if (size * rowPrice(key, step) >= threshold) found.add(key);
  return found;
}

/**
 * What became a density and what stopped being one, with a hold against flicker: a row counts as appeared once it has
 * stood `holdMs` and as gone once it has been away `holdMs`. `state` carries what was announced and since when each row
 * has stood or been away; the caller keeps it between calls.
 */
export type DensityTrack = Readonly<{ announced: ReadonlySet<number>; since: ReadonlyMap<number, number>; away: ReadonlyMap<number, number> }>;
export const DENSITY_HOLD_MS = 600;
export const NO_TRACK: DensityTrack = { announced: new Set(), since: new Map(), away: new Map() };

export function trackDensities(track: DensityTrack, now: ReadonlySet<number>, at: number, holdMs: number = DENSITY_HOLD_MS): Readonly<{ track: DensityTrack; appeared: number[]; gone: number[] }> {
  const announced = new Set(track.announced);
  const since = new Map<number, number>();
  const away = new Map<number, number>();
  const appeared: number[] = [];
  const gone: number[] = [];
  for (const key of now) {
    const from = track.since.get(key) ?? at;
    since.set(key, from);
    if (!announced.has(key) && at - from >= holdMs) {
      announced.add(key);
      appeared.push(key);
    }
  }
  for (const key of track.announced) {
    if (now.has(key)) continue;
    const from = track.away.get(key) ?? at;
    if (at - from >= holdMs) {
      announced.delete(key);
      gone.push(key);
    } else away.set(key, from);
  }
  return { track: { announced, since, away }, appeared, gone };
}

/**
 * The signal of a large order: whether the book calls out a density that has just appeared — on its row and in
 * the window's line, with a sound only where the person turned the sound on — the dollars that call for it (none: every
 * density the rule lights) and how near the price it must stand, in percent of the price.
 */
export type DensitySignal = Readonly<{ on: boolean; usd: number | null; withinPct: number }>;
export const SIGNAL_WITHIN = [0.25, 0.5, 1, 2, 5] as const;
export const SIGNAL_DEFAULT: DensitySignal = { on: true, usd: null, withinPct: 1 };
/** The most a signal's dollars may be: a level worth more than this is a level of every book. */
export const SIGNAL_MAX_USD = 1e9;

/** A density the signal calls out: its row, side, worth in dollars and distance from the price, percent. */
export type DensityCall = Readonly<{ key: number; side: DomSide; usd: number; pct: number }>;

/**
 * Of the rows that have just become densities (`trackDensities`' `appeared`), those the signal calls out: worth at least
 * its dollars (the density rule's threshold when it names none), within its distance of the middle of the book — the
 * largest first. Nothing while the signal is off or the book has no middle.
 */
export function densityCalls(input: Readonly<{ appeared: readonly number[]; bids: Rows; asks: Rows; step: Step; mid: number | null; signal: DensitySignal; threshold: number | null }>): DensityCall[] {
  const { signal, mid } = input;
  if (!signal.on || !positive(mid)) return [];
  const floor = signal.usd ?? input.threshold;
  if (!positive(floor)) return [];
  const out: DensityCall[] = [];
  for (const key of input.appeared) {
    const side: DomSide | null = input.bids.has(key) ? "buy" : input.asks.has(key) ? "sell" : null;
    if (!side) continue;
    const price = rowPrice(key, input.step);
    const usd = (side === "buy" ? input.bids.get(key)! : input.asks.get(key)!) * price;
    const pct = (Math.abs(price - mid) / mid) * 100;
    if (usd >= floor && pct <= signal.withinPct + 1e-12) out.push({ key, side, usd, pct });
  }
  return out.sort((a, b) => b.usd - a.usd);
}

/* ---------------------------------------------------------------- the prints -- */

export type Traded = Readonly<{ buy: number; sell: number }>;

/** Prints kept by fine key, regrouped at a step: each row's bought and sold coins. */
export function tradedRows(fine: ReadonlyMap<number, Traded>, decimals: number, step: Step): Map<number, Traded> {
  const rows = new Map<number, { buy: number; sell: number }>();
  for (const [key, traded] of fine) {
    if (traded.buy > 0) {
      const row = rowOfFine(key, decimals, step, "buy");
      const seen = rows.get(row) ?? { buy: 0, sell: 0 };
      seen.buy += traded.buy;
      rows.set(row, seen);
    }
    if (traded.sell > 0) {
      const row = rowOfFine(key, decimals, step, "sell");
      const seen = rows.get(row) ?? { buy: 0, sell: 0 };
      seen.sell += traded.sell;
      rows.set(row, seen);
    }
  }
  return rows;
}

/* ---------------------------------------------------------------- the person's orders -- */

export type ProOrder = Readonly<{ oid: number; side: DomSide; price: number; size: number }>;
export type ProMine = Readonly<{ buy: number; sell: number; buyOids: readonly number[]; sellOids: readonly number[] }>;

/** The person's resting limits by row of the step: a buy on the step at or under its price, a sale at or over it. */
export function mineRows(orders: readonly ProOrder[], step: Step): Map<number, ProMine> {
  const rows = new Map<number, ProMine>();
  for (const order of orders) {
    if (!positive(order.price) || !positive(order.size)) continue;
    const key = rowOf(order.price, step, order.side);
    const seen = rows.get(key) ?? { buy: 0, sell: 0, buyOids: [], sellOids: [] };
    rows.set(key, order.side === "buy" ? { ...seen, buy: seen.buy + order.size, buyOids: [...seen.buyOids, order.oid] } : { ...seen, sell: seen.sell + order.size, sellOids: [...seen.sellOids, order.oid] });
  }
  return rows;
}

/** A stop of the person's on a row, as its chip says it. */
export type RowStop = Readonly<{ oid: number; kind: "stop" | "tp" | "sl"; side: DomSide }>;

/**
 * The one chip the orders' margin shows on a row, and the only thing a press on it acts on: the row's buys first, then
 * its sales, then its stops one by one in their order — `more` when the row holds anything besides. A limit chip is
 * every limit of its side on the row (a drag moves them, a click cancels them); a stop chip is that one stop (a click
 * cancels it alone). Nothing else on the row is touched: a stop under a limit stays.
 */
export type RowChip = Readonly<{ kind: "limit"; side: DomSide; oids: readonly number[]; more: boolean } | { kind: "stop"; stop: RowStop; more: boolean }>;

export function rowChip(mine: ProMine | undefined, stops: readonly RowStop[]): RowChip | null {
  const buys = mine?.buyOids ?? [];
  const sells = mine?.sellOids ?? [];
  const count = (buys.length ? 1 : 0) + (sells.length ? 1 : 0) + stops.length;
  if (buys.length) return { kind: "limit", side: "buy", oids: buys, more: count > 1 };
  if (sells.length) return { kind: "limit", side: "sell", oids: sells, more: count > 1 };
  if (stops[0]) return { kind: "stop", stop: stops[0], more: count > 1 };
  return null;
}

/**
 * What a right press on a row cancels: the person's limits on the side named, or on both sides with none named — never
 * a stop: a stop-loss under a row of limits keeps guarding the position; a stop goes only by a click on its own chip.
 */
export function cancelOids(mine: ProMine | undefined, side: DomSide | null): readonly number[] {
  if (!mine) return [];
  if (side === "buy") return mine.buyOids;
  if (side === "sell") return mine.sellOids;
  return [...mine.buyOids, ...mine.sellOids];
}

/** The distance from the market to a row: percent of the price and whole ticks, above zero over it. */
export function distance(price: number, market: number | null, tick: number): Readonly<{ pct: number; ticks: number }> | null {
  if (!positive(price) || !positive(market) || !positive(tick)) return null;
  return { pct: ((price - market) / market) * 100, ticks: Math.round((price - market) / tick) };
}
