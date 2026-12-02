/**
 * The receipt of an order: what the ticket promised before the press beside what the order's fills show, the
 * difference, and where it came from.
 *
 * **The promise** is the ticket's full price (`lib/trading/full-price.ts`, practice's own line) taken at the press and
 * kept on the device under the order's id — the `cloid` it went with on Hyperliquid, a practice order's key in
 * practice: the average price it expected, the share it expected to take from the book, the slippage from the middle, both
 * fees, and the liquidation it showed. All in basis points of the size at the price it counts from (`ref`: the middle of
 * the book at the press; a stop's trigger, where it fills), so a part filled is weighed at its own size.
 *
 * **The fact** is the fills alone: their size, their average price, Hyperliquid's fee and RXN's — sums of the fills, to
 * the cent. Nothing is estimated on that side.
 *
 * **The comparison** keeps the ticket's own reading: what came is the promise at the size filled, plus how far the average
 * price moved from the one expected, plus how far the fees moved from the ones counted. So a limit that rests at a better
 * price than the middle is no gain on either side, as on the ticket. The difference says where it came from: the price
 * (the book moved between the press and the fill), the fees (more of it took from the book than the ticket expected, or
 * less; or the rates were others), a part not filled. Below half a cent it is none: «as promised».
 *
 * **No promise** is said, never guessed: an order placed elsewhere (another app, another device, before the device kept
 * promises), the Guard's stop, a take profit or a stop loss, an algorithm's or an agent's order (a TWAP's slices as one
 * order), a liquidation. Those show their fills alone.
 *
 * **An order moved after the press** keeps its `cloid`, but not the price the ticket counted: its price is not set
 * against the ticket's (a person who moved a buy from 100 to 95 did not get a gift from the book), only its fees are.
 *
 * **No fill** is said for what it is: still in the book, no longer in it (cancelled, or not kept), no answer from the venue
 * about it, or — an order that only takes, answered — nothing filled.
 *
 * Pure: no clock, no network, no store. Relative imports only: `node --test` imports this module directly.
 */

import { parseDexFills } from "./dexes.ts";

/** A difference below this many dollars is none: the receipt says «as promised». */
export const RECEIPT_SAME_USD = 0.005;
/** A taker share this close to the promised one is the same. */
const SAME_SHARE = 0.01;
/** An order that only takes (at the market, IOC) with no fill this long after the press filled nothing. */
export const TAKE_SETTLES_MS = 60_000;
/** Hyperliquid answers an order within seconds: a promise still unanswered this long after the press had none. */
export const SENT_SETTLES_MS = 2 * 60_000;
/** The promises a device keeps: the newest this many, none older than this many days. */
export const PROMISES_KEPT = 500;
export const PROMISE_DAYS = 90;
const DAY_MS = 86_400_000;

export type ReceiptPlace = "live" | "practice";
export type ReceiptKind = "market" | "limit" | "stop";

/** What the ticket showed before the press, kept under the order's id. */
export type ReceiptPromise = Readonly<{
  v: 1;
  /** The order's id: the `cloid` of its first leg, lower case; a practice order's key. */
  id: string;
  /** Other ids it may go under until Hyperliquid answers (an order with TP and SL goes under the exits' id). */
  alt: readonly string[];
  place: ReceiptPlace;
  /** The Hyperliquid account, lower case; null in practice. */
  account: string | null;
  coin: string;
  side: "long" | "short";
  kind: ReceiptKind;
  /** It may wait in the book — a limit that is not IOC, a stop before it fires: no fill yet is no news. */
  rests: boolean;
  /** ms: the press. */
  at: number;
  /** The size sent, coins. */
  coins: number;
  /** The price the cost is counted from: the middle of the book at the press; a stop's trigger. */
  ref: number;
  /** The average fill the ticket expected; null when it showed no full price (the book not read, or too thin). */
  average: number | null;
  /** The share of the size it expected to take from the book; the rest rests. Null with no full price. */
  taken: number | null;
  /** Slippage from `ref`, basis points; null with no full price. */
  slippageBps: number | null;
  /** Hyperliquid's fee and RXN's, basis points of the size at `ref`. */
  exchangeBps: number;
  rxnBps: number;
  liquidation: number | null;
  /** Sent and not answered yet; placed — Hyperliquid took it (a refusal drops the promise). */
  state: "sent" | "placed";
  /** The person moved the order after the press: its price is no longer the one the ticket counted. */
  moved?: true;
}>;

/** Who placed an order when the person's ticket did not. */
export type ReceiptBy = "guard" | "exit" | "algo" | "agent" | "liquidation";

/** A fill as a receipt reads it. */
export type ReceiptFill = Readonly<{
  /** The order it belongs to: its `cloid` (lower case), else `oid:<coin>:<order id>`; a practice order's key. */
  key: string;
  coin: string;
  time: number;
  price: number;
  size: number;
  side: "buy" | "sell";
  /** Hyperliquid's fee alone, dollars (its `fee` less the builder's). */
  fee: number;
  /** RXN's builder fee, dollars. */
  builderFee: number;
  closedPnl: number;
  /** Whether it took from the book; null when not said. */
  crossed: boolean | null;
  by: ReceiptBy | null;
  /** Hyperliquid's TWAP the fill is a slice of; null — none. */
  twapId?: number | null;
}>;

export type ReceiptCost = Readonly<{
  coins: number;
  /** The average price; null when the ticket showed none. */
  average: number | null;
  /** Slippage from the price counted from, dollars; null when the ticket showed no full price. */
  slippageUsd: number | null;
  exchangeUsd: number;
  rxnUsd: number;
  /** Everything: slippage and both fees, dollars and basis points of the size at the price counted from. */
  allInUsd: number | null;
  allInBps: number | null;
}>;

export type ReceiptFact = Readonly<{
  coins: number;
  average: number;
  /** Size times price, dollars. */
  notional: number;
  /** Hyperliquid's fee and RXN's, each the sum of the fills'. */
  exchangeUsd: number;
  rxnUsd: number;
  /** The share of the size that took from the book; null when a fill did not say. */
  taken: number | null;
  /** PnL the fills closed, before fees. */
  closedPnl: number;
  fills: number;
  first: number;
  last: number;
}>;

/** Where a difference came from, with its dollars where they are counted. */
export type ReceiptCause = Readonly<
  | { kind: "same" }
  | { kind: "unpriced" }
  | { kind: "moved" }
  | { kind: "partial"; filled: number; of: number }
  | { kind: "book"; usd: number; bps: number }
  | { kind: "taker" | "maker" | "rates"; usd: number; bps: number }
>;

/**
 * No fill yet: `waiting` — in the book, or too soon to say; `gone` — no longer among the open orders (cancelled, or not
 * kept); `unanswered` — the venue never answered about it; `nothing` — an order that only takes, answered, filled nothing.
 */
export type ReceiptState = "waiting" | "gone" | "unanswered" | "nothing" | "partial" | "filled";

export type Receipt = Readonly<{
  key: string;
  place: ReceiptPlace;
  coin: string;
  side: "buy" | "sell";
  kind: ReceiptKind | null;
  /** The press, or the first fill when there was no promise. */
  at: number;
  promise: ReceiptPromise | null;
  /** Who placed it when there is no promise; null — no promise kept for it here. */
  by: ReceiptBy | null;
  state: ReceiptState;
  fact: ReceiptFact | null;
  /** The promise at the size filled (at the size sent while nothing filled). */
  promised: ReceiptCost | null;
  /** What came, by the ticket's reading. */
  came: ReceiptCost | null;
  /** Came less promised: above zero dearer, below cheaper. Null with no promise or no fill. */
  diff: Readonly<{ usd: number; bps: number; priced: boolean }> | null;
  causes: readonly ReceiptCause[];
}>;

/* ------------------------------------------------------------ the promises -- */

const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const share = (v: unknown): v is number => finite(v) && v >= 0 && v <= 1;
const KEY = /^[\w:|~.#-]{1,120}$/;
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,31}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const CLOID = /^0x[0-9a-f]{32}$/;

/** A promise read back from the device: a damaged or foreign one is dropped, never trusted. */
export function promiseOf(raw: unknown): ReceiptPromise | null {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!r || r.v !== 1) return null;
  if (typeof r.id !== "string" || !KEY.test(r.id) || !Array.isArray(r.alt) || r.alt.length > 4 || !r.alt.every((a) => typeof a === "string" && KEY.test(a))) return null;
  if (r.place !== "live" && r.place !== "practice") return null;
  if (!(r.account === null || (typeof r.account === "string" && ADDRESS.test(r.account)))) return null;
  if (r.place === "live" && r.account === null) return null;
  if (typeof r.coin !== "string" || !COIN.test(r.coin) || (r.side !== "long" && r.side !== "short")) return null;
  if (r.kind !== "market" && r.kind !== "limit" && r.kind !== "stop") return null;
  if (typeof r.rests !== "boolean" || !positive(r.at) || !positive(r.coins) || !positive(r.ref)) return null;
  if (!(r.average === null || positive(r.average)) || !(r.taken === null || share(r.taken)) || !(r.slippageBps === null || finite(r.slippageBps))) return null;
  if ((r.average === null) !== (r.slippageBps === null)) return null;
  /* Hyperliquid's maker rate may be below zero — a rebate; RXN's never is. */
  if (!finite(r.exchangeBps) || !finite(r.rxnBps) || r.rxnBps < 0) return null;
  if (!(r.moved === undefined || r.moved === true)) return null;
  if (!(r.liquidation === null || positive(r.liquidation)) || (r.state !== "sent" && r.state !== "placed")) return null;
  return {
    v: 1,
    id: r.id,
    alt: r.alt as string[],
    place: r.place,
    account: r.account as string | null,
    coin: r.coin,
    side: r.side,
    kind: r.kind,
    rests: r.rests,
    at: r.at,
    coins: r.coins,
    ref: r.ref,
    average: r.average as number | null,
    taken: r.taken as number | null,
    slippageBps: r.slippageBps as number | null,
    exchangeBps: r.exchangeBps,
    rxnBps: r.rxnBps,
    liquidation: r.liquidation as number | null,
    state: r.state,
    ...(r.moved === true ? { moved: true as const } : {}),
  };
}

/** The promises kept with one more: the same id replaced, the newest `PROMISES_KEPT`, none older than `PROMISE_DAYS`. */
export function keepPromise(kept: readonly ReceiptPromise[], promise: ReceiptPromise, now: number): readonly ReceiptPromise[] {
  const ids = new Set([promise.id, ...promise.alt]);
  return [promise, ...kept.filter((p) => !ids.has(p.id))].filter((p) => now - p.at <= PROMISE_DAYS * DAY_MS).sort((a, b) => b.at - a.at).slice(0, PROMISES_KEPT);
}

/**
 * Hyperliquid's answer to the order a promise was kept for: refused or never sent — it goes (nothing was promised that the
 * venue took); taken — the promise stands under the id it went with, at the size that went (`coins`, the tools' quote);
 * sent with no answer (`answered: false`) — it stays «sent», and says so if no fill comes.
 */
export function settlePromise(kept: readonly ReceiptPromise[], id: string, answer: Readonly<{ ok: boolean; id: string | null; answered?: boolean; coins?: number | null }>): readonly ReceiptPromise[] {
  const mine = (p: ReceiptPromise) => p.id === id;
  if (!answer.ok) return kept.filter((p) => !mine(p));
  return kept.map((p) => {
    if (!mine(p)) return p;
    const went = answer.id && [p.id, ...p.alt].includes(answer.id.toLowerCase()) ? answer.id.toLowerCase() : p.id;
    return { ...p, id: went, alt: [], state: answer.answered === false ? ("sent" as const) : ("placed" as const), coins: positive(answer.coins) ? answer.coins : p.coins };
  });
}

/** The person moved the order after the press (a modify keeps its `cloid`): its promise says so from now on. */
export function promiseMoved(kept: readonly ReceiptPromise[], id: string): readonly ReceiptPromise[] {
  /* A `cloid` is matched in lower case; a practice key as it is (it names its market). */
  const key = id.toLowerCase();
  return kept.map((p) => (p.id === id || p.id === key || p.alt.includes(key) ? { ...p, moved: true as const } : p));
}

/* ------------------------------------------------------------ promises made -- */

/**
 * A full price as the ticket's line counts it (`lib/trading/full-price.ts` `FullPrice` when `ok`): the middle, the average
 * fill, the share that takes, and each cost in basis points of the size at the middle.
 */
export type FullQuote = Readonly<{ mid: number; average: number; taken: number; slippageBps: number; exchangeBps: number; rxnBps: number }>;

/**
 * The live ticket's promise from what the ticket counted: its full price when it showed one; else its fees alone at the
 * rates the order pays — the dearer one where the order may take — and the share it takes by its kind.
 */
export function promiseFromFull(args: Readonly<{
  id: string;
  alt: readonly string[];
  owner: string;
  coin: string;
  side: "long" | "short";
  kind: ReceiptKind;
  /** A limit's time in force; «Ioc» for a market or a stop. */
  tif: "Gtc" | "Ioc" | "Alo";
  coins: number;
  /** The middle the order is sent with when the book gave none (the market's). */
  orderMid: number | null;
  /** A stop's price where it fires: its trigger, a stop-limit's limit. */
  fires: number | null;
  full: FullQuote | null;
  /** The rates the order pays, fractions: Hyperliquid's taker and maker on this market, RXN's on this order. */
  takerRate: number;
  makerRate: number;
  rxnRate: number;
  liquidation: number | null;
  at: number;
}>): ReceiptPromise | null {
  if (!positive(args.coins)) return null;
  const stop = args.kind === "stop";
  /* The price counted from: the middle at the press; a stop's, where it fires. */
  const ref = stop ? args.fires : (args.full?.mid ?? args.orderMid);
  if (!positive(ref)) return null;
  const rests = stop || (args.kind === "limit" && args.tif !== "Ioc");
  /* What takes without a book to say: everything but post-only. */
  const takes = !(args.kind === "limit" && args.tif === "Alo");
  const f = args.full;
  const cost = f
    ? {
        /* A stop's average where it fires: the book's walk now, from its trigger. */
        average: stop ? ref * (f.average / f.mid) : f.average,
        taken: f.taken,
        slippageBps: f.slippageBps,
        exchangeBps: f.exchangeBps,
        rxnBps: f.rxnBps,
      }
    : { average: null, taken: takes ? 1 : 0, slippageBps: null, exchangeBps: (takes ? args.takerRate : args.makerRate) * 10_000, rxnBps: Math.max(0, args.rxnRate) * 10_000 };
  const id = args.id.toLowerCase();
  return {
    v: 1,
    id,
    alt: args.alt.map((a) => a.toLowerCase()).filter((a) => a !== id),
    place: "live",
    account: args.owner.toLowerCase(),
    coin: args.coin,
    side: args.side,
    kind: args.kind,
    rests,
    at: args.at,
    coins: args.coins,
    ref,
    ...cost,
    liquidation: positive(args.liquidation) ? args.liquidation : null,
    state: "sent",
  };
}

/**
 * The practice ticket's promise (`components/practice/PracticeTicket.tsx` `Honest`): its size and the price it counts
 * from, the slippage the book's depth adds for it, its fees at practice's rates, the liquidation it showed. A limit fills
 * at its price, resting: no slippage, no gain counted. `key` — the practice order's own (`lib/practice/engine.ts`).
 */
export function practicePromise(args: Readonly<{ key: string; coin: string; side: "long" | "short"; kind: ReceiptKind; coins: number; ref: number; limit: number | null; slippageBps: number; hyperliquidRate: number; rxnRate: number; liquidation: number | null; at: number }>): ReceiptPromise | null {
  const { coins, ref } = args;
  if (!positive(coins) || !positive(ref) || !finite(args.slippageBps)) return null;
  const dir = args.side === "long" ? 1 : -1;
  const rests = args.kind === "limit";
  const average = rests && positive(args.limit) ? args.limit : ref * (1 + (dir * args.slippageBps) / 10_000);
  return {
    v: 1,
    id: args.key,
    alt: [],
    place: "practice",
    account: null,
    coin: args.coin,
    side: args.side,
    kind: args.kind,
    rests: args.kind !== "market",
    at: args.at,
    coins,
    ref,
    average,
    taken: rests ? 0 : 1,
    slippageBps: rests ? 0 : args.slippageBps,
    exchangeBps: args.hyperliquidRate * 10_000,
    rxnBps: Math.max(0, args.rxnRate) * 10_000,
    liquidation: positive(args.liquidation) ? args.liquidation : null,
    state: "placed",
  };
}

/**
 * Practice charges one fee — Hyperliquid's rate with RXN's practice rate in it: RXN's part is its rate on the fill's value
 * (never more than the fee), Hyperliquid's the rest. The two add up to what was charged.
 */
export function splitPracticeFee(fee: number, notional: number, rxnRate: number): Readonly<{ hyperliquid: number; rxn: number }> {
  const rxn = Math.max(0, Math.min(fee, notional * Math.max(0, rxnRate)));
  return { hyperliquid: fee - rxn, rxn };
}

/* --------------------------------------------------------------- the fills -- */

/** A TWAP's slices are one order: Hyperliquid's id of the TWAP on its market. */
export const twapKey = (coin: string, twapId: number): string => `twap:${coin}:${twapId}`;

/** The order a fill belongs to: its `cloid` when it has one, else Hyperliquid's order id on its market. */
export function fillKey(cloid: unknown, coin: string, orderId: number): string {
  const c = typeof cloid === "string" ? cloid.toLowerCase() : null;
  return c && CLOID.test(c) ? c : `oid:${coin}:${orderId}`;
}

/**
 * The fills of `userFills` as receipts read them: the engine's reading (`parseDexFills`: perps of every dex, fees in USDC,
 * Hyperliquid's fee less the builder's) with what it drops — the `cloid`, whether the fill took from the book, and whether
 * this account was the one liquidated. `byOf` names RXN's own tags (the Guard's, the exits', an algorithm's, an agent's).
 */
export function receiptFillsOf(body: unknown, owner: string, byOf: (cloid: string | null, closes: boolean) => ReceiptBy | null = () => null): readonly ReceiptFill[] | null {
  if (!Array.isArray(body)) return null;
  const me = owner.toLowerCase();
  const out: ReceiptFill[] = [];
  for (const raw of body) {
    const fill = parseDexFills([raw])?.[0];
    if (!fill) continue;
    const r = raw as Record<string, unknown>;
    const cloid = typeof r.cloid === "string" ? r.cloid.toLowerCase() : null;
    const liquidation = r.liquidation && typeof r.liquidation === "object" ? (r.liquidation as Record<string, unknown>) : null;
    const liquidated = typeof liquidation?.liquidatedUser === "string" && liquidation.liquidatedUser.toLowerCase() === me;
    const twapId = typeof r.twapId === "number" && Number.isSafeInteger(r.twapId) ? r.twapId : null;
    out.push({
      key: twapId !== null ? twapKey(fill.coin, twapId) : fillKey(cloid, fill.coin, fill.orderId),
      coin: fill.coin,
      time: fill.time,
      price: fill.price,
      size: fill.size,
      side: fill.side,
      fee: fill.fee,
      builderFee: fill.builderFee,
      closedPnl: fill.closedPnl,
      crossed: typeof r.crossed === "boolean" ? r.crossed : null,
      by: liquidated ? "liquidation" : twapId !== null ? "algo" : byOf(cloid, /^Close /i.test(fill.direction)),
      twapId,
    });
  }
  return out;
}

/* ------------------------------------------------------------- the receipts -- */

/** The fact of an order's fills: sums to the cent, the average by size. */
export function factOf(fills: readonly ReceiptFill[]): ReceiptFact | null {
  const real = fills.filter((f) => positive(f.size) && positive(f.price));
  if (!real.length) return null;
  let coins = 0;
  let notional = 0;
  let exchangeUsd = 0;
  let rxnUsd = 0;
  let closedPnl = 0;
  let takenCoins = 0;
  let known = true;
  for (const f of real) {
    coins += f.size;
    notional += f.size * f.price;
    exchangeUsd += f.fee;
    rxnUsd += f.builderFee;
    closedPnl += f.closedPnl;
    if (f.crossed === null) known = false;
    else if (f.crossed) takenCoins += f.size;
  }
  const times = real.map((f) => f.time);
  return { coins, average: notional / coins, notional, exchangeUsd, rxnUsd, taken: known ? takenCoins / coins : null, closedPnl, fills: real.length, first: Math.min(...times), last: Math.max(...times) };
}

/** The promise at a size: its basis points on that size at the price it counts from. */
export function promisedAt(promise: ReceiptPromise, coins: number): ReceiptCost {
  const base = coins * promise.ref;
  const usd = (bps: number) => (bps * base) / 10_000;
  const slippageUsd = promise.slippageBps === null ? null : usd(promise.slippageBps);
  const exchangeUsd = usd(promise.exchangeBps);
  const rxnUsd = usd(promise.rxnBps);
  const allInUsd = slippageUsd === null ? null : slippageUsd + exchangeUsd + rxnUsd;
  return { coins, average: promise.average, slippageUsd, exchangeUsd, rxnUsd, allInUsd, allInBps: allInUsd === null ? null : (allInUsd / base) * 10_000 };
}

const sideOf = (promise: ReceiptPromise | null, fills: readonly ReceiptFill[]): "buy" | "sell" => (promise ? (promise.side === "long" ? "buy" : "sell") : (fills[0]?.side ?? "buy"));

/**
 * Where an order with a promise and no fill stands. `open` — the ids of the account's open orders; null when not read.
 * `readAt` — when the fills and open orders were read: a promise made after that has nothing there to be judged by, and
 * waits (a page that read once, a promise from another tab since).
 */
function unfilled(promise: ReceiptPromise, open: ReadonlySet<string> | null, now: number, readAt: number | null): ReceiptState {
  if (readAt !== null && promise.at >= readAt) return "waiting";
  const age = (readAt ?? now) - promise.at;
  if (promise.state === "sent") return age > SENT_SETTLES_MS ? "unanswered" : "waiting";
  if (promise.rests) return open === null || age <= TAKE_SETTLES_MS || open.has(promise.id) ? "waiting" : "gone";
  return age > TAKE_SETTLES_MS ? "nothing" : "waiting";
}

/** One order's receipt: its promise (or none) and its fills (or none yet). */
export function receiptOf(args: Readonly<{ key: string; place: ReceiptPlace; promise: ReceiptPromise | null; fills: readonly ReceiptFill[]; now: number; open?: ReadonlySet<string> | null; readAt?: number | null }>): Receipt {
  const { promise, fills } = args;
  const fact = factOf(fills);
  const coin = promise?.coin ?? fills[0]?.coin ?? "";
  const by = promise ? null : (fills.find((f) => f.by === "liquidation")?.by ?? fills.find((f) => f.by !== null)?.by ?? null);
  const base = { key: args.key, place: args.place, coin, side: sideOf(promise, fills), kind: promise?.kind ?? null, at: promise?.at ?? fact?.first ?? args.now, promise, by };
  if (!fact) {
    const state = promise ? unfilled(promise, args.open ?? null, args.now, args.readAt ?? null) : "waiting";
    return { ...base, state, fact: null, promised: promise ? promisedAt(promise, promise.coins) : null, came: null, diff: null, causes: promise?.moved ? [{ kind: "moved" }] : [] };
  }
  const partial = promise !== null && fact.coins < promise.coins * (1 - 1e-9);
  const state: ReceiptState = partial ? "partial" : "filled";
  if (!promise) return { ...base, state, fact, promised: null, came: null, diff: null, causes: [] };

  const promised = promisedAt(promise, fact.coins);
  const dir = promise.side === "long" ? 1 : -1;
  const baseUsd = fact.coins * promise.ref;
  const bps = (usd: number) => (usd / baseUsd) * 10_000;
  /* The price: how far the fills' average stands from the one expected — above zero, dearer. Not for an order moved after
     the press: its price is the person's, not the book's. */
  const priceUsd = promise.average === null || promise.moved ? null : dir * (fact.average - promise.average) * fact.coins;
  const feesUsd = fact.exchangeUsd + fact.rxnUsd - (promised.exchangeUsd + promised.rxnUsd);
  const slippageUsd = promised.slippageUsd === null || priceUsd === null ? null : promised.slippageUsd + priceUsd;
  const allInUsd = slippageUsd === null ? null : slippageUsd + fact.exchangeUsd + fact.rxnUsd;
  const came: ReceiptCost = { coins: fact.coins, average: fact.average, slippageUsd, exchangeUsd: fact.exchangeUsd, rxnUsd: fact.rxnUsd, allInUsd, allInBps: allInUsd === null ? null : bps(allInUsd) };
  const diffUsd = (priceUsd ?? 0) + feesUsd;

  const causes: ReceiptCause[] = [];
  if (promise.moved) causes.push({ kind: "moved" });
  else if (priceUsd === null) causes.push({ kind: "unpriced" });
  if (partial) causes.push({ kind: "partial", filled: fact.coins, of: promise.coins });
  if (priceUsd !== null && Math.abs(priceUsd) >= RECEIPT_SAME_USD) causes.push({ kind: "book", usd: priceUsd, bps: bps(priceUsd) });
  if (Math.abs(feesUsd) >= RECEIPT_SAME_USD) {
    const kind = fact.taken === null || promise.taken === null ? "rates" : fact.taken > promise.taken + SAME_SHARE ? "taker" : fact.taken < promise.taken - SAME_SHARE ? "maker" : "rates";
    causes.push({ kind, usd: feesUsd, bps: bps(feesUsd) });
  }
  /* «As promised» only of a price the ticket counted: an order moved after the press was not promised at its price. */
  if (Math.abs(diffUsd) < RECEIPT_SAME_USD && !promise.moved) causes.push({ kind: "same" });
  return { ...base, state, fact, promised, came, diff: { usd: diffUsd, bps: bps(diffUsd), priced: priceUsd !== null }, causes };
}

/**
 * Every order's receipt, newest first: each order of the fills with its promise when one was kept, and each promise kept
 * with no fill yet. `place` and `account` say whose: the promises of another account, or of practice, stay out. `from` —
 * the fills read start there (a capped read): an order without fills older than that is not known to have none, and is
 * left out. `open` — the ids of the open orders, when read: a resting order no longer among them is said to be gone.
 * `readAt` — when what was read was read (fills, open orders): a promise from after it is judged by none of it, and waits.
 */
export function receiptsOf(args: Readonly<{ promises: readonly ReceiptPromise[]; fills: readonly ReceiptFill[]; place: ReceiptPlace; account?: string | null; now: number; from?: number | null; open?: ReadonlySet<string> | null; readAt?: number | null }>): readonly Receipt[] {
  const account = args.account?.toLowerCase() ?? null;
  const promises = args.promises.filter((p) => p.place === args.place && (args.place === "practice" || p.account === account));
  const byId = new Map<string, ReceiptPromise>();
  for (const p of promises) for (const id of [p.id, ...p.alt]) if (!byId.has(id)) byId.set(id, p);
  const groups = new Map<string, ReceiptFill[]>();
  for (const f of args.fills) groups.set(f.key, [...(groups.get(f.key) ?? []), f]);
  const out: Receipt[] = [];
  const used = new Set<ReceiptPromise>();
  for (const [key, fills] of groups) {
    /* A promise answers one order: the first fills to name it; another order stands with its fills alone. */
    const found = byId.get(key) ?? null;
    const promise = found && !used.has(found) ? found : null;
    if (promise) used.add(promise);
    out.push(receiptOf({ key, place: args.place, promise, fills, now: args.now }));
  }
  const from = args.from ?? null;
  for (const p of promises) {
    if (used.has(p) || (from !== null && p.at < from)) continue;
    out.push(receiptOf({ key: p.id, place: args.place, promise: p, fills: [], now: args.now, open: args.open ?? null, readAt: args.readAt ?? null }));
  }
  return out.sort((a, b) => b.at - a.at || (a.key < b.key ? -1 : 1));
}

/** Receipts by their order's key: what a row of the history finds its receipt by. */
export function receiptsByKey(receipts: readonly Receipt[]): ReadonlyMap<string, Receipt> {
  return new Map(receipts.map((r) => [r.key, r]));
}
