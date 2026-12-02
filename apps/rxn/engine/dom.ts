/**
 * The trading ladder of the Scalp desk (the DOM): what a click, a drag and a held key on a row of prices do — decided
 * here, before anything goes, so the page, the stand on recorded data and `node --test` keep the same rules.
 *
 * Two schools of the mouse, the person's choice (`DomMouse`):
 * - **Button = side** (`button`, the default — CScalp, MetaScalp, Tiger, Bookmap): the left button buys, the right one
 *   sells, wherever on the row. A buy under the best ask rests a post-only limit at the row's price; at the best ask or
 *   over it, it takes at the market. A sell mirrors it: over the best bid it rests, at the best bid or under it, it takes
 *   (`domZone`, `domIntent`). The middle button (the wheel) cancels the person's orders on the row.
 * - **Column = side** (`column` — Insilico; the ladder's first school): a click in the buy column rests a post-only
 *   limit there, in the sell column a sell; Shift and a click goes at the market; the right button cancels. A limit
 *   that would take is refused, with the way that does take named (`CROSSES`: Shift).
 *
 * In both, a key held with the click: **V** — a stop order (a buy stop waits over the best ask, a sell stop under the
 * best bid; at the market once it fires); **C** — a take-profit or a stop-loss on the whole position at the row's price,
 * which one by where the row stands against the price (`domExit`). The person's own limit, take-profit and stop-loss
 * are dragged to move them (`domDrop`, `domExitDrop`).
 *
 * - **Nothing opens from an old book.** A ladder whose socket is down, or whose best prices are older than the limit for
 *   orders (a second on a perpetual), places and moves nothing: what the person saw is not the market now. The best prices
 *   come on every change, and a quiet top on a live socket is the same prices, not old ones; the depth past them comes
 *   slower, and its own age is said apart (`domFreshness`). A confirmation pressed later asks the book again
 *   (`domRecheck`). A cancel is a way out: no book, an old book, nothing stops it.
 * - **A press on the person's own is never an order.** Their limit, stop or exit under the press waits to be dragged; let
 *   go where it began, it does nothing; a drag ends on a row of its own ladder only (`domPressAct`, `domRelease`).
 * - **Said as it is.** A silence is «may have gone», never «not sent»; a part filled is a part; a close or a reverse is done
 *   once the account read after it says so (`domVerdict`, `domRunClose`, `domRunReverse`).
 * - **One gesture, one order.** A second press of the same row and side within `DOM_REPEAT_MS`, or while the first one's
 *   order is still on its way, places nothing: a double click, a bounce of the button, a held key send one order.
 * - **A click is a small order.** Its size is one of the five working volumes (`domVolumeSize`), in dollars or in coins,
 *   never over the ceiling the person set for one click (`CAP`).
 * - **The address's requests.** Hyperliquid lets an address send one request per dollar it ever traded, plus 10 000;
 *   the desk counts what is left and warns before it runs out (`domBudget`), and keeps the last ones for the way out.
 *
 * Where the person stands is drawn from the same numbers: their resting orders on the row of their price at the
 * ladder's step (a buy on the step under it, a sell on the step over it — as the venue groups them), the entry, the
 * liquidation, the take-profit and the stop, what closing the whole position at each row would make or lose after the
 * closing fee and the funding paid, and how far each row is from the best price (`domRuler`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly, and it reaches nothing of signing (the page
 * imports it).
 */

import { MIN_ORDER_USD, wireSize } from "./market.ts";

export type DomSide = "buy" | "sell";

/** The book as the ladder drew it at the moment of the press. */
export type DomBook = Readonly<{
  /** The best bid and ask; null where a side is empty. */
  bid: number | null;
  ask: number | null;
  /** How old the book is now, ms; null before the first one. */
  ageMs: number | null;
  /** The limit for orders: older than this, nothing is placed or moved from it. */
  limitMs: number;
  /** A live market's book: not a demo, a delay or a gap. */
  live: boolean;
}>;

/** A perpetual's book older than this places nothing (the desk's keys keep the same second). */
export const DOM_LIMIT_MS = 1_000;

/** A second press of the same row and side this soon is the same gesture. */
export const DOM_REPEAT_MS = 400;

/** The ladder's sizes in dollars, a click each; the person picks one. */
export const DOM_SIZES: readonly number[] = [50, 100, 250, 500, 1_000, 2_500];
export const DOM_SIZE_DEFAULT = 100;
/** The largest size a person may type for the ladder, in dollars: a click is a small order, not a whole account. */
export const DOM_SIZE_MAX = 1_000_000;

export type DomRefusal =
  /** No live book under the ladder. */
  | "NO_BOOK"
  /** The book is older than the limit for orders. */
  | "STALE"
  /** A limit there would take at once: Shift is the way to take. */
  | "CROSSES"
  /** No price to place at (an empty side at the market). */
  | "NO_PRICE"
  /** The size is under Hyperliquid's smallest order once cut to the market's lot. */
  | "MINIMUM"
  /** The same row and side pressed again within the gesture, or while its order is on its way. */
  | "REPEAT"
  /** A drop on the order's own row. */
  | "SAME"
  /** Nothing of the person's rests there. */
  | "NOTHING"
  /** A stop on the wrong side of the price: a buy stop waits over the best ask, a sell stop under the best bid. */
  | "STOP_SIDE"
  /** More than the ceiling the person set for one click. */
  | "CAP"
  /** The address's requests are down to the ones kept for the way out. */
  | "BUDGET"
  /** A take-profit or a stop-loss asks for a position on this market. */
  | "NO_POSITION"
  /** A take-profit or a stop-loss at the price itself, between the best bid and the best ask. */
  | "AT_PRICE"
  /** A stop-loss at or past the liquidation: the position would be gone before it fires. */
  | "PAST_LIQUIDATION"
  /** The market's lot is not known yet: its list has not come. */
  | "NO_MARKET";

/** A click's order: a post-only limit at the row, an order at the market, or a stop at the row's price (its trigger). */
export type DomHow = "limit" | "market" | "stop";
export type DomPlace = Readonly<{ kind: DomHow; side: DomSide; price: number; size: string }>;
export type DomPlan = DomPlace | Readonly<{ kind: "refuse"; reason: DomRefusal }>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Why the book under the ladder cannot be traded from now; null — it can. */
export function bookRefusal(book: DomBook | null): "NO_BOOK" | "STALE" | null {
  if (!book || !book.live || book.ageMs === null || !Number.isFinite(book.ageMs)) return "NO_BOOK";
  return book.ageMs > book.limitMs ? "STALE" : null;
}

/** Coins worth `usd` at `price`, cut to the market's lot; null under Hyperliquid's $10 once cut. */
export function domSize(usd: number, price: number, szDecimals: number): string | null {
  if (!positive(usd) || !positive(price) || !Number.isInteger(szDecimals) || szDecimals < 0) return null;
  const size = wireSize(usd / price, szDecimals);
  return Number(size) > 0 && Number(size) * price >= MIN_ORDER_USD ? size : null;
}

/** A size the device kept: one the ladder offers or a typed one from $10 to the ceiling, whole dollars; the default else. */
export function domSizeOf(raw: unknown): number {
  const value = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : Number.NaN;
  if (!Number.isFinite(value)) return DOM_SIZE_DEFAULT;
  const whole = Math.round(value);
  return whole >= MIN_ORDER_USD && whole <= DOM_SIZE_MAX ? whole : DOM_SIZE_DEFAULT;
}

/** Whether a limit at `price` on `side` would take at once against the best prices. */
export function crosses(side: DomSide, price: number, book: Pick<DomBook, "bid" | "ask">): boolean {
  return side === "buy" ? book.ask !== null && price >= book.ask : book.bid !== null && price <= book.bid;
}

/**
 * A click on a side of a row in the column school: a post-only limit at the row's price, or with Shift an order at the
 * market on that side, worth `usd`. Refused from a book that is not live or too old, where the limit would take, or
 * under the minimum.
 */
export function domClick(input: Readonly<{ side: DomSide; price: number; shift: boolean; book: DomBook | null; usd: number; szDecimals: number }>): DomPlan {
  return domOrder({ side: input.side, how: input.shift ? "market" : "limit", price: input.price, book: input.book, volume: { unit: "usd", amount: input.usd }, szDecimals: input.szDecimals });
}

export type DomMove = Readonly<{ kind: "move"; oid: number; price: number }> | Readonly<{ kind: "refuse"; reason: DomRefusal }>;

/** A resting order of the person's dragged from its price to `to`: moved there, unless it would take or the book is old. */
export function domDrop(input: Readonly<{ order: Readonly<{ oid: number; side: DomSide; price: number }>; to: number; book: DomBook | null; step: number; budget?: DomBudget | null }>): DomMove {
  const { order, to } = input;
  if (!positive(to)) return { kind: "refuse", reason: "NO_PRICE" };
  if (rowKey(to, input.step) === domOrderRow(order.side, order.price, input.step)) return { kind: "refuse", reason: "SAME" };
  const stale = bookRefusal(input.book);
  if (stale) return { kind: "refuse", reason: stale };
  if (input.budget?.tone === "out") return { kind: "refuse", reason: "BUDGET" };
  if (crosses(order.side, to, input.book as DomBook)) return { kind: "refuse", reason: "CROSSES" };
  return { kind: "move", oid: order.oid, price: to };
}

/* ---------------------------------------------------- the two schools of the mouse -- */

/** How the mouse trades: the button picks the side (`button`), or the column does (`column`). */
export type DomMouse = "button" | "column";
export const DOM_MOUSES: readonly DomMouse[] = ["button", "column"];
/** The school a scalper from CScalp, MetaScalp or Tiger already has in the hand. */
export const DOM_MOUSE_DEFAULT: DomMouse = "button";

/** A school the device kept; null — never chosen (the desk asks on the first visit). */
export function domMouseOf(raw: unknown): DomMouse | null {
  return raw === "button" || raw === "column" ? raw : null;
}

export type DomButton = "left" | "right" | "middle";
/** What a key held with the click makes of it: a stop order (V), or a take-profit or a stop-loss on the position (C). */
export type DomHeld = "stop" | "exit" | null;

/** Where a row stands against the best prices: under the best ask and over the best bid is `inside`. */
export type DomZone = "below" | "inside" | "above";

/**
 * A row against the book: `above` — at the best ask or over it (a buy there takes), `below` — at the best bid or under it
 * (a sell there takes), `inside` — between them. An empty side takes nothing: with no ask nothing is `above`.
 */
export function domZone(price: number, book: Pick<DomBook, "bid" | "ask">): DomZone {
  if (book.ask !== null && price >= book.ask) return "above";
  if (book.bid !== null && price <= book.bid) return "below";
  return "inside";
}

export type DomGesture = Readonly<{
  mouse: DomMouse;
  button: DomButton;
  /** The column pressed: the buy or the sell side of the row; null — its price. */
  column: DomSide | null;
  price: number;
  shift: boolean;
  held: DomHeld;
}>;

export type DomIntent =
  | Readonly<{ act: "order"; side: DomSide; how: DomHow; price: number }>
  | Readonly<{ act: "exit"; price: number }>
  | Readonly<{ act: "cancel"; side: DomSide | null }>
  | Readonly<{ act: "none" }>;

/**
 * What a press on a row asks for, by the person's school: an order (its side and kind), a take-profit or stop-loss on
 * the position, a cancel, or nothing. The book is read for the zone only: whether the order may go is `domOrder`'s.
 *
 * - The middle button cancels in both schools: the row's side in the column school, both sides on the price or in the
 *   button school.
 * - C held: a take-profit or a stop-loss at the row, by the left or the right button alike.
 * - Button school: left buys, right sells; V held — a stop; else under the best ask a buy rests and at it or over it
 *   takes, over the best bid a sell rests and at it or under it takes.
 * - Column school: the right button cancels; the left one on a column buys or sells there — V held a stop, Shift at the
 *   market, else a post-only limit; on the price itself it does nothing.
 */
export function domIntent(gesture: DomGesture, book: Pick<DomBook, "bid" | "ask">): DomIntent {
  const { button, column, price } = gesture;
  if (button === "middle") return { act: "cancel", side: gesture.mouse === "column" ? column : null };
  if (gesture.held === "exit") return { act: "exit", price };
  if (gesture.mouse === "button") {
    const side: DomSide = button === "left" ? "buy" : "sell";
    if (gesture.held === "stop") return { act: "order", side, how: "stop", price };
    const zone = domZone(price, book);
    const takes = side === "buy" ? zone === "above" : zone === "below";
    return { act: "order", side, how: takes ? "market" : "limit", price };
  }
  if (button === "right") return { act: "cancel", side: column };
  if (column === null) return { act: "none" };
  return { act: "order", side: column, how: gesture.held === "stop" ? "stop" : gesture.shift ? "market" : "limit", price };
}

/* ---------------------------------------------------- working volumes -- */

/** A click's size: dollars, or coins of the market. */
export type DomUnit = "usd" | "coin";
export type DomVolume = Readonly<{ unit: DomUnit; amount: number }>;

/** The five working volumes in dollars a device starts with; a key each, 1 to 5. */
export const DOM_VOLUMES_USD: readonly number[] = [50, 100, 250, 500, 1_000];
export const DOM_VOLUME_COUNT = 5;
/** The volume a device starts on: $100, the ladder's first default. */
export const DOM_VOLUME_ACTIVE = 1;
/** The ceiling of one click a device starts with, in dollars: over it a click places nothing. */
export const DOM_CAP_DEFAULT = 2_500;

/** Coins for a volume at `price`, cut to the market's lot; null under Hyperliquid's $10 once cut. */
export function domVolumeSize(volume: DomVolume, price: number, szDecimals: number): string | null {
  if (volume.unit === "usd") return domSize(volume.amount, price, szDecimals);
  if (!positive(volume.amount) || !positive(price) || !Number.isInteger(szDecimals) || szDecimals < 0) return null;
  const size = wireSize(volume.amount, szDecimals);
  return Number(size) > 0 && Number(size) * price >= MIN_ORDER_USD ? size : null;
}

/** A number with two significant figures, rounded down, never under the lot. */
function niceCoins(value: number, szDecimals: number): number {
  if (!positive(value)) return 0;
  const magnitude = 10 ** Math.floor(Math.log10(value) - 1);
  const lot = 10 ** -szDecimals;
  const nice = Math.floor(value / magnitude + 1e-9) * magnitude;
  return Number(Math.max(lot, Math.floor(nice / lot + 1e-9) * lot).toFixed(szDecimals));
}

/** The dollar volumes as coins of a market at `price`, two significant figures each — where a device switches to coins. */
export function domCoinVolumes(usd: readonly number[], price: number, szDecimals: number): number[] {
  return usd.map((amount) => niceCoins(amount / price, szDecimals));
}

/** Five kept volumes, each a positive number no larger than the ceiling of a typed size; else the fallback. */
export function domVolumesOf(raw: unknown, fallback: readonly number[] = DOM_VOLUMES_USD): number[] {
  if (!Array.isArray(raw) || raw.length !== DOM_VOLUME_COUNT) return [...fallback];
  const out = raw.map((v) => (typeof v === "number" ? v : typeof v === "string" ? Number(v) : Number.NaN));
  return out.every((v) => Number.isFinite(v) && v > 0 && v <= DOM_SIZE_MAX) ? out : [...fallback];
}

/** A kept ceiling of one click: whole dollars from $10 to the largest typed size; the default else. */
export function domCapOf(raw: unknown): number {
  const value = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : Number.NaN;
  if (!Number.isFinite(value)) return DOM_CAP_DEFAULT;
  const whole = Math.round(value);
  return whole >= MIN_ORDER_USD && whole <= DOM_SIZE_MAX ? whole : DOM_CAP_DEFAULT;
}

/* ---------------------------------------------------- the address's requests -- */

/** Requests left under which the desk warns: a busy scalper spends a few hundred an hour moving orders. */
export const DOM_BUDGET_WARN = 2_000;
/** Requests a click never spends: kept for the Guard's moves, a close by hand and Panic. */
export const DOM_BUDGET_RESERVE = 200;

export type DomBudget = Readonly<{ left: number; tone: "ok" | "low" | "out" }>;

/**
 * What the address may still send, as Hyperliquid read it (`userRateLimit`: its cap — 10 000 and a request for each
 * dollar ever traded — what it used, what it holds in reserve) less what this page sent since that read; and the tone
 * the desk says it in: `low` under `DOM_BUDGET_WARN`, `out` at the reserve. Null — not read.
 */
export function domBudget(limit: Readonly<{ cap: number; used: number; surplus?: number }> | null, sentSince = 0): DomBudget | null {
  if (!limit || !Number.isFinite(limit.cap) || !Number.isFinite(limit.used)) return null;
  const left = Math.max(0, Math.floor(limit.cap + (limit.surplus ?? 0) - limit.used - Math.max(0, sentSince)));
  return { left, tone: left <= DOM_BUDGET_RESERVE ? "out" : left < DOM_BUDGET_WARN ? "low" : "ok" };
}

/* ---------------------------------------------------- an order from a press -- */

/**
 * The order a press asks for, or why not: a post-only limit at the row (refused where it would take), an order at the
 * market counted at the best price it meets, or a stop with the row's price as its trigger (a buy stop over the best ask,
 * a sell stop under the best bid). Its size is the working volume, at least Hyperliquid's $10 and at most the ceiling of
 * one click. Nothing from a book that is not live or too old, or once the address's requests are down to the reserve.
 */
export function domOrder(
  input: Readonly<{ side: DomSide; how: DomHow; price: number; book: DomBook | null; volume: DomVolume; szDecimals: number | null; capUsd?: number; budget?: DomBudget | null }>,
): DomPlan {
  const { side, how, price } = input;
  if (input.szDecimals === null || !Number.isInteger(input.szDecimals)) return { kind: "refuse", reason: "NO_MARKET" };
  const stale = bookRefusal(input.book);
  if (stale) return { kind: "refuse", reason: stale };
  if (input.budget?.tone === "out") return { kind: "refuse", reason: "BUDGET" };
  const book = input.book as DomBook;
  /* At the market the order meets the other side's best: that is what its size is counted at. */
  const at = how === "market" ? (side === "buy" ? book.ask : book.bid) : price;
  if (!positive(at)) return { kind: "refuse", reason: "NO_PRICE" };
  if (how === "limit" && crosses(side, at, book)) return { kind: "refuse", reason: "CROSSES" };
  if (how === "stop" && !(side === "buy" ? book.ask !== null && at > book.ask : book.bid !== null && at < book.bid)) return { kind: "refuse", reason: "STOP_SIDE" };
  const size = domVolumeSize(input.volume, at, input.szDecimals);
  if (!size) return { kind: "refuse", reason: "MINIMUM" };
  if (input.capUsd !== undefined && Number(size) * at > input.capUsd + 1e-9) return { kind: "refuse", reason: "CAP" };
  return { kind: how, side, price: at, size };
}

/** The best price of a side, where a key's post-only limit rests: a buy on the best bid, a sell on the best ask. */
export function domBestPrice(side: DomSide, book: Pick<DomBook, "bid" | "ask"> | null): number | null {
  const price = book ? (side === "buy" ? book.bid : book.ask) : null;
  return positive(price) ? price : null;
}

/**
 * The same order asked again as its confirmation is pressed: the book then, not the book of the click. Null — it may go;
 * a refusal — the book went old, a limit would now take, a stop now stands on the wrong side of the price.
 */
export function domRecheck(plan: DomPlace, book: DomBook | null): DomRefusal | null {
  const stale = bookRefusal(book);
  if (stale) return stale;
  const now = book as DomBook;
  if (plan.kind === "limit" && crosses(plan.side, plan.price, now)) return "CROSSES";
  if (plan.kind === "stop" && !(plan.side === "buy" ? now.ask !== null && plan.price > now.ask : now.bid !== null && plan.price < now.bid)) return "STOP_SIDE";
  return null;
}

/* ---------------------------------------------------- take-profit and stop-loss on the position -- */

export type DomExitPlan = Readonly<{ kind: "exit"; exit: "tp" | "sl"; price: number }>;

/**
 * C and a click at a row: a take-profit or a stop-loss on the whole position, at the row's price. Which one is where the
 * row stands against the price — over the best ask a long's take-profit and a short's stop, under the best bid a long's
 * stop and a short's take-profit; between them, nothing (it would fire at once). A stop at or past the liquidation is
 * refused. Which side of the price a row stands on is read from live prices only: after a drop of the socket the price
 * may have gone past the row, and a stop-loss set there from the old prices would fire at once — so a book that is not
 * live, or older than the limit for orders, sets nothing (the ticket's own take-profit and stop-loss stay a way).
 */
export function domExit(input: Readonly<{ price: number; position: DomPosition | null; book: DomBook | null }>): DomExitPlan | Readonly<{ kind: "refuse"; reason: DomRefusal }> {
  const { price, position, book } = input;
  if (!position || position.size === 0) return { kind: "refuse", reason: "NO_POSITION" };
  if (!book || (book.bid === null && book.ask === null)) return { kind: "refuse", reason: "NO_BOOK" };
  const stale = bookRefusal(book);
  if (stale) return { kind: "refuse", reason: stale };
  if (!positive(price)) return { kind: "refuse", reason: "NO_PRICE" };
  const over = book.ask !== null ? price > book.ask : price > (book.bid as number);
  const under = book.bid !== null ? price < book.bid : price < (book.ask as number);
  if (!over && !under) return { kind: "refuse", reason: "AT_PRICE" };
  const long = position.size > 0;
  const exit = over === long ? "tp" : "sl";
  if (exit === "sl" && positive(position.liquidation) && (long ? price <= position.liquidation : price >= position.liquidation)) return { kind: "refuse", reason: "PAST_LIQUIDATION" };
  return { kind: "exit", exit, price };
}

/**
 * The position's take-profit or stop-loss dragged to `to`: moved there, unless that is its own row, past the price (a
 * take-profit there would be a stop and fire at once — and the other way round), a stop past the liquidation, or the
 * prices are not live (`domExit`).
 */
export function domExitDrop(input: Readonly<{ exit: Readonly<{ kind: "tp" | "sl"; price: number }>; to: number; position: DomPosition | null; book: DomBook | null; step: number }>): Readonly<{ kind: "move"; price: number }> | Readonly<{ kind: "refuse"; reason: DomRefusal }> {
  if (!positive(input.to)) return { kind: "refuse", reason: "NO_PRICE" };
  if (rowKey(input.to, input.step) === rowKey(input.exit.price, input.step)) return { kind: "refuse", reason: "SAME" };
  const plan = domExit({ price: input.to, position: input.position, book: input.book });
  if (plan.kind === "refuse") return plan.reason === "AT_PRICE" ? { kind: "refuse", reason: "CROSSES" } : plan;
  if (plan.exit !== input.exit.kind) return { kind: "refuse", reason: "CROSSES" };
  return { kind: "move", price: input.to };
}

/* ---------------------------------------------------- the ladder as an instrument -- */

/**
 * How far a row is from the best price, signed: from the best ask for a row at it or over it, from the best bid at it
 * or under it, from the middle inside the spread — in the quote currency and in percent of that best price.
 */
export function domRuler(price: number, book: Pick<DomBook, "bid" | "ask">): Readonly<{ delta: number; pct: number }> | null {
  if (!positive(price)) return null;
  const { bid, ask } = book;
  const from = ask !== null && price >= ask ? ask : bid !== null && price <= bid ? bid : bid !== null && ask !== null ? (bid + ask) / 2 : (ask ?? bid);
  if (!positive(from)) return null;
  const delta = price - from;
  return { delta, pct: (delta / from) * 100 };
}

/** A row's density by the two thresholds in dollars: 0 — under the first, 1 — the first, 2 — the second. */
export function domDensity(worth: number | null | undefined, thresholds: readonly [number, number] | null): 0 | 1 | 2 {
  if (!positive(worth) || !thresholds) return 0;
  if (positive(thresholds[1]) && worth >= thresholds[1]) return 2;
  return positive(thresholds[0]) && worth >= thresholds[0] ? 1 : 0;
}

/** A round number of dollars at or under `value`: 1, 2, 2.5 or 5 of its power of ten. */
function niceUsd(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value));
  const lead = value / power;
  return (lead >= 5 ? 5 : lead >= 2.5 ? 2.5 : lead >= 2 ? 2 : 1) * power;
}

/**
 * The two density thresholds a market starts with, from its own book: five and twenty times the middle row's worth,
 * rounded down to a round number of dollars — a large order of this market, not of another. Null under three rows.
 */
export function domDensityAuto(worths: readonly number[]): [number, number] | null {
  const rows = worths.filter(positive).sort((a, b) => a - b);
  if (rows.length < 3) return null;
  const median = rows[Math.floor(rows.length / 2)]!;
  return [niceUsd(median * 5), niceUsd(median * 20)];
}

/** Kept thresholds: two positive numbers, the second over the first; null else. */
export function domDensityOf(raw: unknown): [number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const [low, high] = raw.map((v) => (typeof v === "number" ? v : Number.NaN));
  return positive(low) && positive(high) && high > low ? [low, high] : null;
}

/* ---------------------------------------------------- one gesture -- */

export type DomPress = Readonly<{ key: string; at: number }>;

/**
 * The press's key: a side of a row, and what it places — a limit, an order at the market and a stop are three gestures.
 * `how` as a boolean is the column school's Shift (true — at the market). An order at the market takes the best price
 * whatever row was pressed: its key is its side alone, so two presses on neighbouring rows past the spread are one.
 */
export const pressKey = (side: DomSide, price: number, how: boolean | DomHow): string => {
  const kind = how === true || how === "market" ? "m" : how === "stop" ? "s" : "l";
  return kind === "m" ? `m:${side}` : `${kind}:${side}:${price}`;
};

/**
 * Whether a press is the one before it again: the same row and side within `DOM_REPEAT_MS`, or while that press's
 * order is still on its way (`flying` — the keys of presses not yet answered).
 */
export function isRepeat(last: DomPress | null, key: string, at: number, flying: ReadonlySet<string> = new Set()): boolean {
  if (flying.has(key)) return true;
  return last !== null && last.key === key && at - last.at >= 0 && at - last.at < DOM_REPEAT_MS;
}

/* ---------------------------------------------------- where the person stands -- */

/** A row's key at a step: what an order and a row of the same bucket share. */
export function rowKey(price: number, step: number): number {
  return step > 0 ? Math.round(price / step) : price;
}

/**
 * The row a resting limit stands on at a step: a buy on the step at or under its price, a sell on the step at or over it
 * — as the venue groups its book. The one rule for where it is drawn and where a drop of it is «its own row».
 */
export function domOrderRow(side: DomSide, price: number, step: number): number {
  if (!(step > 0)) return price;
  return side === "buy" ? Math.floor(price / step + 1e-9) : Math.ceil(price / step - 1e-9);
}

/** A resting order of the person's: a limit at its price, or a stop entry at its trigger (`kind: "stop"`). */
export type DomOrder = Readonly<{ oid: number; side: DomSide; price: number; size: number; kind?: "limit" | "stop" }>;
export type DomStops = Readonly<{ buy: number; sell: number; buyOids: readonly number[]; sellOids: readonly number[] }>;
export type DomMine = Readonly<{ buy: number; sell: number; buyOids: readonly number[]; sellOids: readonly number[]; stops?: DomStops }>;

/**
 * The person's resting orders by row of the ladder's step: a limit buy on the step at or under its price, a limit sell
 * on the step at or over it — as the venue groups its book, so an order never stands on the other side of the price it
 * rests at; a stop entry on the step nearest its trigger, apart from the limits (`stops`).
 */
export function domMine(orders: readonly DomOrder[], step: number): ReadonlyMap<number, DomMine> {
  const rows = new Map<number, DomMine>();
  for (const order of orders) {
    if (!positive(order.price) || !positive(order.size)) continue;
    const stop = order.kind === "stop";
    const key = stop ? rowKey(order.price, step) : domOrderRow(order.side, order.price, step);
    const seen = rows.get(key) ?? { buy: 0, sell: 0, buyOids: [], sellOids: [] };
    if (stop) {
      const stops = seen.stops ?? { buy: 0, sell: 0, buyOids: [], sellOids: [] };
      rows.set(key, {
        ...seen,
        stops: order.side === "buy" ? { ...stops, buy: stops.buy + order.size, buyOids: [...stops.buyOids, order.oid] } : { ...stops, sell: stops.sell + order.size, sellOids: [...stops.sellOids, order.oid] },
      });
      continue;
    }
    rows.set(
      key,
      order.side === "buy"
        ? { ...seen, buy: seen.buy + order.size, buyOids: [...seen.buyOids, order.oid] }
        : { ...seen, sell: seen.sell + order.size, sellOids: [...seen.sellOids, order.oid] },
    );
  }
  return rows;
}

/** What a cancel on a row takes: the limits and stops on that side, or on both with no side (the price itself). */
export function domCancel(mine: DomMine | undefined, side: DomSide | null): readonly number[] {
  if (!mine) return [];
  const stops = mine.stops;
  if (side === "buy") return [...mine.buyOids, ...(stops?.buyOids ?? [])];
  if (side === "sell") return [...mine.sellOids, ...(stops?.sellOids ?? [])];
  return [...mine.buyOids, ...mine.sellOids, ...(stops?.buyOids ?? []), ...(stops?.sellOids ?? [])];
}

export type DomMark = "entry" | "liquidation" | "tp" | "sl";
export type DomPosition = Readonly<{ size: number; entry: number | null; liquidation: number | null; fundingPaid?: number | null }>;

/** The rows where the position's prices stand: its entry, its liquidation, and the take-profits and stops on it. */
export function domMarks(position: DomPosition | null, exits: readonly Readonly<{ kind: "tp" | "sl"; price: number }>[], step: number): ReadonlyMap<number, readonly DomMark[]> {
  const marks = new Map<number, DomMark[]>();
  const put = (price: number | null | undefined, mark: DomMark) => {
    if (!positive(price)) return;
    const key = rowKey(price, step);
    marks.set(key, [...(marks.get(key) ?? []), mark]);
  };
  if (position && position.size !== 0) {
    put(position.entry, "entry");
    put(position.liquidation, "liquidation");
  }
  for (const exit of exits) put(exit.price, exit.kind);
  return marks;
}

/**
 * What closing the whole position at `price` would make (above zero) or lose: the move times the size, less the closing
 * fee at `exitRate` and the funding paid since it opened (received funding adds). Null without a position or an entry.
 */
export function domPnl(position: DomPosition | null, price: number, exitRate: number): number | null {
  if (!position || position.size === 0 || !positive(position.entry) || !positive(price) || !(exitRate >= 0)) return null;
  const size = Math.abs(position.size);
  const moved = position.size > 0 ? price - position.entry : position.entry - price;
  return moved * size - size * price * exitRate - (position.fundingPaid ?? 0);
}

/**
 * The position at `price`, as the foot of the ladder says it, on one count: what closing it all there makes or loses
 * after the closing fee and the funding (`domPnl`), and the same in percent of what the position cost at its entry — the
 * two never disagree in sign. Beside them, how far the price is from the entry in the market's ticks: a distance, said
 * as one («from entry»), not a result. Null without a position or an entry.
 */
export function domFigures(position: DomPosition | null, price: number, exitRate: number, tick: number): Readonly<{ pnl: number; pct: number; points: number | null }> | null {
  const pnl = domPnl(position, price, exitRate);
  if (pnl === null || !position || !positive(position.entry)) return null;
  const moved = position.size > 0 ? price - position.entry : position.entry - price;
  const cost = Math.abs(position.size) * position.entry;
  return { pnl, pct: (pnl / cost) * 100, points: positive(tick) ? Math.round(moved / tick) : null };
}

/* ---------------------------------------------------- how fresh a ladder's book is -- */

/**
 * How old the ladder's numbers are, from when each came (the page's clock, ms) and how old each already was on its way:
 * - **the best prices** — the venue's `bbo` stream. Hyperliquid sends it on a change of the best bid or ask, at once, and
 *   says nothing while they stand: on a quiet market (an alt, a HIP-3 market, the night) the top may stand ten seconds
 *   and more. So while the stream is followed on the socket now (`followed`), the best prices are as current as the
 *   socket's last word (`heardAt`: data, an answer, a pong — the desk keeps a pulse on a quiet socket): silence on a live
 *   socket is the same prices, not old ones. Not followed — the socket came back and the venue has not spoken of this
 *   market since, or a newer whole book disagrees with the top — they are as old as what last said them: the `bbo`, or a
 *   whole book's best levels, and a whole book read over the info API is already seconds old when it comes
 *   (`depthLagMs`). Orders go from these: older than `DOM_LIMIT_MS`, nothing opens or moves (`bookRefusal`).
 * - **the depth** — the levels past the best: a whole book from the socket (every twelve seconds or so on Hyperliquid)
 *   or from a read over the info API. Its age is said in the ladder's head as it is.
 *
 * `up` — the socket is up and a whole book came since it last came back: with it down, nothing the ladder holds is the
 * market now, whatever its stamps say.
 */
export type DomFeedTimes = Readonly<{
  up: boolean;
  /** When the venue's best prices last came (`bbo`); null — not yet. */
  topAt: number | null;
  /** When the newest whole book came; null — not yet. */
  depthAt: number | null;
  /** How old that whole book already was when it came, by the venue's own stamp (`domLag`); 0 — from the socket, at once. */
  depthLagMs: number;
  /**
   * The best prices are followed on the socket now: their stream is asked, the venue spoke of this market's top since the
   * socket last came up (a `bbo`, or a whole book from the socket), and no newer whole book disagrees with it.
   */
  followed?: boolean;
  /** When the socket last heard the venue, anything at all; null — nothing since it came up. */
  heardAt?: number | null;
}>;

/** Depth older than this is drawn quieter and said so in the head: the levels past the best may have moved. */
export const DOM_DEPTH_OLD_MS = 8_000;

export type DomFreshness = Readonly<{
  /** Orders may go: the socket up and the best prices no older than `DOM_LIMIT_MS`. */
  live: boolean;
  /** How old the best prices are, ms — as of the venue's last word on them; null — none yet. */
  topAgeMs: number | null;
  /** How long the best prices have stood unchanged, ms (since the last `bbo`); null — no `bbo` yet. */
  quietMs: number | null;
  /** How old the depth is, ms, counted from the venue's stamp; null — none yet. */
  depthAgeMs: number | null;
  /** The depth is older than `DOM_DEPTH_OLD_MS`. */
  depthOld: boolean;
}>;

/** How fresh the ladder's best prices and depth are at `now` (the page's clock). */
export function domFreshness(times: DomFeedTimes, now: number): DomFreshness {
  const lag = Math.max(0, Number.isFinite(times.depthLagMs) ? times.depthLagMs : 0);
  const depthAgeMs = times.depthAt === null ? null : Math.max(0, now - times.depthAt) + lag;
  const quietMs = times.topAt === null ? null : Math.max(0, now - times.topAt);
  /* A whole book's best levels are as old as the book. */
  const said = quietMs === null ? depthAgeMs : depthAgeMs === null ? quietMs : Math.min(quietMs, depthAgeMs);
  /* Followed on a live socket, the best prices stand as of its last word: a quiet top is not an old one. */
  const heard = times.followed === true && typeof times.heardAt === "number" && Number.isFinite(times.heardAt) ? Math.max(0, now - times.heardAt) : null;
  const topAgeMs = heard === null ? said : said === null ? heard : Math.min(heard, said);
  return { live: times.up && topAgeMs !== null && topAgeMs <= DOM_LIMIT_MS, topAgeMs, quietMs, depthAgeMs, depthOld: depthAgeMs === null || depthAgeMs > DOM_DEPTH_OLD_MS };
}

/**
 * The page's clock against the venue's: the least of «came at − stamped at» over the recent best prices, which come at
 * once — a whole book's lag is measured against it, so a clock set a few seconds off does not age every book.
 */
export function domSkew(samples: readonly number[]): number | null {
  const finite = samples.filter((v) => Number.isFinite(v));
  return finite.length ? Math.min(...finite) : null;
}
/** How old a whole book already was when it came: its stamp against the page's clock, less the clocks' difference. */
export function domLag(cameAt: number, stampedAt: number, skew: number | null): number {
  if (!Number.isFinite(cameAt) || !Number.isFinite(stampedAt)) return 0;
  return Math.max(0, cameAt - stampedAt - (skew ?? 0));
}

/* ---------------------------------------------------- the depth's reads -- */

/**
 * The depth of every ladder on the desk is read over the info API as well as heard on the socket — the socket brings a
 * whole book only every twelve seconds or so. Hyperliquid weighs a book read 2 of the 1 200 an address of the internet
 * may spend a minute (those reads spend none of the account's own requests); the desk's book reads together stay under
 * `DOM_DEPTH_READS_A_MINUTE` (weight 240, a fifth of it): the ladder under the pointer once a second, the rest share what
 * is left, never faster than it.
 */
export const DOM_DEPTH_READS_A_MINUTE = 120;
export const DOM_DEPTH_FOCUS_MS = 1_000;
export const DOM_BOOK_WEIGHT = 2;

/** How often each ladder's depth is read, ms, by its place on the desk: `focus` — the index of the one under the pointer. */
export function domDepthPaces(count: number, focus: number | null): number[] {
  if (!Number.isInteger(count) || count <= 0) return [];
  const focused = focus !== null && Number.isInteger(focus) && focus >= 0 && focus < count;
  const rest = focused ? count - 1 : count;
  const left = DOM_DEPTH_READS_A_MINUTE - (focused ? 60_000 / DOM_DEPTH_FOCUS_MS : 0);
  const each = rest > 0 ? Math.max(DOM_DEPTH_FOCUS_MS, Math.ceil((60_000 * rest) / left)) : DOM_DEPTH_FOCUS_MS;
  return Array.from({ length: count }, (_, i) => (focused && i === focus ? DOM_DEPTH_FOCUS_MS : each));
}

/** The weight a minute the paces spend at most. */
export function domDepthWeight(paces: readonly number[]): number {
  return paces.reduce((sum, ms) => sum + (ms > 0 ? (60_000 / ms) * DOM_BOOK_WEIGHT : 0), 0);
}

/* ---------------------------------------------------- a press and its release -- */

/** What of the person's is under a press: a resting limit, a stop entry, the position's take-profit or stop-loss. */
export type DomOwn = "limit" | "stop" | "exit" | null;

/**
 * What a press does at once: `act` — the intent goes now (an order, an exit, a cancel); `hold` — the person's own is under
 * it: it waits to be dragged, and a press let go where it began places nothing; `none` — nothing (the right button on the
 * person's own). A cancel is a way out and always acts.
 */
export function domPressAct(input: Readonly<{ intent: DomIntent; own: DomOwn; button: DomButton }>): "act" | "hold" | "none" {
  if (input.intent.act === "cancel" || input.intent.act === "none") return "act";
  if (input.own === null) return "act";
  return input.button === "left" ? "hold" : "none";
}

/** Why a held press moved nothing. */
export type DomStill = "PRESS" | "OUTSIDE" | "STOP_FIXED" | "SAME";
export type DomRelease = Readonly<{ act: "drop"; key: number }> | Readonly<{ act: "none"; why: DomStill }>;

/**
 * A held press let go: a drop on a row of the same ladder moves what was held there. Let go where it began — nothing (a
 * press on the person's own is never an order); over another ladder, its head or outside — the gesture is undone; a stop
 * entry is cancelled and placed again, never dragged; its own row — nothing.
 */
export function domRelease(input: Readonly<{ own: DomOwn; moved: boolean; over: Readonly<{ ownLadder: boolean; key: number | null }>; from: number }>): DomRelease {
  if (!input.moved) return { act: "none", why: "PRESS" };
  if (input.own === "stop") return { act: "none", why: "STOP_FIXED" };
  if (!input.over.ownLadder || input.over.key === null) return { act: "none", why: "OUTSIDE" };
  if (input.over.key === input.from) return { act: "none", why: "SAME" };
  return { act: "drop", key: input.over.key };
}

/* ---------------------------------------------------- keys held with a click -- */

export type DomHeldKind = "stop" | "exit";
/** The keys held now, in the order pressed: the last one still down is what a click takes. */
export type DomHeldKeys = readonly DomHeldKind[];

/** A held key went down (again — a key's repeat changes nothing): it is the newest. */
export function domHeldDown(keys: DomHeldKeys, kind: DomHeldKind): DomHeldKeys {
  if (keys[keys.length - 1] === kind) return keys;
  return [...keys.filter((k) => k !== kind), kind];
}
/** A held key came up: the other one, still down, stays. */
export function domHeldUp(keys: DomHeldKeys, kind: DomHeldKind): DomHeldKeys {
  return keys.includes(kind) ? keys.filter((k) => k !== kind) : keys;
}
export function domHeldOf(keys: DomHeldKeys): DomHeld {
  return keys[keys.length - 1] ?? null;
}

/* ---------------------------------------------------- Enter on a row -- */

/** A focus this soon after Tab went down is Tab's. */
export const DOM_TAB_FOCUS_MS = 150;

/**
 * Whether Enter on a row may place: only where the focus came by the keys — the ladder's arrows, or Tab just pressed and
 * no pointer since. A focus given back by a closed confirmation, by the pointer or by the page is not the keys': Enter
 * there places nothing, whatever key went down last.
 */
export function domFocusBy(input: Readonly<{ focusAt: number; tabAt: number | null; pointerAt: number | null }>): "keys" | "other" {
  const { focusAt, tabAt, pointerAt } = input;
  if (tabAt === null || focusAt < tabAt || focusAt - tabAt > DOM_TAB_FOCUS_MS) return "other";
  return pointerAt !== null && pointerAt >= tabAt ? "other" : "keys";
}

/** Enter on a row's cell as a press of the mouse: the column school places on that column, the button school by its side. */
export function domKeyButton(mouse: DomMouse, side: DomSide): DomButton {
  return mouse === "column" ? "left" : side === "buy" ? "left" : "right";
}

/**
 * Enter on a row's cell: the press of the mouse it stands for (`domKeyButton`), under the same rule — a press on the
 * person's own (their limit, their stop on that side) is never an order (`domPressAct`); a key cannot drag, so it does
 * nothing there and says what does. Else the intent goes as the mouse's would.
 */
export function domKeyAct(
  input: Readonly<{ mouse: DomMouse; side: DomSide; price: number; shift: boolean; held: DomHeld; own: DomOwn; book: Pick<DomBook, "bid" | "ask"> }>,
): DomIntent | Readonly<{ act: "own"; own: Exclude<DomOwn, null> }> {
  const button = domKeyButton(input.mouse, input.side);
  const intent = domIntent({ mouse: input.mouse, button, column: input.side, price: input.price, shift: input.shift, held: input.held }, input.book);
  if (input.own !== null && domPressAct({ intent, own: input.own, button }) !== "act") return { act: "own", own: input.own };
  return intent;
}

/* ---------------------------------------------------- what Hyperliquid's answer says -- */

/** An order's outcome as the trading code hands it back: its state, and Hyperliquid's word on each leg. */
export type DomOutcome = Readonly<{
  ok: boolean;
  state: string;
  legs?: readonly Readonly<{ kind: string; size?: number }>[];
}> | null;

/**
 * What an action became, said honestly:
 * - `held` — stopped before anything was signed (the person's own rules, a check): nothing went;
 * - `refused` — Hyperliquid refused it;
 * - `notPlaced` — Hyperliquid did not answer, and once its time had passed it never had it: nothing rests, safe again;
 * - `unknown` — no answer and not found yet: it may have gone; the account is read again before anything else is said;
 * - `partial` — taken in part (`filled` of `requested`); `done` — taken or resting whole.
 */
export type DomVerdict = "done" | "partial" | "held" | "refused" | "notPlaced" | "unknown";

export function domVerdict(outcome: DomOutcome, requested: number | null = null): Readonly<{ verdict: DomVerdict; filled: number | null }> {
  if (!outcome) return { verdict: "held", filled: null };
  if (outcome.state === "refused") return { verdict: "held", filled: null };
  if (outcome.state === "rejected") return { verdict: "refused", filled: null };
  if (outcome.state === "expired") return { verdict: "notPlaced", filled: null };
  if (outcome.state !== "confirmed") return { verdict: "unknown", filled: null };
  const legs = outcome.legs ?? [];
  if (legs.some((leg) => leg.kind === "waiting")) return { verdict: "unknown", filled: null };
  if (!outcome.ok || legs.some((leg) => leg.kind === "error")) {
    const filled = legs.reduce((sum, leg) => sum + (leg.kind === "filled" && typeof leg.size === "number" ? leg.size : 0), 0);
    return filled > 0 ? { verdict: "partial", filled } : { verdict: "refused", filled: null };
  }
  const filledLegs = legs.filter((leg) => leg.kind === "filled" && typeof leg.size === "number");
  if (filledLegs.length && requested !== null && requested > 0) {
    const filled = filledLegs.reduce((sum, leg) => sum + (leg.size as number), 0);
    if (filled + 1e-12 < requested) return { verdict: "partial", filled };
    return { verdict: "done", filled };
  }
  return { verdict: "done", filled: filledLegs.length ? filledLegs.reduce((sum, leg) => sum + (leg.size as number), 0) : null };
}

/* ---------------------------------------------------- close and reverse -- */

export type DomReversePlan = Readonly<{
  kind: "reverse";
  /** The side of the order that opens the other way: a long turns round by a sell. */
  side: DomSide;
  /** The position closed first (coins), and the new one opened after (coins): as large, at most the click's ceiling. */
  close: string;
  open: string;
  /** The best price the opening order meets now, and what the new position is worth at it. */
  price: number;
  usd: number;
}>;

/** Requests a reverse spends: the close, then the order that opens the other way. */
export const DOM_REVERSE_REQUESTS = 2;

/**
 * The position turned round as the ladder does it: first closed (a way out, reduce-only), then — once the account says it
 * is flat — opened as large the other way at the market. The opening is an order like a click's: from a live book, worth
 * at least Hyperliquid's $10, never over the ceiling of one click, and not once the address's requests are down to the
 * reserve kept for the way out.
 */
export function domReverse(input: Readonly<{ position: DomPosition | null; book: DomBook | null; szDecimals: number | null; capUsd?: number; budget?: DomBudget | null }>): DomReversePlan | Readonly<{ kind: "refuse"; reason: DomRefusal }> {
  const { position } = input;
  if (!position || position.size === 0) return { kind: "refuse", reason: "NO_POSITION" };
  if (input.szDecimals === null || !Number.isInteger(input.szDecimals)) return { kind: "refuse", reason: "NO_MARKET" };
  const stale = bookRefusal(input.book);
  if (stale) return { kind: "refuse", reason: stale };
  if (input.budget && (input.budget.tone === "out" || input.budget.left - DOM_REVERSE_REQUESTS <= DOM_BUDGET_RESERVE)) return { kind: "refuse", reason: "BUDGET" };
  const book = input.book as DomBook;
  const side: DomSide = position.size > 0 ? "sell" : "buy";
  const price = side === "buy" ? book.ask : book.bid;
  if (!positive(price)) return { kind: "refuse", reason: "NO_PRICE" };
  const coins = wireSize(Math.abs(position.size), input.szDecimals);
  const usd = Number(coins) * price;
  if (!(Number(coins) > 0) || usd < MIN_ORDER_USD) return { kind: "refuse", reason: "MINIMUM" };
  if (input.capUsd !== undefined && usd > input.capUsd + 1e-9) return { kind: "refuse", reason: "CAP" };
  return { kind: "reverse", side, close: coins, open: coins, price, usd };
}

/** What a close or a reverse ended as, once the account was read again after it. */
export type DomRunEnd =
  /** Flat, as asked. */
  | "closed"
  /** Part of it closed; `left` coins still held. */
  | "partClosed"
  /** Nothing closed: refused, held, or never placed. */
  | "notClosed"
  /** Turned round whole: `size` — the new position. */
  | "reversed"
  /** Closed, and the other way opened in part (`size`). */
  | "partReversed"
  /** Closed, and the other way not opened. */
  | "closedOnly"
  /** No answer and the account not read: what became of it is not known — the position says. */
  | "unknown";

export type DomRun = Readonly<{ end: DomRunEnd; done: boolean; size: number | null; verdict: DomVerdict | null }>;

/**
 * What a close and a reverse ask of the trading code: stop what works on the market (a chase would buy the position
 * back), the close, the opening order, and the account read again — the position's size, null flat, undefined not read.
 */
export type DomRunIo = Readonly<{
  stop?: () => Promise<void>;
  close: () => Promise<DomOutcome>;
  open?: (plan: DomReversePlan) => Promise<DomOutcome>;
  reread: () => Promise<number | null | undefined>;
}>;

const flat = (size: number | null | undefined): size is null | 0 => size === null || size === 0;

/** Closes the whole position, and says «closed» only once the account read after it is flat. */
export async function domRunClose(io: DomRunIo, before: number): Promise<DomRun> {
  await io.stop?.();
  const { verdict } = domVerdict(await io.close());
  if (verdict === "held" || verdict === "refused" || verdict === "notPlaced") return { end: "notClosed", done: false, size: before, verdict };
  const after = await io.reread();
  if (after === undefined) return { end: "unknown", done: false, size: null, verdict };
  if (flat(after)) return { end: "closed", done: true, size: 0, verdict };
  if (Math.sign(after) === Math.sign(before) && Math.abs(after) < Math.abs(before) - 1e-12) return { end: "partClosed", done: false, size: after, verdict };
  return { end: verdict === "unknown" ? "unknown" : "notClosed", done: false, size: after, verdict };
}

/**
 * Turns the position round: closed first, the account read; only flat does the other way open, at the plan's size — a
 * fill or a stop in between never makes the opening order larger than the person reviewed. «Reversed» only once the
 * account read after it holds the new position.
 */
export async function domRunReverse(io: DomRunIo, plan: DomReversePlan, before: number): Promise<DomRun> {
  const closing = await domRunClose(io, before);
  if (closing.end !== "closed") return closing;
  if (!io.open) return { end: "closedOnly", done: false, size: 0, verdict: null };
  const { verdict } = domVerdict(await io.open(plan), Number(plan.open));
  if (verdict === "held" || verdict === "refused" || verdict === "notPlaced") return { end: "closedOnly", done: false, size: 0, verdict };
  const after = await io.reread();
  if (after === undefined) return { end: "unknown", done: false, size: null, verdict };
  const want = (plan.side === "buy" ? 1 : -1) * Number(plan.open);
  if (flat(after)) return { end: verdict === "unknown" ? "unknown" : "closedOnly", done: false, size: 0, verdict };
  if (Math.sign(after) !== Math.sign(want)) return { end: "unknown", done: false, size: after, verdict };
  if (Math.abs(after) + 1e-12 < Math.abs(want)) return { end: "partReversed", done: false, size: after, verdict };
  return { end: "reversed", done: true, size: after, verdict };
}
