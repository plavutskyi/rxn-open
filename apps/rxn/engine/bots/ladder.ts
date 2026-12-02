/**
 * The ladder on an outcome market (HIP-4): resting buys on both sides of one outcome — Yes and No — a step apart, from
 * each side's best bid down to the ladder's lowest price, each worth the same dollars. It follows the book (a rung the
 * bid left is taken off, a new one put under the new bid), takes everything off a set time before the market closes, and
 * what it bought it holds to settlement: a share pays 1 if its side wins and nothing if it loses.
 *
 * What holds, whatever the book does:
 * - **Never across the book.** A rung rests at its side's best bid or under it, always under the ask: post-only by
 *   construction, and the ladder never trades with itself on the merged book.
 * - **A pair of shares never locks in a loss.** One Yes share and one No share together pay one dollar. Any Yes and any
 *   No the run buys cost less than that after every fee (`ladderPairCap`): the two highest rungs at any moment, and —
 *   since a Yes at p and a No at 1 − p are one price on the merged book — every rung against the dearest share already
 *   bought of the other side. This holds a share, not a run: rungs are equal dollars, so they are unequal shares, and the
 *   side with fewer shares can still leave the run at a loss (`ladderOpening`).
 * - **Never over the budget.** What it bought (fees in) and what rests may never pass the market's budget, nor — with
 *   what the day's other markets took — the day's. Rungs nearest the book come first, Yes and No in turn.
 * - **Two sides or none.** A rung is whole shares, so it costs its dollars or a little more (`ladderRungMaxUsd`). The
 *   least budget holds the dearest rung twice, and while nothing is bought a rung is placed on one side only if the
 *   other side's fits beside it. Where one side has no rung at all — the other trades at 99¢ and over, so this one is
 *   under the ladder's lowest cent, or a pair with what was bought would cost what it pays — nothing rests on either:
 *   a ladder of one side is a bet on the dear side, $10.89 at 99¢ for ten cents (`ladderRoom`).
 * - **Sides even in dollars.** A side's rung rests only while that side — bought and resting, fees in — stays within one
 *   rung (`ladderRungMaxUsd`) of the other. Counting rungs is not enough: on Yes 98¢ / 99¢ No has one rung, at 1¢, and
 *   eighteen Yes rungs beside it put $188 against $10; once that 1¢ rung fills, No has no rung left to place at all.
 * - **Each rung buys once.** A rung filled is not put back: a price that swings over one level does not buy it again.
 * - **Nothing new near the end.** From `stopBeforeMs` before the close every order comes off and none is placed; after
 *   settlement nothing rests and nothing is held — the shares paid or expired (`ladderSummary`).
 *
 * Where it loses, said before the start: the book moves one way and only one side fills — those shares are held to
 * settlement and may pay nothing; the most it can lose is all it spent, the market's budget. A pair costs under a
 * dollar only when both of its sides fill. Orders rest on the venue, not in the page: they fill whether or not anyone
 * is there to watch, and nothing takes them off before the close but the bot itself (`ladderCloseFills`).
 *
 * Fees as the venue's fills show them: Hyperliquid charges nothing
 * on a buy and its spot taker rate times `scale + max(scale, 1)` on a win's settlement; RXN's builder fee on a bot's
 * post-only order is 1 bp (`bot-rates.ts`), charged on buys too.
 *
 * Pure: the book, the ladder's own orders and fills, and the time left in — what to place and what to cancel out. The
 * same in Demo and, later, live. Relative imports only: `node --test` imports this module directly.
 */

import { botTenths } from "../bot-rates.ts";
import { MIN_ORDER_USD } from "../market.ts";

export const LADDER_VERSION = 1;

export const LADDER = {
  /** The venue's tick for an outcome's price, and its bounds. */
  tick: 0.00001,
  priceMin: 0.00001,
  priceMax: 0.99999,
  /** Rungs a side, at most: a ladder of every cent is 99. */
  rungsMax: 200,
  /** Everything comes off at least this long before the close. */
  stopBeforeMinMs: 60_000,
  /** How often the ladder looks at the book again. */
  requoteMs: 5_000,
  /** Hyperliquid's spot taker rate, from which a win's settlement fee is worked. */
  takerRate: 0.0007,
  /** A result read off the underlying's price is said only when the price is at least this far from the level. */
  resultBand: 0.001,
} as const;

/** RXN's builder fee on a bot's post-only order, as a fraction. */
export const LADDER_RXN_RATE = botTenths("alo", false) / 100_000;

export type LadderSide = "yes" | "no";

export type LadderParams = Readonly<{
  /** The outcome: each side's coin («#62970», «#62971») and the deployer's fee scale as the list says it. */
  market: Readonly<{ yes: string; no: string; feeScale: number | null }>;
  /** The price between rungs: 0.01 is a rung on every cent. */
  step: number;
  /** The ladder's lowest and highest rung, a share's price. */
  low: number;
  high: number;
  /** Dollars each rung is worth, at least the venue's 10. */
  orderUsd: number;
  /** All it may put into this market — bought and resting, fees in. */
  marketBudgetUsd: number;
  /** All it may put into every market in a day. */
  dayBudgetUsd: number;
  /** How long before the close everything comes off. */
  stopBeforeMs: number;
  /** What it bought is held to settlement: the ladder never sells. */
  hold: "settlement";
}>;

export type LadderProblem = "STEP" | "BOUNDS" | "TOO_MANY" | "BELOW_MINIMUM" | "BUDGET" | "DAY_BUDGET" | "STOP_BEFORE";

const positive = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const TICKS = Math.round(1 / LADDER.tick);
/** A price as whole ticks: two prices are one rung when their ticks are equal. */
const ticksOf = (price: number) => Math.round(price * TICKS);
const priceOf = (ticks: number) => ticks / TICKS;

/**
 * Hyperliquid's fee on a win's settlement, as a share of what it pays: its taker rate times `scale + max(scale, 1)`. A
 * scale the list does not say counts as 1 — the dearer reading, as `bot-rates.ts` takes the same unknown.
 */
export function ladderSettleRate(feeScale: number | null): number {
  const scale = typeof feeScale === "number" && Number.isFinite(feeScale) && feeScale >= 0 ? feeScale : 1;
  return LADDER.takerRate * (scale + Math.max(scale, 1));
}

/** The most a Yes rung and a No rung may cost together: under what a pair pays after settlement and RXN's fee on both buys. */
export function ladderPairCap(feeScale: number | null): number {
  return (1 - ladderSettleRate(feeScale)) / (1 + LADDER_RXN_RATE);
}

/** Whole shares a rung of `usd` buys at `price`: raised to the share, so the order is worth at least the dollars named. */
export function ladderShares(usd: number, price: number): number {
  return positive(usd) && positive(price) ? Math.ceil(usd / price - 1e-9) : 0;
}

/** What `shares` at `price` take from the budget: the shares and RXN's fee. */
export function ladderCost(price: number, shares: number): number {
  return price * shares * (1 + LADDER_RXN_RATE);
}

/** Every price the ladder may rest at, lowest first, in ticks. */
function grid(p: Pick<LadderParams, "step" | "low" | "high">): readonly number[] {
  const step = ticksOf(p.step);
  const out: number[] = [];
  for (let t = ticksOf(p.low); t <= ticksOf(p.high) && out.length <= LADDER.rungsMax; t += step) out.push(t);
  return out;
}

/**
 * The most one rung of this ladder can take from the budget, RXN's fee in: a rung is whole shares, raised to the share,
 * so at a price that does not divide its dollars it costs more — $10 at 99¢ is 11 shares, $10.89.
 */
export function ladderRungMaxUsd(p: Pick<LadderParams, "step" | "low" | "high" | "orderUsd">): number {
  if (!positive(p.step) || ticksOf(p.step) < 1 || !positive(p.low) || !positive(p.high) || !positive(p.orderUsd)) return 0;
  let most = 0;
  for (const t of grid(p)) most = Math.max(most, ladderCost(priceOf(t), ladderShares(p.orderUsd, priceOf(t))));
  return most;
}

/** Why a ladder cannot run as set, or null. */
export function ladderProblem(p: LadderParams): LadderProblem | null {
  if (!positive(p.step) || ticksOf(p.step) < 1 || Math.abs(p.step * TICKS - ticksOf(p.step)) > 1e-6) return "STEP";
  if (!positive(p.low) || !positive(p.high) || p.low < LADDER.priceMin - 1e-12 || p.high > LADDER.priceMax + 1e-12 || p.low > p.high) return "BOUNDS";
  if (grid(p).length > LADDER.rungsMax) return "TOO_MANY";
  if (!positive(p.orderUsd) || p.orderUsd < MIN_ORDER_USD - 1e-9) return "BELOW_MINIMUM";
  /* A ladder is two sides: a budget that does not hold a rung on each — at what a rung really costs, wherever the book stands — is not one. */
  if (!positive(p.marketBudgetUsd) || p.marketBudgetUsd < 2 * ladderRungMaxUsd(p) - 1e-9) return "BUDGET";
  if (!positive(p.dayBudgetUsd) || p.dayBudgetUsd < p.marketBudgetUsd - 1e-9) return "DAY_BUDGET";
  if (!Number.isFinite(p.stopBeforeMs) || p.stopBeforeMs < LADDER.stopBeforeMinMs) return "STOP_BEFORE";
  return null;
}

/**
 * The ladder one sum sets: a rung on every cent from 1¢ to 99¢, each the venue's least order, the sum for this market
 * and for the day, everything off a minute before the close.
 */
export function ladderFromBudget(market: LadderParams["market"], budgetUsd: number): LadderParams {
  return { market, step: 0.01, low: 0.01, high: 0.99, orderUsd: MIN_ORDER_USD, marketBudgetUsd: budgetUsd, dayBudgetUsd: budgetUsd, stopBeforeMs: LADDER.stopBeforeMinMs, hold: "settlement" };
}

/**
 * The least sum a ladder runs on: its dearest rung on each side, RXN's fee in — rounded up to the cent. With it a rung
 * stands on both sides wherever the book is. The ladder of one sum unless another is named.
 */
export function ladderMinBudget(p: Pick<LadderParams, "step" | "low" | "high" | "orderUsd"> = ladderFromBudget({ yes: "", no: "", feeScale: null }, 0)): number {
  return Math.ceil(2 * ladderRungMaxUsd(p) * 100 - 1e-9) / 100;
}

/**
 * What the budget still holds: the market's less what was bought and what rests — and never more than the day's, less
 * what the day's other markets took. Fees in.
 */
export function ladderLeft(p: Pick<LadderParams, "marketBudgetUsd" | "dayBudgetUsd">, taken: Readonly<{ spentUsd: number; restingUsd: number; dayElsewhereUsd: number }>): number {
  const here = (positive(taken.spentUsd) ? taken.spentUsd : 0) + (positive(taken.restingUsd) ? taken.restingUsd : 0);
  const elsewhere = positive(taken.dayElsewhereUsd) ? taken.dayElsewhereUsd : 0;
  return Math.max(0, Math.min(p.marketBudgetUsd - here, p.dayBudgetUsd - elsewhere - here));
}

/** The best bid and ask of one side's own book; null where that side is empty or not read. */
export type LadderTop = Readonly<{ bid: number | null; ask: number | null }>;
/** An order of the ladder resting now: its id, its rung and the shares still to fill. */
export type LadderResting = Readonly<{ id: string; side: LadderSide; price: number; shares: number }>;
/** Shares the ladder bought: at its own rung's price, as a maker. */
export type LadderFill = Readonly<{ side: LadderSide; price: number; shares: number }>;

export type LadderInput = Readonly<{
  /** Each side's top. One side not read is taken from the other: Yes and No are one merged book, a Yes price p is a No price 1 − p. */
  tops: Readonly<{ yes: LadderTop | null; no: LadderTop | null }>;
  resting: readonly LadderResting[];
  fills: readonly LadderFill[];
  /** Dollars the day's other markets took — bought and resting, fees in. */
  dayElsewhereUsd: number;
  /** Time to the close; null where the market names none — a ladder does not run on such a market. */
  msToClose: number | null;
  /** The market has settled. */
  settled: boolean;
}>;

export type LadderPlace = Readonly<{ key: string; side: LadderSide; coin: string; price: number; shares: number; usd: number }>;
export type LadderCancelWhy = "MOVED" | "BUDGET" | "DUPLICATE" | "CLOSING" | "SETTLED" | "STOPPED" | "ONE_SIDED" | "BALANCE";
export type LadderCancel = Readonly<{ id: string; why: LadderCancelWhy }>;

export type LadderPlan = Readonly<{
  /** «quoting» — the ladder stands; «waiting» — no price to stand at; «closing» — the last stretch, everything off; «settled». */
  phase: "quoting" | "waiting" | "closing" | "settled";
  /**
   * Why a plan that places nothing waits, where it is said: «NO_PRICE» — no side has a price to stand under; «ONE_SIDED»
   * — one side has room and the other none; «BUDGET» — the budget holds the first rung of one side and not of both.
   * Null otherwise.
   */
  wait: "NO_PRICE" | "ONE_SIDED" | "BUDGET" | null;
  place: readonly LadderPlace[];
  cancel: readonly LadderCancel[];
  /** What the fills took, fees in. */
  spentUsd: number;
  /** What rests after this plan, fees in. */
  restingUsd: number;
  /** What the budget still holds after both — the market's, and the day's with what its other markets took (`ladderLeft`). */
  leftUsd: number;
}>;

/** A rung's own name: the same rung is the same key, so placing it twice is seen as one order. */
export const ladderKey = (side: LadderSide, price: number) => `${side}@${priceOf(ticksOf(price)).toFixed(5)}`;

const share = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1;

/** Both sides' tops, each filled from the other where it is not read. */
export function ladderTops(tops: LadderInput["tops"]): Readonly<{ yes: LadderTop; no: LadderTop }> {
  const flip = (v: number | null | undefined) => (share(v) ? priceOf(TICKS - ticksOf(v)) : null);
  const own = (t: LadderTop | null) => ({ bid: share(t?.bid) ? t!.bid : null, ask: share(t?.ask) ? t!.ask : null });
  const yes = own(tops.yes);
  const no = own(tops.no);
  return {
    yes: { bid: yes.bid ?? flip(no.ask), ask: yes.ask ?? flip(no.bid) },
    no: { bid: no.bid ?? flip(yes.ask), ask: no.ask ?? flip(yes.bid) },
  };
}

/** The highest tick a side's rung may rest at: its best bid, always a tick under its ask; with no bid — a step under the ask. Null with no price at all. */
function ceilingOf(top: LadderTop, step: number): number | null {
  const bid = share(top.bid) ? ticksOf(top.bid) : null;
  const ask = share(top.ask) ? ticksOf(top.ask) : null;
  if (bid !== null) return ask !== null ? Math.min(bid, ask - 1) : bid;
  return ask !== null ? ask - step : null;
}

/** What the ladder's resting orders hold of the budget, fees in. */
export function ladderRestingUsd(resting: readonly LadderResting[]): number {
  return resting.reduce((sum, o) => sum + (positive(o.price) && positive(o.shares) ? ladderCost(o.price, o.shares) : 0), 0);
}

/** What the fills took from the budget, fees in. */
export function ladderSpent(fills: readonly LadderFill[]): number {
  return fills.reduce((sum, f) => sum + (positive(f.price) && positive(f.shares) ? ladderCost(f.price, f.shares) : 0), 0);
}

/** Each side's rungs, nearest its book first, as ticks — under its bid, within the ladder's bounds and under what a pair pays. */
function sidesOf(p: LadderParams, inputTops: LadderInput["tops"], fills: readonly LadderFill[]): Readonly<{ yes: readonly number[]; no: readonly number[] }> {
  const tops = ladderTops(inputTops);
  const step = ticksOf(p.step);
  const prices = grid(p);
  const under = (ceiling: number | null) => (ceiling === null ? [] : prices.filter((t) => t <= ceiling).reverse());
  let yes = under(ceilingOf(tops.yes, step));
  let no = under(ceilingOf(tops.no, step));
  const cap = ladderPairCap(p.market.feeScale) * TICKS;
  /* The dearest share bought of each side so far. */
  const dearest = { yes: 0, no: 0 };
  for (const f of fills) if (positive(f.price) && positive(f.shares)) dearest[f.side] = Math.max(dearest[f.side], ticksOf(f.price));
  /*
   * A pair never costs what it pays — not at one moment, and not across the run. A Yes at p and a No at 1 − p are one
   * price on the merged book: bought both ways as the market swings, they cost a dollar and earn only fees. So a side's
   * rungs stay under what, with the dearest share already bought of the other side, a pair still pays; and while the two
   * highest rungs together would cost more, the dearer one goes.
   */
  yes = yes.filter((t) => t + dearest.no <= cap + 1e-6);
  no = no.filter((t) => t + dearest.yes <= cap + 1e-6);
  while (yes.length > 0 && no.length > 0 && yes[0]! + no[0]! > cap + 1e-6) {
    if (yes[0]! >= no[0]!) yes = yes.slice(1);
    else no = no.slice(1);
  }
  return { yes, no };
}

/**
 * Whether a ladder has room on this book: how many rungs each side could stand at, nothing bought yet. A side with none
 * — the other at 99¢ and over — leaves no ladder (`ladderPlan` places nothing), and a list of markets can say so first.
 */
export function ladderRoom(p: LadderParams, tops: LadderInput["tops"]): Readonly<{ yes: number; no: number; both: boolean }> {
  const sides = sidesOf(p, tops, []);
  return { yes: sides.yes.length, no: sides.no.length, both: sides.yes.length > 0 && sides.no.length > 0 };
}

/**
 * What the ladder does now: which of its orders stay, which come off and which rungs are placed. The same book, orders
 * and fills give the same plan — asked again before its orders are placed, it asks for the same keys, never for more.
 */
export function ladderPlan(p: LadderParams, input: LadderInput): LadderPlan {
  const spentUsd = ladderSpent(input.fills);
  const left = (restingUsd: number) => ladderLeft(p, { spentUsd, restingUsd, dayElsewhereUsd: input.dayElsewhereUsd });
  const off = (phase: LadderPlan["phase"], why: LadderCancelWhy, wait: LadderPlan["wait"] = null): LadderPlan => ({ phase, wait, place: [], cancel: input.resting.map((o) => ({ id: o.id, why })), spentUsd, restingUsd: 0, leftUsd: left(0) });
  if (input.settled || (input.msToClose !== null && input.msToClose <= 0)) return off("settled", "SETTLED");
  if (ladderProblem(p) !== null) return off("waiting", "STOPPED");
  /* No time named, or the last stretch: nothing rests. */
  if (input.msToClose === null || !Number.isFinite(input.msToClose)) return off("waiting", "STOPPED");
  if (input.msToClose <= p.stopBeforeMs) return off("closing", "CLOSING");

  const elsewhereUsd = positive(input.dayElsewhereUsd) ? input.dayElsewhereUsd : 0;
  const { yes, no } = sidesOf(p, input.tops, input.fills);
  /* No price on either side: nothing to stand under. */
  if (yes.length === 0 && no.length === 0) return off("waiting", "MOVED", "NO_PRICE");
  /*
   * Two sides or none, at every look: one side with room and the other with none is not a ladder but a bet on the dear
   * side — at 99¢, $10.89 for ten cents. Nothing rests; what rested comes off.
   */
  if (yes.length === 0 || no.length === 0) return off("waiting", "ONE_SIDED", "ONE_SIDED");
  const filled = new Map<string, number>();
  for (const f of input.fills) if (positive(f.price) && positive(f.shares)) filled.set(ladderKey(f.side, f.price), (filled.get(ladderKey(f.side, f.price)) ?? 0) + f.shares);
  /* The ladder's own orders by rung: the first stays, a second on the same rung is a duplicate. */
  const standing = new Map<string, LadderResting>();
  const cancel: LadderCancel[] = [];
  for (const o of input.resting) {
    const key = ladderKey(o.side, o.price);
    if (standing.has(key) || !positive(o.shares)) cancel.push({ id: o.id, why: "DUPLICATE" });
    else standing.set(key, o);
  }

  /* What a rung takes: its order as it rests, or the shares still to buy. Null — bought already, or its rest is under the venue's least. */
  const rung = (side: LadderSide, ticks: number) => {
    const price = priceOf(ticks);
    const key = ladderKey(side, price);
    const mine = standing.get(key);
    const want = ladderShares(p.orderUsd, price) - (filled.get(key) ?? 0);
    if (want <= 0 || (!mine && want * price < MIN_ORDER_USD - 1e-9)) return null;
    const shares = mine ? mine.shares : want;
    return { key, price, mine, shares, usd: ladderCost(price, shares) };
  };
  const fits = (usd: number, restingUsd: number) => spentUsd + restingUsd + usd <= p.marketBudgetUsd + 1e-9 && elsewhereUsd + spentUsd + restingUsd + usd <= p.dayBudgetUsd + 1e-9;
  /*
   * Two sides or none: while nothing is bought, the first rung of one side stands only with the first of the other. A
   * budget that holds one of them and not both would leave a ladder of one side — a bet, not a ladder — so nothing rests.
   */
  if (filled.size === 0) {
    const first = [rung("yes", yes[0]!), rung("no", no[0]!)];
    if (first[0] && first[1] && !fits(first[0].usd + first[1].usd, 0)) return off("waiting", "BUDGET", "BUDGET");
  }

  const place: LadderPlace[] = [];
  const kept = new Set<string>();
  /* Every rung the book leaves room for, and why one not kept is not: the budget, or the other side's dollars. */
  const wanted = new Map<string, LadderCancelWhy>();
  let restingUsd = 0;
  let full = false;
  /* Each side's dollars — bought and resting, fees in — and how far one may run ahead of the other: one rung. */
  const money = { yes: ladderSpent(input.fills.filter((f) => f.side === "yes")), no: ladderSpent(input.fills.filter((f) => f.side === "no")) };
  const ahead = ladderRungMaxUsd(p);
  const lists = { yes, no } as const;
  const next = { yes: 0, no: 0 };
  const held = { yes: false, no: false };
  /* Yes and No in turn, nearest the book first; a side whose next rung would put it more than a rung ahead waits for the other. */
  for (let moved = true; moved && !full; ) {
    moved = false;
    for (const side of ["yes", "no"] as const) {
      if (full) break;
      const other = side === "yes" ? "no" : "yes";
      const list = lists[side];
      /* Bought already — this rung is done for the run — or its rest is too small to place anew. */
      while (next[side] < list.length && rung(side, list[next[side]]!) === null) wanted.set(ladderKey(side, priceOf(list[next[side]++]!)), "BUDGET");
      if (next[side] >= list.length) continue;
      const r = rung(side, list[next[side]]!)!;
      if (money[side] + r.usd > money[other] + ahead + 1e-9) {
        held[side] = true;
        continue;
      }
      held[side] = false;
      if (!fits(r.usd, restingUsd)) {
        /* The budget is full: no rung further from the book is placed or kept. */
        full = true;
        break;
      }
      wanted.set(r.key, "BUDGET");
      next[side] += 1;
      money[side] += r.usd;
      restingUsd += r.usd;
      moved = true;
      if (r.mine) kept.add(r.mine.id);
      else place.push({ key: r.key, side, coin: side === "yes" ? p.market.yes : p.market.no, price: r.price, shares: r.shares, usd: r.usd });
    }
  }
  /* What was left of each list: off for the budget, or for the balance where that side waited on the other. */
  for (const side of ["yes", "no"] as const) for (let i = next[side]; i < lists[side].length; i += 1) wanted.set(ladderKey(side, priceOf(lists[side][i]!)), !full && held[side] ? "BALANCE" : "BUDGET");
  for (const [key, o] of standing) if (!kept.has(o.id)) cancel.push({ id: o.id, why: wanted.get(key) ?? "MOVED" });
  const phase = place.length > 0 || kept.size > 0 ? "quoting" : "waiting";
  return { phase, wait: null, place, cancel, spentUsd, restingUsd, leftUsd: left(restingUsd) };
}

/* ------------------------------------------------------------------ Demo: fills on paper */

/** One level of a side's book: a price and the shares at it. */
export type LadderLevel = Readonly<{ price: number; size: number }>;

/** One side's own book: its bids and its asks, best first. */
export type LadderBook = Readonly<{ bids: readonly LadderLevel[]; asks: readonly LadderLevel[] }>;

/**
 * What each side is offered at, and each side's top, from the books read: a side whose book is not read is its other
 * side's turned over — a Yes bid at p is a No offer at 1 − p, the same shares.
 */
export function ladderBooks(books: Readonly<{ yes: LadderBook | null; no: LadderBook | null }>): Readonly<{ asks: Readonly<{ yes: readonly LadderLevel[]; no: readonly LadderLevel[] }>; tops: Readonly<{ yes: LadderTop | null; no: LadderTop | null }> }> {
  const live = (levels: readonly LadderLevel[]) => levels.filter((l) => share(l.price) && positive(l.size));
  const flipped = (levels: readonly LadderLevel[]) => live(levels).map((l) => ({ price: priceOf(TICKS - ticksOf(l.price)), size: l.size }));
  const top = (book: LadderBook | null): LadderTop | null => (book ? { bid: live(book.bids)[0]?.price ?? null, ask: live(book.asks)[0]?.price ?? null } : null);
  return {
    asks: { yes: books.yes ? live(books.yes.asks) : books.no ? flipped(books.no.bids) : [], no: books.no ? live(books.no.asks) : books.yes ? flipped(books.yes.bids) : [] },
    tops: { yes: top(books.yes), no: top(books.no) },
  };
}

/**
 * Which resting orders fill on paper, by the book alone: a buy fills when its side is offered at its price or lower —
 * the market came to the order — for as many whole shares as are offered there, the dearest rung first, each at its own
 * price as a maker. A paper order stands in no queue, so a fill the live book would give without the offer moving is not
 * counted: the paper buys less than a live ladder could, never more.
 */
export function ladderPaperFills(resting: readonly LadderResting[], asks: Readonly<{ yes: readonly LadderLevel[]; no: readonly LadderLevel[] }>): Readonly<{ fills: readonly (LadderFill & { id: string })[]; resting: readonly LadderResting[] }> {
  const fills: (LadderFill & { id: string })[] = [];
  const left = new Map<string, number>();
  for (const side of ["yes", "no"] as const) {
    const levels = asks[side].filter((l) => positive(l.price) && positive(l.size)).map((l) => ({ ticks: ticksOf(l.price), size: Math.floor(l.size + 1e-9) }));
    const mine = resting.filter((o) => o.side === side && positive(o.shares) && positive(o.price)).sort((a, b) => b.price - a.price);
    for (const o of mine) {
      let want = Math.floor(o.shares + 1e-9);
      let got = 0;
      for (const level of levels) {
        if (want <= 0) break;
        if (level.ticks > ticksOf(o.price) || level.size <= 0) continue;
        const take = Math.min(want, level.size);
        level.size -= take;
        want -= take;
        got += take;
      }
      if (got > 0) fills.push({ id: o.id, side, price: o.price, shares: got });
      left.set(o.id, want);
    }
  }
  return { fills, resting: resting.map((o) => (left.has(o.id) ? { ...o, shares: left.get(o.id)! } : o)).filter((o) => o.shares > 0) };
}

/**
 * What filled of the orders that stood through the close with nobody to take them off — the page shut, the machine
 * asleep. The side that lost fell to nothing on its way there, through every bid under it: each of its orders is bought
 * whole, at its own price. The side that won rose away from its bids; whether a dip came back to them cannot be read, so
 * none of them is counted. With no result read, nothing is.
 */
export function ladderCloseFills(resting: readonly LadderResting[], result: LadderResult | null): readonly (LadderFill & { id: string })[] {
  if (result !== "yes" && result !== "no") return [];
  const lost: LadderSide = result === "yes" ? "no" : "yes";
  return resting
    .filter((o) => o.side === lost && positive(o.price) && Math.floor(o.shares + 1e-9) > 0)
    .sort((a, b) => b.price - a.price)
    .map((o) => ({ id: o.id, side: o.side, price: o.price, shares: Math.floor(o.shares + 1e-9) }));
}

/* ------------------------------------------------------------------ the result */

export type LadderResult = "yes" | "no";

/**
 * Which side a price question («above a level at a time») went to, read off the underlying's price at the close: Yes
 * above the level, No under it — and null within `resultBand` of the level, where the venue's own settlement price may
 * fall on either side of it. A reading for Demo, never the venue's settlement.
 */
export function ladderResultOf(price: number | null, target: number | null): LadderResult | null {
  if (!positive(price) || !positive(target)) return null;
  if (Math.abs(price - target) / target < LADDER.resultBand) return null;
  return price > target ? "yes" : "no";
}

export type LadderBranch = Readonly<{ payoutUsd: number; settleFeeUsd: number; feesUsd: number; netUsd: number }>;

export type LadderSummary = Readonly<{
  /** Whole shares bought of each side, and what they cost before fees. */
  shares: Readonly<{ yes: number; no: number }>;
  boughtUsd: number;
  /** RXN's fee on the buys. */
  rxnFeeUsd: number;
  /** Shares of Yes and No held as pairs: each pair pays 1 whichever side wins. */
  pairs: number;
  /** What the run comes to if Yes wins, and if No does: the payout, Hyperliquid's fee on it, every fee, the net. */
  ifYes: LadderBranch;
  ifNo: LadderBranch;
  result: LadderResult | null;
  /** The branch that happened; null while the result is not known. */
  settled: LadderBranch | null;
}>;

/**
 * What a run comes to: what it bought and paid, and what settlement brings on each side — a winning share pays 1 less
 * Hyperliquid's fee, a losing one nothing. Once the result is known, the branch that happened; after it nothing is held.
 */
export function ladderSummary(fills: readonly LadderFill[], feeScale: number | null, result: LadderResult | null): LadderSummary {
  const shares = { yes: 0, no: 0 };
  let boughtUsd = 0;
  for (const f of fills) {
    if (!positive(f.price) || !positive(f.shares)) continue;
    shares[f.side] += f.shares;
    boughtUsd += f.price * f.shares;
  }
  const rxnFeeUsd = boughtUsd * LADDER_RXN_RATE;
  const rate = ladderSettleRate(feeScale);
  const branch = (won: number): LadderBranch => {
    const settleFeeUsd = won * rate;
    return { payoutUsd: won, settleFeeUsd, feesUsd: rxnFeeUsd + settleFeeUsd, netUsd: won - settleFeeUsd - boughtUsd - rxnFeeUsd };
  };
  const ifYes = branch(shares.yes);
  const ifNo = branch(shares.no);
  return { shares, boughtUsd, rxnFeeUsd, pairs: Math.min(shares.yes, shares.no), ifYes, ifNo, result, settled: result === "yes" ? ifYes : result === "no" ? ifNo : null };
}

export type LadderOutcome = Readonly<{ ifYesUsd: number; ifNoUsd: number }>;

/**
 * What the first rungs come to, before anything is started — the two ways a ladder's «both sides» can end, in dollars:
 * - `both`: the first rung of each side fills. Equal dollars are unequal shares, so one result pays more than both
 *   rungs cost and the other less: at 41¢ and 58¢ — 25 Yes and 18 No — the run is up if Yes wins and down if No does.
 * - `alone`: only the dearer first rung fills. It risks all it cost for the little a dear share has left to pay: at 99¢,
 *   $10.89 for ten cents.
 * Null where that side has no rung to place.
 */
export function ladderOpening(place: readonly LadderPlace[], feeScale: number | null): Readonly<{ both: LadderOutcome | null; alone: (LadderOutcome & { side: LadderSide; price: number }) | null }> {
  const first = (side: LadderSide) => place.filter((o) => o.side === side && positive(o.price) && positive(o.shares)).sort((a, b) => b.price - a.price)[0] ?? null;
  const yes = first("yes");
  const no = first("no");
  const net = (fills: readonly LadderFill[]): LadderOutcome => {
    const s = ladderSummary(fills, feeScale, null);
    return { ifYesUsd: s.ifYes.netUsd, ifNoUsd: s.ifNo.netUsd };
  };
  const dear = yes && no ? (yes.price >= no.price ? yes : no) : (yes ?? no);
  return { both: yes && no ? net([yes, no]) : null, alone: dear ? { ...net([dear]), side: dear.side, price: dear.price } : null };
}
