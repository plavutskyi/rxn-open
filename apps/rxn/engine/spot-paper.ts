/**
 * A paper spot account to practise on. Practice trades on a paper account of `PAPER_START_USD` in the quote
 * token, never on the venue. It fills as the venue would fill the same order, on the engine's own quote
 * (`spot-order.ts`): a market order at the average the quote walked the book to, its fees as quoted — Hyperliquid's from
 * what the order receives (the coins on a buy, the dollars on a sale), RXN's on a sale only. A limit that reaches the
 * other side's best price fills there at once, as a taker; one that does not rests, holding what it would spend, and
 * fills at its own price — as a maker — once the other side's best reaches it (`paperCross`). Cancelling gives the hold
 * back. A sale takes away its share of the cost at the average, so the average of what is left does not move, and says
 * what it made or lost against that cost. The account's figures are the holdings' own (`spot-holdings.ts`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { spotHyperliquidRate, walkSpot, type SpotBook, type SpotProblem, type SpotQuote, type SpotSide } from "./spot-order.ts";
import { pairRate } from "./spot-rules.ts";

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** The paper account opens with this many of the quote token, as the perps' practice does. */
export const PAPER_START_USD = 10_000;
/** The paper account's quote token. */
export const PAPER_QUOTE = "USDC";
/** The fills a paper account keeps, newest first. */
export const PAPER_FILLS_KEPT = 200;

export type PaperBalance = Readonly<{ total: number; hold: number; cost: number }>;

export type PaperOrder = Readonly<{
  id: number;
  coin: string;
  base: string;
  quote: string;
  side: SpotSide;
  price: number;
  size: number;
  at: number;
  /** Hyperliquid's rate when it fills resting: its maker rate — a fifth of it on a stable pair. */
  makerRate: number;
  /** RXN's rate on it: a sale's, none on a buy. */
  ryntraRate: number;
}>;

export type PaperFill = Readonly<{
  id: number;
  orderId: number;
  coin: string;
  base: string;
  quote: string;
  side: SpotSide;
  price: number;
  size: number;
  /** The coins at the fill's price, in the quote. */
  value: number;
  /** Hyperliquid's fee in dollars: taken in coins on a buy, in the quote on a sale. */
  hyperliquidFee: number;
  /** RXN's fee in dollars: on a sale only. */
  ryntraFee: number;
  /** What a sale made or lost against the average cost of the coins sold, fees in; null on a buy. */
  pnl: number | null;
  /** Filled resting, at its own price. */
  maker: boolean;
  at: number;
}>;

export type PaperSpot = Readonly<{
  balances: Readonly<Record<string, PaperBalance>>;
  orders: readonly PaperOrder[];
  fills: readonly PaperFill[];
  /** The next id an order or a fill takes. */
  next: number;
  since: number;
}>;

/** `stable` — a pair between two quote assets (USDT0/USDC): its maker fee, too, is a fifth (`spot-rules.ts` `pairRate`). */
export type PaperPair = Readonly<{ coin: string; base: string; quote: string; stable?: boolean }>;

/** The best prices of a pair's book now; null on a side that holds none. */
export type PaperTop = Readonly<{ bid: number | null; ask: number | null }>;

export type PaperProblem = SpotProblem | "NO_ORDER";

export type PaperResult = Readonly<{ ok: true; state: PaperSpot; fill: PaperFill | null; order: PaperOrder | null }> | Readonly<{ ok: false; problem: PaperProblem }>;

const EMPTY: PaperBalance = { total: 0, hold: 0, cost: 0 };
const EPS = 1e-9;

/** A fresh paper account: the quote token only. */
export function paperStart(at: number): PaperSpot {
  return { balances: { [PAPER_QUOTE]: { total: PAPER_START_USD, hold: 0, cost: 0 } }, orders: [], fills: [], next: 1, since: at };
}

/** A token's paper balance; none held — zero. */
export const paperBalance = (state: PaperSpot, token: string): PaperBalance => state.balances[token] ?? EMPTY;

/** What of a token is free to trade on paper: its total less what resting orders hold. */
export function paperFree(state: PaperSpot, token: string): number {
  const b = paperBalance(state, token);
  return Math.max(0, b.total - b.hold);
}

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** A balance with a hair of float left at zero is zero: a sale of all of it leaves nothing, not 1e-17. */
function tidy(balance: PaperBalance): PaperBalance {
  const total = Math.abs(balance.total) < EPS ? 0 : balance.total;
  const hold = Math.abs(balance.hold) < EPS ? 0 : balance.hold;
  return { total, hold, cost: total === 0 ? 0 : Math.max(0, balance.cost) };
}

/** One fill applied to the balances: what leaves, what arrives, the cost carried, the result of a sale. */
function applyFill(
  state: PaperSpot,
  input: Readonly<{ pair: PaperPair; side: SpotSide; price: number; size: number; hyperliquidRate: number; ryntraRate: number; released: number; orderId: number; maker: boolean; at: number }>,
): Readonly<{ state: PaperSpot; fill: PaperFill }> {
  const { pair, side, price, size, hyperliquidRate, ryntraRate, released } = input;
  const value = price * size;
  const hyperliquidFee = value * hyperliquidRate;
  const ryntraFee = side === "sell" ? value * ryntraRate : 0;
  const quote = paperBalance(state, pair.quote);
  const base = paperBalance(state, pair.base);
  let nextQuote: PaperBalance;
  let nextBase: PaperBalance;
  let pnl: number | null = null;
  if (side === "buy") {
    /* The dollars leave, less the hold they rested under; the coins arrive less Hyperliquid's fee, at the dollars paid. */
    nextQuote = { total: quote.total - value, hold: quote.hold - released, cost: 0 };
    nextBase = { total: base.total + size * (1 - hyperliquidRate), hold: base.hold, cost: base.cost + value };
  } else {
    /* The coins leave with their share of the cost; the dollars arrive less both fees. */
    const share = base.total > 0 ? Math.min(1, size / base.total) : 1;
    const carried = base.cost * share;
    const proceeds = value - hyperliquidFee - ryntraFee;
    pnl = proceeds - carried;
    nextBase = { total: base.total - size, hold: base.hold - released, cost: base.cost - carried };
    nextQuote = { total: quote.total + proceeds, hold: quote.hold, cost: 0 };
  }
  const fill: PaperFill = { id: state.next, orderId: input.orderId, coin: pair.coin, base: pair.base, quote: pair.quote, side, price, size, value, hyperliquidFee, ryntraFee, pnl, maker: input.maker, at: input.at };
  return {
    state: {
      ...state,
      balances: { ...state.balances, [pair.quote]: tidy(nextQuote), [pair.base]: tidy(nextBase) },
      fills: [fill, ...state.fills].slice(0, PAPER_FILLS_KEPT),
      next: state.next + 1,
    },
    fill,
  };
}

/**
 * An order placed on paper, on the engine's quote for it (`quoteSpot` on the paper balances): refused with the quote's
 * own problem; a market order filled now at the quote's average; a limit that reaches the other side takes the levels
 * within its price at once, as the venue would — each at its own price, never past the limit — and what the book does
 * not hold there rests at the limit; a limit that reaches nothing rests whole, with what it would spend held. `book` —
 * the pair's levels now; without it the other side's best stands for all its depth. `rates` — the account's own spot
 * rates, the base tier without them (only a resting fill reads them: the quote carries the taker's).
 */
export function paperPlace(state: PaperSpot, input: Readonly<{ quote: SpotQuote; pair: PaperPair; top: PaperTop; book?: SpotBook | null; at: number; rates?: Readonly<{ taker: number | null; maker: number | null }> | null }>): PaperResult {
  const { quote, pair, top, at } = input;
  if (quote.problem) return { ok: false, problem: quote.problem };
  const size = quote.sizeNumber;
  const limit = quote.price !== null ? Number(quote.price) : null;
  if (!positive(size) || limit === null || !positive(limit)) return { ok: false, problem: "NO_AMOUNT" };
  const buying = quote.side === "buy";
  const id = state.next;
  const after = { ...state, next: state.next + 1 };
  if (quote.type === "market") {
    const average = quote.average;
    if (!positive(average)) return { ok: false, problem: "NO_PRICE" };
    if (buying && size * average > paperFree(state, pair.quote) + EPS) return { ok: false, problem: "NOT_ENOUGH" };
    if (!buying && size > paperFree(state, pair.base) + EPS) return { ok: false, problem: "NOT_ENOUGH_TOKEN" };
    const done = applyFill(after, { pair, side: quote.side, price: average, size, hyperliquidRate: quote.hyperliquidRate, ryntraRate: quote.ryntraRate, released: 0, orderId: id, maker: false, at });
    return { ok: true, state: done.state, fill: done.fill, order: null };
  }
  /* A limit that reaches the other side takes what lies within its price there at once — never worse than its own. */
  const opposite = buying ? top.ask : top.bid;
  const crosses = positive(opposite) && (buying ? opposite <= limit + EPS : opposite >= limit - EPS);
  let taken = 0;
  let paid = 0;
  if (crosses) {
    const side = input.book ? (buying ? input.book.asks : input.book.bids) : [{ price: opposite, size }];
    const within = side.filter((l) => positive(l.price) && (buying ? l.price <= limit + EPS : l.price >= limit - EPS));
    const walk = walkSpot(within, { coins: size });
    taken = walk.coins;
    paid = walk.cost;
  }
  const left = Math.max(0, size - taken);
  const holdToken = buying ? pair.quote : pair.base;
  const holdAmount = buying ? left * limit : left;
  if (buying && paid + holdAmount > paperFree(state, pair.quote) + EPS) return { ok: false, problem: "NOT_ENOUGH" };
  if (!buying && size > paperFree(state, pair.base) + EPS) return { ok: false, problem: "NOT_ENOUGH_TOKEN" };
  let next: PaperSpot = after;
  let fill: PaperFill | null = null;
  if (taken > EPS) {
    const done = applyFill(next, { pair, side: quote.side, price: paid / taken, size: taken, hyperliquidRate: quote.hyperliquidRate, ryntraRate: quote.ryntraRate, released: 0, orderId: id, maker: false, at });
    next = done.state;
    fill = done.fill;
  }
  /* Filled whole (a size within a float of all of it): nothing rests. */
  if (left <= size * 1e-9) return { ok: true, state: next, fill, order: null };
  const held = paperBalance(next, holdToken);
  const order: PaperOrder = { id, coin: pair.coin, base: pair.base, quote: pair.quote, side: quote.side, price: limit, size: left, at, makerRate: pairRate(spotHyperliquidRate(true, input.rates ?? null), pair.stable === true), ryntraRate: quote.ryntraRate };
  return { ok: true, state: { ...next, balances: { ...next.balances, [holdToken]: { ...held, hold: held.hold + holdAmount } }, orders: [order, ...next.orders] }, fill, order };
}

/**
 * A pair's resting paper orders against its book now: a buy fills once the best ask is at or under its price, a sale
 * once the best bid is at or over it — each at its own price, as a maker. The rest stay as they were.
 */
export function paperCross(state: PaperSpot, input: Readonly<{ coin: string; top: PaperTop; at: number }>): Readonly<{ state: PaperSpot; fills: readonly PaperFill[] }> {
  const { top } = input;
  const due = state.orders.filter((o) => o.coin === input.coin && (o.side === "buy" ? positive(top.ask) && top.ask <= o.price + EPS : positive(top.bid) && top.bid >= o.price - EPS));
  if (due.length === 0) return { state, fills: [] };
  let next: PaperSpot = { ...state, orders: state.orders.filter((o) => !due.includes(o)) };
  const fills: PaperFill[] = [];
  /* Oldest first: the order placed first fills first. */
  for (const order of [...due].sort((a, b) => a.at - b.at || a.id - b.id)) {
    const done = applyFill(next, {
      pair: order,
      side: order.side,
      price: order.price,
      size: order.size,
      hyperliquidRate: order.makerRate,
      ryntraRate: order.ryntraRate,
      released: order.side === "buy" ? order.size * order.price : order.size,
      orderId: order.id,
      maker: true,
      at: input.at,
    });
    next = done.state;
    fills.push(done.fill);
  }
  return { state: next, fills };
}

/** A resting paper order cancelled: its hold given back. */
export function paperCancel(state: PaperSpot, id: number): PaperResult {
  const order = state.orders.find((o) => o.id === id);
  if (!order) return { ok: false, problem: "NO_ORDER" };
  const token = order.side === "buy" ? order.quote : order.base;
  const held = paperBalance(state, token);
  const amount = order.side === "buy" ? order.size * order.price : order.size;
  return { ok: true, state: { ...state, orders: state.orders.filter((o) => o.id !== id), balances: { ...state.balances, [token]: tidy({ ...held, hold: held.hold - amount }) } }, fill: null, order };
}

/** A paper account as kept on a device, read back: the same shape with finite numbers, or null — a fresh one then. */
export function paperOf(value: unknown): PaperSpot | null {
  const v = record(value);
  if (!v || !record(v.balances) || !Array.isArray(v.orders) || !Array.isArray(v.fills)) return null;
  const next = num(v.next);
  const since = num(v.since);
  if (next === null || !Number.isSafeInteger(next) || next < 1 || since === null) return null;
  const balances: Record<string, PaperBalance> = {};
  for (const [token, raw] of Object.entries(record(v.balances)!)) {
    const b = record(raw);
    const total = num(b?.total);
    const hold = num(b?.hold);
    const cost = num(b?.cost);
    if (total === null || hold === null || cost === null || total < -EPS || hold < -EPS || cost < -EPS) return null;
    balances[token] = { total, hold, cost };
  }
  const sides = new Set(["buy", "sell"]);
  const orders: PaperOrder[] = [];
  for (const raw of v.orders as unknown[]) {
    const o = record(raw);
    if (!o || typeof o.coin !== "string" || typeof o.base !== "string" || typeof o.quote !== "string" || !sides.has(String(o.side))) return null;
    const fields = ["id", "price", "size", "at", "makerRate", "ryntraRate"].map((k) => num(o[k]));
    if (fields.some((f) => f === null)) return null;
    const [id, price, size, at, makerRate, ryntraRate] = fields as number[];
    orders.push({ id, coin: o.coin, base: o.base, quote: o.quote, side: o.side as SpotSide, price, size, at, makerRate, ryntraRate });
  }
  const fills: PaperFill[] = [];
  for (const raw of (v.fills as unknown[]).slice(0, PAPER_FILLS_KEPT)) {
    const f = record(raw);
    if (!f || typeof f.coin !== "string" || typeof f.base !== "string" || typeof f.quote !== "string" || !sides.has(String(f.side))) return null;
    const fields = ["id", "orderId", "price", "size", "value", "hyperliquidFee", "ryntraFee", "at"].map((k) => num(f[k]));
    if (fields.some((x) => x === null)) return null;
    const [id, orderId, price, size, value, hyperliquidFee, ryntraFee, at] = fields as number[];
    fills.push({ id, orderId, coin: f.coin, base: f.base, quote: f.quote, side: f.side as SpotSide, price, size, value, hyperliquidFee, ryntraFee, pnl: num(f.pnl), maker: f.maker === true, at });
  }
  return { balances, orders, fills, next, since };
}
